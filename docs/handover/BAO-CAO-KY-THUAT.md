# Báo cáo kỹ thuật — Hệ thống nhà trường tích hợp AI

Bản web native R7 kèm sửa launcher,12/11/2026. Sáu chương dưới đây mô tả thiết kế và bằng chứng theo phạm vi hiện tại. Nghiên cứu chờ duyệt dữ liệu; chưa có kết quả21 run hoặc chất lượng RAG được công bố. Trạng thái gate ở [M13-ACCEPTANCE](../implementation/M13-ACCEPTANCE.md), log ở [bàn giao hiện hành](WEB-BAN-GIAO-2026-11-12.md). Không tự điền tên sinh viên/giảng viên hoặc chỉ số chưa đo.

## Chương 1. Bài toán và phạm vi

Prototype ZIP có cổng thông tin, dịch vụ hành chính, quản lý sư phạm, trò chơi học tập và Đoàn trường. Mục tiêu là giữ các khả năng đó và bổ sung backend có phân quyền, dữ liệu nhất quán, nhật ký thay đổi và AI có nguồn.

Tác nhân: khách, admin kỹ thuật, BGH, giáo vụ, giám thị, GVCN, GV bộ môn, văn phòng, thủ thư, Đoàn trường, HS và PH đã xác minh. Admin kỹ thuật không được mặc định đọc điểm/hồ sơ học tập. Phạm vi lớp/môn/tổ/phân công và liên kết PH phải được kiểm tra trên server.

Kế hoạch gồm M00 thiết kế; M01 nền tảng; M02 danh tính; M03 học vụ; M04 chuyên cần; M05 điểm/lịch; M06 CMS; M07 thư viện/hồ sơ; M08 học tập/Quiz; M09 Đoàn/thi đua; M10 thông báo/báo cáo; M11 RAG; M12 nghiên cứu; M13 tích hợp/bàn giao. Chi tiết truy vết nằm ở MASTER-PLAN, FEATURE-MATRIX và TEST-PLAN.

Công thức điểm và phân nhóm học lực ở đây phục vụ mô phỏng đồ án, chưa chứng minh tuân thủ học bạ chính thức. Bộ câu hỏi SGK là nội dung kế thừa prototype để tự luyện, không dùng làm điểm học bạ.

## Chương 2. Kiến trúc và dữ liệu

Frontend React19/TypeScript/Vite gọi Java21/Spring Boot4.1.1 qua cùng origin. Java là cổng nghiệp vụ và thẩm quyền. PostgreSQL17/pgvector lưu quan hệ/vector, session JDBC, rate/visitor counter, nonce và ingestion queue có lease/fencing/retry. Tệp UUID lưu local, metadata trong DB, tải qua Java kiểm quyền. Mailpit native nhận SMTP. Python3.12/FastAPI/PyTorch chạy nội bộ cho ingestion/search và mã RAG/định tuyến. Runtime hiện hành không cần Docker/Redis; MinIO chỉ còn adapter tùy chọn ngoài cấu hình demo.

Backend chia module trong một ứng dụng, tránh phân tán transaction nghiệp vụ. Flyway V1–V23 quản lý schema, Hibernate validate. V15–V18 thay session/counter/nonce/queue; V19 chống lặp điều chỉnh thi đua; V20 minh chứng sửa điểm; V21 hồ sơ công vụ; V22 định mức theo GV/năm; V23 ngày hẹn hồ sơ. Các nhóm bảng nghiệp vụ M02–M12 giữ nguyên lịch sử khi nâng cấp.

Audit và outbox được ghi cùng transaction nghiệp vụ. Consumer thông báo có receipt theo event, inbox có unique event/recipient. Email lưu body mã hóa AES-GCM với nonce ngẫu nhiên; retry giới hạn, có hạn dùng và xóa body khi kết thúc. SMTP at-least-once có thể gửi trùng sau crash giữa send/commit.

Tệp dùng metadata DB và UUID local, đường đọc qua Java kiểm tra lại quyền; không phục vụ static thư mục uploads. DOCX chỉ được mở tại upload thư viện được phân quyền; kiểm tra định dạng ZIP, giới hạn số entry/dung lượng giải nén, chặn traversal/macro. Không coi kiểm tra header là quét malware đầy đủ.

## Chương 3. Nghiệp vụ và bảo mật

### Danh tính/học vụ

Session cookie và CSRF thay token localStorage. Sai mật khẩu tăng bộ đếm và khóa đúng giao dịch; đổi mật khẩu/quyền tăng securityVersion. Token email/reset một lần, có hạn, có khóa khi dùng; tài khoản đã vô hiệu hóa không được kích hoạt lại qua token cũ. Đổi mật khẩu tự kiểm tra trạng thái/version user dưới khóa để tránh race.

