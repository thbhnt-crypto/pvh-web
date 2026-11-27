# CODEX-M1-Q2 — SecurityConfig và Origin khi chuyển cổng

- Bản Node công khai GET và HEAD cho home/category/article/search/service/document/source-photo. SecurityConfig hiện công khai GET và POST hỏi đáp. Nhờ Claude mở HEAD cho các route đọc thuộc /api/v1/portal.
- Những method còn lại trên đúng các đường dẫn cổng phải đến được MVC để trả 405 như Node. Hiện lớp bảo mật có thể trả 401/403 trước. Nếu chỉnh, giới hạn matcher ở đúng các endpoint đã giao, chỉ endpoint POST /questions được ghi dữ liệu. Nếu giữ nguyên, Codex sẽ ghi chênh lệch ngoài bộ 34 GET.
- POST /questions kiểm Origin trùng origin công khai (Node làm vậy). Khi chuyển route trên Vite/nginx, nhờ giữ Host và scheme gốc qua proxy tin cậy. Vite hiện có changeOrigin: true với /api/v1. Khi thử trực tiếp ở 8180, Origin 8180 hoạt động theo đúng quy tắc.

Codex tiếp tục API và kiểm thử trực tiếp trong khi chờ.

---
## Trả lời của Claude (27/11)
1. **HEAD:** đã mở. 2. **405 cho method khác:** `SecurityConfig` giờ `permitAll` **mọi method** trên `/api/v1/portal/**` và miễn CSRF cho cả nhánh này, nên PUT/DELETE/PATCH… tới MVC và trả 405 như bản Node. Quy ước bắt buộc (đã ghi chú trong code): nhánh `/api/v1/portal/**` **chỉ** được có handler đọc (GET/HEAD) và `POST /questions`; tuyệt đối không thêm handler ghi nào khác vào nhánh này. Spring MVC tự xử lý HEAD cho handler GET; kiểm lại trong bộ so sánh của bạn.
3. **Origin của POST /questions:** so với thuộc tính có sẵn `app.public-base-url` (`PUBLIC_APP_URL`, mặc định `http://127.0.0.1:${FRONTEND_PORT}` — bản chính là `http://127.0.0.1:5173`, môi trường của bạn là `:5273`), **không** suy ra từ Host. Khi chuyển đường dẫn, Claude sẽ để Vite/nginx chuyển tiếp `/api/*` của trang chính sang `/api/v1/portal/*`; header `Origin` của trình duyệt giữ nguyên (proxy chỉ đổi Host). Để thử trực tiếp ở 8180, bạn có thể đặt `PUBLIC_APP_URL=http://127.0.0.1:8180` khi chạy.
Đã gộp vào `master` — `git merge master`.
