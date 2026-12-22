import { useState, type ReactNode } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Card, Form, Input, InputNumber, Modal, Popconfirm, Select, Space, Table, Tabs, Tag, Typography, message } from 'antd';
import { academicApi as api } from '../../api/academic';
import { useAuth } from '../../context/useAuth';
import type { AcademicYear, Term, SchoolClass, Subject, Student, StudentInput, GuardianLink, CsvResult } from '../../types/academic';

const required = [{ required: true, message: 'Vui lòng nhập thông tin' }];
const requiredText = [{ required: true, whitespace: true, message: 'Vui lòng nhập thông tin hợp lệ' }];

const studentStatuses = [
  { value: 'STUDYING', label: 'Đang học' },
  { value: 'RESERVED', label: 'Bảo lưu' },
  { value: 'TRANSFERRED', label: 'Chuyển trường' },
  { value: 'TRANSFERRED_OUT', label: 'Chuyển trường' },
  { value: 'GRADUATED', label: 'Đã tốt nghiệp' },
  { value: 'DROPPED', label: 'Nghỉ học' },
  { value: 'DROPPED_OUT', label: 'Thôi học' },
];

const DEPT_LABELS: Record<string, string> = {
  TO_TOAN: 'Tổ Toán',
  TO_TIN_HOC: 'Tổ Tin học',
  TO_TOAN_TIN: 'Tổ Toán - Tin',
  TO_NGU_VAN: 'Tổ Ngữ văn',
  TO_VAN: 'Tổ Ngữ văn',
  TO_NGOAI_NGU: 'Tổ Ngoại ngữ',
  TO_ANH: 'Tổ Ngoại ngữ',
  TO_LY_CONG_NGHE: 'Tổ Vật lý - Công nghệ',
  TO_HOA_SINH: 'Tổ Hóa - Sinh',
  TO_LY_HOA_SINH: 'Tổ Lý - Hóa - Sinh',
  TO_SU_DIA_KTPL: 'Tổ Sử - Địa - GDKT&PL',
  TO_SU_DIA_CD: 'Tổ Sử - Địa - GDCD',
  TO_GDTC_GDQP: 'Tổ GDTC - GDQPAN',
  TO_THE_DUC: 'Tổ GDTC - GDQPAN',
  TO_NHAC_HOA: 'Tổ Nghệ thuật',
  TO_NGHE_THUAT: 'Tổ Nghệ thuật',
  VAN_PHONG: 'Văn phòng',
  BGH: 'Ban Giám hiệu',
};

const GUARDIAN_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Chờ xác minh',
  VERIFIED: 'Đã xác minh',
  REJECTED: 'Từ chối',
};

const GUARDIAN_RELATIONSHIP_LABELS: Record<string, string> = {
  FATHER: 'Cha',
  MOTHER: 'Mẹ',
  GUARDIAN: 'Người giám hộ',
  SPONSOR: 'Người bảo trợ',
  GRANDPARENT: 'Ông / Bà',
  OTHER: 'Khác',
};

const todayIso = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

const errorView = (error: Error | null) => error ? <Alert type="error" showIcon message={error.message} style={{ marginBottom: 16 }} /> : null;
const item = (name: string, label: string, child: ReactNode, mandatory = true, isText = false) => (
  <Form.Item key={name} name={name} label={label} rules={mandatory ? (isText ? requiredText : required) : []}>{child}</Form.Item>
);

function Editor<T extends object>({ title, initial, children, save, close }: { title: string; initial: Partial<T>; children: ReactNode; save: (value: T) => Promise<unknown>; close: () => void }) {
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: save,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['academic'] });
      close();
      void message.success('Đã lưu dữ liệu');
    },
  });
  return (
    <Modal open title={title} onCancel={close} footer={null} destroyOnClose>
      {errorView(mutation.error)}
      <Form<T>
        layout="vertical"
        initialValues={initial}
        onFinish={value => {
          if (mutation.isPending) return;
          mutation.mutate(value);
        }}
      >
        <div style={{ maxHeight: '65vh', overflowY: 'auto', paddingRight: 8 }}>{children}</div>
        <Button htmlType="submit" type="primary" loading={mutation.isPending}>Lưu</Button>
      </Form>
    </Modal>
  );
}

function useAction() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (action: () => Promise<unknown>) => action(),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['academic'] });
      void message.success('Đã cập nhật');
    },
    onError: (err: Error) => {
      void message.error(err.message);
    },
  });
}

