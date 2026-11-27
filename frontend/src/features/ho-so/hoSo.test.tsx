import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App as AntdApp } from 'antd';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { apiClient } from '@/api/client';
import { ApiError } from '@/types/api';
import type { Principal } from '@/types/auth';
import { useAuth } from '@/context/useAuth';
import { profileApi } from './api';
import {
  getFixtureMyProfile,
  getFixtureStaffDetail,
  getFixtureStudentDetail,
  resetProfileFixtures,
  updateFixtureStudentContact,
} from './fixtures';
import { StudentProfileDetailPage } from './StudentProfileDetailPage';
import { StaffProfileDetailPage } from './StaffProfileDetailPage';
import { MyProfileBlock } from './MyProfileBlock';
import { StudentAffairsTab } from './StudentAffairsTab';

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

function renderWithProviders(initialPath: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <AntdApp>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[initialPath]}>
          <Routes>
            <Route path="/portal/ho-so-hoc-sinh/:id" element={<StudentProfileDetailPage />} />
            <Route path="/portal/ho-so-can-bo/:userId" element={<StaffProfileDetailPage />} />
            <Route path="/ho-so" element={<MyProfileBlock />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </AntdApp>
  );
}

describe('Profile UI & Honest Live API Handling (AGY-M4 Part A)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    resetProfileFixtures();
  });

  afterEach(() => {
    cleanup();
  });

  it('never substitutes fake fixture data when backend returns 404 or network error (AGY-M4 Part A)', async () => {
    const principal = buildViewer(2, 'principal', [{ roleId: 'principal', scopeType: 'GLOBAL', scopeId: '*' }]);

    vi.spyOn(apiClient, 'getPaginated').mockRejectedValueOnce(
      new ApiError(0, 'Không thể kết nối đến máy chủ.')
    );
    await expect(profileApi.listStudents({}, principal)).rejects.toThrow(/Không thể kết nối/);

    vi.spyOn(apiClient, 'get').mockRejectedValueOnce(
      new ApiError(404, 'Không tìm thấy hồ sơ học sinh.')
    );
    await expect(profileApi.getStudentDetail(999999, principal)).rejects.toThrow(
      /Không tìm thấy hồ sơ học sinh/
    );
  });

  it('student views own profile without sensitive card or edit controls', async () => {
    const student = buildViewer(13, 'student', [{ roleId: 'student', scopeType: 'GLOBAL', scopeId: '*' }]);
    mockAuthUser(student);
    vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === '/profiles/students/13') {
        return getFixtureStudentDetail(13, student);
      }
      return [];
    });

    renderWithProviders('/portal/ho-so-hoc-sinh/13');

    const matches = await screen.findAllByText('Nguyễn Minh Anh', {}, { timeout: 5000 });
    expect(matches.length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/Bảo hiểm y tế \(Nhạy cảm\)/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Liên lạc' }));
    expect(await screen.findByText(/Địa chỉ thường trú/i, {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Chỉnh sửa liên lạc/i })).not.toBeInTheDocument();
  }, 15000);

  it('student receives 403 error alert when attempting to open another student profile', async () => {
    const student = buildViewer(13, 'student', [{ roleId: 'student', scopeType: 'GLOBAL', scopeId: '*' }]);
    mockAuthUser(student);
    vi.spyOn(apiClient, 'get').mockRejectedValue(
      new ApiError(403, 'Bạn chỉ được phép xem hồ sơ học sinh của chính mình.')
    );

    renderWithProviders('/portal/ho-so-hoc-sinh/16');
    expect(
      await screen.findByText(/Bạn chỉ được phép xem hồ sơ học sinh của chính mình/i, {}, { timeout: 5000 })
    ).toBeInTheDocument();
  });

  it('gv_chunhiem views homeroom student sensitive info and updates contact with optimistic version lock', async () => {
    const gvcn = buildViewer(8, 'gv_chunhiem', [
      { roleId: 'teacher', scopeType: 'GLOBAL', scopeId: '*' },
      { roleId: 'gv_chunhiem', scopeType: 'CLASS', scopeId: '1' },
    ]);
    mockAuthUser(gvcn);
    vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === '/profiles/students/13') {
        return getFixtureStudentDetail(13, gvcn);
      }
      return [];
    });
    const putSpy = vi
      .spyOn(apiClient, 'put')
      .mockImplementation(async (_path, body) =>
        updateFixtureStudentContact(13, body as Parameters<typeof updateFixtureStudentContact>[1], gvcn)
      );

    renderWithProviders('/portal/ho-so-hoc-sinh/13');

    expect(await screen.findByText(/Bảo hiểm y tế \(Nhạy cảm\)/i, {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText('Hộ nghèo')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Liên lạc' }));
    const editBtn = await screen.findByRole('button', { name: /Chỉnh sửa liên lạc/i }, { timeout: 5000 });
    fireEvent.click(editBtn);

    const addressInput = await screen.findByLabelText(/Chỗ ở hiện nay/i, {}, { timeout: 5000 });
    fireEvent.change(addressInput, {
      target: { value: 'Số 45 Phan Văn Hớn, Phường Đông Hưng Thuận, TP. Hồ Chí Minh' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Lưu liên lạc/i }));

    await waitFor(
      () => {
        expect(putSpy).toHaveBeenCalledWith(
          '/profiles/students/13/contact',
          expect.objectContaining({
            version: 3,
            currentAddress: 'Số 45 Phan Văn Hớn, Phường Đông Hưng Thuận, TP. Hồ Chí Minh',
          })
        );
      },
      { timeout: 5000 }
    );
  }, 15000);

  it('gv_bomon viewing taught student receives null contact, empty family, and null sensitive', async () => {
    const gvbm = buildViewer(9, 'gv_bomon', [
      { roleId: 'teacher', scopeType: 'GLOBAL', scopeId: '*' },
      { roleId: 'gv_bomon', scopeType: 'SUBJECT', scopeId: 'TOAN' },
    ]);
    vi.spyOn(apiClient, 'get').mockResolvedValueOnce(getFixtureStudentDetail(13, gvbm));

    const res = await profileApi.getStudentDetail(13, gvbm);
    expect(res.data.contact).toBeNull();
    expect(res.data.family).toEqual([]);
    expect(res.data.sensitive).toBeNull();
    expect(res.data.identity.identityNumber).toBeNull();
    expect(res.data.schooling.combination).toBeNull();
  });

  it('renders staff profile detail with all 6 tabs and Vietnamese contract labels', async () => {
    const principal = buildViewer(2, 'principal', [{ roleId: 'principal', scopeType: 'GLOBAL', scopeId: '*' }]);
    mockAuthUser(principal);
    vi.spyOn(apiClient, 'get').mockResolvedValueOnce(getFixtureStaffDetail(8, principal));

    renderWithProviders('/portal/ho-so-can-bo/8');

    expect(await screen.findByRole('tab', { name: 'Lý lịch' }, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Công việc' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Trình độ' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Quá trình công tác' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Khen thưởng' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Phân công giảng dạy' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Công việc' }));
    expect(await screen.findByText(/Biên chế/i, {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText(/GV THPT hạng/i)).toBeInTheDocument();
  });

  it('renders MyProfileBlock on /ho-so for guardian with verified children link', async () => {
    const guardian = buildViewer(20, 'guardian', [{ roleId: 'guardian', scopeType: 'GLOBAL', scopeId: '*' }]);
    mockAuthUser(guardian);
    vi.spyOn(apiClient, 'get').mockResolvedValueOnce(getFixtureMyProfile(guardian));

    renderWithProviders('/ho-so');

    expect(await screen.findByText('Hồ sơ của tôi', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(await screen.findByText(/Nguyễn Minh Anh/i, {}, { timeout: 5000 })).toBeInTheDocument();
  });

  it('renders StudentAffairsTab with role-scoped permissions and revokes discipline (AGY-M4 Part C)', async () => {
    const giaoVu = buildViewer(20, 'giao_vu', [{ roleId: 'giao_vu', scopeType: 'GLOBAL', scopeId: '*' }]);
    mockAuthUser(giaoVu);

    vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === '/profiles/students/13') {
        return getFixtureStudentDetail(13, giaoVu);
      }
      if (path === '/academic/years') {
        return [{ id: 3, name: '2026–2027', startDate: '2026-09-01', endDate: '2027-05-31', isCurrent: true }];
      }
      if (path === '/profiles/students/13/affairs') {
        return {
          studentId: 13,
          rewards: [
            {
              id: 101,
              studentId: 13,
              academicYearId: 3,
              academicYearName: '2026–2027',
              level: 'TRUONG',
              title: 'Học sinh Xuất sắc HK1',
              content: 'Đạt danh hiệu tiêu biểu',
              decisionNo: 'QĐ-KT-01',
              decidedAt: '2026-12-28',
              status: 'APPROVED',
            },
          ],
          disciplines: [
            {
              id: 202,
              studentId: 13,
              academicYearId: 3,
              academicYearName: '2026–2027',
              form: 'KHIEN_TRACH',
              reason: 'Đi học trễ 3 buổi tháng 10',
              decisionNo: 'QĐ-KL-02',
              decidedAt: '2026-10-25',
              status: 'ACTIVE',
              revokedAt: null,
              revokeReason: null,
            },
          ],
          permissions: {
            canPropose: true,
            canDecide: true,
            canRevoke: true,
          },
        };
      }
      return [];
    });

    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      id: 202,
      studentId: 13,
      academicYearId: 3,
      form: 'KHIEN_TRACH',
      reason: 'Đi học trễ 3 buổi tháng 10',
      decisionNo: 'QĐ-KL-02',
      decidedAt: '2026-10-25',
      status: 'REVOKED',
      revokedAt: '2026-11-28',
      revokeReason: 'Học sinh đã tiến bộ rõ rệt',
    });

    render(
      <AntdApp>
        <QueryClientProvider
          client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
        >
          <StudentAffairsTab studentId={13} studentName="Nguyễn Minh Anh" />
        </QueryClientProvider>
      </AntdApp>
    );

    expect(await screen.findByText('Học sinh Xuất sắc HK1', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText('Đi học trễ 3 buổi tháng 10')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Thu hồi Kỷ luật/i }));
    const reasonBox = await screen.findByLabelText('Lý do thu hồi kỷ luật', {}, { timeout: 5000 });
    fireEvent.change(reasonBox, { target: { value: 'Học sinh đã tiến bộ rõ rệt' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận thu hồi' }));

    await waitFor(
      () => {
        expect(postSpy).toHaveBeenCalledWith('/profiles/students/13/disciplines/202/revoke', {
          revokeReason: 'Học sinh đã tiến bộ rõ rệt',
          reason: 'Học sinh đã tiến bộ rõ rệt',
        });
      },
      { timeout: 5000 }
    );
  }, 15000);
});
