# AGY-A — T03 R1: Khép HTTP thật, restart và bảo vệ phiên

T03 chưa được nghiệm thu. Đọc C-REVIEW-03.md phần A và phiếu T03 gốc. Chỉ làm R1 trong phiên A hiện tại; không chuyển T04, không worker/agent nền, CUA/desktop hoặc automation.

## Giữ phần đã đúng

JDBC repo/DB persistence và 154 tests đã pass là bằng chứng hợp lệ. Giữ các test PG+MockMvc hữu ích, ghi đúng mức PG_LIVE + MOCK_TRANSPORT. Không viết lại nền JDBC nếu không có lỗi tái hiện.

Whitelist vẫn là T03: pom/config/session/security/auth và tests trực tiếp, báo cáo A-T03-R1-*. B chỉ sửa tài liệu. Không sửa B-*, source nghiệp vụ khác, frontend/Python, rate limiter/stats hoặc seeder.

V15 đã có trong PG thật: KHÔNG sửa V1–V15/checksum. Không tạo migration mới trong R1. Nếu thấy schema cần đổi, báo điều phối trước thay vì tự ghi V16.

## Các kiểm chứng còn thiếu

1. Dùng client HTTP độc lập qua loopback TCP (JDK HttpClient, httpx hoặc cách sẵn có), server có cổng thật, PG native thật. Không dùng MockMvc/mock request để gọi là HTTP thật. Có thể một suite test nhỏ tự mở server với port ngẫu nhiên và cookie jar riêng; không thêm public endpoint test vào sản phẩm.
2. Tạo/login phiên ở server/context 1 → xác nhận DB có session → đóng hẳn server/context 1 và chứng minh cổng/process cũ dừng → mở server/context 2 mới → client gửi cookie cũ tới server mới, /auth/me trả đúng principal/grants. Không chỉ tạo context 2 trong khi context 1 vẫn còn.
3. Chứng minh rotate ID: có anonymous session fixture trước login, ID sau login phải khác; ID cũ không trở thành phiên authenticated. Chỉ có Set-Cookie sau login là chưa đủ. Fixture có thể tạo bằng repository/test-only config, không mở lỗ hổng hoặc endpoint mới trong production.
4. Kiểm raw Set-Cookie qua TCP: SESSIONID, HttpOnly, SameSite=Lax; Secure đúng profile local/test và cấu hình mặc định bảo vệ. Không log token/cookie/password nguyên giá trị.
5. Giữ login/GET me như refresh, logout/tái dùng cookie cũ, CSRF thiếu/sai, expiry và cleanup. Các ca TCP có thể gộp scenario để tránh quá nhiều boilerplate.
6. Dùng hai phiên của một user để kiểm đổi password qua API thật: hành vi current-session và other-session đúng logic đang có. Kiểm đổi quyền và disable bằng luồng thật trong phạm vi user/auth; nếu phải gọi service quản trị sẵn có thay vì HTTP thì ghi rõ giới hạn và bổ sung HTTP hợp lý cho bằng chứng. Không chỉ trực tiếp tăng số securityVersion rồi coi là luồng đổi mật khẩu hoàn chỉnh.
7. Dùng role ID thật đã có (teacher/student/admin/... chữ thường theo schema), fixture email .invalid và DB test riêng, không tài khoản thật.
8. Xác minh timeout cấu hình khác default (ví dụ vài giây trong test) phản ánh maxInactiveInterval/expiry thực. Nếu @EnableJdbcHttpSession khiến property bị bỏ qua, sửa cấu hình nhỏ nhất để timeout/cleanup được áp dụng. Không chỉ sửa YAML rồi suy thành đạt.

Có thể tắt health mail/Redis trong profile test để cách ly ngoài T03, ghi rõ; không bật Redis hoặc lấy health isolation làm chứng cứ toàn hệ thống đã chạy không Redis. Chỉ stop app/port/process do test sở hữu, không taskkill toàn bộ Java/PostgreSQL.

## Kiểm thử và đầu ra

Chạy các ca mới hoặc bị ảnh hưởng trước. Không chạy lặp toàn bộ 154 ca chỉ để tái tạo báo cáo; nếu có đổi nền security/session chung cần full regression thì chạy một lượt sau cùng, ghi lý do. Maven/fork384MB, một fork; không chiếm GUI/desktop.

Giữ nguyên artifacts T03 lượt0. Bàn giao A-T03-R1-REPORT.md, A-T03-R1-TESTS.json, A-T03-R1-FILES.json, A-T03-R1-logs/. Ghi transport từng nhóm, lifecycle server/cổng, exit codes/counts, DB proof và hash input/output sau test. Bỏ mọi lời khẳng định vượt bằng chứng; ca chưa chạy ghi PENDING.

Làm xong STOP ở READY_FOR_REVIEW hoặc BLOCKED; người dùng báo Codex nghiệm thu. Không tự chuyển ticket.
