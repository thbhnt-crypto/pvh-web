# AGY-A — T03: Session JDBC thật trên PostgreSQL native

T02 R1 đã ACCEPTED, xem C-REVIEW-02.md. Nhận đúng T03 trong phiên A hiện tại; không tự chuyển T04 hoặc mở agent/CLI worker nền, CUA/desktop/automation. Người dùng báo Codex nghiệm thu khi bạn làm xong.

## Baseline và ownership

- Source T02 đã đóng băng: D:/pvh-handoff-20261111/accepted-T02-R1/; manifest ở thư mục cha, bản gốc làm việc vẫn D:/đồ án chuyên ngành.
- PG thật: D:/pvh-native/postgres17/, 127.0.0.1:55432, PG17.4 + vector0.8.7; DB demo thptphanvanhon, DB test thptphanvanhon_test. Không để test ghi nhầm DB demo.
- Được ghi: backend/pom.xml; backend/src/main/resources/application*.yml; core/security/SecurityConfig.java, UserPrincipal.java, SecurityVersionFilter.java nếu cần trực tiếp cho session; modules/auth/service/AuthService.java nếu cần; tests auth/session/security và cấu hình test liên quan; báo cáo A-T03-*.
- Điều phối cấp số độc quyền: backend/src/main/resources/db/migration/V15__jdbc_sessions.sql. Không tạo V16 trở lên, không sửa V1–V14 hoặc checksum cũ.
- Không sửa frontend, ai-service, rate limiter/site stats, các module học vụ/CMS/seeder, root env thật/README/launcher hoặc B-*.
- B đang sửa tài liệu, source READ ONLY theo snapshot T02; không có file ghi chung.

## Mục tiêu sửa

1. Đọc session/auth/security/callers và tests, dùng cơ chế Spring Session JDBC đúng với dependency Spring Boot đang có; tham khảo schema JDBC đi kèm thư viện nếu cần. Không chỉ đổi tên config mà chưa có repository hoạt động.
2. Thay spring-session-data-redis bằng spring-session-jdbc; tạo bảng session/attributes và index qua Flyway V15, init schema tự động không được cạnh tranh với migration. Session không dựa Redis.
3. spring-boot-starter-data-redis và Redis host config có thể còn cho PublicRateLimiter/SiteStatisticsService đến T04, không tự sửa hai service hoặc tuyên bố gỡ toàn bộ Redis ở T03. Không bật Redis để test session. Phân biệt Redis session với Redis dependency của chức năng khác.
4. Giữ cookie SESSIONID/HttpOnly/SameSite, CSRF, rotate session ID, chống session fixation, serialization không lưu password hash, securityVersion và rule bắt đổi mật khẩu. Local HTTP dùng cookie-secure=false trong profile local/test; không hạ bảo vệ mặc định ngoài local.
5. TTL và cleanup session rõ, phiên hết hạn/logout bị vô hiệu phía server; restart không làm mất phiên JDBC còn hạn.
6. Chuẩn hóa config local/test cho port native qua cấu hình truyền vào; không sửa machine PATH/service, .env thật hoặc dữ liệu tài khoản người dùng.

## Tự nghiệm thu bắt buộc

Chứng minh bằng HTTP thật và PG thật, dùng test data thuộc DB test:

- V15 migrate trên nền V1–V14, chạy lần hai không tạo lại bảng hoặc xóa dữ liệu.
- Login nhận SESSIONID, ID được xoay; GET /auth/me với cookie như một lần F5 vẫn đúng user/grants; thuộc tính session thực sự có trong PostgreSQL.
- Tắt/khởi động lại tiến trình hoặc application context rồi gửi lại cookie cũ: phiên còn TTL vẫn dùng được. Không chỉ save/load repository rồi gọi là restart app.
- Logout → cookie cũ không dùng lại; timeout/expired → từ chối; cleanup không xóa phiên còn hạn.
- Đổi password, đổi quyền và disable user: phiên cũ bị vô hiệu theo đúng securityVersion; không phá current-session behavior đã có.
- Thiếu/sai CSRF trên thao tác ghi vẫn bị chặn; không mất cookie flags hoặc phân quyền.
- Không có Redis server/6379 trong các ca session; nếu tắt health Redis/mail trong test thì nêu rõ đó là cách ly dịch vụ ngoài T03, không nhận hệ thống toàn phần đã UP.

Chạy test hẹp trước, bổ sung integration cần thiết. Chỉ lặp full suite một lượt nếu thay đổi nền auth/session ảnh hưởng chung và ghi lý do; không lặp full run vô cớ sau khi đã đạt. Máy 8GB: Maven/fork khoảng384MB, một fork; browser nếu cần chỉ headless một worker, không chiếm desktop.

## Bàn giao và dừng

A-T03-REPORT.md, A-T03-TESTS.json, A-T03-FILES.json, raw log A-T03-logs/. Ghi lệnh/cwd/runtime, exit code, pass/fail/skipped, proof PostgreSQL và HTTP, hash file sửa + input sau test. Không lộ cookie/token/password vào báo cáo.

Mọi ca chưa thực chạy hoặc chỉ mock ghi đúng PENDING. Làm xong dừng READY_FOR_REVIEW hoặc BLOCKED, không tự chuyển ticket. Không thay/sửa bằng chứng T02 R1 đã được chấp nhận.
