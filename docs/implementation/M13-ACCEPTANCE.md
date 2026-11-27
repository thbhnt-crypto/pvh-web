# M13 — Bảng nghiệm thu thực tế

Mốc hiện tại12/11/2026: [bàn giao web native và bằng chứng](../handover/WEB-BAN-GIAO-2026-11-12.md). **Toàn dự án chưa nghiệm thu hoàn tất**, nghiên cứu chờ duyệt dữ liệu; runtime không Docker/Redis. Phần bên dưới là lịch sử01/11, không mô tả kết quả hoặc hạn chế của bản mới.

## Gate hiện hành — R7 và sửa launcher,12/11/2026

Các trạng thái dưới đây mô tả phạm vi bằng chứng; `PARTIAL` không phải nghiệm thu toàn gate. Không cộng các lần test hẹp thành một full run. [Bàn giao hiện hành](../handover/WEB-BAN-GIAO-2026-11-12.md) dẫn từng log.

| Gate | Hiện tại | Bằng chứng và phần chưa đóng |
| --- | --- | --- |
| G01 — Khởi động / cài đặt | PARTIAL | Main native V1–V23 + health thật; cài gói11/11 vào thư mục/DB mới V1–V19, cập nhật candidate tới R7. Chưa OS trắng/cài lại gói cuối từ đầu. Docker/Redis đã được thay, không phải dependency cần bật lại. |
| G02 — Seed demo | VERIFIED AT EARLIER BASELINE |57 tài khoản/40 HS lớp Quiz +1 lớp khác, fixture phân công/PH; không reset danh tính cũ. Bằng chứng C-FAST-PROGRESS và các lượt seed trước, không rerun toàn seed ở R7. |
| G03 — Nghiệp vụ M02–M09 | PARTIAL | Auth SMTP thật, học vụ/điểm/lịch/CMS/thư viện/hồ sơ/LMS có log riêng; CSV500 và Quiz40×5 đạt ở R5, hồ sơ/tìm tin đạt R7. Chưa full đa vai trò source cuối. |
| G04 — Bảo mật / đồng thời | PARTIAL | Các ca scoped ACL/file/PH, idempotency thi đua, Quiz trả lời lặp/quá hạn, version hồ sơ/định mức đã kiểm riêng; chưa full security regression cuối. |
| G05 — Delivery / reporting | PARTIAL | Inbox53 recipient và revocation; phổ điểm/định mức/BGH đối chiếu HTTP/SQL/UI. SMTP down/retry và toàn bộ báo cáo chưa diễn tập đợt cuối. |
| G06 — RAG safety | PARTIAL | Local ingestion/search/nonce và quyền/thu hồi có log; generation/injection/mid-request toàn luồng chưa nghiệm thu. |
| G07 — RAG quality | WAITING INPUT | Chưa bộ240 câu/corpus/người chấm được duyệt; LLM trả phí tắt. Chưa có accuracy/citation support đo được. |
| G08 — Nghiên cứu | WAITING INDEPENDENT REVIEW | Manifest1.200+120 bản nháp,0 reviewed; user chọn để nghiên cứu chờ duyệt. Chưa21 run/checkpoint/metrics. |
| G09 — Độ trễ định tuyến | PENDING | Chưa model được duyệt để đo toàn tuyến; không lấy latency MLP hoặc build làm kết quả. |
| G10 — Tải50 /5 AI | NOT RUN | Theo phạm vi kiểm tra ngắn; Quiz40 là kiểm chức năng, không thay p95/lỗi tải. |
| G11 — Khôi phục | VERIFIED SNAPSHOT ONLY | Backup/restore đích riêng, row count/metadata/hash/login/tệp/điểm PH đạt ở snapshot11/11; chưa drill lại snapshot có V20–V23/fixture mới. |
| G12 — Bàn giao | PARTIAL | Source/manifest/env mẫu/hướng dẫn/báo cáo, slide cũ01/11 (đã dừng cập nhật theo yêu cầu người dùng) và slideshow10 màn hình; video chưa là workflow liên tục, nghiên cứu và gate mở không được đánh dấu hoàn tất. |

Sửa launcher có cold-start PG riêng55439 qua PowerShell5.1/7, SELECT1, gọi lại và lỗi datadir; không restart main. Log `C-postgres-launch-check-R2.log`. Nghiên cứu và tiêu chí đang chờ ở trên ngăn kết luận100%; phần web được bàn giao để dùng/demo theo lựa chọn người dùng.

## Lịch sử01/11 — kết quả đã chạy tại thời điểm cũ

