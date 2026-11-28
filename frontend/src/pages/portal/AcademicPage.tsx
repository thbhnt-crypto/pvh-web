import { useState, type ReactNode } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Card, Form, Input, InputNumber, Modal, Popconfirm, Select, Space, Table, Tabs, Tag, Typography, message } from 'antd';
import { academicApi as api } from '../../api/academic';
import { useAuth } from '../../context/useAuth';
import type { AcademicYear, Term, SchoolClass, Subject, Student, StudentInput, GuardianLink, CsvResult } from '../../types/academic';

const required = [{ required: true, message: 'Vui lòng nhập thông tin' }];
const studentStatuses = [{ value: 'STUDYING', label: 'Đang học' }, { value: 'TRANSFERRED', label: 'Chuyển trường' }, { value: 'GRADUATED', label: 'Đã tốt nghiệp' }, { value: 'DROPPED', label: 'Nghỉ học' }];
const errorView = (error: Error | null) => error ? <Alert type="error" showIcon message={error.message} style={{ marginBottom: 16 }} /> : null;
const item = (name: string, label: string, child: ReactNode, mandatory = true) => <Form.Item key={name} name={name} label={label} rules={mandatory ? required : []}>{child}</Form.Item>;

function Editor<T extends object>({ title, initial, children, save, close }: { title: string; initial: Partial<T>; children: ReactNode; save: (value: T) => Promise<unknown>; close: () => void }) {
  const client = useQueryClient();
  const mutation = useMutation({ mutationFn: save, onSuccess: () => { void client.invalidateQueries({ queryKey: ['academic'] }); close(); void message.success('Đã lưu dữ liệu'); } });
  return <Modal open title={title} onCancel={close} footer={null} destroyOnClose>
    {errorView(mutation.error)}
    <Form<T> layout="vertical" initialValues={initial} onFinish={value => mutation.mutate(value)}>
      <div style={{ maxHeight: '65vh', overflowY: 'auto', paddingRight: 8 }}>{children}</div>
      <Button htmlType="submit" type="primary" loading={mutation.isPending}>Lưu</Button>
    </Form>
  </Modal>;
}

function useAction() {
  const client = useQueryClient();
  return useMutation({ mutationFn: (action: () => Promise<unknown>) => action(),
    onSuccess: () => { void client.invalidateQueries({ queryKey: ['academic'] }); void message.success('Đã cập nhật'); },
    onError: (err: Error) => { void message.error(err.message); } });
}

interface Context { year?: number; manage: boolean; classes: SchoolClass[] }

