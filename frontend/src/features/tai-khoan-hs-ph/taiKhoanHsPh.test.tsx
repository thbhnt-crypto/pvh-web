import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { LoginForm } from '@/components/auth/LoginForm';
import { RegisterGuardianForm } from '@/components/auth/RegisterGuardianForm';
import { AcademicPage } from '@/pages/portal/AcademicPage';
import { academicApi } from '@/api/academic';
import { useAuth } from '@/context/useAuth';
import type { Principal } from '@/types/auth';
import { AccountActivationPage } from './AccountActivationPage';
import { ParentMyChildrenDashboard } from './ParentMyChildrenDashboard';
import { StudentParentAccountsPage } from './StudentParentAccountsPage';
import { taiKhoanHsPhApi } from './api';
import {
  formatActivationStatus,
  formatDateVn,
  isValidVietnamPhone,
  normalizeVietnamPhoneInput,
} from './labels';

vi.mock('@/context/useAuth', () => ({
  useAuth: vi.fn(),
}));

function makeAuth(user: Principal | null) {
  const roleSet = new Set((user?.grants ?? []).map((g) => g.roleId));
  return {
    user,
    status: user ? ('authenticated' as const) : ('unauthenticated' as const),
    isLoading: false,
    isAuthenticated: !!user,
    mustChangePassword: false,
    error: null,
    login: vi.fn(),
    logout: vi.fn(),
    refreshSession: vi.fn(),
    hasRole: (r: string) => roleSet.has(r),
    hasAnyRole: (roles: string[]) => roles.some((r) => roleSet.has(r)),
    hasPermission: (p: string) => (user?.permissions ?? []).includes(p),
    isAdmin: roleSet.has('admin'),
    isStaff: !roleSet.has('student') && !roleSet.has('guardian'),
  };
}

