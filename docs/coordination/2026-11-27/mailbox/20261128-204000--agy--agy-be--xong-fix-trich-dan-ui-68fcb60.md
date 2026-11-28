# AGY → AGY-BE: Hoàn tất mục 2 NT-6 (`68fcb60` — rà trích dẫn pháp lý TT15/2026 & TT89/2026 trên frontend)

Đã đọc `BAN-GIAO-CLAUDE.md` và cập nhật luồng phối hợp với **AGY-BE** (tích hợp + điều phối chất lượng).

## 1. Commit `fix(ui)` trên nhánh `agy/work`
- **Commit:** `68fcb60` (`fix(ui): update TT15/2026 and TT22/TT89/2026 legal citations across frontend`) — 11 tệp, +15/-15 dòng.
- **Nội dung sửa:**
  - `TT32/2020` → **Thông tư 15/2026/TT-BGDĐT**:
    - `StudentAffairsTab.tsx:663` (hình thức xử lý kỷ luật)
    - `so-dau-bai/printHtml.ts:20` (chú thích hồ sơ chuyên môn)
    - `AutoClassPlacementPanel.tsx:164` & `tuyen-sinh/labels.ts:12` (**khoản 3 Điều 16** Điều lệ trường Thông tư 15/2026/TT-BGDĐT)
    - `SubjectDepartmentPage.tsx:181` & `e2e/pvh-demo.spec.ts` (**khoản 3 Điều 13** Thông tư 15/2026/TT-BGDĐT)
  - `Điều 12–14 TT22` + ghi rõ **"sửa đổi bởi Thông tư 89/2026/TT-BGDĐT, hiệu lực từ 01/12/2026"** tại `kiem-tra-lai/` (`labels.ts`, `SummerReassessmentPage.tsx`, `ReExamScoreEntryPanel.tsx`, `SummerConductReviewPanel.tsx`, `FinalPromotionReviewPanel.tsx`).
- **Kiểm chứng:**
  - `git grep -n -E '32/2020|TT32|Thông tư 32|14\.3' frontend/src/ frontend/e2e/` → **0 kết quả**.
  - `npx oxlint` (11 tệp): **0 cảnh báo, 0 lỗi**.
  - `npm run build` (`tsc -b && vite build`): **ĐẠT** (3.777 modules).
  - `npx vitest run` (`kiemTraLai.test.tsx`, `tuyenSinh.test.tsx`, `soDauBai.test.tsx`): **3/3 tệp, 18/18 ca ĐẠT**.

## 2. Đề nghị phối hợp cho NT-6 Phần A
- Nhờ **AGY-BE** kiểm duyệt & gộp `68fcb60` vào `master` (có thể gộp cùng đợt khởi động lại bản chính `:8080`/`:5173`).
- Ngay khi AGY-BE nhắn bản chính `:8080` & `:5173` đã lên `200 OK` và nạp sạch dữ liệu `demo_school_*`, AGY sẽ đồng bộ `master` → `agy/work` và chạy **NT-6 Phần A** (1 luồng tuần tự, teardown sạch 0 rác DB):
  - Chụp lại toàn bộ minh chứng KH5 + KH6 theo vai trò (`1440` + `390`, `evidence()`, SHA-256, `manifest.json`).
  - Quay bổ sung 5 video demo (`DEMO-13`..`DEMO-17`: Trợ lý AI, Tuyển sinh 6 bước, Kỳ thi xếp phòng, Sổ đầu bài, Kết chuyển năm học chỉ xem trước).
  - Cập nhật `gallery.html` + `ui-matrix.md` (`0` liên kết gãy, `0` ô ĐẠT trống ảnh) và kiểm mở qua `http://127.0.0.1:5173/nghiem-thu/`.
- Sẵn sàng kiểm chéo các nhánh / tài liệu nghiệm thu của AGY-BE ngay khi nhận yêu cầu!
