import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Card, Form, Input, InputNumber, Modal, Popconfirm, Segmented, Select, Space, Table, Tabs, Tag, Typography, Upload, message } from 'antd';
import { academicApi } from '../../api/academic';
import { gradingApi as api } from '../../api/grading';
import { attendanceApi } from '../../api/attendance';
import { useAuth } from '../../context/useAuth';
import { ApiError } from '../../types/api';
import type { Score, ScoreChange, SchoolSchedule, ScheduleInput, Assessment } from '../../types/grading';
import type { SchoolClass, Subject, Student } from '../../types/academic';
import { ScheduleWeek } from './ScheduleWeek';

const required = [{ required: true, message: 'Vui lòng nhập thông tin' }];
const types = [{ value: 'ORAL', label: 'Miệng · HS1' }, { value: 'QUIZ15', label: '15 phút · HS1' }, { value: 'TEST1', label: '1 tiết · HS2' }, { value: 'MIDTERM', label: 'Giữa kỳ · HS2' }, { value: 'FINAL', label: 'Cuối kỳ · HS3' }];
function ErrorView({ error, reload }: { error: Error | null; reload?: () => void }) {
  return error ? <Alert style={{ marginBottom: 16 }} showIcon type="error" message={error.message} action={error instanceof ApiError && error.status === 409 && reload ? <Button onClick={reload}>Tải lại</Button> : undefined} /> : null;
}
const gradeColor = (value: number) => value >= 8 ? 'green' : value >= 6.5 ? 'blue' : value >= 5 ? 'orange' : 'red';

