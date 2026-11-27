import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, App, Button, Card, Form, Input, Modal, Select, Space, Table, Tabs, Tag, Upload } from 'antd';
import { useAuth } from '../context/useAuth';
import { libraryApi, type LibraryDocument, type DocumentInput, type Borrowing } from '../api/library';
import { AsyncStateView } from '../components/common/AsyncStateView';
export function LibraryPage() {
  const { user } = useAuth(); const { message } = App.useApp(); const cache = useQueryClient();
  const manager = user?.grants.some(g => ['principal', 'thu_thu'].includes(g.roleId) && g.scopeType === 'GLOBAL' && g.scopeId === '*');
  const editor = manager || user?.grants.some(g => g.roleId === 'admin' && g.scopeType === 'GLOBAL' && g.scopeId === '*');
  const [tab, setTab] = useState('catalog'); const [page, setPage] = useState(1); const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<LibraryDocument | null>(); const [action, setAction] = useState<{ doc?: LibraryDocument; borrow?: Borrowing; name: string }>();
  const [historyDocument, setHistoryDocument] = useState<LibraryDocument>();
  const [busy, setBusy] = useState(false); const pending = useRef(false); const [form] = Form.useForm<DocumentInput>(); const [actionForm] = Form.useForm();
  const docs = useQuery({ queryKey: ['library', user?.id, tab, query, page], queryFn: () => libraryApi.documents(query, page, tab === 'manage'), enabled: tab !== 'borrowing' && (tab !== 'manage' || !!editor) });
  const borrowing = useQuery({ queryKey: ['borrowings', user?.id, page], queryFn: () => libraryApi.borrowings(page), enabled: !!user && tab === 'borrowing' });
  const history = useQuery({ queryKey: ['library', 'revisions', user?.id, historyDocument?.id], queryFn: () => libraryApi.revisions(historyDocument!.id), enabled: !!editor && tab === 'manage' && !!historyDocument });
  const refresh = async () => { await cache.invalidateQueries({ queryKey: ['library'] }); await cache.invalidateQueries({ queryKey: ['borrowings'] }); };
  async function run(fn: () => Promise<unknown>) { if (pending.current) return; pending.current = true; setBusy(true); try { await fn(); await refresh(); void message.success('Đã lưu trên máy chủ'); } catch (e) { void message.error(e instanceof Error ? e.message : 'Thao tác thất bại'); } finally { pending.current = false; setBusy(false); } }
  function edit(d: LibraryDocument | null) {
    form.resetFields();
    const expires = d?.expiresAt ? new Date(d.expiresAt) : null;
    form.setFieldsValue(d ? { ...d, expiresAt: expires ? new Date(expires.getTime() - expires.getTimezoneOffset() * 60000).toISOString().slice(0, 19) : null } : { version: 0, rules: [{ scopeType: 'AUTHENTICATED', scopeId: '*' }] });
    setEditing(d);
  }
  function open(name: string, doc?: LibraryDocument, borrow?: Borrowing) { actionForm.resetFields(); actionForm.setFieldValue('dueDate', borrow?.dueDate); setAction({ name, doc, borrow }); }
  return <Space direction="vertical" style={{ width: '100%' }} size="large"><h1>Thư viện số & Mượn sách</h1>
    {!user && <Alert type="info" message={<span>Đang xem tài liệu công khai. <Link to="/login">Đăng nhập</Link> để xem tài liệu đúng phạm vi và đăng ký mượn sách.</span>} />}
    <Tabs activeKey={tab} onChange={v => { setTab(v); setPage(1); }} items={[{ key: 'catalog', label: 'Danh mục tài liệu' }, ...(user ? [{ key: 'borrowing', label: 'Yêu cầu mượn sách' }] : []), ...(editor ? [{ key: 'manage', label: 'Biên tập / Duyệt' }] : [])]} />
    {tab !== 'borrowing' ? <Card extra={tab === 'manage' ? <Button type="primary" onClick={() => edit(null)}>Thêm tài liệu / sách</Button> : null}>
      <Input.Search aria-label="Tìm tài liệu" placeholder="Tìm theo tiêu đề" onSearch={v => { setQuery(v); setPage(1); }} style={{ maxWidth: 360, marginBottom: 16 }} allowClear />
      <AsyncStateView loading={docs.isLoading} error={docs.error} onRetry={() => void docs.refetch()}>
        <Table rowKey="id" dataSource={docs.data?.data} scroll={{ x: 700 }} pagination={{ current: page, pageSize: 20, total: docs.data?.meta.totalElements, onChange: setPage }} columns={[
          { title: 'Tài liệu', render: (_, d) => <><strong>{d.title}</strong><p>{d.description}</p>{tab === 'manage' && <><div>Phiên bản {d.revision}</div>{d.reviewNotes && <p>Ghi chú xử lý: {d.reviewNotes}</p>}</>}</> }, { title: 'Danh mục', dataIndex: 'category' },
          { title: 'Trạng thái', render: (_, d) => <Tag>{d.status}</Tag> },
          { title: 'Thao tác', render: (_, d) => <Space wrap>
            {d.status === 'PUBLISHED' && d.fileId && <a href={`/api/v1/public/documents/${d.id}/download`}>Tải tài liệu</a>}
            {tab === 'catalog' && user && <Button onClick={() => open('borrow', d)}>Đăng ký mượn</Button>}
            {tab === 'manage' && <>
              {!['PUBLISHED', 'IN_REVIEW'].includes(d.status) && <><Button onClick={() => edit(d)}>Sửa</Button><Button onClick={() => open('submit', d)}>Gửi duyệt</Button></>}
              {manager && d.status === 'IN_REVIEW' && <><Button onClick={() => open('APPROVE', d)}>Duyệt</Button><Button danger onClick={() => open('REJECT', d)}>Từ chối</Button></>}
              {d.status !== 'WITHDRAWN' && <Button danger onClick={() => open('withdraw', d)}>Thu hồi</Button>}
              <Button onClick={() => setHistoryDocument(d)}>Lịch sử phiên bản</Button>
            </>}
          </Space> },
        ]} />
      </AsyncStateView>
    </Card> : <Card><AsyncStateView loading={borrowing.isLoading} error={borrowing.error}>
      <Table rowKey="id" dataSource={borrowing.data?.data} pagination={{ current: page, pageSize: 20, total: borrowing.data?.meta.totalElements, onChange: setPage }} columns={[
        { title: 'Sách', dataIndex: 'title' }, { title: 'Người mượn', dataIndex: 'requesterName' }, { title: 'Trạng thái', dataIndex: 'status' }, { title: 'Hạn trả', dataIndex: 'dueDate' }, { title: 'Ghi chú', dataIndex: 'notes' },
        { title: 'Xử lý', render: (_, b) => <Space wrap>{(manager ? ({ PENDING: ['APPROVED', 'REJECTED', 'CANCELLED'], APPROVED: ['BORROWED', 'CANCELLED'], BORROWED: ['RETURNED'] } as Record<string, string[]>)[b.status] || [] : ['PENDING', 'APPROVED'].includes(b.status) ? ['CANCELLED'] : []).map(s => <Button key={s} onClick={() => open(s, undefined, b)}>{({ APPROVED: 'Chấp nhận', REJECTED: 'Từ chối', BORROWED: 'Đã giao sách', RETURNED: 'Đã trả', CANCELLED: 'Hủy' } as Record<string, string>)[s]}</Button>)}</Space> },
      ]} />
    </AsyncStateView></Card>}
    <Modal open={!!historyDocument && !!editor && tab === 'manage'} title={`Lịch sử phiên bản: ${historyDocument?.title ?? ''}`} footer={null} width={760} onCancel={() => setHistoryDocument(undefined)}>
      <AsyncStateView loading={history.isLoading} error={history.error} onRetry={() => void history.refetch()}>
        <Table rowKey="id" dataSource={history.data} scroll={{ x: 600 }} columns={[
          { title: 'Phiên bản', dataIndex: 'revision' }, { title: 'Tiêu đề', dataIndex: 'title' }, { title: 'Người sửa (ID)', dataIndex: 'actorId' },
          { title: 'Thời gian', render: (_, r) => new Date(r.createdAt).toLocaleString('vi-VN') },
        ]} expandable={{ expandedRowRender: r => <p>{r.description}</p> }} />
      </AsyncStateView>
    </Modal>
    <Modal open={editing !== undefined} title="Biên tập tài liệu" width={760} onCancel={() => { if (!pending.current) setEditing(undefined); }} onOk={() => form.submit()} confirmLoading={busy}>
      <Form form={form} layout="vertical" onFinish={v => void run(async () => { await libraryApi.save({ ...v, fileId: v.fileId || null, expiresAt: v.expiresAt ? new Date(v.expiresAt).toISOString() : null }, editing?.id); setEditing(undefined); })}>
        <Form.Item name="version" hidden><Input /></Form.Item><Form.Item name="title" label="Tiêu đề" rules={[{ required: true }]}><Input maxLength={200} /></Form.Item>
        <Form.Item name="category" label="Danh mục" rules={[{ required: true }]}><Input maxLength={100} /></Form.Item><Form.Item name="description" label="Mô tả" rules={[{ required: true }]}><Input.TextArea rows={4} maxLength={4000} /></Form.Item>
        <Form.Item name="expiresAt" label="Hết hiệu lực (giờ địa phương)"><Input type="datetime-local" step="1" /></Form.Item>
        <Form.Item name="fileId" label="Tệp PDF / ảnh (để trống nếu chỉ có sách giấy)"><Input readOnly allowClear /></Form.Item>
        <Upload disabled={busy} accept="application/pdf,.docx,image/png,image/jpeg" showUploadList={false} beforeUpload={f => { void run(async () => form.setFieldValue('fileId', (await libraryApi.upload(f)).id)); return false; }}><Button loading={busy}>Tải PDF / DOCX / ảnh</Button></Upload>
        <Form.List name="rules">{(fields, { add, remove }) => <><h3>Phạm vi được xem và tải (một trong các điều kiện)</h3>{fields.map(f => <Space key={f.key} align="baseline"><Form.Item name={[f.name, 'scopeType']} rules={[{ required: true }]}><Select style={{ width: 200 }} options={['PUBLIC', 'AUTHENTICATED', 'ROLE', 'CLASS', 'DEPARTMENT'].map(value => ({ value }))} /></Form.Item><Form.Item name={[f.name, 'scopeId']} rules={[{ required: true }]}><Input placeholder="* hoặc mã vai trò/lớp/tổ" /></Form.Item><Button danger onClick={() => remove(f.name)}>Bỏ</Button></Space>)}<Button onClick={() => add({ scopeType: 'ROLE', scopeId: '' })}>Thêm phạm vi</Button></>}</Form.List>
      </Form>
    </Modal>
    <Modal open={!!action} title="Xác nhận thao tác" onCancel={() => { if (!pending.current) setAction(undefined); }} confirmLoading={busy} onOk={() => actionForm.submit()}><Form form={actionForm} layout="vertical" onFinish={v => void run(async () => { if (!action) return; if (action.borrow) await libraryApi.reviewBorrow(action.borrow, action.name, v.notes, v.dueDate); else if (action.doc) { if (action.name === 'borrow') await libraryApi.borrow(action.doc.id, v.notes); else if (['APPROVE', 'REJECT'].includes(action.name)) await libraryApi.review(action.doc, action.name, v.notes); else await libraryApi.transition(action.doc, action.name, v.notes); } setAction(undefined); })}>
      <Form.Item name="notes" label="Lý do / ghi chú" rules={[{ required: true, whitespace: true }]}><Input.TextArea maxLength={2000} /></Form.Item>
      {action?.borrow && ['APPROVED', 'BORROWED'].includes(action.name) && <Form.Item name="dueDate" label="Hạn trả" rules={[{ required: true }]}><Input type="date" /></Form.Item>}
    </Form></Modal>
  </Space>;
}