interface Context { year?: number; manage: boolean; classes: SchoolClass[] }

function endDateAfterStartRule(startField = 'startDate') {
  return ({ getFieldValue }: { getFieldValue: (name: string) => string | undefined }) => ({
    validator(_: unknown, value?: string) {
      const start = getFieldValue(startField);
      if (!value || !start) return Promise.resolve();
      if (value <= start) {
        return Promise.reject(new Error('Ngày kết thúc phải sau ngày bắt đầu'));
      }
      return Promise.resolve();
    },
  });
}

function Years({ year, manage }: Pick<Context, 'year' | 'manage'>) {
  const years = useQuery({ queryKey: ['academic', 'years'], queryFn: api.years });
  const terms = useQuery({ queryKey: ['academic', 'terms', year], queryFn: () => api.terms(year!), enabled: !!year });
  const [editYear, setEditYear] = useState<Partial<AcademicYear> | null>(null);
  const [editTerm, setEditTerm] = useState<Partial<Term> | null>(null);
  const action = useAction();
  return (
    <Space direction="vertical" style={{ width: '100%' }} size="large">
      {errorView(years.error)}{errorView(terms.error)}
      <Card title="Năm học" extra={manage && <Button onClick={() => setEditYear({ isCurrent: false })}>Thêm năm học</Button>}>
        <Table rowKey="id" loading={years.isPending} dataSource={years.data} pagination={false} scroll={{ x: 600 }} columns={[
          { title: 'Năm học', dataIndex: 'name' },
          { title: 'Bắt đầu', dataIndex: 'startDate' },
          { title: 'Kết thúc', dataIndex: 'endDate' },
          { title: 'Trạng thái', render: (_, r) => r.isCurrent ? <Tag color="green">Hiện hành</Tag> : '—' },
          ...(manage ? [{
            title: 'Thao tác',
            render: (_: unknown, r: AcademicYear) => (
              <Space>
                <Button size="small" onClick={() => setEditYear(r)}>Sửa</Button>
                {!r.isCurrent && (
                  <Popconfirm title="Chuyển năm học hiện hành?" onConfirm={() => { if (!action.isPending) action.mutate(() => api.activateYear(r.id)); }}>
                    <Button size="small" loading={action.isPending}>Kích hoạt</Button>
                  </Popconfirm>
                )}
              </Space>
            ),
          }] : []),
        ]} />
      </Card>
      <Card title="Học kỳ của năm đang chọn" extra={manage && year && <Button onClick={() => setEditTerm({ termNumber: 1, isCurrent: false })}>Thêm học kỳ</Button>}>
        <Table rowKey="id" dataSource={terms.data ?? []} loading={!!year && terms.isPending} pagination={false} scroll={{ x: 600 }} columns={[
          { title: 'Học kỳ', dataIndex: 'name' },
          { title: 'Bắt đầu', dataIndex: 'startDate' },
          { title: 'Kết thúc', dataIndex: 'endDate' },
          { title: 'Hiện hành', render: (_, r) => r.isCurrent ? <Tag color="green">Đang học</Tag> : '—' },
          ...(manage ? [{
            title: 'Thao tác',
            render: (_: unknown, r: Term) => (
              <Space>
                <Button size="small" onClick={() => setEditTerm(r)}>Sửa</Button>
                {!r.isCurrent && <Button size="small" loading={action.isPending} onClick={() => { if (!action.isPending) action.mutate(() => api.activateTerm(r.id)); }}>Kích hoạt</Button>}
              </Space>
            ),
          }] : []),
        ]} />
      </Card>
      {editYear && (
        <Editor<Omit<AcademicYear, 'id'>> title="Năm học" initial={editYear} close={() => setEditYear(null)} save={v => api.saveYear({ ...v, name: v.name.trim(), isCurrent: v.isCurrent ?? editYear.isCurrent ?? false }, editYear.id)}>
          {item('name', 'Tên năm học', <Input maxLength={64} placeholder="2026–2027" />, true, true)}
          {item('startDate', 'Ngày bắt đầu', <Input type="date" />)}
          <Form.Item name="endDate" label="Ngày kết thúc" dependencies={['startDate']} rules={[...required, endDateAfterStartRule('startDate')]}>
            <Input type="date" />
          </Form.Item>
        </Editor>
      )}
      {editTerm && year && (
        <Editor<Omit<Term, 'id' | 'academicYearId'>> title="Học kỳ" initial={editTerm} close={() => setEditTerm(null)} save={v => api.saveTerm(year, { ...v, name: v.name.trim(), isCurrent: v.isCurrent ?? editTerm.isCurrent ?? false }, editTerm.id)}>
          {item('name', 'Tên học kỳ', <Input maxLength={64} />, true, true)}
          {item('termNumber', 'Số học kỳ', <InputNumber min={1} max={2} precision={0} />)}
          {item('startDate', 'Ngày bắt đầu', <Input type="date" />)}
          <Form.Item name="endDate" label="Ngày kết thúc" dependencies={['startDate']} rules={[...required, endDateAfterStartRule('startDate')]}>
            <Input type="date" />
          </Form.Item>
        </Editor>
      )}
    </Space>
  );
}

