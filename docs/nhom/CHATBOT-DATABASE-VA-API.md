# Database chatbot và cách cắm API

## Database đã dùng

Ứng dụng dùng **PostgreSQL 17 + pgvector**, database `thptphanvanhon`, local `127.0.0.1:55432`. Chatbot dùng chung database của website, với bảng tri thức riêng; không cần một database phụ không được ứng dụng sử dụng.

Đã nạp 12 nguồn hướng dẫn DEMO thông qua quy trình CMS → công bố → duyệt tri thức → worker nhập. Các chủ đề gồm đăng nhập, quên mật khẩu, liên kết phụ huynh, xem điểm/lịch, xin phép, bài tập, Quiz, thư viện, nộp/tra cứu hồ sơ và điều hướng tuyển sinh. Không có học phí/chỉ tiêu/thời hạn chính thức hoặc hồ sơ cá nhân giả trong corpus này.

- Bản dữ liệu chỉnh sửa được: `data/chatbot-demo-v1/corpus.json`, `documents/`.
- Tạo schema tự động bằng Flyway trong `backend/src/main/resources/db/migration/`.
- Nạp dữ liệu qua API: `ai-service\.venv\Scripts\python.exe -X utf8 infra/scripts/seed-chatbot-demo.py` khi web/Java/AI worker đã sẵn sàng. Script từ chối ghi đè nguồn đã bị sửa/thu hồi, không âm thầm khôi phục nguồn bị tắt.
- Kiểm dữ liệu bằng SQL chỉ đọc: [chatbot-inspect.sql](chatbot-inspect.sql).
- Bản dump có cả dữ liệu website và kho chatbot: `D:\pvh-native\database-chatbot-demo-20261112\database.dump`. Giữ cùng `manifest.json` và `objects/`; không đưa vào Git hay công khai vì có dữ liệu ứng dụng/tài khoản.

Để lấy thông tin đăng nhập database, đọc `.env` trên máy. Khi dùng script backup/restore với cấu hình cũ, đặt `NATIVE_PG_BIN=D:/pvh-native/postgres17/pgsql/bin` trong `.env` hoặc môi trường PowerShell để tìm được công cụ PostgreSQL. Không chép các secret vào tài liệu hoặc frontend. Bản dump không thay thế phần cài PostgreSQL/pgvector, mã nguồn, bộ mã hóa local và cấu hình riêng của máy mới.

## Bảng dữ liệu và luồng

```text
content_posts / documents (nguồn gốc đã công bố)
             ↓ người có quyền duyệt tri thức
knowledge_sources → ai_ingestion_jobs (hàng đợi PostgreSQL)
             ↓ worker đọc/chia đoạn/mã hóa
knowledge_chunks (văn bản + vector 384 chiều)
             ↓ tìm đoạn phù hợp + Java kiểm quyền/phiên bản
trích hướng dẫn DEMO hoặc gọi API tổng hợp → kiểm lại nguồn → giao diện
```

Không gửi nguyên database cho API. Dữ liệu cá nhân dùng `/api/v1/ai/personal-tools`, kiểm quyền theo học sinh/con/lớp; không trộn vào `knowledge_chunks`.

## Khi chưa có API key

Giữ `LLM_ENABLED=false`. Tìm tài liệu vẫn hoạt động bằng bộ mã hóa local. Với câu hỏi ASK và nguồn DEMO phù hợp, chatbot trả hướng dẫn từ database, gắn nhãn `DEMO_EXCERPT` và dẫn nguồn; không nói đây là câu trả lời do API sinh.

Trường hợp không có căn cứ sẽ yêu cầu làm rõ/từ chối. Tài liệu thật ngoài cơ chế trích DEMO, tóm tắt và soạn nháp cần provider để sinh câu trả lời.

## Khi có API key

Điền riêng trong `.env` tại máy chạy Python:

```dotenv
LLM_ENABLED=true
OPENAI_API_KEY=<key riêng của bạn>
OPENAI_MODEL=<model tài khoản được phép dùng, hỗ trợ Responses và Structured Outputs>
```

Dừng và khởi động lại các dịch vụ từ thư mục gốc để nạp cấu hình:

```powershell
.\infra\scripts\native-demo.ps1 -Action Stop
.\infra\scripts\native-demo.ps1 -Action Start -SkipBuild -WithAI
```

Sau đó thử một câu hỏi có nguồn và kiểm kết quả `answerMode=GENERATED` cùng dẫn nguồn. Không chỉ nhìn câu văn trôi chảy rồi kết luận API đã chạy. Adapter hiện dùng **OpenAI Responses API**; API dùng giao thức khác cần chỉnh adapter, không chỉ thay key. Cấu trúc JSON có schema theo [tài liệu Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=responses).

| Tình huống | Hành vi |
|---|---|
| API tắt, nguồn DEMO hợp lệ | Trích hướng dẫn database |
| Bật API nhưng thiếu key hoặc model | Báo chưa đủ cấu hình, không gửi yêu cầu provider |
| Bật API và có đủ trường cấu hình | Đi qua adapter sinh câu trả lời; key/model/network vẫn có thể lỗi |
| API lỗi hoặc dẫn nguồn không hợp lệ | Báo lỗi, không phát hành câu trả lời giả |
| Nguồn bị tắt, thu hồi hoặc thay phiên bản | Không trả nguồn cũ không còn hợp lệ |

`POST /internal/ai/capabilities` là API nội bộ có chữ ký, chỉ trả cờ bật/đủ trường cấu hình. Nó không xác nhận key hợp lệ hay tài khoản có tiền; frontend không gọi trực tiếp endpoint này.

## Thay bằng tài liệu trường thật

1. Người phụ trách đọc và xác nhận tài liệu được phép dùng, không chứa điểm/hồ sơ cá nhân.
2. Việt đưa tài liệu/bài viết vào ứng dụng và công bố theo quyền.
3. BGH/thủ thư vào quản lý nguồn, chọn nguồn hợp lệ, xác nhận và chờ `READY`.
4. Trí tắt các nguồn DEMO tương ứng, cập nhật policy DEMO theo phạm vi đã được trường xác nhận; điều chỉnh nhãn DEMO trên giao diện cùng đợt chuyển dữ liệu.
5. Kiểm vài câu hỏi thực tế, trường hợp thiếu thông tin, ngoài phạm vi và mở nguồn. Không mặc định ngưỡng tìm kiếm DEMO phù hợp mọi dữ liệu thật.

## Kiểm bản sao và phục hồi

Đọc dump bằng `pg_restore --list`; xác minh checksum dump/tệp bằng script có sẵn. Kiểm tra không ghi dữ liệu:

```powershell
.\infra\scripts\restore-drill.ps1 `
  -BackupDirectory 'D:\pvh-native\database-chatbot-demo-20261112' `
  -TargetDatabase 'chatbot_demo_restore_test' `
  -TargetFileRoot 'D:\pvh-native\chatbot-demo-restore-files' `
  -EnvFile '.env'
```

Lệnh trên không có `-Execute`, chỉ xác minh và lập phương án. Nếu thực sự phục hồi thử, phải chọn database `_test` và thư mục mới, dừng ghi nghiệp vụ/worker, đặt `MAINTENANCE_CONFIRMED=true`, rồi thêm `-Execute`. Không dùng database hiện hành làm đích. Sau phục hồi còn cần trỏ ứng dụng thử vào DB/tệp mới để kiểm đăng nhập/đọc tệp; việc xác minh checksum không thay cho bước này.

Các kiểm tra adapter dùng client giả lập, không tốn tiền API. Chưa nghiệm thu provider thật vì chưa có key/model thật được cấu hình.
