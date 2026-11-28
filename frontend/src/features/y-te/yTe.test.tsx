import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App as AntdApp } from 'antd';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { authApi } from '@/api/auth';
import { apiClient } from '@/api/client';
import { ApiError } from '@/types/api';
import type { Principal } from '@/types/auth';
import { useAuth } from '@/context/useAuth';
import { computeSchoolHealthAccess } from './access';
import { SCHOOL_HEALTH_ENDPOINTS, schoolHealthApi } from './api';
import {
  FIXTURE_CLASSES,
  FIXTURE_YEARS,
  getFixtureClinicVisits,
  getFixtureHealthRecords,
  getFixtureHealthStats,
  getFixturePeriodicChecks,
} from './fixtures';
import { SENSITIVE_HEALTH_AUDIT_BANNER } from './labels';
import { SchoolHealthRoutes } from './SchoolHealthRoutes';

vi.mock('@/context/useAuth', () => ({
  useAuth: vi.fn(),
}));

function buildViewer(
  id: number,
  username: string,
  grants: Principal['grants'],
  permissions: string[] = []
): Principal {
  return {
    id,
    username,
    email: `${username}@demo.example.test`,
    fullName: `DEMO — ${username}`,
    status: 'ACTIVE',
    mustChangePassword: false,
    grants,
    permissions,
  };
}

function mockAuthUser(viewer: Principal) {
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
    hasRole: (role) => viewer.grants.some((g) => g.roleId === role),
    hasAnyRole: (roles) => viewer.grants.some((g) => roles.includes(g.roleId)),
    hasPermission: (perm) => viewer.permissions.includes(perm),
    isAdmin: viewer.grants.some((g) => g.roleId === 'admin'),
    isStaff: viewer.grants.some((g) => g.roleId !== 'student' && g.roleId !== 'guardian'),
  });
}

function renderSchoolHealth(initialPath = '/portal/y-te') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <AntdApp>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[initialPath]}>
          <Routes>
            <Route path="/portal" element={<div>Trang tổng quan cổng nội bộ</div>} />
            <Route path="/portal/y-te/*" element={<SchoolHealthRoutes />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </AntdApp>
  );
}