function Gradebook({ classId, termId, year, subjectId, writable }: { classId: number; termId: number; year: number; subjectId: string; writable: boolean }) {
  const client = useQueryClient();
  const book = useQuery({ queryKey: ['grading', 'book', classId, termId, subjectId], queryFn: () => api.gradebook(classId, termId, subjectId) });
  const students = useQuery({ queryKey: ['academic', 'grade-roster', classId, year], queryFn: () => academicApi.students({ classId, academicYearId: year, status: 'STUDYING', size: 100 }) });
  const [draft, setDraft] = useState<Record<string, number | null>>({}); const [add, setAdd] = useState(false); const [change, setChange] = useState<Score>();
  const [form] = Form.useForm<{ title: string; assessmentType: string }>(); const [changeForm] = Form.useForm<{ newValue: number; reason: string; evidenceFileId?: string }>();
  const [evidenceName, setEvidenceName] = useState(''); const evidenceUploading = useRef(false);
  const evidenceUpload = useMutation({ mutationFn: attendanceApi.upload, onSuccess: file => { changeForm.setFieldValue('evidenceFileId', file.id); setEvidenceName(file.name); } });
  const action = useMutation({ mutationFn: (task: { run: () => Promise<unknown>; clear?: number }) => task.run(), onSuccess: (_, task) => {
    if (task.clear) setDraft(prev => Object.fromEntries(Object.entries(prev).filter(([key]) => !key.startsWith(`${task.clear}:`))));
    void client.invalidateQueries({ queryKey: ['grading'] }); void message.success('Đã lưu vào máy chủ');
  } });
  const create = useMutation({ mutationFn: (v: { title: string; assessmentType: string }) => api.createAssessment({ ...v, classId, termId, subjectId }), onSuccess: () => { setAdd(false); form.resetFields(); void client.invalidateQueries({ queryKey: ['grading'] }); } });
  const request = useMutation({ mutationFn: (v: { newValue: number; reason: string; evidenceFileId?: string }) => api.requestChange({ ...v, scoreId: change!.id, version: change!.version }), onSuccess: () => { setChange(undefined); changeForm.resetFields(); setEvidenceName(''); void client.invalidateQueries({ queryKey: ['grading'] }); void message.success('Đã gửi đề xuất, điểm hiện tại được giữ tới khi phê duyệt'); } });
  const saveColumn = (a: Assessment) => {
    if (book.data?.scores.some(score => score.assessmentId === a.id && draft[`${a.id}:${score.studentId}`] === null)) { void message.warning('Ô trống không xóa điểm đã lưu. Nhập điểm thay thế hoặc tải lại bảng điểm.'); return; }
    const values = (students.data?.items ?? []).filter(s => Object.hasOwn(draft, `${a.id}:${s.id}`) && draft[`${a.id}:${s.id}`] !== null).map(s => ({ studentId: s.id, value: draft[`${a.id}:${s.id}`]!, version: book.data?.scores.find(score => score.studentId === s.id && score.assessmentId === a.id)?.version }));
    if (!values.length) { void message.info('Chưa có điểm mới để lưu'); return; }
    action.mutate({ run: () => api.save(a.id, a.version, values), clear: a.id });
  };
  const columns = [
    { title: 'Mã HS', dataIndex: 'studentCode', key: 'code', fixed: 'left' as const, width: 110 },
    { title: 'Học sinh', dataIndex: 'fullName', key: 'name', fixed: 'left' as const, width: 180 },
    ...(book.data?.assessments ?? []).map(a => ({ key: String(a.id), width: 150,
      title: <Space direction="vertical" size={4}><span>{a.title}</span><Typography.Text type="secondary">HS{a.weight} · {a.published ? 'Đã công bố' : 'Nháp'}</Typography.Text>
        {writable && !a.published && <Space><Button size="small" loading={action.isPending} onClick={() => saveColumn(a)}>Lưu</Button>
          <Popconfirm title="Công bố cột điểm? Các sửa đổi sau đó cần phê duyệt." onConfirm={() => action.mutate({ run: () => api.publish(a.id, a.version) })}><Button size="small" disabled={Object.keys(draft).some(key => key.startsWith(`${a.id}:`))}>Công bố</Button></Popconfirm></Space>}
      </Space>,
      render: (_: unknown, s: Student) => {
        const score = book.data?.scores.find(x => x.assessmentId === a.id && x.studentId === s.id); const key = `${a.id}:${s.id}`;
        return writable && !a.published ? <InputNumber aria-label={`${a.title} ${s.studentCode}`} disabled={action.isPending} min={0} max={10} step={0.1} precision={1} value={Object.hasOwn(draft, key) ? draft[key] : score?.value} onChange={v => setDraft(prev => ({ ...prev, [key]: v }))} />
          : <Space><span>{score?.value ?? '—'}</span>{writable && score && a.published && <Button size="small" type="link" disabled={request.isPending || evidenceUpload.isPending} onClick={() => { setChange(score); changeForm.resetFields(); setEvidenceName(''); evidenceUpload.reset(); changeForm.setFieldsValue({ newValue: score.value, reason: '' }); }}>Đề xuất sửa</Button>}</Space>;
      },
    })),
    { key: 'average', title: 'TB mô phỏng (đã lưu)', width: 140, render: (_: unknown, s: Student) => {
      const average = book.data?.averages[s.id]; return average === undefined ? '—' : <Tag color={gradeColor(average)}>{average.toFixed(1)}</Tag>;
    } },
  ];
  return <Card title="Bảng điểm theo môn (SMAS demo)" extra={writable && <Button type="primary" onClick={() => setAdd(true)}>Thêm cột điểm</Button>}>
    <Alert type="info" message="Công thức mô phỏng: tổng điểm × hệ số / tổng hệ số các điểm đã nhập; miệng/15p HS1, 1 tiết/GK HS2, CK HS3. Không phải học bạ chính thức." style={{ marginBottom: 16 }} />
    <ErrorView error={book.error} /><ErrorView error={students.error} /><ErrorView error={action.error} reload={() => { if (window.confirm('Bỏ thay đổi chưa lưu và tải lại?')) { setDraft({}); void book.refetch(); } }} />
    <Table rowKey="id" dataSource={students.data?.items} columns={columns} loading={book.isPending || students.isPending} scroll={{ x: Math.max(900, columns.length * 150) }} pagination={false} />
    <Modal open={add} title="Thêm cột điểm" onCancel={() => setAdd(false)} footer={null} destroyOnClose>
      <ErrorView error={create.error} /><Form form={form} layout="vertical" initialValues={{ assessmentType: 'ORAL' }} onFinish={v => create.mutate(v)}>
        <Form.Item name="title" label="Tên bài kiểm tra" rules={required}><Input maxLength={128} /></Form.Item><Form.Item name="assessmentType" label="Loại / hệ số" rules={required}><Select options={types} /></Form.Item>
        <Button htmlType="submit" type="primary" loading={create.isPending}>Tạo cột điểm</Button>
      </Form>
    </Modal>
    <Modal open={!!change} title={`Đề xuất sửa — ${change?.fullName}`} onCancel={() => { if (!evidenceUploading.current && !request.isPending) setChange(undefined); }} footer={null} destroyOnClose>
      <ErrorView error={request.error} reload={() => { if (!evidenceUploading.current && !request.isPending) { setChange(undefined); void book.refetch(); } }} /><ErrorView error={evidenceUpload.error} />
      <Form form={changeForm} layout="vertical" disabled={request.isPending} onFinish={v => { if (!evidenceUploading.current && !request.isPending) request.mutate(v); }}><Form.Item name="newValue" label={`Điểm mới (hiện tại ${change?.value})`} rules={required}><InputNumber min={0} max={10} step={0.1} precision={1} /></Form.Item>
        <Form.Item name="reason" label="Lý do / căn cứ điều chỉnh" rules={required}><Input.TextArea maxLength={2000} /></Form.Item>
        <Form.Item name="evidenceFileId" hidden><Input /></Form.Item>
        <Form.Item label="Minh chứng phúc khảo (tùy chọn)"><Space wrap><Upload accept="application/pdf,image/png,image/jpeg" showUploadList={false} disabled={request.isPending || evidenceUpload.isPending} beforeUpload={file => { if (evidenceUploading.current || request.isPending) return false; evidenceUploading.current = true; void evidenceUpload.mutateAsync(file).catch(() => undefined).finally(() => { evidenceUploading.current = false; }); return false; }}><Button loading={evidenceUpload.isPending}>Tải minh chứng PDF / ảnh</Button></Upload>{evidenceName && <><span>{evidenceName}</span><Button disabled={request.isPending || evidenceUpload.isPending} onClick={() => { changeForm.setFieldValue('evidenceFileId', undefined); setEvidenceName(''); }}>Bỏ tệp</Button></>}</Space></Form.Item>
        <Button type="primary" htmlType="submit" loading={request.isPending} disabled={evidenceUpload.isPending}>Gửi đề xuất</Button>
      </Form>
    </Modal>
  </Card>;
}

