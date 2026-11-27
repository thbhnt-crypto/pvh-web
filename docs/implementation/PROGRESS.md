# Mốc web native — 12/11/2026

Người dùng chọn chốt web trước và để nghiên cứu chờ duyệt. Trạng thái hiện tại: [STATUS](../coordination/2026-11-11/STATUS.md); bản dùng/demo và bằng chứng mới: [WEB-BAN-GIAO12/11](../handover/WEB-BAN-GIAO-2026-11-12.md); [chỉ mục144 yêu cầu](../coordination/2026-11-12/C-CURRENT-REQUIREMENTS.csv). Có cài thử từ gói11/11 trên DB/thư mục riêng và lượt sửa Bài tập12/11; chưa full regression cuối.

Runtime hiện tại dùng PostgreSQL17 + pgvector, session/nonce/counter/queue SQL, local files và Mailpit native. Đã có encoder local cố định, ingestion HTML/PDF/DOCX thật và tìm trích đoạn có quyền. LLM trả phí vẫn tắt. Bộ1.200+120 mới là bản nháp,0 reviewed; nghiên cứu/RAG quality chưa nghiệm thu. Kiểm tra hẹp theo yêu cầu, không chạy lại full suite hoặc tải.

## Bản hiện hành R7 và sửa launcher

Ước tính quản lý90% web /70% toàn đồ án, không phải tỷ lệ test hoặc ticket đã ký. Source bàn giao: `D:/pvh-handoff-20261111/web-rc-20261112-r7-launcher/pvh-web-source.zip`. Main có V1–V23;448 tệp source/config/assets ứng dụng cùng JAR/dist đã đối chiếu với candidate. Bản sửa launcher không đổi ứng dụng hoặc DB main.

| Phạm vi | Kết quả mới đã có | Giới hạn |
| --- | --- | --- |
| Native | Session/counter/nonce/ingestion SQL, UUID files local, Mailpit; PostgreSQL cold-start trả lại shell đúng trên PowerShell5.1/7 | Cài thử thư mục/DB mới dùng prerequisite/cache trên máy; chưa cài OS trắng |
| Học vụ / LMS | CSV500 ghi đúng và export khớp SQL; Quiz40×5 lưu200 đáp án duy nhất; bộ lọc/roster/deadline ở server | Có kiểm chức năng hẹp trên DB riêng; chưa full regression source cuối |
| Điểm / lịch / CMS / hồ sơ | Minh chứng sửa điểm private, inbox coi thi đúng người/tuần, thông báo xuất bản, tìm tin URL/F5; hẹn trả và timeline hồ sơ | Dữ liệu DEMO; không xác nhận học bạ/quy định chính thức |
| BGH / báo cáo | Hồ sơ công vụ riêng, định mức theo GV/năm, phổ điểm theo bộ lọc, tổng quan chuyên cần/nhóm điểm/nội dung chờ duyệt | Chưa full đối soát toàn bộ vai trò/chỉ số |
| AI local | Encoder cố định, HTML/PDF/DOCX→READY/vector384; search có quyền/thu hồi; dữ liệu cá nhân qua Java | LLM tắt; generation/safety/quality tổng thể chưa nghiệm thu |
| Khôi phục / bàn giao | Restore DB+tệp vào đích riêng, hash/metadata/workflow đạt; source ZIP/hash và slideshow10 màn hình | Snapshot restore trước fixture mới; video chưa là workflow liên tục |
| Nghiên cứu |1.200+120 bản nháp,0 được duyệt | Chờ người duyệt độc lập; chưa21 run/metrics/checkpoint |

Bảng gate hiện hành nằm ở [M13-ACCEPTANCE](M13-ACCEPTANCE.md). Theo yêu cầu làm nhanh, đã chốt bản web và không mở thêm đợt rà soát tự chọn. Không chạy lại toàn bộ test hoặc tự bật LLM trả phí.

Phần dưới giữ làm **lịch sử ngày01/11**; các nhắc Redis/MinIO/RQ, encoder chưa tải và parser-only backup không mô tả runtime hiện tại.

---
# Tiến độ M00–M13 — 01/11/2026

## Cách thực hiện

Codex triển khai trực tiếp một mình. Hai AGY đã dừng, không còn task chờ trong inbox; lịch tự động điều phối dự án đã xóa. Không tạo lại worker/lịch. Chưa chạy Docker, commit, push hay dịch vụ LLM trả phí. ZIP, SQLite và prototype gốc được bảo toàn để đối chiếu.

**Đang ở M13 — hoàn thiện, hồi quy và bàn giao mã nguồn.** Không dùng phần trăm hoàn thành để đánh đồng mã đã viết với hệ thống đã nghiệm thu.

## Kết quả theo chặng

