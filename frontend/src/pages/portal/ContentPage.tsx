import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, App, Button, Card, Form, Input, Modal, Popconfirm, Select, Space, Switch, Table, Tabs, Tag, Upload } from 'antd';
import { contentApi, type Category, type ContentPost, type PostInput } from '../../api/content';
import { attendanceApi } from '../../api/attendance';
import { apiClient } from '../../api/client';
import { useAuth } from '../../context/useAuth';
import { RichText } from '../../components/common/RichText';

const labels: Record<string, string> = { DRAFT: 'Nháp', IN_REVIEW: 'Chờ BGH', PUBLISHED: 'Đã đăng', SCHEDULED: 'Đã lên lịch', WITHDRAWN: 'Thu hồi', REJECTED: 'Từ chối', CHANGES_REQUESTED: 'Cần chỉnh sửa' };
const CATEGORY_LABELS: Record<string, string> = {
  TIN_TUC: 'Tin tức & Sự kiện',
  THONG_BAO: 'Thông báo nhà trường',
  TUYEN_SINH: 'Tuyển sinh đầu cấp',
  HOAT_DONG: 'Hoạt động giáo dục',
  DOAN_THE: 'Đoàn thể & Phong trào',
  HOC_TAP: 'Chuyên môn & Học tập',
  GIOI_THIEU: 'Giới thiệu nhà trường',
  VAN_BAN: 'Văn bản điều hành',
  KHONG_GIAN_VAN_HOA: 'Không gian văn hóa',
};
const URGENCY_LABELS: Record<string, string> = {
  NORMAL: 'Bình thường',
  URGENT: 'Khẩn',
  CRITICAL: 'Quan trọng',
};
const APPROVAL_ACTION_LABELS: Record<string, string> = {
  SUBMIT: 'Gửi duyệt',
  APPROVE: 'Phê duyệt',
  REQUEST_CHANGES: 'Yêu cầu chỉnh sửa',
  REJECT: 'Từ chối',
  WITHDRAW: 'Thu hồi',
  PUBLISH: 'Xuất bản',
};
const editable = (p: ContentPost) => !['PUBLISHED', 'SCHEDULED', 'IN_REVIEW'].includes(p.status);
const slug = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

interface ExternalNewsItem {
  id: number;
  sourceKey: string;
  sourceName: string;
  externalUrl: string;
  title: string;
  summary: string | null;
  publishedAt: string | null;
  listedDateText: string | null;
  coverUrl: string | null;
  hidden: boolean;
  hiddenBy: number | null;
  hiddenReason: string | null;
  version: number;
}

