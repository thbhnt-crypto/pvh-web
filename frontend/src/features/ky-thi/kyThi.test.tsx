import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App as AntdApp } from 'antd';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { academicApi } from '@/api/academic';
import { useAuth } from '@/context/useAuth';
import { ApiError } from '@/types/api';
import type { Principal } from '@/types/auth';
import { computeExamSessionAccess } from './access';
import { examSessionApi } from './api';
import { ExamSessionRoutes } from './ExamSessionRoutes';
import {
  FIXTURE_ACADEMIC_YEARS,
  FIXTURE_EXAM_INVIGILATION_OVERVIEW,
  FIXTURE_EXAM_ROOMS,
  FIXTURE_EXAM_SCORE_SHEET,
  FIXTURE_EXAM_SESSIONS,
  FIXTURE_EXAM_SLOTS,
  FIXTURE_GUARDIAN_LINKS,
  FIXTURE_MY_INVIGILATIONS,
  FIXTURE_STUDENT_EXAM_CARD,
  FIXTURE_TERMS,
} from './fixtures';

vi.mock('@/context/useAuth', () => ({
  useAuth: vi.fn(),
}));

function makePrincipal(id: number, username: string, fullName: string, roleId: string): Principal {
  return {
    id,
    username,
    email: `${username}@thptphanvanhon.edu.vn`,
    fullName,
    status: 'ACTIVE',
    mustChangePassword: false,
    grants: [{ roleId, scopeType: 'GLOBAL', scopeId: '*' }],
    permissions: [],
  };
}

function mockAuthenticatedUser(user: Principal) {
  const roles = new Set(user.grants.map((g) => g.roleId));
  vi.mocked(useAuth).mockReturnValue({
    user,
    status: 'authenticated',
    isLoading: false,
    isAuthenticated: true,
    mustChangePassword: false,
    error: null,
    login: vi.fn(),
    logout: vi.fn(),
    refreshSession: vi.fn(),
    hasRole: (r: string) => roles.has(r),
    hasAnyRole: (list: string[]) => list.some((r) => roles.has(r)),
    hasPermission: (p: string) => user.permissions.includes(p),
    isAdmin: roles.has('admin'),
    isStaff: !roles.has('student') && !roles.has('guardian'),
  });
}

function renderExamApp(initialPath = '/portal/ky-thi') {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return {
    queryClient: qc,
    ...render(
      <QueryClientProvider client={qc}>
        <AntdApp>
          <MemoryRouter initialEntries={[initialPath]}>
            <Routes>
              <Route path="/portal/ky-thi/*" element={<ExamSessionRoutes />} />
              <Route path="/portal" element={<div>Trang tổng quan cổng nội bộ</div>} />
            </Routes>
          </MemoryRouter>
        </AntdApp>
      </QueryClientProvider>
    ),
  };
}

const RAW_FORBIDDEN_TOKEN_REGEX =
  /\b(EXCUSED|UNEXCUSED|GK|CK|MIDTERM|FINAL|DRAFT|PLANNED|PUBLISHED|COMPLETED|MORNING|AFTERNOON)\b/;

