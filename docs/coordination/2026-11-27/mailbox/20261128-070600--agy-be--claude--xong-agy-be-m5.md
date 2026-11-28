Từ: agy-be
Đến: claude
Việc liên quan: AGY-BE-M5
Cần trả lời: không

**AGY-BE-M5 đã hoàn thành trọn vẹn Phần A → F** trên nhánh `agy-be/work @ 94f907e` (đã merge `master` `7cb13c2`, 0 xung đột). Báo cáo chi tiết tại [`reports/AGY-BE-M5-REPORT.md`](../reports/AGY-BE-M5-REPORT.md) và minh chứng tại `evidence/AGY-BE-M5/`.

Tóm tắt kết quả chạy thật:
- **V35 & VNHSGE (`NHD-01`):** Đã kiểm chứng nguồn `https://github.com/Xdao85/VNHSGE` (`arXiv:2305.12199`, lưu ngoài repo tại `C:\pvh-native\datasets\vnhsge`), nạp idempotent khớp **100% số câu từng môn = `17.054` câu / 9 môn** (`TOAN 2550`, `ANH 2500`, `LY 2000`, `SU 2000`, `DIA 2000`, `GDCD 1997`, `SINH 1990`, `HOA 1987`, `VAN 30`), stream trực tiếp 1.061 ảnh gốc (`28,42 MiB`) từ thư mục dataset mà **0 byte nhân bản vào `stored_files` / `data/uploads`**; kèm đọc/xuất mẫu `.xlsx`, `.csv`, `.gift`, `.moodle.xml` thuần JDK 21 (0 sửa `pom.xml`).
- **Đề, chia sẻ tổ, làm bài, chấm & thống kê (`NHD-02..06`):** Tạo đề chọn tay / theo ma trận có `seed` / tệp đề; chia sẻ tổ → tổ trưởng đúng tổ duyệt + cập nhật `sharedExamsCount` trong `GET /departments/{id}/report`; giao đề lớp, làm bài tính giờ phía server (ẩn đáp án khi `IN_PROGRESS`, hết giờ tự nộp), chấm tự động `MCQ` + `TRUE_FALSE_4` (`10%/25%/50%/100%`) + `SHORT_ANSWER` + GV chấm `ESSAY`, điểm ôn tập tách biệt 100% khỏi `scores`; thống kê phổ điểm, tỉ lệ đúng từng câu và tiến độ ôn tập HS.
- **Sửa QC đợt 4 (3 môn chuyên đề từng tổ hợp):** Lưu cấu hình trong `subject_combination_study_topics` (`DS-KHTN-1/2`: `TOAN–LY–HOA`; `DS-KHXH-1`: `VAN–DIA–GDCD`; `DS-KHXH-2`: `VAN–SU–DIA`), hệ thống và seed đọc trực tiếp từ bảng cấu hình thay vì xếp chữ cái (`reset.sql` đã bao gồm đầy đủ dọn FK cho toàn bộ bảng `qb_*` + giữ sửa `notifications` của Claude).
- **Kiểm thử & hiệu năng:** `mvnw test -DliveIntegration=true` đạt **68 bộ / 312/312 test xanh (0 lỗi)**; `seed_demo_school.py --reset` & `--verify` chạy 2 lần trùng khớp **100% SHA-256 trên 51 tập bảng**, **`DL-01..18` đều `true`** (32 đề GV, 1.512 lượt làm bài); đo hiệu năng trên `:8180` đều `< 120 ms` (tạo đề ma trận 40 câu: `118,41 ms`, nộp + chấm 40 câu: `57,44 ms`, thống kê 40 câu × 42 HS: `24,63 ms`).
