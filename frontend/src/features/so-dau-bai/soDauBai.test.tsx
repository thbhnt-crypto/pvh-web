import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App as AntdApp } from 'antd';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { apiClient } from '@/api/client';
import { useAuth } from '@/context/useAuth';
import { ApiError } from '@/types/api';
import type { Principal } from '@/types/auth';
import { computeLessonLogAccess } from './access';
import { lessonLogApi } from './api';
import { LessonLogRoutes } from './LessonLogRoutes';
import { formatFriendlyLessonLogError } from './labels';
import {
  FIXTURE_ACADEMIC_YEARS,
  FIXTURE_ADMIN_USER,
  FIXTURE_ASSIGNMENTS_GVBM,
  FIXTURE_BGH_USER,
  FIXTURE_CLASSES,
  FIXTURE_CLASS_REGISTER_12A1,
  FIXTURE_GIAO_VU_USER,
  FIXTURE_GVBM_TOAN_USER,
  FIXTURE_GVCN_12A1_USER,
  FIXTURE_LESSON_STATS,
  FIXTURE_PPCT_TOAN_12,
  FIXTURE_STUDENTS_12A1,
  FIXTURE_STUDENT_USER,
  FIXTURE_TEACHERS,
  FIXTURE_TEACHING_SCHEDULE_ROWS,
  FIXTURE_TERMS,
  FIXTURE_TODAY_LESSONS_LOCKED,
  FIXTURE_TODAY_LESSONS_OPEN,
} from './fixtures';

vi.mock('@/context/useAuth', () => ({
  useAuth: vi.fn(),
}));

configure({ asyncUtilTimeout: 6000 });

function makeAuthContext(user: Principal | null) {
  const roleSet = new Set((user?.grants ?? []).map((g) => g.roleId));
  return {
    user,
    status: user ? ('authenticated' as const) : ('unauthenticated' as const),
    isLoading: false,
    isAuthenticated: Boolean(user),
    mustChangePassword: false,
    error: null,
    login: vi.fn(),
    logout: vi.fn(),
    refreshSession: vi.fn(),
    hasRole: (r: string) => roleSet.has(r),
    hasAnyRole: (roles: string[]) => roles.some((r) => roleSet.has(r)),
    hasPermission: (perm: string) => (user?.permissions ?? []).includes(perm),
    isAdmin: roleSet.has('admin'),
    isStaff: Boolean(user && !roleSet.has('student') && !roleSet.has('guardian')),
  };
}

function renderLessonLogApp(initialPath = '/portal/so-dau-bai') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AntdApp>
        <MemoryRouter initialEntries={[initialPath]}>
          <Routes>
            <Route path="/portal" element={<div>Trang bàn làm việc nội bộ</div>} />
            <Route path="/portal/so-dau-bai/*" element={<LessonLogRoutes />} />
          </Routes>
        </MemoryRouter>
      </AntdApp>
    </QueryClientProvider>
  );
}

function mockBaseAcademicCatalog() {
  vi.spyOn(lessonLogApi, 'getAcademicYears').mockResolvedValue(FIXTURE_ACADEMIC_YEARS);
  vi.spyOn(lessonLogApi, 'getTerms').mockResolvedValue(FIXTURE_TERMS);
  vi.spyOn(lessonLogApi, 'getClasses').mockResolvedValue(FIXTURE_CLASSES);
  vi.spyOn(lessonLogApi, 'getTeachers').mockResolvedValue(FIXTURE_TEACHERS);
  vi.spyOn(lessonLogApi, 'getAssignments').mockResolvedValue(FIXTURE_ASSIGNMENTS_GVBM);
  vi.spyOn(lessonLogApi, 'getClassStudents').mockResolvedValue(FIXTURE_STUDENTS_12A1);
}