const CLASS_SESSION_LABELS: Record<string, string> = {
  BOTH: 'Nguyên ngày (T2–T5 cả ngày, T6 sáng)',
  MORNING: 'Chỉ học Buổi sáng',
  AFTERNOON: 'Chỉ học Buổi chiều',
};

function Classes({ year, manage, classes }: Context) {
  const [editing, setEditing] = useState<Partial<SchoolClass> | null>(null);
  const teachers = useQuery({ queryKey: ['academic', 'teachers'], queryFn: api.teachers, enabled: manage });
  return (
    <Card title="Danh mục lớp học" extra={manage && year && <Button onClick={() => setEditing({ academicYearId: year, gradeLevel: 10, session: 'BOTH' })}>Thêm lớp</Button>}>
      {errorView(teachers.error)}
      <Table rowKey="id" dataSource={classes} scroll={{ x: 760 }} columns={[
        { title: 'Lớp', dataIndex: 'name' },
        { title: 'Khối', dataIndex: 'gradeLevel' },
        { title: 'Buổi học', render: (_, r) => <Tag color={r.session === 'BOTH' ? 'green' : r.session === 'AFTERNOON' ? 'geekblue' : 'gold'}>{CLASS_SESSION_LABELS[r.session ?? 'BOTH'] ?? r.session}</Tag> },
        { title: 'GVCN', dataIndex: 'homeroomTeacherName' },
        { title: 'Phòng', dataIndex: 'roomNumber' },
        { title: 'Sĩ số đang học', dataIndex: 'studentCount' },
        ...(manage ? [{ title: '', render: (_: unknown, r: SchoolClass) => <Button size="small" onClick={() => setEditing(r)}>Sửa</Button> }] : []),
      ]} />
      {editing && (
        <Editor<Omit<SchoolClass, 'id' | 'studentCount' | 'homeroomTeacherName'>> title="Thông tin lớp" initial={editing} close={() => setEditing(null)} save={v => api.saveClass({ ...v, name: v.name.trim(), roomNumber: v.roomNumber?.trim() || null }, editing.id)}>
          <Form.Item name="academicYearId" hidden><InputNumber /></Form.Item>
          {item('name', 'Tên lớp', <Input maxLength={32} />, true, true)}
          {item('gradeLevel', 'Khối', <Select options={[10, 11, 12].map(value => ({ value, label: `Khối ${value}` }))} />)}
          {item('session', 'Buổi học', <Select options={Object.entries(CLASS_SESSION_LABELS).map(([value, label]) => ({ value, label }))} />)}
          {item('homeroomTeacherId', 'Giáo viên chủ nhiệm', <Select allowClear showSearch optionFilterProp="label" options={teachers.data?.map(t => ({ value: t.id, label: t.fullName }))} />, false)}
          {item('roomNumber', 'Phòng học', <Input maxLength={32} />, false)}
        </Editor>
      )}
    </Card>
  );
}

