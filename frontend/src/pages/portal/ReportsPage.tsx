import { useState } from 'react';
import { Alert, Button, Card, Descriptions, Input, Modal, Progress, Select, Space, Statistic, Table, Tabs, Tag, message } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { FileDown } from 'lucide-react';
import { useAuth } from '../../context/useAuth';
import { academicApi } from '../../api/academic';
import { reportingApi as api, type Audit } from '../../api/reporting';
import { exportClassSummaryExcel } from '../../features/diem/excelTransfer';
import { Metrics } from '../../components/common/Metrics';
import { AsyncStateView } from '../../components/common/AsyncStateView';
import { TeacherWorkloads } from './TeacherWorkloads';

const ATTENDANCE_STATUS_LABELS: Record<string, string> = {
  PRESENT: 'Có mặt',
  EXCUSED_ABSENCE: 'Nghỉ có phép',
  UNEXCUSED_ABSENCE: 'Nghỉ không phép',
  LATE: 'Đi trễ',
  UNRECORDED: 'Chưa điểm danh',
};

const AUDIT_ROLE_LABELS: Record<string, string> = {
  admin: 'Quản trị viên',
  ADMIN: 'Quản trị viên',
  principal: 'Ban Giám hiệu',
  PRINCIPAL: 'Ban Giám hiệu',
  hieu_truong: 'Hiệu trưởng',
  pho_hieu_truong: 'Phó Hiệu trưởng',
  giao_vu: 'Giáo vụ',
  giam_thi: 'Giám thị',
  to_truong: 'Tổ trưởng',
  to_pho: 'Tổ phó',
  gv_chunhiem: 'GV Chủ nhiệm',
  gv_bomon: 'GV Bộ môn',
  teacher: 'Giáo viên',
  TEACHER: 'Giáo viên',
  doan_truong: 'Bí thư Đoàn',
  YOUTH: 'Đoàn trường',
  thu_thu: 'Thủ thư',
  van_phong: 'Văn phòng',
  ke_toan: 'Kế toán',
  y_te: 'Y tế',
  student: 'Học sinh',
  STUDENT: 'Học sinh',
  guardian: 'Phụ huynh',
  GUARDIAN: 'Phụ huynh',
  USER: 'Người dùng',
  SYSTEM: 'Hệ thống',
};

