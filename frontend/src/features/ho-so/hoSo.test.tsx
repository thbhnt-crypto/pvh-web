import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App as AntdApp } from 'antd';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { apiClient } from '@/api/client';
import { ApiError } from '@/types/api';
import type { Principal } from '@/types/auth';
import { useAuth } from '@/context/useAuth';
import { profileApi, resetProfileApiDetection } from './api';
import { StudentProfileDetailPage } from './StudentProfileDetailPage';
import { StaffProfileDetailPage } from './StaffProfileDetailPage';
import { MyProfileBlock } from './MyProfileBlock';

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

describe('Profile UI & Contract API / Fixture Fallback (AGY-M2 Part A)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    resetProfileApiDetection();
  });

  afterEach(() => {
    cleanup();
  });

  it('falls back to contract fixtures on 404 before CODEX-M2 and switches seamlessly to live API on 200', async () => {
    const principal = buildViewer(2, 'principal', [{ roleId: 'principal', scopeType: 'GLOBAL', scopeId: '*' }]);

    // 1. Pre-merge 404 → uses fixtures
    vi.spyOn(apiClient, 'getPaginated').mockRejectedValueOnce(new ApiError(404, 'Not Found'));
    const fallbackRes = await profileApi.listStudents({}, principal);
    expect(fallbackRes.fromFixture).toBe(true);
    expect(fallbackRes.items.length).toBeGreaterThanOrEqual(6);

    // 2. Live API returns 200 → uses real API data and locks live mode
    vi.spyOn(apiClient, 'getPaginated').mockResolvedValueOnce({
      data: [
        {
          id: 501,
          studentCode: 'HS-LIVE-501',
          moetStudentId: '7900000501',
          fullName: 'Phạm Quốc Bảo',
          gender: 'MALE',
          dateOfBirth: '2009-08-20',
          className: '12A3',
          classId: 9,
          status: 'STUDYING',
          photoUrl: null,
        },
      ],
      items: [
        {
          id: 501,
          studentCode: 'HS-LIVE-501',
          moetStudentId: '7900000501',
          fullName: 'Phạm Quốc Bảo',
          gender: 'MALE',
          dateOfBirth: '2009-08-20',
          className: '12A3',
          classId: 9,
          status: 'STUDYING',
          photoUrl: null,
        },
      ],
      meta: { page: 1, size: 20, totalElements: 1, totalPages: 1 },
    });

    const liveRes = await profileApi.listStudents({}, principal);
    expect(liveRes.fromFixture).toBe(false);
    expect(liveRes.items[0].studentCode).toBe('HS-LIVE-501');
  });

  it('student views own profile without sensitive card or edit controls', async () => {
    vi.spyOn(apiClient, 'get').mockRejectedValue(new ApiError(404, 'Not Found'));
    const student = buildViewer(13, 'student', [{ roleId: 'student', scopeType: 'GLOBAL', scopeId: '*' }]);
    mockAuthUser(student);

    renderWithProviders('/portal/ho-so-hoc-sinh/13');

    const matches = await screen.findAllByText('Nguyễn Minh Anh', {}, { timeout: 5000 });
    expect(matches.length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/Bảo hiểm y tế \(Nhạy cảm\)/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Liên lạc' }));
    expect(await screen.findByText(/Địa chỉ thường trú/i, {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Chỉnh sửa liên lạc/i })).not.toBeInTheDocument();
  }, 15000);

  it('student receives 403 error alert when attempting to open another student profile', async () => {
    vi.spyOn(apiClient, 'get').mockRejectedValue(new ApiError(404, 'Not Found'));
    const student = buildViewer(13, 'student', [{ roleId: 'student', scopeType: 'GLOBAL', scopeId: '*' }]);
    mockAuthUser(student);

    renderWithProviders('/portal/ho-so-hoc-sinh/16');
    expect(
      await screen.findByText(/Bạn chỉ được phép xem hồ sơ học sinh của chính mình/i, {}, { timeout: 5000 })
    ).toBeInTheDocument();
  });

  it('gv_chunhiem views homeroom student sensitive info and updates contact with optimistic version lock', async () => {
    vi.spyOn(apiClient, 'get').mockRejectedValue(new ApiError(404, 'Not Found'));
    const putSpy = vi.spyOn(apiClient, 'put').mockRejectedValue(new ApiError(404, 'Not Found'));
    const gvcn = buildViewer(8, 'gv_chunhiem', [
      { roleId: 'teacher', scopeType: 'GLOBAL', scopeId: '*' },
      { roleId: 'gv_chunhiem', scopeType: 'CLASS', scopeId: '1' },
    ]);
    mockAuthUser(gvcn);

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
    vi.spyOn(apiClient, 'get').mockRejectedValue(new ApiError(404, 'Not Found'));
    const gvbm = buildViewer(9, 'gv_bomon', [
      { roleId: 'teacher', scopeType: 'GLOBAL', scopeId: '*' },
      { roleId: 'gv_bomon', scopeType: 'SUBJECT', scopeId: 'TOAN' },
    ]);

    const res = await profileApi.getStudentDetail(13, gvbm);
    expect(res.data.contact).toBeNull();
    expect(res.data.family).toEqual([]);
    expect(res.data.sensitive).toBeNull();
    expect(res.data.identity.identityNumber).toBeNull();
    expect(res.data.schooling.combination).toBeNull();
  });

  it('renders staff profile detail with all 6 tabs and Vietnamese contract labels', async () => {
    vi.spyOn(apiClient, 'get').mockRejectedValue(new ApiError(404, 'Not Found'));
    const principal = buildViewer(2, 'principal', [{ roleId: 'principal', scopeType: 'GLOBAL', scopeId: '*' }]);
    mockAuthUser(principal);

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
    vi.spyOn(apiClient, 'get').mockRejectedValue(new ApiError(404, 'Not Found'));
    const guardian = buildViewer(20, 'guardian', [{ roleId: 'guardian', scopeType: 'GLOBAL', scopeId: '*' }]);
    mockAuthUser(guardian);

    renderWithProviders('/ho-so');

    expect(await screen.findByText('Hồ sơ của tôi', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(await screen.findByText(/Nguyễn Minh Anh/i, {}, { timeout: 5000 })).toBeInTheDocument();
  });
});
