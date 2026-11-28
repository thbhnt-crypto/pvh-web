import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, App, Button, Card, Col, Form, Input, InputNumber, Modal, Popconfirm, Row, Select, Space, Statistic, Steps, Table, Tabs, Tag } from 'antd';
import { youthApi as api, type Branch, type YouthMember, type Activity, type ActivityRecord, type Honor, type Achievement } from '../../api/youth';
import { academicApi } from '../../api/academic';
import { useAuth } from '../../context/useAuth';
import { AsyncStateView } from '../../components/common/AsyncStateView';
import { RichText } from '../../components/common/RichText';

const MEMBER_STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Đang sinh hoạt',
  TRANSFERRED: 'Chuyển sinh hoạt',
  INACTIVE: 'Ngừng sinh hoạt',
};
const ACTIVITY_STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Bản nháp',
  SUBMITTED: 'Chờ duyệt',
  SECRETARY_APPROVED: 'Bí thư đã duyệt',
  APPROVED: 'BGH đã duyệt',
  REJECTED: 'Từ chối',
  CANCELLED: 'Đã hủy',
};
const ACTIVITY_STATUS_COLORS: Record<string, string> = {
  DRAFT: 'default',
  SUBMITTED: 'gold',
  SECRETARY_APPROVED: 'cyan',
  APPROVED: 'green',
  REJECTED: 'red',
  CANCELLED: 'volcano',
};
const HONOR_STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Bản nháp',
  SUBMITTED: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  PUBLISHED: 'Đã công bố',
  REJECTED: 'Từ chối',
  WITHDRAWN: 'Đã thu hồi',
};
const ATTENDANCE_LABELS: Record<string, string> = {
  PRESENT: 'Có mặt',
  ABSENT: 'Vắng KP',
  EXCUSED: 'Vắng CP',
  UNRECORDED: 'Chưa điểm danh',
};
const YOUTH_AUDIT_ACTION_LABELS: Record<string, string> = {
  BRANCH_SAVED: 'Cập nhật chi đoàn',
  MEMBER_SAVED: 'Cập nhật đoàn viên',
  MEMBER_ARCHIVED: 'Ngừng sinh hoạt đoàn viên',
  ACTIVITY_SAVED: 'Lưu kế hoạch hoạt động',
  ACTIVITY_SUBMIT: 'Gửi duyệt hoạt động',
  ACTIVITY_SECRETARY_APPROVE: 'Bí thư duyệt hoạt động',
  ACTIVITY_APPROVE: 'BGH phê duyệt hoạt động',
  ACTIVITY_REJECT: 'Từ chối hoạt động',
  ACTIVITY_CANCEL: 'Hủy hoạt động',
  ACTIVITY_ATTENDANCE_SAVED: 'Điểm danh hoạt động',
  YOUTH_ACTIVITY_CREATED: 'Lập kế hoạch hoạt động',
  YOUTH_ACTIVITY_UPDATED: 'Cập nhật kế hoạch hoạt động',
  YOUTH_ACTIVITY_CANCELLED: 'Hủy kế hoạch hoạt động',
  EMULATION_RECORDED: 'Ghi nhận điểm thi đua',
  HONOR_SAVED: 'Lưu hồ sơ bảng vàng',
  HONOR_SUBMIT: 'Gửi xét duyệt bảng vàng',
  HONOR_APPROVE: 'Duyệt bảng vàng',
  HONOR_PUBLISH: 'Công bố bảng vàng',
  HONOR_REJECT: 'Từ chối bảng vàng',
  HONOR_WITHDRAW: 'Thu hồi bảng vàng',
  ACHIEVEMENT_SAVED: 'Cập nhật thành tích trường',
  ACHIEVEMENT_WITHDRAWN: 'Thu hồi thành tích trường',
};
const YOUTH_RESOURCE_LABELS: Record<string, string> = {
  YOUTH_BRANCH: 'Chi đoàn',
  YOUTH_MEMBER: 'Đoàn viên',
  YOUTH_ACTIVITY: 'Hoạt động Đoàn',
  YOUTH_EMULATION: 'Thi đua tuần',
  YOUTH_HONOR: 'Bảng vàng',
  HONOR_ROLL: 'Bảng vàng',
  SCHOOL_ACHIEVEMENT: 'Thành tích nhà trường',
};

const todayIso = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

function snapToMonday(isoDate?: string): string | undefined {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return undefined;
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return undefined;
  const day = d.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().slice(0, 10);
}

function useAction() {
  const [busy, setBusy] = useState(false);
  const lockRef = useRef(false);
  const cache = useQueryClient();
  const { message } = App.useApp();
  async function run(fn: () => Promise<unknown>) {
    if (lockRef.current) return;
    lockRef.current = true;
    setBusy(true);
    try {
      await fn();
      await cache.invalidateQueries({ queryKey: ['youth'] });
      void message.success('Đã lưu trên máy chủ');
    } catch (e) {
      void message.error(e instanceof Error ? e.message : 'Thao tác thất bại');
    } finally {
      lockRef.current = false;
      setBusy(false);
    }
  }
  return { run, busy };
}

