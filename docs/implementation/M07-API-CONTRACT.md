# M07 — Thư viện & Hồ sơ một cửa

`/api/v1`; session + CSRF; pagination 1-based, size<=100; không presigned URL công khai.

## Thư viện

- `GET /public/documents?q=&category=&page=&size=`, `/{id}`, `/{id}/download` dùng principal nếu có, anonymous chỉ PUBLIC. `/documents` GET tương tự cho phiên đăng nhập.
- `GET /admin/documents`, `POST /documents`, `PUT /documents/{id}`, `/{id}/submit`, `/{id}/withdraw`, `/{id}/review`, `GET /documents/{id}/revisions`.
- Input: `{title,category,description,fileId?,expiresAt?,rules:[{scopeType,scopeId}],version}`. Rule PUBLIC/AUTHENTICATED dùng `*`; ROLE dùng roleId; CLASS ID lớp thực; DEPARTMENT mã tổ và membership thực. Các rule OR. Tệp có thể trống cho sách giấy.
- Technical admin chỉ biên tập tài liệu của mình, không tự có quyền đọc tài liệu mật. Thủ thư/BGH duyệt. Chỉ đúng revision đã duyệt, còn hiệu lực mới đọc/tải; mutation tạo audit/outbox.
- `GET/POST /borrowing-requests`; `PUT /borrowing-requests/{id}`: `{version,status,notes,dueDate?}`. PENDING→APPROVED/REJECTED/CANCELLED; APPROVED→BORROWED/CANCELLED; BORROWED→RETURNED. Mỗi người/sách có tối đa một yêu cầu mở. Thủ thư/BGH quản lý; chủ yêu cầu được hủy trước giao sách.

## Hồ sơ

- `POST /public/admin-request-files`: multipart PDF/PNG/JPEG tối đa10MB, magic bytes, gắn với session người nộp; tối đa10 lần/IP/giờ.
- `POST /public/admin-requests`: `{fullName,studentCode?,studentClass?,phone,email?,procedureType,reason,attachmentIds?}`. 4 loại thủ tục cũ và CONTACT. Tối đa5 tệp thuộc session; tối đa10 lần/IP/giờ.
- `GET /public/admin-requests?code=HS-<48 hex uppercase>`: đúng một receipt `{requestCode,procedureType,status,submittedAt,note}`; không tên/liên hệ. Thiếu/sai mã trả404, không có nhánh liệt kê. 30 lần/IP/10phút, Redis atomic, Redis lỗi trả503. Mã sinh SecureRandom192bit; DB chỉ giữ SHA-256. Người nộp cần tự lưu mã; không ghi mã vào audit.
- `GET /admin/admin-requests?status=&page=&size=`, `/staff`, `/{id}/messages`; `PUT /admin/admin-requests/{id}`: `{version,status,assignedTo?,note}`. GLOBAL principal/giao_vu/van_phong. PENDING→PROCESSING/REJECTED; PROCESSING→APPROVED/REJECTED, được cập nhật ghi chú/phân công cùng trạng thái. Lưu lịch sử người xử lý/phân công.
- API no-store/no-referrer; không tin X-Forwarded-For từ client. Tải đính kèm qua `/files/{id}` dành cán bộ đúng quyền.

11 unit tests đạt; frontend build đạt. Redis/MinIO/PostgreSQL, upload và browser acceptance live pending. Các file upload bỏ dở cần cleanup có thời gian lưu giữ tại M13.