function PersonalGrades({ termId }: { termId?: number }) {
  const students = useQuery({ queryKey: ['academic', 'my-grade-students'], queryFn: () => academicApi.students({ size: 100 }) });
  const [selected, setSelected] = useState<number>(); const studentId = selected ?? students.data?.items[0]?.id;
  const data = useQuery({ queryKey: ['grading', 'personal', studentId, termId], queryFn: () => api.myGrades(termId!, studentId!), enabled: !!studentId && !!termId });
  return <Card title="Kết quả đã công bố">
    <Select style={{ width: 280, marginBottom: 16 }} placeholder="Chọn bản thân / con đã xác minh" value={studentId} onChange={setSelected} options={students.data?.items.map(s => ({ value: s.id, label: `${s.studentCode} — ${s.fullName}` }))} />
    <ErrorView error={students.error} /><ErrorView error={data.error} />
    {data.data && <Alert type="info" message={data.data.formula} style={{ marginBottom: 16 }} />}
    <Table rowKey="subjectId" loading={!!studentId && !!termId && data.isPending} dataSource={data.data?.subjects ?? []} pagination={false} expandable={{ expandedRowRender: r => <Space wrap>{r.assessments.map(a => <Tag key={a.assessmentId}>{a.title}: {a.value ?? 'Chưa có điểm'} (HS{a.weight})</Tag>)}</Space> }} columns={[
      { title: 'Môn', dataIndex: 'subjectName' }, { title: 'Điểm trung bình mô phỏng', render: (_, r) => r.average === null ? '—' : <Tag color={gradeColor(r.average)}>{r.average.toFixed(1)}</Tag> },
    ]} />
  </Card>;
}