const AUDIT_ACTION_LABELS: Record<string, string> = {
  AUTH_LOGIN: 'Đăng nhập hệ thống',
  AUTH_LOGOUT: 'Đăng xuất phiên',
  AUTH_LOGIN_FAILED: 'Đăng nhập thất bại',
  PASSWORD_CHANGED: 'Đổi mật khẩu',
  PASSWORD_RESET: 'Đặt lại mật khẩu',
  EMAIL_VERIFIED: 'Xác thực email',
  PROFILE_SENSITIVE_READ: 'Xem thông tin nhạy cảm hồ sơ',
  PROFILE_UPDATED: 'Cập nhật hồ sơ',
  STAFF_CREATED: 'Thêm hồ sơ cán bộ',
  STAFF_UPDATED: 'Cập nhật hồ sơ cán bộ',
  STUDENT_CREATED: 'Thêm hồ sơ học sinh',
  STUDENT_UPDATED: 'Cập nhật hồ sơ học sinh',
  USER_CREATED: 'Tạo tài khoản',
  USER_UPDATED: 'Cập nhật tài khoản',
  USER_LOCKED: 'Khóa tài khoản',
  USER_UNLOCKED: 'Mở khóa tài khoản',
  ROLE_GRANTED: 'Cấp quyền vai trò',
  ROLE_REVOKED: 'Thu hồi quyền vai trò',
  ACADEMIC_YEAR_CREATED: 'Tạo năm học',
  ACADEMIC_YEAR_UPDATED: 'Cập nhật năm học',
  ACADEMIC_YEAR_ACTIVATED: 'Kích hoạt năm học',
  ACADEMIC_YEAR_DELETED: 'Xóa năm học',
  TERM_CREATED: 'Tạo học kỳ',
  TERM_UPDATED: 'Cập nhật học kỳ',
  TERM_ACTIVATED: 'Kích hoạt học kỳ',
  TERM_DELETED: 'Xóa học kỳ',
  CLASS_CREATED: 'Tạo lớp học',
  CLASS_UPDATED: 'Cập nhật lớp học',
  CLASS_DELETED: 'Xóa lớp học',
  SUBJECT_SAVED: 'Cập nhật môn học',
  SUBJECT_DELETED: 'Xóa môn học',
  TEACHING_ASSIGNED: 'Phân công giảng dạy',
  TEACHING_UNASSIGNED: 'Gỡ phân công giảng dạy',
  ATTENDANCE_SAVED: 'Lưu điểm danh',
  ATTENDANCE_LOCKED: 'Khóa sổ điểm danh',
  ATTENDANCE_CORRECTED: 'Điều chỉnh điểm danh',
  LEAVE_REQUEST_CREATED: 'Gửi đơn xin phép',
  LEAVE_REQUEST_REVIEWED: 'Xử lý đơn xin phép',
  GRADEBOOK_INITIALIZED: 'Khởi tạo sổ điểm',
  GRADEBOOK_SCORES_SAVED: 'Lưu điểm số',
  GRADEBOOK_EXCEL_IMPORTED: 'Nhập sổ điểm từ tệp Excel',
  GRADEBOOK_EXCEL_EXPORTED: 'Xuất sổ điểm ra tệp Excel',
  CLASS_SUMMARY_EXCEL_EXPORTED: 'Xuất bảng tổng kết lớp ra Excel',
  GRADEBOOK_LOCKED: 'Khóa sổ điểm',
  GRADEBOOK_PUBLISHED: 'Công bố điểm',
  GRADEBOOK_UNLOCKED: 'Mở khóa sổ điểm',
  SCORE_CHANGE_REQUESTED: 'Đề xuất sửa điểm sau khóa',
  SCORE_CHANGE_APPROVED: 'Phê duyệt sửa điểm',
  SCORE_CHANGE_REJECTED: 'Từ chối sửa điểm',
  CONDUCT_UPDATED: 'Chốt rèn luyện & nhận xét GVCN',
  TRANSCRIPT_SIGNED: 'Ký duyệt học bạ',
  TRANSCRIPT_EXPORTED: 'Xuất bản in học bạ',
  TRANSCRIPT_NEEDS_RESIGN: 'Yêu cầu ký lại học bạ',
  TIMETABLE_GENERATED: 'Xếp thời khóa biểu tự động',
  TIMETABLE_PUBLISHED: 'Công bố thời khóa biểu',
  TIMETABLE_EXCEL_EXPORTED: 'Xuất thời khóa biểu ra Excel',
  BOOK_EXCEL_IMPORTED: 'Nhập danh mục sách từ Excel',
  LIBRARY_OVERDUE_EXCEL_EXPORTED: 'Xuất danh sách sách quá hạn ra Excel',
  LIBRARY_STATS_EXCEL_EXPORTED: 'Xuất thống kê thư viện ra Excel',
  CMS_POST_SAVED: 'Lưu bài viết',
  CMS_POST_SUBMITTED: 'Gửi duyệt bài viết',
  CMS_POST_REVIEWED: 'Phê duyệt bài viết',
  CMS_POST_WITHDRAWN: 'Thu hồi bài viết',
  EXTERNAL_NEWS_VISIBILITY_UPDATED: 'Cập nhật hiển thị tin đồng bộ',
};

