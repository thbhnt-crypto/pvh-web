# AGY-A — T02: PostgreSQL native và nền kiểm thử

Lệnh giao việc của người dùng ngày 11/11/2026: bắt đầu kế hoạch, chia việc không chồng chéo, worker tự test và giao bằng chứng; làm xong thì dừng, người dùng sẽ gọi Codex nghiệm thu. Không tự chuyển ticket.

Bạn là profile A trong terminal hiện tại. Chỉ thực hiện T02 trong lượt này. Không mở thêm AGY/agent, không chạy daemon/automation hoặc CLI worker nền, không điều khiển GUI/chuột/bàn phím.

## Baseline và phạm vi

- Project: D:/đồ án chuyên ngành.
- Baseline PVH-20261111-HANDOFF-01; snapshot 562 file đã đối chiếu SHA256 tại D:/pvh-handoff-20261111/baseline; manifest ở D:/pvh-handoff-20261111/manifest.json.
- Có nhiều file untracked và thay đổi người dùng. Không git reset/clean/stash, commit/push, di chuyển/xóa source, xóa DB/volume hoặc bật Docker/Redis.
- Lượt đầu dùng chung project theo whitelist không giao nhau: A sửa nền PostgreSQL/backend; B chỉ đọc source và ghi ma trận tài liệu. B không chạy build/test nặng.
- Được sửa: backend/pom.xml CHỈ phần Testcontainers/test configuration cần cho T02; backend/src/test/**; backend/src/main/resources/application-local.yml hoặc cấu hình local tương đương cần thiết; file hỗ trợ PG native trong infra/scripts có tên pg-native-*; tài liệu/bằng chứng có tiền tố A- trong docs/coordination/2026-11-11/.
- Các application.yml/application-demo.yml đang có chỉ sửa phần datasource nếu chứng minh cần thiết; không sửa cấu hình session/Redis trong T02. Không sửa frontend, ai-service, docs/implementation, README, SETUP, launcher chung, .env thật, V1–V14, hoặc file báo cáo B.
- Không tạo migration mới trong T02. Nếu cần schema bổ sung, ghi yêu cầu cụ thể để Codex cấp số.

## Mục tiêu và thứ tự làm

1. Đọc T02 trong docs/implementation/AGY-BACKLOG-2026-11-11.md và kế hoạch KE-HOACH-HOAN-THIEN-KHONG-DOCKER-REDIS-2026-11-11.md, V1–V14, AbstractIntegrationTest, application-test và các test opt-in.
2. Kiểm tra PG17/psql/pg_dump/pgvector có sẵn ở đâu; thiếu PATH không đồng nghĩa chưa cài. Không đọc/in secret/token trong log.
3. Chuẩn bị PostgreSQL native, ưu tiên bản sẵn có hoặc instance riêng của dự án, DB demo/test tách biệt. Không đụng DB hay dịch vụ khác. Nếu phải cài cần quyền hệ thống hoặc một bước ngoài phạm vi, báo BLOCKED với lỗi thực, không tự dùng Docker thay thế.
4. Kiểm chứng extension vector và uuid-ossp; Flyway đủ V1–V14 trên DB test mới; Hibernate validate; migrate lần hai không đổi dữ liệu.
5. Chuyển nền integration test khỏi Testcontainers sang PG thật nhận cấu hình môi trường. Chặn trỏ nhầm DB demo và kiểm tra rõ khi thiếu DB test. Giữ assertion transaction/rollback, CSV, concurrency, Quiz; không xóa/skip assertion để xanh.
6. Chạy test phù hợp chứng minh PG thật và migration/rollback; Maven/fork tối đa khoảng 384 MB, một fork, chạy tuần tự vì máy RAM 8 GB. Không chạy full build/browser/AI đồng thời.
7. Redis/session chưa được thay ở T02: không coi default app đã hoàn tất P1; nếu full boot bị Redis chặn thì ghi đúng dependency T03/T04, vẫn hoàn thiện các kiểm chứng DB độc lập có thể làm. Không mock PG để nghiệm thu.

## Bàn giao bắt buộc và điểm dừng

- Tạo A-T02-REPORT.md: trạng thái READY_FOR_REVIEW hoặc BLOCKED; điều đã làm, phần còn thiếu, file sửa, cách cấu hình không chứa mật khẩu, rủi ro.
- A-T02-TESTS.json: từng lệnh, cwd, runtime, bắt đầu/kết thúc, exit code, pass/fail/skipped, mức unit/mock/live, đường dẫn raw logs, DB đích an toàn đã ẩn secret.
- A-T02-FILES.json: SHA256 của tất cả file đã sửa và các file source/config làm đầu vào cho bài test chính; ghi hash sau khi test xong để Codex đối chiếu, tránh chạy lại cùng một kiểm tra khi source không đổi.
- Lưu log test không chứa secret; SQL đối chiếu migrations/extensions và dữ liệu trước/sau có thể tái kiểm tra.
- Không báo đạt nếu test chưa chạy, bị skip, chỉ mock hoặc chỉ parser pass. Một lỗi ngoài phạm vi phải được nêu chính xác.
- Sau bàn giao, dừng tại terminal hiện tại và chờ người dùng/Codex. Không tự nhận T03, không tự tích hợp phần của B.

Người dùng muốn worker tự test đầy đủ phần được giao; Codex sẽ đọc diff/log/hash để nghiệm thu, chỉ bổ sung kiểm tra khi tích hợp hoặc có bằng chứng thiếu.
