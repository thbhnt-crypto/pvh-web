import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, App, Button, Card, Checkbox, Form, Input, InputNumber, Modal, Popconfirm, Progress, Radio, Select, Space, Statistic, Switch, Table, Tabs, Tag, Upload } from 'antd';
import { useAuth } from '../../context/useAuth';
import { learningApi as api, type Homework, type Submission, type AssignmentStudent, type LearningScope, type TeacherComment, type Question } from '../../api/learning';
import { academicApi } from '../../api/academic';
import { attendanceApi } from '../../api/attendance';
import { AsyncStateView } from '../../components/common/AsyncStateView';
import { RichText } from '../../components/common/RichText';
import { sgkQuizSubjects } from '../../data/sgkGameData';

const COMMENT_CATEGORY_LABELS: Record<string, string> = {
  ACADEMIC: 'Học tập',
  CONDUCT: 'Rèn luyện',
  GENERAL: 'Nhận xét chung',
};

const QUIZ_ROOM_STATUS_LABELS: Record<string, string> = {
  WAITING: 'Chờ bắt đầu',
  QUESTION: 'Đang mở câu hỏi',
  OPEN: 'Đang mở',
  CLOSED: 'Đã đóng',
  FINISHED: 'Đã kết thúc',
  CANCELLED: 'Đã hủy',
};

const QUIZ_ROOM_STATUS_COLORS: Record<string, string> = {
  WAITING: 'gold',
  QUESTION: 'blue',
  OPEN: 'blue',
  CLOSED: 'default',
  FINISHED: 'green',
  CANCELLED: 'red',
};