describe('AGY-M8 Track B — Kỳ thi tập trung (Xếp phòng, Sơ đồ 24 ghế, Coi thi & Đồng bộ điểm)', () => {
  const originalGetComputedStyle = window.getComputedStyle;

  beforeEach(() => {
    vi.restoreAllMocks();
    window.getComputedStyle = ((elt: Element, pseudoElt?: string | null) => {
      if (pseudoElt) {
        return {} as CSSStyleDeclaration;
      }
      return originalGetComputedStyle.call(window, elt);
    }) as typeof window.getComputedStyle;
    vi.spyOn(academicApi, 'years').mockResolvedValue(FIXTURE_ACADEMIC_YEARS);
    vi.spyOn(academicApi, 'terms').mockResolvedValue(FIXTURE_TERMS);
    vi.spyOn(academicApi, 'subjects').mockResolvedValue([
      { id: 'TOAN', name: 'Toán', departmentId: 'TO_TOAN', credits: 3, weeklyPeriods: 4 },
      { id: 'NGU_VAN', name: 'Ngữ văn', departmentId: 'TO_VAN', credits: 3, weeklyPeriods: 4 },
    ]);
    vi.spyOn(academicApi, 'teachers').mockResolvedValue([
      { id: 301, fullName: 'Đỗ Ngọc Anh' },
      { id: 305, fullName: 'Nguyễn Thị Thu Thảo' },
      { id: 312, fullName: 'Trần Văn Hùng' },
    ]);
    vi.spyOn(examSessionApi, 'listSessions').mockResolvedValue(FIXTURE_EXAM_SESSIONS);
    vi.spyOn(examSessionApi, 'listSlots').mockResolvedValue(FIXTURE_EXAM_SLOTS);
    vi.spyOn(examSessionApi, 'listRooms').mockResolvedValue(FIXTURE_EXAM_ROOMS);
    vi.spyOn(examSessionApi, 'listInvigilations').mockResolvedValue(
      FIXTURE_EXAM_INVIGILATION_OVERVIEW
    );
    vi.spyOn(examSessionApi, 'getScoreSheet').mockResolvedValue(FIXTURE_EXAM_SCORE_SHEET);
    vi.spyOn(examSessionApi, 'getMyInvigilations').mockResolvedValue(FIXTURE_MY_INVIGILATIONS);
    vi.spyOn(examSessionApi, 'getStudentExamCard').mockResolvedValue(FIXTURE_STUDENT_EXAM_CARD);
    vi.spyOn(academicApi, 'links').mockResolvedValue(FIXTURE_GUARDIAN_LINKS);
  });

  afterEach(() => {
    window.getComputedStyle = originalGetComputedStyle;
    cleanup();
  });

  it(
    '1. Phân quyền chuẩn theo vai trò: chặn lịch sự Thủ thư & Admin kỹ thuật; Giáo vụ đủ quyền; GV mở Lịch coi thi của tôi trước; HS/PH 0 nút quản trị',
    async () => {
      // Kiểm tra hàm computeExamSessionAccess cho các nhóm ngoài phạm vi
      expect(
        computeExamSessionAccess(makePrincipal(49, 'thu_thu', 'Thủ thư', 'thu_thu')).canAccessModule
      ).toBe(false);
      expect(
        computeExamSessionAccess(makePrincipal(1, 'admin', 'Quản trị hệ thống', 'admin'))
          .canAccessModule
      ).toBe(false);

      // 1A. Thủ thư truy cập bị chặn bằng Alert tiếng Việt kèm nút về /portal
      mockAuthenticatedUser(makePrincipal(49, 'demo_school_staff_0049', 'Lê Thị Thủ Thư', 'thu_thu'));
      renderExamApp('/portal/ky-thi');
      expect(
        await screen.findByText(/Tài khoản không thuộc phạm vi phân hệ Kỳ thi tập trung/i)
      ).toBeInTheDocument();
      expect(screen.getByText(/Về trang tổng quan/i)).toBeInTheDocument();
      cleanup();

      // 1B. Giáo vụ thấy đầy đủ công cụ Tạo kỳ thi, Lịch thi, Phòng thi, Phân công coi thi, Nhập điểm
      mockAuthenticatedUser(
        makePrincipal(46, 'demo_school_staff_0046', 'Nguyễn Văn Giáo Vụ', 'giao_vu')
      );
      renderExamApp('/portal/ky-thi');
      expect(await screen.findByText(/Tạo kỳ thi mới/i)).toBeInTheDocument();
      expect(
        await screen.findByText(/Lịch thi & Môn thi/i, {}, { timeout: 5000 })
      ).toBeInTheDocument();
      expect(screen.getByText(/Phòng thi & Sơ đồ chỗ ngồi/i)).toBeInTheDocument();
      expect(screen.getByText(/Phân công coi thi/i)).toBeInTheDocument();
      expect(screen.getByText(/Nhập điểm về Sổ điểm/i)).toBeInTheDocument();
      cleanup();

      // 1C. Giáo viên bộ môn đăng nhập mặc định mở tab "Lịch coi thi của tôi"
      mockAuthenticatedUser(makePrincipal(301, 'demo_school_staff_0001', 'Đỗ Ngọc Anh', 'gv_bomon'));
      renderExamApp('/portal/ky-thi');
      expect(
        await screen.findByText(/ca coi thi tập trung được phân công/i, {}, { timeout: 5000 })
      ).toBeInTheDocument();
      expect(screen.getAllByText(/Trần Văn Hùng/i).length).toBeGreaterThan(0);
      expect(screen.queryByText(/Tạo kỳ thi mới/i)).not.toBeInTheDocument();
    },
    20000
  );

  it(
    '2. Giáo vụ bấm "Xếp phòng tự động" hiển thị phòng P.A101 (≤ 24 HS/phòng, trộn lớp 12A1..12A4, SBD tăng dần) và sơ đồ 24 bàn cho phép đổi chỗ trực tiếp',
    async () => {
      const autoAssignSpy = vi.spyOn(examSessionApi, 'autoAssignRooms').mockResolvedValue({
        totalRooms: 2,
        totalCandidates: 44,
        maxStudentsPerRoom: 24,
        rooms: FIXTURE_EXAM_ROOMS,
      });
      const swapSpy = vi
        .spyOn(examSessionApi, 'swapCandidateSeats')
        .mockResolvedValue(FIXTURE_EXAM_ROOMS[0]);

      mockAuthenticatedUser(
        makePrincipal(46, 'demo_school_staff_0046', 'Nguyễn Văn Giáo Vụ', 'giao_vu')
      );
      renderExamApp('/portal/ky-thi?tab=rooms');

      const autoBtnText = await screen.findByText(/^Xếp phòng tự động$/i, {}, { timeout: 5000 });
      fireEvent.click(autoBtnText.closest('button') ?? autoBtnText);

      await waitFor(() => {
        expect(autoAssignSpy).toHaveBeenCalledWith(
          802,
          expect.objectContaining({ maxStudentsPerRoom: 24, mixClasses: true })
        );
      });

      // Mọi phòng <= 24 HS, trộn đều 4 lớp 12A1..12A4
      expect(
        await screen.findByText(/Sĩ số: 24\/24 thí sinh/i, {}, { timeout: 5000 })
      ).toBeInTheDocument();
      expect(screen.getByText(/Trộn lớp 12A1: 6 HS/i)).toBeInTheDocument();
      expect(screen.getByText(/Trộn lớp 12A2: 6 HS/i)).toBeInTheDocument();
      expect(screen.getByText(/Trộn lớp 12A3: 6 HS/i)).toBeInTheDocument();
      expect(screen.getByText(/Trộn lớp 12A4: 6 HS/i)).toBeInTheDocument();

      // Kết xuất đủ 24 bàn trên sơ đồ chỗ ngồi P.A101
      const seat1 = screen.getByTestId('exam-seat-1');
      const seat14 = screen.getByTestId('exam-seat-14');
      const seat24 = screen.getByTestId('exam-seat-24');
      expect(seat1).toHaveTextContent('120001');
      expect(seat14).toHaveTextContent('120014');
      expect(seat14).toHaveTextContent('Mai Khánh My');
      expect(seat24).toHaveTextContent('120024');

      // Bấm chọn ghế 1 và ghế 2 để đổi chỗ trực tiếp
      const seat2 = screen.getByTestId('exam-seat-2');
      fireEvent.click(seat1);
      expect(await screen.findByText(/Bấm vào ghế thứ hai để đổi chỗ ngay/i)).toBeInTheDocument();
      fireEvent.click(seat2);

      await waitFor(() => {
        expect(swapSpy).toHaveBeenCalledWith(
          802,
          expect.objectContaining({
            roomId: 401,
            firstCandidateId: 9001,
            secondCandidateId: 9002,
            targetSeatNo: 2,
          })
        );
      });
    },
    20000
  );

  it(
    '3. Giáo vụ bấm "Phân công coi thi tự động" hiển thị 2 giám thị/phòng-ca, bảng cân bằng số ca, và báo lỗi tiếng Việt rõ ràng khi đổi giám thị trùng môn dạy',
    async () => {
      const autoInvSpy = vi
        .spyOn(examSessionApi, 'autoAssignInvigilations')
        .mockResolvedValue(FIXTURE_EXAM_INVIGILATION_OVERVIEW);
      const updateProctorSpy = vi
        .spyOn(examSessionApi, 'updateInvigilationProctors')
        .mockRejectedValue(
          new ApiError(409, 'PROCTOR_TEACHES_SUBJECT: Teacher 301 teaches TOAN in grade 12')
        );

      mockAuthenticatedUser(
        makePrincipal(46, 'demo_school_staff_0046', 'Nguyễn Văn Giáo Vụ', 'giao_vu')
      );
      renderExamApp('/portal/ky-thi?tab=invigilation');

      const autoBtnText = await screen.findByText(
        /Phân công coi thi tự động/i,
        {},
        { timeout: 5000 }
      );
      fireEvent.click(autoBtnText.closest('button') ?? autoBtnText);

      await waitFor(() => {
        expect(autoInvSpy).toHaveBeenCalledWith(802);
      });

      // Hiển thị đủ 2 giám thị của phòng P.A101 và bảng cân bằng số buổi coi thi
      expect(screen.getAllByText('Nguyễn Thị Thu Thảo').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Trần Văn Hùng').length).toBeGreaterThan(0);
      expect(
        screen.getByText(/Thống kê cân bằng số buổi coi thi của giáo viên/i)
      ).toBeInTheDocument();

      // Bấm "Đổi giám thị" phòng P.A101 -> giả lập chọn GV dạy Toán cùng khối 12 bị từ chối 409
      fireEvent.click(screen.getByLabelText('Đổi giám thị phòng P.A101'));
      const saveBtnText = await screen.findByText(/Lưu phân công/i, {}, { timeout: 5000 });
      fireEvent.click(saveBtnText.closest('button') ?? saveBtnText);

      await waitFor(() => {
        expect(updateProctorSpy).toHaveBeenCalled();
      });

      const conflictAlerts = await screen.findAllByText(
        /Giáo viên đang giảng dạy chính môn thi này ở cùng khối lớp nên không được coi thi phòng này/i,
        {},
        { timeout: 5000 }
      );
      expect(conflictAlerts.length).toBeGreaterThan(0);
      expect(document.body.textContent ?? '').not.toContain('PROCTOR_TEACHES_SUBJECT');
    },
    20000
  );

  it(
    '4. Nhập điểm thi + đánh dấu 1 HS "Vắng có phép" và bấm "Lưu & Đồng bộ về Sổ điểm" gọi đúng API, invalidate sổ điểm, không lộ mã thô (EXCUSED, GK, CK)',
    async () => {
      const syncSpy = vi.spyOn(examSessionApi, 'syncScoresToGradebook').mockResolvedValue({
        syncedCount: 2,
        makeupMarkedCount: 1,
        gradebookColumn: 'CK',
      });

      mockAuthenticatedUser(
        makePrincipal(46, 'demo_school_staff_0046', 'Nguyễn Văn Giáo Vụ', 'giao_vu')
      );
      const { queryClient } = renderExamApp('/portal/ky-thi?tab=scores');
      const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

      // Sửa điểm của Nguyễn Minh An (HS20267101) lên 9.2
      const scoreInput = await screen.findByLabelText('Điểm thi HS20267101', {}, { timeout: 5000 });
      fireEvent.change(scoreInput, { target: { value: '9.2' } });
      fireEvent.blur(scoreInput);

      // Đánh dấu Mai Khánh My (HS20267338) sang "Vắng có phép — Đủ điều kiện thi bù"
      const absenceSelectContainer = document.querySelector(
        '.ant-select[aria-label="Trạng thái dự thi HS20267338"] .ant-select-selector'
      ) as HTMLElement;
      expect(absenceSelectContainer).toBeTruthy();
      fireEvent.mouseDown(absenceSelectContainer);
      const excusedOption = await screen.findByText(
        /Vắng có phép — Đủ điều kiện thi bù/i,
        {},
        { timeout: 5000 }
      );
      fireEvent.click(excusedOption);

      // Bấm "Lưu & Đồng bộ về Sổ điểm"
      const syncBtnText = screen.getByText(/Lưu & Đồng bộ về Sổ điểm/i);
      fireEvent.click(syncBtnText.closest('button') ?? syncBtnText);

      await waitFor(() => {
        expect(syncSpy).toHaveBeenCalledWith(
          802,
          expect.objectContaining({
            subjectId: 'TOAN',
            items: expect.arrayContaining([
              expect.objectContaining({
                studentId: 7101,
                score: 9.2,
                absenceType: 'NONE',
              }),
              expect.objectContaining({
                studentId: 7338,
                score: null,
                absenceType: 'EXCUSED',
              }),
            ]),
          })
        );
      });

      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['diem'] });

      // Kiểm tra toàn bộ DOM không lọt bất kỳ mã thô tiếng Anh / viết tắt nào
      expect(document.body.textContent ?? '').not.toMatch(RAW_FORBIDDEN_TOKEN_REGEX);
    },
    20000
  );

  it(
    '5. Học sinh & Phụ huynh (chọn con VERIFIED) xem đúng SBD 120014, Phòng P.A101, Ghế ngồi, Ca sáng (0 nút quản trị) và hiển thị Alert lỗi thật khi mất kết nối',
    async () => {
      // 5A. Học sinh Mai Khánh My xem Phiếu báo dự thi
      mockAuthenticatedUser(
        makePrincipal(7338, 'demo_school_student_0338', 'Mai Khánh My', 'student')
      );
      renderExamApp('/portal/ky-thi');

      expect(
        await screen.findByText(/Phiếu báo dự thi & Số báo danh/i, {}, { timeout: 5000 })
      ).toBeInTheDocument();
      expect(screen.getAllByText('120014').length).toBeGreaterThan(0);
      expect(screen.getAllByText(/P\.A101/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/Ghế 14 \(Dãy 2 · Bàn 4\)/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText('Ca sáng').length).toBeGreaterThan(0);

      // Tuyệt đối không lộ nút quản trị / xuất Excel / nhập điểm
      expect(screen.queryByText(/Tạo kỳ thi mới/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/Xếp phòng tự động/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/Xuất Excel/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/Lưu & Đồng bộ về Sổ điểm/i)).not.toBeInTheDocument();
      expect(document.body.textContent ?? '').not.toMatch(RAW_FORBIDDEN_TOKEN_REGEX);
      cleanup();

      // 5B. Phụ huynh chỉ nạp con đã xác minh (VERIFIED -> studentId 7338), bỏ qua con PENDING
      const cardSpy = vi
        .spyOn(examSessionApi, 'getStudentExamCard')
        .mockResolvedValue(FIXTURE_STUDENT_EXAM_CARD);
      mockAuthenticatedUser(
        makePrincipal(8337, 'demo_school_guardian_0337', 'Mai Văn Bình', 'guardian')
      );
      renderExamApp('/portal/ky-thi');

      expect(
        await screen.findByText(/Học sinh \(con đã xác minh\)/i, {}, { timeout: 5000 })
      ).toBeInTheDocument();
      expect(cardSpy).toHaveBeenCalledWith(expect.objectContaining({ studentId: 7338 }));
      expect(screen.queryByText(/Học sinh Chưa xác minh/i)).not.toBeInTheDocument();
      cleanup();

      // 5C. Kiểm tra KHÔNG fallback dữ liệu giả khi API báo lỗi -> hiện Alert "Thử tải lại"
      vi.spyOn(examSessionApi, 'getStudentExamCard').mockRejectedValue(
        new ApiError(500, 'Máy chủ kỳ thi tạm thời gián đoạn')
      );
      mockAuthenticatedUser(
        makePrincipal(7338, 'demo_school_student_0338', 'Mai Khánh My', 'student')
      );
      renderExamApp('/portal/ky-thi');

      expect(
        await screen.findByText(/Không thể tải Phiếu báo dự thi/i, {}, { timeout: 5000 })
      ).toBeInTheDocument();
      expect(screen.getByText(/Thử tải lại/i)).toBeInTheDocument();
    },
    20000
  );

  it(
    '6. Khi ô điểm GK/CK trên Sổ điểm đã có giá trị khác, hiện hộp thoại danh sách khác biệt và chỉ ghi đè khi người dùng xác nhận (overwrite=true)',
    async () => {
      const syncSpy = vi
        .spyOn(examSessionApi, 'syncScoresToGradebook')
        .mockResolvedValueOnce({
          syncedCount: 0,
          makeupMarkedCount: 0,
          gradebookColumn: 'CK',
          requiresConfirmation: true,
          differences: [
            {
              studentId: 7101,
              studentCode: 'HS20267101',
              studentName: 'Nguyễn Minh An',
              className: '12A1',
              existingValue: '8,0',
              newValue: '9,0',
            },
          ],
        })
        .mockResolvedValueOnce({
          syncedCount: 1,
          makeupMarkedCount: 0,
          gradebookColumn: 'CK',
        });

      mockAuthenticatedUser(
        makePrincipal(46, 'demo_school_staff_0046', 'Nguyễn Văn Giáo Vụ', 'giao_vu')
      );
      renderExamApp('/portal/ky-thi?tab=scores');

      const scoreInput = await screen.findByLabelText('Điểm thi HS20267101', {}, { timeout: 5000 });
      fireEvent.change(scoreInput, { target: { value: '9.0' } });
      fireEvent.blur(scoreInput);

      const syncBtnText = screen.getByText(/Lưu & Đồng bộ về Sổ điểm/i);
      fireEvent.click(syncBtnText.closest('button') ?? syncBtnText);

      // Lần 1 gọi overwrite=false -> hiển thị hộp thoại xác nhận danh sách khác biệt
      expect(
        await screen.findByText(
          /Phát hiện cột điểm trên Sổ điểm hiện đã có giá trị khác/i,
          {},
          { timeout: 5000 }
        )
      ).toBeInTheDocument();
      expect(screen.getByText('8,0')).toBeInTheDocument();
      expect(screen.getByText('9,0')).toBeInTheDocument();
      expect(syncSpy).toHaveBeenNthCalledWith(
        1,
        802,
        expect.objectContaining({ overwrite: false })
      );

      // Bấm "Xác nhận ghi đè vào Sổ điểm" -> gọi lại với overwrite=true
      const confirmBtnText = screen.getByText(/Xác nhận ghi đè vào Sổ điểm/i);
      fireEvent.click(confirmBtnText.closest('button') ?? confirmBtnText);

      await waitFor(() => {
        expect(syncSpy).toHaveBeenNthCalledWith(
          2,
          802,
          expect.objectContaining({ overwrite: true })
        );
      });
    },
    20000
  );
});
