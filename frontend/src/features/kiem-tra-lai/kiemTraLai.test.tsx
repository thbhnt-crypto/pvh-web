import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { App as AntdApp } from 'antd';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { authApi } from '@/api/auth';
import { apiClient } from '@/api/client';
import { useAuth } from '@/context/useAuth';
import { ApiError } from '@/types/api';
import type { Principal } from '@/types/auth';
import { RETEST_ENDPOINTS, retestApi } from './api';
import { SummerReassessmentRoutes } from './SummerReassessmentRoutes';
import { validateReExamNumericScore } from './labels';
import type { RetestCaseDto, RetestRevisionDto, RetestScheduleRowDto } from './types';

vi.mock('@/context/useAuth', () => ({
  useAuth: vi.fn(),
}));

const principalUser: Principal = {
  id: 43,
  username: 'demo_school_staff_0043',
  email: 'staff43@test.vn',
  fullName: 'Nguyễn Văn Hòa',
  status: 'ACTIVE',
  mustChangePassword: false,
  grants: [{ roleId: 'principal', scopeType: 'GLOBAL', scopeId: '*' }],
  permissions: [],
};

const librarianUser: Principal = {
  id: 49,
  username: 'demo_school_staff_0049',
  email: 'staff49@test.vn',
  fullName: 'Lê Thị Mai',
  status: 'ACTIVE',
  mustChangePassword: false,
  grants: [{ roleId: 'thu_thu', scopeType: 'GLOBAL', scopeId: '*' }],
  permissions: [],
};

const studentUser: Principal = {
  id: 501,
  username: 'demo_school_student_0501',
  email: 'hs501@test.vn',
  fullName: 'Trần Minh Khang',
  status: 'ACTIVE',
  mustChangePassword: false,
  grants: [{ roleId: 'student', scopeType: 'STUDENT', scopeId: '501' }],
  permissions: [],
};

const fixtureYears = [
  { id: 2, name: '2025–2026', startDate: '2025-09-01', endDate: '2026-05-31', isCurrent: false },
  { id: 3, name: '2026–2027', startDate: '2026-09-01', endDate: '2027-05-31', isCurrent: true },
];

const fixturePendingCase: RetestCaseDto = {
  studentId: 501,
  studentCode: 'DS-HS-0501',
  fullName: 'Trần Minh Khang',
  classId: 101,
  className: '10A1',
  gradeLevel: 10,
  version: 2,
  status: 'PENDING',
  statusLabel: 'Đang xét lại trong hè',
  originalLearningResult: 'CHUA_DAT',
  originalConductResult: 'CHUA_DAT',
  originalPromotionStatus: 'REN_LUYEN_HE',
  absenceSessions: 12,
  training: {
    required: true,
    result: null,
    notes: null,
    guardianConfirmed: false,
    evaluatedAt: null,
  },
  subjects: [
    {
      subjectId: 'TOAN',
      subjectName: 'Toán',
      evaluationMode: 'SCORE',
      originalScore: 4.3,
      originalComment: null,
      startsAt: '2026-07-24T07:30:00+07:00',
      location: 'Phòng A101',
      score: null,
      commentResult: null,
      notes: null,
    },
  ],
  latestRevision: null,
};

const fixtureFinalizedCase: RetestCaseDto = {
  studentId: 502,
  studentCode: 'DS-HS-0502',
  fullName: 'Lê Ngọc Anh',
  classId: 102,
  className: '10A2',
  gradeLevel: 10,
  version: 4,
  status: 'FINALIZED',
  statusLabel: 'Đã chốt xét lại',
  originalLearningResult: 'CHUA_DAT',
  originalConductResult: 'KHA',
  originalPromotionStatus: 'KIEM_TRA_LAI',
  absenceSessions: 6,
  training: {
    required: false,
    result: null,
    notes: null,
    guardianConfirmed: false,
    evaluatedAt: null,
  },
  subjects: [
    {
      subjectId: 'LY',
      subjectName: 'Vật lí',
      evaluationMode: 'SCORE',
      originalScore: 4.5,
      originalComment: null,
      startsAt: '2026-07-25T07:30:00+07:00',
      location: 'Phòng A102',
      score: 6.5,
      commentResult: null,
      notes: 'Đạt yêu cầu sau ôn tập hè',
    },
  ],
  latestRevision: 2,
};

const fixtureSchedules: RetestScheduleRowDto[] = [
  {
    studentId: 501,
    studentCode: 'DS-HS-0501',
    fullName: 'Trần Minh Khang',
    classId: 101,
    className: '10A1',
    subjectId: 'TOAN',
    subjectName: 'Toán',
    startsAt: '2026-07-24T07:30:00+07:00',
    location: 'Phòng A101',
  },
];

