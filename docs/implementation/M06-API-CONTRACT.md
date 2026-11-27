# M06 — Nội dung công khai & CMS

`/api/v1`; session cookie + CSRF cho mutation; page bắt đầu từ 1; errors Problem Details.

- `GET /public/articles?category=&channel=&q=&page=1&size=20`, `/public/articles/{id}`, `/public/categories`, `/public/announcements`, `/public/department-feed`, `/public/gallery?postId=`, `/public/assets/{uuid}`.
- `GET/POST /admin/articles`, `GET/PUT /admin/articles/{id}`; PUT `submit`, `withdraw`; GET `revisions`, `approvals`.
- `PUT /principal/articles/{id}/review`: `{version,action:APPROVE|REJECT|REQUEST_CHANGES,notes,scheduledAt?}`; ISO instant, UI dùng giờ địa phương. Scheduler publish theo instant, không phụ thuộc múi giờ máy chủ.
- `POST /admin/categories`: `{id,name,active}`. Ngừng danh mục bằng active=false, bảo toàn lịch sử.
- `POST /admin/gallery`: `{postId,version,caption,fileId? ,videoUrl?}`; đúng một ảnh hoặc YouTube HTTPS, tăng revision và cần duyệt lại.

Tác giả GLOBAL admin/principal/giao_vu/doan_truong/van_phong. Chỉ BGH GLOBAL principal phê duyệt; tác giả hoặc BGH sửa bài. Thu hồi trước khi sửa bài đã đăng/chờ duyệt/lên lịch. PUBLIC chỉ trả PUBLISHED + approvedRevision=revision + publishedAt<=now + danh mục active. Ảnh cũng kiểm tra điều kiện này mỗi lần tải. Không raw HTML trong RichText. Tin từ Sở do cán bộ nhập, có link nguồn HTTPS, chưa có crawler tự động.

6 service unit tests và frontend XSS renderer test đã đạt. Live publication, PostgreSQL và ảnh MinIO còn pending.
