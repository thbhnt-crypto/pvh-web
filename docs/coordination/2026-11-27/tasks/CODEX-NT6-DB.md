# CODEX-NT6-DB — Chuẩn bị NT-6 Phần B (kiểm thử CSDL) + rà soát trích dẫn quy chế — trên DB RIÊNG

Giao 28/11 19:05. Codex đã xong M10, M11, M12B. Làm phần chuẩn bị nghiệm thu cuối theo `tasks/NT-6.md` **Phần B** + rà soát văn bản, **không đụng DB demo/bản chính**. Kết quả là minh chứng + đề xuất; mọi sửa vào module người khác gửi dạng đề xuất cho Claude.

## 1. Kiểm thử CSDL (master hiện tại, đến V48; M12A của AGY-BE sẽ là V49 — chạy lại phần migration khi Claude báo)
1. **Migration sạch:** DB trống → Flyway V1→cuối không lỗi; **nâng cấp** từ bản sao V35 (pg_dump của bản chính lúc trước KH5 nếu còn, hoặc dựng V35 + seed cũ) lên cuối: không lỗi, đếm dòng bảng cũ trước/sau khớp.
2. **Toàn vẹn:** 0 bản ghi mồ côi (khóa ngoại logic chưa có ràng buộc), 0 vi phạm ràng buộc nghiệp vụ (1 thẻ/người; 1 lượt chưa trả/bản sách; phòng thi ≤ sức chứa; không trùng phòng/giám thị/TKB/GV; sổ đầu bài không trùng tiết; khoản thu nộp ≤ phải nộp; hồ sơ tuyển sinh ↔ HS; quyết định TN ↔ rollover…), kiểu thời gian nhất quán `Asia/Ho_Chi_Minh`, **0 dữ liệu kiểm thử `kt_`/`KT-`/`[M8-E2E]`/`[M`…`-E2E]`** sau seed.
3. **Hiệu năng:** liệt kê truy vấn nặng mỗi phân hệ (danh sách lọc/phân trang, sổ điểm lớp, học bạ, TKB, tra cứu sách, thống kê, báo cáo Sở, trợ lý AI tầng 1/2, sổ đầu bài tuần, kỳ thi xếp phòng, khoản thu công nợ…) → `EXPLAIN (ANALYZE, BUFFERS)` trên dữ liệu seed đầy đủ; không quét toàn bảng lớn (`scores`, `attendance_records`, `lesson_logs`, `qb_attempt_answers`, `exam_candidates`, `multichannel_deliveries`, `audit_logs`…) khi có điều kiện lọc. Thiếu chỉ mục → **migration đề xuất tên tạm `V990__nt6_indexes.sql`** (Claude đánh số). Bảng thời gian: mục tiêu < 200 ms/truy vấn.
4. **Seed tái lập:** 2 lượt cùng SHA-256 mọi bảng; toàn bộ DL đạt.
5. **Sao lưu/khôi phục:** `pg_dump` → khôi phục DB mới → khớp số dòng + SHA mọi bảng chuẩn.
(Phần "log truy vấn chậm trong lúc chạy e2e + tải 50 người" Claude làm trên bản chính sau khi gộp hết.)

## 2. Rà soát trích dẫn quy chế (web, văn bản gốc)
Đối chiếu **mọi** trích dẫn văn bản trong hệ thống với văn bản **hiện hành tại 28/11/2026**: bài "Hỏi đáp quy chế" trong `seed.sql` (trợ lý AI), nhãn/ghi chú trong backend + frontend (`grep` "Thông tư", "TT", "Nghị quyết", "Điều", "Quyết định"), báo cáo kỹ thuật `docs/handover/BAO-CAO-KY-THUAT.md`, biên bản nghiệm thu. Trọng tâm: **TT22/2021 và TT89/2026** (sửa Điều 13–14 từ 01/12/2026 — ảnh hưởng gì tới kiểm tra lại/rèn luyện hè hiện cài?), **TT32/2020 → TT15/2026** (Điều lệ mới: sĩ số 45, tổ chuyên môn sinh hoạt ≥ 1 lần/2 tuần còn đúng không, số hiệu điều thay đổi?), NQ 217/2025/QH15, TT30/2026, TT18/2025, quy chế thi TN hiện hành. Kết quả: bảng `trích dẫn hiện tại → văn bản/điều đúng → sửa ở file nào` + mức ảnh hưởng nghiệp vụ (chỉ đổi chữ / đổi luật tính).

## Kết quả
`evidence/NT-6/db/` (migration, toàn vẹn, EXPLAIN + bảng thời gian, seed, backup) + `reports/NT-6-DB-REPORT.md` + `reports/NT-6-QUY-CHE-REPORT.md`. DB riêng (`thptphanvanhon_codex_test`, `..._codex_nt6_demo`…), không dừng bản chính, không gộp master, không push.
