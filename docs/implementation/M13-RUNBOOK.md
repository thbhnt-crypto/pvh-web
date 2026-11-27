# M13 — Vận hành và kiểm tra bàn giao

Ngày 01/11/2026. Đây là hướng dẫn chạy các cổng còn chờ, không phải biên bản nghiệm thu thành công.

## Kiểm tra cục bộ không Docker

Chạy từng nhóm một, không song song trên máy 8 GB RAM.

```powershell
npm --prefix frontend run lint
npm --prefix frontend run test -- --maxWorkers=1
npm --prefix frontend run build
npm --prefix frontend run test:e2e:smoke
cd backend
$env:MAVEN_OPTS='-Xmx384m'
.\mvnw.cmd test -q '-DargLine=-Xmx384m' '-DforkCount=1'
```

Trong venv Python 3.12 đã cài `requirements.txt`, từ `ai-service/`:

```powershell
python -m pytest -q tests ../infra/scripts/test_load_test.py
```

JUnit XML: `backend/target/surefire-reports/`; log cục bộ: `backend/target/local-test-run.log`, `frontend/unit-latest.log`, `frontend/build-latest.log`, `frontend/browser-latest.log`, `frontend/browser-notification-retest.log`. Log/build output bị gitignore; bảng nghiệm thu ghi nhận kết quả chính.

## Tích hợp khi dịch vụ thật đã sẵn sàng

Hiện tạm hoãn Docker theo yêu cầu; chưa chạy các lệnh này.

- Backend: `./mvnw test -DliveIntegration=true` kích hoạt Testcontainers opt-in.
- Gateway: đặt `GATEWAY_URL` rồi chạy `npm --prefix frontend run test:integration:gateway`. Suite này không mock API, nhưng smoke gateway chưa thay thế toàn bộ luồng người dùng.
- Thực hiện từng kịch bản trong TEST-PLAN: dữ liệu thật trên DB kiểm thử riêng, nhiều tài khoản, đọc lại sau F5, cross-scope/403, thay quyền trong phiên, thu hồi PH, đổi phiên, tải tệp, phê duyệt đồng thời, Quiz đồng thời.
- Đối chiếu các biến môi trường Java/Python/worker khi nối hạ tầng; compose M01 chưa được xác nhận có đủ cấu hình mới của M10–M12.

## Tải nghiệp vụ và AI

Công cụ chuẩn thư viện Python: `infra/scripts/load_test.py`. Chuẩn bị JSON riêng chứa **50 tài khoản demo khác nhau**, có mật khẩu và paths nghiệp vụ hợp lệ; không commit file chứa mật khẩu. Ví dụ cấu trúc một account: `{username,password,paths:["/api/v1/dashboard","/api/v1/notifications/unread-count"]}`. Các account phải được tạo trước, có quyền và không bị bắt đổi mật khẩu.

```powershell
python infra/scripts/load_test.py --base-url http://127.0.0.1:8088 --accounts D:/private/business-accounts.json --seconds 60 --output business-load.json
```

50 người đăng nhập, cùng bắt đầu sau barrier, cookie/CSRF riêng, có think time 250 ms. p95 tính cả request lỗi. Mục tiêu p95 <1 giây, lỗi <1%. Không dùng endpoint health thay cho toàn bộ nghiệp vụ; chọn mix paths phù hợp với từng vai trò.

AI dùng 5 tài khoản, mỗi account thêm `question`, cờ `--ai`; mặc định bị chặn nếu không có `ALLOW_PAID_LLM=true`. **Chưa được phép chạy LLM trả phí trong lần bàn giao này**, không đặt biến đó để vượt qua. Mục tiêu p95 <15 giây, câu trả lời phải có trích dẫn và không từ chối. Kết quả từ chối được xem là thất bại của bài tải QA đã chọn, không phải lý do tự nới quyền tài liệu.

## Sao lưu và diễn tập khôi phục

Các script PowerShell chỉ được kiểm tra cú pháp, chưa chứng minh khôi phục thành công.