function Subjects({ manage }: Pick<Context, 'manage'>) {
  const subjects = useQuery({ queryKey: ['academic', 'subjects'], queryFn: api.subjects });
  const [editing, setEditing] = useState<Partial<Subject> | null>(null);
  return (
    <Card title="Môn học" extra={manage && <Button onClick={() => setEditing({ credits: 1, weeklyPeriods: 2 })}>Thêm môn</Button>}>
      {errorView(subjects.error)}
      <Table rowKey="id" dataSource={subjects.data} loading={subjects.isPending} scroll={{ x: 560 }} columns={[
        { title: 'Môn học / Hoạt động GD', dataIndex: 'name' },
        { title: 'Tổ chuyên môn', render: (_, r) => r.departmentId ? (DEPT_LABELS[r.departmentId] ?? r.departmentId) : 'Toàn trường' },
        { title: 'Hình thức ĐG', render: (_, r) => (r as Subject & { evaluationMode?: string }).evaluationMode === 'COMMENT' ? <Tag color="cyan">Nhận xét</Tag> : <Tag color="blue">Tính điểm</Tag> },
        { title: 'Tiết/tuần', dataIndex: 'weeklyPeriods' },
        ...(manage ? [{ title: '', render: (_: unknown, r: Subject) => <Button size="small" onClick={() => setEditing(r)}>Sửa</Button> }] : []),
      ]} />
      {editing && (
        <Editor<Subject> title="Môn học" initial={editing} close={() => setEditing(null)} save={v => api.saveSubject({ ...v, id: v.id.trim().toUpperCase(), name: v.name.trim() }, !!subjects.data?.some(s => s.id === editing.id))}>
          {item('id', 'Mã môn (A–Z, 0–9, _)', <Input disabled={!!editing.id} maxLength={32} />, true, true)}
          {item('name', 'Tên môn', <Input maxLength={64} />, true, true)}
          {item('departmentId', 'Tổ chuyên môn', <Select allowClear options={Object.entries(DEPT_LABELS).map(([value, label]) => ({ value, label }))} />, false)}
          {item('credits', 'Hệ số', <InputNumber min={1} max={10} precision={0} />)}
          {item('weeklyPeriods', 'Số tiết/tuần', <InputNumber min={1} max={30} precision={0} />)}
        </Editor>
      )}
    </Card>
  );
}

function Assignments({ year, classes, manage }: Context) {
  const data = useQuery({ queryKey: ['academic', 'assignments', year], queryFn: () => api.assignments({ academicYearId: year }), enabled: !!year });
  const teachers = useQuery({ queryKey: ['academic', 'teachers'], queryFn: api.teachers, enabled: manage });
  const subjects = useQuery({ queryKey: ['academic', 'subjects'], queryFn: api.subjects });
  const terms = useQuery({ queryKey: ['academic', 'terms', year], queryFn: () => api.terms(year!), enabled: !!year });
  const [open, setOpen] = useState(false);
  const action = useAction();
  return (
    <Card title="Phân công giảng dạy" extra={manage && year && <Button onClick={() => setOpen(true)}>Phân công</Button>}>
      {errorView(data.error)}{errorView(teachers.error)}{errorView(subjects.error)}{errorView(terms.error)}
      <Table rowKey="id" dataSource={data.data ?? []} loading={!!year && data.isPending} scroll={{ x: 650 }} columns={[
        { title: 'Lớp', dataIndex: 'className' },
        { title: 'Môn', dataIndex: 'subjectName' },
        { title: 'Giáo viên', dataIndex: 'teacherName' },
        { title: 'Học kỳ', render: (_, r) => r.termId ? terms.data?.find(t => t.id === r.termId)?.name : 'Cả năm' },
        ...(manage ? [{ title: '', render: (_: unknown, r: { id: number }) => <Popconfirm title="Gỡ phân công này?" onConfirm={() => { if (!action.isPending) action.mutate(() => api.unassign(r.id)); }}><Button size="small" danger loading={action.isPending}>Gỡ</Button></Popconfirm> }] : []),
      ]} />
      {open && year && (
        <Editor<{ classId: number; subjectId: string; teacherId: number; termId?: number }> title="Phân công giáo viên" initial={{}} close={() => setOpen(false)} save={v => api.assign({ ...v, academicYearId: year })}>
          {item('classId', 'Lớp', <Select options={classes.map(c => ({ value: c.id, label: c.name }))} />)}
          {item('subjectId', 'Môn', <Select options={subjects.data?.map(s => ({ value: s.id, label: s.name }))} />)}
          {item('teacherId', 'Giáo viên', <Select showSearch optionFilterProp="label" options={teachers.data?.map(t => ({ value: t.id, label: t.fullName }))} />)}
          {item('termId', 'Học kỳ (để trống = cả năm)', <Select allowClear options={terms.data?.map(t => ({ value: t.id, label: t.name }))} />, false)}
        </Editor>
      )}
    </Card>
  );
}

