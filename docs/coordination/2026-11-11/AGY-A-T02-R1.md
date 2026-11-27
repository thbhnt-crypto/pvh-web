# AGY-A — T02 R1: Khép nền PostgreSQL và sửa lỗi review

Codex đã nghiệm thu lượt 1: CHƯA ĐẠT. Đọc C-REVIEW-01.md, phần A. Chỉ tiếp tục T02 trong phiên hiện tại; chưa chuyển T03. Không AGY/CLI worker mới, CUA, điều khiển desktop hoặc lịch theo dõi.

## Ownership

Giữ whitelist của AGY-A-T02.md: backend test/config/datasource, phần test trong pom.xml, infra/scripts/pg-native-* và báo cáo A-*. B chỉ sửa artifact B-*; không đụng source của B hay ma trận.

Mở rộng có chủ đích cho R1: được chuẩn bị PostgreSQL17 native và pgvector của riêng dự án tại D:/pvh-native/postgres17/ và thư mục data/log/test bên trong, dùng cổng riêng như 55432, chỉ bind localhost. Có thể chạy tiến trình PostgreSQL native để làm T02; lệnh cấm worker/daemon trong phiếu trước nói về agent/điều phối, không cấm database của dự án.

Không sửa machine PATH/Windows services, không installer GUI/UAC, không đụng C:/Program Files, DB/volume khác, .env thật hoặc file source ngoài whitelist. Dùng binary/source từ nhà cung cấp/chủ dự án chính thức, kiểm tra phiên bản và provenance/hash; không chạy DLL không rõ nguồn. Không Docker/Redis/SQLite/H2 thay PG.

## Sửa và xác minh

1. Giữ log lượt 0. Sửa số liệu: unit run có 145 tổng, 10 skip, 0 lỗi ⇒ 135 pass. JSON và báo cáo cùng một định nghĩa. Số input hash thực tế là 22, không phải 16.
2. Preflight phải kiểm major PG=17 và có đủ vector + uuid-ossp ở từng DB đích; query thành công nhưng thiếu extension phải fail. Tránh psql chờ nhập password tương tác; xử lý kết nối có timeout/đóng socket.
3. Setup dùng psql fail-fast ON_ERROR_STOP, không báo thành công nếu CREATE EXTENSION hoặc câu SQL giữa script lỗi; không ghi đè DB có sẵn.
4. Diagnostic JDBC không echo URL thô có query credential/password; thêm kiểm tra hồi quy che secret. Giữ guard DB test và các assertion nghiệp vụ.
5. Khảo sát hướng portable/user-space thay cho kết luận phải có Administrator chỉ từ installer EDB. Nếu có thể, khởi tạo instance PG17 riêng, pgvector và DB riêng an toàn. Không được suy có quyền admin chỉ vì profile AGY đã được Allow.
6. Chạy migrate V1–V14 hai lần, Hibernate validate, một transaction rollback và restart giữ dữ liệu trên PG thật. Chạy các integration đã từng skip khi dependency phù hợp; Redis chưa thay là dependency T03, nếu cần thì cách ly phần Redis trong test profile, không giả lập PG hoặc xóa assertion.
7. Chạy test hẹp cho code/script vừa sửa và ca live mới được mở khóa. Không lặp full 135 unit khi không có thay đổi liên quan; nếu cần full run do nền test chung đổi thì ghi lý do. Maven/fork 384 MB, một fork; không đồng thời browser/AI.

Nếu không có bản portable/pgvector/build tools phù hợp hoặc gặp quyền ngoài phạm vi: hoàn thiện các sửa độc lập, báo BLOCKED chính xác với lệnh lỗi/nguồn đã kiểm tra và lựa chọn còn lại, dừng. Không tự chuyển ticket hoặc đổi sang Docker.

## Đầu ra và dừng

Tạo A-T02-R1-REPORT.md, A-T02-R1-TESTS.json, A-T02-R1-FILES.json; raw log A-T02-R1-logs/. Lưu report/log lượt trước nguyên trạng, hoặc bản R0 trước khi cập nhật file tổng hợp. Phân biệt pass/fail/skipped/negative test/blocked. Hash tất cả file sửa và input thực sự được test sau khi kết thúc. Nêu lệnh start/stop đúng instance/cổng do dự án sở hữu, không lộ secret.

Làm xong dừng ở READY_FOR_REVIEW hoặc BLOCKED; người dùng báo Codex nghiệm thu. Không chạy tiếp T03, không mở thêm agent.
