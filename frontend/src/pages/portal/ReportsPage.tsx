import { useState } from 'react';
import { Alert, Button, Card, Descriptions, Input, Modal, Progress, Select, Space, Statistic, Table, Tabs } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../context/useAuth';
import { academicApi } from '../../api/academic';
import { reportingApi as api, type Audit } from '../../api/reporting';
import { Metrics } from '../../components/common/Metrics';
import { AsyncStateView } from '../../components/common/AsyncStateView';
import { TeacherWorkloads } from './TeacherWorkloads';

function AuditTrail() {
  const [page, setPage] = useState(1); const [action, setAction] = useState(''); const [type, setType] = useState('');
  const [selected, setSelected] = useState<Audit>();
  const q = useQuery({ queryKey: ['audit', page, action, type], queryFn: () => api.audit(page, action, type) });
  return <Card title="Nhật ký hệ thống"><Space wrap><Input.Search aria-label="Lọc hành động nhật ký" placeholder="Mã hành động chính xác" allowClear onSearch={v => { setAction(v); setPage(1); }} /><Input.Search aria-label="Lọc loại đối tượng nhật ký" placeholder="Loại đối tượng" allowClear onSearch={v => { setType(v); setPage(1); }} /></Space><AsyncStateView loading={q.isLoading} error={q.error}><Table rowKey="id" dataSource={q.data?.data} scroll={{ x: 1000 }} pagination={{ current: page, total: q.data?.meta.totalElements, pageSize: 20, showSizeChanger: false, onChange: setPage }} columns={[{ title: 'Thời gian', render: (_, r) => new Date(r.occurredAt).toLocaleString('vi-VN') }, { title: 'Tài khoản', dataIndex: 'actorId' }, { title: 'Vai trò', dataIndex: 'actorRole' }, { title: 'Hành động', dataIndex: 'action' }, { title: 'Đối tượng', dataIndex: 'resourceType' }, { title: 'Mã', dataIndex: 'resourceId' }, { title: 'Trạng thái', dataIndex: 'status' }, { title: 'Xem', render: (_, r) => <Button onClick={() => setSelected(r)}>Chi tiết</Button> }]} /></AsyncStateView>
    <Modal title="Chi tiết nhật ký" open={!!selected} onCancel={() => setSelected(undefined)} footer={null} width={760}>
      {selected && <><Descriptions column={1} items={[{ key: 'time', label: 'Thời gian', children: new Date(selected.occurredAt).toLocaleString('vi-VN') }, { key: 'actor', label: 'Tài khoản / Vai trò', children: `${selected.actorId ?? 'Hệ thống'} / ${selected.actorRole ?? 'Chưa ghi nhận'}` }, { key: 'action', label: 'Hành động', children: selected.action }, { key: 'resource', label: 'Đối tượng', children: `${selected.resourceType} #${selected.resourceId}` }, { key: 'ip', label: 'IP kết nối', children: selected.clientIp || 'Chưa ghi nhận' }]} />
        {selected.payloadRestricted ? <Alert type="info" message="Dữ liệu chi tiết thuộc phạm vi nghiệp vụ của Ban giám hiệu." /> : selected.payload ? <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{formatAuditPayload(selected.payload)}</pre> : <p>Bản ghi này chưa lưu dữ liệu chi tiết trước/sau.</p>}
      </>}
    </Modal>
  </Card>;
}
function formatAuditPayload(value: string) { try { return JSON.stringify(JSON.parse(value), null, 2); } catch { return value; } }
function TechnicalStats() { const q = useQuery({ queryKey: ['technical-stats'], queryFn: api.technical }); return <AsyncStateView loading={q.isLoading} error={q.error}>{q.data && <Metrics values={q.data} />}</AsyncStateView>; }
const TT22_BAND_LABELS: Record<string, string> = {
  TOT: 'Tốt',
  KHA: 'Khá',
  DAT: 'Đạt',
  CHUA_DAT: 'Chưa đạt',
  CAN_CO_GANG: 'Chưa đạt',
  CHUA_CO_DIEM: 'Chưa đủ điểm',
};

const ASSESSMENT_FILTER_OPTIONS = [
  { value: 'TX', label: 'Thường xuyên (TX)' },
  { value: 'MIDTERM', label: 'Giữa kỳ (GK)' },
  { value: 'FINAL', label: 'Cuối kỳ (CK)' },
  { value: 'ORAL', label: 'Miệng (cũ → TX)' },
  { value: 'QUIZ15', label: '15 phút (cũ → TX)' },
  { value: 'TEST1', label: '1 tiết (cũ → TX)' },
];

