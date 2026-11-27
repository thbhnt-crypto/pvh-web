# Frontend của bản local

Cập nhật ngày 27/11/2026. Mọi đường dẫn bên dưới tính từ `D:\Đồ án chuyên ngành\pvh-web\phan-van-hon-local`.

## 1. Web chính

| Tệp/thư mục | Vai trò và nơi sửa |
|---|---|
| `web-chinh/public/index.html` | Khung HTML cổng trường |
| `web-chinh/public/app.js` | Điều hướng, dựng trang, danh mục, bài viết, tìm kiếm và tương tác |
| `web-chinh/public/style.css` | Header, menu, cột danh mục, khối tin, font và responsive |
| `web-chinh/public/translation.js` | Phần xử lý ngôn ngữ của giao diện |
| `web-chinh/public/assets/` | Logo, ảnh và tài nguyên giao diện |
| `web-chinh/public/portal-map.json` | Cấu trúc danh mục và liên kết |
| `web-chinh/public/snapshot.json` | Dữ liệu nội dung dự phòng đã lưu |
| `web-chinh/public/official-updates.json` | Dữ liệu tin chính thống đã lưu |

Frontend gọi API cổng trường và dựng nội dung trong khung hiện có. Logo, liên kết nội bộ, menu, tìm kiếm, danh mục và trang con cần được kiểm tra trên `http://127.0.0.1:8800/` sau mỗi thay đổi liên quan.

Build chạy bằng `web-chinh/scripts/build.mjs`, tạo `web-chinh/dist/server/index.js` chứa các tài nguyên frontend và mã Worker. Đầu vào để chỉnh sửa vẫn là `public/` và `worker/`. Bản build local này không cần cấu hình xuất bản.

## 2. Thư viện số

Giao diện thư viện dùng template HTML kết hợp render phía Python và JavaScript/CSS trên trình duyệt. Để đổi một trang, có thể cần sửa cả hàm tạo HTML trong Python và CSS/JS tương ứng.

| Tệp/thư mục | Vai trò và nơi sửa |
|---|---|
| `thu-vien-so/library_pages.py` | Dựng trang thư viện, danh mục, chi tiết sách, tài khoản và nội dung từ template |
| `thu-vien-so/school_content.py` | Nội dung riêng của trường, banner trang chủ, khối giới thiệu và nội dung hướng dẫn |
| `thu-vien-so/library_guides.py` | Trang hướng dẫn và các bài hướng dẫn bên trong |
| `thu-vien-so/library_textbook_pages.py` | Giao diện danh mục, chi tiết và trang đọc SGK |
| `thu-vien-so/public/school-theme.css` | Nhận diện xanh dương, header, menu, banner, thẻ nội dung và responsive |
| `thu-vien-so/public/school-theme.js` | Carousel, kéo/chạm, nút điều khiển, hiệu ứng, tin và hộp hỗ trợ |
| `thu-vien-so/public/open-library.css` | Giao diện kho sách mở, tài khoản và trình đọc |
| `thu-vien-so/public/open-library.js` | Gọi API tài khoản, mượn/trả, đọc, lưu tiến độ và tải EPUB |
| `thu-vien-so/public/library-guides.css`, `.js` | Bố cục và tương tác trang hướng dẫn |
| `thu-vien-so/public/textbooks.css`, `.js` | Giao diện và tương tác với sách giáo khoa |
| `thu-vien-so/public/admin-library.js` | Giao diện quản trị thư viện |
| `thu-vien-so/public/local.js` | Xử lý bổ sung của bản thư viện local |
| `thu-vien-so/data/pages/`, `data/local-pages.json` | HTML template và bản đồ trang đã lưu từ mẫu |
| `thu-vien-so/public/assets/` | Thư viện giao diện, font và tài nguyên của template |

### Logo, banner và hình ảnh

- Logo trường: `thu-vien-so/public/school/logo.jpg`.
- Họa tiết header: `thu-vien-so/public/school/header-pattern.svg`.
- Năm ảnh cảnh thư viện hiện dùng: `reading-lights.jpg`, `bookshelf-wall.jpg`, `library-aisle.jpg`, `study-table.jpg`, `book-window.jpg` trong `public/school/`.
- Ghi nguồn ảnh: `thu-vien-so/public/school/photo-sources.json`.
- Ảnh hướng dẫn sử dụng: `thu-vien-so/public/school/guides/`.

Banner có điều hướng trước/sau, dấu vị trí, tạm dừng, tự chuyển và kéo/chạm. Khi thay banner phải đổi nội dung slide tương ứng trong `school_content.py` và kiểm tra đủ năm vị trí. Các ảnh cũ còn lưu trong thư mục không có nghĩa là đang được sử dụng; không tự đưa lại ảnh tập thể hoặc ảnh AI đã bị người dùng loại bỏ.

Tin tức phải dùng ảnh thực trong bài nguồn. Không lấy ảnh banner hay ảnh trang trí để giả làm ảnh của một bài tin. Giữ chú thích, nguồn và giấy phép ở nơi phù hợp.

## 3. Đường dẫn giao diện khi chạy chung

| Trang | Đường dẫn trên cổng 8800 |
|---|---|
| Trang chính | `/` |
| Liên hệ cổng trường | `/lienhe` |
| Trang chủ thư viện | `/thu-vien-so/` |
| Giới thiệu thư viện | `/thu-vien-so/gioi-thieu` |
| Hướng dẫn | `/thu-vien-so/huong-dan` |
| Tra cứu sách mở | `/thu-vien-so/tra-cuu-truc-tuyen` |
| Sách giáo khoa | `/thu-vien-so/sach-giao-khoa` |
| Học liệu THPT | `/thu-vien-so/tai-lieu-thpt` |
| Tài khoản/sách của tôi | `/thu-vien-so/app` |
| Đăng nhập | `/thu-vien-so/app/login` |
| Quản trị thư viện | `/thu-vien-so/quan-tri` |

Các trang chi tiết và đọc sách dùng ID sách tương ứng. Dùng đường dẫn dưới `/thu-vien-so/` khi thử bản gộp để kiểm tra cả phần chuyển tiếp API, ảnh, cookie và liên kết.

## 4. Kiểm tra khi sửa giao diện

Kiểm tra desktop và màn hình hẹp; menu phải truy cập được, chữ không tràn, ảnh không bị mất, liên kết trong dự án ở đúng cổng 8800. Mở thử từ trang chính sang thư viện, sang trang con rồi quay lại cổng trường.

Phản ánh gần nhất của người dùng về menu thư viện bị thu gọn/hiển thị khác vẫn cần đối chiếu bằng trình duyệt ở đúng kích thước. Lần tách thư mục này giữ nguyên thiết kế và không được coi là đã sửa phản ánh đó.
