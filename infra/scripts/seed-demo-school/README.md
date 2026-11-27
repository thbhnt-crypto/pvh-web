# Dữ liệu trường thật mô phỏng (demo-school M2 + M3 + M4)

Chạy trên PostgreSQL cục bộ với Python 3.12, Java 21+, `psql` và thư viện chuẩn. Lệnh seed yêu cầu profile `demo`, tên database `thptphanvanhon_codex` hoặc hậu tố `_demo`, Flyway **V34** thành công và hai tài khoản demo gốc (`admin`, `student`) làm dấu xác nhận. Script chỉ tạo dữ liệu giả lập trong namespace `demo_school_*` / `DS-*`. Mỗi lần ghi chạy nguyên tử trong một giao dịch PostgreSQL, có khóa advisory ngăn hai lượt chạy đồng thời.

## Quy mô dữ liệu
- **Người & lớp (M2):** 504 HS đang học + 336 HS đã tốt nghiệp, 252 tài khoản phụ huynh (`VERIFIED`), 52 cán bộ/giáo viên (1 Hiệu trưởng, 2 Phó hiệu trưởng, 8 tổ chuyên môn đủ Tổ trưởng/Tổ phó, 7 nhân viên), 3 năm học (`2024–2025`, `2025–2026`, `2026–2027`), 12 lớp/năm (`10A1–12A4`), 4 tổ hợp môn CT 2018 (`DS-KHTN-1..2`, `DS-KHXH-1..2`), 16 phòng học/chức năng.
- **Điểm TT22, chuyên cần, học bạ & thời khóa biểu (M3 + Phần H):**
  - `142.558` dòng điểm chuẩn Thông tư 22/2021/TT-BGDĐT: môn nhận xét giữ đúng `02` cột ĐGtx/HK (Điều 6 khoản 2 điểm a); môn tính điểm có `2/3/4` ĐĐGtx theo số tiết, cộng thêm `01` cột ĐĐGtx cụm chuyên đề (`CĐ`) cho 3 môn thuộc tổ hợp lựa chọn (Điều 6 khoản 3 & Điều 7 khoản 1; không tạo sổ/dòng học bạ `CHUYEN_DE` riêng).
  - Hai năm cũ (`2024–2025`, `2025–2026`) hoàn chỉnh cả năm, ~3% bài định kỳ vắng (phần lớn thi bù L2), kết quả HK/năm tính trực tiếp bằng `Tt22Calculator`, học bạ đã ký (`SIGNED`).
  - Năm hiện tại (`2026–2027`) phản ánh đúng thời điểm `28/11/2026` đang học giữa HK1: sổ điểm HK1 `OPEN`, đã nhập 1–2 cột TX và GK (một phần đã công bố), chưa có điểm CK HK1, chưa có HK2, chưa có kết quả tổng kết/ký học bạ; chuyên cần ghi tới `28/11/2026`; TKB HK1 & HK2 `2026–2027` (`696` tiết, có 3 tiết `CHUYEN_DE`/tuần) sinh bằng `TimetableSolver` (0 vi phạm cứng).
- **Tổ chuyên môn, khen thưởng/kỷ luật & Thư viện số + sách giấy (M4):**
  - **Tổ chuyên môn (`V32`):** 64 kế hoạch năm/tháng cho 8 tổ đủ 5 trạng thái (`DRAFT`, `SUBMITTED`, `APPROVED_BY_HEAD`, `APPROVED_BY_VP`, `REJECTED` kèm trường hợp gửi lại sau góp ý), 24 buổi họp chuyên môn có biên bản & 126 lượt điểm danh.
  - **Khen thưởng / kỷ luật (`V31`):** Khen thưởng tự động khớp kết quả HS Xuất sắc / HS Giỏi và khen thưởng phong trào/đề xuất, kèm 18 bản ghi kỷ luật (`ACTIVE`, `REVOKED` có lý do thu hồi, `PROPOSED`).
  - **Thư viện số (`V33`):** Nhập nguyên bản **190** sách mở GDL, **219** SGK lớp 10–12 (139 thống nhất + 80 bộ khác), **8** học liệu OpenStax; sinh **600** lượt mượn sách số và **480** bản ghi tiến độ đọc của học sinh.
  - **Sách giấy & mượn trả (`V34`):** **300** đầu sách giấy (219 SGK thật + 81 sách tham khảo/văn học), **1.000** bản sách có mã vạch, **562** bản ghi thẻ thư viện (`556` thẻ hiện hành cho 504 HS đang học + 52 cán bộ, kèm 6 thẻ cũ đã hủy do cấp lại, có thẻ khóa & hết hạn), **48** yêu cầu mượn và **420** lượt mượn (có trả trễ `late_days` chính xác 100%, đang mượn, quá hạn, gia hạn, mất sách).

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

`--verify` kiểm tra toàn bộ tiêu chí `DL-01..16` và xuất SHA-256 chuẩn hóa theo khóa nghiệp vụ cho **44** tập bảng.
