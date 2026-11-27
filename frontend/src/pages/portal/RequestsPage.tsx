import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, App, Button, Card, Descriptions, Form, Input, Modal, Select, Space, Table, Timeline } from 'antd';
import { administrationApi, type AdministrativeRequest } from '../../api/administration';
import { ApiError } from '../../types/api';
const states: Record<string, string> = { PENDING: 'Chờ tiếp nhận', PROCESSING: 'Đang thẩm định', APPROVED: 'Đã hoàn thành', REJECTED: 'Từ chối' };
export function RequestsPage() {
  const [page, setPage] = useState(1); const [status, setStatus] = useState<string>(); const [selected, setSelected] = useState<AdministrativeRequest>(); const [busy, setBusy] = useState(false);
  const [form] = Form.useForm(); const { message } = App.useApp(); const cache = useQueryClient();
  const q = useQuery({ queryKey: ['admin-requests', status, page], queryFn: () => administrationApi.list(status, page) });
  const staff = useQuery({ queryKey: ['office-staff'], queryFn: administrationApi.staff });
  const history = useQuery({ queryKey: ['request-messages', selected?.id], queryFn: () => administrationApi.messages(selected!.id), enabled: !!selected });
  return <Space direction="vertical" style={{ width: '100%' }}><h1>Tiếp nhận hồ sơ & Góp ý</h1><Card>
    <Select placeholder="Tất cả trạng thái" allowClear value={status} style={{ width: 240, marginBottom: 16 }} options={Object.entries(states).map(([value, label]) => ({ value, label }))} onChange={s => { setStatus(s); setPage(1); }} />
    {q.error && <Alert type="error" message={q.error.message} action={<Button onClick={() => void q.refetch()}>Thử lại</Button>} />}
    <Table rowKey="id" loading={q.isLoading} dataSource={q.data?.data} scroll={{ x: 800 }} pagination={{ current: page, pageSize: 20, total: q.data?.meta.totalElements, onChange: setPage }} columns={[
      { title: 'Người nộp', dataIndex: 'fullName' }, { title: 'Loại', dataIndex: 'procedureType' }, { title: 'Ngày nộp', render: (_, r) => new Date(r.submittedAt).toLocaleString('vi-VN') }, { title: 'Trạng thái', render: (_, r) => states[r.status] }, { title: 'Cán bộ', render: (_, r) => staff.data?.find(s => s.id === r.assignedTo)?.fullName || 'Chưa phân công' },
      { title: 'Ngày hẹn trả', render: (_, r) => r.appointmentDate ? new Date(`${r.appointmentDate}T00:00:00`).toLocaleDateString('vi-VN') : 'Chưa hẹn' },
      { title: 'Xử lý', render: (_, r) => <Button onClick={() => { setSelected(r); form.setFieldsValue({ status: r.status, assignedTo: r.assignedTo, note: r.note, appointmentDate: r.appointmentDate }); }}>Mở hồ sơ</Button> },
    ]} />
  </Card><Modal title="Tiếp nhận / Thẩm định hồ sơ" open={!!selected} onCancel={() => { if (!busy) setSelected(undefined); }} closable={!busy} maskClosable={!busy} keyboard={!busy} cancelButtonProps={{ disabled: busy }} width={850} onOk={() => form.submit()} confirmLoading={busy} okText="Lưu trạng thái">
    {selected && <><Descriptions bordered column={2} items={[{ key: 'name', label: 'Họ tên', children: selected.fullName }, { key: 'phone', label: 'Liên hệ', children: `${selected.phone} / ${selected.email || ''}` }, { key: 'student', label: 'Học sinh / Lớp', children: `${selected.studentCode || ''} / ${selected.studentClass || ''}` }, { key: 'reason', label: 'Nội dung', children: <p style={{ whiteSpace: 'pre-wrap' }}>{selected.reason}</p> }]} />
      <p>Tệp đính kèm: {selected.attachmentIds.map((id, i) => <a key={id} href={`/api/v1/files/${id}`} style={{ marginRight: 12 }}>Tải tệp {i + 1}</a>)}</p>
      <Form form={form} layout="vertical" disabled={busy} onFinish={async v => { if (busy) return; setBusy(true); try { await administrationApi.update(selected, v.status, v.note, v.assignedTo, v.appointmentDate || null); setSelected(undefined); await cache.invalidateQueries({ queryKey: ['admin-requests'] }); void message.success('Đã cập nhật hồ sơ'); } catch (e) { if (e instanceof ApiError && e.status === 409) { setSelected(undefined); await cache.invalidateQueries({ queryKey: ['admin-requests'] }); void message.warning('Hồ sơ vừa được cán bộ khác cập nhật. Danh sách đã tải lại; hãy mở hồ sơ để xem phiên bản mới.'); } else void message.error(e instanceof Error ? e.message : 'Lưu thất bại'); } finally { setBusy(false); } }}>
        <Form.Item name="status" label="Trạng thái" rules={[{ required: true }]}><Select options={(selected.status === 'PENDING' ? ['PENDING', 'PROCESSING', 'REJECTED'] : selected.status === 'PROCESSING' ? ['PROCESSING', 'APPROVED', 'REJECTED'] : [selected.status]).map(value => ({ value, label: states[value] }))} /></Form.Item>
        <Form.Item name="assignedTo" label="Phân công cán bộ"><Select allowClear showSearch optionFilterProp="label" options={staff.data?.map(s => ({ value: s.id, label: s.fullName }))} /></Form.Item>
        <Form.Item name="appointmentDate" label="Ngày hẹn trả kết quả (có thể để trống)"><Input type="date" /></Form.Item>
        <Form.Item name="note" label="Phản hồi người nộp (người giữ mã tra cứu sẽ thấy)" rules={[{ required: true, whitespace: true }]}><Input.TextArea rows={3} maxLength={2000} /></Form.Item>
      </Form>{history.error && <Alert type="error" message={history.error.message} />}<h3>Lịch sử tiếp nhận & phân công</h3><Timeline items={history.data?.map(m => ({ children: <span>{new Date(m.createdAt).toLocaleString('vi-VN')} · {states[m.action] || m.action} · {staff.data?.find(s => s.id === m.actorId)?.fullName || 'Cán bộ'}: {m.message}</span> }))} />
    </>}
  </Modal></Space>;
}
