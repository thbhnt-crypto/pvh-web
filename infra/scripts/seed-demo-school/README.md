# Dữ liệu trường thật mô phỏng (demo-school M2 + M3)

Chạy trên PostgreSQL cục bộ với Python 3.12, Java 21+, `psql` và thư viện chuẩn. Lệnh seed yêu cầu profile `demo`, tên database `thptphanvanhon_codex` hoặc hậu tố `_demo`, Flyway **V30** thành công và hai tài khoản demo gốc (`admin`, `student`) làm dấu xác nhận. Script chỉ tạo dữ liệu giả lập trong namespace `demo_school_*` / `DS-*`. Mỗi lần ghi chạy nguyên tử trong một giao dịch PostgreSQL, có khóa advisory ngăn hai lượt chạy đồng thời.

## Quy mô dữ liệu
- **Người & lớp (M2):** 504 HS đang học + 336 HS đã tốt nghiệp, 252 tài khoản phụ huynh (`VERIFIED`), 52 cán bộ/giáo viên (1 Hiệu trưởng, 2 Phó hiệu trưởng, 8 tổ chuyên môn đủ Tổ trưởng/Tổ phó, 7 nhân viên), 3 năm học (`2024–2025`, `2025–2026`, `2026–2027`), 12 lớp/năm (`10A1–12A4`), 4 tổ hợp môn CT 2018 (`DS-KHTN-1`, `DS-KHTN-2`, `DS-KHXH-1`, `DS-KHXH-2`), 16 phòng học/chức năng (`DS-P101..DS-P304`, `DS-LAB01..02`, `DS-GYM01..02`).
- **Điểm TT22, chuyên cần & học bạ 3 năm (M3):**
  - Đủ cột thường xuyên theo số tiết (`2`, `3` hoặc `4` cột TX) + GK + CK, ~3% bài kiểm tra định kỳ vắng (phần lớn có phép và đã thi bù L2, một phần vắng không phép tính `0.0`).
  - Kết quả môn HK/cả năm, xếp loại học tập, rèn luyện, danh hiệu và lên lớp được tính trực tiếp bằng chính `Tt22Calculator` của backend (`SeedM3Engine.java`).
  - Chuyên cần 3 năm học và đơn xin phép đủ 3 trạng thái (`PENDING`, `APPROVED`, `REJECTED`).
  - Toàn bộ học bạ 2 năm học cũ (`2024–2025`, `2025–2026`) đã được Hiệu trưởng ký duyệt (`SIGNED`, `revision=1`). Năm hiện tại (`2026–2027`) khối 11–12 đã công bố và chờ ký (`UNSIGNED`), khối 10 HK2 để `OPEN` (có ca vắng có phép chờ nhập thi bù để demo trực tiếp).
- **Thời khóa biểu tự xếp (M3):** HK1 và HK2 năm `2026–2027` (`DS-TKB-HK1-2026`, `DS-TKB-HK2-2026`) được sinh trực tiếp bằng `TimetableSolver` (348 tiết/kỳ = 12 lớp × 29 tiết/tuần, 0 vi phạm cứng, đã công bố).

## Mật khẩu demo chung (`DEMO_SCHOOL_PASSWORD`)
- Mặc định tất cả tài khoản `demo_school_*` dùng mật khẩu demo chung từ biến môi trường `DEMO_SCHOOL_PASSWORD` (mặc định `Demo@2026` nếu không đặt biến này), được băm bằng `BCrypt(cost=12)` qua `SeedM3Engine.java`.
- Có thể ghi đè bằng `DEMO_SCHOOL_PASSWORD` hoặc truyền sẵn `PVH_DEMO_SCHOOL_BCRYPT`.
- Giá trị hash BCrypt **không** đưa vào tổng kiểm `DL-13` (vì muối BCrypt ngẫu nhiên mỗi lượt băm).

## Cách chạy

```powershell
. .\infra\scripts\native-env.ps1
Import-NativeEnv (Resolve-Path .\.env).Path
$env:SPRING_PROFILES_ACTIVE = 'demo'
# Tùy chọn đổi mật khẩu demo chung (mặc định Demo@2026):
# $env:DEMO_SCHOOL_PASSWORD = '<mat-khau-demo>'
py -3.12 -I infra/scripts/seed-demo-school/seed_demo_school.py --reset
py -3.12 -I infra/scripts/seed-demo-school/seed_demo_school.py --verify
```

`--verify` kiểm tra toàn bộ tiêu chí `DL-01..09`, `DL-12`, `DL-13` và xuất SHA-256 chuẩn hóa theo khóa nghiệp vụ cho 29 tập bảng.