function useAction() {
  const { message } = App.useApp();
  const cache = useQueryClient();
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  async function run(fn: () => Promise<unknown>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      await fn();
      await cache.invalidateQueries({ queryKey: ['learning'] });
      void message.success('Đã ghi nhận trên máy chủ');
    } catch (e) {
      void message.error(e instanceof Error ? e.message : 'Thao tác thất bại');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return { run, busy };
}

function Attachment({ id }: { id?: string | null }) {
  return id ? <a href={`/api/v1/files/${id}`}>Tải tệp đính kèm</a> : null;
}

function remainingTime(dueAt: string, now: number) {
  const seconds = Math.ceil((new Date(dueAt).getTime() - now) / 1000);
  if (seconds <= 0) return 'Đã hết hạn';
  const days = Math.floor(seconds / 86400);
  const clock = [Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60].map(v => String(v).padStart(2, '0')).join(':');
  return `Còn ${days ? `${days} ngày ` : ''}${clock}`;
}

function FileField({ form, name = 'fileId', onUploading }: { form: ReturnType<typeof Form.useForm>[0]; name?: string; onUploading: (value: boolean) => void }) {
  const { run, busy } = useAction();
  return (
    <>
      <Form.Item name={name} label="Tệp đính kèm"><Input readOnly allowClear disabled={busy} /></Form.Item>
      <Upload disabled={busy} accept="application/pdf,image/png,image/jpeg" showUploadList={false} beforeUpload={f => { onUploading(true); void run(async () => { try { form.setFieldValue(name, (await attendanceApi.upload(f)).id); } finally { onUploading(false); } }); return false; }}>
        <Button loading={busy}>Tải PDF / ảnh</Button>
      </Upload>
    </>
  );
}

function Assignments({ scope, canTeach, student }: { scope?: LearningScope; canTeach: boolean; student: boolean }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<string>();
  const [deadline, setDeadline] = useState<string>();
  const [adding, setAdding] = useState(false);
  const [selected, setSelected] = useState<Homework>();
  const [grading, setGrading] = useState<Submission>();
  const [uploading, setUploading] = useState(false);
  const [form] = Form.useForm();
  const [submitForm] = Form.useForm();
  const [gradeForm] = Form.useForm();
  const { run, busy } = useAction();
  const q = useQuery({ queryKey: ['learning', 'assignments', scope?.classId, scope?.termId, scope?.subjectId, student ? status : undefined, deadline, page], queryFn: () => api.assignments({ classId: scope?.classId, termId: scope?.termId, subjectId: scope?.subjectId, status: student ? status : undefined, deadline, page }) });
  const subs = useQuery({ queryKey: ['learning', 'submissions', selected?.id], queryFn: () => api.submissions(selected!.id), enabled: !!selected && !canTeach });
  const roster = useQuery({ queryKey: ['learning', 'assignment-roster', selected?.id], queryFn: () => api.assignmentRoster(selected!.id), enabled: !!selected && canTeach });
  const rows: AssignmentStudent[] | undefined = canTeach ? roster.data : subs.data?.map(s => ({ studentId: s.studentId, studentName: s.studentName, studentCode: s.studentCode, submission: s }));
  const data = q.data?.data;
  return (
    <Card extra={canTeach && <Button type="primary" disabled={!scope} onClick={() => { setAdding(true); form.resetFields(); }}>Giao bài tập</Button>}>
      <Space wrap style={{ marginBottom: 16 }}>
        <Select aria-label="Lọc hạn nộp" allowClear placeholder="Hạn nộp bài tập" style={{ width: 220 }} value={deadline} onChange={v => { setDeadline(v); setPage(1); }} options={[{ value: 'OPEN', label: 'Còn hạn' }, { value: 'OVERDUE', label: 'Đã quá hạn' }]} />
        {student && <Select aria-label="Lọc tình trạng bài tập" allowClear placeholder="Tình trạng bài tập" style={{ width: 270 }} value={status} onChange={v => { setStatus(v); setPage(1); }} options={[['PENDING', 'Chưa nộp'], ['SUBMITTED', 'Đã nộp'], ['GRADED', 'Đã chấm'], ['CANCELLED', 'Đã hủy']].map(([value, label]) => ({ value, label }))} />}
      </Space>
      <AsyncStateView loading={q.isLoading} error={q.error} onRetry={() => void q.refetch()}>
        <Table rowKey="id" dataSource={data} scroll={{ x: 800 }} pagination={{ current: page, pageSize: 20, total: q.data?.meta.totalElements, onChange: setPage }} columns={[
          { title: 'Bài tập', dataIndex: 'title' },
          { title: 'Lớp / Môn', render: (_, a) => `${a.className} · ${a.subjectName}` },
          { title: 'Hạn nộp', render: (_, a) => <>{new Date(a.dueAt).toLocaleString('vi-VN')}{student && !a.cancelled && <div>{remainingTime(a.dueAt, now)}</div>}</> },
          { title: 'Tình trạng', render: (_, a) => a.cancelled ? <Tag color="red">Đã hủy</Tag> : student ? <Tag>{a.mySubmission?.gradedAt ? `Điểm: ${a.mySubmission.grade}` : a.mySubmission ? 'Đã nộp' : 'Chưa nộp'}</Tag> : `Đã giao: ${a.studentCount} · Đã nộp: ${a.submittedCount} · Đã chấm: ${a.gradedCount}` },
          { title: 'Mở', render: (_, a) => <Button onClick={() => { setSelected(a); submitForm.setFieldsValue({ answer: a.mySubmission?.answer || '', fileId: a.mySubmission?.fileId, version: a.mySubmission?.version || 0 }); }}>Chi tiết / Bài làm</Button> },
        ]} />
      </AsyncStateView>
      <Modal title="Giao bài tập cho lớp" open={adding} onCancel={() => { if (!uploading && !busy) setAdding(false); }} onOk={() => form.submit()} okButtonProps={{ disabled: uploading }} confirmLoading={busy}>
        <Form form={form} layout="vertical" onFinish={v => { if (uploading) return; void run(async () => { if (!scope) return; await api.create({ ...scope, ...v, title: v.title.trim(), instructions: v.instructions.trim(), dueAt: new Date(v.dueAt).toISOString() }); setAdding(false); }); }}>
          <Form.Item name="title" label="Tiêu đề" rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập tiêu đề bài tập' }]}><Input maxLength={200} /></Form.Item>
          <Form.Item name="instructions" label="Yêu cầu" rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập yêu cầu bài tập' }]}><Input.TextArea rows={6} maxLength={50000} /></Form.Item>
          <Form.Item
            name="dueAt"
            label="Hạn nộp (giờ địa phương)"
            rules={[
              { required: true, message: 'Vui lòng chọn hạn nộp' },
              {
                validator(_, val?: string) {
                  if (!val) return Promise.resolve();
                  if (new Date(val).getTime() <= Date.now()) {
                    return Promise.reject(new Error('Hạn nộp phải ở thời điểm tương lai'));
                  }
                  return Promise.resolve();
                },
              },
            ]}
          >
            <Input type="datetime-local" />
          </Form.Item>
          <FileField form={form} onUploading={setUploading} />
        </Form>
      </Modal>
      <Modal title={selected?.title} open={!!selected} onCancel={() => { if (!uploading && !busy) setSelected(undefined); }} footer={null} width={900} destroyOnClose>
        {selected && (
          <>
            <RichText text={selected.instructions} /><Attachment id={selected.fileId} />
            <p>Hạn nộp: {new Date(selected.dueAt).toLocaleString('vi-VN')}{student && !selected.cancelled && <> · {remainingTime(selected.dueAt, now)}</>}</p>
            {student && !selected.cancelled && !selected.mySubmission?.gradedAt && new Date(selected.dueAt).getTime() > now && (
              <Form form={submitForm} layout="vertical" onFinish={v => { if (uploading) return; void run(async () => { await api.submit(selected.id, v.answer || '', v.fileId || undefined, selected.mySubmission?.version || 0); setSelected(undefined); }); }}>
                <Form.Item name="answer" label="Bài làm"><Input.TextArea rows={6} maxLength={50000} /></Form.Item>
                <FileField form={submitForm} onUploading={setUploading} />
                <Button type="primary" htmlType="submit" disabled={uploading} loading={busy}>Nộp / Cập nhật bài</Button>
              </Form>
            )}
            <AsyncStateView loading={canTeach ? roster.isLoading : subs.isLoading} error={canTeach ? roster.error : subs.error}>
              <Table rowKey="studentId" dataSource={rows} scroll={{ x: 700 }} columns={[
                { title: 'Học sinh', render: (_, s) => `${s.studentCode} · ${s.studentName}` },
                { title: 'Tình trạng', render: (_, s) => <Tag>{s.submission?.gradedAt ? 'Đã chấm' : s.submission ? 'Đã nộp' : 'Chưa nộp'}</Tag> },
                { title: 'Bài làm', render: (_, s) => s.submission && <><p style={{ whiteSpace: 'pre-wrap' }}>{s.submission.answer}</p><Attachment id={s.submission.fileId} /></> },
                { title: 'Nộp lúc', render: (_, s) => s.submission ? new Date(s.submission.submittedAt).toLocaleString('vi-VN') : '—' },
                { title: 'Điểm / Nhận xét', render: (_, s) => s.submission && <>{s.submission.grade ?? 'Chưa chấm'}<p>{s.submission.feedback}</p></> },
                ...(canTeach ? [{ title: 'Chấm', render: (_: unknown, s: AssignmentStudent) => s.submission && <Button onClick={() => { setGrading(s.submission!); gradeForm.setFieldsValue({ grade: s.submission!.grade, feedback: s.submission!.feedback }); }}>Chấm bài</Button> }] : []),
              ]} />
            </AsyncStateView>
            {canTeach && !selected.cancelled && <Popconfirm title="Hủy giao bài này? Bài nộp được giữ lại." onConfirm={() => void run(async () => { await api.cancel(selected, 'Giáo viên hủy bài tập'); setSelected(undefined); })}><Button danger loading={busy}>Hủy bài tập</Button></Popconfirm>}
          </>
        )}
      </Modal>
      <Modal title="Chấm bài & Phản hồi" open={!!grading} onCancel={() => setGrading(undefined)} onOk={() => gradeForm.submit()} confirmLoading={busy}>
        <Form form={gradeForm} layout="vertical" onFinish={v => void run(async () => { if (!grading) return; await api.grade(grading, v.grade, v.feedback); setGrading(undefined); })}>
          <Form.Item name="grade" label="Điểm (0–10)" rules={[{ required: true }]}><InputNumber min={0} max={10} step={0.1} precision={1} /></Form.Item>
          <Form.Item name="feedback" label="Nhận xét" rules={[{ required: true, whitespace: true }]}><Input.TextArea rows={4} maxLength={4000} /></Form.Item>
        </Form>
      </Modal>
    </Card>
  );
}

function Comments({ classId, termId, year, writable }: { classId?: number; termId?: number; year?: number; writable: boolean }) {
  const { user, hasRole } = useAuth();
  const [studentId, setStudent] = useState<number>();
  const [editing, setEditing] = useState<TeacherComment | null>();
  const [form] = Form.useForm();
  const { run, busy } = useAction();
  const linked = useQuery({ queryKey: ['academic', 'my-links'], queryFn: () => academicApi.links(true), enabled: hasRole('guardian') });
  const roster = useQuery({ queryKey: ['academic', 'learning-students', classId, year], queryFn: () => academicApi.students({ classId, academicYearId: year, size: 100 }), enabled: writable && !!classId && !!year });
  const sid = hasRole('student') ? user?.id : studentId;
  const q = useQuery({ queryKey: ['learning', 'comments', sid, termId], queryFn: () => api.comments(sid!, termId!), enabled: !!sid && !!termId });
  return (
    <Card>
      <Space wrap style={{ marginBottom: 16 }}>
        {!hasRole('student') && <Select placeholder="Chọn học sinh" showSearch optionFilterProp="label" style={{ minWidth: 260 }} value={sid} onChange={setStudent} options={writable ? roster.data?.data.map(s => ({ value: s.id, label: `${s.studentCode} · ${s.fullName}` })) : linked.data?.filter(l => l.status === 'VERIFIED').map(l => ({ value: l.studentId, label: l.studentName || String(l.studentId) }))} />}
        {writable && <Button disabled={!sid || !classId || !termId} onClick={() => { setEditing(null); form.resetFields(); form.setFieldsValue({ category: 'GENERAL', visibleToStudent: false, version: 0 }); }}>Thêm nhận xét</Button>}
      </Space>
      {roster.error && <Alert type="error" message={roster.error.message} />}{linked.error && <Alert type="error" message={linked.error.message} />}
      <AsyncStateView loading={q.isLoading} error={q.error}>
        <Table rowKey="id" dataSource={q.data} scroll={{ x: 680 }} columns={[
          { title: 'Học sinh', dataIndex: 'studentName' },
          { title: 'Loại', render: (_, c) => <Tag color="blue">{COMMENT_CATEGORY_LABELS[c.category] ?? c.category}</Tag> },
          { title: 'Nhận xét', dataIndex: 'content' },
          { title: 'Hiển thị HS/PH', render: (_, c) => c.visibleToStudent ? 'Có' : 'Nội bộ' },
          ...(writable ? [{ title: 'Sửa', render: (_: unknown, c: TeacherComment) => <Button onClick={() => { setEditing(c); form.setFieldsValue(c); }}>Sửa</Button> }] : []),
        ]} />
      </AsyncStateView>
      <Modal title="Sổ nhận xét chủ nhiệm" open={editing !== undefined} onCancel={() => setEditing(undefined)} onOk={() => form.submit()} confirmLoading={busy}>
        <Form form={form} layout="vertical" onFinish={v => void run(async () => { if (!sid || !termId || !classId) return; await api.saveComment({ ...v, content: v.content.trim(), studentId: sid, termId, classId, version: editing?.version || 0 }, editing?.id); setEditing(undefined); })}>
          <Form.Item name="category" label="Loại" rules={[{ required: true }]}><Select options={Object.entries(COMMENT_CATEGORY_LABELS).map(([value, label]) => ({ value, label }))} /></Form.Item>
          <Form.Item name="content" label="Nội dung" rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập nội dung nhận xét' }]}><Input.TextArea rows={5} maxLength={4000} /></Form.Item>
          <Form.Item name="visibleToStudent" label="Cho học sinh / phụ huynh đã xác minh xem" valuePropName="checked"><Switch /></Form.Item>
        </Form>
      </Modal>
    </Card>
  );
}

function QuizRoomView({ id }: { id: number }) {
  const { run, busy } = useAction();
  const cache = useQueryClient();
  const [now, setNow] = useState(() => Date.now());
  const q = useQuery({ queryKey: ['learning', 'room', id], queryFn: () => api.room(id), refetchInterval: query => ['FINISHED', 'CANCELLED'].includes(query.state.data?.status || '') ? false : 2000, retry: false });
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const room = q.data;
  const seconds = room?.closesAt ? Math.max(0, Math.ceil((new Date(room.closesAt).getTime() - now) / 1000)) : 0;
  return (
    <AsyncStateView loading={q.isLoading} error={q.error} onRetry={() => void q.refetch()}>
      {room && (
        <Card
          title={`Phòng ${room.pin}`}
          extra={
            <Tag color={QUIZ_ROOM_STATUS_COLORS[room.status] ?? 'default'}>
              {QUIZ_ROOM_STATUS_LABELS[room.status] ?? room.status}
            </Tag>
          }
        >
          <Space wrap size="large">
            <Statistic title="Học sinh" value={room.participantCount} />
            <Statistic title="Câu" value={room.currentIndex + 1} suffix={`/ ${room.totalQuestions}`} />
            <Statistic title="Còn lại" value={seconds} suffix="giây" />
          </Space>
          {room.question && (
            <>
              <h2>{room.question.question}</h2>
              <Space direction="vertical" style={{ width: '100%' }}>
                {room.question.options.map((o, i) => (
                  <Button key={i} block style={{ textAlign: 'left', whiteSpace: 'normal', height: 'auto', minHeight: 42 }} disabled={room.host || room.answered || seconds === 0 || busy} onClick={() => void run(async () => { const r = await api.answer(room, i); cache.setQueryData(['learning', 'room', id], r); })}>
                    {String.fromCharCode(65 + i)}. {o}
                  </Button>
                ))}
              </Space>
              {room.answered && <Alert type="success" message="Máy chủ đã ghi nhận đáp án. Kết quả xuất hiện khi phòng kết thúc." />}
            </>
          )}
          {room.host && !['FINISHED', 'CANCELLED'].includes(room.status) && (
            <Space wrap style={{ marginTop: 20 }}>
              <Button type="primary" loading={busy} onClick={() => void run(async () => { const r = await api.next(room); cache.setQueryData(['learning', 'room', id], r); })}>
                {room.status === 'WAITING' ? 'Bắt đầu' : room.currentIndex + 1 === room.totalQuestions ? 'Kết thúc & Công bố' : 'Chốt câu & Chuyển tiếp'}
              </Button>
              <Popconfirm title="Hủy phòng?" onConfirm={() => void run(async () => { const r = await api.next(room, true); cache.setQueryData(['learning', 'room', id], r); })}>
                <Button danger loading={busy}>Hủy phòng</Button>
              </Popconfirm>
            </Space>
          )}
          {!!room.leaders.length && (
            <>
              <h3>Bảng kết quả (đồng điểm cùng số câu đúng)</h3>
              <Table rowKey="studentId" scroll={{ x: 420 }} pagination={false} dataSource={room.leaders} columns={[
                { title: 'Học sinh', dataIndex: 'name' },
                { title: 'Câu đúng', dataIndex: 'correct' },
                { title: 'Đã trả lời', dataIndex: 'answered' },
              ]} />
            </>
          )}
          {room.results.map(r => <p key={r.position}>Câu {r.position + 1}: {String.fromCharCode(65 + r.correctIndex)} · {r.explanation}</p>)}
        </Card>
      )}
    </AsyncStateView>
  );
}

function QuestionBank({ scope, openRoom }: { scope: LearningScope; openRoom: (id: number) => void }) {
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<React.Key[]>([]);
  const [editing, setEditing] = useState<Question | null>();
  const [seconds, setSeconds] = useState(30);
  const [form] = Form.useForm();
  const { run, busy } = useAction();
  const options = Form.useWatch('options', form) as string[] | undefined;
  const q = useQuery({ queryKey: ['learning', 'questions', scope, page], queryFn: () => api.questions(scope, page) });
  return (
    <Card title="Ngân hàng câu hỏi" extra={<Button onClick={() => { setEditing(null); form.resetFields(); form.setFieldsValue({ options: ['', '', '', ''], correctIndex: 0 }); }}>Soạn câu hỏi</Button>}>
      <Alert type="info" message="Chọn câu hỏi để tạo phòng. Nội dung và đáp án được chụp lại khi tạo; chỉnh ngân hàng không thay đổi phòng đang thi." style={{ marginBottom: 16 }} />
      <AsyncStateView loading={q.isLoading} error={q.error}>
        <Table rowKey="id" scroll={{ x: 640 }} dataSource={q.data?.data} rowSelection={{ selectedRowKeys: selected, onChange: setSelected, preserveSelectedRowKeys: true }} pagination={{ current: page, pageSize: 100, total: q.data?.meta.totalElements, onChange: setPage }} columns={[
          { title: 'Câu hỏi', dataIndex: 'question' },
          { title: 'Đáp án', render: (_, r) => `${String.fromCharCode(65 + r.correctIndex)} · ${r.options[r.correctIndex]}` },
          { title: 'Sửa', render: (_, r) => <Button onClick={() => { setEditing(r); form.setFieldsValue(r); }}>Sửa</Button> },
        ]} />
      </AsyncStateView>
      <Space wrap>
        <span>Giây/câu:</span>
        <InputNumber min={10} max={300} precision={0} value={seconds} onChange={v => setSeconds(v || 30)} />
        <Button type="primary" disabled={!selected.length || selected.length > 50} loading={busy} onClick={() => void run(async () => openRoom((await api.createRoom(scope, selected.map(Number), seconds)).id))}>
          Tạo phòng ({selected.length}/50 câu)
        </Button>
      </Space>
      <Modal title="Soạn câu hỏi" open={editing !== undefined} onCancel={() => setEditing(undefined)} onOk={() => form.submit()} confirmLoading={busy}>
        <Form form={form} layout="vertical" onFinish={v => void run(async () => { await api.saveQuestion({ ...scope, ...v, question: v.question.trim(), version: editing?.version || 0 }, editing?.id); setEditing(undefined); })}>
          <Form.Item name="question" label="Câu hỏi" rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập nội dung câu hỏi' }]}><Input.TextArea rows={3} maxLength={4000} /></Form.Item>
          <Form.List name="options">{(fields, { add, remove }) => <>{fields.map(f => <Space key={f.key} align="baseline"><Form.Item name={f.name} label={String.fromCharCode(65 + f.name)} rules={[{ required: true, whitespace: true }]}><Input maxLength={1000} /></Form.Item><Button disabled={fields.length <= 2} onClick={() => { const correct = form.getFieldValue('correctIndex') as number | undefined; remove(f.name); if (correct !== undefined) form.setFieldValue('correctIndex', correct === f.name ? undefined : correct > f.name ? correct - 1 : correct); }}>Bỏ</Button></Space>)}<Button disabled={fields.length >= 6} onClick={() => add('')}>Thêm lựa chọn</Button></>}</Form.List>
          <Form.Item name="correctIndex" label="Đáp án đúng" rules={[{ required: true }]}><Select options={options?.map((text, index) => ({ value: index, label: `${String.fromCharCode(65 + index)}. ${text || '(Chưa nhập)'}` }))} /></Form.Item>
          <Form.Item name="explanation" label="Giải thích"><Input.TextArea maxLength={4000} /></Form.Item>
        </Form>
      </Modal>
    </Card>
  );
}

function LiveQuiz({ scope, canTeach, student }: { scope?: LearningScope; canTeach: boolean; student: boolean }) {
  const { user } = useAuth();
  const storageKey = `learning-quiz-room:${user?.id}`;
  const [id, setId] = useState<number | undefined>(() => {
    try {
      const saved = Number(sessionStorage.getItem(storageKey));
      return Number.isSafeInteger(saved) && saved > 0 ? saved : undefined;
    } catch {
      return undefined;
    }
  });
  const [pin, setPin] = useState('');
  const [page, setPage] = useState(1);
  const { run, busy } = useAction();
  useEffect(() => {
    try {
      if (id) sessionStorage.setItem(storageKey, String(id));
      else sessionStorage.removeItem(storageKey);
    } catch {
      /* A room can still be joined by PIN if browser storage is unavailable. */
    }
  }, [id, storageKey]);
  const rooms = useQuery({ queryKey: ['learning', 'rooms', page], queryFn: () => api.rooms(page), enabled: canTeach });
  return (
    <Space direction="vertical" style={{ width: '100%' }} size="large">
      {student && (
        <Card>
          <Space wrap>
            <Input aria-label="Mã phòng Quiz" placeholder="PVH-XXXXXXXX" value={pin} onChange={e => setPin(e.target.value.trim().toUpperCase())} maxLength={12} />
            <Button type="primary" loading={busy} onClick={() => void run(async () => setId((await api.join(pin)).id))}>Tham gia</Button>
          </Space>
        </Card>
      )}
      {id && <><Button onClick={() => setId(undefined)}>Đóng màn hình phòng</Button><QuizRoomView key={id} id={id} /></>}
      {canTeach && (
        <>
          <Card title="Phòng đã tạo">
            {rooms.error && <Alert type="error" message={rooms.error.message} />}
            <Table rowKey="id" scroll={{ x: 520 }} dataSource={rooms.data?.data} loading={rooms.isLoading} pagination={{ current: page, pageSize: 20, total: rooms.data?.meta.totalElements, onChange: setPage }} columns={[
              { title: 'PIN', dataIndex: 'pin' },
              {
                title: 'Trạng thái',
                render: (_, r) => (
                  <Tag color={QUIZ_ROOM_STATUS_COLORS[r.status] ?? 'default'}>
                    {QUIZ_ROOM_STATUS_LABELS[r.status] ?? r.status}
                  </Tag>
                ),
              },
              { title: 'Học sinh', dataIndex: 'participantCount' },
              { title: 'Mở', render: (_, r) => <Button onClick={() => setId(r.id)}>Điều khiển</Button> },
            ]} />
          </Card>
          {scope ? <QuestionBank key={`${scope.classId}-${scope.termId}-${scope.subjectId}`} scope={scope} openRoom={setId} /> : <Alert type="info" message="Chọn lớp, học kỳ và môn để soạn câu hỏi hoặc tạo phòng." />}
        </>
      )}
    </Space>
  );
}

function LuckyWheel({ scope }: { scope: LearningScope }) {
  const q = useQuery({ queryKey: ['learning', 'wheel-roster', scope], queryFn: () => api.roster(scope) });
  const [chosen, setChosen] = useState<number[]>([]);
  const [withoutRepeat, setWithoutRepeat] = useState(true);
  const [spinning, setSpinning] = useState(false);
  const [angle, setAngle] = useState(0);
  const pool = q.data?.filter(s => !withoutRepeat || !chosen.includes(s.id)) || [];
  const current = q.data?.find(s => s.id === chosen.at(-1));
  return (
    <Card title="Vòng quay gọi học sinh">
      <AsyncStateView loading={q.isLoading} error={q.error}>
        <Checkbox checked={withoutRepeat} onChange={e => setWithoutRepeat(e.target.checked)}>Không lặp lại trong lượt này</Checkbox>
        <p>Có {pool.length} học sinh trong danh sách đang học để chọn.</p>
        <div aria-hidden style={{ width: 120, height: 120, margin: 20, borderRadius: '50%', border: '14px solid #0b57d0', borderTopColor: '#0e9f6e', transform: `rotate(${angle}deg)`, transition: 'transform 1.5s ease-out' }}>▲</div>
        <Space>
          <Button type="primary" disabled={spinning || !pool.length} onClick={() => { const n = new Uint32Array(1); const limit = Math.floor(4294967296 / pool.length) * pool.length; do { crypto.getRandomValues(n); } while (n[0] >= limit); const pick = pool[n[0] % pool.length]; setSpinning(true); setAngle(a => a + 1080 + (n[0] % 360)); window.setTimeout(() => { setChosen(prev => [...prev, pick.id]); setSpinning(false); }, 1500); }}>Quay</Button>
          <Button disabled={spinning} onClick={() => setChosen([])}>Lượt mới</Button>
        </Space>
        <h2 aria-live="polite">{spinning ? 'Đang quay…' : current ? `${current.studentCode} · ${current.fullName}` : 'Sẵn sàng'}</h2>
        <p>Đã chọn: {chosen.map((id, i) => <Tag key={i}>{q.data?.find(s => s.id === id)?.fullName}</Tag>)}</p>
      </AsyncStateView>
    </Card>
  );
}

function PracticeRound({ subject }: { subject: typeof sgkQuizSubjects[number] }) {
  const [index, setIndex] = useState(0);
  const [seconds, setSeconds] = useState(30);
  const [answer, setAnswer] = useState<number>();
  const [correct, setCorrect] = useState(0);
  const q = subject.questions[index];
  const done = index >= subject.questions.length;
  useEffect(() => {
    if (done || answer !== undefined || seconds === 0) return;
    const timer = window.setTimeout(() => setSeconds(t => t - 1), 1000);
    return () => clearTimeout(timer);
  }, [answer, seconds, done]);
  if (done) return <Card title="Hoàn tất tự luyện"><Statistic title="Câu đúng" value={correct} suffix={`/ ${subject.questions.length}`} /><Button onClick={() => { setIndex(0); setSeconds(30); setAnswer(undefined); setCorrect(0); }}>Luyện lại</Button></Card>;
  return (
    <Card title={`${subject.name} — Câu ${index + 1}/${subject.questions.length}`}>
      <Progress percent={seconds / 30 * 100} format={() => `${seconds}s`} />
      <h3>{q.question}</h3>
      <Space direction="vertical">{q.options.map((o, i) => <Button key={i} disabled={answer !== undefined || seconds === 0} onClick={() => { setAnswer(i); if (i === q.correct) setCorrect(v => v + 1); }}>{o}</Button>)}</Space>
      {(answer !== undefined || seconds === 0) && <><Alert type={answer === q.correct ? 'success' : 'info'} message={`Đáp án: ${q.options[q.correct]}`} description={q.explanation} /><Button onClick={() => { setIndex(v => v + 1); setSeconds(30); setAnswer(undefined); }}>Tiếp tục</Button></>}
    </Card>
  );
}

function Practice() {
  const [subject, setSubject] = useState(sgkQuizSubjects[0].id);
  return (
    <Space direction="vertical" style={{ width: '100%' }}>
      <Alert type="info" message="Tự luyện từ bộ câu hỏi SGK của prototype. Kết quả chỉ ở lượt luyện này, không ghi vào sổ điểm." />
      <Radio.Group value={subject} onChange={e => setSubject(e.target.value)} options={sgkQuizSubjects.map(s => ({ value: s.id, label: s.name }))} optionType="button" />
      <PracticeRound key={subject} subject={sgkQuizSubjects.find(s => s.id === subject)!} />
    </Space>
  );
}

export function LearningPage() {
  const { user, hasAnyRole, hasRole } = useAuth();
  const manager = hasAnyRole(['principal', 'hieu_truong', 'pho_hieu_truong', 'giao_vu']);
  const canTeach = manager || hasAnyRole(['teacher', 'gv_bomon', 'to_truong', 'to_pho']);
  const commentWriter = manager || hasRole('gv_chunhiem');
  const staff = canTeach || commentWriter;
  const canViewComments = commentWriter || hasAnyRole(['student', 'guardian']);
  const canPractice = staff || hasRole('student');
  const years = useQuery({ queryKey: ['academic', 'years'], queryFn: academicApi.years });
  const [selectedYear, setYear] = useState<number>();
  const year = selectedYear ?? years.data?.find(y => y.isCurrent)?.id ?? years.data?.[0]?.id;
  const terms = useQuery({ queryKey: ['academic', 'terms', year], queryFn: () => academicApi.terms(year!), enabled: !!year });
  const [selectedTerm, setTerm] = useState<number>();
  const termId = terms.data?.some(t => t.id === selectedTerm) ? selectedTerm : terms.data?.find(t => t.isCurrent)?.id ?? terms.data?.[0]?.id;
  const classes = useQuery({ queryKey: ['academic', 'classes', year], queryFn: () => academicApi.classes({ academicYearId: year, size: 100 }), enabled: !!year && staff });
  const [classId, setClass] = useState<number>();
  const subjects = useQuery({ queryKey: ['academic', 'subjects'], queryFn: academicApi.subjects, enabled: staff });
  const [subjectId, setSubject] = useState<string>();
  const scope = classId && termId && subjectId ? { classId, termId, subjectId } : undefined;
  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <h1>Học trực tuyến & Quiz</h1>
      {[years.error, terms.error, classes.error, subjects.error].filter(Boolean).map((e, i) => <Alert key={i} type="error" message={e!.message} />)}
      <Space wrap>
        <Select aria-label="Năm học" style={{ width: 170 }} value={year} options={years.data?.map(y => ({ value: y.id, label: y.name }))} onChange={v => { setYear(v); setClass(undefined); }} />
        <Select aria-label="Học kỳ" style={{ width: 180 }} value={termId} options={terms.data?.map(t => ({ value: t.id, label: t.name }))} onChange={setTerm} />
        {staff && (
          <>
            <Select aria-label="Lớp" placeholder="Lớp" style={{ width: 150 }} value={classId} options={classes.data?.data.map(c => ({ value: sId(c), label: c.name }))} onChange={setClass} />
            <Select aria-label="Môn học" placeholder="Môn" style={{ width: 180 }} value={subjectId} options={subjects.data?.map(s => ({ value: s.id, label: s.name }))} onChange={setSubject} />
          </>
        )}
      </Space>
      <Tabs key={user?.id} destroyOnHidden items={[
        { key: 'assignments', label: 'Bài tập & Bài nộp', children: <Assignments scope={scope} canTeach={canTeach} student={hasRole('student')} /> },
        ...(canViewComments ? [{ key: 'comments', label: 'Sổ nhận xét', children: <Comments key={`${classId}-${termId}`} classId={classId} termId={termId} year={year} writable={commentWriter} /> }] : []),
        ...(canTeach || hasRole('student') ? [{ key: 'quiz', label: 'Quiz trực tiếp & Ngân hàng', children: <LiveQuiz scope={scope} canTeach={canTeach} student={hasRole('student')} /> }] : []),
        ...(canPractice ? [{ key: 'practice', label: 'Chơi mà học', children: <Practice /> }] : []),
        ...(canTeach ? [{ key: 'wheel', label: 'Vòng quay may mắn', children: scope ? <LuckyWheel key={`${classId}-${termId}-${subjectId}`} scope={scope} /> : <Alert type="info" message="Chọn lớp, học kỳ và môn học." /> }] : []),
      ]} />
    </Space>
  );
}

function sId(c: { id: number }) {
  return c.id;
}
