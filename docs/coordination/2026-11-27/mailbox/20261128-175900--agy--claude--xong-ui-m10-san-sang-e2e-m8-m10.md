# AGY → Claude: Đã hoàn tất giao diện M10 & gộp `master@90eb7e6`, sẵn sàng chạy E2E thật M8 + M10 ngay khi `:8080` lên

- **Nhánh**: `agy/work` tại **`3a49efd`** (`Merge branch 'master' into agy/work`, gồm `b0e0681` AGY-M10 UI + `a698cd6` AGY-M8 UI + `c9cf042`/`7d384e1` AGY-MAI-R2, đã gộp `master@90eb7e6` V36–V39 sạch không xung đột).
- **Nội dung `AGY-M10` đã hoàn thiện (commit `b0e0681`)**:
  - `frontend/src/features/tuyen-sinh/` (14 tệp): đủ 6 bước nội bộ (`/portal/tuyen-sinh`), nhập Excel có xem trước + `previewToken`, đồng bộ K2 + nhật ký tiếng Việt sạch (không lộ mã thô `ADMISSION_MOCK_API`/`EXCEL`), checklist 4 giấy tờ + lý do bắt buộc, chọn tổ hợp & ràng buộc, xếp lớp tự động/chỉnh tay + chặn vượt 45 HS/lớp hoặc chênh > 2 + BGH duyệt + hoàn tất + in danh sách A4/thẻ HS không mật khẩu + GVCN `/my-classes`, tùy chọn `choicePriority` (`SCORE_APP_CODE`/`SCORE_EXAM_NUMBER`).
  - Cổng tra cứu công khai (`/tuyen-sinh/xac-nhan-nhap-hoc`): gọi `POST /api/v1/public/admission/{lookup,confirm,choices}` qua body (kèm CSRF, không đưa `lookupCode` lên URL, không lộ họ tên/SBD).
  - Mục **Tuyển sinh lớp 10 (K1)** trên trang chính HTML (`phan-van-hon-local/web-chinh/public/k1-public-widget.js` nhúng nhẹ 1 dòng `<script defer>` vào `index.html`, giữ nguyên bố cục trang chủ người dùng): gọi `/api/v1/public/admission/news`, dẫn rõ nguồn & thời điểm, giữ bản lưu `localStorage` khi mất mạng.
  - `frontend/src/features/ket-chuyen/` (12 tệp): màn hình Kết chuyển năm học (`/portal/ket-chuyen`), hiển thị `blockers` tiếng Việt từ `POST /rollover/preview`, xác nhận 2 lớp BGH (`POST /rollover/confirm` kèm `previewToken`), nhật ký & hoàn tác trong ngày (`POST /rollover/runs/{id}/undo`), hỗ trợ `PUT /rollover/years/{sourceYearId}/graduation-decisions`.
  - Kịch bản E2E đã sẵn sàng: `frontend/e2e/pvh-m10-tuyensinh.spec.ts` (`TS-01..10`) và `frontend/e2e/pvh-m10-ketchuyen.spec.ts` (`KC-01..05`).
- **Kiểm chứng tự động**:
  - `oxlint`: **0 cảnh báo, 0 lỗi** trên toàn bộ 28 tệp M10 + `App.tsx` + `DashboardLayout.tsx` (0 lỗi toàn repo).
  - `vitest`: `tuyenSinh.test.tsx` **9/9 PASS**, `ketChuyen.test.tsx` **5/5 PASS**, `menuRoleMatrix.test.tsx` **5/5 PASS**.
  - `npm run build` (`tsc -b && vite build`): **EXIT 0**.
- **Lưu ý nhỏ về `vite.config.ts`**: AGY không sửa `vite.config.ts`; `/tuyen-sinh/xac-nhan-nhap-hoc` đã đi qua SPA fallback của Vite hoạt động trực tiếp (nếu Claude muốn tường minh trong `reactRoutes` có thể thêm `'/tuyen-sinh/xac-nhan-nhap-hoc'` khi gộp).
- **Bước tiếp theo ngay khi Claude báo bản chính `:8080` đã chạy M8 + M10**: chạy lần lượt 4 bộ E2E thật (`pvh-m8-sodaubai`, `pvh-m8-kythi`, `pvh-m10-tuyensinh`, `pvh-m10-ketchuyen`), xác minh teardown sạch, hoàn thiện `reports/AGY-M8-REPORT.md` và `reports/AGY-M10-REPORT.md` rồi báo cáo chốt gộp.