function Years({ year, manage }: Pick<Context, 'year' | 'manage'>) {
  const years = useQuery({ queryKey: ['academic', 'years'], queryFn: api.years });
  const terms = useQuery({ queryKey: ['academic', 'terms', year], queryFn: () => api.terms(year!), enabled: !!year });
  const [editYear, setEditYear] = useState<Partial<AcademicYear> | null>(null);
  const [editTerm, setEditTerm] = useState<Partial<Term> | null>(null);
  const action = useAction();
  return <Space direction="vertical" style={{ width: '100%' }} size="large">
    {errorView(years.error)}{errorView(terms.error)}
    <Card title="Năm học" extra={manage && <Button onClick={() => setEditYear({ isCurrent: false })}>Thêm năm học</Button>}>
      <Table rowKey="id" loading={years.isPending} dataSource={years.data} pagination={false} scroll={{ x: 600 }} columns={[
        { title: 'Năm học', dataIndex: 'name' }, { title: 'Bắt đầu', dataIndex: 'startDate' }, { title: 'Kết thúc', dataIndex: 'endDate' },
        { title: 'Trạng thái', render: (_, r) => r.isCurrent ? <Tag color="green">Hiện hành</Tag> : '—' },
        ...(manage ? [{ title: 'Thao tác', render: (_: unknown, r: AcademicYear) => <Space>
          <Button size="small" onClick={() => setEditYear(r)}>Sửa</Button>{!r.isCurrent && <Popconfirm title="Chuyển năm học hiện hành?" onConfirm={() => action.mutate(() => api.activateYear(r.id))}><Button size="small" loading={action.isPending}>Kích hoạt</Button></Popconfirm>}
        </Space> }] : []),
      ]} />
    </Card>
    <Card title="Học kỳ của năm đang chọn" extra={manage && year && <Button onClick={() => setEditTerm({ termNumber: 1, isCurrent: false })}>Thêm học kỳ</Button>}>
      <Table rowKey="id" dataSource={terms.data ?? []} loading={!!year && terms.isPending} pagination={false} columns={[
        { title: 'Học kỳ', dataIndex: 'name' }, { title: 'Bắt đầu', dataIndex: 'startDate' }, { title: 'Kết thúc', dataIndex: 'endDate' },
        { title: 'Hiện hành', render: (_, r) => r.isCurrent ? <Tag color="green">Đang học</Tag> : '—' },
        ...(manage ? [{ title: 'Thao tác', render: (_: unknown, r: Term) => <Space><Button size="small" onClick={() => setEditTerm(r)}>Sửa</Button>
          {!r.isCurrent && <Button size="small" loading={action.isPending} onClick={() => action.mutate(() => api.activateTerm(r.id))}>Kích hoạt</Button>}</Space> }] : []),
      ]} />
    </Card>
    {editYear && <Editor<Omit<AcademicYear, 'id'>> title="Năm học" initial={editYear} close={() => setEditYear(null)} save={v => api.saveYear({ ...v, isCurrent: v.isCurrent ?? editYear.isCurrent ?? false }, editYear.id)}>
      {item('name', 'Tên năm học', <Input maxLength={64} placeholder="2026–2027" />)}{item('startDate', 'Ngày bắt đầu', <Input type="date" />)}{item('endDate', 'Ngày kết thúc', <Input type="date" />)}
    </Editor>}
    {editTerm && year && <Editor<Omit<Term, 'id' | 'academicYearId'>> title="Học kỳ" initial={editTerm} close={() => setEditTerm(null)} save={v => api.saveTerm(year, { ...v, isCurrent: v.isCurrent ?? editTerm.isCurrent ?? false }, editTerm.id)}>
      {item('name', 'Tên học kỳ', <Input maxLength={64} />)}{item('termNumber', 'Số học kỳ', <InputNumber min={1} max={2} />)}
      {item('startDate', 'Ngày bắt đầu', <Input type="date" />)}{item('endDate', 'Ngày kết thúc', <Input type="date" />)}
    </Editor>}
  </Space>;
}

function Classes({ year, manage, classes }: Context) {
  const [editing, setEditing] = useState<Partial<SchoolClass> | null>(null);
  const teachers = useQuery({ queryKey: ['academic', 'teachers'], queryFn: api.teachers, enabled: manage });
  return <Card title="Danh mục lớp học" extra={manage && year && <Button onClick={() => setEditing({ academicYearId: year, gradeLevel: 10 })}>Thêm lớp</Button>}>
    {errorView(teachers.error)}
    <Table rowKey="id" dataSource={classes} scroll={{ x: 650 }} columns={[
      { title: 'Lớp', dataIndex: 'name' }, { title: 'Khối', dataIndex: 'gradeLevel' }, { title: 'GVCN', dataIndex: 'homeroomTeacherName' },
      { title: 'Phòng', dataIndex: 'roomNumber' }, { title: 'Sĩ số đang học', dataIndex: 'studentCount' },
      ...(manage ? [{ title: '', render: (_: unknown, r: SchoolClass) => <Button size="small" onClick={() => setEditing(r)}>Sửa</Button> }] : []),
    ]} />
    {editing && <Editor<Omit<SchoolClass, 'id' | 'studentCount' | 'homeroomTeacherName'>> title="Thông tin lớp" initial={editing} close={() => setEditing(null)} save={v => api.saveClass(v, editing.id)}>
      <Form.Item name="academicYearId" hidden><InputNumber /></Form.Item>
      {item('name', 'Tên lớp', <Input maxLength={32} />)}{item('gradeLevel', 'Khối', <Select options={[10, 11, 12].map(value => ({ value, label: `Khối ${value}` }))} />)}
      {item('homeroomTeacherId', 'Giáo viên chủ nhiệm', <Select allowClear showSearch optionFilterProp="label" options={teachers.data?.map(t => ({ value: t.id, label: t.fullName }))} />, false)}
      {item('roomNumber', 'Phòng học', <Input maxLength={32} />, false)}
    </Editor>}
  </Card>;
}

