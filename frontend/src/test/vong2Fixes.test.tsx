import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ApiClient } from '../api/client';
import { ApiError } from '../types/api';
import { academicApi } from '../api/academic';
import { diemApi } from '../features/diem/api';
import { reportingApi } from '../api/reporting';
import { StudentTranscriptPage } from '../features/diem/StudentTranscriptPage';
import { GradesPage } from '../pages/portal/GradesPage';
import { PortalDashboardPage } from '../pages/portal/PortalDashboardPage';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { useAuth } from '../context/useAuth';
import type { Principal } from '../types/auth';

vi.mock('../context/useAuth', () => ({
  useAuth: vi.fn(),
}));

function makeAuthValue(user: Principal) {
  const roleSet = new Set(user.grants.map((g) => g.roleId));
  return {
    user,
    status: 'authenticated' as const,
    isLoading: false,
    isAuthenticated: true,
    mustChangePassword: false,
    error: null,
    login: vi.fn(),
    logout: vi.fn(),
    refreshSession: vi.fn(),
    hasRole: (r: string) => roleSet.has(r),
    hasAnyRole: (roles: string[]) => roles.some((r) => roleSet.has(r)),
    hasPermission: (perm: string) => user.permissions.includes(perm),
    isAdmin: roleSet.has('admin'),
    isStaff: true,
  };
}