function SchoolReports({ school }: { school: boolean }) {
  const [selectedYear, setYear] = useState<number>(); const [selectedTerm, setTerm] = useState<number>(); const [classId, setClass] = useState<number>(); const [page, setPage] = useState(1); const [band, setBand] = useState<string>(); const [grade, setGrade] = useState<number>();
  const [subjectId, setSubject] = useState<string>(); const [assessmentType, setAssessmentType] = useState<string>();
  const years = useQuery({ queryKey: ['academic-years'], queryFn: academicApi.years }); const year = selectedYear ?? years.data?.find(y => y.isCurrent)?.id ?? years.data?.[0]?.id;
  const terms = useQuery({ queryKey: ['terms', year], queryFn: () => academicApi.terms(year!), enabled: !!year }); const term = selectedTerm ?? terms.data?.find(t => t.isCurrent)?.id ?? terms.data?.[0]?.id;
  const classes = useQuery({ queryKey: ['report-classes', year], queryFn: () => academicApi.classes({ academicYearId: year, size: 100 }), enabled: !!year });
  const subjects = useQuery({ queryKey: ['academic', 'subjects'], queryFn: academicApi.subjects, enabled: school });
  const attendance = useQuery({ queryKey: ['attendance-report', year, classId], queryFn: () => api.attendance(year!, classId), enabled: !!year });
  const academic = useQuery({ queryKey: ['academic-report', term, classId, subjectId, assessmentType], queryFn: () => api.academic(term!, classId, subjectId, assessmentType), enabled: school && !!term });
  const quality = useQuery({ queryKey: ['student-quality', term, page, classId, grade, band], queryFn: () => api.quality(term!, page, classId, grade, band), enabled: school && !!term });
  return <Space direction="vertical" size="large" style={{ width: '100%' }}>
    {[years, terms, classes, subjects].map((q, i) => q.error ? <Alert key={i} type="error" message={q.error.message} /> : null)}
    <Space wrap><Select aria-label="Năm học báo cáo" placeholder="Năm học" style={{ width: 200 }} value={year} options={years.data?.map(y => ({ value: y.id, label: y.name }))} onChange={v => { setYear(v); setTerm(undefined); setClass(undefined); setPage(1); }} /><Select aria-label="Học kỳ báo cáo" placeholder="Học kỳ" style={{ width: 160 }} value={term} options={terms.data?.map(t => ({ value: t.id, label: t.name }))} onChange={v => { setTerm(v); setPage(1); }} /><Select aria-label="Lớp báo cáo" placeholder="Tất cả lớp có quyền" allowClear style={{ width: 230 }} value={classId} options={classes.data?.data.map(c => ({ value: c.id, label: c.name }))} onChange={v => { setClass(v); setPage(1); }} /></Space>
    {classes.data && classes.data.meta.totalElements > 100 && <Alert type="info" message="Bộ chọn đang hiển thị 100 lớp đầu; báo cáo tổng vẫn tính toàn bộ lớp được phép." />}
    {!year && !years.isLoading && <Alert type="info" message="Chưa có năm học để lập báo cáo." />}
    {!!year && <Card title="Chuyên cần"><AsyncStateView loading={attendance.isLoading} error={attendance.error}>{attendance.data && <><p>{attendance.data.scope}</p><Statistic title="Tỷ lệ có mặt" value={attendance.data.presentRate ?? 'Chưa có lượt ghi nhận'} suffix={attendance.data.presentRate === null ? undefined : '%'} /><Table rowKey="status" pagination={false} dataSource={Object.entries(attendance.data.counts).map(([status, count]) => ({ status, count }))} columns={[{ title: 'Trạng thái', dataIndex: 'status' }, { title: 'Số lượt', dataIndex: 'count' }]} /></>}</AsyncStateView></Card>}
    {school && !!term && <><Card title="Tiến độ và phổ điểm theo Thông tư 22"><Space wrap style={{ marginBottom: 16 }}><Select aria-label="Môn phổ điểm" allowClear placeholder="Tất cả môn" style={{ width: 220 }} value={subjectId} options={subjects.data?.map(s => ({ value: s.id, label: s.name }))} onChange={setSubject} /><Select aria-label="Loại kiểm tra phổ điểm" allowClear placeholder="Tất cả loại kiểm tra" style={{ width: 220 }} value={assessmentType} options={ASSESSMENT_FILTER_OPTIONS} onChange={setAssessmentType} /></Space>
      <AsyncStateView loading={academic.isLoading} error={academic.error}>{academic.data && <><p>{academic.data.formula}</p><Space wrap size="large"><Statistic title="Cột đánh giá" value={academic.data.assessmentCount} /><Statistic title="Cột đã công bố" value={academic.data.publishedCount} /><Statistic title="Điểm đã nhập" value={academic.data.enteredScores} /><Statistic title="Điểm đã công bố" value={academic.data.publishedScores} /><Statistic title="Trung bình điểm công bố" value={academic.data.averageScore ?? 'Chưa có điểm công bố'} /></Space>
        {academic.data.publishedScores === 0 && <Alert type="info" message="Chưa có điểm đã công bố theo bộ lọc này." style={{ marginTop: 16 }} />}
        <Table aria-label="Phổ điểm đã công bố" rowKey="band" pagination={false} dataSource={Object.entries(academic.data.distribution).map(([band, count]) => ({ band, count, percent: academic.data!.publishedScores ? Math.round(count / academic.data!.publishedScores * 1000) / 10 : 0 }))} columns={[{ title: 'Khoảng điểm', dataIndex: 'band' }, { title: 'Số lượt điểm', dataIndex: 'count' }, { title: 'Tỷ lệ', render: (_, r) => <div><Progress percent={r.percent} showInfo={false} strokeColor="#0b57d0" /><span>{r.percent}%</span></div> }]} />
      </>}</AsyncStateView></Card>
    <Card title="Tổng hợp kết quả học tập học sinh (Thông tư 22)"><p>Tổng hợp mức đánh giá học tập theo các môn đã công bố của học kỳ đang chọn.</p><Space wrap style={{ marginBottom: 12 }}><Select aria-label="Khối báo cáo" allowClear placeholder="Khối" style={{ width: 110 }} options={[10, 11, 12].map(v => ({ value: v, label: `Khối ${v}` }))} onChange={v => { setGrade(v); setPage(1); }} /><Select aria-label="Mức học tập báo cáo" allowClear placeholder="Mức học tập (TT22)" style={{ width: 200 }} options={[['TOT', 'Tốt'], ['KHA', 'Khá'], ['DAT', 'Đạt'], ['CHUA_DAT', 'Chưa đạt'], ['CHUA_CO_DIEM', 'Chưa đủ điểm']].map(([value, label]) => ({ value, label }))} onChange={v => { setBand(v); setPage(1); }} /></Space><AsyncStateView loading={quality.isLoading} error={quality.error}><Table rowKey="studentId" scroll={{ x: 700 }} dataSource={quality.data?.data} pagination={{ current: page, pageSize: 20, total: quality.data?.meta.totalElements, showSizeChanger: false, onChange: setPage }} columns={[{ title: 'Mã HS', dataIndex: 'studentCode' }, { title: 'Họ tên', dataIndex: 'fullName' }, { title: 'Lớp', dataIndex: 'className' }, { title: 'Điểm TB', render: (_, r) => r.average ?? 'Chưa đủ điểm' }, { title: 'Mức học tập', render: (_, r) => TT22_BAND_LABELS[r.classification] || r.classification }]} /></AsyncStateView></Card></>}
    {school && <TeacherWorkloads academicYearId={year} startDate={years.data?.find(y => y.id===year)?.startDate} endDate={years.data?.find(y => y.id===year)?.endDate} />}
  </Space>;
}
export function ReportsPage() {
  const { user } = useAuth(); const global = (...roles: string[]) => user?.grants.some(g => g.scopeType === 'GLOBAL' && g.scopeId === '*' && roles.includes(g.roleId));
  const school = !!global('principal', 'hieu_truong', 'pho_hieu_truong', 'giao_vu'); const technical = !!global('admin'); const audit = !!global('admin', 'principal', 'hieu_truong', 'pho_hieu_truong');
  const academic = school || !!user?.grants.some(g => ['teacher', 'gv_bomon', 'gv_chunhiem', 'giam_thi'].includes(g.roleId));
  const items = [...(academic ? [{ key: 'school', label: 'Báo cáo học vụ', children: <SchoolReports school={school} /> }] : []), ...(technical ? [{ key: 'technical', label: 'Hệ thống', children: <TechnicalStats /> }] : []), ...(audit ? [{ key: 'audit', label: 'Nhật ký', children: <AuditTrail /> }] : [])];
  return <><h1>Báo cáo & Giám sát</h1>{items.length ? <Tabs items={items} /> : <Alert type="info" message="Tài khoản này xem kết quả cá nhân tại sổ điểm, điểm danh và bàn làm việc." />}</>;
}