function Changes({ manager }: { manager: boolean }) {
  const client = useQueryClient(); const [page, setPage] = useState(1); const [status, setStatus] = useState<string>('PENDING'); const [review, setReview] = useState<ScoreChange>();
  const [form] = Form.useForm<{ status: string; reviewNotes: string }>();
  const data = useQuery({ queryKey: ['grading', 'changes', page, status], queryFn: () => api.changes(status, page) });
  const resolve = useMutation({ mutationFn: (v: { status: string; reviewNotes: string }) => api.resolve(review!.id, review!.version, v.status, v.reviewNotes), onSuccess: () => { setReview(undefined); form.resetFields(); void client.invalidateQueries({ queryKey: ['grading'] }); void message.success('Đã xử lý đề xuất'); } });
  return <Card title="Đề xuất điều chỉnh điểm">
    <Select style={{ width: 190, marginBottom: 16 }} value={status} onChange={v => { setStatus(v); setPage(1); }} allowClear options={['PENDING', 'APPROVED', 'REJECTED'].map(value => ({ value, label: value }))} />
    <ErrorView error={data.error} />
    <Table rowKey="id" loading={data.isPending} dataSource={data.data?.items} scroll={{ x: 800 }} pagination={{ current: page, pageSize: 20, total: data.data?.meta.totalElements, onChange: setPage, showSizeChanger: false }} columns={[
      { title: 'Học sinh', dataIndex: 'studentName' }, { title: 'Môn', dataIndex: 'subjectName' }, { title: 'Bài kiểm tra', dataIndex: 'assessmentTitle' }, { title: 'Điểm cũ', dataIndex: 'oldValue' }, { title: 'Đề xuất', dataIndex: 'newValue' },
      { title: 'Lý do', dataIndex: 'reason' }, { title: 'Minh chứng', render: (_, r) => r.evidenceFileId ? <a href={`/api/v1/files/${r.evidenceFileId}`} target="_blank" rel="noreferrer">Tải minh chứng</a> : '—' }, { title: 'Trạng thái', dataIndex: 'status' }, { title: 'Ý kiến xử lý', dataIndex: 'reviewNotes' },
      ...(manager ? [{ title: '', render: (_: unknown, r: ScoreChange) => r.status === 'PENDING' && <Button size="small" onClick={() => { setReview(r); form.setFieldsValue({ status: 'APPROVED', reviewNotes: '' }); }}>Xử lý</Button> }] : []),
    ]} />
    <Modal open={!!review} title="Phê duyệt điều chỉnh điểm" onCancel={() => setReview(undefined)} footer={null} destroyOnClose>
      <ErrorView error={resolve.error} reload={() => { setReview(undefined); void data.refetch(); }} />
      <Typography.Paragraph>{review?.studentName}: {review?.oldValue} → {review?.newValue}<br />{review?.reason}</Typography.Paragraph>
      {review?.evidenceFileId && <Typography.Paragraph><a href={`/api/v1/files/${review.evidenceFileId}`} target="_blank" rel="noreferrer">Tải minh chứng phúc khảo</a></Typography.Paragraph>}
      <Form form={form} layout="vertical" onFinish={v => resolve.mutate(v)}><Form.Item name="status" label="Quyết định" rules={required}><Select options={[{ value: 'APPROVED', label: 'Phê duyệt' }, { value: 'REJECTED', label: 'Từ chối' }]} /></Form.Item>
        <Form.Item name="reviewNotes" label="Ý kiến xử lý" rules={required}><Input.TextArea maxLength={2000} /></Form.Item><Button type="primary" htmlType="submit" loading={resolve.isPending}>Xác nhận</Button>
      </Form>
    </Modal>
  </Card>;
}