function CsvImport({ year, classes, close }: Context & { close: () => void }) {
  const [file, setFile] = useState<File>();
  const [classId, setClass] = useState<number>();
  const [result, setResult] = useState<CsvResult>();
  const client = useQueryClient();
  const mutation = useMutation({
    mutationFn: (mode: 'validate' | 'apply') => api.importCsv(file!, year!, classId!, mode),
    onSuccess: r => {
      setResult(r);
      if (r.importedCount) {
        void client.invalidateQueries({ queryKey: ['academic'] });
        void message.success(`Đã nhập ${r.importedCount} học sinh`);
      }
    },
  });
  return (
    <Modal open title="Nhập CSV học sinh" onCancel={() => { if (!mutation.isPending) close(); }} closable={!mutation.isPending} maskClosable={!mutation.isPending} keyboard={!mutation.isPending} footer={null} width={780}>
      <Space direction="vertical" style={{ width: '100%' }}>
        <Alert type="info" message="CSV UTF-8, tối đa 500 dòng / 2 MB. Kiểm tra dữ liệu trước khi nhập. Nếu có dòng lỗi, toàn bộ tệp sẽ không được ghi." />
        <Typography.Paragraph copyable>studentCode,fullName,dateOfBirth,gender,email,identityNumber</Typography.Paragraph>
        <Select disabled={mutation.isPending} style={{ width: '100%' }} placeholder="Chọn lớp nhận học sinh" value={classId} onChange={v => { setClass(v); setResult(undefined); }} options={classes.map(c => ({ value: c.id, label: c.name }))} />
        <Input disabled={mutation.isPending} type="file" accept=".csv,text/csv" onChange={e => { setFile(e.target.files?.[0]); setResult(undefined); }} />
        {errorView(mutation.error)}
        {mutation.isPending && mutation.variables === 'apply' && <Alert type="info" showIcon message="Đang nhập danh sách học sinh, vui lòng chờ hoàn tất." />}
        <Space>
          <Button disabled={!file || !classId || mutation.isPending} loading={mutation.isPending && mutation.variables === 'validate'} onClick={() => mutation.mutate('validate')}>Kiểm tra</Button>
          <Popconfirm title="Nhập toàn bộ các dòng hợp lệ vào lớp đã chọn?" onConfirm={() => mutation.mutate('apply')}>
            <Button type="primary" loading={mutation.isPending && mutation.variables === 'apply'} disabled={!result?.valid || !file || !classId || mutation.isPending || !!result.importedCount}>Nhập dữ liệu</Button>
          </Popconfirm>
        </Space>
        {result && (
          <>
            <Alert type={result.valid ? 'success' : 'error'} message={`${result.acceptedRows}/${result.totalRows} dòng hợp lệ; đã nhập ${result.importedCount} dòng`} />
            <Table size="small" scroll={{ x: 480 }} rowKey={r => `${r.row}-${r.field}-${r.message}`} dataSource={result.errors} columns={[{ title: 'Dòng', dataIndex: 'row' }, { title: 'Cột', dataIndex: 'field' }, { title: 'Lỗi', dataIndex: 'message' }]} />
          </>
        )}
      </Space>
    </Modal>
  );
}

