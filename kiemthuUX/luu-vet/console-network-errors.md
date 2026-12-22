# Lỗi console và yêu cầu mạng

Phiên Playwright MCP ngày 08/12/2026. Cột trạng thái là HTTP quan sát được trên bản demo, ngoại trừ hai trang lỗi điều hướng có ghi rõ mã hiển thị.

| Kịch bản | Yêu cầu hoặc trạng thái | Quan sát |
|---|---|---|
| S01, S20 | `GET /api/source-photo` → 502 lặp lại, 404 với một số ảnh bài đăng | Lỗi tải ảnh nguồn tin trên cổng công khai xuất hiện trong console. Trang và các lối điều hướng vẫn tải. |
| Khách và lúc đổi vai | `GET /api/v1/auth/me` → 401 | Phản hồi khi trình duyệt chưa có phiên, gồm các lượt sau đăng xuất. Đăng nhập tiếp theo có thể thành công. |
| S11 | 403 hiển thị ở `/admin/nguoi-dung` và 404 hiển thị ở `/trang-khong-ton-tai` | Hai ca cố tình nhập địa chỉ. 403 có `USER_READ`, 404 có nút về trang chủ. |
| S17, Kế toán | `GET /api/v1/students?academicYearId=1&size=200` → 400 | Xuất hiện khi mở Khoản thu và lặp lại khi đối chứng, trong khi truy vấn danh mục/miễn giảm vẫn trả 200. Bản xem trước biên lai hiện có vẫn mở được. Tác động tới thao tác phát hành phiếu mới chưa được thử vì giới hạn ghi dữ liệu. |
| S19, Phụ huynh | 403 hiển thị khi vừa vào tài khoản phụ huynh sau khi Đoàn trường đăng xuất tại Câu lạc bộ | Không thuộc hai ca điều hướng cưỡng bức của S11. Phụ huynh tự phục hồi bằng menu Con tôi. |
| S20, Admin | `GET /api/v1/ai/research/models` → 503 | Màn nghiên cứu báo “Dịch vụ AI chưa sẵn sàng”; phần phát hành phiên bản có phản hồi riêng. |
| S08 | `POST /api/v1/rollover/preview` → 200 | Đã thấy bản xem trước. Chỉ dùng thao tác chạy thử. |
| S10 | `POST /api/v1/ai/ask` → 200 | Có câu trả lời và nguồn. Vấn đề là độ sát câu hỏi xếp TKB. Tải 4 biểu Excel thành công. |

Tiền kiểm ngoài Playwright ghi nhận 16 phản hồi 403 khi gửi token từ JSON. Lượt đối chứng dùng cookie CSRF được cấp riêng cho phiên và đạt 16/16. Chi tiết tại [kết quả tiền kiểm](preflight-login-check.json).
