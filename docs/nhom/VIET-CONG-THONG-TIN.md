# Việt — Cổng thông tin và dịch vụ trường học

## Phạm vi

Phụ trách phần người ngoài nhìn thấy và các dịch vụ thường dùng: đọc tin, tìm tài liệu, đăng ký mượn sách, gửi hồ sơ và theo dõi xử lý.

| Nhóm việc | Màn hình | Dữ liệu chính |
|---|---|---|
| Trang chủ, giới thiệu, tin tức, tuyển sinh, liên hệ | `/`, `/gioi-thieu`, `/tin-tuc`, `/tuyen-sinh`, `/lien-he` | Nội dung đã công bố trong `content_posts`, danh mục `content_categories` |
| Soạn/duyệt/công bố/thu hồi bài, ảnh | `/portal/noi-dung` | `content_posts`, `content_revisions`, `content_approval_actions`, `content_gallery` |
| Thư viện, quyền đọc/tải, yêu cầu mượn | `/thu-vien`, `/portal/thu-vien` | `documents`, `document_access_rules`, `document_revisions`, `borrowing_requests` |
| Nộp hồ sơ, tra cứu tiến độ, xử lý và trao đổi | `/dich-vu-cong`, `/portal/ho-so-hanh-chinh` | `administrative_requests`, `administrative_attachments`, `administrative_request_messages` |

## Luồng nghiệp vụ dễ hiểu

**Bài viết:** người soạn lưu nháp → gửi duyệt → người có quyền duyệt/công bố → khách đọc được. Bài chưa công bố/đã thu hồi không được xuất hiện như bài công khai. Cập nhật nội dung có phiên bản để biết đã thay đổi gì.

**Tài liệu:** tải tệp → tạo bản ghi tài liệu và phạm vi truy cập → người có quyền đọc/tải hoặc gửi yêu cầu mượn → thủ thư xử lý. Bản ghi tệp nằm trong `stored_files`, tệp thật nằm trong kho local.

**Hồ sơ:** người dùng nộp thông tin/tệp → hệ thống ghi nhận và cấp thông tin tra cứu → cán bộ tiếp nhận/xử lý/cập nhật tiến độ → người nộp tra cứu bằng thông tin bí mật được cấp. Không thể xem hồ sơ người khác chỉ bằng một ID tăng dần.

## Đọc code

- Frontend công khai: `frontend/src/pages/HomePage.tsx`, `NewsPage.tsx`, `LibraryPage.tsx`, `ProceduresPage.tsx`, `ContactPage.tsx`, `AdmissionsPage.tsx`.
- Frontend nội bộ: `frontend/src/pages/portal/ContentPage.tsx`, `RequestsPage.tsx`.
- Backend: `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/content`, `library`, `administration`.
- Schema chính: migration V7, V8; tệp dùng cơ chế `core/storage` và `stored_files`.

Component gọi API; controller nhận request; service xử lý trạng thái/kiểm quyền; repository ghi PostgreSQL. Tệp tải lên cần giữ cả bản ghi database và tệp local khi sao lưu.

## Demo và nghiệm thu gọn

1. Mở tin công khai và một tài liệu được phép tải.
2. Với tài khoản phù hợp, mở nháp → gửi duyệt/công bố một bài thử → tải lại trang công khai thấy đúng trạng thái.
3. Nộp hồ sơ thử → tra cứu được đúng tiến độ; thông tin bí mật sai phải bị từ chối.
4. Thủ thư xử lý một yêu cầu mượn hoặc cán bộ đổi trạng thái hồ sơ → tải lại vẫn giữ kết quả.

Khi thay đổi quyền tải tệp, kiểm thêm người ngoài phạm vi không tải được. Khi sửa nội dung công khai, kiểm trang công khai và preview tương ứng là đủ.

## Phối hợp và giải thích

Việt phụ trách **nguồn gốc**, Trí phụ trách **kho chatbot**. Công bố bài không có nghĩa tự động cho chatbot đọc; còn bước duyệt tri thức. Sửa/thu hồi bài phải làm cho chatbot không trả phiên bản cũ không hợp lệ. Kiệt cung cấp tài khoản, thông báo và công cụ backup.

Thuyết minh: “Em phụ trách cổng thông tin, thư viện và dịch vụ hành chính. Các nội dung có quy trình trạng thái rõ ràng; dữ liệu và tệp được lưu trên server, người dùng tra cứu theo đúng quyền.” Nội dung tuyển sinh DEMO không đại diện học phí/chỉ tiêu/thời hạn chính thức.