function Subjects({ manage }: Pick<Context, 'manage'>) {
  const subjects = useQuery({ queryKey: ['academic', 'subjects'], queryFn: api.subjects });
  const [editing, setEditing] = useState<Partial<Subject> | null>(null);
  return <Card title="Môn học" extra={manage && <Button onClick={() => setEditing({ credits: 1, weeklyPeriods: 2 })}>Thêm môn</Button>}>
    {errorView(subjects.error)}
    <Table rowKey="id" dataSource={subjects.data} loading={subjects.isPending} columns={[
      { title: 'Mã môn', dataIndex: 'id' }, { title: 'Môn học', dataIndex: 'name' }, { title: 'Tổ', dataIndex: 'departmentId' }, { title: 'Tiết/tuần', dataIndex: 'weeklyPeriods' },
      ...(manage ? [{ title: '', render: (_: unknown, r: Subject) => <Button size="small" onClick={() => setEditing(r)}>Sửa</Button> }] : []),
    ]} />
    {editing && <Editor<Subject> title="Môn học" initial={editing} close={() => setEditing(null)} save={v => api.saveSubject(v, !!subjects.data?.some(s => s.id === editing.id))}>
      {item('id', 'Mã môn (A–Z, 0–9, _)', <Input disabled={!!editing.id} maxLength={32} />)}{item('name', 'Tên môn', <Input maxLength={64} />)}
      {item('departmentId', 'Mã tổ chuyên môn', <Input maxLength={32} />, false)}{item('credits', 'Hệ số', <InputNumber min={1} max={10} />)}{item('weeklyPeriods', 'Số tiết/tuần', <InputNumber min={1} max={30} />)}
    </Editor>}
  </Card>;
}

function Assignments({ year, classes, manage }: Context) {
  const data = useQuery({ queryKey: ['academic', 'assignments', year], queryFn: () => api.assignments({ academicYearId: year }), enabled: !!year });
  const teachers = useQuery({ queryKey: ['academic', 'teachers'], queryFn: api.teachers, enabled: manage });
  const subjects = useQuery({ queryKey: ['academic', 'subjects'], queryFn: api.subjects });
  const terms = useQuery({ queryKey: ['academic', 'terms', year], queryFn: () => api.terms(year!), enabled: !!year });
  const [open, setOpen] = useState(false); const action = useAction();
  return <Card title="Phân công giảng dạy" extra={manage && year && <Button onClick={() => setOpen(true)}>Phân công</Button>}>
    {errorView(data.error)}{errorView(teachers.error)}{errorView(subjects.error)}{errorView(terms.error)}
    <Table rowKey="id" dataSource={data.data ?? []} loading={!!year && data.isPending} columns={[
      { title: 'Lớp', dataIndex: 'className' }, { title: 'Môn', dataIndex: 'subjectName' }, { title: 'Giáo viên', dataIndex: 'teacherName' },
      { title: 'Học kỳ', render: (_, r) => r.termId ? terms.data?.find(t => t.id === r.termId)?.name : 'Cả năm' },
      ...(manage ? [{ title: '', render: (_: unknown, r: { id: number }) => <Popconfirm title="Gỡ phân công này?" onConfirm={() => action.mutate(() => api.unassign(r.id))}><Button size="small" danger>Gỡ</Button></Popconfirm> }] : []),
    ]} />
    {open && year && <Editor<{ classId: number; subjectId: string; teacherId: number; termId?: number }> title="Phân công giáo viên" initial={{}} close={() => setOpen(false)} save={v => api.assign({ ...v, academicYearId: year })}>
      {item('classId', 'Lớp', <Select options={classes.map(c => ({ value: c.id, label: c.name }))} />)}
      {item('subjectId', 'Môn', <Select options={subjects.data?.map(s => ({ value: s.id, label: s.name }))} />)}
      {item('teacherId', 'Giáo viên', <Select showSearch optionFilterProp="label" options={teachers.data?.map(t => ({ value: t.id, label: t.fullName }))} />)}
      {item('termId', 'Học kỳ (để trống = cả năm)', <Select allowClear options={terms.data?.map(t => ({ value: t.id, label: t.name }))} />, false)}
    </Editor>}
  </Card>;
}

