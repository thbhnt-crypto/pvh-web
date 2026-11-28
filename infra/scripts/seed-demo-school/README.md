# Dữ liệu trường thật mô phỏng (demo-school M2 + M3 + M4 + M5)

Chạy trên PostgreSQL cục bộ với Python 3.12, Java 21+, `psql` và thư viện chuẩn. Lệnh seed yêu cầu profile `demo`, tên database `thptphanvanhon_codex` hoặc hậu tố `_demo`, Flyway **V35** thành công và hai tài khoản demo gốc (`admin`, `student`) làm dấu xác nhận. Script chỉ tạo dữ liệu giả lập trong namespace `demo_school_*` / `DS-*` (cộng bộ câu hỏi học thuật `VNHSGE` và danh mục thư viện mở `V33`). Mỗi lần ghi chạy nguyên tử trong một giao dịch PostgreSQL, có khóa advisory ngăn hai lượt chạy đồng thời.

## Quy mô dữ liệu
- **Người & lớp (M2):** 504 HS đang học + 336 HS đã tốt nghiệp, 252 tài khoản phụ huynh (`VERIFIED`), 52 cán bộ/giáo viên (1 Hiệu trưởng, 2 Phó hiệu trưởng, 8 tổ chuyên môn đủ Tổ trưởng/Tổ phó, 7 nhân viên), 3 năm học (`2024–2025`, `2025–2026`, `2026–2027`), 12 lớp/năm (`10A1–12A4`), 4 tổ hợp môn CT 2018 (`DS-KHTN-1..2`, `DS-KHXH-1..2`), 16 phòng học/chức năng.
- **Điểm TT22, cụm chuyên đề theo tổ hợp, chuyên cần, học bạ & thời khóa biểu (M3 + Phần H + QC đợt 4):**
  - Dòng điểm chuẩn Thông tư 22/2021/TT-BGDĐT: môn nhận xét giữ đúng `02` cột ĐGtx/HK (Điều 6 khoản 2 điểm a); môn tính điểm có `2/3/4` ĐĐGtx theo số tiết, cộng thêm `01` cột ĐĐGtx cụm chuyên đề (`CĐ`) cho đúng **3 môn cấu hình của từng tổ hợp** trong `subject_combination_study_topics` (`DS-KHTN-1/2`: `TOAN–LY–HOA`; `DS-KHXH-1`: `VAN–DIA–GDCD`; `DS-KHXH-2`: `VAN–SU–DIA`).
  - Hai năm cũ (`2024–2025`, `2025–2026`) hoàn chỉnh cả năm, ~3% bài định kỳ vắng (phần lớn thi bù L2), kết quả HK/năm tính trực tiếp bằng `Tt22Calculator`, học bạ đã ký (`SIGNED`).
  - Năm hiện tại (`2026–2027`) phản ánh đúng thời điểm `28/11/2026` đang học giữa HK1: sổ điểm HK1 `OPEN`, đã nhập 1–2 cột TX và GK (một phần đã công bố), chưa có điểm CK HK1, chưa có HK2, chưa có kết quả tổng kết/ký học bạ; chuyên cần ghi tới `28/11/2026`; TKB HK1 & HK2 `2026–2027` (`696` tiết, có 3 tiết `CHUYEN_DE`/tuần) sinh bằng `TimetableSolver` (0 vi phạm cứng).
- **Tổ chuyên môn, khen thưởng/kỷ luật & Thư viện số + sách giấy (M4):**
  - **Tổ chuyên môn (`V32`):** 64 kế hoạch năm/tháng cho 8 tổ đủ 5 trạng thái, 24 buổi họp chuyên môn có biên bản & 126 lượt điểm danh.
  - **Khen thưởng / kỷ luật (`V31`):** Khen thưởng tự động khớp kết quả HS Xuất sắc / HS Giỏi và khen thưởng phong trào/đề xuất, kèm 18 bản ghi kỷ luật (`ACTIVE`, `REVOKED` có lý do thu hồi, `PROPOSED`).
  - **Thư viện số (`V33`) & sách giấy (`V34`):** **190** sách mở GDL, **219** SGK lớp 10–12, **8** học liệu OpenStax, **600** lượt mượn sách số, **480** bản ghi tiến độ đọc; **300** đầu sách giấy (**1.000** bản), **562** thẻ thư viện, **48** yêu cầu mượn và **420** lượt mượn sách giấy.
- **Ngân hàng đề & ôn tập trực tuyến (`V35`, M5):**
  - Tự động nạp idempotent **17.054** câu hỏi chuẩn `VNHSGE` (9 môn lớp 12, giữ nguyên `source_ref` và stream trực tiếp ảnh minh họa từ thư mục dataset ngoài repo, không phình bảng `stored_files`) + **80** câu hỏi giáo viên phân loại mức độ `NB/TH/VD/VDC` đủ 4 dạng (`MCQ`, `TRUE_FALSE_4`, `SHORT_ANSWER`, `ESSAY`).
  - **32** đề ôn tập/thi thử (`DS-EXAM-001..032`) trải đều các tổ chuyên môn đủ trạng thái `DRAFT`, `SHARED`, `APPROVED` (trong đó `DS-EXAM-001` có **40 câu** giao cho khối 12 để đo hiệu năng thống kê `< 2s`), cùng **1.512** lượt làm bài của 168 học sinh khối 12 mô phỏng theo năng lực học tập (có cả bài tự luận đã chấm `GRADED` và đang chờ chấm `SUBMITTED`), tách biệt 100% khỏi bảng `scores` chính thức.

## Mật khẩu demo chung (`DEMO_SCHOOL_PASSWORD`)
- Mặc định tất cả tài khoản `demo_school_*` dùng mật khẩu demo chung từ biến môi trường `DEMO_SCHOOL_PASSWORD` (mặc định `Demo@2026` nếu không đặt biến này), băm `BCrypt(cost=12)`. Hash BCrypt không đưa vào tổng kiểm `DL-13`.

## Cách chạy

```powershell
. .\infra\scripts\native-env.ps1
Import-NativeEnv (Resolve-Path .\.env).Path
$env:SPRING_PROFILES_ACTIVE = 'demo'
py -3.12 -I infra/scripts/seed-demo-school/seed_demo_school.py --reset
py -3.12 -I infra/scripts/seed-demo-school/seed_demo_school.py --verify
```

`--verify` kiểm tra toàn bộ tiêu chí `DL-01..18` và xuất SHA-256 chuẩn hóa theo khóa nghiệp vụ cho **51** tập bảng.
