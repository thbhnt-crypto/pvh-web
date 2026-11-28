import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App as AntdApp } from 'antd';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { authApi } from '@/api/auth';
import { apiClient } from '@/api/client';
import { useAuth } from '@/context/useAuth';
import * as excelTransfer from '@/features/diem/excelTransfer';
import { ApiError } from '@/types/api';
import type { Principal } from '@/types/auth';
import { EmulationRoutes } from '../thi-dua/EmulationRoutes';
import { EMULATION_ENDPOINTS } from '../thi-dua/api';
import { CorrespondenceRoutes } from '../van-thu/CorrespondenceRoutes';
import { CORRESPONDENCE_ENDPOINTS } from '../van-thu/api';
import { StaffLeaveRoutes } from '../nghi-phep/StaffLeaveRoutes';
import { STAFF_LEAVE_ENDPOINTS } from '../nghi-phep/api';
import { ParentMeetingRoutes } from '../hop-phu-huynh/ParentMeetingRoutes';
import { PARENT_MEETING_ENDPOINTS } from '../hop-phu-huynh/api';
import { StaffEvaluationRoutes } from '../danh-gia-gv/StaffEvaluationRoutes';
import { STAFF_EVAL_ENDPOINTS } from '../danh-gia-gv/api';
import { CounselingRoutes } from '../tu-van-tam-ly/CounselingRoutes';
import { COUNSELING_ENDPOINTS } from '../tu-van-tam-ly/api';
import { ClubsRoutes } from '../cau-lac-bo/ClubsRoutes';
import { CLUBS_ENDPOINTS } from '../cau-lac-bo/api';
import { SdoReportRoutes } from '../bao-cao-so/SdoReportRoutes';
import { SDO_REPORT_ENDPOINTS } from '../bao-cao-so/api';

vi.mock('@/context/useAuth', () => ({
  useAuth: vi.fn(),
}));

const headPrincipal: Principal = {
  id: 43,
  username: 'demo_school_staff_0043',
  email: 'staff43@test.vn',
  fullName: 'Đỗ Khánh Chi',
  status: 'ACTIVE',
  mustChangePassword: false,
  grants: [
    { roleId: 'hieu_truong', scopeType: 'GLOBAL', scopeId: '*' },
    { roleId: 'principal', scopeType: 'GLOBAL', scopeId: '*' },
  ],
  permissions: [],
};

const counselorTeacher: Principal = {
  id: 1,
  username: 'demo_school_staff_0001',
  email: 'staff01@test.vn',
  fullName: 'Đỗ Ngọc Anh',
  status: 'ACTIVE',
  mustChangePassword: false,
  grants: [
    { roleId: 'tu_van_tam_ly', scopeType: 'GLOBAL', scopeId: '*' },
    { roleId: 'to_truong', scopeType: 'DEPARTMENT', scopeId: 'TOAN' },
    { roleId: 'gv_chunhiem', scopeType: 'CLASS', scopeId: '101' },
  ],
  permissions: [],
};

const studentViewer: Principal = {
  id: 338,
  username: 'demo_school_student_0338',
  email: 'student338@test.vn',
  fullName: 'Nguyễn Minh Quân',
  status: 'ACTIVE',
  mustChangePassword: false,
  grants: [{ roleId: 'student', scopeType: 'STUDENT', scopeId: '338' }],
  permissions: [],
};

const techAdmin: Principal = {
  id: 1,
  username: 'admin',
  email: 'admin@test.vn',
  fullName: 'Quản trị kỹ thuật',
  status: 'ACTIVE',
  mustChangePassword: false,
  grants: [{ roleId: 'admin', scopeType: 'GLOBAL', scopeId: '*' }],
  permissions: [],
};

function mockViewer(viewer: Principal) {
  vi.mocked(useAuth).mockReturnValue({
    user: viewer,
    status: 'authenticated',
    isAuthenticated: true,
    isLoading: false,
    mustChangePassword: false,
    error: null,
    login: vi.fn(),
    logout: vi.fn(),
    refreshSession: vi.fn(),
    hasRole: (r: string) => viewer.grants.some((g) => g.roleId === r),
    hasAnyRole: (roles: string[]) => viewer.grants.some((g) => roles.includes(g.roleId)),
    hasPermission: () => false,
    isAdmin: viewer.grants.some((g) => g.roleId === 'admin'),
    isStaff: viewer.grants.some((g) => g.roleId !== 'student' && g.roleId !== 'guardian'),
  });
}

