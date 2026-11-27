# Phạm vi dự án local

- Đây là thư mục làm việc cho cổng trường và thư viện số THPT Phan Văn Hớn.
- Sửa mã trong `web-chinh/` và `thu-vien-so/`; tài liệu ở `README.md`, `docs/FRONTEND.md`, `docs/BACKEND.md`.
- Chỉ làm bản local trong thư mục này. Không tự cập nhật hay xuất bản bản Site.
- Không quay lại sửa hai thư mục nguồn cũ. Không dùng bản xuất giao diện làm nguồn phát triển backend.
- Điểm chạy chung: `start.cmd`; cổng trường mặc định 8800, backend thư viện 5180. `scripts/run_local.py --check` chạy kiểm tra khởi động rồi dừng hai tiến trình do chính nó tạo.
- Cơ sở dữ liệu thực của bản này: `web-chinh/.local/questions.sqlite` và `thu-vien-so/data/library.sqlite`. Không ghi đè, xóa hay đưa thông tin tài khoản vào log/tài liệu.
- Tin tức dùng ảnh có thật của bài viết. Banner thư viện dùng ảnh cảnh, không có người; giữ nguồn ảnh và giấy phép.
- Trước khi báo đã sửa lỗi, kiểm tra đúng URL của bản local này. Việc tách thư mục không chứng minh các lỗi giao diện đã hết.