Học vụ quản lý năm/học kỳ hiện hành, lớp/môn/phân công, HS/xếp-chuyển lớp và liên kết PH. CSV hỗ trợ UTF-8/quoted fields, validate trước apply all-or-nothing, chống spreadsheet formula khi xuất. GVCN phải đúng lớp; GVBM đúng phân công/môn; scope tổ kiểm tra tổ của môn.

### Học tập và điều hành

Điểm danh theo roster, chưa ghi nhận giữ null, khóa sổ và điều chỉnh có lý do/lịch sử. Đơn phép có quy trình, tệp riêng tư. Điểm công bố tách khỏi điểm nháp; sửa điểm có người duyệt độc lập. Có lịch dạy, giáo án, lịch coi thi và nhận xét.

Bài tập có deadline/nộp/chấm; ngân hàng đề và Quiz snapshot câu hỏi, polling REST, PIN ngẫu nhiên, một đáp án/HS/câu, kiểm tra thời gian server và không lộ đáp án trước kết thúc. Vòng quay chọn ngẫu nhiên bằng Web Crypto và hỗ trợ không lặp.

CMS có nháp/gửi/duyệt/từ chối/đăng/lên lịch/thu hồi, phiên bản; HTML render qua whitelist. Thư viện có phạm vi và mượn/trả. Hồ sơ hành chính dùng mã bí mật ngẫu nhiên chỉ lưu hash, tra cứu không trả PII và không có API danh sách công khai.

Đoàn trường quản lý chi đoàn/đoàn viên/hoạt động/duyệt/điểm danh. Điểm thi đua có log thưởng/phạt; podium và bảng vàng bốn bước. Điểm danh lưu snapshot chi đoàn để lịch sử không đổi khi đoàn viên chuyển nơi.

Inbox/chuông/email và báo cáo lấy dữ liệu theo quyền. Thống kê khách dùng PostgreSQL dedup hash IP/UA theo ngày và cửa sổ hoạt động; DB lỗi được báo rõ. Audit có vai trò/IP và before/after cho các thay đổi đã nối; admin kỹ thuật bị ẩn payload học vụ. BGH có tổng quan chuyên cần/nhóm điểm/nội dung chờ duyệt, hồ sơ công vụ riêng và định mức lịch dạy cấu hình theo năm. Hồ sơ một cửa có ngày hẹn và timeline phản hồi cho người giữ mã, không trả ID nội bộ/liên hệ người nộp qua tra cứu.

## Chương 4. Trợ lý RAG và bảo vệ nguồn

Chỉ tài liệu nhà trường đã được duyệt và xác nhận không chứa hồ sơ cá nhân mới vào corpus. Input PDF/DOCX/HTML có giới hạn; PDF scan không có text báo lỗi, không giả OCR. Encoder frozen multilingual MiniLM 384 chiều, vector chuẩn hóa L2. Chunk theo tokenizer trong giới hạn encoder; retrieval kết hợp vector L2 và lexical candidate BM25, RRF. BM25 chỉ rerank tối đa 200 lexical candidates, chưa phải corpus-wide BM25.

Luồng: Python retrieve ID → Java authorize bằng nguồn chuẩn và user hiện tại → Python generate trên context đã ký → Java revalidate tất cả context (kể cả nguồn không được trích) → trả câu trả lời có nguồn/phiên bản. Nguồn bị thu hồi/đổi phiên bản hoặc quyền thay đổi khi đang sinh thì giữ lại câu trả lời. Mở trích dẫn kiểm tra lại quyền và revision.

JWT nội bộ pin HS256, iss/aud/sub/iat/exp/jti, hạn tối đa60 giây, method/path/body SHA-256/scope/source revisions. Nonce PostgreSQL chống phát lại và fail closed. Java dùng HTTP/1.1 khi gọi Uvicorn để giữ body binding đúng. Không tự lưu hội thoại thành dữ liệu học; receipt chỉ chứa metadata. Soạn thông báo là bản nháp cần người duyệt, không tự xuất bản.

Encoder MiniLM384 được tải trước từ model local đã pin revision/SHA256; readiness503 khi không tải được, không tải mạng trong request. HTML/PDF/DOCX DEMO được duyệt đã qua ingestion thật và search có quyền/thu hồi. Search độc lập generation; Java personal tools tra điểm/chuyên cần/lịch không gửi dữ liệu cá nhân sang Python/LLM. LLM vẫn tắt, generation chưa có provider được cho phép. Mục tiêu accuracy≥85% và nguồn hỗ trợ≥90% cần240 câu/corpus/người chấm được duyệt; chưa có kết quả để báo cáo. Công cụ `app.evaluate_rag` chỉ tính từ bằng chứng/đánh giá đã nhập.

## Chương 5. Nghiên cứu học đa nhịp

