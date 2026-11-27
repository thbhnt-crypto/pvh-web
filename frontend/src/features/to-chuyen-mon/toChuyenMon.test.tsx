import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App as AntdApp } from 'antd';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { apiClient } from '@/api/client';
import { ApiError } from '@/types/api';
import type { Principal } from '@/types/auth';
import { useAuth } from '@/context/useAuth';
import { SubjectDepartmentPage } from './SubjectDepartmentPage';
import { DeptPlansPanel } from './DeptPlansPanel';

vi.mock('@/context/useAuth', () => ({
  useAuth: vi.fn(),
}));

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
    isStaff: true,
  });
}

function renderDeptPage(initialPath = '/portal/to-chuyen-mon') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <AntdApp>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[initialPath]}>
          <Routes>
            <Route path="/portal/to-chuyen-mon" element={<SubjectDepartmentPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </AntdApp>
  );
}

describe('SubjectDepartmentPage — Tổ chuyên môn (AGY-M4 Part B)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('prevents HEAD from self-approving own SUBMITTED plan while allowing approval of member plan (NV-05 & Claude rule #2)', async () => {
    const headViewer: Principal = {
      id: 101,
      username: 'to_truong_toan',
      email: 'head@demo.example.test',
      fullName: 'Nguyễn Văn Tổ Trưởng',
      status: 'ACTIVE',
      mustChangePassword: false,
      grants: [{ roleId: 'to_truong', scopeType: 'DEPARTMENT', scopeId: 'TO_TOAN' }],
      permissions: [],
    };
    mockViewer(headViewer);

    vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === '/departments') {
        return [{ id: 'TO_TOAN', code: 'TO_TOAN', name: 'Tổ Toán', type: 'SUBJECT', memberCount: 6 }];
      }
      if (path === '/academic/years') {
        return [{ id: 3, name: '2026–2027', startDate: '2026-09-01', endDate: '2027-05-31', isCurrent: true }];
      }
      if (path === '/academic/years/3/terms') {
        return [];
      }
      if (path === '/departments/TO_TOAN') {
        return {
          id: 'TO_TOAN',
          code: 'TO_TOAN',
          name: 'Tổ Toán',
          type: 'SUBJECT',
          description: 'Tổ chuyên môn Toán THPT',
          contactEmail: 'totoan@demo.example.test',
          contactPhone: '028123456',
          memberCount: 2,
          head: { userId: 101, fullName: 'Nguyễn Văn Tổ Trưởng' },
          deputies: [],
          members: [
            {
              userId: 101,
              staffCode: 'GV-0101',
              fullName: 'Nguyễn Văn Tổ Trưởng',
              email: 'head@demo.example.test',
              phone: null,
              position: 'TO_TRUONG',
              mainSubjectId: 'TOAN',
              mainSubjectName: 'Toán',
              roleInDept: 'HEAD',
            },
            {
              userId: 103,
              staffCode: 'GV-0103',
              fullName: 'Lê Văn Giáo Viên',
              email: 'gv@demo.example.test',
              phone: null,
              position: 'GIAO_VIEN',
              mainSubjectId: 'TOAN',
              mainSubjectName: 'Toán',
              roleInDept: 'MEMBER',
            },
          ],
          permissions: {
            canEditInfo: true,
            canManageMembers: false,
            canCreatePlan: true,
            canReviewPlanAsHead: true,
            canReviewPlanAsVp: false,
            canManageMeetings: true,
          },
        };
      }
      if (path === '/departments/TO_TOAN/plans') {
        return [
          {
            id: 1,
            version: 1,
            departmentId: 'TO_TOAN',
            departmentName: 'Tổ Toán',
            academicYearId: 3,
            academicYearName: '2026–2027',
            planType: 'TEACHING',
            period: 'YEAR',
            periodValue: '2026-2027',
            title: 'Kế hoạch do Tổ trưởng tự soạn',
            content: 'Nội dung',
            fileId: null,
            status: 'SUBMITTED',
            authorId: 101,
            authorName: 'Nguyễn Văn Tổ Trưởng',
            headReviewerId: null,
            headReviewerName: null,
            headReviewedAt: null,
            reviewerId: null,
            reviewerName: null,
            reviewedAt: null,
            reviewNotes: null,
            progressPercent: 25,
            createdAt: '2026-09-05T07:00:00Z',
            updatedAt: '2026-09-05T07:00:00Z',
          },
          {
            id: 2,
            version: 1,
            departmentId: 'TO_TOAN',
            departmentName: 'Tổ Toán',
            academicYearId: 3,
            academicYearName: '2026–2027',
            planType: 'TEACHING',
            period: 'MONTH',
            periodValue: '2026-10',
            title: 'Kế hoạch tháng 10 của GV bộ môn',
            content: 'Nội dung tháng 10',
            fileId: null,
            status: 'SUBMITTED',
            authorId: 103,
            authorName: 'Lê Văn Giáo Viên',
            headReviewerId: null,
            headReviewerName: null,
            headReviewedAt: null,
            reviewerId: null,
            reviewerName: null,
            reviewedAt: null,
            reviewNotes: null,
            progressPercent: 40,
            createdAt: '2026-10-01T07:00:00Z',
            updatedAt: '2026-10-01T07:00:00Z',
          },
        ];
      }
      return [];
    });

    const reviewSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      id: 2,
      version: 2,
      status: 'APPROVED_BY_HEAD',
    });

    render(
      <AntdApp>
        <QueryClientProvider
          client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
        >
          <DeptPlansPanel
            deptId="TO_TOAN"
            academicYearId={3}
            permissions={{
              canEditInfo: true,
              canManageMembers: false,
              canCreatePlan: true,
              canReviewPlanAsHead: true,
              canReviewPlanAsVp: false,
              canManageMeetings: true,
            }}
          />
        </QueryClientProvider>
      </AntdApp>
    );

    expect(
      await screen.findByText('Kế hoạch do Tổ trưởng tự soạn', {}, { timeout: 5000 })
    ).toBeInTheDocument();
    expect(screen.getByText('Kế hoạch tháng 10 của GV bộ môn')).toBeInTheDocument();

    // Chỉ có đúng 1 nút "Tổ trưởng duyệt" (của kế hoạch GV, không có ở kế hoạch do chính HEAD soạn)
    const headApproveBtns = screen.getAllByRole('button', { name: /Tổ trưởng duyệt/i });
    expect(headApproveBtns).toHaveLength(1);
    expect(screen.getByText('Chờ Tổ phó / BGH')).toBeInTheDocument();

    fireEvent.click(headApproveBtns[0]);
    const notesBox = await screen.findByLabelText('Ý kiến nhận xét phê duyệt', {}, { timeout: 5000 });
    fireEvent.change(notesBox, { target: { value: 'Đồng ý thông qua cấp Tổ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận phê duyệt' }));

    await waitFor(
      () => {
        expect(reviewSpy).toHaveBeenCalledWith('/departments/TO_TOAN/plans/2/review', {
          version: 1,
          action: 'APPROVE_HEAD',
          reviewNotes: 'Đồng ý thông qua cấp Tổ',
        });
      },
      { timeout: 5000 }
    );
  }, 15000);

  it('displays honest 403 error alert when accessing out-of-scope department (PQ-03)', async () => {
    const headViewer: Principal = {
      id: 101,
      username: 'to_truong_toan',
      email: 'head@demo.example.test',
      fullName: 'Nguyễn Văn Tổ Trưởng',
      status: 'ACTIVE',
      mustChangePassword: false,
      grants: [{ roleId: 'to_truong', scopeType: 'DEPARTMENT', scopeId: 'TO_TOAN' }],
      permissions: [],
    };
    mockViewer(headViewer);

    vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === '/departments') {
        return [{ id: 'TO_TOAN', code: 'TO_TOAN', name: 'Tổ Toán', type: 'SUBJECT', memberCount: 6 }];
      }
      if (path === '/departments/TO_VAN') {
        throw new ApiError(403, 'Bạn chỉ được phép truy cập Tổ chuyên môn của mình.');
      }
      return [];
    });

    renderDeptPage('/portal/to-chuyen-mon?deptId=TO_VAN');
    expect(
      await screen.findByText(/Bạn chỉ được phép truy cập Tổ chuyên môn của mình/i)
    ).toBeInTheDocument();
  });
});
