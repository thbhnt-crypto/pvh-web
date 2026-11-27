# Ghi chú bản làm việc local

Ngày tạo: **27/11/2026**.

## Bản dùng để làm việc tiếp

`D:\Đồ án chuyên ngành\pvh-web\phan-van-hon-local` gồm cả cổng trường và thư viện với backend local. Đây là thư mục được tách riêng theo yêu cầu của người dùng. Không kèm thư mục dự án Site, thông tin cấu hình xuất bản hay bản xuất giao diện công khai.

Nguồn sao chép:

- Cổng trường: `C:\Users\ASUS\.codex\visualizations\2026\11\23\01a207c3-c26e-7760-95f2-7d179b159532\cong-thong-tin-thpt`.
- Thư viện: `D:\DICH\dlib-rebuild`.

Hai nguồn cũ được giữ nguyên. Bản mới chứa mã nguồn, ảnh/font, template, danh mục, cache nội dung, công cụ và bản sao hai cơ sở dữ liệu thực. Các báo cáo ảnh lịch sử, log chạy cũ, môi trường Git, build cũ và SQLite phục vụ kiểm thử trước đây không được đưa vào. Công cụ kiểm tra trình duyệt đang có trong `web-chinh/.local/qa-deps/` được giữ để tiếp tục kiểm tra local.

## Các thay đổi chỉ để tách thư mục

- Thêm launcher chung, hướng dẫn frontend/backend và cài phụ thuộc Python.
- Khởi động bản này tại 8800/5180 để tránh dùng nhầm dữ liệu của bản cũ.
- Nối thư viện bằng đường dẫn trong cùng thư mục gốc; các helper đã nhận lại đường dẫn bản local mới.
- Bỏ yêu cầu cấu hình xuất bản khỏi bước build local.
- Chuyển liên kết liên hệ của backend thư viện theo origin cổng trường đang chạy.
- Sao chép SQLite bằng Backup API, kiểm tra tính toàn vẹn của cả hai file.

Không thực hiện đợt thiết kế lại giao diện trong lần tách này.

## Việc cần kiểm tra khi tiếp tục phát triển

1. Phản ánh gần nhất về menu thư viện bị thu gọn/hiển thị khác ở một số kích thước cửa sổ. Cần xem trực tiếp và đối chiếu trước khi kết luận lỗi hoặc sửa responsive.
2. Đối chiếu ảnh thật của bài viết, các mục trống và liên kết nội bộ bằng trình duyệt ở đúng bản 8800.
3. Kiểm tra lại luồng đăng ký → đăng nhập → mượn → đọc chữ/ảnh → tải lại giữ tiến độ → trả/lịch sử khi thay đổi nghiệp vụ.
4. Kiểm tra nguồn sách/tin bên ngoài khi hết cache hoặc nguồn đổi cấu trúc. Không coi dữ liệu cache là chứng minh nguồn vẫn hoạt động hiện tại.

## Kết quả đã xác minh lúc tách

- Build local thành công.
- Web chính, trang liên hệ, trang chủ/hướng dẫn thư viện và ba API danh mục đều trả HTTP 200 từ bản mới.
- Hai tài nguyên JS/CSS carousel trả HTTP 200; tổng cộng đạt 9 kiểm tra HTTP.
- Đối chiếu SHA-256: 14 tệp frontend web chính và 5.889 tệp frontend/tài nguyên thư viện khớp bản nguồn.
- Hai máy chủ kiểm tra đã được dừng sau khi kiểm tra. Mở `start.cmd` để sử dụng lại.
- Đây là kiểm tra khởi động và tích hợp đường dẫn, chưa phải kiểm thử hồi quy toàn bộ chức năng hay đánh giá thẩm mỹ.

## Chuyển vào dự án chính (27/11/2026)

Thư mục được chuyển nguyên vẹn từ `D:\DICH\phan-van-hon-local` vào `D:\Đồ án chuyên ngành\pvh-web\phan-van-hon-local` để phát triển trực tiếp trong dự án chính. `scripts/run_local.py --check` tại vị trí mới đạt 9/9 kiểm tra khởi động.

Các script chụp ảnh/kiểm tra trong `thu-vien-so/scripts/*.mjs` vẫn ghi đường dẫn cũ `D:/DICH/phan-van-hon-local` (lịch sử kiểm tra ngày 24/11); cần đổi đường dẫn trước khi chạy lại các script đó. Web chạy bình thường không phụ thuộc các script này.