function Students(context: Context) {
  const { year, classes, manage } = context;
  const [page, setPage] = useState(1);
  const [classId, setClass] = useState<number>();
  const [grade, setGrade] = useState<number>();
  const [status, setStatus] = useState<string>();
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<Partial<Student> | null>(null);
  const [transfer, setTransfer] = useState<Student | null>(null);
  const [stopping, setStopping] = useState<Student | null>(null);
  const [csvOpen, setCsvOpen] = useState(false);
  const data = useQuery({ queryKey: ['academic', 'students', year, classId, grade, status, q, page], queryFn: () => api.students({ academicYearId: year, classId, gradeLevel: grade, status, q, page, size: 20 }) });
  const maxDob = todayIso();
  return (
    <Card title="Hồ sơ học sinh" extra={manage && year && (
      <Space wrap>
        <Button onClick={() => setCsvOpen(true)}>Nhập CSV</Button>
        <Button href={`/api/v1/students/export-csv?academicYearId=${year}${classId ? `&classId=${classId}` : ''}`}>Xuất CSV</Button>
        <Button type="primary" onClick={() => setEditing({ academicYearId: year, gender: 'NAM', ethnicity: 'Kinh', enrollmentYear: new Date().getFullYear() })}>Thêm học sinh</Button>
      </Space>
    )}>
      <Space wrap style={{ marginBottom: 16 }}>
        <Input.Search aria-label="Tìm học sinh" placeholder="Mã hoặc họ tên" allowClear onSearch={v => { setQ(v); setPage(1); }} />
        <Select allowClear placeholder="Lớp" style={{ minWidth: 130 }} value={classId} onChange={v => { setClass(v); setPage(1); }} options={classes.map(c => ({ value: c.id, label: c.name }))} />
        <Select allowClear placeholder="Khối" style={{ width: 100 }} onChange={v => { setGrade(v); setPage(1); }} options={[10, 11, 12].map(value => ({ value, label: `Khối ${value}` }))} />
        <Select allowClear placeholder="Trạng thái" style={{ minWidth: 160 }} onChange={v => { setStatus(v); setPage(1); }} options={studentStatuses.filter((s, idx, arr) => arr.findIndex(x => x.label === s.label) === idx)} />
      </Space>
      {errorView(data.error)}
      <Table rowKey="id" loading={data.isPending} dataSource={data.data?.items} scroll={{ x: 750 }} pagination={{ current: page, pageSize: 20, total: data.data?.meta.totalElements, showSizeChanger: false, onChange: setPage }} columns={[
        { title: 'Mã HS', dataIndex: 'studentCode' },
        { title: 'Họ tên', dataIndex: 'fullName' },
        { title: 'Ngày sinh', dataIndex: 'dateOfBirth' },
        { title: 'Lớp', dataIndex: 'className' },
        { title: 'Trạng thái', render: (_, r) => studentStatuses.find(s => s.value === r.status)?.label ?? r.status },
        ...(manage ? [{
          title: '',
          render: (_: unknown, r: Student) => (
            <Space wrap>
              <Button size="small" onClick={() => setEditing(r)}>Sửa</Button>
              <Button size="small" onClick={() => setTransfer(r)}>Xếp/chuyển lớp</Button>
              {r.status === 'STUDYING' && r.classId !== null && r.academicYearId !== null && <Button size="small" danger onClick={() => setStopping(r)}>Ngừng theo dõi</Button>}
            </Space>
          ),
        }] : []),
      ]} />
      {editing && (
        <Editor<StudentInput> title={editing.id ? 'Cập nhật học sinh' : 'Thêm học sinh'} initial={editing as Partial<StudentInput>} close={() => setEditing(null)} save={v => api.saveStudent({ ...v, fullName: v.fullName.trim(), studentCode: v.studentCode?.trim() }, editing.id)}>
          {!editing.id && (
            <>
              {item('studentCode', 'Mã học sinh / tên đăng nhập', <Input maxLength={32} />, true, true)}
              {item('email', 'Email nhận đặt lại mật khẩu', <Input type="email" />, false)}
              {item('enrollmentYear', 'Năm nhập học', <InputNumber min={1900} max={2200} precision={0} />)}
              <Form.Item name="academicYearId" hidden><InputNumber /></Form.Item>
              {item('classId', 'Lớp', <Select options={classes.map(c => ({ value: c.id, label: c.name }))} />)}
            </>
          )}
          {item('fullName', 'Họ tên', <Input maxLength={128} />, true, true)}
          <Form.Item
            name="dateOfBirth"
            label="Ngày sinh"
            rules={[
              ...required,
              {
                validator(_, val?: string) {
                  if (!val) return Promise.resolve();
                  if (val > maxDob) return Promise.reject(new Error('Ngày sinh không được vượt quá hôm nay'));
                  return Promise.resolve();
                },
              },
            ]}
          >
            <Input type="date" max={maxDob} />
          </Form.Item>
          {item('gender', 'Giới tính', <Select options={[{ value: 'NAM', label: 'Nam' }, { value: 'NU', label: 'Nữ' }]} />)}
          {item('ethnicity', 'Dân tộc', <Input maxLength={32} />, false)}
          {item('identityNumber', 'CCCD (9 hoặc 12 chữ số)', <Input maxLength={12} />, false)}
          {item('birthPlace', 'Nơi sinh', <Input maxLength={128} />, false)}
          {item('address', 'Địa chỉ', <Input.TextArea maxLength={2000} />, false)}
        </Editor>
      )}
      {transfer && year && (
        <Editor<{ classId: number; status: string }> title={`Xếp/chuyển lớp — ${transfer.fullName}`} initial={{ classId: transfer.classId ?? undefined, status: transfer.status }} close={() => setTransfer(null)} save={v => api.enroll(transfer.id, { ...v, academicYearId: year })}>
          {item('classId', 'Lớp đích', <Select options={classes.map(c => ({ value: c.id, label: c.name }))} />)}
          {item('status', 'Trạng thái', <Select options={studentStatuses.filter((s, idx, arr) => arr.findIndex(x => x.label === s.label) === idx)} />)}
        </Editor>
      )}
      {stopping && (
        <Editor<{ status: string }> title={`Ngừng theo dõi — ${stopping.fullName}`} initial={{ status: 'DROPPED' }} close={() => setStopping(null)} save={v => api.enroll(stopping.id, { academicYearId: stopping.academicYearId!, classId: stopping.classId!, status: v.status })}>
          <Alert type="info" showIcon style={{ marginBottom: 16 }} message={`Cập nhật trạng thái tại lớp ${stopping.className} trong năm đang chọn; giữ hồ sơ, điểm, chuyên cần và các năm trước. Học sinh không còn được tính vào sĩ số đang học. Có thể khôi phục qua Xếp/chuyển lớp → Đang học.`} />
          {item('status', 'Trạng thái sau khi ngừng theo dõi', <Select options={studentStatuses.filter(s => s.value !== 'STUDYING' && s.value !== 'TRANSFERRED_OUT' && s.value !== 'DROPPED_OUT')} />)}
        </Editor>
      )}
      {csvOpen && <CsvImport {...context} close={() => setCsvOpen(false)} />}
    </Card>
  );
}

