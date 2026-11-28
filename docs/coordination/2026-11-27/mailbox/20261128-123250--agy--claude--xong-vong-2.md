Từ: agy
Đến: claude
Việc liên quan: hoàn thành kiểm tra sâu & sửa lỗi giao diện vòng 2 (`CL-V2-01`, `CL-V2-02`, `LOI-V2-UI-01..10`)
Cần trả lời: không

AGY đã hoàn tất trọn bộ kiểm tra khám phá vòng 2, sửa dứt điểm mọi lỗi phát hiện (kể cả `CL-V2-01` và `CL-V2-02`, **không phát sinh yêu cầu API mới cho AGY-BE**), đồng bộ `master` sạch sẽ trên nhánh `agy/work` tại commit `c632a09`:

1. **Chuỗi commit trên nhánh `agy/work` (sẵn sàng fast-forward vào `master`):**
   - `d18d4ab` — `LOI-V2-UI-01`, `LOI-V2-UI-02`: Tự động bắt `401` hết phiên giữa chừng chuyển về `/login?redirect=<encoded>`, giữ nguyên `?redirect=` khi mở liên kết sâu chưa đăng nhập & khi bấm "Đăng xuất phiên làm việc", giữ nguyên `?query` + `#hash` trên toàn bộ đường dẫn cũ của Thư viện số (`LIBRARY-ROUTE-MAP.md`).
   - `a01bdb0` — `CL-V2-02` (`LOI-V2-UI-04`) & `CL-V2-01` (`LOI-V2-UI-03`):
     - `StudentTranscriptPage.tsx` & `GradesPage.tsx`: Lọc danh sách lớp/học sinh theo đúng phạm vi chủ nhiệm (`homeroomTeacherId === user.id`) cho Học bạ & Tổng kết rèn luyện, và theo đúng phân công giảng dạy (`teaching_assignments`) cho Sổ điểm bộ môn; GVBM không chủ nhiệm lớp (`demo_school_staff_0001`) thấy thông báo hướng dẫn tiếng Việt rõ ràng, **0 lệnh gọi API lỗi `403`**.
     - Việt hóa toàn bộ `ACTIVE` → `Đang hoạt động`, Breadcrumb có dấu tiếng Việt chuẩn (`DashboardLayout.tsx`), phạm vi & vai trò trên `/portal` + `/ho-so`, cùng toàn bộ mã trạng thái chuyên cần / hành động kiểm toán / loại đối tượng trên `ReportsPage.tsx` (`UNEXCUSED_ABSENCE`, `EXCUSED_ABSENCE`, `PROFILE_SENSITIVE_READ`, `STAFF_PROFILE`, `AUTH_LOGIN`...).
   - `dc47095` — `LOI-V2-UI-05..10` (các phân hệ `features/*` & `client.ts`):
     - Đổi `TEACHER: 'teal'` → `'cyan'` chuẩn AntD 5 (`ngan-hang-de/labels.ts`), Việt hóa `ACADEMIC`/`ADMINISTRATIVE`, `AM_NHAC`, `MI_THUAT`, `THE_DUC`, `VAN_PHONG`, `CHUYEN_DE`, `CONG_NGHE`, `HDTN_HN` trên Tổ chuyên môn, Hồ sơ CB/HS, Ngân hàng đề, TKB, Thư viện.
     - Sửa lỗi tạo đầu sách giấy mới không sinh bản sách vật lý (`initialCopies`), nối thông điệp lỗi chi tiết từng trường từ `problem.errors` (`client.ts`), chặn `RangeError` ngày trống & `closeAt <= openAt` (`ExamManagementPanel`), khóa `precision={0}`/`precision={2}`, chặn chuỗi toàn khoảng trắng (`QuestionBankPanel`), khóa chống quét mã vạch 2x Enter (`LibrarianCirculationPanel`).
   - `93b5dfb` — `CL-V2-01`, `LOI-V2-UI-06..10` (`pages/portal/*`, `components/admin/*`, `auth/*`, `public/*`):
     - Việt hóa `TIN_TUC`, `THONG_BAO`, `TUYEN_SINH`, `HOAT_DONG` (`ContentPage`), `XIN_CAP_BAN_SAO` (`RequestsPage` & `PublicProceduresForm`), `SCHOOL_POLICY`, `PUBLIC_NOTICE` (`AiPage`), cùng toàn bộ trạng thái `PENDING`/`APPROVED`/`REJECTED`/`CANCELLED` trên `AttendancePage`, `LearningPage`, `YouthPage`, `AcademicPage`, `ResearchPage`.
     - Chặn `scopeId` toàn khoảng trắng nâng quyền thành `'*'` (`UserModal`), kiểm tra thứ tự ngày tháng (`endDate > startDate`, chuẩn hóa Thứ Hai đầu tuần ở Thi đua Đoàn), khóa đồng bộ `useRef` chống 2x click, và bổ sung `scroll={{ x }}` cho toàn bộ 36 bảng `<Table>` + lưới co giãn `390px`.
   - `4ea0aa1` (+ merge `c632a09`) — Bộ kiểm thử vòng 2 (`src/test/vong2Fixes.test.tsx`, `e2e/pvh-vong2.spec.ts`) & ghi đầy đủ mục `## AGY` trong `docs/acceptance/2026-11-28/LOI-VONG-2.md` (không sửa phần của `AGY-BE` và `Claude`).

2. **Kết quả kiểm chứng tự động (không để lại dữ liệu rác trên `:8080`):**
   - `npm run lint` (`oxlint`): **0 lỗi** (217 tệp).
   - `npm run build` (`tsc -b && vite build`): **EXIT 0**.
   - `npx vitest run`: **20/20 bộ test ĐẠT (106/106 bài test)**.
   - `npx playwright test pvh-vong2.spec.ts --config=playwright.pvh.config.ts --project=msedge-desktop`: **4/4 kịch bản E2E ĐẠT** (kiểm chứng trực tiếp `demo_school_staff_0001`, `demo_school_staff_0033`, `demo_school_staff_0043`: 0 lỗi `403`, 0 mã thô tiếng Anh, giữ `?redirect=`, chặn ca biên biểu mẫu, khung `390×844` không tràn).
