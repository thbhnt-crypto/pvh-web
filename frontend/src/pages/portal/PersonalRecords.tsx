import { useRef, useState } from 'react';
import { Alert, Button, Card, Empty, Input, Select, Space, Table, Typography } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { academicApi } from '../../api/academic';
import { apiClient } from '../../api/client';
import { authApi } from '../../api/auth';
import { useAuth } from '../../context/useAuth';
import type { StudentGrades, SchoolSchedule } from '../../types/grading';
import type { AttendanceHistory } from '../../types/attendance';

type Tool = 'GRADES' | 'ATTENDANCE' | 'SCHEDULE';
interface Page<T> { content: T[]; totalElements: number }
type Result = { tool: 'GRADES'; result: StudentGrades } | { tool: 'ATTENDANCE'; result: Page<AttendanceHistory> } | { tool: 'SCHEDULE'; result: Page<SchoolSchedule> };
const statusLabels: Record<string, string> = { PRESENT: 'Có mặt', EXCUSED_ABSENCE: 'Vắng có phép', UNEXCUSED_ABSENCE: 'Vắng không phép', LATE: 'Đi trễ' };
const schoolTime = (value: string) => new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(value));

export function PersonalRecords() {
  const { user } = useAuth();
  const years = useQuery({ queryKey: ['academic', 'years'], queryFn: academicApi.years });
  const [chosenYear, setYear] = useState<number>();
  const year = chosenYear ?? years.data?.find(y => y.isCurrent)?.id ?? years.data?.[0]?.id;
  const terms = useQuery({ queryKey: ['academic', 'terms', year], queryFn: () => academicApi.terms(year!), enabled: !!year });
  const [chosenTerm, setTerm] = useState<number>();
  const term = terms.data?.some(t => t.id === chosenTerm) ? chosenTerm : terms.data?.find(t => t.isCurrent)?.id ?? terms.data?.[0]?.id;
  const [search, setSearch] = useState('');
  const students = useQuery({ queryKey: ['personal-tools', 'students', user?.id, year, search], queryFn: () => academicApi.students({ academicYearId: year, q: search || undefined, size: 100 }), enabled: !!year });
  const [studentId, setStudent] = useState<number>();
  const selectedStudent = studentId ?? (students.data?.items.length === 1 ? students.data.items[0].id : undefined);
  const [tool, setTool] = useState<Tool>('GRADES');
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
  const [fromDate, setFrom] = useState(today.slice(0, 7) + '-01');
  const [toDate, setTo] = useState(today);
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState<Error>();
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [page, setPage] = useState(1);
  const load = async (nextPage = 1) => {
    if (busy || busyRef.current) return;
    busyRef.current = true;
    setResult(undefined); setError(undefined); setPage(nextPage); setBusy(true);
    try {
      await authApi.getCsrf();
      setResult(await apiClient.post<Result>('/ai/personal-tools', { tool, studentId: selectedStudent, termId: term, academicYearId: year, fromDate, toDate, page: nextPage, size: 20 }));
    } catch (failure) { setError(failure as Error); } finally { busyRef.current = false; setBusy(false); }
  };
  const pagination = result && result.tool !== 'GRADES' ? { current: page, pageSize: 20, total: result.result.totalElements, showSizeChanger: false, onChange: (value: number) => void load(value) } : false;
  return <Card title="Tra cứu học tập cá nhân">
    <Typography.Paragraph>Chọn học sinh bạn được phép theo dõi để xem điểm, chuyên cần hoặc lịch học. Phụ huynh cần có liên kết đã xác minh.</Typography.Paragraph>
    <Space wrap style={{ marginBottom: 16 }}>
      <Select aria-label="Năm học tra cứu" placeholder="Năm học" style={{ minWidth: 170 }} value={year} options={years.data?.map(y => ({ value: y.id, label: y.name }))} onChange={value => { setYear(value); setTerm(undefined); setStudent(undefined); setResult(undefined); setSearch(''); }} />
      <Select aria-label="Học sinh tra cứu" placeholder="Chọn / tìm học sinh" style={{ minWidth: 230 }} showSearch filterOption={false} onSearch={setSearch} loading={students.isFetching} value={selectedStudent} options={students.data?.items.map(s => ({ value: s.id, label: `${s.fullName} · ${s.studentCode}` }))} onChange={value => { setStudent(value); setResult(undefined); }} />
      <Select aria-label="Nội dung tra cứu" value={tool} style={{ width: 155 }} options={[{ value: 'GRADES', label: 'Điểm học tập' }, { value: 'ATTENDANCE', label: 'Chuyên cần' }, { value: 'SCHEDULE', label: 'Lịch học' }]} onChange={value => { setTool(value); setResult(undefined); }} />
      {tool === 'GRADES' ? <Select aria-label="Học kỳ tra cứu" placeholder="Học kỳ" value={term} style={{ minWidth: 140 }} options={terms.data?.map(t => ({ value: t.id, label: t.name }))} onChange={value => { setTerm(value); setResult(undefined); }} /> : <>
        <Input aria-label="Từ ngày tra cứu" type="date" value={fromDate} style={{ width: 155 }} onChange={e => { setFrom(e.target.value); setResult(undefined); }} />
        <Input aria-label="Đến ngày tra cứu" type="date" value={toDate} min={fromDate} style={{ width: 155 }} onChange={e => { setTo(e.target.value); setResult(undefined); }} />
      </>}
      <Button type="primary" loading={busy} disabled={!selectedStudent || !year || (tool === 'GRADES' ? !term : !fromDate || !toDate || fromDate > toDate)} onClick={() => void load()}>Tra cứu</Button>
    </Space>
    {(error || years.error || terms.error || students.error) && <Alert type="error" showIcon message={(error || years.error || terms.error || students.error)?.message} />}
    {!students.isLoading && !students.error && students.data?.items.length === 0 && <Empty description="Chưa có học sinh được phép theo dõi trong năm học này." />}
    {result?.tool === 'GRADES' && <><Typography.Paragraph type="secondary">{result.result.formula}</Typography.Paragraph><Table rowKey="subjectId" dataSource={result.result.subjects} pagination={false} scroll={{ x: 430 }} columns={[
      { title: 'Môn học', dataIndex: 'subjectName' }, { title: 'Trung bình', dataIndex: 'average', render: value => value ?? 'Chưa đủ điểm' },
    ]} expandable={{ expandedRowRender: subject => <Table rowKey="assessmentId" dataSource={subject.assessments} pagination={false} scroll={{ x: 360 }} columns={[{ title: 'Cột điểm', dataIndex: 'title' }, { title: 'Hệ số', dataIndex: 'weight' }, { title: 'Điểm', dataIndex: 'value', render: value => value ?? 'Chưa có điểm' }]} /> }} /></>}
    {result?.tool === 'ATTENDANCE' && <Table rowKey="id" dataSource={result.result.content} pagination={pagination} scroll={{ x: 550 }} columns={[
      { title: 'Ngày', dataIndex: 'sessionDate' }, { title: 'Buổi', dataIndex: 'sessionType', render: value => value === 'MORNING' ? 'Sáng' : value === 'AFTERNOON' ? 'Chiều' : value },
      { title: 'Trạng thái', dataIndex: 'status', render: value => statusLabels[value] ?? 'Chưa điểm danh' }, { title: 'Ghi chú', dataIndex: 'reason' },
    ]} />}
    {result?.tool === 'SCHEDULE' && <Table rowKey="id" dataSource={result.result.content} pagination={pagination} scroll={{ x: 700 }} columns={[
      { title: 'Nội dung', dataIndex: 'title' }, { title: 'Môn học', dataIndex: 'subjectName' }, { title: 'Bắt đầu', dataIndex: 'startAt', render: schoolTime }, { title: 'Kết thúc', dataIndex: 'endAt', render: schoolTime }, { title: 'Địa điểm', dataIndex: 'location' },
    ]} />}
  </Card>;
}