type ScheduleForm = Omit<ScheduleInput, 'startAt' | 'endAt'> & { startAt: string; endAt: string };
const localTime = (iso: string) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)).replace(' ', 'T');
function Schedules({ kind, classes, subjects, manager, teacher, initialDate }: { kind: string; classes: SchoolClass[]; subjects: Subject[]; manager: boolean; teacher: boolean; initialDate?: string }) {
  const { user } = useAuth(); const client = useQueryClient(); const [page, setPage] = useState(1); const [editing, setEditing] = useState<Partial<SchoolSchedule> | null>(null);
  const [view, setView] = useState<'week' | 'list'>('week');
  const [form] = Form.useForm<ScheduleForm>(); const data = useQuery({ queryKey: ['grading', 'schedules', kind, page], queryFn: () => api.schedules(kind, page), enabled: view === 'list' });
  const teachers = useQuery({ queryKey: ['academic', 'teachers'], queryFn: academicApi.teachers, enabled: manager });
  const save = useMutation({ mutationFn: (v: ScheduleForm) => api.saveSchedule(kind, { ...v, startAt: `${v.startAt}:00+07:00`, endAt: `${v.endAt}:00+07:00`, version: editing?.version ?? 0 }, editing?.id), onSuccess: () => { setEditing(null); form.resetFields(); void client.invalidateQueries({ queryKey: ['grading'] }); void message.success('Đã lưu lịch'); } });
  const upload = useMutation({ mutationFn: attendanceApi.upload, onSuccess: file => form.setFieldValue('fileId', file.id) });
  const writable = manager || teacher && ['teaching', 'lesson-plans'].includes(kind);
  const edit = (value: Partial<SchoolSchedule>) => { setEditing(value); form.resetFields(); form.setFieldsValue({ ...value, startAt: value.startAt ? localTime(value.startAt) : undefined, endAt: value.endAt ? localTime(value.endAt) : undefined }); };
  return <Card title="Lịch chuyên môn" extra={writable && <Button onClick={() => edit({ teacherId: user?.id, version: 0 })}>Thêm lịch</Button>}>
    <Segmented aria-label="Chế độ xem lịch" style={{ marginBottom: 16 }} value={view} onChange={value => setView(value as 'week' | 'list')} options={[{ value: 'week', label: 'Lịch tuần / lớp' }, { value: 'list', label: 'Danh sách' }]} />
    <ErrorView error={teachers.error} />
    {view === 'week' ? <ScheduleWeek kind={kind} canEdit={r => manager || writable && r.teacherId === user?.id} onEdit={edit} initialDate={initialDate} /> : <><ErrorView error={data.error} />
    <Table rowKey="id" dataSource={data.data?.items} loading={data.isPending} scroll={{ x: 900 }} pagination={{ current: page, pageSize: 20, total: data.data?.meta.totalElements, showSizeChanger: false, onChange: setPage }} columns={[
      { title: 'Nội dung', dataIndex: 'title' }, { title: 'Lớp', dataIndex: 'className' }, { title: 'Môn', dataIndex: 'subjectName' }, { title: 'Người phụ trách', dataIndex: 'teacherName' },
      { title: 'Bắt đầu (VN)', render: (_, r) => localTime(r.startAt).replace('T', ' ') }, { title: 'Kết thúc', render: (_, r) => localTime(r.endAt).replace('T', ' ') }, { title: 'Địa điểm', dataIndex: 'location' },
      { title: 'Tài liệu', render: (_, r) => r.fileId ? <a href={`/api/v1/files/${r.fileId}`} target="_blank" rel="noreferrer">Tải tệp</a> : '—' },
      { title: '', render: (_, r) => (manager || writable && r.teacherId === user?.id) && <Button size="small" onClick={() => edit(r)}>Sửa</Button> },
    ]} /></>}
    <Modal open={!!editing} title="Thông tin lịch / giáo án" onCancel={() => { if (!upload.isPending && !save.isPending) setEditing(null); }} footer={null} destroyOnClose>
      <ErrorView error={save.error} reload={() => { setEditing(null); void client.invalidateQueries({ queryKey: ['grading', 'schedules', kind] }); }} /><ErrorView error={upload.error} />
      <Form form={form} layout="vertical" disabled={save.isPending} onFinish={v => { if (!upload.isPending && !save.isPending) save.mutate(v); }}>
        <Form.Item name="title" label="Nội dung" rules={required}><Input maxLength={128} /></Form.Item>
        <Form.Item name="classId" label="Lớp" rules={kind === 'executive' ? [] : required}><Select allowClear options={classes.map(c => ({ value: c.id, label: c.name }))} /></Form.Item>
        <Form.Item name="subjectId" label="Môn" rules={kind === 'executive' ? [] : required}><Select allowClear options={subjects.map(s => ({ value: s.id, label: s.name }))} /></Form.Item>
        {manager ? <Form.Item name="teacherId" label="Người phụ trách" rules={kind === 'executive' ? [] : required}><Select allowClear options={teachers.data?.map(t => ({ value: t.id, label: t.fullName }))} /></Form.Item> : <Form.Item name="teacherId" hidden><InputNumber /></Form.Item>}
        <Space><Form.Item name="startAt" label="Bắt đầu (giờ Việt Nam)" rules={required}><Input type="datetime-local" /></Form.Item><Form.Item name="endAt" label="Kết thúc" rules={required}><Input type="datetime-local" /></Form.Item></Space>
        <Form.Item name="periodNumber" label="Tiết"><InputNumber min={1} max={15} /></Form.Item><Form.Item name="location" label="Địa điểm"><Input maxLength={128} /></Form.Item><Form.Item name="notes" label="Ghi chú"><Input.TextArea maxLength={4000} /></Form.Item>
        <Form.Item name="fileId" hidden><Input /></Form.Item><Form.Item label="Tệp giáo án / tài liệu (PDF, PNG, JPEG)"><Input type="file" accept="application/pdf,image/png,image/jpeg" disabled={upload.isPending} onChange={e => { const file = e.target.files?.[0]; if (file) upload.mutate(file); e.target.value = ''; }} />
          {upload.isSuccess && <Tag color="green">Đã tải tệp</Tag>}{upload.isPending && <span>Đang tải…</span>}</Form.Item>
        <Button type="primary" htmlType="submit" loading={save.isPending} disabled={upload.isPending}>Lưu lịch</Button>
      </Form>
    </Modal>
  </Card>;
}

