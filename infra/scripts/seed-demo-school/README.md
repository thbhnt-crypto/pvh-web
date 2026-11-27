# Dữ liệu người demo-school

Chạy trên PostgreSQL cục bộ với Python 3.12, `psql` và thư viện chuẩn. Lệnh seed yêu cầu profile `demo`, tên database `thptphanvanhon_codex` hoặc hậu tố `_demo`, Flyway V27 thành công và hai tài khoản demo gốc làm dấu xác nhận. Script chỉ tạo trong namespace `demo_school_*` / `DS-*`. Lớp có phòng `DS-Rxx`. Mỗi lần ghi chạy trong một giao dịch PostgreSQL, khóa advisory ngăn hai lượt chạy đồng thời.

## Chạy

Từ gốc worktree đã nạp môi trường demo, đặt `PVH_PSQL` chỉ đến `psql.exe` nếu chương trình chưa có trong PATH.

```powershell
. .\infra\scripts\native-env.ps1
Import-NativeEnv (Resolve-Path .\.env).Path
$env:SPRING_PROFILES_ACTIVE='demo'
py -3.12 -I infra/scripts/seed-demo-school/seed_demo_school.py
py -3.12 -I infra/scripts/seed-demo-school/seed_demo_school.py --verify
```

Lần chạy đầu tạo 504 HS đang học, 336 HS tốt nghiệp, 252 tài khoản PH, 52 hồ sơ cán bộ và 936 phân công môn/học kỳ cho 36 lớp. Tổ cũ và môn cũ tiếp tục được dùng. Tám tổ của bộ mẫu có mã riêng hoặc tái sử dụng mã phù hợp, mỗi tổ có một trưởng và một phó thuộc bộ mẫu. Dùng năm/term demo cũ nếu trùng năm. Lịch sử học trong ba năm quan sát được tạo từ chuỗi xếp lớp của mỗi khóa. `--verify` trả các kiểm tra DL và checksum của 16 tập bảng, dùng mã nghiệp vụ thay mã tự tăng. DL-13 yêu cầu đối chiếu hai output.

Tùy chọn `--reset` dựng lại các tài khoản và lớp của bộ này, giữ danh mục tổ, năm và kỳ dùng chung. Script từ chối xóa nếu phân lớp, giảng dạy hoặc liên kết người giám hộ đan sang bộ dữ liệu khác. Tài khoản cũ giữ nguyên. Lượt chạy thường chỉ bổ sung bản ghi còn thiếu, nên không ghi đè hồ sơ hoặc thông tin đăng nhập đã thay đổi.

Mặc định các tài khoản mới chưa có mật khẩu đăng nhập. Để có thể thử đăng nhập, đặt `PVH_DEMO_SCHOOL_BCRYPT` trước lần seed đầu hoặc khi dùng `--reset`. Có thể tạo hash bằng `SeedPasswordHash.java` và thư viện `spring-security-crypto` Maven đã tải. Đưa mật khẩu demo vào `PVH_DEMO_SCHOOL_PASSWORD` bằng cách nhập ẩn và thu kết quả command substitution vào biến hash. Giữ hai biến này ở phạm vi tiến trình. Hash không nằm trong checksum vì BCrypt dùng muối ngẫu nhiên.

```powershell
$env:PVH_DEMO_SCHOOL_BCRYPT = & java -cp $seedCryptoJar infra/scripts/seed-demo-school/SeedPasswordHash.java
```

Mỗi người và ngày sinh được sinh từ hạt giống cố định 27112026. CCCD có mã tỉnh 079, tiếp theo là dãy fixture. Email dùng miền dành cho thử nghiệm `@demo.example.test`, số điện thoại dùng đầu 000, địa chỉ ở cấp xã/phường. Bộ mẫu không dùng ảnh cá nhân.
