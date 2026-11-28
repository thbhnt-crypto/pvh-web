import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Card, Form, Input, Modal, Popconfirm, Select, Space, Table, Tabs, Tag, Typography, message } from 'antd';
import { attendanceApi as api } from '../../api/attendance';
import { academicApi } from '../../api/academic';
import { useAuth } from '../../context/useAuth';
import { ApiError } from '../../types/api';
import type { AttendanceRecord, AttendanceSession, AttendanceStatus, LeaveRequest, LeaveInput, UploadedFile } from '../../types/attendance';

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const statuses: Array<{ value: AttendanceStatus; label: string }> = [
  { value: 'PRESENT', label: 'Có mặt' },
  { value: 'EXCUSED_ABSENCE', label: 'Vắng có phép' },
  { value: 'UNEXCUSED_ABSENCE', label: 'Vắng không phép' },
  { value: 'LATE', label: 'Đi trễ' },
];
const statusMap: Record<string, string> = {
  PRESENT: 'Có mặt',
  EXCUSED_ABSENCE: 'Vắng có phép',
  UNEXCUSED_ABSENCE: 'Vắng không phép',
  LATE: 'Đi trễ',
  UNRECORDED: 'Chưa ghi nhận',
};
const LEAVE_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Từ chối',
};
const LEAVE_STATUS_COLORS: Record<string, string> = {
  PENDING: 'gold',
  APPROVED: 'green',
  REJECTED: 'red',
};
const LEAVE_TYPE_LABELS: Record<string, string> = {
  ABSENCE: 'Xin nghỉ học',
  LATE: 'Xin đi trễ',
};
const sessions = [{ value: 'MORNING', label: 'Sáng' }, { value: 'AFTERNOON', label: 'Chiều' }];
const required = [{ required: true, message: 'Vui lòng nhập thông tin' }];
const requiredText = [{ required: true, whitespace: true, message: 'Vui lòng nhập nội dung hợp lệ' }];

function ErrorAlert({ error, reload }: { error: Error | null; reload?: () => void }) {
  if (!error) return null;
  return <Alert type="error" showIcon style={{ marginBottom: 16 }} message={error.message} action={error instanceof ApiError && error.status === 409 && reload ? <Button onClick={reload}>Tải lại dữ liệu</Button> : undefined} />;
}