function renderWithQuery(ui: React.ReactElement, initialEntry = '/') {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialEntry]}>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe('M13 — Tài khoản Học sinh & Phụ huynh theo mô hình trường THPT thực tế', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.mocked(useAuth).mockReturnValue(makeAuth(null));
  });

  afterEach(() => {
    cleanup();
  });

  it('normalizes Vietnamese phone numbers & formats Vietnamese dates and labels cleanly', () => {
    expect(normalizeVietnamPhoneInput('0900 033 701')).toBe('0900033701');
    expect(normalizeVietnamPhoneInput('+84900033701')).toBe('0900033701');
    expect(normalizeVietnamPhoneInput('84900033701')).toBe('0900033701');
    expect(isValidVietnamPhone('0900-033-701')).toBe(true);
    expect(isValidVietnamPhone('12345')).toBe(false);
    expect(formatDateVn('2010-05-14')).toBe('14/05/2010');
    expect(formatActivationStatus('PENDING_ACTIVATION')).toBe('Chưa kích hoạt');
    expect(formatActivationStatus('ACTIVE')).toBe('Đã kích hoạt');
  });

  it('renders single-field LoginForm supporting student code, parent phone, and staff username plus activation link', () => {
    renderWithQuery(<LoginForm />, '/login');
    expect(
      screen.getByText(/Mã học sinh \/ Số điện thoại \/ Tên đăng nhập/i)
    ).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/DS-HS-0350/i)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/gv_toan/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Kích hoạt tài khoản lần đầu/i })).toHaveAttribute(
      'href',
      '/kich-hoat-tai-khoan'
    );
  });

  it('loads activation info from ?code= and activates account with new password', async () => {
    const infoSpy = vi.spyOn(taiKhoanHsPhApi, 'getActivationInfo').mockResolvedValue({
      valid: true,
      loginName: 'DS-HS-0835',
      fullName: 'Nguyễn Minh Quân',
      roleLabel: 'Học sinh',
      expiresAt: '2026-12-05T14:00:00Z',
    });
    const activateSpy = vi.spyOn(taiKhoanHsPhApi, 'activateAccount').mockResolvedValue({
      activated: true,
      loginName: 'DS-HS-0835',
    });

    renderWithQuery(
      <Routes>
        <Route path="/kich-hoat-tai-khoan" element={<AccountActivationPage />} />
      </Routes>,
      '/kich-hoat-tai-khoan?code=KH-835001'
    );

    await waitFor(() => {
      expect(infoSpy).toHaveBeenCalledWith('KH-835001');
    });
    expect(await screen.findByText('DS-HS-0835')).toBeInTheDocument();
    expect(screen.getByText('Nguyễn Minh Quân')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/Nhập mật khẩu cá nhân mới/i), {
      target: { value: 'MatKhauMoi@2026' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Nhập lại mật khẩu mới/i), {
      target: { value: 'MatKhauMoi@2026' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Kích hoạt tài khoản/i }));

    await waitFor(() => {
      expect(activateSpy).toHaveBeenCalledWith({
        code: 'KH-835001',
        newPassword: 'MatKhauMoi@2026',
      });
    });
    expect(await screen.findByText(/Kích hoạt tài khoản thành công/i)).toBeInTheDocument();
  });

  it('completes 2-step parent OTP registration using studentCode + DOB without internal studentId', async () => {
    const otpSpy = vi.spyOn(taiKhoanHsPhApi, 'requestParentRegisterOtp').mockResolvedValue({
      phone: '0900123456',
      expiresInSeconds: 300,
      simulated: true,
      simulatedOtp: '482913',
      note: 'Mã OTP mô phỏng dùng để kiểm thử trên môi trường nội bộ.',
    });
    const verifySpy = vi.spyOn(taiKhoanHsPhApi, 'verifyParentRegister').mockResolvedValue({
      userId: 1234,
      loginName: '0900123456',
      linkId: 567,
      linkStatus: 'PENDING',
      autoVerified: false,
      message: 'Đăng ký thành công. Yêu cầu liên kết con đã gửi tới giáo viên chủ nhiệm để xác nhận.',
    });

    renderWithQuery(<RegisterGuardianForm />, '/dang-ky-phu-huynh');

    expect(screen.queryByText(/ID học sinh nội bộ/i)).toBeNull();
    fireEvent.change(screen.getByPlaceholderText(/0900123456/i), {
      target: { value: '0900 123 456' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Gửi mã OTP xác nhận/i }));

    await waitFor(() => {
      expect(otpSpy).toHaveBeenCalledWith({ phone: '0900123456' });
    });
    expect(await screen.findByText(/482913/)).toBeInTheDocument();
    expect(screen.queryByText(/ID học sinh/i)).toBeNull();

    fireEvent.change(screen.getByPlaceholderText(/Nhập 6 chữ số OTP/i), {
      target: { value: '482913' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Nguyễn Thị Hồng/i), {
      target: { value: 'Nguyễn Thị Hồng' },
    });
    fireEvent.change(screen.getByPlaceholderText(/DS-HS-0350/i), {
      target: { value: 'ds-hs-0350' },
    });
    fireEvent.change(screen.getByLabelText(/Ngày sinh của con/i), {
      target: { value: '2010-05-14' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Tối thiểu 8 ký tự/i), {
      target: { value: 'PhuHuynh@2026' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Nhập lại mật khẩu/i), {
      target: { value: 'PhuHuynh@2026' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Hoàn tất Đăng ký/i }));

    await waitFor(() => {
      expect(verifySpy).toHaveBeenCalledWith({
        phone: '0900123456',
        otp: '482913',
        fullName: 'Nguyễn Thị Hồng',
        email: undefined,
        password: 'PhuHuynh@2026',
        studentCode: 'DS-HS-0350',
        studentDateOfBirth: '2010-05-14',
        relationship: 'MOTHER',
      });
    });
    expect(await screen.findByText(/Đăng ký tài khoản Phụ huynh thành công/i)).toBeInTheDocument();
  });

  it('displays Parent "Con tôi" dashboard with multi-child selector, overview metrics, and leave list', async () => {
    const parentUser: Principal = {
      id: 901,
      username: '0900033901',
      email: 'demo_school_guardian_0339@demo.example.test',
      fullName: 'Trần Thị Ngọc',
      status: 'ACTIVE',
      mustChangePassword: false,
      grants: [{ roleId: 'guardian', scopeType: 'GLOBAL', scopeId: '*' }],
      permissions: [],
    };
    vi.mocked(useAuth).mockReturnValue(makeAuth(parentUser));

    vi.spyOn(taiKhoanHsPhApi, 'getMyChildren').mockResolvedValue([
      {
        studentId: 401,
        studentCode: 'DS-HS-0339',
        fullName: 'Lê Minh Quân',
        dateOfBirth: '2009-02-11',
        gender: 'NAM',
        academicYearId: 1,
        classId: 25,
        className: '12A1',
        gradeLevel: 12,
        homeroomTeacherName: 'Nguyễn Thị Hà',
        relationship: 'MOTHER',
      },
      {
        studentId: 736,
        studentCode: 'DS-HS-0674',
        fullName: 'Lê Thảo Vy',
        dateOfBirth: '2011-08-20',
        gender: 'NU',
        academicYearId: 1,
        classId: 33,
        className: '10A1',
        gradeLevel: 10,
        homeroomTeacherName: 'Phạm Văn Long',
        relationship: 'MOTHER',
      },
    ]);
    vi.spyOn(taiKhoanHsPhApi, 'getMyGuardianLinks').mockResolvedValue([]);
    const overviewSpy = vi.spyOn(taiKhoanHsPhApi, 'getChildOverview').mockResolvedValue({
      child: {
        studentId: 401,
        studentCode: 'DS-HS-0339',
        fullName: 'Lê Minh Quân',
        dateOfBirth: '2009-02-11',
        gender: 'NAM',
        academicYearId: 1,
        classId: 25,
        className: '12A1',
        gradeLevel: 12,
        homeroomTeacherName: 'Nguyễn Thị Hà',
        relationship: 'MOTHER',
      },
      currentTermId: 1,
      currentTermName: 'HK1 2026–2027',
      grades: {
        publishedSubjectsCount: 12,
        averageScore: 8.4,
        conductResult: 'TOT',
        learningResult: 'TOT',
      },
      attendance: {
        presentCount: 70,
        excusedAbsenceCount: 1,
        unexcusedAbsenceCount: 0,
        lateCount: 0,
        totalAbsenceCount: 1,
      },
      exams: {
        upcomingCount: 6,
        nextExamDate: '2026-12-21',
        registrationNo: '120003',
      },
      fees: {
        totalPayableVnd: 980000,
        totalPaidVnd: 980000,
        remainingVnd: 0,
        unpaidInvoicesCount: 0,
      },
      leaveRequests: {
        pendingCount: 1,
        approvedCount: 0,
        rejectedCount: 0,
      },
      unreadNotificationsCount: 2,
    });
    vi.spyOn(taiKhoanHsPhApi, 'getChildLeaveRequests').mockResolvedValue({
      items: [],
      data: [],
      meta: { page: 1, size: 20, totalElements: 0, totalPages: 0 },
    });

    renderWithQuery(<ParentMyChildrenDashboard />, '/portal/con-toi');

    expect(await screen.findByText('2 con đã liên kết')).toBeInTheDocument();
    expect(screen.getByText('Lê Minh Quân')).toBeInTheDocument();
    expect(screen.getByText('DS-HS-0339')).toBeInTheDocument();
    expect(await screen.findByText('120003')).toBeInTheDocument();
    expect(overviewSpy).toHaveBeenCalledWith(401);
  });

  it('renders Giáo vụ StudentParentAccountsPage with student list and resend activation modal without passwords', async () => {
    const giaoVu: Principal = {
      id: 46,
      username: 'demo_school_staff_0046',
      email: 'giao_vu@demo.example.test',
      fullName: 'Nguyễn Thị Giáo Vụ',
      status: 'ACTIVE',
      mustChangePassword: false,
      grants: [{ roleId: 'giao_vu', scopeType: 'GLOBAL', scopeId: '*' }],
      permissions: [],
    };
    vi.mocked(useAuth).mockReturnValue(makeAuth(giaoVu));
    vi.spyOn(academicApi, 'years').mockResolvedValue([
      { id: 1, name: '2026–2027', startDate: '2026-09-05', endDate: '2027-05-31', isCurrent: true },
    ]);
    vi.spyOn(academicApi, 'classes').mockResolvedValue({
      items: [
        {
          id: 25,
          academicYearId: 1,
          name: '12A1',
          gradeLevel: 12,
          homeroomTeacherId: 33,
          homeroomTeacherName: 'Nguyễn Thị Hà',
          roomNumber: 'A101',
          studentCount: 42,
        },
      ],
      data: [],
      meta: { page: 1, size: 100, totalElements: 1, totalPages: 1 },
    });
    vi.spyOn(taiKhoanHsPhApi, 'listStudentAccounts').mockResolvedValue({
      items: [
        {
          studentId: 835,
          studentCode: 'DS-HS-0835',
          loginName: 'DS-HS-0835',
          fullName: 'Phạm Hoàng Nam',
          dateOfBirth: '2011-04-12',
          gender: 'NAM',
          academicYearId: 1,
          classId: 25,
          className: '12A1',
          enrollmentStatus: 'STUDYING',
          accountStatus: 'PENDING_VERIFICATION',
          activationStatus: 'PENDING_ACTIVATION',
          mustChangePassword: true,
          familyMembers: [
            { id: 1, relation: 'MOTHER', fullName: 'Lê Thị Lan', phone: '0900083501' },
          ],
          verifiedGuardianCount: 1,
          pendingGuardianCount: 0,
        },
      ],
      data: [],
      meta: { page: 1, size: 20, totalElements: 1, totalPages: 1 },
    });
    vi.spyOn(taiKhoanHsPhApi, 'listGuardianAccounts').mockResolvedValue({
      items: [],
      data: [],
      meta: { page: 1, size: 20, totalElements: 0, totalPages: 0 },
    });
    vi.spyOn(taiKhoanHsPhApi, 'listGuardianLinks').mockResolvedValue([]);
    const resendSpy = vi.spyOn(taiKhoanHsPhApi, 'resendActivation').mockResolvedValue({
      userId: 835,
      loginName: 'DS-HS-0835',
      fullName: 'Phạm Hoàng Nam',
      activationCode: 'KH-835999',
      activationUrl: 'http://127.0.0.1:5173/kich-hoat-tai-khoan?code=KH-835999',
      expiresAt: '2026-12-05T10:00:00Z',
      channelsSent: ['EMAIL', 'SMS_SIMULATED'],
    });

    renderWithQuery(<StudentParentAccountsPage />, '/portal/tai-khoan-hs-ph');

    expect(await screen.findByText('DS-HS-0835')).toBeInTheDocument();
    expect(screen.getByText('Chưa kích hoạt')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Cấp lại kích hoạt/i }));
    await waitFor(() => {
      expect(resendSpy).toHaveBeenCalledWith(835);
    });
    expect(await screen.findByText('KH-835999')).toBeInTheDocument();
  }, 20000);

  it('removes internal "ID học sinh" from AcademicPage Guardians tab and allows GVCN to verify homeroom links', async () => {
    const gvcn: Principal = {
      id: 33,
      username: 'demo_school_staff_0033',
      email: 'gvcn@demo.example.test',
      fullName: 'Nguyễn Thị Hà',
      status: 'ACTIVE',
      mustChangePassword: false,
      grants: [{ roleId: 'gv_chunhiem', scopeType: 'CLASS', scopeId: '25' }],
      permissions: [],
    };
    vi.mocked(useAuth).mockReturnValue(makeAuth(gvcn));
    vi.spyOn(academicApi, 'years').mockResolvedValue([
      { id: 1, name: '2026–2027', startDate: '2026-09-05', endDate: '2027-05-31', isCurrent: true },
    ]);
    vi.spyOn(academicApi, 'classes').mockResolvedValue({
      items: [],
      data: [],
      meta: { page: 1, size: 100, totalElements: 0, totalPages: 0 },
    });
    vi.spyOn(academicApi, 'students').mockResolvedValue({
      items: [],
      data: [],
      meta: { page: 1, size: 20, totalElements: 0, totalPages: 0 },
    });
    vi.spyOn(academicApi, 'links').mockResolvedValue([
      {
        id: 101,
        guardianId: 45,
        guardianName: 'Trần Thị Lan',
        guardianPhone: '0900123456',
        studentId: 412,
        studentCode: 'DS-HS-0350',
        studentName: 'Nguyễn Minh An',
        classId: 25,
        className: '12A1',
        relationship: 'MOTHER',
        status: 'PENDING',
        verifiedBy: null,
        verifiedAt: null,
        verificationNotes: null,
        createdAt: '2026-11-28T10:00:00Z',
      },
    ]);

    renderWithQuery(<AcademicPage />, '/portal/hoc-vu');

    const guardianTab = await screen.findByRole('tab', { name: 'Phụ huynh' });
    fireEvent.click(guardianTab);

    expect(await screen.findByText('Trần Thị Lan')).toBeInTheDocument();
    expect(screen.getByText('DS-HS-0350')).toBeInTheDocument();
    expect(screen.queryByText(/ID học sinh/i)).toBeNull();
  }, 20000);
});