export function ContentPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedStatus = searchParams.get('status');
  const requestedId = searchParams.get('article');
  const linkedId = requestedId && /^[1-9]\d*$/.test(requestedId) && Number.isSafeInteger(Number(requestedId)) ? Number(requestedId) : undefined;
  const { user, hasAnyRole } = useAuth();
  const { message } = App.useApp();
  const cache = useQueryClient();
  const reviewer = user?.grants.some(g => g.roleId === 'principal' && g.scopeType === 'GLOBAL');
  const manageCategories = !!user?.grants.some(g => ['admin', 'principal', 'giao_vu'].includes(g.roleId) && g.scopeType === 'GLOBAL' && g.scopeId === '*');
  const canModerateExternalNews = hasAnyRole(['van_phong', 'principal', 'hieu_truong', 'pho_hieu_truong']);

  const [activeTab, setActiveTab] = useState<string>('posts');
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<string>();
  const [editing, setEditing] = useState<ContentPost | null>();
  const [selected, setSelected] = useState<ContentPost>();
  const [operation, setOperation] = useState<'submit' | 'withdraw' | 'review'>();
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [preview, setPreview] = useState(false);
  const [editingCategory, setEditingCategory] = useState<string>();
  const [form] = Form.useForm<PostInput>();
  const [transition] = Form.useForm();
  const [categoryForm] = Form.useForm<Category>();
  const [mediaForm] = Form.useForm<{ caption: string; videoUrl?: string }>();
  const [mediaFile, setMediaFile] = useState<string>();

  // Tab 3: Quản trị ẩn/hiện Tin tự động từ 14 nguồn ngoài (TIN-D1)
  const [extPage, setExtPage] = useState(1);
  const [extHiddenFilter, setExtHiddenFilter] = useState<boolean | undefined>(undefined);
  const [extKeyword, setExtKeyword] = useState('');
  const [hidingNews, setHidingNews] = useState<ExternalNewsItem>();
  const [hideForm] = Form.useForm<{ reason: string }>();

  const linked = useQuery({ queryKey: ['cms-linked', linkedId], queryFn: () => contentApi.post(linkedId!), enabled: !!linkedId });
  useEffect(() => { setStatus(requestedStatus && Object.hasOwn(labels, requestedStatus) ? requestedStatus : undefined); setPage(1); }, [requestedStatus]);
  useEffect(() => {
    if (!linked.data) return;
    setSelected(linked.data); setOperation(reviewer && linked.data.status === 'IN_REVIEW' ? 'review' : undefined);
    transition.resetFields(); transition.setFieldValue('action', 'APPROVE');
  }, [linked.data, reviewer, transition]);
  function closeSelected() {
    setOperation(undefined); setSelected(undefined);
    const next = new URLSearchParams(searchParams); next.delete('article'); setSearchParams(next, { replace: true });
  }
  const posts = useQuery({ queryKey: ['cms', status, page], queryFn: () => contentApi.posts(status, page) });
  const categories = useQuery({ queryKey: ['cms-categories'], queryFn: () => contentApi.categories(true) });
  const history = useQuery({ queryKey: ['cms-history', selected?.id], queryFn: async () => ({ revisions: await contentApi.revisions(selected!.id), approvals: await contentApi.approvals(selected!.id) }), enabled: !!selected });

  const externalNews = useQuery({
    queryKey: ['admin-external-news', extHiddenFilter, extKeyword, extPage],
    queryFn: () =>
      apiClient.getPaginated<ExternalNewsItem>('/admin/external-news', {
        params: {
          hidden: extHiddenFilter,
          q: extKeyword.trim() || undefined,
          page: extPage,
          size: 20,
        },
      }),
    enabled: canModerateExternalNews && activeTab === 'external-news',
  });

  const refresh = async () => { await Promise.all(['cms', 'cms-history', 'cms-linked', 'principal-summary', 'public-articles', 'public-article', 'public-categories', 'public-announcements', 'public-gallery', 'public-post-gallery', 'admin-external-news'].map(key => cache.invalidateQueries({ queryKey: [key] }))); };
  async function run(action: () => Promise<unknown>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try { await action(); await refresh(); void message.success('Đã lưu trên máy chủ'); }
    catch (e) { void message.error(e instanceof Error ? e.message : 'Thao tác thất bại'); }
    finally { pending.current = false; setBusy(false); }
  }
  function edit(p: ContentPost | null) {
    form.resetFields(); setEditing(p);
    form.setFieldsValue(p ?? { channel: 'ARTICLE', category: categories.data?.find(c => c.active)?.id, urgency: 'NORMAL', version: 0, isFeatured: false });
  }
  const content = Form.useWatch('content', form) || '';
  return <Space direction="vertical" style={{ width: '100%' }} size="large">
    <h1>Biên tập &amp; xuất bản</h1>
    {requestedId && !linkedId && <Alert type="error" message="Liên kết bài viết không hợp lệ." />}
    {linked.isFetching && <Alert type="info" message="Đang mở bài viết từ liên kết…" />}
    {linked.error && <Alert type="error" message={linked.error.message} />}
    <Alert type="info" showIcon message="Bản nháp và tệp đính kèm chỉ công khai sau khi BGH duyệt đúng phiên bản. Muốn chỉnh bài đã đăng, cần thu hồi rồi gửi duyệt lại." />
    <Tabs activeKey={activeTab} onChange={setActiveTab} items={[
      { key: 'posts', label: 'Bài viết', children: <Card extra={<Button type="primary" onClick={() => edit(null)}>Soạn bài mới</Button>}>
        <Select allowClear placeholder="Tất cả trạng thái" style={{ width: 220, marginBottom: 16 }} value={status} options={Object.entries(labels).map(([value, label]) => ({ value, label }))} onChange={v => { setStatus(v); setPage(1); const next = new URLSearchParams(searchParams); if (v) next.set('status', v); else next.delete('status'); setSearchParams(next, { replace: true }); }} />
        {posts.error && <Alert type="error" showIcon message={posts.error.message} action={<Button onClick={() => void posts.refetch()}>Thử lại</Button>} />}
        <Table rowKey="id" loading={posts.isLoading} dataSource={posts.data?.data} scroll={{ x: 900 }} pagination={{ current: page, total: posts.data?.meta.totalElements, pageSize: 20, onChange: setPage }} columns={[
          { title: 'Tiêu đề', dataIndex: 'title' }, { title: 'Danh mục', render: (_, p) => <Space wrap>{CATEGORY_LABELS[p.category] || p.categoryLabel || p.category}{categories.data?.some(c => c.id === p.category && !c.active) && <Tag>Đã ẩn công khai</Tag>}</Space> }, { title: 'Tác giả', dataIndex: 'author' }, { title: 'Phiên bản', render: (_, p) => `${p.revision} · v${p.version}` },
          { title: 'Trạng thái', render: (_, p) => <Tag>{labels[p.status] || p.status}</Tag> },
          { title: 'Thao tác', render: (_, p) => <Space wrap>
            {editable(p) && <Button onClick={() => edit(p)}>Sửa</Button>}
            {editable(p) && <Button onClick={() => { setSelected(p); setOperation('submit'); transition.resetFields(); }}>Gửi duyệt</Button>}
            {reviewer && p.status === 'IN_REVIEW' && <Button onClick={() => { setSelected(p); setOperation('review'); transition.resetFields(); transition.setFieldValue('action', 'APPROVE'); }}>Duyệt</Button>}
            {p.status !== 'WITHDRAWN' && <Button danger onClick={() => { setSelected(p); setOperation('withdraw'); transition.resetFields(); }}>Thu hồi</Button>}
            <Button onClick={() => { setSelected(p); setOperation(undefined); }}>Lịch sử / Media</Button>
          </Space> },
        ]} />
      </Card> },
      { key: 'categories', label: 'Danh mục', children: <Card extra={manageCategories && <Button onClick={() => { setEditingCategory(undefined); categoryForm.resetFields(); }}>Thêm danh mục</Button>}>
        <Alert type="info" showIcon style={{ marginBottom: 16 }} message="Ẩn danh mục giữ nguyên bài viết và lịch sử, đồng thời ẩn bài, ảnh và video liên quan khỏi trang công khai. Hiện lại danh mục cho phép các bài đã đăng và được duyệt xuất hiện trở lại." />
        {categories.error && <Alert type="error" message={categories.error.message} />}
        <Table rowKey="id" scroll={{ x: 560 }} dataSource={categories.data} loading={categories.isPending} pagination={false} columns={[{ title: 'Nhóm chuyên mục', render: (_, c) => CATEGORY_LABELS[c.id] || c.name }, { title: 'Tên hiển thị', dataIndex: 'name' }, { title: 'Hoạt động', render: (_, c) => c.active ? 'Có' : 'Ẩn' }, ...(manageCategories ? [{ title: 'Thao tác', render: (_: unknown, c: Category) => <Space wrap><Button onClick={() => { setEditingCategory(c.id); categoryForm.setFieldsValue(c); }}>Sửa</Button><Popconfirm title={c.active ? `Ẩn danh mục ${c.name} và các bài liên quan khỏi trang công khai?` : `Hiện lại danh mục ${c.name}?`} onConfirm={() => run(async () => { await contentApi.saveCategory({ ...c, active: !c.active }); await cache.invalidateQueries({ queryKey: ['cms-categories'] }); if (editingCategory === c.id) categoryForm.setFieldValue('active', !c.active); })}><Button danger={c.active} loading={busy}>{c.active ? 'Ẩn' : 'Hiện lại'}</Button></Popconfirm></Space> }] : [])]} />
        {manageCategories && <Form form={categoryForm} layout="inline" style={{ marginTop: 20 }} onFinish={v => void run(async () => { await contentApi.saveCategory({ ...v, id: v.id.trim(), name: v.name.trim() }); await cache.invalidateQueries({ queryKey: ['cms-categories'] }); setEditingCategory(undefined); categoryForm.resetFields(); })}>
          <Form.Item name="id" label="Mã" rules={[{ required: true, whitespace: true }, { pattern: /^[A-Z0-9_]{1,32}$/, message: 'Chữ hoa, số, gạch dưới' }, { validator: (_, value) => !editingCategory && categories.data?.some(c => c.id === value) ? Promise.reject(new Error('Mã đã tồn tại; chọn Sửa để cập nhật danh mục.')) : Promise.resolve() }]}><Input disabled={!!editingCategory} maxLength={32} /></Form.Item>
          <Form.Item name="name" label="Tên" rules={[{ required: true, whitespace: true }]}><Input maxLength={128} /></Form.Item>
          <Form.Item name="active" label="Hoạt động" valuePropName="checked" initialValue={true}><Switch /></Form.Item><Button htmlType="submit" loading={busy}>Lưu danh mục</Button>
        </Form>}
      </Card> },
      ...(canModerateExternalNews ? [{
        key: 'external-news',
        label: 'Tin tự động',
        children: <Card>
          <Space wrap style={{ marginBottom: 16 }}>
            <Select
              allowClear
              placeholder="Trạng thái hiển thị"
              style={{ width: 220 }}
              value={extHiddenFilter === undefined ? undefined : extHiddenFilter ? 'HIDDEN' : 'VISIBLE'}
              options={[
                { value: 'VISIBLE', label: 'Đang hiển thị công khai' },
                { value: 'HIDDEN', label: 'Đã ẩn khỏi trang chủ' },
              ]}
              onChange={(val) => {
                setExtHiddenFilter(val === undefined ? undefined : val === 'HIDDEN');
                setExtPage(1);
              }}
            />
            <Input.Search
              allowClear
              placeholder="Tìm tiêu đề tin tự động..."
              style={{ width: 280 }}
              onSearch={(val) => {
                setExtKeyword(val);
                setExtPage(1);
              }}
            />
          </Space>
          {externalNews.error && <Alert type="error" showIcon style={{ marginBottom: 16 }} message={externalNews.error.message} action={<Button onClick={() => void externalNews.refetch()}>Thử lại</Button>} />}
          <Table<ExternalNewsItem>
            rowKey="id"
            loading={externalNews.isLoading}
            dataSource={externalNews.data?.data}
            scroll={{ x: 900 }}
            pagination={{ current: extPage, pageSize: 20, total: externalNews.data?.meta.totalElements, onChange: setExtPage }}
            columns={[
              {
                title: 'Tiêu đề bản tin đồng bộ',
                render: (_, item) => (
                  <div>
                    <a href={item.externalUrl} target="_blank" rel="noreferrer">{item.title}</a>
                    {item.hiddenReason && <div style={{ fontSize: 12, color: '#dc2626' }}>Lý do ẩn: {item.hiddenReason}</div>}
                  </div>
                ),
              },
              { title: 'Nguồn', dataIndex: 'sourceName', width: 220 },
              { title: 'Ngày đăng', dataIndex: 'listedDateText', width: 150 },
              {
                title: 'Hiển thị',
                width: 130,
                render: (_, item) => item.hidden ? <Tag color="red">Đã ẩn</Tag> : <Tag color="green">Công khai</Tag>,
              },
              {
                title: 'Thao tác',
                width: 140,
                render: (_, item) => item.hidden ? (
                  <Button
                    size="small"
                    loading={busy}
                    onClick={() => void run(async () => {
                      await apiClient.put(`/admin/external-news/${item.id}/visibility`, {
                        version: item.version,
                        hidden: false,
                        reason: null,
                      });
                    })}
                  >
                    Hiện lại
                  </Button>
                ) : (
                  <Button
                    size="small"
                    danger
                    onClick={() => {
                      setHidingNews(item);
                      hideForm.resetFields();
                    }}
                  >
                    Ẩn tin
                  </Button>
                ),
              },
            ]}
          />
        </Card>,
      }] : []),
    ]} />
    <Modal title={editing ? 'Sửa bản nháp' : 'Soạn bài mới'} open={editing !== undefined} onCancel={() => { if (!pending.current) setEditing(undefined); }} width={900} confirmLoading={busy} onOk={() => form.submit()} okText="Lưu nháp" destroyOnClose>
      <Form form={form} layout="vertical" onFinish={v => void run(async () => { await contentApi.save(v, editing?.id); setEditing(undefined); })}>
        <Form.Item name="version" hidden><Input /></Form.Item>
        <Form.Item name="title" label="Tiêu đề" rules={[{ required: true, whitespace: true }]}><Input maxLength={200} onChange={e => { if (!editing) form.setFieldValue('slug', slug(e.target.value)); }} /></Form.Item>
        <Form.Item name="slug" label="Đường dẫn ngắn" rules={[{ required: true }, { pattern: /^[a-z0-9]+(?:-[a-z0-9]+)*$/ }]}><Input maxLength={240} /></Form.Item>
        <Space wrap><Form.Item name="category" label="Danh mục" rules={[{ required: true }]}><Select style={{ width: 220 }} options={categories.data?.filter(c => c.active).map(c => ({ value: c.id, label: c.name }))} /></Form.Item>
          <Form.Item name="channel" label="Kênh" rules={[{ required: true }]}><Select style={{ width: 190 }} options={[['ARTICLE', 'Tin tức'], ['ANNOUNCEMENT', 'Thông báo'], ['DEPARTMENT_FEED', 'Tin từ Sở'], ['CULTURE', 'Không gian văn hóa']].map(([value, label]) => ({ value, label }))} /></Form.Item>
          <Form.Item name="urgency" label="Mức độ"><Select style={{ width: 140 }} options={Object.entries(URGENCY_LABELS).map(([value, label]) => ({ value, label }))} /></Form.Item><Form.Item name="isFeatured" label="Nổi bật" valuePropName="checked"><Switch /></Form.Item></Space>
        <Form.Item name="summary" label="Tóm tắt" rules={[{ required: true, whitespace: true }]}><Input.TextArea rows={2} maxLength={2000} /></Form.Item>
        <Form.Item name="content" label="Nội dung (## tiêu đề, **in đậm**, *in nghiêng*, - danh sách, > trích dẫn)" rules={[{ required: true, whitespace: true }]}><Input.TextArea rows={12} maxLength={100000} /></Form.Item>
        <Button onClick={() => setPreview(!preview)}>Xem trước định dạng</Button>{preview && <RichText text={content} />}
        <Form.Item name="sourceUrl" label="Nguồn HTTPS"><Input /></Form.Item>
        <Form.Item name="imageFileId" label="Mã ảnh bìa (ảnh tải lên riêng tư)"><Input readOnly allowClear /></Form.Item>
        <Upload disabled={busy} accept="image/png,image/jpeg" showUploadList={false} beforeUpload={file => { void run(async () => { const f = await attendanceApi.upload(file); form.setFieldValue('imageFileId', f.id); }); return false; }}><Button loading={busy}>Tải ảnh bìa</Button></Upload>
      </Form>
    </Modal>
    <Modal open={!!operation} title={operation === 'review' ? 'BGH phê duyệt' : operation === 'submit' ? 'Gửi BGH duyệt' : 'Thu hồi bài'} onCancel={() => { if (!pending.current) closeSelected(); }} confirmLoading={busy} onOk={() => transition.submit()}>
      {operation === 'review' && selected && <div style={{ maxHeight: 280, overflowY: 'auto', marginBottom: 16 }}><h3>{selected.title}</h3><p>{selected.summary}</p><RichText text={selected.content} /></div>}
      <Form form={transition} layout="vertical" onFinish={v => void run(async () => { if (!selected) return; if (operation === 'submit') await contentApi.submit(selected.id, selected.version, v.notes); else if (operation === 'withdraw') await contentApi.withdraw(selected.id, selected.version, v.notes); else await contentApi.review(selected.id, selected.version, v.action, v.notes, v.scheduledAt ? new Date(v.scheduledAt).toISOString() : undefined); closeSelected(); })}>
        {operation === 'review' && <><Form.Item name="action" label="Quyết định" rules={[{ required: true }]}><Select options={[['APPROVE', 'Duyệt'], ['REQUEST_CHANGES', 'Yêu cầu sửa'], ['REJECT', 'Từ chối']].map(([value, label]) => ({ value, label }))} /></Form.Item><Form.Item name="scheduledAt" label="Lên lịch (giờ địa phương, để trống đăng ngay)" rules={[{ validator: (_, v?: string) => !v || new Date(v).getTime() > Date.now() ? Promise.resolve() : Promise.reject(new Error('Thời điểm hẹn đăng phải ở tương lai')) }]}><Input type="datetime-local" /></Form.Item></>}
        <Form.Item name="notes" label="Ghi chú / lý do" rules={[{ required: true, whitespace: true }]}><Input.TextArea rows={3} maxLength={2000} /></Form.Item>
      </Form>
    </Modal>
    <Modal open={!!selected && !operation} title={selected?.title} width={900} footer={null} onCancel={() => { if (!pending.current) closeSelected(); }}>
      {history.error && <Alert type="error" message={history.error.message} />}
      <h3>Phiên bản</h3><Table rowKey="revision" scroll={{ x: 480 }} dataSource={history.data?.revisions} loading={history.isLoading} columns={[{ title: 'Lần', dataIndex: 'revision' }, { title: 'Tiêu đề', dataIndex: 'title' }, { title: 'Thời gian', dataIndex: 'createdAt' }]} />
      <h3>Phê duyệt</h3><Table rowKey={r => `${r.createdAt}-${r.action}`} scroll={{ x: 540 }} dataSource={history.data?.approvals} columns={[{ title: 'Lần', dataIndex: 'revision' }, { title: 'Thao tác', render: (_, r) => APPROVAL_ACTION_LABELS[r.action] ?? r.action }, { title: 'Người', dataIndex: 'actorId' }, { title: 'Ghi chú', dataIndex: 'notes' }]} />
      {selected && editable(selected) && <><h3>Thêm ảnh / video hoạt động vào bản nháp</h3><Form form={mediaForm} layout="vertical" onFinish={v => void run(async () => { await contentApi.addGallery(selected.id, selected.version, v.caption.trim(), mediaFile, v.videoUrl); closeSelected(); setMediaFile(undefined); mediaForm.resetFields(); })}>
        <Form.Item name="caption" label="Chú thích" rules={[{ required: true, whitespace: true }]}><Input maxLength={500} /></Form.Item><Form.Item name="videoUrl" label="Liên kết YouTube HTTPS (hoặc tải ảnh)"><Input /></Form.Item>
        <Upload accept="image/png,image/jpeg" showUploadList={false} beforeUpload={f => { void run(async () => { setMediaFile((await attendanceApi.upload(f)).id); }); return false; }}><Button>Tải ảnh</Button></Upload>{mediaFile && <Tag>Đã tải ảnh</Tag>}<Button htmlType="submit" loading={busy}>Thêm vào phiên bản</Button>
      </Form></>}
    </Modal>
    <Modal
      open={!!hidingNews}
      title="Ẩn bản tin đồng bộ khỏi trang công khai"
      onCancel={() => { if (!pending.current) setHidingNews(undefined); }}
      confirmLoading={busy}
      okText="Xác nhận ẩn tin"
      cancelText="Hủy"
      onOk={() => hideForm.submit()}
      destroyOnClose
    >
      <p style={{ marginBottom: 12 }}><strong>{hidingNews?.title}</strong></p>
      <Form
        form={hideForm}
        layout="vertical"
        onFinish={(v) => void run(async () => {
          if (!hidingNews) return;
          await apiClient.put(`/admin/external-news/${hidingNews.id}/visibility`, {
            version: hidingNews.version,
            hidden: true,
            reason: v.reason.trim(),
          });
          setHidingNews(undefined);
        })}
      >
        <Form.Item
          name="reason"
          label="Lý do ẩn tin (ghi vào nhật ký kiểm toán)"
          rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập lý do ẩn tin' }]}
        >
          <Input.TextArea rows={3} maxLength={500} placeholder="VD: Tin trùng lặp hoặc không thuộc đối tượng THPT..." />
        </Form.Item>
      </Form>
    </Modal>
  </Space>;
}