const AUDIT_RESOURCE_LABELS: Record<string, string> = {
  AUTH: 'Xác thực phiên',
  USER: 'Tài khoản người dùng',
  STAFF_PROFILE: 'Hồ sơ cán bộ',
  STUDENT_PROFILE: 'Hồ sơ học sinh',
  STUDENT: 'Học sinh',
  ACADEMIC_YEAR: 'Năm học',
  TERM: 'Học kỳ',
  CLASS: 'Lớp học',
  SUBJECT: 'Môn học',
  TEACHING_ASSIGNMENT: 'Phân công giảng dạy',
  ATTENDANCE: 'Điểm danh',
  ATTENDANCE_SESSION: 'Buổi điểm danh',
  LEAVE_REQUEST: 'Đơn xin phép',
  GRADEBOOK: 'Sổ điểm',
  SCORE: 'Điểm số',
  SCORE_CHANGE_REQUEST: 'Phiếu sửa điểm',
  TRANSCRIPT: 'Học bạ',
  TIMETABLE: 'Thời khóa biểu',
  DEPARTMENT: 'Tổ / Phòng ban',
  CONTENT: 'Bài viết cổng thông tin',
  ARTICLE: 'Bài viết',
  EXTERNAL_NEWS: 'Tin đồng bộ',
  PROCEDURE: 'Hồ sơ một cửa',
  ADMIN_REQUEST: 'Hồ sơ một cửa',
  LIBRARY: 'Thư viện',
  BOOK_TITLE: 'Đầu sách thư viện',
  BOOK_COPY: 'Bản sách vật lý',
  BOOK_LOAN: 'Phiếu mượn sách',
  EXAM: 'Đề kiểm tra',
  QUESTION: 'Câu hỏi',
  YOUTH_ACTIVITY: 'Hoạt động Đoàn',
  YOUTH_EMULATION: 'Thi đua Đoàn',
  SCHOOL_ACHIEVEMENT: 'Thành tích trường',
  AI_KNOWLEDGE: 'Kho tri thức AI',
};

const AUDIT_STATUS_LABELS: Record<string, string> = {
  SUCCESS: 'Thành công',
  OK: 'Thành công',
  FAILURE: 'Thất bại',
  FAILED: 'Thất bại',
  DENIED: 'Từ chối quyền',
  FORBIDDEN: 'Từ chối quyền',
  ERROR: 'Lỗi xử lý',
};

function formatAuditRoles(raw?: string | null): string {
  if (!raw) return 'Hệ thống';
  return raw
    .split(',')
    .map(part => part.trim())
    .filter(Boolean)
    .map(r => AUDIT_ROLE_LABELS[r] ?? r)
    .join(', ');
}

function formatAuditAction(raw?: string | null): string {
  if (!raw) return 'Thao tác hệ thống';
  if (AUDIT_ACTION_LABELS[raw]) return AUDIT_ACTION_LABELS[raw];
  if (/^[A-Z0-9_]+$/.test(raw)) return 'Thao tác nghiệp vụ';
  return raw;
}

function formatAuditResource(raw?: string | null): string {
  if (!raw) return 'Hệ thống';
  if (AUDIT_RESOURCE_LABELS[raw]) return AUDIT_RESOURCE_LABELS[raw];
  if (/^[A-Z0-9_]+$/.test(raw)) return 'Dữ liệu nghiệp vụ';
  return raw;
}