function Roster({ classId, date, type, writable }: { classId?: number; date: string; type: string; writable: boolean }) {
  const client = useQueryClient();
  const list = useQuery({ queryKey: ['attendance', 'sessions', classId, date, type], queryFn: () => api.sessions({ classId, sessionDate: date, sessionType: type, size: 100 }), enabled: !!classId });
  const [active, setActive] = useState<AttendanceSession>();
  const [draft, setDraft] = useState<Record<number, Partial<AttendanceRecord>>>({});
  const [correction, setCorrection] = useState<AttendanceRecord>();
  const [history, setHistory] = useState<AttendanceRecord>();
  const [form] = Form.useForm<{ status: string; editReason: string }>();
  const historyQuery = useQuery({ queryKey: ['attendance', 'changes', history?.id], queryFn: () => api.changes(history!.id), enabled: !!history });
  const mutation = useMutation({
    mutationFn: (fn: () => Promise<AttendanceSession>) => fn(),
    onSuccess: session => {
      setActive(session);
      setDraft({});
      void client.invalidateQueries({ queryKey: ['attendance'] });
    },
  });
  const correct = useMutation({
    mutationFn: (value: { status: string; editReason: string }) => api.correct(correction!.id, correction!.version, value.status, value.editReason.trim()),
    onSuccess: async () => {
      setCorrection(undefined);
      form.resetFields();
      if (active) setActive(await api.session(active.id));
      void client.invalidateQueries({ queryKey: ['attendance'] });
      void message.success('Đã lưu điều chỉnh và lịch sử');
    },
  });
  const reload = () => { if (active && !mutation.isPending) mutation.mutate(() => api.session(active.id)); };
  const dirty = Object.keys(draft).length > 0;
  return (
    <Space direction="vertical" style={{ width: '100%' }}>
      <ErrorAlert error={list.error} />
      <Space wrap>
        {list.data?.items.map(s => (
          <Button key={s.id} onClick={() => { if (!dirty || window.confirm('Bỏ các thay đổi chưa lưu để mở lại sổ?')) mutation.mutate(() => api.session(s.id)); }}>
            {s.className} · {s.isLocked ? 'Đã khóa' : 'Đang ghi'}
          </Button>
        ))}
        {classId && writable && !list.isPending && !list.data?.items.length && (
          <Button type="primary" loading={mutation.isPending} onClick={() => { if (!mutation.isPending) mutation.mutate(() => api.create({ classId, sessionDate: date, sessionType: type })); }}>
            Tạo buổi điểm danh
          </Button>
        )}
      </Space>
      <ErrorAlert error={mutation.error} reload={reload} />
      {active ? (
        <Card title={`${active.className} · ${active.sessionDate} · ${active.sessionType === 'MORNING' ? 'Sáng' : 'Chiều'}`} extra={<Tag color={active.isLocked ? 'red' : 'blue'}>{active.isLocked ? 'Đã khóa sổ' : 'Chưa khóa'}</Tag>}>
          {!active.isLocked && <Alert type="info" message="Chưa ghi nhận không có nghĩa là có mặt. Chọn trạng thái rồi bấm Lưu; đánh dấu cả lớp là thao tác chủ động." style={{ marginBottom: 16 }} />}
          <Space wrap style={{ marginBottom: 16 }}>
            {writable && !active.isLocked && (
              <>
                <Button disabled={mutation.isPending} onClick={() => setDraft(prev => Object.fromEntries(active.records.map(r => [r.studentId, { ...prev[r.studentId], status: 'PRESENT' }]))) }>Đánh dấu cả lớp có mặt</Button>
                <Button type="primary" disabled={!dirty || mutation.isPending} loading={mutation.isPending} onClick={() => mutation.mutate(() => api.save(active, active.records.filter(r => draft[r.studentId]).map(r => ({ ...r, ...draft[r.studentId] }))))}>Lưu điểm danh</Button>
                <Popconfirm title="Khóa sổ sau khi đã ghi đủ cả lớp?" onConfirm={() => { if (!mutation.isPending) mutation.mutate(() => api.lock(active.id, active.version)); }}>
                  <Button disabled={dirty || active.records.some(r => !r.status)} loading={mutation.isPending}>Khóa sổ</Button>
                </Popconfirm>
              </>
            )}
            <Button disabled={mutation.isPending} onClick={() => { if (!dirty || window.confirm('Bỏ thay đổi chưa lưu và tải lại?')) reload(); }}>Tải lại</Button>
            {dirty && <Tag color="orange">Có thay đổi chưa lưu</Tag>}
          </Space>
          <Table rowKey="id" dataSource={active.records} pagination={false} scroll={{ x: 750 }} columns={[
            { title: 'Mã HS', dataIndex: 'studentCode' },
            { title: 'Học sinh', dataIndex: 'fullName' },
            {
              title: 'Trạng thái',
              render: (_, r) =>
                writable && !active.isLocked ? (
                  <Select aria-label={`Trạng thái ${r.studentCode}`} disabled={mutation.isPending} style={{ width: 180 }} value={draft[r.studentId]?.status ?? r.status ?? undefined} placeholder="Chưa ghi nhận" options={statuses} onChange={status => setDraft(prev => ({ ...prev, [r.studentId]: { ...prev[r.studentId], status } }))} />
                ) : (
                  statusMap[r.status ?? ''] ?? 'Chưa ghi nhận'
                ),
            },
            {
              title: 'Lý do',
              render: (_, r) =>
                writable && !active.isLocked ? (
                  <Input aria-label={`Lý do ${r.studentCode}`} disabled={mutation.isPending} maxLength={2000} value={draft[r.studentId]?.reason ?? r.reason ?? ''} onChange={e => setDraft(prev => ({ ...prev, [r.studentId]: { ...prev[r.studentId], reason: e.target.value } }))} />
                ) : (
                  r.reason
                ),
            },
            {
              title: '',
              render: (_, r) => (
                <Space>
                  {writable && active.isLocked && <Button size="small" onClick={() => { setCorrection(r); form.setFieldsValue({ status: r.status ?? 'PRESENT', editReason: '' }); }}>Điều chỉnh</Button>}
                  <Button size="small" onClick={() => setHistory(r)}>Lịch sử</Button>
                </Space>
              ),
            },
          ]} />
        </Card>
      ) : (
        <Alert type="info" message={classId ? 'Chọn buổi điểm danh hoặc tạo buổi mới.' : 'Chọn lớp trước khi điểm danh.'} />
      )}
      <Modal open={!!correction} title={`Điều chỉnh — ${correction?.fullName}`} onCancel={() => setCorrection(undefined)} footer={null} destroyOnClose>
        <ErrorAlert error={correct.error} reload={() => { setCorrection(undefined); reload(); }} />
        <Form form={form} layout="vertical" onFinish={v => { if (!correct.isPending) correct.mutate(v); }}>
          <Form.Item name="status" label="Trạng thái mới" rules={required}><Select options={statuses} /></Form.Item>
          <Form.Item name="editReason" label="Lý do điều chỉnh (lưu vào lịch sử)" rules={requiredText}><Input.TextArea maxLength={2000} /></Form.Item>
          <Button type="primary" htmlType="submit" loading={correct.isPending}>Lưu điều chỉnh</Button>
        </Form>
      </Modal>
      <Modal open={!!history} title={`Lịch sử — ${history?.fullName}`} onCancel={() => setHistory(undefined)} footer={null} width={750}>
        <ErrorAlert error={historyQuery.error} />
        <Table rowKey="id" loading={historyQuery.isPending} dataSource={historyQuery.data} scroll={{ x: 600 }} columns={[
          { title: 'Trước', render: (_, r) => statusMap[r.oldStatus ?? ''] ?? r.oldStatus ?? '—' },
          { title: 'Sau', render: (_, r) => statusMap[r.newStatus ?? ''] ?? r.newStatus ?? '—' },
          { title: 'Lý do', dataIndex: 'reason' },
          { title: 'Người sửa', dataIndex: 'actorId' },
          { title: 'Thời gian', dataIndex: 'changedAt' },
        ]} />
      </Modal>
    </Space>
  );
}