describe('AGY-M8 Track A — Sổ đầu bài điện tử & Lịch báo giảng (SDB-01..SDB-05)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it(
    '1. Phân quyền theo vai trò: chặn lịch sự Học sinh & Admin kỹ thuật; hiển thị đúng tab theo GVBM và Giáo vụ/BGH',
    async () => {
      expect(computeLessonLogAccess(FIXTURE_STUDENT_USER).canAccessModule).toBe(false);
      expect(computeLessonLogAccess(FIXTURE_ADMIN_USER).canAccessModule).toBe(false);
      expect(computeLessonLogAccess(FIXTURE_GVBM_TOAN_USER).canRecordOwnPeriods).toBe(true);
      expect(computeLessonLogAccess(FIXTURE_GVBM_TOAN_USER).canViewStats).toBe(false);
      expect(computeLessonLogAccess(FIXTURE_GIAO_VU_USER).canApproveAndUnlockWeek).toBe(true);
      expect(computeLessonLogAccess(FIXTURE_BGH_USER).canViewStats).toBe(true);

      // Học sinh bị chặn lịch sự bằng Alert tiếng Việt, không lộ mã FORBIDDEN
      vi.mocked(useAuth).mockReturnValue(makeAuthContext(FIXTURE_STUDENT_USER));
      renderLessonLogApp();
      expect(
        await screen.findByText(/Không thuộc phạm vi truy cập Sổ đầu bài điện tử/i)
      ).toBeInTheDocument();
      expect(document.body.textContent).not.toContain('FORBIDDEN');
      fireEvent.click(screen.getByRole('button', { name: /Quay về Bàn làm việc/i }));
      expect(await screen.findByText('Trang bàn làm việc nội bộ')).toBeInTheDocument();
      cleanup();

      // Admin kỹ thuật đơn thuần cũng bị chặn lịch sự
      vi.mocked(useAuth).mockReturnValue(makeAuthContext(FIXTURE_ADMIN_USER));
      renderLessonLogApp();
      expect(
        await screen.findByText(/Không thuộc phạm vi truy cập Sổ đầu bài điện tử/i)
      ).toBeInTheDocument();
      cleanup();

      // GVBM thấy Tiết dạy hôm nay, Sổ đầu bài lớp, Lịch báo giảng tuần; KHÔNG thấy Duyệt tuần & Thống kê
      mockBaseAcademicCatalog();
      vi.spyOn(lessonLogApi, 'getMyLessons').mockResolvedValue(FIXTURE_TODAY_LESSONS_OPEN);
      vi.mocked(useAuth).mockReturnValue(makeAuthContext(FIXTURE_GVBM_TOAN_USER));
      renderLessonLogApp();
      expect(await screen.findByRole('tab', { name: 'Tiết dạy hôm nay' })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: 'Sổ đầu bài lớp' })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: 'Lịch báo giảng tuần' })).toBeInTheDocument();
      expect(screen.queryByRole('tab', { name: 'Duyệt tuần & Thống kê' })).toBeNull();
      cleanup();

      // Giáo vụ thấy tab Duyệt tuần & Thống kê và xử lý được yêu cầu mở khóa
      mockBaseAcademicCatalog();
      vi.spyOn(lessonLogApi, 'getStats').mockResolvedValue(FIXTURE_LESSON_STATS);
      const reviewSpy = vi.spyOn(lessonLogApi, 'reviewUnlockRequest').mockResolvedValue({
        ...FIXTURE_LESSON_STATS.unlockRequests[0],
        status: 'APPROVED',
      });
      vi.mocked(useAuth).mockReturnValue(makeAuthContext(FIXTURE_GIAO_VU_USER));
      renderLessonLogApp();
      expect(await screen.findByRole('tab', { name: 'Duyệt tuần & Thống kê' })).toBeInTheDocument();
      expect(await screen.findByText(/Bổ sung giấy xin phép nghỉ ốm/i)).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /Chấp thuận/i }));
      await waitFor(() => {
        expect(reviewSpy).toHaveBeenCalledWith(301, { decision: 'APPROVED' });
      });
    },
    20000
  );

  it(
    '2. GVBM mở "Tiết dạy hôm nay", chọn bài PPCT, đánh dấu HS vắng, chọn xếp loại A và bấm "Ký xác nhận" không lộ mã thô',
    async () => {
      mockBaseAcademicCatalog();
      vi.spyOn(lessonLogApi, 'getMyLessons').mockResolvedValue(FIXTURE_TODAY_LESSONS_OPEN);
      vi.spyOn(lessonLogApi, 'getPpctSuggestions').mockResolvedValue(FIXTURE_PPCT_TOAN_12);

      const saveSpy = vi.spyOn(lessonLogApi, 'saveLessonEntry').mockImplementation(async (payload) => ({
        ...FIXTURE_TODAY_LESSONS_OPEN[0],
        ppctNumber: payload.ppctNumber,
        lessonTitle: payload.lessonTitle,
        absentStudents: payload.absentStudents,
        presentCount: 42 - payload.absentStudents.length,
        comment: payload.comment,
        rating: payload.rating,
        signed: payload.sign,
        signedAt: '2026-11-28T07:45:00Z',
        signedByName: 'Đỗ Ngọc Anh',
      }));

      vi.mocked(useAuth).mockReturnValue(makeAuthContext(FIXTURE_GVBM_TOAN_USER));
      renderLessonLogApp();

      const recordBtn = await screen.findByText('Ghi & Ký sổ đầu bài');
      fireEvent.click(recordBtn);

      const dialog = await screen.findByRole('dialog');
      await waitFor(() => {
        expect(dialog.querySelector('.ant-select-loading')).toBeNull();
      });

      // Chọn nhanh bài dạy từ gợi ý PPCT môn Toán 12
      const ppctSelectBox = within(dialog)
        .getByTestId('ppct-suggestion-select')
        .querySelector('.ant-select-selector')!;
      fireEvent.mouseDown(ppctSelectBox);
      const ppctOption = await screen.findByText(/Tiết PPCT 35: Luyện tập khảo sát hàm số phân thức hữu tỉ/i);
      fireEvent.click(ppctOption);

      expect(within(dialog).getByLabelText('Tên bài dạy')).toHaveValue(
        'Luyện tập khảo sát hàm số phân thức hữu tỉ'
      );

      // Chọn học sinh vắng Trần Gia Huy và đổi sang Vắng không phép
      const absentSelectBox = within(dialog)
        .getByTestId('absent-students-select')
        .querySelector('.ant-select-selector')!;
      fireEvent.mouseDown(absentSelectBox);
      const studentOpt = await screen.findByText(/HS12002 — Trần Gia Huy/i);
      fireEvent.click(studentOpt);

      const unexcusedRadio = await within(dialog).findByLabelText('Vắng không phép');
      fireEvent.click(unexcusedRadio);

      // Nhập nhận xét & chọn xếp loại Loại A — Tốt
      fireEvent.change(within(dialog).getByLabelText('Nhận xét tiết học'), {
        target: { value: 'Lớp làm bài tập khảo sát hàm số nhanh và chính xác.' },
      });
      fireEvent.click(within(dialog).getByLabelText('Loại A — Tốt'));

      // Bấm Ký xác nhận
      fireEvent.click(within(dialog).getByText('Ký xác nhận'));

      await waitFor(() => {
        expect(saveSpy).toHaveBeenCalledTimes(1);
      });
      expect(saveSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          entryId: 7001,
          classId: 12,
          subjectId: 'TOAN',
          ppctNumber: 35,
          lessonTitle: 'Luyện tập khảo sát hàm số phân thức hữu tỉ',
          comment: 'Lớp làm bài tập khảo sát hàm số nhanh và chính xác.',
          rating: 'A',
          sign: true,
          absentStudents: [
            expect.objectContaining({
              studentId: 502,
              studentCode: 'HS12002',
              absenceType: 'UNEXCUSED',
            }),
          ],
        })
      );

      // Kiểm tra 100% không lộ mã enum thô ra giao diện
      const fullText = document.body.textContent ?? '';
      expect(fullText).not.toMatch(
        /\b(MORNING|AFTERNOON|REGULAR|SUBSTITUTE|MAKEUP|EXCUSED|UNEXCUSED|FORBIDDEN)\b/
      );
    },
    20000
  );

  it(
    '3. Tuần đã duyệt khóa (weekLocked = true) không cho ghi đè trực tiếp và cho phép gửi "Yêu cầu mở khóa tuần"',
    async () => {
      mockBaseAcademicCatalog();
      vi.spyOn(lessonLogApi, 'getMyLessons').mockResolvedValue(FIXTURE_TODAY_LESSONS_LOCKED);
      const unlockReqSpy = vi.spyOn(lessonLogApi, 'requestWeekUnlock').mockResolvedValue({
        id: 555,
        weekNumber: 12,
        classId: 12,
        className: '12A1',
        requesterId: 101,
        requesterName: 'Đỗ Ngọc Anh',
        reason: 'Cập nhật lại giấy phép nghỉ học của học sinh lớp 12A1',
        status: 'PENDING',
        createdAt: '2026-11-28T08:00:00Z',
      });

      vi.mocked(useAuth).mockReturnValue(makeAuthContext(FIXTURE_GVBM_TOAN_USER));
      renderLessonLogApp();

      const openLockedBtn = await screen.findByRole('button', { name: /Yêu cầu mở khóa tuần/i });
      fireEvent.click(openLockedBtn);

      const dialog = await screen.findByRole('dialog');
      expect(
        within(dialog).getByText(/Tuần học này đã được Giáo vụ \/ Ban Giám hiệu duyệt khóa sổ/i)
      ).toBeInTheDocument();

      // Nút Lưu nháp và Ký xác nhận bị ẩn hoàn toàn khi tuần đã khóa
      expect(within(dialog).queryByRole('button', { name: /Lưu nháp/i })).toBeNull();
      expect(within(dialog).queryByRole('button', { name: /Ký xác nhận/i })).toBeNull();
      expect(within(dialog).getByLabelText('Tên bài dạy')).toBeDisabled();

      fireEvent.change(within(dialog).getByLabelText('Lý do yêu cầu mở khóa tuần'), {
        target: { value: 'Cập nhật lại giấy phép nghỉ học của học sinh lớp 12A1' },
      });
      fireEvent.click(within(dialog).getByRole('button', { name: /Yêu cầu mở khóa tuần/i }));

      await waitFor(() => {
        expect(unlockReqSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            classId: 12,
            entryId: 7009,
            reason: 'Cập nhật lại giấy phép nghỉ học của học sinh lớp 12A1',
          })
        );
      });
    },
    20000
  );

  it(
    '4. Sổ đầu bài lớp dạng sổ giấy hiển thị nhãn tiếng Việt chuẩn và không cho GVCN sửa tiết môn của đồng nghiệp',
    async () => {
      mockBaseAcademicCatalog();
      vi.spyOn(lessonLogApi, 'getMyLessons').mockResolvedValue([]);
      vi.spyOn(lessonLogApi, 'getClassRegister').mockResolvedValue(FIXTURE_CLASS_REGISTER_12A1);

      vi.mocked(useAuth).mockReturnValue(makeAuthContext(FIXTURE_GVCN_12A1_USER));
      renderLessonLogApp('/portal/so-dau-bai?tab=class-register');

      const paperTable = await screen.findByTestId('class-lesson-paper-table');
      expect(within(paperTable).getByText('Loại A — Tốt')).toBeInTheDocument();
      expect(within(paperTable).getByText('Dạy thay')).toBeInTheDocument();
      expect(within(paperTable).getByText('Chưa ghi sổ')).toBeInTheDocument();

      // Dòng 8001 là môn Toán của thầy Đỗ Ngọc Anh -> GVCN Nguyễn Hồng Thảo chỉ xem, KHÔNG có nút Ghi / Ký
      const mathRow = within(paperTable).getByTestId('paper-row-8001');
      expect(within(mathRow).queryByRole('button', { name: /Ghi/i })).toBeNull();

      // Dòng 8003 là môn Vật lí dạy thay của thầy Lê Minh Tuấn -> GVCN cũng KHÔNG có nút Ghi / Ký
      const physicsSubRow = within(paperTable).getByTestId('paper-row-8003');
      expect(within(physicsSubRow).queryByRole('button', { name: /Ghi/i })).toBeNull();

      // Dòng 8002 là môn Ngữ văn của chính cô Nguyễn Hồng Thảo -> CÓ nút Ghi / Ký
      const litRow = within(paperTable).getByTestId('paper-row-8002');
      expect(within(litRow).getByRole('button', { name: /Ghi \/ Ký/i })).toBeInTheDocument();
    },
    20000
  );

  it(
    '5. Lịch báo giảng tuần kết xuất bản in A4 <iframe srcDoc> chuẩn trường thật và chống XSS 100%',
    async () => {
      mockBaseAcademicCatalog();
      vi.spyOn(lessonLogApi, 'getTeachingSchedule').mockResolvedValue(
        FIXTURE_TEACHING_SCHEDULE_ROWS
      );

      vi.mocked(useAuth).mockReturnValue(makeAuthContext(FIXTURE_GVBM_TOAN_USER));
      renderLessonLogApp('/portal/so-dau-bai/lich-bao-giang');

      expect(await screen.findByText('Dạy bù')).toBeInTheDocument();
      const printBtn = screen.getByRole('button', {
        name: /Xem bản in A4 \/ In lịch báo giảng/i,
      });
      fireEvent.click(printBtn);

      const iframe = (await screen.findByTitle('Bản in lịch báo giảng tuần')) as HTMLIFrameElement;
      const srcDoc = iframe.getAttribute('srcdoc') ?? '';
      expect(srcDoc).toContain('TRƯỜNG THPT PHAN VĂN HỚN — LỊCH BÁO GIẢNG TUẦN');
      expect(srcDoc).toContain('Đỗ Ngọc Anh');
      expect(srcDoc).toContain('@page { size: A4 landscape; margin: 12mm; }');
      expect(srcDoc).toContain('Tổ trưởng chuyên môn / Ban Giám hiệu');

      // Kiểm tra chống XSS tuyệt đối: thẻ <script> và onerror= bị escape thành thực thể HTML an toàn
      expect(srcDoc).not.toContain('<script>');
      expect(srcDoc).not.toContain('<img src=x');
      expect(srcDoc).toContain('&lt;script&gt;window.__xss=1&lt;/script&gt;');
    },
    20000
  );

  it(
    '6. Không fallback dữ liệu giả khi API lỗi: hiển thị thông báo tiếng Việt thân thiện kèm nút "Thử tải lại"',
    async () => {
      const friendly = formatFriendlyLessonLogError(
        new ApiError(403, 'FORBIDDEN: NOT_ASSIGNED_TEACHER', 'NOT_ASSIGNED_TEACHER')
      );
      expect(friendly).not.toContain('FORBIDDEN');
      expect(friendly).not.toContain('NOT_ASSIGNED_TEACHER');
      expect(friendly).toContain('phân công giảng dạy');

      mockBaseAcademicCatalog();
      vi.spyOn(apiClient, 'get').mockRejectedValueOnce(
        new ApiError(503, 'SERVICE_UNAVAILABLE: Backend busy')
      );

      vi.mocked(useAuth).mockReturnValue(makeAuthContext(FIXTURE_GVBM_TOAN_USER));
      renderLessonLogApp();

      expect(
        await screen.findByText(/Không thể tải danh sách tiết dạy của giáo viên/i)
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Thử tải lại/i })).toBeInTheDocument();
      expect(document.body.textContent).not.toContain('SERVICE_UNAVAILABLE');
    },
    20000
  );
});