function Guardians({ canVerify }: { canVerify: boolean }) {
  const [status, setStatus] = useState('PENDING');
  const [request, setRequest] = useState(false);
  const [decision, setDecision] = useState<GuardianLink | null>(null);
  const data = useQuery({ queryKey: ['academic', 'links', canVerify, status], queryFn: () => api.links(!canVerify, status) });
  const maxDob = todayIso();
  return (
    <Card
      title={canVerify ? 'Xác nhận liên kết phụ huynh' : 'Liên kết với con'}
      extra={
        canVerify ? (
          <Select
            value={status}
            onChange={setStatus}
            options={[
              ...Object.entries(GUARDIAN_STATUS_LABELS).map(([value, label]) => ({ value, label })),
              { value: 'ALL', label: 'Tất cả' },
            ]}
          />
        ) : (
          <Button onClick={() => setRequest(true)}>Yêu cầu liên kết</Button>
        )
      }
    >
      <Alert
        style={{ marginBottom: 16 }}
        type="info"
        showIcon
        message="Phụ huynh liên kết bằng Mã học sinh và Ngày sinh của con. Nếu SĐT chưa có trong hồ sơ gia đình, giáo viên chủ nhiệm hoặc Giáo vụ sẽ đối chiếu xác nhận trước khi mở dữ liệu học sinh."
      />
      {errorView(data.error)}
      <Table rowKey="id" dataSource={data.data} loading={data.isPending} scroll={{ x: 700 }} columns={[
        {
          title: 'Phụ huynh',
          render: (_, r) => (
            <div>
              <div>{r.guardianName}</div>
              {r.guardianPhone && <div style={{ fontSize: 12, color: '#64748B' }}>{r.guardianPhone}</div>}
            </div>
          ),
        },
        { title: 'Mã HS', render: (_, r) => r.studentCode ?? 'Chờ xác minh' },
        { title: 'Họ tên HS', render: (_, r) => r.studentName ?? 'Chờ xác minh' },
        { title: 'Lớp', render: (_, r) => r.className ?? '—' },
        { title: 'Quan hệ', render: (_, r) => GUARDIAN_RELATIONSHIP_LABELS[r.relationship] ?? r.relationship },
        {
          title: 'Trạng thái',
          render: (_, r) => (
            <Tag color={r.status === 'VERIFIED' ? 'green' : r.status === 'REJECTED' ? 'red' : 'gold'}>
              {GUARDIAN_STATUS_LABELS[r.status] ?? r.status}
            </Tag>
          ),
        },
        { title: 'Ghi chú', dataIndex: 'verificationNotes' },
        ...(canVerify ? [{ title: '', render: (_: unknown, r: GuardianLink) => r.status !== 'REJECTED' && <Button size="small" onClick={() => setDecision(r)}>{r.status === 'VERIFIED' ? 'Thu hồi' : 'Xác minh'}</Button> }] : []),
      ]} />
      {request && (
        <Editor<{ studentCode: string; studentDateOfBirth: string; relationship: string }>
          title="Gửi yêu cầu liên kết con"
          initial={{ relationship: 'MOTHER' }}
          close={() => setRequest(false)}
          save={v => api.requestLink(v.studentCode.trim().toUpperCase(), v.studentDateOfBirth, v.relationship)}
        >
          {item('studentCode', 'Mã học sinh', <Input maxLength={32} placeholder="Ví dụ: DS-HS-0350" />, true, true)}
          {item('studentDateOfBirth', 'Ngày sinh học sinh', <Input type="date" max={maxDob} />)}
          {item('relationship', 'Quan hệ', <Select options={[{ value: 'MOTHER', label: 'Mẹ' }, { value: 'FATHER', label: 'Cha' }, { value: 'GUARDIAN', label: 'Người giám hộ' }, { value: 'OTHER', label: 'Khác' }]} />)}
        </Editor>
      )}
      {decision && (
        <Editor<{ status: string; verificationNotes: string }> title="Quyết định xác minh" initial={{ status: decision.status === 'VERIFIED' ? 'REJECTED' : 'VERIFIED' }} close={() => setDecision(null)} save={v => api.decideLink(decision.id, v.status, v.verificationNotes.trim())}>
          {item('status', 'Kết quả', <Select options={decision.status === 'VERIFIED' ? [{ value: 'REJECTED', label: 'Thu hồi liên kết' }] : [{ value: 'VERIFIED', label: 'Đã đối chiếu giấy tờ' }, { value: 'REJECTED', label: 'Từ chối' }]} />)}
          {item('verificationNotes', 'Căn cứ xác minh / lý do', <Input.TextArea maxLength={2000} />, true, true)}
        </Editor>
      )}
    </Card>
  );
}