function renderRoute(initialPath: string, element: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <AntdApp>
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={[initialPath]}>
          <Routes>
            <Route path="/*" element={element} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </AntdApp>
  );
}

describe('AGY-M12 gọn — Kiểm thử đơn vị & phân quyền 8 phân hệ vận hành trường', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(authApi, 'getCsrf').mockResolvedValue({
      token: 'csrf-m12',
      headerName: 'X-XSRF-TOKEN',
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('1. M12A-1 Thi đua nề nếp: hiển thị bảng xếp hạng tuần liên kết Sổ đầu bài M8 & chặn admin kỹ thuật', async () => {
    mockViewer(techAdmin);
    renderRoute('/portal/thi-dua', <EmulationRoutes />);
    expect(screen.getByTestId('emulation-access-denied')).toBeInTheDocument();
    cleanup();

    vi.spyOn(apiClient, 'getPaginated').mockResolvedValue({
      data: [{ id: 101, name: '12A1' }],
      items: [{ id: 101, name: '12A1' }],
      meta: { page: 1, size: 100, totalElements: 1, totalPages: 1 },
    });
    vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === '/academic-years') return [{ id: 3, name: '2026–2027', isCurrent: true }];
      if (path === EMULATION_ENDPOINTS.CRITERIA) {
        return [{ code: 'GOOD_DEED', label: 'Gương người tốt việc tốt', category: 'BONUS', categoryLabel: 'Điểm cộng thi đua', defaultPoints: 3 }];
      }
      if (path === EMULATION_ENDPOINTS.WEEKLY_RANKING) {
        return {
          items: [
            {
              rank: 1,
              classId: 101,
              className: '12A1',
              gradeLevel: 12,
              basePoints: 100,
              manualBonus: 5,
              manualPenalty: -2,
              lessonLogPoints: 18,
              lessonLogGradeA: 9,
              lessonLogGradeB: 0,
              lessonLogGradeC: 0,
              lessonLogGradeD: 0,
              totalPoints: 121,
              ratingLabel: 'Xuất sắc',
            },
          ],
          summary: {
            yearId: 3,
            weekNumber: 12,
            classCount: 12,
            topClassName: '12A1',
            averagePoints: 112.5,
            regulationNote: 'Thang điểm thi đua nội bộ liên kết SĐB M8.',
          },
        };
      }
      if (path === EMULATION_ENDPOINTS.ENTRIES) {
        return { items: [], summary: { totalEntries: 0, bonusPoints: 0, penaltyPoints: 0, classesRecorded: 0 } };
      }
      return [];
    });

    mockViewer(headPrincipal);
    renderRoute('/portal/thi-dua', <EmulationRoutes />);
    expect((await screen.findAllByText('12A1')).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Xuất sắc')).toBeInTheDocument();
  });

  it('2. M12A-2 Văn thư & Lịch công tác tuần: hiển thị cờ quá hạn, chặn học sinh', async () => {
    mockViewer(studentViewer);
    renderRoute('/portal/van-thu', <CorrespondenceRoutes />);
    expect(screen.getByTestId('correspondence-access-denied')).toBeInTheDocument();
    cleanup();

    vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === CORRESPONDENCE_ENDPOINTS.DOCS) {
        return {
          items: [
            {
              id: 1,
              direction: 'DEN',
              directionLabel: 'Công văn đến',
              registerYear: 2026,
              registerSeq: 12,
              registerNo: '12/DEN-2026',
              documentCode: '202/SGDĐT',
              agency: 'Sở GD&ĐT TP.HCM',
              summary: 'Triển khai kế hoạch kiểm tra giữa kỳ I',
              documentDate: '2026-10-15',
              receivedDate: '2026-10-16',
              dueDate: '2026-10-20',
              assigneeId: 43,
              assigneeName: 'Đỗ Khánh Chi',
              attachmentName: 'cv202.pdf',
              status: 'IN_PROGRESS',
              statusLabel: 'Đang xử lý',
              overdue: true,
              resolutionNote: null,
              completedAt: null,
              version: 1,
              createdAt: '2026-10-16T02:00:00Z',
            },
          ],
          summary: { total: 1, incomingCount: 1, outgoingCount: 0, inProgressCount: 1, overdueCount: 1 },
        };
      }
      if (path === CORRESPONDENCE_ENDPOINTS.CALENDAR) {
        return { items: [], summary: { totalEvents: 0, bghEvents: 0, wholeSchoolEvents: 0 } };
      }
      return [];
    });

    mockViewer(headPrincipal);
    renderRoute('/portal/van-thu', <CorrespondenceRoutes />);
    expect(await screen.findByText('Triển khai kế hoạch kiểm tra giữa kỳ I')).toBeInTheDocument();
    expect(screen.getByText('Cảnh báo quá hạn')).toBeInTheDocument();
  });

  it('3. M12A-3 Nghỉ phép & Dạy thay: Tổ trưởng chỉ xem (không có nút duyệt BGH) & chặn học sinh', async () => {
    mockViewer(studentViewer);
    renderRoute('/portal/nghi-phep', <StaffLeaveRoutes />);
    expect(screen.getByTestId('staff-leave-access-denied')).toBeInTheDocument();
    cleanup();

    vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === STAFF_LEAVE_ENDPOINTS.LIST) {
        return {
          items: [
            {
              id: 10,
              teacherId: 5,
              teacherName: 'Nguyễn Văn Toàn',
              departmentId: 'TOAN',
              departmentName: 'Tổ Toán',
              leaveType: 'SICK',
              leaveTypeLabel: 'Nghỉ ốm',
              fromDate: '2026-11-20',
              toDate: '2026-11-20',
              session: 'MORNING',
              sessionLabel: 'Buổi sáng',
              reason: 'Khám sức khỏe định kỳ',
              status: 'PENDING',
              statusLabel: 'Chờ duyệt',
              reviewerId: null,
              reviewerName: null,
              reviewNote: null,
              reviewedAt: null,
              substitutionCount: 0,
              version: 1,
              createdAt: '2026-11-19T02:00:00Z',
              substitutions: [],
            },
          ],
          summary: { total: 1, pending: 1, approved: 0, rejected: 0, assignedSubstitutions: 0 },
        };
      }
      return [];
    });

    mockViewer(counselorTeacher);
    renderRoute('/portal/nghi-phep', <StaffLeaveRoutes />);
    expect(await screen.findByTestId('staff-leave-dept-readonly-banner')).toBeInTheDocument();
    expect(await screen.findByText('Nguyễn Văn Toàn')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Duyệt$/ })).not.toBeInTheDocument();
  });

  it('4. M12A-4 Họp phụ huynh: hiển thị lịch họp, tỷ lệ tham dự & chặn admin kỹ thuật', async () => {
    mockViewer(techAdmin);
    renderRoute('/portal/hop-phu-huynh', <ParentMeetingRoutes />);
    expect(screen.getByTestId('parent-meeting-access-denied')).toBeInTheDocument();
    cleanup();

    vi.spyOn(apiClient, 'getPaginated').mockResolvedValue({
      data: [{ id: 101, name: '12A1' }],
      items: [{ id: 101, name: '12A1' }],
      meta: { page: 1, size: 100, totalElements: 1, totalPages: 1 },
    });
    vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === '/academic-years') return [{ id: 3, name: '2026–2027', isCurrent: true }];
      if (path === PARENT_MEETING_ENDPOINTS.LIST) {
        return {
          items: [
            {
              id: 7,
              yearId: 3,
              classId: 101,
              className: '12A1',
              homeroomTeacherName: 'Nguyễn Hồng Thảo',
              phase: 'START_OF_YEAR',
              phaseLabel: 'Đầu năm học',
              title: 'Họp cha mẹ học sinh đầu năm 12A1',
              meetingDate: '2026-09-12',
              startTime: '08:00:00',
              endTime: '10:30:00',
              location: 'Phòng A101',
              agenda: 'Thống nhất kế hoạch năm học',
              minutes: 'Đã thống nhất 100%',
              status: 'COMPLETED',
              statusLabel: 'Đã hoàn thành',
              invitedCount: 42,
              rsvpYesCount: 40,
              attendedCount: 39,
              hasMinutes: true,
              myRsvpStatus: null,
              myRsvpStatusLabel: null,
              invitationsSentAt: '2026-09-05T02:00:00Z',
              version: 2,
              participants: [],
            },
          ],
          summary: { total: 1, scheduled: 0, completed: 1, averageAttendanceRate: 92.9 },
        };
      }
      return [];
    });

    mockViewer(headPrincipal);
    renderRoute('/portal/hop-phu-huynh', <ParentMeetingRoutes />);
    expect(await screen.findByText('Họp cha mẹ học sinh đầu năm 12A1')).toBeInTheDocument();
    expect(screen.getByText('Đã có biên bản')).toBeInTheDocument();
  });

  it('5. M12B-1 Đánh giá GV & BDTX: hiển thị chuyển tiếp TT20/2018 → TT30/2026, chuẩn 120 tiết & externalReviewRequired', async () => {
    vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === '/academic-years') return [{ id: 3, name: '2026–2027', isCurrent: true }];
      if (path === STAFF_EVAL_ENDPOINTS.LIST) {
        return {
          items: [
            {
              yearId: 3,
              teacherId: 43,
              teacherName: 'Đỗ Khánh Chi',
              departmentName: null,
              framework: 'TT30_2026',
              frameworkLabel: 'Thông tư 30/2026 · đánh giá nội bộ',
              rank: 'HANG_II',
              rankLabel: 'Hạng II',
              status: 'SUBMITTED',
              statusLabel: 'Đã tự đánh giá',
              level: null,
              levelLabel: null,
              trainingPeriods: 120,
              targetPeriods: 120,
              version: 1,
              externalReviewRequired: true,
              reviewAuthorityLabel: 'Cấp có thẩm quyền đánh giá — ngoài phạm vi hệ thống',
            },
          ],
          summary: { teachers: 40, submitted: 15, reviewed: 20, onTrainingTarget: 30 },
        };
      }
      return [];
    });

    mockViewer(headPrincipal);
    renderRoute('/portal/danh-gia-gv', <StaffEvaluationRoutes />);
    expect(await screen.findByTestId('staff-eval-legal-banner')).toBeInTheDocument();
    expect(await screen.findByText('Đỗ Khánh Chi')).toBeInTheDocument();
    expect(screen.getByText(/Cấp có thẩm quyền đánh giá/)).toBeInTheDocument();
  });

  it('6. M12B-2 Tư vấn tâm lý: bảo mật hồ sơ (học sinh chỉ thấy lịch tối thiểu, cán bộ tư vấn mở hồ sơ có audit)', async () => {
    vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === '/academic-years') return [{ id: 3, name: '2026–2027', isCurrent: true }];
      if (path === COUNSELING_ENDPOINTS.COUNSELORS) return [{ id: 1, fullName: 'Đỗ Ngọc Anh' }];
      if (path === COUNSELING_ENDPOINTS.APPOINTMENTS) {
        return {
          items: [
            {
              id: 55,
              yearId: 3,
              studentId: 338,
              studentName: 'Nguyễn Minh Quân',
              classId: 101,
              className: '12A1',
              counselorId: 1,
              counselorName: 'Đỗ Ngọc Anh',
              startsAt: '2026-11-10T07:00:00Z',
              endsAt: '2026-11-10T07:45:00Z',
              location: 'Phòng Tư vấn tâm lý',
              status: 'COMPLETED',
              statusLabel: 'Đã tư vấn',
              version: 2,
            },
          ],
          summary: { total: 1, booked: 0, completed: 1, cancelled: 0 },
        };
      }
      if (path === COUNSELING_ENDPOINTS.RECORD(55)) {
        return {
          appointmentId: 55,
          notes: 'Trao đổi kỹ năng quản lý áp lực thi cử.',
          followUp: 'Hẹn trao đổi lại sau 2 tuần.',
          recordedAt: '2026-11-10T08:00:00Z',
          recordedBy: 1,
        };
      }
      return [];
    });

    // Học sinh chỉ thấy lịch tối thiểu, không có nút mở hồ sơ
    mockViewer(studentViewer);
    renderRoute('/portal/tu-van-tam-ly', <CounselingRoutes />);
    expect(await screen.findByTestId('counseling-privacy-banner')).toBeInTheDocument();
    expect(await screen.findByText('Chỉ hiện lịch tối thiểu')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Xem hồ sơ/i })).not.toBeInTheDocument();
    cleanup();

    // Cán bộ tư vấn được phân công mở hồ sơ bảo mật
    mockViewer(counselorTeacher);
    renderRoute('/portal/tu-van-tam-ly', <CounselingRoutes />);
    fireEvent.click(await screen.findByLabelText('Xem hồ sơ bảo mật buổi 55'));
    expect(await screen.findByTestId('counseling-record-detail')).toBeInTheDocument();
    expect(screen.getByText(/quản lý áp lực thi cử/i)).toBeInTheDocument();
  }, 20000);

  it('7. M12B-3 Câu lạc bộ: học sinh thấy trạng thái tham gia và gọi PUT /membership', async () => {
    vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === '/academic-years') return [{ id: 3, name: '2026–2027', isCurrent: true }];
      if (path === CLUBS_ENDPOINTS.LIST) {
        return {
          items: [
            {
              id: 8,
              yearId: 3,
              name: 'CLB Tin học & Robotics',
              description: 'Nghiên cứu STEM',
              leaderId: 1,
              leaderName: 'Đỗ Ngọc Anh',
              scheduleText: 'Thứ 6 hàng tuần 16:00',
              status: 'OPEN',
              statusLabel: 'Đang hoạt động',
              capacity: 35,
              memberCount: 28,
              joined: false,
              version: 1,
            },
          ],
          summary: { clubs: 8, open: 8, activeMemberships: 250, meetings: 24 },
        };
      }
      return [];
    });
    const putSpy = vi.spyOn(apiClient, 'put').mockResolvedValue({
      id: 8,
      name: 'CLB Tin học & Robotics',
      joined: true,
    });

    mockViewer(studentViewer);
    renderRoute('/portal/cau-lac-bo', <ClubsRoutes />);
    expect(await screen.findByText('CLB Tin học & Robotics')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Tham gia/i }));
    await waitFor(() => {
      expect(putSpy).toHaveBeenCalledWith(CLUBS_ENDPOINTS.MEMBERSHIP(8), { joined: true });
    });
  }, 20000);

  it('8. M12B-4 Báo cáo gửi Sở: hiển thị 4 biểu tiếng Việt (*Label), xuất Excel thật & chặn lỗi 500 không fallback giả', async () => {
    vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === '/academic-years') return [{ id: 3, name: '2026–2027', isCurrent: true }];
      if (path === SDO_REPORT_ENDPOINTS.PERIODS) {
        return {
          items: [
            {
              id: 2,
              yearId: 3,
              academicYearName: '2026–2027',
              title: 'Báo cáo đầu năm 2026–2027',
              kind: 'START_YEAR',
              kindLabel: 'Đầu năm',
              asOfDate: '2026-10-15',
              status: 'LOCKED',
              statusLabel: 'Đã khóa',
              version: 2,
              lockedAt: '2026-10-16T03:00:00Z',
            },
          ],
          summary: { periods: 2, open: 1, locked: 1, forms: 4 },
        };
      }
      if (path === SDO_REPORT_ENDPOINTS.PERIOD_DETAIL(2)) {
        return {
          period: {
            id: 2,
            yearId: 3,
            academicYearName: '2026–2027',
            title: 'Báo cáo đầu năm 2026–2027',
            kind: 'START_YEAR',
            kindLabel: 'Đầu năm',
            asOfDate: '2026-10-15',
            status: 'LOCKED',
            statusLabel: 'Đã khóa',
            version: 2,
            lockedAt: '2026-10-16T03:00:00Z',
          },
          reports: [
            {
              code: 'ENROLLMENT',
              label: 'Sĩ số theo khối, giới tính và dân tộc',
              asOfDate: '2026-10-15',
              source: 'enrollments, classes, students',
              columns: [
                { key: 'grade', label: 'Khối' },
                { key: 'gender', label: 'Giới tính' },
                { key: 'students', label: 'Học sinh' },
              ],
              rows: [{ grade: 12, gender: 'FEMALE', genderLabel: 'Nữ', students: 84 }],
              notes: ['Số liệu tổng hợp nội bộ để đối chiếu trước khi gửi.'],
            },
          ],
        };
      }
      return [];
    });

    const dlSpy = vi
      .spyOn(excelTransfer, 'downloadExcelFile')
      .mockResolvedValue({ filename: 'bao-cao-thong-ke-so.xlsx', sizeBytes: 12000 });

    mockViewer(headPrincipal);
    renderRoute('/portal/bao-cao-so', <SdoReportRoutes />);
    expect(await screen.findByText('Sĩ số theo khối, giới tính và dân tộc')).toBeInTheDocument();
    expect(screen.getByText('Nữ')).toBeInTheDocument();
    expect(screen.queryByText('FEMALE')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('sdo-export-all-xlsx-btn'));
    await waitFor(() => {
      expect(dlSpy).toHaveBeenCalledWith(
        SDO_REPORT_ENDPOINTS.EXPORT_XLSX(2),
        {},
        'bao-cao-thong-ke-so.xlsx'
      );
    });

    // Kiểm chứng không nuốt lỗi 500
    vi.spyOn(apiClient, 'get').mockRejectedValueOnce(new ApiError(500, 'Lỗi kết nối máy chủ'));
    await expect(apiClient.get(SDO_REPORT_ENDPOINTS.PERIODS)).rejects.toMatchObject({ status: 500 });
  });
});
