# Triển khai trực tiếp: nền tảng PostgreSQL và lưu tệp local

Ngày: 11/11/2026. Phạm vi đầy đủ của kế hoạch 40 ticket được giữ nguyên. Đây là tiến độ có bằng chứng, chưa phải nghiệm thu toàn bộ dự án.

## Đã thay đổi

- T04: PublicRateLimiter dùng UPSERT PostgreSQL; site visitor dedup theo ngày Việt Nam và fingerprint băm, count online distinct qua mốc ngày. V16 tạo bảng/index. Bỏ Spring Data Redis dependency/config và nhãn Redis trong dashboard/health type frontend.
- T05: nonce dùng INSERT ON CONFLICT và TTL65s; giữ JWT binding/body/path/method/issuer/audience/subject/scope và hạn60s. V17 lưu nonce. DB lỗi fail closed503.
- T06: V18 lưu job theo unique(source_id,revision), claim SKIP LOCKED, lease60s và token mới khi reclaim; heartbeat mỗi15s có deadline300s; tối đa3 lần xử lý, backoff5/10s. Job mất worker sau lần3 được chốt FAILED mà không xử lý lần4. Payload được xóa khi terminal; quản trị duyệt lại có thể đưa job FAILED/STALE/CANCELLED vào queue.
- Worker khóa source trước job khi commit/fail; kiểm tra nguồn còn enabled/revision đúng và lease_token còn hiệu lực. Chunks, trạng thái nguồn và DONE commit chung transaction. Worker cũ không được thay chunk/trạng thái. disable nguồn hủy job và xóa payload/token. API vẫn202/jobId; DONE idempotent trả READY. Dispatcher giữ PENDING khi mất kết nối để lần poll sau thử lại; chỉ cập nhật trạng thái từ PENDING.
- Không FK từ job tới nguồn: backend giữ source FOR UPDATE khi gọi enqueue; FK sẽ có nguy cơ chờ khóa chéo HTTP. Worker xác minh nguồn trong transaction cuối. Hàng job không phải bằng chứng nguồn còn được phép sử dụng; ACL retrieval vẫn được giữ.
- Xóa Redis/RQ imports/requirements/queue probes cũ; readiness Python kiểm tra PostgreSQL cùng sự tồn tại bảng queue/nonce, không tải model.
- T07: LocalFileStorageService là provider mặc định, MinIO chọn rõ bằng app.storage.provider=minio. Nội dung dùng UUID làm key trong root cấu hình; tên gốc chỉ là metadata. Kiểm tra root/junction/symlink, object key/provider, MIME format, stream size và foundation50MB; SafeFileUpload vẫn kiểm magic/MIME10MB tại trust boundary. Upload rollback dọn tệp; delete chỉ xóa nội dung sau DB commit. Download local qua FileController và ACL hiện hữu.

## Bằng chứng

Tất cả kiểm thử PostgreSQL ghi vào thptphanvanhon_test trên127.0.0.1:55432; không chạy integration vào DB demo.

| Log | Kết quả | Phạm vi |
| --- | --- | --- |
| C-T04-tests-live.log | 3 pass | Rate limit/visitor concurrent PG thật |
| C-T04-regression.log | 163 pass,0 fail/error/skip | Full backend sau T04, trước T05–T07 |
| C-T05-unit.log | 5 pass,1 deselected | Knowledge/JWT/unit nonce; ca live được chạy riêng |
| C-T05-migration.log | 3 pass | Flyway V17 + audit/outbox thật |
| C-T05-live.log | 2 pass,0 skip | Nonce concurrent/expiry PG thật và fail-closed unit |
| C-T06-migration.log | 3 pass | Flyway V18 + audit/outbox thật |
| C-T06-live.log | 23 pass,0 skip | 10 ca queue PG thật; 2 nonce; các unit health/worker/JWT/scoring. API TestClient là transport trong tiến trình, không gán nhãn TCP thật |
| C-T06-java.log | 7 pass | Unit dispatcher/AI; typed response READY, lỗi enqueue giữ pending, revision đổi bị từ chối |
| C-T07-tests.log | 20 pass | Lần đầu kiểm adapter local; chưa có ca junction |
| C-T07-junction.log | 0 test | Không tính đạt: Maven incremental dùng class cũ. Đã thay bằng clean build bên dưới |
| C-T07-clean-tests.log | 25 pass,0 fail/error/skip | Clean compile; 8 ca FS local+PG thật (bao gồm junction Windows), unit MinIO/SafeFileUpload/dispatch/AI |

Test queue có encoder/vector tổng hợp để kiểm transaction/fencing, không phải đánh giá embedding/model thật. Có subprocess độc lập enqueue/claim rồi thoát không ACK; job được process khác reclaim. Lỗi DB metadata và rollback là ca lỗi cố ý, log ERROR tương ứng không phải suite thất bại.

## Còn lại và giới hạn

- T08: BAT/env/CI/docs vẫn cần thay; chưa tuyên bố dự án đã chạy hoàn toàn không Docker. Không sửa .env thật hoặc tự di chuyển dữ liệu MinIO cũ. Adapter local sẽ từ chối metadata provider MinIO thay vì đọc sai tệp.
- T07 còn nghiệm thu các luồng upload/download theo từng vai trò và dữ liệu qua DB restart. Reconstruction service trong test không được gọi là DB restart.
- Chưa chạy full Python research/Torch trong venv mới; không hạ test nghiên cứu thành pass/skip giả. Chưa chạy full backend sau T06/T07 hoặc browser E2E.
- Filesystem và DB không có distributed transaction: crash sau commit trước xóa nội dung, hoặc crash giữa ghi nội dung và ghi metadata, có thể để tệp orphan; không tự xóa tệp chưa đối soát. Backup/reconciliation vẫn thuộc T38.
- Encoder local/model dataset thật, quy trình nghiệp vụ còn thiếu và nghiệm thu cuối vẫn tiếp tục theo kế hoạch gốc. Không khởi động AGY/CUA/automation hay commit/push.