Tám ý định: TUYEN_SINH, GIAO_VU, CHUYEN_CAN, CHUYEN_MON, THU_VIEN, VAN_PHONG, BAN_GIAM_HIEU, TAI_KHOAN. Dataset yêu cầu 1.200 mẫu được duyệt (150/nhãn, 30 nhóm ×5 paraphrase) và 120 OOD. Group split 60/20/20, OOD 60/60, không trùng nhóm/text giữa split. Manifest/hash đóng băng đầu vào.

Encoder frozen tạo vector 384. Mỗi MLP: 384→128→ReLU→8; ba khối độc lập cập nhật mỗi 1/4/8 minibatch, trung bình xác suất. Bảy cấu hình: fixed, single-step, replay64, một MLP hidden384 tương đương tham số, ba nhịp1/1/1, đa nhịp1/4/8, bỏ nhịp chậm1/4. Seeds42/43/44, AdamW, batch8, clip1, huấn luyện ban đầu20epochs. Cùng initialization/optimizer của base nhỏ; buffer giữ qua pha, xóa đúng nhịp; replay loss cân bằng mẫu mới/cũ. Chi tiết tham số trong M12 runbook.

Checkpoint lưu weights/optimizer/counters/pending buffers/reservoir và RNG, load `weights_only=True`. Validation chọn ngưỡng và checkpoint; test không chọn release. Báo cáo confusion matrix, macro-F1, forgetting, OOD/ID rejection, optimizer steps, thời gian và dung lượng. Softmax không được coi là xác suất hiệu chỉnh. MLP latency loại encoder/network, không thay thế mục tiêu <50 ms toàn tuyến.

Phản hồi học cần consent, người duyệt độc lập, nhãn và nhóm; export chỉ dữ liệu đã duyệt. Phát hành/rollback có audit và một bản active. Có1.200+120 candidate và review-sheet, manifest ghi0 reviewed; importer không nhận dữ liệu chưa duyệt. Người dùng chọn chờ duyệt trước nghiên cứu. Chưa21 thực nghiệm/F1/checkpoint hoặc tuyên bố đa nhịp vượt baseline; fixture test tổng hợp chỉ kiểm tra thuật toán.

## Chương 6. Kiểm thử, vận hành và kết luận hiện tại

Kiểm tra có các mốc full suite lịch sử và các lượt hẹp sau thay đổi; không gọi lịch sử là full run source cuối. CSV500 thật ghi đúng500 users/students/enrollments, lỗi cuối tệp không ghi dở, nhập lại không trùng, export khớp SQL. Quiz40×5 lưu200 đáp án duy nhất/150 đúng theo fixture, không lộ đáp án sớm và chặn lặp/quá hạn. Các luồng điểm/lịch/CMS/hồ sơ/BGH có log HTTP/SQL/UI riêng. R7 có6 test Java/4 test frontend và build; đây không phải full regression hoặc benchmark.

Các lượt nặng chạy tuần tự để giữ tài nguyên. Frontend lazy load từng trang, Vite preview proxy cùng origin; runtime không khởi động Express/SQLite. Seeder chỉ bật ở demo, có57 tài khoản tổng hợp/40 HS lớp Quiz và fixture khác lớp/PH; không đổi mật khẩu/quyền danh tính cũ. Các email DEMO dùng miền `.example.test` để Mailpit nhận được. ZIP/SQLite/prototype được giữ.

Tải50 user/5 AI, p95 và tỷ lệ lỗi chưa đo theo phạm vi kiểm tra ngắn. Backup pg_dump+tệp local/metadata/hash đã restore vào DB/root mới; so row count/hash và login/tải tệp/điểm PH đạt. Snapshot11/11 trước các fixture/migration mới nên không suy thành drill V23. Cài thử source đã dùng thư mục/DB riêng nhưng tái dùng prerequisite/cache hiện có, chưa là OS trắng. Cold-start PostgreSQL qua PowerShell5.1/7 được kiểm riêng trên55439 sau sửa lỗi kế thừa output pipe.

Bàn giao hiện tại gồm source/manifest/env mẫu, hướng dẫn native, báo cáo, slide cũ01/11 và slideshow10 màn hình thật. Video chưa là workflow liên tục. Ước tính90% web/70% toàn đồ án là mức quản lý, không phải tỷ lệ nghiệm thu. Nghiên cứu/chất lượng AI và các gate G01–G12 chưa đóng hết; chưa kết luận100%. Theo yêu cầu làm nhanh, chốt bản web để dùng/demo và giữ các phần chờ rõ ràng.

## Tài liệu đối chiếu trong repository

MASTER-PLAN.md; DATA-AND-API.md; FEATURE-MATRIX.md; TEST-PLAN.md; M03–M11 API contracts; M12-RESEARCH-RUNBOOK.md; M13-RUNBOOK.md; M13-ACCEPTANCE.md; PROGRESS.md; HUONG-DAN-TRIEN-KHAI.md. Các tài liệu giai đoạn AGY cũ là lịch sử, không thay trạng thái hiện tại.
