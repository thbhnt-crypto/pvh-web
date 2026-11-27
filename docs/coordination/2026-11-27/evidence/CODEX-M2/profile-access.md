# CODEX-M2 · Kiểm thử hồ sơ qua HTTP

Chạy 28/11/2026 lúc 01:56:45 giờ Việt Nam trên backend demo 127.0.0.1:8180 và dữ liệu demo-school.
Đăng nhập bằng session thật. Từng vai trò gọi hồ sơ, danh sách và một hồ sơ ngoài lớp hoặc ngoài quan hệ.

| Vai trò | /profiles/me | HS mục tiêu | HS ngoài phạm vi lớp | Danh sách | sensitive | Sửa liên lạc | Kết quả |
|---|---|---|---|---|---|---|---|
| Học sinh | STUDENT | 200 | 403 | 200 | false | false | Đạt |
| Phụ huynh xác minh | GUARDIAN | 200 | 403 | 200 | false | false | Đạt |
| Giáo viên chủ nhiệm | STAFF | 200 | 403 | 200 | true | true | Đạt |
| Giáo viên bộ môn Toán | STAFF | 200 | 403 | 200 | false | false | Đạt |
| Hiệu trưởng | STAFF | 200 | 200 | 200 | true | false | Đạt |
| Giáo vụ | STAFF | 200 | 200 | 200 | true | true | Đạt |

6/6 vai trò đạt. Kiểm tra che CCCD và số điện thoại cho HS/PH, và trường riêng tư vắng ở GVBM.
503/503 ID học sinh khác được từ chối với 403 khi gọi bằng tài khoản HS.
GVCN kiêm GVBM lớp khác thấy bản cơ bản và không có quyền sửa hoặc xem sensitive ở lớp đó. Đạt.

Truy vấn audit_logs trên DB demo xác nhận 10 lượt thuộc STUDENT_PROFILE và 8 lượt STAFF_PROFILE trong các lượt thử thực tế đã thực hiện. Báo cáo chỉ giữ tổng hợp.