export function GradesPage() {
  const { user, hasAnyRole, hasRole } = useAuth(); const manager = !!user?.grants.some(g => ['principal', 'hieu_truong', 'pho_hieu_truong', 'giao_vu'].includes(g.roleId) && g.scopeType === 'GLOBAL' && g.scopeId === '*');
  const teacher = hasAnyRole(['teacher', 'gv_bomon', 'to_truong', 'to_pho']); const staff = manager || teacher || hasAnyRole(['gv_chunhiem']);
  const proctor = hasRole('giam_thi'); const personal = hasAnyRole(['student', 'guardian']);
  const scheduleTabs = [
    ...(staff ? [{ key: 'teaching', label: 'Báo giảng' }, { key: 'lesson-plans', label: 'Giáo án' }] : []),
    ...(staff || proctor ? [{ key: 'proctoring', label: 'Coi thi' }, { key: 'executive', label: 'Công tác' }] : []),
  ];
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab'); const tabKeys = [...(staff ? ['book', 'changes'] : []), ...(personal ? ['mine'] : []), ...scheduleTabs.map(t => t.key)];
  const activeTab = requestedTab && tabKeys.includes(requestedTab) ? requestedTab : tabKeys[0];
  const day = searchParams.get('date'); const parsedDay = day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? Date.parse(`${day}T12:00:00Z`) : NaN;
  const scheduleDate = day && Number.isFinite(parsedDay) && new Date(parsedDay).toISOString().slice(0, 10) === day ? day : undefined;
  const years = useQuery({ queryKey: ['academic', 'years'], queryFn: academicApi.years }); const [selectedYear, setYear] = useState<number>();
  const year = selectedYear ?? years.data?.find(y => y.isCurrent)?.id ?? years.data?.[0]?.id;
  const terms = useQuery({ queryKey: ['academic', 'terms', year], queryFn: () => academicApi.terms(year!), enabled: !!year }); const [selectedTerm, setTerm] = useState<number>();
  const termId = terms.data?.some(t => t.id === selectedTerm) ? selectedTerm : terms.data?.find(t => t.isCurrent)?.id ?? terms.data?.[0]?.id;
  const classes = useQuery({ queryKey: ['academic', 'classes', year], queryFn: () => academicApi.classes({ academicYearId: year, size: 100 }), enabled: !!year && (staff || proctor) }); const [classId, setClass] = useState<number>();
  const subjects = useQuery({ queryKey: ['academic', 'subjects'], queryFn: academicApi.subjects, enabled: staff || proctor }); const [subjectId, setSubject] = useState<string>();
  return <Space direction="vertical" style={{ width: '100%' }} size="large">
    <Typography.Title level={2}>Sổ điểm & Kế hoạch</Typography.Title><ErrorView error={years.error} /><ErrorView error={terms.error} /><ErrorView error={classes.error} /><ErrorView error={subjects.error} />
    <Space wrap><Select aria-label="Năm học sổ điểm" style={{ width: 170 }} placeholder="Năm học" value={year} onChange={v => { setYear(v); setClass(undefined); }} options={years.data?.map(y => ({ value: y.id, label: y.name }))} />
      <Select aria-label="Học kỳ sổ điểm" style={{ width: 170 }} placeholder="Học kỳ" value={termId} onChange={setTerm} options={terms.data?.map(t => ({ value: t.id, label: t.name }))} />
      {staff && <><Select aria-label="Lớp sổ điểm" style={{ width: 140 }} placeholder="Lớp" value={classId} onChange={setClass} options={classes.data?.items.map(c => ({ value: c.id, label: c.name }))} /><Select aria-label="Môn sổ điểm" style={{ width: 180 }} placeholder="Môn" value={subjectId} onChange={setSubject} options={subjects.data?.map(s => ({ value: s.id, label: s.name }))} /></>}
    </Space>
    <Tabs activeKey={activeTab} onChange={key => { const next = new URLSearchParams(searchParams); next.set('tab', key); next.delete('date'); setSearchParams(next, { replace: true }); }} destroyOnHidden items={[
      ...(staff ? [{ key: 'book', label: 'Bảng điểm lớp', children: classId && termId && subjectId && year ? <Gradebook key={`${classId}-${termId}-${subjectId}`} classId={classId} termId={termId} year={year} subjectId={subjectId} writable={manager || teacher} /> : <Alert type="info" message="Chọn lớp, học kỳ và môn học để mở bảng điểm." /> }, { key: 'changes', label: 'Phê duyệt sửa điểm', children: <Changes manager={manager} /> }] : []),
      ...(personal ? [{ key: 'mine', label: 'Điểm của bạn / con', children: <PersonalGrades termId={termId} /> }] : []),
      ...scheduleTabs.map(tab => ({ ...tab, children: <Schedules key={`${tab.key}-${scheduleDate || ''}`} kind={tab.key} classes={classes.data?.items ?? []} subjects={subjects.data ?? []} manager={manager} teacher={teacher} initialDate={scheduleDate} /> })),
    ]} />
  </Space>;
}