describe('Y tế học đường — Khớp 100% HealthController (/api/v1/health/*)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(authApi, 'getCsrf').mockResolvedValue({
      token: 'csrf-demo-token',
      headerName: 'X-XSRF-TOKEN',
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('1. Phân quyền nhạy cảm: GVCN chỉ gọi /classes/{id}/alerts (careAlerts + allergies), ẨN tuyệt đối bệnh án; Y tế thấy đủ kèm audit; Thủ thư bị chặn; 0 fallback giả', async () => {
    const nurseViewer = buildViewer(
      51,
      'demo_school_staff_0051',
      [{ roleId: 'y_te', scopeType: 'GLOBAL', scopeId: '*' }],
      ['HEALTH_RECORD_READ', 'HEALTH_RECORD_WRITE']
    );
    const nurseAccess = computeSchoolHealthAccess(nurseViewer);
    vi.spyOn(apiClient, 'getPaginated').mockRejectedValueOnce(
      new ApiError(0, 'Không thể kết nối đến máy chủ.')
    );
    await expect(schoolHealthApi.listRecords({}, nurseAccess)).rejects.toThrow(/Không thể kết nối/);

    // 1B. GVCN lớp 10A1 gọi /health/classes/101/alerts và tuyệt đối KHÔNG gọi /health/students/338
    const gvcnViewer = buildViewer(33, 'demo_school_staff_0033', [
      { roleId: 'teacher', scopeType: 'GLOBAL', scopeId: '*' },
      { roleId: 'gv_chunhiem', scopeType: 'CLASS', scopeId: '101' },
    ]);
    mockAuthUser(gvcnViewer);

    const getSpy = vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === '/academic-years') return FIXTURE_YEARS;
      if (path === SCHOOL_HEALTH_ENDPOINTS.CLASS_ALERTS(101)) {
        return {
          classId: 101,
          className: '10A1',
          totalStudents: 1,
          alertCount: 1,
          privacyNotice:
            'Chế độ cảnh báo an toàn cho GVCN: chỉ hiển thị dị ứng, lưu ý chăm sóc đặc biệt và liên hệ khẩn cấp.',
          alerts: [
            {
              studentId: 338,
              studentCode: 'HS20260338',
              fullName: 'Nguyễn Minh Anh',
              allergies: 'Dị ứng hải sản có vỏ, phấn hoa',
              careAlerts: 'Hạn chế chạy bền dưới nắng gắt; mang theo bình xịt dự phòng',
              emergencyContactName: 'Nguyễn Văn Hùng (Cha)',
              emergencyContactPhone: '0903112233',
              hasAlert: true,
            },
          ],
        };
      }
      if (path === SCHOOL_HEALTH_ENDPOINTS.RECORD_DETAIL(338)) {
        return { profile: getFixtureHealthRecords()[0], checkups: [], visits: [] };
      }
      return [];
    });

    vi.spyOn(apiClient, 'getPaginated').mockImplementation(async (path: string) => {
      if (path === SCHOOL_HEALTH_ENDPOINTS.RECORDS) {
        const items = getFixtureHealthRecords();
        return {
          data: items,
          items,
          meta: { page: 1, size: 20, totalElements: items.length, totalPages: 1 },
        };
      }
      return {
        data: FIXTURE_CLASSES,
        items: FIXTURE_CLASSES,
        meta: { page: 1, size: 100, totalElements: 2, totalPages: 1 },
      };
    });

    renderSchoolHealth('/portal/y-te');

    expect(await screen.findByText('Nguyễn Minh Anh')).toBeInTheDocument();
    expect(screen.getByText(/Dị ứng hải sản có vỏ, phấn hoa/i)).toBeInTheDocument();
    expect(screen.getByText(/Hạn chế chạy bền dưới nắng gắt/i)).toBeInTheDocument();
    expect(screen.queryByText(/Hen phế quản bậc 2/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Thống kê BMI/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('Chi tiết').closest('button')!);
    expect(await screen.findByTestId('sensitive-medical-redacted-notice')).toBeInTheDocument();
    expect(screen.queryByTestId('sensitive-medical-section')).not.toBeInTheDocument();
    expect(getSpy).not.toHaveBeenCalledWith(SCHOOL_HEALTH_ENDPOINTS.RECORD_DETAIL(338));

    cleanup();

    // 1C. Nhân viên Y tế thấy cảnh báo kiểm toán (audit) + thấy đầy đủ bệnh án chi tiết
    mockAuthUser(nurseViewer);
    renderSchoolHealth('/portal/y-te');

    expect(await screen.findByTestId('sensitive-health-audit-banner')).toHaveTextContent(
      SENSITIVE_HEALTH_AUDIT_BANNER
    );
    expect(await screen.findByText(/Hen phế quản bậc 2/i)).toBeInTheDocument();

    fireEvent.click(screen.getAllByText('Chi tiết')[0].closest('button')!);
    expect(await screen.findByTestId('modal-sensitive-audit-banner')).toHaveTextContent(
      SENSITIVE_HEALTH_AUDIT_BANNER
    );
    expect(await screen.findByTestId('sensitive-medical-section')).toBeInTheDocument();
    expect(screen.getByText(/Budesonide\/Formoterol/i)).toBeInTheDocument();

    cleanup();

    // 1D. Thủ thư (thu_thu) truy cập /portal/y-te nhận Alert warning tiếng Việt lịch sự
    const librarianViewer = buildViewer(49, 'thu_thu', [
      { roleId: 'thu_thu', scopeType: 'GLOBAL', scopeId: '*' },
    ]);
    mockAuthUser(librarianViewer);
    renderSchoolHealth('/portal/y-te');

    expect(await screen.findByTestId('school-health-restricted-alert')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Về trang tổng quan').closest('button')!);
    expect(await screen.findByText('Trang tổng quan cổng nội bộ')).toBeInTheDocument();
  }, 30000);

  it('2. Sổ phòng y tế: Nhân viên Y tế ghi lượt khám mới (POST /health/visits với sentHome & notifiedGuardian)', async () => {
    const nurseViewer = buildViewer(
      51,
      'demo_school_staff_0051',
      [{ roleId: 'y_te', scopeType: 'GLOBAL', scopeId: '*' }],
      ['HEALTH_RECORD_READ', 'HEALTH_RECORD_WRITE']
    );
    mockAuthUser(nurseViewer);

    const records = getFixtureHealthRecords();
    const visits = getFixtureClinicVisits();

    vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === '/academic-years') return FIXTURE_YEARS;
      if (path === SCHOOL_HEALTH_ENDPOINTS.CLINIC_VISITS) return visits;
      return [];
    });
    vi.spyOn(apiClient, 'getPaginated').mockImplementation(async (path: string) => {
      if (path === SCHOOL_HEALTH_ENDPOINTS.RECORDS) {
        return {
          data: records,
          items: records,
          meta: { page: 1, size: 100, totalElements: records.length, totalPages: 1 },
        };
      }
      return {
        data: FIXTURE_CLASSES,
        items: FIXTURE_CLASSES,
        meta: { page: 1, size: 100, totalElements: 2, totalPages: 1 },
      };
    });

    const postSpy = vi.spyOn(apiClient, 'post').mockImplementation(async (path: string, body) => {
      if (path === SCHOOL_HEALTH_ENDPOINTS.CLINIC_VISITS) {
        const payload = body as Record<string, unknown>;
        const created = {
          id: 7099,
          visitTime: String(payload.visitTime ?? '2026-11-28T09:15:00+07:00'),
          studentId: Number(payload.studentId),
          studentCode: 'HS20260338',
          studentName: 'Nguyễn Minh Anh',
          classId: 101,
          className: '10A1',
          symptoms: String(payload.symptoms),
          temperatureC: Number(payload.temperatureC ?? 38.4),
          treatment: String(payload.treatment),
          medicationGiven: String(payload.medicationGiven ?? ''),
          notifiedGuardian: Boolean(payload.notifiedGuardian),
          sentHome: Boolean(payload.sentHome),
          followUpNote: String(payload.followUpNote ?? ''),
          status: String(payload.status),
        };
        visits.unshift(created as never);
        return created;
      }
      return {};
    });

    renderSchoolHealth('/portal/y-te?tab=visits');

    expect(
      await screen.findByText(/Trầy xước nhẹ đầu gối trái khi tập chạy bước nhỏ/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByText('Ghi lượt đến phòng y tế').closest('button')!);
    const symptomsInput = await screen.findByLabelText(/Triệu chứng ghi nhận/i);
    fireEvent.change(symptomsInput, {
      target: { value: 'Đau bụng quặn và sốt 38.4°C sau giờ ra chơi' },
    });
    fireEvent.change(screen.getByLabelText(/Xử trí ban đầu tại phòng y tế/i), {
      target: { value: 'Theo dõi thân nhiệt, chườm ấm và liên hệ gia đình đón khám chuyên khoa' },
    });
    fireEvent.click(screen.getByLabelText(/Cho về nhà có người đón/i));
    fireEvent.click(screen.getByLabelText(/Đã báo phụ huynh học sinh/i));
    fireEvent.change(screen.getByLabelText(/Thông tin liên hệ phụ huynh/i), {
      target: { value: 'Mẹ xác nhận đón lúc 10:00 tại phòng bảo vệ' },
    });

    fireEvent.click(screen.getByText('Lưu vào sổ y tế').closest('button')!);

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(
        SCHOOL_HEALTH_ENDPOINTS.CLINIC_VISITS,
        expect.objectContaining({
          studentId: 338,
          symptoms: 'Đau bụng quặn và sốt 38.4°C sau giờ ra chơi',
          status: 'SENT_HOME',
          sentHome: true,
          notifiedGuardian: true,
        })
      );
    });

    expect(
      await screen.findByText('Đau bụng quặn và sốt 38.4°C sau giờ ra chơi')
    ).toBeInTheDocument();
  }, 30000);

  it('3. Phụ huynh xem hồ sơ sức khỏe, BHYT và lịch sử đến phòng y tế của con qua GET /health/me (0 lỗi 403)', async () => {
    const guardianViewer = buildViewer(201, 'demo_school_guardian_0338', [
      { roleId: 'guardian', scopeType: 'STUDENT', scopeId: '338' },
    ]);
    mockAuthUser(guardianViewer);

    const childRecord = getFixtureHealthRecords()[0];
    const childVisits = [getFixtureClinicVisits()[0]];
    const childCheckups = getFixturePeriodicChecks();

    vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === SCHOOL_HEALTH_ENDPOINTS.MY_HEALTH) {
        return {
          profile: childRecord,
          checkups: childCheckups,
          visits: childVisits,
          legalReferenceNote: 'TTLT 13/2016/TTLT-BYT-BGDĐT',
        };
      }
      return [];
    });

    renderSchoolHealth('/portal/y-te');

    expect(await screen.findByText('Hồ sơ sức khỏe của con')).toBeInTheDocument();
    expect(await screen.findByText('Nguyễn Minh Anh')).toBeInTheDocument();
    expect(screen.getByText('HS4797938000338')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Lịch sử đến phòng y tế'));
    expect(await screen.findByText(/Sốt 38\.3°C, đau đầu và mệt mỏi/i)).toBeInTheDocument();
  }, 30000);

  it('4. Thống kê Y tế học đường: BGH xem phân bố BMI theo Khối 10/11/12, tỉ lệ cận thị, BHYT & lượt khám', async () => {
    const bghViewer = buildViewer(43, 'demo_school_staff_0043', [
      { roleId: 'principal', scopeType: 'GLOBAL', scopeId: '*' },
    ]);
    mockAuthUser(bghViewer);

    vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === '/academic-years') return FIXTURE_YEARS;
      if (path === SCHOOL_HEALTH_ENDPOINTS.STATISTICS) return getFixtureHealthStats();
      return [];
    });
    vi.spyOn(apiClient, 'getPaginated').mockResolvedValue({
      data: FIXTURE_CLASSES,
      items: FIXTURE_CLASSES,
      meta: { page: 1, size: 100, totalElements: 2, totalPages: 1 },
    });

    renderSchoolHealth('/portal/y-te?tab=statistics');

    expect(await screen.findByText('Khối 10')).toBeInTheDocument();
    expect(screen.getByText('Khối 11')).toBeInTheDocument();
    expect(screen.getByText('Khối 12')).toBeInTheDocument();
    expect(screen.getByText('98.4')).toBeInTheDocument();
    expect(screen.getByText('36.5')).toBeInTheDocument();
    expect(screen.getByText('Tháng 09/2026')).toBeInTheDocument();
  }, 30000);

  it('5. 100% nhãn tiếng Việt có dấu: tuyệt đối không lọt mã thô tiếng Anh', async () => {
    const nurseViewer = buildViewer(
      51,
      'demo_school_staff_0051',
      [{ roleId: 'y_te', scopeType: 'GLOBAL', scopeId: '*' }],
      ['HEALTH_RECORD_READ', 'HEALTH_RECORD_WRITE']
    );
    mockAuthUser(nurseViewer);

    vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === '/academic-years') return FIXTURE_YEARS;
      if (path === SCHOOL_HEALTH_ENDPOINTS.PERIODIC_CHECKS) return getFixturePeriodicChecks();
      if (path === SCHOOL_HEALTH_ENDPOINTS.CLINIC_VISITS) return getFixtureClinicVisits();
      if (path === SCHOOL_HEALTH_ENDPOINTS.STATISTICS) return getFixtureHealthStats();
      return [];
    });
    vi.spyOn(apiClient, 'getPaginated').mockImplementation(async (path: string) => {
      if (path === SCHOOL_HEALTH_ENDPOINTS.RECORDS) {
        const items = getFixtureHealthRecords();
        return {
          data: items,
          items,
          meta: { page: 1, size: 20, totalElements: items.length, totalPages: 1 },
        };
      }
      return {
        data: FIXTURE_CLASSES,
        items: FIXTURE_CLASSES,
        meta: { page: 1, size: 100, totalElements: 2, totalPages: 1 },
      };
    });

    const forbiddenRawTokens =
      /\b(?:UNDERWEIGHT|OVERWEIGHT|OBESE|MODERATE_MYOPIA|MILD_MYOPIA|SEVERE_MYOPIA|MYOPIA|ASTIGMATISM|SENT_HOME|TREATED|MONITORING|REFERRED|RETURN_TO_CLASS|REST_AT_CLINIC|EXPIRED|NOTIFIED|FORBIDDEN)\b/;

    const { container } = renderSchoolHealth('/portal/y-te');
    expect(await screen.findByText('Trần Quốc Bảo')).toBeInTheDocument();
    expect(screen.getByText('Béo phì')).toBeInTheDocument();
    expect(screen.getByText('Cận thị trung bình')).toBeInTheDocument();
    expect(screen.getByText('Đã hết hạn')).toBeInTheDocument();
    expect(container.textContent).not.toMatch(forbiddenRawTokens);

    fireEvent.click(screen.getByText('Sổ lượt đến phòng y tế'));
    expect(await screen.findByText('Cho về nhà có người đón')).toBeInTheDocument();
    expect(container.textContent).not.toMatch(forbiddenRawTokens);

    fireEvent.click(screen.getByText('Khám định kỳ & Thẻ BHYT'));
    expect(
      await screen.findByText('Khám sức khỏe định kỳ đầu năm học 2026–2027')
    ).toBeInTheDocument();
    expect(container.textContent).not.toMatch(forbiddenRawTokens);
  }, 30000);
});