1. Cấu hình PostgreSQL CLI (`PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD`) và MinIO `mc` alias ngoài script. Lưu secret JWT/mail trong kho cấu hình được bảo vệ riêng; không đưa chúng vào manifest công khai.
2. Dừng toàn bộ ghi nghiệp vụ và AI ingestion để có snapshot nhất quán. Chỉ khi đã xác nhận mới đặt `MAINTENANCE_CONFIRMED=true`.
3. `backup.ps1 -OutputDirectory <thư mục mới> -MinioAlias <alias> -Bucket <bucket>`: pg_dump custom, sao chép object hiện hành, SHA-256 từng file. `mc mirror` không bảo toàn lịch sử version/metadata của bucket; phạm vi backup ở đây là dữ liệu ứng dụng hiện hành.
4. `restore-drill.ps1 -BackupDirectory <backup> -TargetDatabase restore_<id> -MinioAlias <alias> -TargetBucket restore-<id>`: mặc định chỉ kiểm tra hash và in kế hoạch.
5. Cờ `-Execute` tạo DB/bucket mới có tên riêng; không ghi đè đích cũ. Đổi bucket trong metadata DB khôi phục, đối chiếu hash object. Các đích được giữ để kiểm tra.
6. Kiểm tra count từng bảng, đăng nhập/đọc điểm theo quyền, hồ sơ, tệp, audit/outbox, cấu hình giải mã mail, và thời gian <15 phút. Chỉ khi đủ chứng cứ mới đổi trạng thái nghiệm thu. Script luôn để `accepted=false` và `databaseApplicationQueriesVerified=false` vì bản thân script chưa kiểm tra các luồng ứng dụng.

## Đánh giá RAG 240 câu hỏi

`python -m app.evaluate_rag` chạy offline từ `ai-service/`, **không gọi LLM**. Ba file JSON array phải có đúng 240 id khớp nhau:

- Questions: `id`, `text`, `reviewed:true`, `answerable:boolean`; có cả câu trong phạm vi và ngoài phạm vi.
- Responses được ghi từ hệ thống thật: `id`, `questionSha256` (UTF-8 exact text), `recordedAt`, `answer`, `refused:boolean`, `citations:[{sourceId,revision,...}]`.
- Reviews do người chấm đối chiếu tài liệu: `id`, `reviewer`, `responseSha256`, `correct:boolean`, `unauthorizedDisclosure:boolean`, `citationSupports:[boolean,...]` khớp từng trích dẫn. Hash response dùng JSON `ensure_ascii=False`, `sort_keys=True`, `separators=(',',':')`, UTF-8.

```powershell
python -m app.evaluate_rag --questions D:/private/rag-questions.json --responses D:/private/rag-responses.json --reviews D:/private/rag-reviews.json --output D:/private/rag-evaluation.json
```

File output phải chưa tồn tại. Pipeline kiểm tra hash/đủ mẫu và tính accuracy trên tập có thể trả lời, citation support, tỷ lệ từ chối ngoài phạm vi, số disclosure. Câu từ chối hoặc câu không có nguồn hợp lệ không được tính đúng. Mục tiêu 85% đúng/90% nguồn hỗ trợ, disclosure phải bằng 0. Phải làm riêng các ca thu hồi quyền/tài liệu giữa request và prompt injection trên hệ thống thật; output không tự coi chúng đã đạt.

Chưa có bộ câu hỏi/đáp án/chấm thật, nên chưa có báo cáo chất lượng RAG.

## Nghiên cứu M12

Theo M12-RESEARCH-RUNBOOK: dữ liệu được duyệt, group split, chuẩn bị encoder cục bộ, 21 run CPU tuần tự, lưu manifest/checkpoint/báo cáo. Validation chọn ngưỡng và phiên bản; test chỉ báo cáo. MLP latency không bao gồm encoder/network; phải đo toàn luồng trước khi kết luận <50 ms.

## Bàn giao

Đối chiếu `M13-ACCEPTANCE.md`, báo cáo 6 chương và demo 10 bước. Chỉ ghi video khi hệ thống live có dữ liệu demo rõ ràng; không gắn nhãn video mock là E2E. Không commit/push/publish nếu chưa có yêu cầu mới.