const fixtureRevisions: RetestRevisionDto[] = [
  {
    revision: 2,
    caseVersion: 3,
    before: { annual: { learning_result: 'CHUA_DAT', conduct_result: 'KHA', promotion_status: 'KIEM_TRA_LAI' } },
    after: { annual: { learning_result: 'DAT', conduct_result: 'KHA', promotion_status: 'LEN_LOP' } },
    outcome: 'LEN_LOP',
    reason: 'Minh họa: xét lại sau kỳ kiểm tra lại hè đạt môn Vật lí',
    reviewedAt: '2026-08-05T09:00:00+07:00',
    reviewedBy: 43,
  },
];

function mockViewer(viewer: Principal) {
  vi.mocked(useAuth).mockReturnValue({
    user: viewer,
    status: 'authenticated',
    isLoading: false,
    isAuthenticated: true,
    mustChangePassword: false,
    error: null,
    login: vi.fn(),
    logout: vi.fn(),
    refreshSession: vi.fn(),
    hasRole: (r) => viewer.grants.some((g) => g.roleId === r),
    hasAnyRole: (roles) => viewer.grants.some((g) => roles.includes(g.roleId)),
    hasPermission: (p) => viewer.permissions.includes(p),
    isAdmin: false,
    isStaff: viewer.grants.some((g) => g.roleId !== 'student' && g.roleId !== 'guardian'),
  });
}

function renderRetestApp(initialPath = '/portal/kiem-tra-lai') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <AntdApp>
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={[initialPath]}>
          <Routes>
            <Route path="/portal/kiem-tra-lai/*" element={<SummerReassessmentRoutes />} />
            <Route path="/portal" element={<div>Trang chủ cổng nội bộ</div>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </AntdApp>
  );
}

describe('Phân hệ Kiểm tra lại & Rèn luyện trong hè (M11-A — RetestController)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(authApi, 'getCsrf').mockResolvedValue({
      token: 'csrf-retest-token',
      headerName: 'X-XSRF-TOKEN',
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('1. Chặn lịch sự 403 đối với vai trò ngoài phạm vi (Thủ thư) và kiểm tra ràng buộc thang điểm 0–10 tối đa 1 chữ số thập phân', () => {
    expect(validateReExamNumericScore(6.5)).toBeNull();
    expect(validateReExamNumericScore(10.5)).toMatch(/0,0 đến 10,0/);
    expect(validateReExamNumericScore(6.25)).toMatch(/1 chữ số thập phân/);

    mockViewer(librarianUser);
    renderRetestApp();
    expect(screen.getByTestId('retest-access-denied')).toBeInTheDocument();
  });

  it('2. BGH xem danh sách diện kiểm tra lại, lịch thi, kiểm tra khóa nhập điểm khi chưa đạt rèn luyện hè và mở Lịch sử Revision', async () => {
    vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === '/academic-years') return fixtureYears;
      if (path === RETEST_ENDPOINTS.CASES(2)) return [fixturePendingCase, fixtureFinalizedCase];
      if (path === RETEST_ENDPOINTS.SCHEDULE(2)) return fixtureSchedules;
      if (path === RETEST_ENDPOINTS.REVISIONS(2, 502)) return fixtureRevisions;
      return [];
    });

    mockViewer(principalUser);
    renderRetestApp();

    expect((await screen.findAllByText('Trần Minh Khang')).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Lê Ngọc Anh').length).toBeGreaterThanOrEqual(1);

    // Sang tab Nhập điểm: học sinh 501 còn Chưa đạt rèn luyện hè nên bị chặn nhập điểm
    fireEvent.click(screen.getByRole('tab', { name: /Nhập điểm kiểm tra lại/i }));
    expect(
      await screen.findByText(/Chờ đạt rèn luyện hè trước khi nhập điểm/i)
    ).toBeInTheDocument();

    // Sang tab Xét lại & Revision: mở Drawer lịch sử của học sinh 502
    fireEvent.click(screen.getByRole('tab', { name: /Xét lại lên lớp & Revision Học bạ/i }));
    fireEvent.click(await screen.findByLabelText('Xem lịch sử xét lại DS-HS-0502'));
    expect(
      await screen.findByText(/xét lại sau kỳ kiểm tra lại hè đạt môn Vật lí/i)
    ).toBeInTheDocument();
  }, 25000);

  it('3. Học sinh không thuộc diện kiểm tra lại (API trả 404) thấy trạng thái thân thiện, không fallback giả khi lỗi 500', async () => {
    vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === '/academic-years') return fixtureYears;
      if (path === RETEST_ENDPOINTS.CASE_DETAIL(2, 501)) {
        throw new ApiError(404, 'Không có hồ sơ kiểm tra lại');
      }
      return [];
    });

    mockViewer(studentUser);
    renderRetestApp();

    expect(await screen.findByTestId('retest-personal-not-required')).toBeInTheDocument();

    vi.spyOn(apiClient, 'get').mockRejectedValueOnce(new ApiError(500, 'Lỗi máy chủ CSDL'));
    await expect(retestApi.listCases(2)).rejects.toMatchObject({
      status: 500,
      message: 'Lỗi máy chủ CSDL',
    });
  }, 20000);
});