function History({ classId, staff }: { classId?: number; staff: boolean }) {
  const [from, setFrom] = useState(today().slice(0, 7) + '-01');
  const [to, setTo] = useState(today());
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<string>();
  const validRange = !from || !to || from <= to;
  const history = useQuery({ queryKey: ['attendance', 'records', classId, from, to, page, status], queryFn: () => api.records({ classId, fromDate: from, toDate: to, page, status }), enabled: validRange });
  const summary = useQuery({ queryKey: ['attendance', 'summary', classId, from, to], queryFn: () => api.summary({ classId, fromDate: from, toDate: to }), enabled: staff && !!classId && validRange });
  return (
    <Space direction="vertical" style={{ width: '100%' }}>
      <Space wrap>
        <span>Từ ngày</span>
        <Input aria-label="Từ ngày" type="date" value={from} onChange={e => { setFrom(e.target.value); setPage(1); }} />
        <span>Đến ngày</span>
        <Input aria-label="Đến ngày" type="date" min={from} value={to} onChange={e => { setTo(e.target.value); setPage(1); }} />
        <Select style={{ minWidth: 180 }} placeholder="Trạng thái" allowClear onChange={v => { setStatus(v); setPage(1); }} options={statuses} />
      </Space>
      {!validRange && <Alert type="warning" showIcon message="Từ ngày không được lớn hơn Đến ngày." />}
      <ErrorAlert error={history.error} /><ErrorAlert error={summary.error} />
      {staff && classId && validRange && (
        <Card title="Tổng hợp chuyên cần">
          <Table rowKey="studentId" dataSource={summary.data} loading={summary.isPending} scroll={{ x: 700 }} columns={[
            { title: 'Mã HS', dataIndex: 'studentCode' },
            { title: 'Họ tên', dataIndex: 'fullName' },
            { title: 'Có mặt', dataIndex: 'present' },
            { title: 'Vắng CP', dataIndex: 'excusedAbsence' },
            { title: 'Vắng KP', render: (_, r) => <Tag color={r.unexcusedAbsence > 3 ? 'red' : 'default'}>{r.unexcusedAbsence}{r.unexcusedAbsence > 3 ? ' · Cần theo dõi' : ''}</Tag> },
            { title: 'Trễ', dataIndex: 'late' },
            { title: 'Chưa ghi', dataIndex: 'unrecorded' },
          ]} />
        </Card>
      )}
      <Table rowKey="id" loading={history.isPending} dataSource={history.data?.items} scroll={{ x: 700 }} pagination={{ current: page, pageSize: 20, total: history.data?.meta.totalElements, showSizeChanger: false, onChange: setPage }} columns={[
        { title: 'Ngày', dataIndex: 'sessionDate' },
        { title: 'Buổi', render: (_, r) => r.sessionType === 'MORNING' ? 'Sáng' : 'Chiều' },
        { title: 'Mã HS', dataIndex: 'studentCode' },
        { title: 'Họ tên', dataIndex: 'fullName' },
        { title: 'Trạng thái', render: (_, r) => statusMap[r.status ?? ''] ?? 'Chưa ghi nhận' },
        { title: 'Lý do', dataIndex: 'reason' },
      ]} />
    </Space>
  );
}