| Chặng | Mã nguồn và giao diện hiện có | Nghiệm thu còn chờ |
|---|---|---|
| M00 | Kiến trúc, hợp đồng dữ liệu/API, ma trận tính năng, kế hoạch test | Đối chiếu cuối với nghiệm thu live |
| M01 | Java/Python/React, Maven Wrapper Apache chính thức, 14 migration, storage, audit/outbox, cấu hình infra | Khởi động sạch, Flyway/JPA, PostgreSQL/Redis/MinIO/Nginx |
| M02 | Auth/session/CSRF, xác minh email/reset mật khẩu, tài khoản, tổ chức, scoped RBAC, UI quản trị | Phiên Redis và email thật; kiểm tra đồng thời trên SQL |
| M03 | Năm/học kỳ/lớp/môn/phân công, học sinh/xếp lớp, CSV validate/apply/export, xác minh PH, UI | SQL, nhập CSV và PH qua trình duyệt với API thật |
| M04 | Roster điểm danh, khóa/điều chỉnh có lịch sử, đơn phép/phê duyệt, tệp riêng tư, UI | Luồng nhiều tài khoản trên DB thật |
| M05 | Cột điểm/công bố/sửa điểm có duyệt độc lập, trung bình demo; lịch dạy/giáo án/coi thi và UI | Khóa/race SQL, tệp, công bố điểm live |
| M06 | CMS có phiên bản, gửi/duyệt/đăng/lên lịch/thu hồi, tin công khai, gallery, trợ năng | Scheduler và nguồn dữ liệu công khai live |
| M07 | Thư viện có phạm vi và mượn/trả; hồ sơ một cửa/góp ý, mã tra cứu bí mật, tiếp nhận/phân công, UI | MinIO, Redis rate limit, SQL và tra cứu thật |
| M08 | Bài tập/nộp/chấm, sổ nhận xét, ngân hàng đề, Quiz REST polling, vòng quay, SGK TypeScript, UI | Phòng Quiz 40 HS, deadline và race SQL/browser thật |
| M09 | Chi đoàn/đoàn viên/hoạt động, duyệt/điểm danh snapshot chi đoàn, điểm thi đua/audit, podium, bảng vàng 4 bước, tin/video, UI | Duyệt nhiều cấp và tính nhất quán live |
| M10 | Inbox/chuông/đã đọc, email queue mã hóa/retry/expiry, báo cáo theo quyền, site stats Redis, audit viewer, hồ sơ cá nhân | SMTP/Mailpit, Redis stats, hiệu năng truy vấn DB |
| M11 | PDF/DOCX/HTML ingestion/RQ, vector + BM25/RRF, signed context, authorize → generate → revalidate, trích dẫn và chat | Encoder chưa tải; chưa chạy SQL/RQ/LLM thật; bộ 240 câu hỏi đã duyệt và kiểm tra rò rỉ/injection live |
| M12 | Dataset group split, frozen encoder, 7 đối chứng × 3 seed, nhịp 1/4/8, checkpoint/resume, báo cáo, duyệt feedback/release/rollback, UI | Chưa có bộ 1.200 + 120 OOD đã duyệt; chưa huấn luyện/đo F1, độ trễ đầy đủ hay phát hành checkpoint |
| M13 | Runtime mặc định React + Java; chia tải frontend, hồi quy cục bộ, công cụ tải/backup/restore/evaluate RAG, tài liệu và kịch bản demo | Tích hợp toàn bộ, tải 50 nghiệp vụ/5 AI, khôi phục <15 phút, video demo và nghiệm thu sạch |

## Kiểm tra đã chạy

Số liệu cuối được ghi trong `M13-ACCEPTANCE.md`. Unit, transport fixture và fixture nghiên cứu tổng hợp chỉ xác minh logic; không chứng minh hệ thống live hoặc chất lượng AI.

- Java: full suite không Docker, giới hạn Maven/fork 384 MB; báo cáo XML tại `backend/target/surefire-reports/`.
- Python: pytest với PyTorch CPU; live Redis được skip nếu chưa có dịch vụ. Không tạo dataset/metrics thật từ fixture.
- Frontend: TypeScript build, lint, unit/component và Chromium headless với 1 worker.
- Script backup/restore được kiểm tra cú pháp; chưa chạy trên dữ liệu thật.

## Các sửa lỗi đáng chú ý

- Commit trạng thái khóa đăng nhập đúng, đổi session ID, token một lần có khóa; vô hiệu hóa phiên cũ khi đổi quyền/mật khẩu. Đổi mật khẩu kiểm tra lại user có khóa để tránh ghi đè trạng thái tài khoản vừa bị vô hiệu hóa.
- Không có quyền học vụ mặc định cho admin kỹ thuật. Giáo viên phải đúng phân công; PH phải có liên kết VERIFIED; scope DEPARTMENT đối chiếu tổ của môn.
- CSV UTF-8/quoted fields, validate trước ghi toàn bộ, chống formula khi xuất. Dữ liệu thiếu/không ghi nhận không đổi thành điểm 0 hay có mặt.
- Điểm danh Đoàn lưu chi đoàn tại thời điểm hoạt động, bảo toàn lịch sử khi chuyển chi đoàn.
- Không fallback tin giả hoặc báo thao tác thành công khi API lỗi. Các bài browser cũ đã được cập nhật theo route, permission và biểu mẫu hiện tại.
- Demo seeder chỉ chạy khi bật `app.demo.seed-enabled=true` (profile `demo`); tài khoản mới mang tên DEMO/email `.invalid`. Không đặt lại mật khẩu hoặc gán thêm quyền cho danh tính cũ không phải demo. Bổ sung fixture lớp/phân công/liên kết PH có thể chạy lặp; SQL seed chưa nghiệm thu live.
- Email không chứa điểm/bài làm/PII; body mã hóa, xóa sau gửi/hết hạn. SMTP là at-least-once, có thể trùng sau crash giữa gửi và commit.
- AI mặc định không gọi dịch vụ trả phí, không tải model trong request; không có checkpoint thì báo chưa sẵn sàng. Chỉ phát hành câu trả lời khi nguồn vẫn còn hiệu lực và quyền vẫn hợp lệ.

## Phần còn phải làm khi tiếp tục nghiệm thu

Theo `M13-ACCEPTANCE.md`: chạy dịch vụ thật → kiểm tra migration và seed lặp → luồng nhiều vai trò → hồi quy bảo mật → bộ dữ liệu nghiên cứu được duyệt → đo AI/tải/restore → ghi video demo. Các bước này hiện giữ PENDING, không tự bật Docker hoặc LLM để lấy kết quả.