| Kiểm tra | Kết quả | Bằng chứng/phạm vi |
|---|---|---|
| Java full suite không Docker | **130 pass, 10 skipped, 0 fail/error** (140 tổng) | `backend/target/surefire-reports/TEST-*.xml`; Maven exit0. 10 skipped là integration pending, không tính đạt |
| Python + load-test helper | **22 pass, 2 skipped** | pytest tests + `infra/scripts/test_load_test.py`; PyTorch CPU; 2 live Redis pending |
| Frontend unit/component | **48 pass** | `frontend/unit-latest.log`, 10 test files; mock/jsdom |
| Frontend lint | **Đạt** | oxlint exit0 |
| TypeScript + production build | **Đạt** | `frontend/build-latest.log`; main chunk406.36kB, gzip126.65kB, các trang tải riêng |
| Chromium headless | **24 ca đã đạt** | `frontend/browser-latest.log`:23 đạt,1 sai nhãn kỳ vọng; sửa nhãn và chạy riêng `browser-notification-retest.log`:1 đạt. 1 worker; desktop/mobile viewport; API transport fixtures. Bao gồm mở các module và lỗi API, AI không tạo đáp án giả |
| PowerShell backup/restore | **Parser0 lỗi** | Cú pháp được kiểm tra, chưa chạy backup/restore |

Không cộng các nhóm thành “tổng test hệ thống đã nghiệm thu”: mỗi nhóm có mức mô phỏng khác nhau. Browser dùng fixture, nghiên cứu dùng dữ liệu tổng hợp chỉ trong test. Diagnostic jsdom pseudo-style/Starlette TestClient/RQ mock còn có nhưng không làm test fail; không được dùng chúng để suy ra khả năng live.

## Chứng cứ bắt buộc còn chờ

| Gate | Trạng thái | Điều kiện để đóng |
|---|---|---|
| G01 — Khởi động sạch | PENDING — Docker hoãn | PostgreSQL/pgvector, V1–V14 Flyway/JPA, Redis, MinIO/SMTP, health và same-origin gateway thật; kiểm tra cấu hình mới M10–M12 |
| G02 — Seed demo | PENDING | Chỉ bật ở môi trường demo; chạy hai lần không trùng/đổi password; lớp/phân công/HS/PH đúng; không tác động user cũ |
| G03 — Hồi quy M02–M09 | PENDING | Đăng nhập nhiều vai trò, CSV, điểm danh/đơn, điểm/công bố/sửa, lịch/tệp, CMS/thư viện/hồ sơ, bài tập/Quiz40HS, Đoàn/thi đua/bảng vàng; đọc lại sau F5 |
| G04 — Bảo mật live | PENDING | Cross-scope, PH thu hồi, user vô hiệu hóa/đổi quyền, race token/điểm/Quiz, tệp riêng tư và không lộ hồ sơ công khai |
| G05 — M10 delivery/reporting | PENDING | Outbox/inbox dedup, SMTP retry/expiry, số liệu so SQL và Redis, báo cáo theo quyền |
| G06 — RAG safety | PENDING | Java→Python JWT/nonce live, ingestion thực, revocation giữa request, mọi context revalidate, injection, không disclosure |
| G07 — RAG quality | PENDING — thiếu bộ đánh giá | 240 câu hỏi được duyệt + đáp án hệ thống thật + người chấm; đúng≥85%, nguồn hỗ trợ≥90%; không được tự gọi LLM trả phí |
| G08 — M12 nghiên cứu | PENDING — thiếu dataset/model | 1.200 mẫu+120OOD được duyệt, group split, encoder local, 7×3 run, báo cáo đầy đủ cả kết quả âm, validation chọn checkpoint/ngưỡng; mục tiêu Macro-F1≥.80 |
| G09 — Độ trễ định tuyến | PENDING | CPU toàn luồng gồm encoder; <50ms là mục tiêu, không lấy MLP-only làm kết quả |
| G10 — Tải | PENDING | 50 user nghiệp vụ: p95<1s/lỗi<1%; 5 AI: p95<15s; dữ liệu/account/quyền thực |
| G11 — Khôi phục | PENDING | DB+object restore riêng, hash/row count/workflow/secret config đầy đủ, tổng<15phút |
| G12 — Đóng gói/demo | PENDING | Chạy từ repo sạch khi tiếp tục hạ tầng; video10 bước trên hệ thống thật; hoàn thiện báo cáo/slides bằng số thực nghiệm |

## Tài liệu/công cụ hiện có

- `PROGRESS.md`: tiến độ M00–M13; các API contract M03–M11.
- `M12-RESEARCH-RUNBOOK.md`, `M13-RUNBOOK.md`, hướng dẫn gốc `HUONG-DAN-TRIEN-KHAI.md`.
- Báo cáo kỹ thuật6 chương, kịch bản demo10 bước; slide12 trang `docs/handover/BAN-GIAO-M00-M13.pptx` ghi rõ pending.
- `infra/scripts/load_test.py`, `backup.ps1`, `restore-drill.ps1`; `ai-service/app/evaluate_rag.py`.

## Trình tự tiếp tục

G01/G02 → G03/G04/G05 → G06 → G07/G08/G09 → G10/G11 → G12. Hiện không tự bật Docker hay trả phí LLM. Không đổi pending thành pass chỉ dựa vào code, mock hoặc nhận xét của worker cũ.