function CsvImport({ year, classes, close }: Context & { close: () => void }) {
  const [file, setFile] = useState<File>(); const [classId, setClass] = useState<number>(); const [result, setResult] = useState<CsvResult>();
  const client = useQueryClient();
  const mutation = useMutation({ mutationFn: (mode: 'validate' | 'apply') => api.importCsv(file!, year!, classId!, mode), onSuccess: r => {
    setResult(r); if (r.importedCount) { void client.invalidateQueries({ queryKey: ['academic'] }); void message.success(`Đã nhập ${r.importedCount} học sinh`); }
  } });
  return <Modal open title="Nhập CSV học sinh" onCancel={() => { if (!mutation.isPending) close(); }} closable={!mutation.isPending} maskClosable={!mutation.isPending} keyboard={!mutation.isPending} footer={null} width={780}>
    <Space direction="vertical" style={{ width: '100%' }}>
      <Alert type="info" message="CSV UTF-8, tối đa 500 dòng / 2 MB. Kiểm tra dữ liệu trước khi nhập. Nếu có dòng lỗi, toàn bộ tệp sẽ không được ghi." />
      <Typography.Paragraph copyable>studentCode,fullName,dateOfBirth,gender,email,identityNumber</Typography.Paragraph>
      <Select disabled={mutation.isPending} style={{ width: '100%' }} placeholder="Chọn lớp nhận học sinh" value={classId} onChange={v => { setClass(v); setResult(undefined); }} options={classes.map(c => ({ value: c.id, label: c.name }))} />
      <Input disabled={mutation.isPending} type="file" accept=".csv,text/csv" onChange={e => { setFile(e.target.files?.[0]); setResult(undefined); }} />
      {errorView(mutation.error)}
      {mutation.isPending && mutation.variables === 'apply' && <Alert type="info" showIcon message="Đang nhập danh sách học sinh, vui lòng chờ hoàn tất." />}
      <Space><Button disabled={!file || !classId || mutation.isPending} loading={mutation.isPending && mutation.variables === 'validate'} onClick={() => mutation.mutate('validate')}>Kiểm tra</Button>
        <Popconfirm title="Nhập toàn bộ các dòng hợp lệ vào lớp đã chọn?" onConfirm={() => mutation.mutate('apply')}><Button type="primary" loading={mutation.isPending && mutation.variables === 'apply'} disabled={!result?.valid || !file || !classId || mutation.isPending || !!result.importedCount}>Nhập dữ liệu</Button></Popconfirm>
      </Space>
      {result && <><Alert type={result.valid ? 'success' : 'error'} message={`${result.acceptedRows}/${result.totalRows} dòng hợp lệ; đã nhập ${result.importedCount} dòng`} />
        <Table size="small" rowKey={r => `${r.row}-${r.field}-${r.message}`} dataSource={result.errors} columns={[{ title: 'Dòng', dataIndex: 'row' }, { title: 'Cột', dataIndex: 'field' }, { title: 'Lỗi', dataIndex: 'message' }]} /></>}
    </Space>
  </Modal>;
}

