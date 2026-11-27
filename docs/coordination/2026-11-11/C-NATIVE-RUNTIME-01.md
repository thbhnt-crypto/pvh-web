# Bộ chạy native đã kiểm chứng — 11/11/2026

Phạm vi: T08, tích hợp T03–T07. Giữ nguyên mục tiêu hoàn thiện toàn bộ nghiệp vụ theo kế hoạch40 ticket. Không coi khởi động được là nghiệm thu144 chức năng.

## Thay đổi

- `CHAY-WEB-DEMO.bat` gọi `native-demo.ps1`; không gọi Docker/Redis hoặc Express. Source Compose/Dockerfile cũ được chuyển nguyên sang `infra/archive/docker/*.disabled`.
- Launcher nạp `.env` bằng parser literal, dùng PostgreSQL17/pgvector loopback, tệp local và Mailpit native. Java chạy JAR tương đối để hỗ trợ thư mục có dấu. Frontend phục vụ bundle bằng Vite preview, cùng origin API proxy theo SERVER_PORT.
- `-WithAI` thêm FastAPI và worker PostgreSQL. `PYTHONUTF8/PYTHONIOENCODING` được đặt cho tiến trình AI. LLM/ingestion vẫn tắt theo mặc định; không tải encoder hoặc gọi provider trong lần kiểm này.
- Status/Stop xác minh PID, CIM CreationDate và executable. Stop dừng cây tiến trình đã xác minh, bao gồm child interpreter của Windows venv; không kill theo cổng. PostgreSQL được giữ sau Stop.
- `.env` thật được backup tại `.env.before-native-20261111`, sau đó chỉ cập nhật các khóa kết nối/provider/port cần thiết và loại khóa REDIS_ đã lỗi thời. Secret cũ được giữ, không in ra log. Cả hai file được Git ignore.
- `.env.example`, SETUP/README/hướng dẫn được cập nhật. Hai workflow backend/AI dùng PostgreSQL native trên cluster test55432; script CI không tạo services container. Chưa chạy workflow trên GitHub vì không có yêu cầu push.
- Mailpit v1.33.1 được cài ngoài source tại D:/pvh-native/mailpit. SHA256 archive: `0bcf8f1e7c21005b30c206064ff2f37dac602ef66774e558379d326f5673d652`, đã khớp digest từ GitHub release API.

## Bằng chứng hiện tại

| Hiện vật | Kết quả / phạm vi |
| --- | --- |
| C-T08-start.log | Build frontend/backend đạt; khởi động đầu lỗi đường dẫn JAR có dấu, đã sửa thành đường dẫn tương đối |
| C-T08-start-native.log | Web bundle/Java/Mailpit native khởi động thành công |
| C-T08-http-smtp-fixed.log | HTTP login + cookie CSRF qua proxy thật; SMTP thật tới Mailpit và đọc thư qua API. Lần `http-smtp.log` trước dùng sai masked token trong test, không tính đạt |
| C-T08-with-ai-fixed.log | Cả5 dịch vụ khởi động; đã sửa nhận diện process bằng CIM cho Python venv |
| test-native-env.ps1 | PASS parser literal, giá trị trống, identity đúng và từ chối PID với thời điểm tạo khác |
| C-T08-native-restart-final.log | PASS bundle/deep link/health, CSRF403, login, upload/download owner, anonymous401, cùng session/tệp qua restart backend/API/worker, Stop đóng cả5 cổng |
| C-T08-typecheck.log / C-T08-lint.log | Cả hai exit0 |
| C-T08-frontend-tests.log | 48 test /10 file pass; cảnh báo jsdom getComputedStyle không làm suite thất bại |
| C-T08-backend-regression-final.log | Clean compile +174 pass,0 failure/error/skip; PG thật trên DB test, gồm local storage và queue dispatch mới |
| C-T08-package.log | BUILD SUCCESS; khôi phục JAR sau clean test để có thể Start -SkipBuild |
| C-T08-python-regression.log | Full Python29 pass,0 skip; có Torch/research và queue/nonce PG thật. Các ca research dùng fixture thuật toán, không phải benchmark dữ liệu thật |
| C-T08-pip-check.log | No broken requirements found |
| CI YAML + ci-native-postgres.sh | YAML parse đạt; không có services container; Git Bash -n đạt. Đây không phải bằng chứng CI remote đã chạy |

Flyway kiểm độc lập: cả thptphanvanhon và thptphanvanhon_test ở V18,0 migration lỗi. Các test ghi nghiệp vụ của regression dùng DB `_test`; smoke upload dùng fixture tổng hợp trên DB demo, giữ tệp để kiểm tra.

## Các lỗi bộ kiểm tra đã xử lý

Các log thất bại được giữ nguyên, không sửa thành pass. `C-T08-native-restart.log` timeout vì subprocess capture pipe được tiến trình con Windows giữ; đã chuyển sang file log. `C-T08-native-restart-fixed.log` đã chứng minh session/tệp nhưng assertion stop HTTP gặp ConnectTimeout; bản cuối dùng danh sách socket LISTEN của OS và đạt. Lần clean backend đầu vướng JAR đang chạy; chạy lại sau khi smoke đã dừng, bản cuối174 pass.

## Còn lại

- Full Python requirements/Torch đã cài và full suite đạt; không gọi các unit AI là benchmark thực tế. Pip log lần cài có lỗi hiển thị cp1252 với đường dẫn tiếng Việt; sau đó cài hoàn tất exit0 và pip check đạt. Launcher và lệnh cài trong SETUP đã dùng UTF8.
- T07 còn nghiệm thu các luồng theo vai trò, lớp/môn và DB restart riêng. T09 tiếp theo: đủ persona/fixture40 HS, mail test và seed idempotent có chặn danh tính thật.
- Không commit/push/deploy hoặc bật AGY/CUA/automation. Sau smoke, các dịch vụ demo đã dừng, PostgreSQL được giữ.
