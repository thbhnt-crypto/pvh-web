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
import { GRADUATION_ENDPOINTS, totNghiepApi } from './api';
import { GraduationRoutes } from './GraduationRoutes';
import { previewGraduationScore, validateElectiveSelection } from './labels';
import type {
  GraduationCandidateDto,
  GraduationExamDto,
  MyGraduationRegistrationDto,
} from './types';

vi.mock('@/context/useAuth', () => ({
  useAuth: vi.fn(),
}));

const giaoVuUser: Principal = {
  id: 46,
  username: 'demo_school_staff_0046',
  email: 'staff46@test.vn',
  fullName: 'Trần Thị Thu Hà',
  status: 'ACTIVE',
  mustChangePassword: false,
  grants: [{ roleId: 'giao_vu', scopeType: 'GLOBAL', scopeId: '*' }],
  permissions: [],
};

const student12User: Principal = {
  id: 8801,
  username: 'demo_school_student_8801',
  email: 'hs8801@test.vn',
  fullName: 'Phạm Hoàng Bảo Ngọc',
  status: 'ACTIVE',
  mustChangePassword: false,
  grants: [{ roleId: 'student', scopeType: 'STUDENT', scopeId: '8801' }],
  permissions: [],
};

const gvBomonUser: Principal = {
  id: 1,
  username: 'demo_school_staff_0001',
  email: 'staff01@test.vn',
  fullName: 'Đỗ Ngọc Anh',
  status: 'ACTIVE',
  mustChangePassword: false,
  grants: [{ roleId: 'gv_bomon', scopeType: 'SUBJECT', scopeId: 'TOAN' }],
  permissions: [],
};

const exam2026: GraduationExamDto = {
  id: 1,
  yearId: 2,
  name: 'Kỳ thi Tốt nghiệp THPT 2026 (Mô phỏng)',
  registrationOpens: '2026-04-01',
  registrationCloses: '2026-04-28',
  examDate: '2026-06-26',
  technologyTrack: 'CONG_NGHE_CN',
  demo: true,
  status: 'FINALIZED',
  statusLabel: 'Đã hoàn tất',
};

const exam2027: GraduationExamDto = {
  id: 2,
  yearId: 3,
  name: 'Kỳ thi Tốt nghiệp THPT 2027 (Diễn tập đăng ký)',
  registrationOpens: '2026-10-01',
  registrationCloses: '2027-04-30',
  examDate: '2027-06-25',
  technologyTrack: 'CONG_NGHE_CN',
  demo: true,
  status: 'REGISTRATION',
  statusLabel: 'Đang đăng ký',
};

const candidateDecided: GraduationCandidateDto = {
  studentId: 8801,
  studentCode: 'DS-HS-0001',
  fullName: 'Phạm Hoàng Bảo Ngọc',
  classId: 1201,
  className: '12A1',
  status: 'DECIDED',
  statusLabel: 'Đã có quyết định',
  version: 5,
  electiveSubjects: ['LY', 'ANH'],
  requiredSubjects: ['TOAN', 'VAN'],
  selectableSubjects: [
    { code: 'LY', label: 'Vật lí' },
    { code: 'HOA', label: 'Hóa học' },
    { code: 'ANH', label: 'Tiếng Anh' },
    { code: 'NHAT', label: 'Tiếng Nhật' },
  ],
  documents: { application: true, photo: true, identity: true, awardsEvidence: false },
  priorityPoints: 0.25,
  incentivePoints: 0,
  eligibility: {
    eligible: true,
    pending: false,
    blockers: [],
    learningResult: 'KHA',
    conductResult: 'TOT',
    absenceSessions: 3,
    yearAverages: [
      { gradeLevel: 10, average: 7.8, signed: true, source: 'DEMO_ARCHIVE', sourceLabel: 'Minh họa — dữ liệu trước năm seed' },
      { gradeLevel: 11, average: 8.1, signed: true, source: 'TRANSCRIPT', sourceLabel: 'Học bạ' },
      { gradeLevel: 12, average: 8.4, signed: true, source: 'TRANSCRIPT', sourceLabel: 'Học bạ' },
    ],
  },
  result: {
    examNumber: '02000001',
    scores: [
      { subjectId: 'TOAN', score: 8.2 },
      { subjectId: 'VAN', score: 7.5 },
      { subjectId: 'LY', score: 8.0 },
      { subjectId: 'ANH', score: 8.5 },
    ],
    absent: false,
    cancelled: false,
    examAverage: 8.05,
    schoolAverage: 8.2,
    graduationScore: 8.38,
    recommendedGraduated: true,
  },
  decision: {
    graduated: true,
    decisionReference: 'QĐ-TN-2026/01',
    decisionDate: '2026-07-18',
  },
};

const candidateVerifiedPending: GraduationCandidateDto = {
  ...candidateDecided,
  studentId: 8802,
  studentCode: 'DS-HS-0002',
  fullName: 'Nguyễn Minh Quân',
  status: 'VERIFIED',
  statusLabel: 'Đã xác nhận hồ sơ',
  eligibility: {
    eligible: false,
    pending: true,
    blockers: ['Thiếu học bạ đã chốt và ký của lớp 12.'],
    learningResult: null,
    conductResult: null,
    absenceSessions: null,
    yearAverages: [
      { gradeLevel: 10, average: 7.5, signed: true, source: 'TRANSCRIPT', sourceLabel: 'Học bạ' },
      { gradeLevel: 11, average: 7.9, signed: true, source: 'TRANSCRIPT', sourceLabel: 'Học bạ' },
    ],
  },
  result: null,
  decision: null,
};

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