function Leaves({ staff, reviewer, personal }: { staff: boolean; reviewer: boolean; personal: boolean }) {
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<string>();
  const [open, setOpen] = useState(false);
  const [review, setReview] = useState<LeaveRequest>();
  const [details, setDetails] = useState<LeaveRequest>();
  const [attachments, setAttachments] = useState<UploadedFile[]>([]);
  const [form] = Form.useForm<LeaveInput>();
  const [reviewForm] = Form.useForm<{ status: string; reviewNotes: string }>();
  const students = useQuery({ queryKey: ['academic', 'personal-students'], queryFn: () => academicApi.students({ size: 100 }), enabled: personal && open });
  const data = useQuery({ queryKey: ['attendance', 'leaves', page, status], queryFn: () => api.leaves({ page, status }) });
  const request = useMutation({
    mutationFn: (v: LeaveInput) => api.requestLeave({ ...v, reason: v.reason.trim(), attachmentIds: attachments.map(f => f.id) }),
    onSuccess: () => {
      setOpen(false);
      form.resetFields();
      setAttachments([]);
      void client.invalidateQueries({ queryKey: ['attendance'] });
      void message.success('Đã gửi đơn, đang chờ duyệt');
    },
  });
  const upload = useMutation({ mutationFn: api.upload, onSuccess: file => setAttachments(prev => [...prev, file]) });
  const decide = useMutation({
    mutationFn: (v: { status: string; reviewNotes: string }) => api.review(review!.id, review!.version, v.status, v.reviewNotes.trim()),
    onSuccess: () => {
      setReview(undefined);
      reviewForm.resetFields();
      void client.invalidateQueries({ queryKey: ['attendance'] });
      void message.success('Đã xử lý đơn');
    },
  });
  return (
    <Card title={staff ? 'Đơn xin phép & hàng chờ duyệt' : 'Đơn xin phép của bạn'} extra={personal && <Button type="primary" onClick={() => setOpen(true)}>Gửi đơn xin phép</Button>}>
      <Select
        style={{ width: 180, marginBottom: 16 }}
        allowClear
        placeholder="Trạng thái đơn"
        options={Object.entries(LEAVE_STATUS_LABELS).map(([value, label]) => ({ value, label }))}
        onChange={v => { setStatus(v); setPage(1); }}
      />
      <ErrorAlert error={data.error} />
      <Table rowKey="id" dataSource={data.data?.items} loading={data.isPending} scroll={{ x: 800 }} pagination={{ current: page, pageSize: 20, total: data.data?.meta.totalElements, showSizeChanger: false, onChange: setPage }} columns={[
        { title: 'Học sinh', dataIndex: 'studentName' },
        { title: 'Từ ngày', dataIndex: 'fromDate' },
        { title: 'Đến ngày', dataIndex: 'toDate' },
        { title: 'Loại', render: (_, r) => LEAVE_TYPE_LABELS[r.requestType] ?? r.requestType },
        {
          title: 'Trạng thái',
          render: (_, r) => (
            <Tag color={LEAVE_STATUS_COLORS[r.status] ?? 'default'}>
              {LEAVE_STATUS_LABELS[r.status] ?? r.status}
            </Tag>
          ),
        },
        {
          title: '',
          render: (_, r) => (
            <Space>
              <Button size="small" onClick={() => setDetails(r)}>Chi tiết</Button>
              {reviewer && r.status === 'PENDING' && <Button size="small" onClick={() => { setReview(r); reviewForm.setFieldsValue({ status: 'APPROVED', reviewNotes: '' }); }}>Duyệt</Button>}
            </Space>
          ),
        },
      ]} />
      <Modal open={open} title="Gửi đơn xin phép" onCancel={() => { if (!upload.isPending && !request.isPending) setOpen(false); }} footer={null} destroyOnClose>
        <ErrorAlert error={request.error} /><ErrorAlert error={students.error} /><ErrorAlert error={upload.error} />
        <Form form={form} layout="vertical" disabled={request.isPending} initialValues={{ requestType: 'ABSENCE', sessionType: 'ALL_DAY', fromDate: today(), toDate: today() }} onFinish={v => { if (!upload.isPending && !request.isPending) request.mutate(v); }}>
          <Form.Item name="studentId" label="Học sinh (bản thân / con đã xác minh)" rules={required}><Select options={students.data?.items.map(s => ({ value: s.id, label: `${s.studentCode} — ${s.fullName}` }))} /></Form.Item>
          <Form.Item name="requestType" label="Loại đơn" rules={required}><Select options={[{ value: 'ABSENCE', label: 'Xin nghỉ học' }, { value: 'LATE', label: 'Xin đi trễ' }]} /></Form.Item>
          <Space wrap>
            <Form.Item name="fromDate" label="Từ ngày" rules={required}><Input type="date" /></Form.Item>
            <Form.Item
              name="toDate"
              label="Đến ngày"
              dependencies={['fromDate']}
              rules={[
                ...required,
                ({ getFieldValue }) => ({
                  validator(_, val?: string) {
                    const fromVal = getFieldValue('fromDate') as string | undefined;
                    if (!val || !fromVal) return Promise.resolve();
                    if (val < fromVal) return Promise.reject(new Error('Đến ngày không được nhỏ hơn Từ ngày'));
                    const diffDays = (Date.parse(`${val}T00:00:00Z`) - Date.parse(`${fromVal}T00:00:00Z`)) / 86400000;
                    if (diffDays > 30) return Promise.reject(new Error('Đơn xin phép tối đa 31 ngày'));
                    return Promise.resolve();
                  },
                }),
              ]}
            >
              <Input type="date" />
            </Form.Item>
          </Space>
          <Form.Item name="sessionType" label="Buổi" rules={required}><Select options={[...sessions, { value: 'ALL_DAY', label: 'Cả ngày' }]} /></Form.Item>
          <Form.Item name="reason" label="Lý do" rules={requiredText}><Input.TextArea maxLength={2000} /></Form.Item>
          <Form.Item label="Giấy tờ PDF / PNG / JPEG, tối đa 10 MB mỗi tệp, 5 tệp">
            <Input type="file" accept="application/pdf,image/png,image/jpeg" disabled={upload.isPending || attachments.length >= 5} onChange={e => { const file = e.target.files?.[0]; if (file) upload.mutate(file); e.target.value = ''; }} />
            {upload.isPending && <Typography.Text>Đang tải tệp…</Typography.Text>}
            {attachments.map(f => <div key={f.id}><a href={`/api/v1/files/${f.id}`} target="_blank" rel="noreferrer">{f.name}</a> <Button type="link" onClick={() => setAttachments(prev => prev.filter(x => x.id !== f.id))}>Bỏ</Button></div>)}
          </Form.Item>
          <Button type="primary" htmlType="submit" disabled={upload.isPending} loading={request.isPending}>Gửi đơn</Button>
        </Form>
      </Modal>
      <Modal open={!!review} title={`Duyệt đơn — ${review?.studentName}`} onCancel={() => setReview(undefined)} footer={null} destroyOnClose>
        <Typography.Paragraph>{review?.reason}</Typography.Paragraph><ErrorAlert error={decide.error} reload={() => { setReview(undefined); void data.refetch(); }} />
        <Form form={reviewForm} layout="vertical" onFinish={v => { if (!decide.isPending) decide.mutate(v); }}>
          <Form.Item name="status" label="Quyết định" rules={required}><Select options={[{ value: 'APPROVED', label: 'Chấp thuận' }, { value: 'REJECTED', label: 'Từ chối' }]} /></Form.Item>
          <Form.Item name="reviewNotes" label="Ý kiến xử lý" rules={requiredText}><Input.TextArea maxLength={2000} /></Form.Item>
          <Button type="primary" htmlType="submit" loading={decide.isPending}>Xác nhận quyết định</Button>
        </Form>
      </Modal>
      <Modal open={!!details} title={`Đơn #${details?.id}`} onCancel={() => setDetails(undefined)} footer={null}>
        <Typography.Paragraph>{details?.studentName} · {details?.fromDate} → {details?.toDate}</Typography.Paragraph>
        <Typography.Paragraph style={{ whiteSpace: 'pre-wrap' }}>{details?.reason}</Typography.Paragraph>
        {details?.attachmentIds.map((id, i) => <div key={id}><a href={`/api/v1/files/${id}`} target="_blank" rel="noreferrer">Tệp đính kèm {i + 1}</a></div>)}
        {details?.history.map((h, i) => <Alert key={i} type="info" message={`${LEAVE_STATUS_LABELS[h.status] ?? h.status} · ${h.reviewedAt}`} description={h.notes} style={{ marginTop: 12 }} />)}
      </Modal>
    </Card>
  );
}