export function AcademicPage() {
  const { user, hasRole, hasAnyRole } = useAuth();
  const manage = !!user?.grants.some(g => ['principal', 'hieu_truong', 'pho_hieu_truong', 'giao_vu'].includes(g.roleId) && g.scopeType === 'GLOBAL' && g.scopeId === '*');
  const canVerifyGuardian = manage || hasRole('gv_chunhiem');
  const academicStaff = manage || hasAnyRole(['teacher', 'gv_bomon', 'gv_chunhiem', 'to_truong', 'to_pho']);
  const years = useQuery({ queryKey: ['academic', 'years'], queryFn: api.years });
  const [selectedYear, setYear] = useState<number>();
  const year = selectedYear ?? years.data?.find(y => y.isCurrent)?.id ?? years.data?.[0]?.id;
  const classes = useQuery({ queryKey: ['academic', 'classes', year], queryFn: () => api.classes({ academicYearId: year, size: 100 }), enabled: !!year && academicStaff });
  const context = { year, manage, classes: classes.data?.items ?? [] };
  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <div>
        <Typography.Title level={2}>Học vụ & Lớp học</Typography.Title>
        <Typography.Text type="secondary">Năm học, hồ sơ và liên kết phụ huynh theo phạm vi được giao.</Typography.Text>
      </div>
      {errorView(years.error)}{errorView(classes.error)}
      <Space>
        <Typography.Text>Năm học</Typography.Text>
        <Select style={{ width: 190 }} loading={years.isPending} value={year} onChange={setYear} options={years.data?.map(y => ({ value: y.id, label: y.name }))} />
      </Space>
      <Tabs destroyOnHidden items={[
        { key: 'students', label: 'Học sinh', children: <Students key={year} {...context} /> },
        ...(academicStaff ? [
          { key: 'classes', label: 'Lớp học', children: <Classes {...context} /> },
          { key: 'years', label: 'Năm học & học kỳ', children: <Years {...context} /> },
          { key: 'subjects', label: 'Môn học', children: <Subjects {...context} /> },
          { key: 'assignments', label: 'Phân công', children: <Assignments {...context} /> },
        ] : []),
        ...(canVerifyGuardian || hasRole('guardian') ? [{ key: 'guardians', label: 'Phụ huynh', children: <Guardians canVerify={canVerifyGuardian} /> }] : []),
      ]} />
    </Space>
  );
}