function renderWithQuery(ui: React.ReactElement, initialEntry = '/portal') {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialEntry]}>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe('Round 2 QA Fixes (CL-V2-01, CL-V2-02, LOI-V2-UI-03..06)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    cleanup();
  });

  it('appends per-field validation messages onto generic HTTP 400 ProblemDetails (LOI-V2-UI-06)', async () => {
    const client = new ApiClient('/api/v1');
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 400,
      headers: new Headers({ 'content-type': 'application/problem+json' }),
      json: async () => ({
        title: 'VALIDATION_ERROR',
        status: 400,
        detail: 'Dữ liệu yêu cầu không hợp lệ',
        errors: {
          endDate: ['Ngày kết thúc phải sau ngày bắt đầu'],
          points: ['Điểm phải khác 0'],
        },
      }),
    });

    await expect(client.post('/academic/years', {})).rejects.toThrow(ApiError);
    await expect(client.post('/academic/years', {})).rejects.toMatchObject({
      status: 400,
      message:
        'Dữ liệu yêu cầu không hợp lệ: Ngày kết thúc phải sau ngày bắt đầu; Điểm phải khác 0',
    });
  });

  it('renders Vietnamese status, Breadcrumb diacritics, and scope target labels without raw codes (CL-V2-01, LOI-V2-UI-03)', async () => {
    const gvUser: Principal = {
      id: 301,
      username: 'demo_school_staff_0001',
      email: 'staff0001@thptphanvanhon.edu.vn',
      fullName: 'Đỗ Ngọc Anh',
      status: 'ACTIVE',
      mustChangePassword: false,
      grants: [
        { roleId: 'gv_bomon', scopeType: 'SUBJECT', scopeId: 'HDTN_HN' },
        { roleId: 'to_truong', scopeType: 'DEPARTMENT', scopeId: 'TO_TOAN' },
      ],
      permissions: [],
    };
    vi.mocked(useAuth).mockReturnValue(makeAuthValue(gvUser));
    vi.spyOn(reportingApi, 'dashboard').mockResolvedValue({
      counts: {},
    } as never);

    renderWithQuery(
      <Routes>
        <Route element={<DashboardLayout />}>
          <Route path="/portal/to-chuyen-mon" element={<PortalDashboardPage />} />
        </Route>
      </Routes>,
      '/portal/to-chuyen-mon'
    );

    expect((await screen.findAllByText('Đang hoạt động')).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Tổ chuyên môn & Sinh hoạt').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Giáo viên bộ môn')).toBeInTheDocument();
    expect(screen.getByText('HĐ trải nghiệm, hướng nghiệp')).toBeInTheDocument();
    expect(screen.getByText('Tổ Toán')).toBeInTheDocument();
    expect(screen.queryByText('ACTIVE')).toBeNull();
    expect(screen.queryByText('HDTN_HN')).toBeNull();
  });

  it('prevents out-of-scope 403 on StudentTranscriptPage for pure GVBM and scopes GVCN to homeroom class (CL-V2-02)', async () => {
    const pureGvbm: Principal = {
      id: 501,
      username: 'demo_school_staff_0001',
      email: 'gvbm@thptphanvanhon.edu.vn',
      fullName: 'Đỗ Ngọc Anh',
      status: 'ACTIVE',
      mustChangePassword: false,
      grants: [{ roleId: 'gv_bomon', scopeType: 'SUBJECT', scopeId: 'TOAN' }],
      permissions: ['TRANSCRIPT_READ'],
    };
    vi.mocked(useAuth).mockReturnValue(makeAuthValue(pureGvbm));
    const studentsSpy = vi.spyOn(academicApi, 'students');
    const transcriptSpy = vi.spyOn(diemApi, 'getStudentTranscript');

    renderWithQuery(
      <Routes>
        <Route path="/portal/hoc-ba" element={<StudentTranscriptPage />} />
      </Routes>,
      '/portal/hoc-ba'
    );

    expect(
      await screen.findByText(/Phạm vi truy cập Học bạ Trung học phổ thông/i)
    ).toBeInTheDocument();
    expect(studentsSpy).not.toHaveBeenCalled();
    expect(transcriptSpy).not.toHaveBeenCalled();

    cleanup();

    // Now test GVCN who also teaches subject in class 225, while homeroom of class 228
    const gvcnPlusGvbm: Principal = {
      id: 502,
      username: 'gvcn_10a4',
      email: 'gvcn@thptphanvanhon.edu.vn',
      fullName: 'Nguyễn Thị Hoa',
      status: 'ACTIVE',
      mustChangePassword: false,
      grants: [
        { roleId: 'gv_chunhiem', scopeType: 'CLASS', scopeId: '228' },
        { roleId: 'gv_bomon', scopeType: 'SUBJECT', scopeId: 'TOAN' },
      ],
      permissions: ['TRANSCRIPT_READ'],
    };
    vi.mocked(useAuth).mockReturnValue(makeAuthValue(gvcnPlusGvbm));
    vi.spyOn(academicApi, 'years').mockResolvedValue([
      { id: 2, code: '2025-2026', name: '2025 - 2026', startDate: '2025-09-05', endDate: '2026-05-31', isCurrent: true },
    ] as never);
    vi.spyOn(academicApi, 'classes').mockResolvedValue({
      items: [
        { id: 225, name: '10A1', gradeLevel: 10, homeroomTeacherId: 999 },
        { id: 228, name: '10A4', gradeLevel: 10, homeroomTeacherId: 502 },
      ],
      data: [],
      meta: { page: 1, size: 100, totalElements: 2, totalPages: 1 },
    } as never);
    const gvcnStudentsSpy = vi.spyOn(academicApi, 'students').mockResolvedValue({
      items: [{ id: 7001, studentCode: 'HS7001', fullName: 'Lê Minh Khôi', className: '10A4' }],
      data: [],
      meta: { page: 1, size: 100, totalElements: 1, totalPages: 1 },
    } as never);
    const gvcnTranscriptSpy = vi.spyOn(diemApi, 'getStudentTranscript').mockResolvedValue({
      data: {
        student: { id: 7001, studentCode: 'HS7001', moetStudentId: null, fullName: 'Lê Minh Khôi', dateOfBirth: '2010-05-10' },
        years: [],
      },
    } as never);

    renderWithQuery(
      <Routes>
        <Route path="/portal/hoc-ba" element={<StudentTranscriptPage />} />
      </Routes>,
      '/portal/hoc-ba'
    );

    await waitFor(() => {
      expect(gvcnStudentsSpy).toHaveBeenCalledWith({
        academicYearId: 2,
        classId: 228,
        size: 100,
      });
      expect(gvcnTranscriptSpy).toHaveBeenCalledWith(7001, gvcnPlusGvbm);
    });
  });

  it('prevents out-of-scope 403 on GradesPage ?tab=conduct for pure GVBM (CL-V2-02)', async () => {
    const pureGvbm: Principal = {
      id: 501,
      username: 'demo_school_staff_0001',
      email: 'gvbm@thptphanvanhon.edu.vn',
      fullName: 'Đỗ Ngọc Anh',
      status: 'ACTIVE',
      mustChangePassword: false,
      grants: [
        { roleId: 'gv_bomon', scopeType: 'CLASS', scopeId: '225' },
        { roleId: 'gv_bomon', scopeType: 'SUBJECT', scopeId: 'TOAN' },
      ],
      permissions: [],
    };
    vi.mocked(useAuth).mockReturnValue(makeAuthValue(pureGvbm));
    vi.spyOn(academicApi, 'years').mockResolvedValue([
      { id: 2, code: '2025-2026', name: '2025 - 2026', startDate: '2025-09-05', endDate: '2026-05-31', isCurrent: true },
    ] as never);
    vi.spyOn(academicApi, 'terms').mockResolvedValue([
      { id: 4, academicYearId: 2, termNumber: 1, name: 'Học kỳ I', isCurrent: true },
    ] as never);
    vi.spyOn(academicApi, 'classes').mockResolvedValue({
      items: [
        { id: 225, name: '10A1', gradeLevel: 10, homeroomTeacherId: 999 },
        { id: 229, name: '10A5', gradeLevel: 10, homeroomTeacherId: 998 },
      ],
      data: [],
      meta: { page: 1, size: 100, totalElements: 2, totalPages: 1 },
    } as never);
    vi.spyOn(academicApi, 'assignments').mockResolvedValue([
      { id: 1, academicYearId: 2, termId: 4, classId: 229, className: '10A5', subjectId: 'TOAN', subjectName: 'Toán', teacherId: 501, teacherName: 'Đỗ Ngọc Anh' },
    ] as never);
    vi.spyOn(academicApi, 'subjects').mockResolvedValue([
      { id: 'TOAN', name: 'Toán', evaluationMode: 'SCORE' },
    ] as never);
    const conductSpy = vi.spyOn(diemApi, 'getClassResults');
    const gradebookSpy = vi.spyOn(diemApi, 'getGradebook').mockResolvedValue({
      data: {
        classId: 229,
        className: '10A5',
        subjectId: 'TOAN',
        subjectName: 'Toán',
        termId: 4,
        termName: 'Học kỳ I',
        termNumber: 1,
        evaluationMode: 'SCORE',
        status: 'OPEN',
        txCount: 4,
        version: 1,
        columns: [],
        students: [],
        permissions: { canInitialize: false, canEdit: true, canLock: false, canPublish: false, canUnlock: false, canRequestScoreChange: false },
      },
    } as never);

    renderWithQuery(
      <Routes>
        <Route path="/portal/so-diem" element={<GradesPage />} />
      </Routes>,
      '/portal/so-diem?tab=conduct'
    );

    await waitFor(() => {
      expect(gradebookSpy).toHaveBeenCalledWith(229, 'TOAN', 4, pureGvbm);
    });
    expect(conductSpy).not.toHaveBeenCalled();
  });
});
