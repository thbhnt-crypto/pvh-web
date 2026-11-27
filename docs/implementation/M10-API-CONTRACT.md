# M10 — Thông báo, email và báo cáo

## API và UI

| Nhóm | API |
|---|---|
| Hộp thư cá nhân | GET `/notifications`, `/notifications/unread-count`; PUT `/{id}/read`, `/read-all` dưới `/notifications` |
| Bàn làm việc | GET `/dashboard`, `/principal/overview` |
| Học vụ | GET `/reports/attendance`, `/reports/academic`, `/principal/students`, `/principal/teachers` |
| Kỹ thuật | GET `/admin/stats`, `/admin/audit-logs` |
| Công khai | GET `/public/site-stats`; POST `/public/site-stats/hit` có CSRF/rate limit |

Các đường dẫn có prefix `/api/v1`. UI: chuông ở header, `/portal/thong-bao`, `/portal/bao-cao`; bàn làm việc lấy số liệu API. Không dùng số mẫu khi API lỗi.

## Hàng đợi

- Audit/outbox được ghi trong transaction nghiệp vụ. Consumer thông báo khóa sự kiện bằng SKIP LOCKED, receipt riêng và unique `(event_id,recipient_id)`; không đánh dấu thay các consumer khác.
- Email vào bảng `mail_deliveries` trong transaction; nội dung mã xác thực được mã hóa AES-256-GCM với nonce ngẫu nhiên. Khóa mã hóa phải giữ ổn định trong cấu hình sao lưu.
- SMTP gửi theo batch tối đa 10, timeout 5 giây, retry lũy tiến tối đa 5 lần; trạng thái PENDING/RETRY/SENT/DEAD/EXPIRED. Xóa ciphertext khi hết hạn/kết thúc; không lưu lỗi SMTP có token/nội dung.
- SMTP có ngữ nghĩa **at least once**: sự cố sau khi SMTP nhận thư và trước commit có thể gửi trùng. Message-ID không chứng minh exactly once.
- Email nghiệp vụ chỉ báo có cập nhật và hướng người dùng đăng nhập; không gửi điểm hoặc hồ sơ cá nhân.

## Quyền và công thức

Admin kỹ thuật không có quyền học vụ mặc định. BGH/giáo vụ có báo cáo trường; giáo viên có lớp thực sự được phân công; học sinh/PH có số liệu cá nhân. Audit API chỉ trả metadata, không raw payload/contact/IP.

Tỷ lệ có mặt = (PRESENT + LATE) / các lượt đã ghi nhận; chưa ghi nhận không tính là vắng. Phổ điểm chỉ tính điểm đã công bố; thống kê xếp nhóm dùng trung bình demo và ghi rõ không phải học bạ chính thức. Redis mất kết nối thì số online là unavailable, không bịa 0.

## Kiểm tra

`DeliveryTest`: mã hóa/tamper, retry, hết hạn, xóa nội dung sau gửi, địa chỉ trống, quyền và idempotence đánh dấu đã đọc. `ReportServiceTest`: admin không đọc báo cáo học vụ và ranh giới nhóm điểm. Mailpit, SQL tổng hợp, consumer đồng thời và tải dữ liệu lớn còn pending.