function Students(context: Context) {
  const { year, classes, manage } = context;
  const [page, setPage] = useState(1); const [classId, setClass] = useState<number>(); const [grade, setGrade] = useState<number>();
  const [status, setStatus] = useState<string>(); const [q, setQ] = useState('');
  const [editing, setEditing] = useState<Partial<Student> | null>(null); const [transfer, setTransfer] = useState<Student | null>(null); const [stopping, setStopping] = useState<Student | null>(null); const [csvOpen, setCsvOpen] = useState(false);
  const data = useQuery({ queryKey: ['academic', 'students', year, classId, grade, status, q, page], queryFn: () => api.students({ academicYearId: year, classId, gradeLevel: grade, status, q, page, size: 20 }) });
  return <Card title="Hồ sơ học sinh" extra={manage && year && <Space wrap><Button onClick={() => setCsvOpen(true)}>Nhập CSV</Button>
    <Button href={`/api/v1/students/export-csv?academicYearId=${year}${classId ? `&classId=${classId}` : ''}`}>Xuất CSV</Button>
    <Button type="primary" onClick={() => setEditing({ academicYearId: year, gender: 'NAM', ethnicity: 'Kinh', enrollmentYear: new Date().getFullYear() })}>Thêm học sinh</Button></Space>}>
    <Space wrap style={{ marginBottom: 16 }}>
      <Input.Search aria-label="Tìm học sinh" placeholder="Mã hoặc họ tên" allowClear onSearch={v => { setQ(v); setPage(1); }} />
      <Select allowClear placeholder="Lớp" style={{ minWidth: 130 }} value={classId} onChange={v => { setClass(v); setPage(1); }} options={classes.map(c => ({ value: c.id, label: c.name }))} />
      <Select allowClear placeholder="Khối" style={{ width: 100 }} onChange={v => { setGrade(v); setPage(1); }} options={[10, 11, 12].map(value => ({ value, label: `Khối ${value}` }))} />
      <Select allowClear placeholder="Trạng thái" style={{ minWidth: 160 }} onChange={v => { setStatus(v); setPage(1); }} options={studentStatuses} />
    </Space>
    {errorView(data.error)}
    <Table rowKey="id" loading={data.isPending} dataSource={data.data?.items} scroll={{ x: 750 }} pagination={{ current: page, pageSize: 20, total: data.data?.meta.totalElements, showSizeChanger: false, onChange: setPage }} columns={[
      { title: 'Mã HS', dataIndex: 'studentCode' }, { title: 'Họ tên', dataIndex: 'fullName' }, { title: 'Ngày sinh', dataIndex: 'dateOfBirth' }, { title: 'Lớp', dataIndex: 'className' }, { title: 'Trạng thái', render: (_, r) => studentStatuses.find(s => s.value === r.status)?.label ?? r.status },
      ...(manage ? [{ title: '', render: (_: unknown, r: Student) => <Space wrap><Button size="small" onClick={() => setEditing(r)}>Sửa</Button><Button size="small" onClick={() => setTransfer(r)}>Xếp/chuyển lớp</Button>{r.status === 'STUDYING' && r.classId !== null && r.academicYearId !== null && <Button size="small" danger onClick={() => setStopping(r)}>Ngừng theo dõi</Button>}</Space> }] : []),
    ]} />
    {editing && <Editor<StudentInput> title={editing.id ? 'Cập nhật học sinh' : 'Thêm học sinh'} initial={editing as Partial<StudentInput>} close={() => setEditing(null)} save={v => api.saveStudent(v, editing.id)}>
      {!editing.id && <>{item('studentCode', 'Mã học sinh / tên đăng nhập', <Input maxLength={32} />)}{item('email', 'Email nhận đặt lại mật khẩu', <Input type="email" />, false)}
        {item('enrollmentYear', 'Năm nhập học', <InputNumber min={1900} max={2200} />)}
        <Form.Item name="academicYearId" hidden><InputNumber /></Form.Item>{item('classId', 'Lớp', <Select options={classes.map(c => ({ value: c.id, label: c.name }))} />)}</>}
      {item('fullName', 'Họ tên', <Input maxLength={128} />)}{item('dateOfBirth', 'Ngày sinh', <Input type="date" />)}
      {item('gender', 'Giới tính', <Select options={[{ value: 'NAM', label: 'Nam' }, { value: 'NU', label: 'Nữ' }]} />)}
      {item('ethnicity', 'Dân tộc', <Input maxLength={32} />, false)}{item('identityNumber', 'CCCD (9 hoặc 12 chữ số)', <Input maxLength={12} />, false)}
      {item('birthPlace', 'Nơi sinh', <Input maxLength={128} />, false)}{item('address', 'Địa chỉ', <Input.TextArea maxLength={2000} />, false)}
    </Editor>}
    {transfer && year && <Editor<{ classId: number; status: string }> title={`Xếp/chuyển lớp — ${transfer.fullName}`} initial={{ classId: transfer.classId ?? undefined, status: transfer.status }} close={() => setTransfer(null)} save={v => api.enroll(transfer.id, { ...v, academicYearId: year })}>
      {item('classId', 'Lớp đích', <Select options={classes.map(c => ({ value: c.id, label: c.name }))} />)}
      {item('status', 'Trạng thái', <Select options={studentStatuses} />)}
    </Editor>}
    {stopping && <Editor<{ status: string }> title={`Ngừng theo dõi — ${stopping.fullName}`} initial={{ status: 'DROPPED' }} close={() => setStopping(null)} save={v => api.enroll(stopping.id, { academicYearId: stopping.academicYearId!, classId: stopping.classId!, status: v.status })}>
      <Alert type="info" showIcon style={{ marginBottom: 16 }} message={`Cập nhật trạng thái tại lớp ${stopping.className} trong năm đang chọn; giữ hồ sơ, điểm, chuyên cần và các năm trước. Học sinh không còn được tính vào sĩ số đang học. Có thể khôi phục qua Xếp/chuyển lớp → Đang học.`} />
      {item('status', 'Trạng thái sau khi ngừng theo dõi', <Select options={studentStatuses.filter(s => s.value !== 'STUDYING')} />)}
    </Editor>}
    {csvOpen && <CsvImport {...context} close={() => setCsvOpen(false)} />}
  </Card>;
}