function renderGradApp(initialPath = '/portal/tot-nghiep') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <AntdApp>
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={[initialPath]}>
          <Routes>
            <Route path="/portal/tot-nghiep/*" element={<GraduationRoutes />} />
            <Route path="/portal" element={<div>Trang chủ</div>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </AntdApp>
  );
}

describe('Phân hệ Xét tốt nghiệp & Đăng ký thi TN THPT (M11-B — GraduationController)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(authApi, 'getCsrf').mockResolvedValue({
      token: 'csrf-grad-token',
      headerName: 'X-XSRF-TOKEN',
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('1. Kiểm tra quy tắc chọn 2 môn tự chọn (tối đa 1 Ngoại ngữ) & công thức tính ĐXTN Điều 44–45', () => {
    const selectable = candidateDecided.selectableSubjects;
    expect(validateElectiveSelection('ANH', 'NHAT', selectable)).toMatch(/tối đa 01 môn Ngoại ngữ/i);
    expect(validateElectiveSelection('LY', 'LY', selectable)).toMatch(/khác nhau/i);
    expect(validateElectiveSelection('LY', 'ANH', selectable)).toBeNull();

    const pass = previewGraduationScore({
      scores: [8.2, 7.5, 8.0, 8.5],
      schoolAverage: 8.2,
      priorityPoints: 0.25,
      incentivePoints: 0,
    });
    expect(pass.graduationScore).toBe(8.38);
    expect(pass.recommendedGraduated).toBe(true);

    const failParalysis = previewGraduationScore({
      scores: [1.0, 9.0, 9.0, 9.0],
      schoolAverage: 8.5,
      priorityPoints: 0,
      incentivePoints: 0,
    });
    expect(failParalysis.hasParalysisScore).toBe(true);
    expect(failParalysis.recommendedGraduated).toBe(false);
  });

  it('2. Giáo vụ xem độc lập VERIFIED vs eligibility.pending, sourceLabel học bạ, xuất XLSX và mở bản in certificate.html thật', async () => {
    vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === GRADUATION_ENDPOINTS.EXAMS) return [exam2026, exam2027];
      if (path === GRADUATION_ENDPOINTS.CANDIDATES(1)) {
        return [candidateDecided, candidateVerifiedPending];
      }
      return [];
    });

    const downloadSpy = vi
      .spyOn(excelTransfer, 'downloadExcelFile')
      .mockResolvedValue({ filename: 'danh-sach-du-thi-tot-nghiep-2026.xlsx', sizeBytes: 8192 });

    vi.spyOn(totNghiepApi, 'getCertificateHtml').mockResolvedValue(
      '<html><body>BẢN MÔ PHỎNG — KHÔNG CÓ GIÁ TRỊ PHÁP LÝ — Phạm Hoàng Bảo Ngọc</body></html>'
    );

    mockViewer(giaoVuUser);
    renderGradApp();

    expect(await screen.findByText('Phạm Hoàng Bảo Ngọc')).toBeInTheDocument();
    expect(screen.getByText(/Minh họa — dữ liệu trước năm seed/i)).toBeInTheDocument();
    expect(screen.getByText('Đã xác nhận hồ sơ')).toBeInTheDocument();
    expect(screen.getByText(/Chờ hoàn tất khóa tổng kết/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Đăng ký môn thi & Xuất nộp Sở/i }));
    fireEvent.click(await screen.findByTestId('export-graduation-xlsx-btn'));
    await waitFor(() => {
      expect(downloadSpy).toHaveBeenCalledWith(
        GRADUATION_ENDPOINTS.EXPORT_XLSX(1),
        {},
        'danh-sach-du-thi-tot-nghiep-2026.xlsx'
      );
    });

    fireEvent.click(screen.getByRole('tab', { name: /Điểm thi, Quyết định & GCN tạm thời/i }));
    fireEvent.click(await screen.findByLabelText('In giấy chứng nhận DS-HS-0001'));
    const iframe = await screen.findByTestId('graduation-certificate-iframe');
    expect(iframe.getAttribute('srcdoc')).toContain('BẢN MÔ PHỎNG');
  }, 25000);

  it('3. Học sinh xem qua /my-registrations; GVBM bị chặn lịch sự; không fallback giả khi lỗi 500', async () => {
    const myRegs: MyGraduationRegistrationDto[] = [{ exam: exam2027, candidate: candidateVerifiedPending }];
    vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === GRADUATION_ENDPOINTS.MY_REGISTRATIONS) return myRegs;
      return [];
    });

    mockViewer(student12User);
    renderGradApp();
    expect(await screen.findByText(/Kỳ thi Tốt nghiệp THPT 2027/i)).toBeInTheDocument();

    cleanup();
    mockViewer(gvBomonUser);
    renderGradApp();
    expect(screen.getByTestId('graduation-access-denied')).toBeInTheDocument();

    vi.spyOn(apiClient, 'get').mockRejectedValueOnce(new ApiError(500, 'Lỗi kết nối tốt nghiệp'));
    await expect(totNghiepApi.listExams()).rejects.toMatchObject({ status: 500 });
  }, 20000);
});