const local = (value: string) => {
  const d = new Date(value);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

function BranchesMembers({ year, branches, manage }: { year?: number; branches: Branch[]; manage: boolean }) {
  const [page, setPage] = useState(1);
  const [branchId, setBranch] = useState<number>();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<string>();
  const [editBranch, setEditBranch] = useState<Branch | null>();
  const [editMember, setEditMember] = useState<YouthMember | null>();
  const [branchForm] = Form.useForm();
  const [memberForm] = Form.useForm();
  const { run, busy } = useAction();
  const { message } = App.useApp();
  const [memberYear, setMemberYear] = useState(year);
  const years = useQuery({ queryKey: ['academic', 'years'], queryFn: academicApi.years });
  const memberBranches = useQuery({ queryKey: ['youth', 'branches', memberYear], queryFn: () => api.branches(memberYear), enabled: manage && !!memberYear && editMember !== undefined });
  const classOptions = useQuery({ queryKey: ['academic', 'classes', year], queryFn: () => academicApi.classes({ academicYearId: year, size: 100 }), enabled: manage && !!year });
  const members = useQuery({ queryKey: ['youth', 'members', year, branchId, search, status, page], queryFn: () => api.members(branchId, search, status, page, year), enabled: !!year });
  const selectedBranch = Form.useWatch('branchId', memberForm);
  const selectedClass = Form.useWatch('classId', branchForm);
  const candidates = useQuery({ queryKey: ['youth', 'candidates', selectedBranch], queryFn: () => api.candidates(selectedBranch!), enabled: !!selectedBranch && editMember !== undefined });
  const secretaryBranch = branches.find(b => b.classId === selectedClass);
  const secretaries = useQuery({ queryKey: ['youth', 'candidates', secretaryBranch?.id], queryFn: () => api.candidates(secretaryBranch!.id), enabled: !!secretaryBranch && editBranch !== undefined });
  const maxJoinedDate = todayIso();
  return (
    <Space direction="vertical" style={{ width: '100%' }}>
      <Card title="Chi đoàn theo năm học" extra={manage && <Button onClick={() => { setEditBranch(null); branchForm.resetFields(); }}>Thêm chi đoàn</Button>}>
        <Table rowKey="id" scroll={{ x: 640 }} dataSource={branches} pagination={false} columns={[
          { title: 'Lớp', dataIndex: 'className' },
          { title: 'Bí thư', dataIndex: 'secretaryName' },
          { title: 'Đoàn viên hoạt động', dataIndex: 'memberCount' },
          { title: 'Xếp loại', dataIndex: 'rating' },
          ...(manage ? [{ title: 'Sửa', render: (_: unknown, b: Branch) => <Button onClick={() => { setEditBranch(b); branchForm.setFieldsValue(b); }}>Sửa</Button> }] : []),
        ]} />
      </Card>
      <Card title="Hồ sơ đoàn viên" extra={manage && <Button onClick={() => { setEditMember(null); setMemberYear(year); memberForm.resetFields(); memberForm.setFieldsValue({ branchId, status: 'ACTIVE', version: 0 }); }}>Thêm đoàn viên</Button>}>
        <Space wrap style={{ marginBottom: 16 }}>
          <Select allowClear placeholder="Chi đoàn" style={{ width: 150 }} value={branchId} options={branches.map(b => ({ value: b.id, label: b.className }))} onChange={v => { setBranch(v); setPage(1); }} />
          <Input.Search placeholder="Tên, mã học sinh, thẻ Đoàn" onSearch={v => { setSearch(v); setPage(1); }} />
          <Select allowClear placeholder="Trạng thái" style={{ width: 170 }} value={status} options={Object.entries(MEMBER_STATUS_LABELS).map(([value, label]) => ({ value, label }))} onChange={v => { setStatus(v); setPage(1); }} />
        </Space>
        <AsyncStateView loading={members.isLoading} error={members.error}>
          <Table rowKey="id" dataSource={members.data?.data} scroll={{ x: 750 }} pagination={{ current: page, total: members.data?.meta.totalElements, pageSize: 20, onChange: setPage }} columns={[
            { title: 'Mã HS', dataIndex: 'studentCode' },
            { title: 'Họ tên', dataIndex: 'fullName' },
            { title: 'Lớp', dataIndex: 'className' },
            { title: 'Mã thẻ', dataIndex: 'cardCode' },
            { title: 'Ngày vào', dataIndex: 'joinedDate' },
            {
              title: 'Trạng thái',
              render: (_, m) => (
                <Tag color={m.status === 'ACTIVE' ? 'green' : m.status === 'TRANSFERRED' ? 'blue' : 'default'}>
                  {MEMBER_STATUS_LABELS[m.status] ?? m.status}
                </Tag>
              ),
            },
            ...(manage ? [{
              title: 'Thao tác',
              render: (_: unknown, m: YouthMember) => (
                <Space>
                  <Button onClick={() => { setEditMember(m); setMemberYear(year); memberForm.setFieldsValue(m); }}>Sửa / Chuyển chi đoàn</Button>
                  <Popconfirm title="Ngừng hoạt động đoàn viên? Hồ sơ và lịch sử vẫn được giữ." onConfirm={() => void run(() => api.archive(m))}>
                    <Button danger loading={busy}>Ngừng</Button>
                  </Popconfirm>
                </Space>
              ),
            }] : []),
          ]} />
        </AsyncStateView>
      </Card>
      <Modal title="Chi đoàn" open={editBranch !== undefined} onCancel={() => setEditBranch(undefined)} onOk={() => branchForm.submit()} confirmLoading={busy}>
        <Form form={branchForm} layout="vertical" onFinish={v => void run(async () => { await api.saveBranch({ ...v, secretaryId: v.secretaryId || null, version: editBranch?.version || 0 }, editBranch?.id); setEditBranch(undefined); })}>
          <Form.Item name="classId" label="Lớp" rules={[{ required: true }]}><Select disabled={!!editBranch} options={classOptions.data?.data.map(c => ({ value: c.id, label: c.name }))} /></Form.Item>
          <Form.Item name="secretaryId" label="Bí thư (tạo chi đoàn trước rồi chọn học sinh)"><Select allowClear showSearch optionFilterProp="label" options={secretaries.data?.map(s => ({ value: s.id, label: `${s.studentCode} · ${s.fullName}` }))} /></Form.Item>
          <Form.Item name="rating" label="Xếp loại"><Input maxLength={100} /></Form.Item>
        </Form>
      </Modal>
      <Modal title="Hồ sơ đoàn viên" open={editMember !== undefined} onCancel={() => setEditMember(undefined)} onOk={() => memberForm.submit()} confirmLoading={busy}>
        <Form form={memberForm} layout="vertical" onFinish={v => void run(async () => { await api.saveMember({ ...v, cardCode: v.cardCode.trim(), version: editMember?.version || 0 }, editMember?.id); setEditMember(undefined); })}>
          <Form.Item label="Năm học của chi đoàn đích"><Select value={memberYear} options={years.data?.map(y => ({ value: y.id, label: y.name }))} onChange={v => { setMemberYear(v); memberForm.setFieldValue('branchId', undefined); if (!editMember) memberForm.setFieldValue('studentId', undefined); }} /></Form.Item>
          {memberBranches.error && <Alert type="error" message={memberBranches.error.message} />}
          <Form.Item name="branchId" label="Chi đoàn" rules={[{ required: true }]}><Select loading={memberBranches.isLoading} options={memberBranches.data?.map(b => ({ value: b.id, label: b.className }))} onChange={() => { if (!editMember) memberForm.setFieldValue('studentId', undefined); }} /></Form.Item>
          <Form.Item name="studentId" label="Học sinh" rules={[{ required: true }]}><Select disabled={!!editMember} showSearch optionFilterProp="label" options={[...(editMember ? [{ value: editMember.studentId, label: `${editMember.studentCode} · ${editMember.fullName}` }] : []), ...(candidates.data || []).filter(s => s.id !== editMember?.studentId).map(s => ({ value: s.id, label: `${s.studentCode} · ${s.fullName}` }))]} /></Form.Item>
          <Form.Item name="cardCode" label="Mã thẻ Đoàn" rules={[{ required: true, whitespace: true }, { pattern: /^[A-Z0-9-]{3,64}$/, message: 'Gồm chữ in hoa, chữ số hoặc gạch ngang (3–64 ký tự)' }]}><Input maxLength={64} /></Form.Item>
          <Button loading={busy} onClick={() => void run(async () => { const code = memberForm.getFieldValue('cardCode'); if (!code) return; const r = await api.card(code); void message.info(r.available ? 'Mã chưa được sử dụng' : 'Mã đã có trong hồ sơ'); })}>Kiểm tra mã</Button>
          <Form.Item
            name="joinedDate"
            label="Ngày vào Đoàn"
            rules={[
              { required: true, message: 'Vui lòng chọn ngày vào Đoàn' },
              {
                validator(_, val?: string) {
                  if (!val) return Promise.resolve();
                  if (val > maxJoinedDate) return Promise.reject(new Error('Ngày vào Đoàn không vượt quá hôm nay'));
                  return Promise.resolve();
                },
              },
            ]}
          >
            <Input type="date" max={maxJoinedDate} />
          </Form.Item>
          <Form.Item name="status" label="Trạng thái" rules={[{ required: true }]}><Select options={Object.entries(MEMBER_STATUS_LABELS).map(([value, label]) => ({ value, label }))} /></Form.Item>
        </Form>
      </Modal>
    </Space>
  );
}

function ActivityAttendance({ activity }: { activity: Activity }) {
  const q = useQuery({ queryKey: ['youth', 'attendance', activity.id], queryFn: () => api.attendance(activity.id) });
  const [draft, setDraft] = useState<Record<number, ActivityRecord>>({});
  const { run, busy } = useAction();
  const records = q.data?.records.map(r => draft[r.memberId] || r);
  return (
    <AsyncStateView loading={q.isLoading} error={q.error}>
      <Table rowKey="memberId" scroll={{ x: 680 }} dataSource={records} pagination={{ pageSize: 50 }} columns={[
        { title: 'Mã HS', dataIndex: 'studentCode' },
        { title: 'Họ tên', dataIndex: 'fullName' },
        {
          title: 'Điểm danh',
          render: (_, r) => (
            <Select
              aria-label={`Điểm danh ${r.studentCode}`}
              placeholder="Chưa ghi nhận"
              style={{ width: 150 }}
              value={r.status}
              options={['PRESENT', 'ABSENT', 'EXCUSED'].map(value => ({ value, label: ATTENDANCE_LABELS[value] ?? value }))}
              onChange={status => setDraft(d => ({ ...d, [r.memberId]: { ...r, status } }))}
            />
          ),
        },
        { title: 'Ghi chú', render: (_, r) => <Input value={r.notes || ''} maxLength={1000} onChange={e => setDraft(d => ({ ...d, [r.memberId]: { ...r, notes: e.target.value } }))} /> },
      ]} />
      <Space wrap>
        <Button onClick={() => setDraft(Object.fromEntries((q.data?.records || []).map(r => [r.memberId, { ...r, status: 'PRESENT' }]))) }>Đánh dấu tất cả có mặt</Button>
        <Button type="primary" loading={busy} disabled={!Object.keys(draft).length} onClick={() => void run(async () => { if (!q.data) return; const values = Object.values(draft); if (values.some(r => !r.status)) throw new Error('Cần chọn trạng thái cho tất cả dòng đang sửa'); await api.saveAttendance(activity.id, q.data.version, values); setDraft({}); })}>
          Lưu điểm danh ({Object.keys(draft).length})
        </Button>
      </Space>
    </AsyncStateView>
  );
}

function Activities({ year, branches, manage, principal, secretary }: { year?: number; branches: Branch[]; manage: boolean; principal: boolean; secretary: boolean }) {
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Activity | null>();
  const [selected, setSelected] = useState<Activity>();
  const [review, setReview] = useState<{ item: Activity; action: string }>();
  const [form] = Form.useForm();
  const [reviewForm] = Form.useForm();
  const { run, busy } = useAction();
  const q = useQuery({ queryKey: ['youth', 'activities', year, page], queryFn: () => api.activities(page, year), enabled: !!year });
  return (
    <Card title="Hoạt động & Duyệt hai cấp" extra={manage && <Button onClick={() => { setEditing(null); form.resetFields(); }}>Lập kế hoạch</Button>}>
      <AsyncStateView loading={q.isLoading} error={q.error}>
        <Table rowKey="id" dataSource={q.data?.data} scroll={{ x: 850 }} pagination={{ current: page, pageSize: 20, total: q.data?.meta.totalElements, onChange: setPage }} columns={[
          { title: 'Hoạt động', dataIndex: 'title' },
          { title: 'Bắt đầu', render: (_, a) => new Date(a.startsAt).toLocaleString('vi-VN') },
          {
            title: 'Trạng thái',
            render: (_, a) => (
              <Tag color={ACTIVITY_STATUS_COLORS[a.status] ?? 'default'}>
                {ACTIVITY_STATUS_LABELS[a.status] ?? a.status}
              </Tag>
            ),
          },
          {
            title: 'Thao tác',
            render: (_, a) => (
              <Space wrap>
                {manage && ['DRAFT', 'REJECTED'].includes(a.status) && (
                  <>
                    <Button onClick={() => { setEditing(a); form.setFieldsValue({ ...a, startsAt: local(a.startsAt), endsAt: local(a.endsAt) }); }}>Sửa</Button>
                    <Button onClick={() => { setReview({ item: a, action: 'SUBMIT' }); reviewForm.resetFields(); }}>Gửi duyệt</Button>
                  </>
                )}
                {secretary && a.status === 'SUBMITTED' && <Button onClick={() => { setReview({ item: a, action: 'SECRETARY_APPROVE' }); reviewForm.resetFields(); }}>Bí thư duyệt</Button>}
                {principal && a.authorId !== user?.id && a.secretaryReviewer !== user?.id && a.status === 'SECRETARY_APPROVED' && <Button onClick={() => { setReview({ item: a, action: 'APPROVE' }); reviewForm.resetFields(); }}>BGH phê duyệt</Button>}
                {(principal || secretary) && ['SUBMITTED', 'SECRETARY_APPROVED'].includes(a.status) && <Button danger onClick={() => { setReview({ item: a, action: 'REJECT' }); reviewForm.resetFields(); }}>Từ chối</Button>}
                {a.status === 'APPROVED' && <Button onClick={() => setSelected(a)}>Điểm danh</Button>}
                {manage && a.status !== 'CANCELLED' && <Button danger onClick={() => { setReview({ item: a, action: 'CANCEL' }); reviewForm.resetFields(); }}>Hủy</Button>}
              </Space>
            ),
          },
        ]} expandable={{ expandedRowRender: a => <><p>{a.description}</p><p>Địa điểm: {a.location} · Kết thúc: {new Date(a.endsAt).toLocaleString('vi-VN')}</p><p>Chi đoàn: {a.branchIds.map(id => branches.find(b => b.id === id)?.className ?? id).join(', ')}</p>{a.reviewNotes && <p>Nhận xét: {a.reviewNotes}</p>}</> }} />
      </AsyncStateView>
      <Modal title="Kế hoạch hoạt động" open={editing !== undefined} onCancel={() => setEditing(undefined)} width={760} onOk={() => form.submit()} confirmLoading={busy}>
        <Form form={form} layout="vertical" onFinish={v => void run(async () => { await api.saveActivity({ ...v, title: v.title.trim(), description: v.description.trim(), location: v.location.trim(), startsAt: new Date(v.startsAt).toISOString(), endsAt: new Date(v.endsAt).toISOString(), version: editing?.version || 0 }, editing?.id); setEditing(undefined); })}>
          <Form.Item name="title" label="Tên hoạt động" rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập tên hoạt động' }]}><Input maxLength={200} /></Form.Item>
          <Form.Item name="description" label="Kế hoạch" rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập nội dung kế hoạch' }]}><Input.TextArea rows={7} maxLength={8000} /></Form.Item>
          <Form.Item name="location" label="Địa điểm" rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập địa điểm' }]}><Input maxLength={300} /></Form.Item>
          <Form.Item name="startsAt" label="Bắt đầu" rules={[{ required: true, message: 'Vui lòng chọn thời gian bắt đầu' }]}><Input type="datetime-local" /></Form.Item>
          <Form.Item
            name="endsAt"
            label="Kết thúc"
            dependencies={['startsAt']}
            rules={[
              { required: true, message: 'Vui lòng chọn thời gian kết thúc' },
              ({ getFieldValue }) => ({
                validator(_, val?: string) {
                  const startVal = getFieldValue('startsAt') as string | undefined;
                  if (!val || !startVal) return Promise.resolve();
                  if (new Date(val).getTime() <= new Date(startVal).getTime()) {
                    return Promise.reject(new Error('Thời gian kết thúc phải sau thời gian bắt đầu'));
                  }
                  return Promise.resolve();
                },
              }),
            ]}
          >
            <Input type="datetime-local" />
          </Form.Item>
          <Form.Item name="branchIds" label="Chi đoàn tham gia" rules={[{ required: true, message: 'Chọn ít nhất một chi đoàn' }]}><Select mode="multiple" options={branches.map(b => ({ value: b.id, label: b.className }))} /></Form.Item>
        </Form>
      </Modal>
      <Modal title="Xác nhận quy trình" open={!!review} onCancel={() => setReview(undefined)} onOk={() => reviewForm.submit()} confirmLoading={busy}>
        <Form form={reviewForm} layout="vertical" onFinish={v => void run(async () => { if (!review) return; await api.reviewActivity(review.item, review.action, v.notes.trim()); setReview(undefined); })}>
          <Form.Item name="notes" label="Nhận xét / lý do" rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập nhận xét / lý do' }]}><Input.TextArea maxLength={2000} /></Form.Item>
        </Form>
      </Modal>
      <Modal title={selected?.title} open={!!selected} onCancel={() => setSelected(undefined)} footer={null} width={1000} destroyOnClose>{selected && <ActivityAttendance activity={selected} />}</Modal>
    </Card>
  );
}

function Emulation({ year, canAdjust }: { year?: number; canAdjust: boolean }) {
  const [week, setWeek] = useState<string>();
  const [historyId, setHistory] = useState<number>();
  const [adding, setAdding] = useState(false);
  const [form] = Form.useForm();
  const { run, busy } = useAction();
  const [requestId, setRequestId] = useState<string>();
  const q = useQuery({ queryKey: ['youth', 'ranking', year, week], queryFn: () => api.ranking(year!, week), enabled: !!year, refetchInterval: 15000 });
  const history = useQuery({ queryKey: ['youth', 'point-history', historyId, week], queryFn: () => api.pointHistory(historyId!, week), enabled: !!historyId });
  return (
    <Card title="Thi đua nề nếp" extra={canAdjust && <Button disabled={!year} onClick={() => { setAdding(true); setRequestId(crypto.randomUUID()); form.resetFields(); form.setFieldValue('weekStart', week ?? snapToMonday(todayIso())); }}>Ghi nhận cộng / trừ điểm</Button>}>
      <Space wrap>
        <Input
          aria-label="Ngày thứ Hai của tuần"
          type="date"
          value={week || ''}
          onChange={e => setWeek(e.target.value ? snapToMonday(e.target.value) : undefined)}
        />
        <Button onClick={() => setWeek(undefined)}>Cả năm</Button>
      </Space>
      <p>Điểm mô phỏng: 100 + tổng các điều chỉnh của tuần, hoặc toàn năm khi bỏ lọc tuần. Đồng điểm cùng hạng; cập nhật mỗi 15 giây.</p>
      <AsyncStateView loading={q.isLoading} error={q.error}>
        <Row gutter={[16, 16]} style={{ margin: '20px 0' }}>{q.data?.filter(r => r.rank <= 3).map(r => <Col xs={24} sm={8} key={r.classId}><Card style={{ borderTop: `6px solid ${r.rank === 1 ? '#eab308' : r.rank === 2 ? '#94a3b8' : '#c67c39'}` }}><Statistic title={`Hạng ${r.rank} · ${r.className}`} value={r.total} suffix="điểm" /></Card></Col>)}</Row>
        <Table rowKey="classId" scroll={{ x: 650 }} dataSource={q.data} pagination={false} columns={[
          { title: 'Hạng', dataIndex: 'rank' },
          { title: 'Lớp', dataIndex: 'className' },
          { title: 'Gốc', dataIndex: 'basePoints' },
          { title: 'Điều chỉnh', dataIndex: 'adjustment' },
          { title: 'Tổng', dataIndex: 'total' },
          { title: 'Lịch sử', render: (_, r) => <Button onClick={() => setHistory(r.classId)}>Xem theo quyền</Button> },
        ]} />
      </AsyncStateView>
      <Modal title="Ghi nhận điểm thi đua" open={adding} onCancel={() => setAdding(false)} onOk={() => form.submit()} confirmLoading={busy}>
        <Form form={form} layout="vertical" onFinish={v => void run(async () => { if (!requestId) throw new Error('Thiếu mã yêu cầu ghi nhận điểm'); await api.points(v.classId, snapToMonday(v.weekStart) ?? v.weekStart, v.points, v.reason.trim(), requestId); setAdding(false); setRequestId(undefined); })}>
          <Form.Item name="classId" label="Lớp" rules={[{ required: true }]}><Select options={q.data?.map(r => ({ value: r.classId, label: r.className }))} /></Form.Item>
          <Form.Item
            name="weekStart"
            label="Ngày thứ Hai của tuần"
            rules={[
              { required: true, message: 'Vui lòng chọn ngày thứ Hai đầu tuần' },
              {
                validator(_, val?: string) {
                  if (!val) return Promise.resolve();
                  const d = new Date(`${val}T00:00:00Z`);
                  if (d.getUTCDay() !== 1) {
                    return Promise.reject(new Error('Vui lòng chọn đúng ngày Thứ Hai đầu tuần'));
                  }
                  return Promise.resolve();
                },
              },
            ]}
          >
            <Input type="date" onChange={e => { const snapped = snapToMonday(e.target.value); if (snapped && snapped !== e.target.value) form.setFieldValue('weekStart', snapped); }} />
          </Form.Item>
          <Form.Item
            name="points"
            label="Điểm cộng (+) / trừ (−), khác 0"
            rules={[
              { required: true, message: 'Vui lòng nhập điểm điều chỉnh' },
              {
                validator(_, v?: number) {
                  if (v === 0) return Promise.reject(new Error('Điểm điều chỉnh phải khác 0'));
                  return Promise.resolve();
                },
              },
            ]}
          >
            <InputNumber min={-100} max={100} precision={0} />
          </Form.Item>
          <Form.Item name="reason" label="Lý do bắt buộc, lưu vết không xóa" rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập lý do điều chỉnh' }]}><Input.TextArea maxLength={2000} /></Form.Item>
        </Form>
      </Modal>
      <Modal title="Lịch sử thi đua" open={!!historyId} onCancel={() => setHistory(undefined)} footer={null} width={800}>
        <AsyncStateView loading={history.isLoading} error={history.error}>
          <Table rowKey="id" scroll={{ x: 620 }} dataSource={history.data} columns={[
            { title: 'Tuần', dataIndex: 'weekStart' },
            { title: 'Điểm', dataIndex: 'points' },
            { title: 'Lý do', dataIndex: 'reason' },
            { title: 'Người ghi', dataIndex: 'actorId' },
            { title: 'Thời gian', dataIndex: 'createdAt' },
          ]} />
        </AsyncStateView>
      </Modal>
    </Card>
  );
}

function Honors({ year, branches, writer, principal }: { year?: number; branches: Branch[]; writer: boolean; principal: boolean }) {
  const { user } = useAuth();
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Honor | null>();
  const [step, setStep] = useState(0);
  const [branchId, setBranch] = useState<number>();
  const [selected, setSelected] = useState<Honor>();
  const [transition, setTransition] = useState<{ item: Honor; action: string }>();
  const [form] = Form.useForm();
  const [reviewForm] = Form.useForm();
  const { run, busy } = useAction();
  const q = useQuery({ queryKey: ['youth', 'honors', year, page], queryFn: () => api.honors(year, page) });
  const candidates = useQuery({ queryKey: ['youth', 'candidates', branchId], queryFn: () => api.candidates(branchId!), enabled: !!branchId && editing !== undefined });
  return (
    <Card title="Bảng vàng danh hiệu" extra={writer && <Button disabled={!year} onClick={() => { setEditing(null); setStep(0); form.resetFields(); form.setFieldsValue({ nominees: [{ rank: 1 }] }); }}>Bình xét mới</Button>}>
      <AsyncStateView loading={q.isLoading} error={q.error}>
        <Table rowKey="id" scroll={{ x: 680 }} dataSource={q.data?.data} pagination={{ current: page, pageSize: 20, total: q.data?.meta.totalElements, onChange: setPage }} columns={[
          { title: 'Kỳ bình xét', dataIndex: 'title' },
          { title: 'Danh hiệu', dataIndex: 'awardTitle' },
          {
            title: 'Trạng thái',
            render: (_, h) => (
              <Tag color={h.status === 'PUBLISHED' ? 'gold' : h.status === 'APPROVED' ? 'green' : h.status === 'REJECTED' ? 'red' : 'blue'}>
                {HONOR_STATUS_LABELS[h.status] ?? h.status}
              </Tag>
            ),
          },
          {
            title: 'Thao tác',
            render: (_, h) => (
              <Space wrap>
                <Button onClick={() => setSelected(h)}>Xem bảng vàng</Button>
                {writer && ['DRAFT', 'REJECTED', 'WITHDRAWN'].includes(h.status) && <><Button onClick={() => { setEditing(h); setStep(0); form.setFieldsValue(h); }}>Sửa</Button><Button onClick={() => { setTransition({ item: h, action: 'SUBMIT' }); reviewForm.resetFields(); }}>Gửi xét duyệt</Button></>}
                {principal && (h.status === 'SUBMITTED' && h.authorId !== user?.id ? ['APPROVE', 'REJECT'] : h.status === 'APPROVED' ? ['PUBLISH', 'WITHDRAW'] : h.status === 'PUBLISHED' ? ['WITHDRAW'] : []).map(action => <Button key={action} onClick={() => { setTransition({ item: h, action }); reviewForm.resetFields(); }}>{({ APPROVE: 'Duyệt', REJECT: 'Từ chối', PUBLISH: 'Công bố', WITHDRAW: 'Thu hồi' } as Record<string, string>)[action]}</Button>)}
              </Space>
            ),
          },
        ]} />
      </AsyncStateView>
      <Modal title="Bình xét bảng vàng — 4 bước" open={editing !== undefined} width={900} onCancel={() => setEditing(undefined)} footer={<Space>{step > 0 && <Button onClick={() => setStep(s => s - 1)}>Quay lại</Button>}{step < 3 ? <Button type="primary" onClick={async () => { try { await form.validateFields(step === 0 ? ['title'] : step === 1 ? ['awardTitle', 'nominees'] : [], { recursive: true }); setStep(s => s + 1); } catch { /* Validation is shown by the form. */ } }}>Tiếp tục</Button> : <Button type="primary" loading={busy} onClick={() => form.submit()}>Lưu nháp để gửi BGH</Button>}</Space>}>
        <Steps current={step} items={[{ title: 'Kỳ xét' }, { title: 'Danh hiệu & Đề cử' }, { title: 'Kiểm tra trước duyệt' }, { title: 'Công bố' }]} style={{ marginBottom: 24 }} />
        <Form form={form} layout="vertical" onFinish={v => void run(async () => { if (!year) return; await api.saveHonor({ ...v, title: v.title.trim(), awardTitle: v.awardTitle.trim(), academicYearId: year, version: editing?.version || 0 }, editing?.id); setEditing(undefined); })}>
          <div hidden={step !== 0}><Form.Item name="title" label="Kỳ bình xét" rules={[{ required: true, whitespace: true }]}><Input maxLength={200} /></Form.Item><p>Năm học: {year}</p></div>
          <div hidden={step !== 1}>
            <Form.Item name="awardTitle" label="Danh hiệu" rules={[{ required: true, whitespace: true }]}><Input maxLength={200} /></Form.Item>
            <Select placeholder="Nạp học sinh từ chi đoàn" style={{ width: 260, marginBottom: 16 }} value={branchId} options={branches.map(b => ({ value: b.id, label: b.className }))} onChange={setBranch} />
            <Form.List name="nominees">{(fields, { add, remove }) => <>{fields.map(f => <Card key={f.key} size="small" style={{ marginBottom: 12 }}><Form.Item name={[f.name, 'studentId']} label="Học sinh" rules={[{ required: true }]}><Select showSearch optionFilterProp="label" options={[...(editing?.nominees || []).map(n => ({ value: n.studentId, label: `${n.studentCode} · ${n.fullName}` })), ...(candidates.data || []).filter(c => !editing?.nominees.some(n => n.studentId === c.id)).map(c => ({ value: c.id, label: `${c.studentCode} · ${c.fullName}` }))]} /></Form.Item><Form.Item name={[f.name, 'rank']} label="Thứ hạng" rules={[{ required: true }]}><InputNumber min={1} max={1000} precision={0} /></Form.Item><Form.Item name={[f.name, 'reason']} label="Minh chứng / Lý do đề cử" rules={[{ required: true, whitespace: true }]}><Input.TextArea maxLength={2000} /></Form.Item><Button danger disabled={fields.length <= 1} onClick={() => remove(f.name)}>Bỏ đề cử</Button></Card>)}<Button onClick={() => add({ rank: fields.length + 1 })}>Thêm học sinh</Button></>}</Form.List>
          </div>
          {step === 2 && <Alert showIcon type="info" message="Kiểm tra danh sách, minh chứng và thứ hạng. Hệ thống chặn học sinh ngoài năm học hoặc trùng thứ hạng. Sau lưu nháp cần gửi BGH độc lập xét duyệt." />}
          {step === 3 && <Alert showIcon type="warning" message="Bản nháp chưa công bố. BGH phải phê duyệt, sau đó chọn Công bố; người dùng khác chỉ thấy bảng vàng đã công bố. Có thể thu hồi." />}
        </Form>
      </Modal>
      <Modal title="Xét duyệt / Công bố bảng vàng" open={!!transition} onCancel={() => setTransition(undefined)} onOk={() => reviewForm.submit()} confirmLoading={busy}>
        <Form form={reviewForm} layout="vertical" onFinish={v => void run(async () => { if (!transition) return; await api.reviewHonor(transition.item, transition.action, v.notes.trim()); setTransition(undefined); })}>
          <Form.Item name="notes" label="Nhận xét" rules={[{ required: true, whitespace: true }]}><Input.TextArea maxLength={2000} /></Form.Item>
        </Form>
      </Modal>
      <Modal title={selected?.title} open={!!selected} onCancel={() => setSelected(undefined)} footer={null} width={900}>
        <h2 style={{ textAlign: 'center', color: '#aa7700' }}>{selected?.awardTitle}</h2>
        {selected?.reviewNotes && <p>Nhận xét: {selected.reviewNotes}</p>}
        {selected && <Steps current={selected.status === 'PUBLISHED' ? 3 : selected.status === 'APPROVED' ? 2 : selected.status === 'SUBMITTED' ? 1 : 0} items={[{ title: 'Kỳ xét' }, { title: 'Đề cử' }, { title: 'BGH duyệt' }, { title: 'Công bố' }]} />}
        <Row gutter={[16, 16]} style={{ marginTop: 24 }}>{selected?.nominees.filter(n => n.rank <= 3).map(n => <Col xs={24} sm={8} key={n.studentId}><Card style={{ textAlign: 'center', borderTop: '6px solid #eab308' }}><Tag color="gold">Hạng {n.rank}</Tag><h3>{n.fullName}</h3><p>{n.reason}</p></Card></Col>)}</Row>
        <Table rowKey="studentId" scroll={{ x: 480 }} dataSource={selected?.nominees} columns={[{ title: 'Hạng', dataIndex: 'rank' }, { title: 'Học sinh', dataIndex: 'fullName' }, { title: 'Minh chứng', dataIndex: 'reason' }]} />
      </Modal>
    </Card>
  );
}

function Achievements({ principal }: { principal: boolean }) {
  const q = useQuery({ queryKey: ['youth', 'achievements'], queryFn: api.achievements });
  const [editing, setEditing] = useState<Achievement | null>();
  const [form] = Form.useForm();
  const { run, busy } = useAction();
  return (
    <Card title="Thành tích nhà trường" extra={principal && <Button onClick={() => { setEditing(null); form.resetFields(); }}>Thêm thành tích</Button>}>
      <AsyncStateView loading={q.isLoading} error={q.error}>
        <Table rowKey="id" scroll={{ x: 700 }} dataSource={q.data} columns={[
          { title: 'Thành tích', dataIndex: 'title' },
          { title: 'Mô tả', dataIndex: 'description' },
          { title: 'Ngày', dataIndex: 'awardedOn' },
          { title: 'Hiệu lực', render: (_, a) => a.withdrawn ? 'Đã thu hồi' : 'Đang công bố' },
          ...(principal ? [{
            title: 'Thao tác',
            render: (_: unknown, a: Achievement) => (
              <Space>
                <Button onClick={() => { setEditing(a); form.setFieldsValue(a); }}>Sửa</Button>
                <Popconfirm title="Thu hồi thành tích?" onConfirm={() => void run(() => api.removeAchievement(a))}>
                  <Button danger loading={busy}>Thu hồi</Button>
                </Popconfirm>
              </Space>
            ),
          }] : []),
        ]} />
      </AsyncStateView>
      <Modal title="Thành tích nhà trường" open={editing !== undefined} onCancel={() => setEditing(undefined)} onOk={() => form.submit()} confirmLoading={busy}>
        <Form form={form} layout="vertical" onFinish={v => void run(async () => { await api.saveAchievement({ ...v, title: v.title.trim(), description: v.description.trim(), version: editing?.version || 0 }, editing?.id); setEditing(undefined); })}>
          <Form.Item name="title" label="Tiêu đề" rules={[{ required: true, whitespace: true }]}><Input maxLength={200} /></Form.Item>
          <Form.Item name="description" label="Mô tả" rules={[{ required: true, whitespace: true }]}><Input.TextArea rows={5} maxLength={4000} /></Form.Item>
          <Form.Item name="awardedOn" label="Ngày nhận" rules={[{ required: true }]}><Input type="date" /></Form.Item>
        </Form>
      </Modal>
    </Card>
  );
}

function Reports({ year }: { year?: number }) {
  const q = useQuery({ queryKey: ['youth', 'overview', year], queryFn: () => api.overview(year) });
  const [page, setPage] = useState(1);
  const audits = useQuery({ queryKey: ['youth', 'audit', page], queryFn: () => api.audits(page) });
  return (
    <Space direction="vertical" style={{ width: '100%' }}>
      <AsyncStateView loading={q.isLoading} error={q.error}>
        {q.data && (
          <>
            <Row gutter={[16, 16]}>{[['Chi đoàn', q.data.branches], ['Đoàn viên hoạt động', q.data.activeMembers], ['Hoạt động chờ duyệt', q.data.pendingActivities], ['Hoạt động đã duyệt', q.data.approvedActivities]].map(([title, count]) => <Col xs={12} md={6} key={title}><Card><Statistic title={title} value={count} /></Card></Col>)}</Row>
            <Card title="Cơ cấu đoàn viên theo khối">{Object.entries(q.data.membersByGrade).map(([grade, count]) => <Tag key={grade}>Khối {grade}: {count}</Tag>)}</Card>
            <Card title="Điểm danh hoạt động">{Object.entries(q.data.activityAttendance).map(([status, count]) => <Tag key={status}>{ATTENDANCE_LABELS[status] ?? status}: {count}</Tag>)}</Card>
          </>
        )}
      </AsyncStateView>
      <Card title="Nhật ký thao tác Đoàn trường">
        <AsyncStateView loading={audits.isLoading} error={audits.error}>
          <Table rowKey="id" scroll={{ x: 720 }} dataSource={audits.data?.data} pagination={{ current: page, pageSize: 20, total: audits.data?.meta.totalElements, onChange: setPage }} columns={[
            { title: 'Thời gian', render: (_, r) => new Date(r.occurredAt).toLocaleString('vi-VN') },
            { title: 'Tài khoản', dataIndex: 'actorId' },
            { title: 'Hành động', render: (_, r) => YOUTH_AUDIT_ACTION_LABELS[r.action] ?? 'Thao tác Đoàn trường' },
            { title: 'Đối tượng', render: (_, r) => YOUTH_RESOURCE_LABELS[r.resourceType] ?? 'Nghiệp vụ Đoàn' },
            { title: 'Mã', dataIndex: 'resourceId' },
          ]} />
        </AsyncStateView>
      </Card>
    </Space>
  );
}

export function YouthPage() {
  const { user, hasRole } = useAuth();
  const global = (...roles: string[]) => !!user?.grants.some(g => g.scopeType === 'GLOBAL' && g.scopeId === '*' && roles.includes(g.roleId));
  const manage = global('principal', 'hieu_truong', 'pho_hieu_truong', 'doan_truong');
  const principal = global('principal', 'hieu_truong', 'pho_hieu_truong');
  const secretary = global('doan_truong');
  const years = useQuery({ queryKey: ['academic', 'years'], queryFn: academicApi.years });
  const [selectedYear, setYear] = useState<number>();
  const year = selectedYear ?? years.data?.find(y => y.isCurrent)?.id ?? years.data?.[0]?.id;
  const branches = useQuery({ queryKey: ['youth', 'branches', year], queryFn: () => api.branches(year) });
  const canViewMemberRoster = manage || (hasRole('gv_chunhiem') && !!branches.data?.length);
  const canViewActivities = manage || ((hasRole('gv_chunhiem') || hasRole('student')) && !!branches.data?.length);
  return (
    <Space direction="vertical" style={{ width: '100%' }} size="large">
      <h1>Đoàn trường · Thi đua · Bảng vàng</h1>
      {years.error && <Alert type="error" message={years.error.message} />}{branches.error && <Alert type="error" message={branches.error.message} />}
      <Select aria-label="Năm học Đoàn trường" style={{ width: 240 }} value={year} options={years.data?.map(y => ({ value: y.id, label: y.name }))} onChange={setYear} />
      <Tabs key={`${user?.id}-${year ?? 'all'}`} destroyOnHidden items={[
        ...(manage ? [{ key: 'overview', label: 'Tổng quan & Báo cáo', children: <Reports year={year} /> }] : []),
        ...(canViewMemberRoster ? [{ key: 'members', label: 'Chi đoàn & Đoàn viên', children: <BranchesMembers year={year} branches={branches.data || []} manage={manage} /> }] : []),
        ...(canViewActivities ? [{ key: 'activities', label: 'Hoạt động & Điểm danh', children: <Activities year={year} branches={branches.data || []} manage={manage} principal={principal} secretary={secretary} /> }] : []),
        { key: 'emulation', label: 'Thi đua', children: <Emulation year={year} canAdjust={global('doan_truong', 'giam_thi', 'principal', 'hieu_truong', 'pho_hieu_truong')} /> },
        { key: 'honors', label: 'Bảng vàng', children: <Honors year={year} branches={branches.data || []} writer={manage || hasRole('gv_chunhiem')} principal={principal} /> },
        { key: 'achievements', label: 'Thành tích', children: <Achievements principal={principal} /> },
        ...(manage ? [{ key: 'media', label: 'Tin & Video Đoàn', children: <Card><RichText text={'## Truyền thông Đoàn trường\nSoạn tin và video trong CMS, chọn danh mục Đoàn thể. Nội dung và ảnh/video tuân theo quy trình BGH duyệt trước khi công khai.'} /><Link to="/portal/noi-dung">Mở Biên tập & Xuất bản</Link></Card> }] : []),
      ]} />
    </Space>
  );
}