function Guardians({ manage }: Pick<Context, 'manage'>) {
  const [status, setStatus] = useState('PENDING'); const [request, setRequest] = useState(false); const [decision, setDecision] = useState<GuardianLink | null>(null);
  const data = useQuery({ queryKey: ['academic', 'links', manage, status], queryFn: () => api.links(!manage, status) });
  return <Card title={manage ? 'Xác minh liên kết phụ huynh' : 'Liên kết với con'} extra={manage ? <Select value={status} onChange={setStatus} options={['PENDING', 'VERIFIED', 'REJECTED'].map(value => ({ value, label: value }))} /> : <Button onClick={() => setRequest(true)}>Yêu cầu liên kết</Button>}>
    <Alert style={{ marginBottom: 16 }} type="info" showIcon message="Liên kết chỉ có hiệu lực sau khi cán bộ đối chiếu giấy tờ độc lập. Yêu cầu chưa xác minh không được mở dữ liệu học sinh." />
    {errorView(data.error)}
    <Table rowKey="id" dataSource={data.data} loading={data.isPending} scroll={{ x: 650 }} columns={[
      { title: 'Phụ huynh', dataIndex: 'guardianName' }, { title: 'ID học sinh', dataIndex: 'studentId' }, { title: 'Họ tên HS', render: (_, r) => r.studentName ?? 'Chờ xác minh' },
      { title: 'Quan hệ', dataIndex: 'relationship' }, { title: 'Trạng thái', dataIndex: 'status' }, { title: 'Ghi chú', dataIndex: 'verificationNotes' },
      ...(manage ? [{ title: '', render: (_: unknown, r: GuardianLink) => r.status !== 'REJECTED' && <Button size="small" onClick={() => setDecision(r)}>{r.status === 'VERIFIED' ? 'Thu hồi' : 'Xác minh'}</Button> }] : []),
    ]} />
    {request && <Editor<{ studentId: number; relationship: string }> title="Gửi yêu cầu liên kết" initial={{ relationship: 'MOTHER' }} close={() => setRequest(false)} save={v => api.requestLink(v.studentId, v.relationship)}>
      {item('studentId', 'ID học sinh do nhà trường cung cấp', <InputNumber min={1} style={{ width: '100%' }} />)}
      {item('relationship', 'Quan hệ', <Select options={[{ value: 'FATHER', label: 'Cha' }, { value: 'MOTHER', label: 'Mẹ' }, { value: 'SPONSOR', label: 'Người bảo trợ' }, { value: 'OTHER', label: 'Khác' }]} />)}
    </Editor>}
    {decision && <Editor<{ status: string; verificationNotes: string }> title="Quyết định xác minh" initial={{ status: decision.status === 'VERIFIED' ? 'REJECTED' : 'VERIFIED' }} close={() => setDecision(null)} save={v => api.decideLink(decision.id, v.status, v.verificationNotes)}>
      {item('status', 'Kết quả', <Select options={decision.status === 'VERIFIED' ? [{ value: 'REJECTED', label: 'Thu hồi liên kết' }] : [{ value: 'VERIFIED', label: 'Đã đối chiếu giấy tờ' }, { value: 'REJECTED', label: 'Từ chối' }]} />)}
      {item('verificationNotes', 'Căn cứ xác minh / lý do', <Input.TextArea maxLength={2000} />)}
    </Editor>}
  </Card>;
}