function AuditTrail() {
  const [page, setPage] = useState(1);
  const [action, setAction] = useState('');
  const [type, setType] = useState('');
  const [selected, setSelected] = useState<Audit>();
  const q = useQuery({ queryKey: ['audit', page, action, type], queryFn: () => api.audit(page, action, type) });
  return (
    <Card title="Nhật ký hệ thống">
      <Space wrap style={{ marginBottom: 12 }}>
        <Input.Search aria-label="Lọc hành động nhật ký" placeholder="Lọc theo mã hành động" allowClear onSearch={v => { setAction(v.trim()); setPage(1); }} />
        <Input.Search aria-label="Lọc loại đối tượng nhật ký" placeholder="Loại đối tượng" allowClear onSearch={v => { setType(v.trim()); setPage(1); }} />
      </Space>
      <AsyncStateView loading={q.isLoading} error={q.error}>
        <Table rowKey="id" dataSource={q.data?.data} scroll={{ x: 1000 }} pagination={{ current: page, total: q.data?.meta.totalElements, pageSize: 20, showSizeChanger: false, onChange: setPage }} columns={[
          { title: 'Thời gian', render: (_, r) => new Date(r.occurredAt).toLocaleString('vi-VN') },
          { title: 'Tài khoản', render: (_, r) => r.actorId ?? 'Hệ thống' },
          { title: 'Vai trò', render: (_, r) => formatAuditRoles(r.actorRole) },
          { title: 'Hành động', render: (_, r) => formatAuditAction(r.action) },
          { title: 'Đối tượng', render: (_, r) => formatAuditResource(r.resourceType) },
          { title: 'Mã', dataIndex: 'resourceId' },
          {
            title: 'Trạng thái',
            render: (_, r) => (
              <Tag color={r.status === 'SUCCESS' || r.status === 'OK' ? 'green' : r.status === 'DENIED' ? 'gold' : 'red'}>
                {AUDIT_STATUS_LABELS[r.status] ?? r.status}
              </Tag>
            ),
          },
          { title: 'Xem', render: (_, r) => <Button onClick={() => setSelected(r)}>Chi tiết</Button> },
        ]} />
      </AsyncStateView>
      <Modal title="Chi tiết nhật ký" open={!!selected} onCancel={() => setSelected(undefined)} footer={null} width={760}>
        {selected && (
          <>
            <Descriptions column={1} items={[
              { key: 'time', label: 'Thời gian', children: new Date(selected.occurredAt).toLocaleString('vi-VN') },
              { key: 'actor', label: 'Tài khoản / Vai trò', children: `${selected.actorId ?? 'Hệ thống'} / ${formatAuditRoles(selected.actorRole)}` },
              { key: 'action', label: 'Hành động', children: formatAuditAction(selected.action) },
              { key: 'resource', label: 'Đối tượng', children: `${formatAuditResource(selected.resourceType)} #${selected.resourceId}` },
              { key: 'ip', label: 'IP kết nối', children: selected.clientIp || 'Chưa ghi nhận' },
            ]} />
            {selected.payloadRestricted ? <Alert type="info" message="Dữ liệu chi tiết thuộc phạm vi nghiệp vụ của Ban giám hiệu." /> : selected.payload ? <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{formatAuditPayload(selected.payload)}</pre> : <p>Bản ghi này chưa lưu dữ liệu chi tiết trước/sau.</p>}
          </>
        )}
      </Modal>
    </Card>
  );
}

function formatAuditPayload(value: string) {
  try {
    return JSON.stringify(JSON.parse(value), null, 2);
  } catch {
    return value;
  }
}

