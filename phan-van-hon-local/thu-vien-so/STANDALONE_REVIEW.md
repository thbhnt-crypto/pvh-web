# Thư viện Trường THPT Phan Văn Hớn

Người dùng đã yêu cầu ngày 24/11/2026: hoàn thiện, tự kiểm tra và tích hợp thư viện vào trang chính khi các kiểm tra đạt. Không cần chờ thêm một lượt duyệt trước khi gộp.

- Thư viện: http://127.0.0.1:5173/
- Cổng trường đã gộp thư viện cục bộ: http://127.0.0.1:8796/
- Thư viện cùng origin cổng trường: http://127.0.0.1:8796/thu-vien-so/
- Sách giáo khoa THPT: http://127.0.0.1:8796/thu-vien-so/sach-giao-khoa
- Sách tiếng Việt: http://127.0.0.1:5173/tra-cuu-truc-tuyen
- Học liệu THPT: http://127.0.0.1:5173/tai-lieu-thpt
- Quản trị: http://127.0.0.1:5173/quan-tri
- Ảnh và kết quả kiểm tra: http://127.0.0.1:5175/completion-2026-11-24/
- Đối chiếu bố cục gốc: http://127.0.0.1:5175/final-comparison-2026-11-24/

Tài khoản quản trị khởi tạo nằm trong `data/library-admin-access.txt`, không được phục vụ qua website. Đăng nhập rồi đổi mật khẩu trong “Bảo mật tài khoản”. Mã dự phòng dùng một lần; lấy lại bằng quản trị nếu không còn mã. Phiên và phiếu mượn lưu bền vững trong `data/library.sqlite`. Bản sao lưu trước nâng cấp là `data/library-before-account-upgrade.sqlite`.

190 sách tiếng Việt lấy từ API GDL, giữ tác giả/nguồn/giấy phép. Đã kiểm cấu trúc EPUB cả 190 cuốn. 89 tệp âm thanh giải mã được, 6 tệp trong “McLeod nếm vị của mây” hiện thiếu ở nguồn; có thông báo lỗi khi mở. Chưa nghe xác nhận âm thanh qua loa vật lý.

Tám PDF tham khảo môn học từ OpenStax là tiếng Anh, có ảnh bìa thật và dẫn nguồn/giấy phép. Hiện PDF truyền từ nguồn khi được mở, không giữ bản PDF toàn bộ trong cache. Nguồn SGK tiếng Việt gồm 219 bản ghi cho lớp 10–12, qua API trung gian của dự án kết nối trang công khai NXB Giáo dục Việt Nam. Chỉ tải ảnh trang SGK đang xem, và nhớ vị trí trên trình duyệt. Ảnh trang trí banner là ảnh minh họa, không phải ảnh chụp thực tế của trường.

Nguồn tin được kiểm tra mỗi 10 phút khi máy chủ chạy; trình duyệt kiểm lại mỗi 3 phút và khi quay về thẻ. Danh mục GDL kiểm tra mỗi 20 phút; phiên bản nội dung kiểm lại khi mở sách. Có dữ liệu đã lưu khi nguồn gián đoạn.

Địa chỉ lấy từ cổng Sở GD&ĐT; kênh liên hệ dẫn đến trang chính. Không đặt số điện thoại/email chưa được công bố.

Chạy `start.cmd` trong dự án cổng trường để mở lại cả cổng trường và thư viện. Các link 127.0.0.1 chỉ dùng trên máy đang chạy dự án. Người dùng đã cho phép tích hợp và yêu cầu tiếp tục bản cục bộ, sẽ đăng nhập lại Sites ngày mai. Bản công khai hiện chưa cập nhật thư viện mới. Cần hoàn thành bước backend hosting thực tế và kiểm tra trước khi đưa giao diện mới lên Site, không để bản công khai gọi localhost.