export function AcademicPage() {
  const { user, hasRole, hasAnyRole } = useAuth();
  const manage = !!user?.grants.some(g => ['principal', 'hieu_truong', 'pho_hieu_truong', 'giao_vu'].includes(g.roleId) && g.scopeType === 'GLOBAL' && g.scopeId === '*');
  const academicStaff = manage || hasAnyRole(['teacher', 'gv_bomon', 'gv_chunhiem', 'to_truong', 'to_pho']);
  const years = useQuery({ queryKey: ['academic', 'years'], queryFn: api.years });
  const [selectedYear, setYear] = useState<number>();
  const year = selectedYear ?? years.data?.find(y => y.isCurrent)?.id ?? years.data?.[0]?.id;
  const classes = useQuery({ queryKey: ['academic', 'classes', year], queryFn: () => api.classes({ academicYearId: year, size: 100 }), enabled: !!year && academicStaff });
  const context = { year, manage, classes: classes.data?.items ?? [] };
  return <Space direction="vertical" size="large" style={{ width: '100%' }}>
    <div><Typography.Title level={2}>Học vụ & Lớp học</Typography.Title><Typography.Text type="secondary">Năm học, hồ sơ và liên kết phụ huynh theo phạm vi được giao.</Typography.Text></div>
    {errorView(years.error)}{errorView(classes.error)}
    <Space><Typography.Text>Năm học</Typography.Text><Select style={{ width: 190 }} loading={years.isPending} value={year} onChange={setYear} options={years.data?.map(y => ({ value: y.id, label: y.name }))} /></Space>
    <Tabs destroyOnHidden items={[
      { key: 'students', label: 'Học sinh', children: <Students key={year} {...context} /> },
      ...(academicStaff ? [
        { key: 'classes', label: 'Lớp học', children: <Classes {...context} /> },
        { key: 'years', label: 'Năm học & học kỳ', children: <Years {...context} /> },
        { key: 'subjects', label: 'Môn học', children: <Subjects {...context} /> },
        { key: 'assignments', label: 'Phân công', children: <Assignments {...context} /> },
      ] : []),
      ...(manage || hasRole('guardian') ? [{ key: 'guardians', label: 'Phụ huynh', children: <Guardians {...context} /> }] : []),
    ]} />
  </Space>;
}