function TechnicalStats() {
  const q = useQuery({ queryKey: ['technical-stats'], queryFn: api.technical });
  return <AsyncStateView loading={q.isLoading} error={q.error}>{q.data && <Metrics values={q.data} />}</AsyncStateView>;
}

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
  const [selectedYear, setYear] = useState<number>();
  const [selectedTerm, setTerm] = useState<number>();
  const [classId, setClass] = useState<number>();
  const [page, setPage] = useState(1);
  const [band, setBand] = useState<string>();
  const [grade, setGrade] = useState<number>();
  const [subjectId, setSubject] = useState<string>();
  const [assessmentType, setAssessmentType] = useState<string>();
  const years = useQuery({ queryKey: ['academic-years'], queryFn: academicApi.years });
  const year = selectedYear ?? years.data?.find(y => y.isCurrent)?.id ?? years.data?.[0]?.id;
  const terms = useQuery({ queryKey: ['terms', year], queryFn: () => academicApi.terms(year!), enabled: !!year });
  const term = selectedTerm ?? terms.data?.find(t => t.isCurrent)?.id ?? terms.data?.[0]?.id;
  const classes = useQuery({ queryKey: ['report-classes', year], queryFn: () => academicApi.classes({ academicYearId: year, size: 100 }), enabled: !!year });
  const subjects = useQuery({ queryKey: ['academic', 'subjects'], queryFn: academicApi.subjects, enabled: school });
  const attendance = useQuery({ queryKey: ['attendance-report', year, classId], queryFn: () => api.attendance(year!, classId), enabled: !!year });
  const academic = useQuery({ queryKey: ['academic-report', term, classId, subjectId, assessmentType], queryFn: () => api.academic(term!, classId, subjectId, assessmentType), enabled: school && !!term });
  const quality = useQuery({ queryKey: ['student-quality', term, page, classId, grade, band], queryFn: () => api.quality(term!, page, classId, grade, band), enabled: school && !!term });
  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      {[years, terms, classes, subjects].map((q, i) => q.error ? <Alert key={i} type="error" message={q.error.message} /> : null)}
      <Space wrap>
        <Select aria-label="Năm học báo cáo" placeholder="Năm học" style={{ width: 200 }} value={year} options={years.data?.map(y => ({ value: y.id, label: y.name }))} onChange={v => { setYear(v); setTerm(undefined); setClass(undefined); setPage(1); }} />
        <Select aria-label="Học kỳ báo cáo" placeholder="Học kỳ" style={{ width: 160 }} value={term} options={terms.data?.map(t => ({ value: t.id, label: t.name }))} onChange={v => { setTerm(v); setPage(1); }} />
        <Select aria-label="Lớp báo cáo" placeholder="Tất cả lớp có quyền" allowClear style={{ width: 230 }} value={classId} options={classes.data?.data.map(c => ({ value: c.id, label: c.name }))} onChange={v => { setClass(v); setPage(1); }} />
        {school && !!classId && (
          <Button
            icon={<FileDown size={15} />}
            onClick={async () => {
              try {
                const selectedTermObj = terms.data?.find(t => t.id === term);
                const scope = selectedTermObj?.termNumber === 2 ? 'HK2' : selectedTermObj?.termNumber === 1 ? 'HK1' : 'YEAR';
                const { filename } = await exportClassSummaryExcel(classId, scope, scope === 'YEAR' ? undefined : term);
                void message.success(`Đã xuất bảng tổng kết lớp: ${filename}`);
              } catch (err) {
                void message.error(err instanceof Error ? err.message : 'Không thể xuất bảng tổng kết lớp.');
              }
            }}
          >
            Xuất bảng tổng kết lớp (.xlsx)
          </Button>
        )}
      </Space>
      {classes.data && classes.data.meta.totalElements > 100 && <Alert type="info" message="Bộ chọn đang hiển thị 100 lớp đầu; báo cáo tổng vẫn tính toàn bộ lớp được phép." />}
      {!year && !years.isLoading && <Alert type="info" message="Chưa có năm học để lập báo cáo." />}
      {!!year && (
        <Card title="Chuyên cần">
          <AsyncStateView loading={attendance.isLoading} error={attendance.error}>
            {attendance.data && (
              <>
                <p>{attendance.data.scope}</p>
                <Statistic title="Tỷ lệ có mặt" value={attendance.data.presentRate ?? 'Chưa có lượt ghi nhận'} suffix={attendance.data.presentRate === null ? undefined : '%'} />
                <Table rowKey="status" scroll={{ x: 320 }} pagination={false} dataSource={Object.entries(attendance.data.counts).map(([status, count]) => ({ status, count }))} columns={[
                  { title: 'Trạng thái', render: (_, r) => ATTENDANCE_STATUS_LABELS[r.status] ?? r.status },
                  { title: 'Số lượt', dataIndex: 'count' },
                ]} />
              </>
            )}
          </AsyncStateView>
        </Card>
      )}
      {school && !!term && (
        <>
          <Card title="Tiến độ và phổ điểm theo Thông tư 22">
            <Space wrap style={{ marginBottom: 16 }}>
              <Select aria-label="Môn phổ điểm" allowClear placeholder="Tất cả môn" style={{ width: 220 }} value={subjectId} options={subjects.data?.map(s => ({ value: s.id, label: s.name }))} onChange={setSubject} />
              <Select aria-label="Loại kiểm tra phổ điểm" allowClear placeholder="Tất cả loại kiểm tra" style={{ width: 220 }} value={assessmentType} options={ASSESSMENT_FILTER_OPTIONS} onChange={setAssessmentType} />
            </Space>
            <AsyncStateView loading={academic.isLoading} error={academic.error}>
              {academic.data && (
                <>
                  <p>{academic.data.formula}</p>
                  <Space wrap size="large">
                    <Statistic title="Cột đánh giá" value={academic.data.assessmentCount} />
                    <Statistic title="Cột đã công bố" value={academic.data.publishedCount} />
                    <Statistic title="Điểm đã nhập" value={academic.data.enteredScores} />
                    <Statistic title="Điểm đã công bố" value={academic.data.publishedScores} />
                    <Statistic title="Trung bình điểm công bố" value={academic.data.averageScore ?? 'Chưa có điểm công bố'} />
                  </Space>
                  {academic.data.publishedScores === 0 && <Alert type="info" message="Chưa có điểm đã công bố theo bộ lọc này." style={{ marginTop: 16 }} />}
                  <Table aria-label="Phổ điểm đã công bố" rowKey="band" scroll={{ x: 420 }} pagination={false} dataSource={Object.entries(academic.data.distribution).map(([band, count]) => ({ band, count, percent: academic.data!.publishedScores ? Math.round(count / academic.data!.publishedScores * 1000) / 10 : 0 }))} columns={[
                    { title: 'Khoảng điểm', dataIndex: 'band' },
                    { title: 'Số lượt điểm', dataIndex: 'count' },
                    { title: 'Tỷ lệ', render: (_, r) => <div><Progress percent={r.percent} showInfo={false} strokeColor="#0b57d0" /><span>{r.percent}%</span></div> },
                  ]} />
                </>
              )}
            </AsyncStateView>
          </Card>
          <Card title="Tổng hợp kết quả học tập học sinh (Thông tư 22)">
            <p>Tổng hợp mức đánh giá học tập theo các môn đã công bố của học kỳ đang chọn.</p>
            <Space wrap style={{ marginBottom: 12 }}>
              <Select aria-label="Khối báo cáo" allowClear placeholder="Khối" style={{ width: 110 }} options={[10, 11, 12].map(v => ({ value: v, label: `Khối ${v}` }))} onChange={v => { setGrade(v); setPage(1); }} />
              <Select aria-label="Mức học tập báo cáo" allowClear placeholder="Mức học tập (TT22)" style={{ width: 200 }} options={[['TOT', 'Tốt'], ['KHA', 'Khá'], ['DAT', 'Đạt'], ['CHUA_DAT', 'Chưa đạt'], ['CHUA_CO_DIEM', 'Chưa đủ điểm']].map(([value, label]) => ({ value, label }))} onChange={v => { setBand(v); setPage(1); }} />
            </Space>
            <AsyncStateView loading={quality.isLoading} error={quality.error}>
              <Table rowKey="studentId" scroll={{ x: 700 }} dataSource={quality.data?.data} pagination={{ current: page, pageSize: 20, total: quality.data?.meta.totalElements, showSizeChanger: false, onChange: setPage }} columns={[
                { title: 'Mã HS', dataIndex: 'studentCode' },
                { title: 'Họ tên', dataIndex: 'fullName' },
                { title: 'Lớp', dataIndex: 'className' },
                { title: 'Điểm TB', render: (_, r) => r.average ?? 'Chưa đủ điểm' },
                { title: 'Mức học tập', render: (_, r) => TT22_BAND_LABELS[r.classification] || r.classification },
              ]} />
            </AsyncStateView>
          </Card>
        </>
      )}
      {school && <TeacherWorkloads academicYearId={year} startDate={years.data?.find(y => y.id === year)?.startDate} endDate={years.data?.find(y => y.id === year)?.endDate} />}
    </Space>
  );
}

export function ReportsPage() {
  const { user } = useAuth();
  const global = (...roles: string[]) => user?.grants.some(g => g.scopeType === 'GLOBAL' && g.scopeId === '*' && roles.includes(g.roleId));
  const school = !!global('principal', 'hieu_truong', 'pho_hieu_truong', 'giao_vu');
  const technical = !!global('admin');
  const audit = !!global('admin', 'principal', 'hieu_truong', 'pho_hieu_truong');
  const academic = school || !!user?.grants.some(g => ['teacher', 'gv_bomon', 'gv_chunhiem', 'giam_thi'].includes(g.roleId));
  const items = [
    ...(academic ? [{ key: 'school', label: 'Báo cáo học vụ', children: <SchoolReports school={school} /> }] : []),
    ...(technical ? [{ key: 'technical', label: 'Hệ thống', children: <TechnicalStats /> }] : []),
    ...(audit ? [{ key: 'audit', label: 'Nhật ký', children: <AuditTrail /> }] : []),
  ];
  return <><h1>Báo cáo & Giám sát</h1>{items.length ? <Tabs items={items} /> : <Alert type="info" message="Tài khoản này xem kết quả cá nhân tại sổ điểm, điểm danh và bàn làm việc." />}</>;
}