export function AttendancePage() {
  const { hasAnyRole } = useAuth();
  const staff = hasAnyRole(['principal', 'hieu_truong', 'pho_hieu_truong', 'giao_vu', 'giam_thi', 'gv_chunhiem']);
  const reviewer = hasAnyRole(['principal', 'hieu_truong', 'pho_hieu_truong', 'giam_thi', 'gv_chunhiem']);
  const personal = hasAnyRole(['student', 'guardian']);
  const classes = useQuery({ queryKey: ['academic', 'classes-attendance'], queryFn: () => academicApi.classes({ size: 100 }), enabled: staff });
  const [classId, setClass] = useState<number>();
  const [date, setDate] = useState(today());
  const [type, setType] = useState('MORNING');
  return (
    <Space direction="vertical" style={{ width: '100%' }} size="large">
      <Typography.Title level={2}>Điểm danh & Chuyên cần</Typography.Title>
      <ErrorAlert error={classes.error} />
      {staff && (
        <Space wrap>
          <Select aria-label="Lớp điểm danh" style={{ width: 180 }} placeholder="Chọn lớp" value={classId} onChange={setClass} options={classes.data?.items.map(c => ({ value: c.id, label: c.name }))} />
          <Input aria-label="Ngày điểm danh" type="date" value={date} onChange={e => setDate(e.target.value)} />
          <Select style={{ width: 130 }} value={type} onChange={setType} options={sessions} />
        </Space>
      )}
      <Tabs destroyOnHidden items={[
        ...(staff ? [{ key: 'roster', label: 'Sổ điểm danh', children: <Roster key={`${classId}-${date}-${type}`} classId={classId} date={date} type={type} writable={reviewer} /> }] : []),
        { key: 'leaves', label: 'Đơn xin phép', children: <Leaves staff={staff} reviewer={reviewer} personal={personal} /> },
        { key: 'history', label: 'Theo dõi chuyên cần', children: <History classId={classId} staff={staff} /> },
      ]} />
    </Space>
  );
}
