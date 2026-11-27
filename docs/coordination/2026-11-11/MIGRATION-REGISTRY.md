# Migration registry — 11/11/2026

| Migration | Chủ sở hữu | Trạng thái | Quy tắc |
| --- | --- | --- | --- |
| V1–V14 | Baseline | ACCEPTED tại T02 | Giữ nguyên checksum |
| V15__jdbc_sessions.sql | AGY-A / T03 | APPLIED TEST / ACCEPTED R1 | Giữ nguyên checksum; có bằng chứng HTTP TCP thật/session qua restart |
| V16__public_postgres_counters.sql | Codex / T04 | APPLIED TEST / VERIFIED | Counter, dedup visitor và rate limit đồng thời; full backend163 pass tại thời điểm T04 |
| V17__ai_request_nonces.sql | Codex / T05 | APPLIED TEST / VERIFIED | Nonce PostgreSQL live; giữ nguyên migration đã áp dụng |
| V18__ai_ingestion_jobs.sql | Codex / T06 | APPLIED TEST / VERIFIED CORE | Durable ingestion queue; không FK tới source để tránh enqueue deadlock với transaction Java; worker kiểm tra nguồn/revision khi commit |
| V19__emulation_request_id.sql | Codex learning_library / T24 | APPLIED DEMO / RESTORE CLONE | Unique actor/request UUID;2 request HTTP thật đồng thời trả cùng log, payload đổi409; không sửa V1–V18 |
| V20__score_change_evidence.sql | Codex / T15 | APPLIED MAIN / ISOLATED DEMO — VERIFIED R3 | Nullable FK tới stored_files và index; HTTP/UI minh chứng/ACL thật đạt; không sửa V1–V19 |
| V21__public_leadership_profiles.sql | Codex / T27 | APPLIED MAIN / ISOLATED DEMO — VERIFIED R4 | Hồ sơ công vụ riêng, mặc định ẩn; draft/public/role/ACL/version qua HTTP/UI thật |
| V22__teacher_workload_targets.sql | Codex / T26 | APPLIED MAIN / ISOLATED DEMO — VERIFIED R4 | Định mức theo GV/năm; giữ version khi bỏ; API/SQL/UI đủ-thiếu-vượt và null đúng |
| V23__administrative_appointments.sql | Codex / T20 | R7 — ngày hẹn hồ sơ | Hai cột DATE nullable cho hồ sơ và lịch sử; kiểm source V1–V22 và hash/count hồ sơ cũ trước/sau main trong C-public-workflows-main-preservation.log |
| V24 trở lên | Codex cấp sau | UNASSIGNED | Chỉ thêm migration mới khi có nhu cầu thực |

V1–V18 đã áp dụng cho demo và test. V19 đã qua Flyway trên demo và clone restore; DB test chuẩn sẽ nhận V19 khi chạy integration context lần tới, chưa chạy lại full integration trong lượt chốt web. Không sửa migration đã áp dụng. Không có AGY nào đang giữ quyền ghi migration.

R3 ngày12/11: V20 đã áp dụng trên main `thptphanvanhon` và DB cài thử `pvh_package_demo_20261111`; JPA validate/health đạt. Main có0 đề xuất sửa điểm trước cập nhật, số này được ghi rõ trong `C-v20-main-preservation.log`, không suy thành thử nghiệm bảo toàn nhiều hồ sơ. Các DB test/restore khác chưa được chạy lại V20 ở lượt này.

R4: V21/V22 đã áp dụng trên main và DB cài thử;20 migration cũ khớp SHA256 gói R3. Main có0 hồ sơ công khai/0 định mức tại lúc kiểm, không seed dữ liệu giả; fixture thật chỉ ở DB cài thử. DB test/restore khác chưa mở lại V21/V22.
