# Trạng thái triển khai — cập nhật12/11/2026

Người dùng đã chọn **chốt chức năng web trước, để nghiên cứu chờ duyệt dữ liệu**. Bản web native đang chạy tại http://127.0.0.1:5173, Mailpit8025; AI tìm tài liệu local được bật, LLM trả phí vẫn tắt. Không Docker/Redis trong runtime; không AGY/CUA/automation mới.

Bàn giao hiện tại R7 kèm sửa launcher: [WEB-BAN-GIAO12/11](../../handover/WEB-BAN-GIAO-2026-11-12.md). Báo cáo tích hợp trước: [C-WEB-RC](C-WEB-RC.md). Ước tính quản lý hiện tại khoảng70% toàn kế hoạch /90% phần web; không phải tỷ lệ điểm đã ký nghiệm thu. Các con số65%/85% trong lịch sử là mốc trước R7.

Bổ sung12/11: bộ lọc môn/trạng thái/hạn nộp chạy trước phân trang; roster bài tập chụp lúc giao đủ cả chưa nộp, thống kê đã chấm, đồng hồ đếm ngược và HTTP201.7 test Java hẹp, build và HTTP/UI thật đạt;433 tệp candidate khớp source trước khi đưa vào chạy. Gói11/11 đã cài thử trong thư mục/DB riêng với prerequisite/cache hiện có; gói cuối12/11 và slideshow10 màn hình được bàn giao riêng. Chỉ mục mới giữ đủ144 FEAT/TC nhưng không gán tham chiếu code thành PASS. Nghiên cứu vẫn chờ duyệt; full regression/tải chưa đóng.

R1 bổ sung: thông báo chính thức xuất bản gửi inbox cán bộ/HS ACTIVE qua outbox, kiểm lại bản duyệt và thu hồi; deeplink đúng bài. Modal nhật ký + JSON trước/sau cho sửa điểm/điểm danh/duyệt đơn/đổi quyền, có vai trò/IP. Admin kỹ thuật không lấy được payload học vụ.29 test hẹp trước payload duyệt đơn cuối; package cuối và HTTP/SQL/UI sau đó đạt.434 tệp candidate khớp source. Xem phần R1 của bàn giao12/11; gói mới `web-rc-20261112-r1`, không tăng phần trăm chỉ từ số test.

R2: phổ điểm lọc môn/loại kiểm tra và lớp/học kỳ, thêm trung bình điểm thành phần công bố, biểu đồ tỷ lệ4 khoảng; lịch dạy chọn tuần theo ngày bất kỳ, biên Thứ Hai theo giờ VN. HTTP/row thô và UI thật đạt; sửa header/sidebar tràn/chồng chữ trên điện thoại, nhóm bộ lọc xuống dòng. Trang báo cáo vừa320/390/768/1280px và drawer điều hướng đạt. Gói hiện hành `web-rc-20261112-r2`; không gọi đây là full đa vai trò/mobile hoặc đóng gate định mức tiết chưa có dữ liệu.

R3: V20 thêm minh chứng private cho đề xuất sửa điểm; upload/owner/ACL/reviewer/hash và duyệt qua UI thật đạt. Lưu phân công coi thi phát sự kiện riêng có version, chỉ gửi người đang được phân công, link đúng tab/tuần và giữ F5; sự kiện cũ bị bỏ qua.9 test Java hẹp + build và HTTP/UI riêng đạt;436 tệp candidate khớp source. Gói hiện hành `web-rc-20261112-r3`. Nghiên cứu vẫn chờ duyệt dữ liệu, các gate kiểm chứng khác giữ mở.

R4: V21 hồ sơ công vụ riêng để BGH lưu nháp/công bố/ẩn, không lấy email/phone private; public GET kiểm active/role, version chống ghi đè và DTO chỉ5 trường. V22 mục tiêu/phút mỗi tiết theo GV/năm, bảng tổ/tiết quy đổi/đủ-thiếu-vượt; chưa cài giữ null, bỏ cấu hình tăng version.7 test hẹp, HTTP/SQL/UI và public card320px đạt;446 tệp candidate khớp. Gói hiện hành `web-rc-20261112-r4`; main không seed hồ sơ/định mức giả. Nghiên cứu/gate toàn hệ thống tiếp tục mở.

R5: DB cài thử riêng đã validate/apply500 học sinh, tổng users/students/enrollments tăng đúng500; dữ liệu lỗi không ghi một phần, nhập lại không trùng, export500 khớp SQL/chống formula. Quiz40 join thật và trả lời5 câu đồng thời:200 đáp án duy nhất,150 đúng, tổng điểm40 người đúng; chặn lặp/sai phòng/sai câu/quá hạn và giữ kín đáp án trước kết thúc. Thêm trạng thái đang nhập và khóa đóng modal CSV khi pending; build/UI hẹp đạt. Backend/migrations giữ nguyên R4; frontend mới được đưa vào main,446 source khớp. Gói hiện hành `web-rc-20261112-r5`; không dùng kết quả chức năng này thay benchmark tải hoặc full regression.

R6: bàn làm việc BGH bổ sung chuyên cần/nhóm điểm theo học kỳ và danh sách nội dung chờ duyệt; GET summary chỉ BGH global. Tái dùng công thức của báo cáo học sinh, bỏ điểm nháp, tách 0/missing. Hiện tổng queue và10 bản gửi trước, liên kết mở đúng bài có preview để xử lý, giữ F5 và xóa tham số khi đóng/xử lý. HTTP/SQL và UI thật đạt,4 test báo cáo + build; sửa tiêu đề/bảng vai trò trên bàn làm việc bị tràn320px.447 source khớp candidate; không migration mới. Gói hiện hành `web-rc-20261112-r6`; nghiên cứu và gate toàn hệ thống giữ mở.

R7: V23 ngày hẹn hồ sơ + snapshot ngày hẹn trong lịch sử; cán bộ đặt/đổi/bỏ, tra cứu bằng mã có cán bộ/ngày hẹn/timeline đã lọc trường.6 test Java + HTTP/UI thật đạt; tìm tin tô sáng literal và giữ URL/F5, chỉ1 modal cho3 khối trang chủ,4 test frontend. Sửa grid/nút dài trang thủ tục/tuyển sinh320px.448 source khớp candidate; gói hiện hành `web-rc-20261112-r7`. Ước tính quản lý cập nhật khoảng90% web /70% toàn đồ án, không phải số ticket ký nghiệm thu. Theo phản hồi làm quá lâu: chốt R7, không mở đợt rà soát mới; nghiên cứu chờ duyệt và các gate chưa kiểm giữ nguyên.

Bổ sung launcher: sửa lỗi PG đã bật nhưng shell vẫn giữ output pipe. Hai entrypoint dùng chung helper mở pg_ctl trong console ẩn riêng, chỉ đợi pg_ctl kết thúc; timeout/exit code rõ. Cold-start, SELECT1, gọi lại và lỗi datadir bằng PowerShell5.1/7 đạt trên cluster55439 riêng (`C-postgres-launch-check-R2.log`); main không restart. Source/JAR/dist ứng dụng vẫn R7. Gói mới `web-rc-20261112-r7-launcher`, không cộng phần trăm từ sửa này.

| Ticket | Trạng thái hiện tại | Bằng chứng / giới hạn |
| --- | --- | --- |
| T00 | Baseline bảo toàn | Snapshot/manifest, source untracked và .env giữ nguyên; chưa commit/push |
| T01 | Catalog chuẩn đã có; mapping đầy đủ chưa ký | C-FEATURE-CATALOG/C-TEST-CATALOG; không coi144 dòng là144 ca đã đạt |
| T02–T08 | Nền native đã triển khai và kiểm chứng | PostgreSQL/session/counter/nonce/queue/storage/launcher; giữ bằng chứng lịch sử, CI remote chưa chạy |
| T09–T10 | Seed và auth demo đã qua luồng thật |57 persona,40 HS, email kích hoạt/reset/thu hồi phiên; xem C-FAST-PROGRESS |
| T11–T16 | Đã sửa và build chốt web; CSV500 có bằng chứng live R5 | Quản trị/scopes, học vụ/PH, CSV, điểm danh/điểm, lịch tuần; CSV500 SQL/apply/export đạt, không suy ra toàn bộ SQL/browser/tải đã kiểm |
| T17–T20 | Đã tích hợp vào bản web | CMS/danh mục, revision thư viện, mượn-trả, hồ sơ bí mật; API thật các luồng chính đạt |
| T21–T24 | Đã sửa và build chốt web; Quiz40 có bằng chứng live R5 | Chờ upload, Quiz F5/đáp án, năm học Đoàn, wizard, request UUID thi đua; live retry đồng thời đạt;40 HS/5 câu/200 đáp án đạt, không phải benchmark |
| T25 | Thông báo chính thức đã nối vào outbox/inbox/email |53 recipient thật, receipt/read-count/ACL/thu hồi đạt trên DB riêng; SMTP down/retry chưa diễn tập đợt này |
| T26–T27 | Báo cáo, bàn làm việc BGH, stats và nhật ký chi tiết đã tích hợp | R2/R4/R6 có đối soát báo cáo/định mức/tổng quan hẹp; vai trò/IP và4 loại before/after, API ẩn payload học vụ với admin; chưa full đối soát toàn bộ báo cáo/role |
| T28 | Encoder và ingestion thật đạt luồng demo | HTML/PDF/DOCX duyệt→queue→READY/vector384; pinned/hash, sửa HTTP1.1 binding; dữ liệu DEMO |
| T29 | Search có quyền và thu hồi đạt | Java→Python/nonce SQL, guest/class, link thu hồi; generation/provider/injection toàn hệ thống chưa nghiệm thu |
| T30 | Tra cứu cá nhân và tìm trích đoạn đã dùng được | Java tools độc lập LLM; picker tên nguồn; hỏi đáp/tóm tắt/draft cần provider được bật riêng |
| T31–T35 | CHỜ DUYỆT DỮ LIỆU theo lựa chọn người dùng | Có1.200+120 câu nháp,0 reviewed; chưa corpus/RAG240/21 run/checkpoint/chỉ số thật |
| T36–T37 | Chưa đóng gate | Theo yêu cầu nhanh: build + kiểm tra hẹp và luồng thật; không full regression/tải lại |
| T38 | Đạt drill DB+tệp và workflow clone | Restore mới, row counts/metadata/hash/login/tải tệp/điểm PH; backup cutpoint trước nguồn AI mới |
| T39 | Có gói source native, cài thử riêng và slideshow giao diện | WEB-BAN-GIAO12/11; không phải máy OS sạch hoặc video workflow liên tục; gói nghiên cứu vẫn chờ |

Các con số test trong C-WEB-RC là từng lượt kiểm tra hẹp, không ghép thành full suite xanh của source cuối. Không tự công bố chất lượng hoặc thay gate còn mở thành100%. Source picker đã có Tải thêm nguồn; lịch theo sự kiện ngày thật; API chưa có xóa điểm đã lưu. Bổ sung khóa modal/request khi upload/lưu và gói source theo mục cuối C-WEB-RC. Mọi báo cáo bên dưới là lịch sử điều phối cũ.

## Lịch sử điều phối trước khi chuyển sang triển khai trực tiếp

# Giao việc lần 1 — 11/11/2026

Chỉ giao việc vào hai phiên A/B đã mở. Không CUA, không worker/CLI chạy nền mới, không lịch theo dõi. Sau khi xác nhận giao xong, Codex dừng; người dùng báo khi hai AGY làm xong để nghiệm thu.

Baseline PVH-20261111-HANDOFF-01: snapshot 562 file, 9,91 MB, mọi SHA256 đã đối chiếu. Đường dẫn D:/pvh-handoff-20261111/baseline; manifest tại D:/pvh-handoff-20261111/manifest.json. .env thật/DB/ZIP/cache không sao chép; bản gốc được giữ nguyên.

T00 phần bảo toàn baseline: hoàn tất. Quy tắc lượt này: chung project nhưng tập file ghi không giao nhau. A sửa nền backend/PG; B đọc snapshot/source và chỉ ghi báo cáo B-. Codex không sửa các file worker đang sở hữu.

| Profile | Ticket | Trạng thái | Được ghi | Báo cáo cần trả |
| --- | --- | --- | --- | --- |
| A | T03 REWORK_REQUIRED → sửa R1 | R1 đã nhận và đã mở phiếu | Session/auth/config/test đúng whitelist, không sửa V15 đã áp dụng, A-T03-R1-* | A-T03-R1-REPORT.md, TESTS/FILES và raw logs |
| B | T01 R2 REWORK_REQUIRED → sửa R3 | R3 đã nhận prompt, phiên báo Working | Chỉ B-*; source READ ONLY theo snapshot T02 | Ma trận/coverage/gaps/checklist, B-T01-R3-REPORT.md, FILES và validation log R3 |

Hướng dẫn chi tiết: AGY-A-T02.md và AGY-B-T01.md. Worker tự test, ghi exit code/pass/fail/skipped và hash đầu vào; chỉ báo READY_FOR_REVIEW, không tự nghiệm thu hoặc nhận ticket tiếp. Codex dùng bằng chứng sẵn có, chỉ kiểm tra bổ sung khi cần.

Đã gửi chỉ dẫn trực tiếp vào console của hai tiến trình AGY đang mở: A PID 11344, B PID 17724. Đọc lại console xác nhận cả hai hiện đúng prompt giao việc và đã mở SKILL.md cùng tệp nhiệm vụ tương ứng. Giao tiếp qua console input/output, không dùng CUA, không chiếm focus/chuột/clipboard, không khởi tạo CLI/worker nền mới.

Điểm dừng của Codex: sau xác nhận giao nhận này; không tiếp tục giám sát. Người dùng báo khi hai AGY hoàn thành để Codex đọc báo cáo và nghiệm thu. Chưa xác nhận kết quả triển khai hoặc kiểm thử của worker.

## Cập nhật quyền theo yêu cầu người dùng

Người dùng yêu cầu bật full quyền cho hai phiên để không phải bấm Allow. Đã dùng /config và /permissions ngay trong hai console hiện có, không CUA/chiếm focus hoặc tạo worker mới:

- Cả hai profile lưu agentMode=accept-edits.
- Allow toàn bộ sáu nhóm công cụ: command(*), read_file(*), write_file(*), read_url(*), execute_url(*), mcp(*).
- Đã đọc lại settings.json của từng profile và xác nhận đủ sáu rule, không có ask/deny tại scope global của profile. Không đổi cấu hình Codex hoặc profile AGY chính.
- Hai hộp xin quyền trước đó được ngắt để đổi cấu hình; đã gửi lệnh tiếp tục T02 cho A và T01 cho B trong đúng hội thoại. Ownership và điểm dừng sau báo cáo giữ nguyên.
- Thiết lập lưu trong C:/Users/ductr/.config/agy-workers/a/.gemini/antigravity-cli/settings.json và đường dẫn tương ứng b.

## Nghiệm thu lượt 1

Đã đọc báo cáo, diff và raw log, kiểm 8+22 hash của A và 5 hash của B đều khớp. Không chạy lại full test. Kết luận và bằng chứng tại C-REVIEW-01.md: A chưa có PG live và còn lỗi preflight/setup/diagnostic/số liệu; B sai mapping TC, route/API và mức bằng chứng. Chưa cộng điểm T01/T02, chưa mở T03/T09.

Lượt giao tiếp theo là sửa R1 theo AGY-A-T02-R1.md và AGY-B-T01-R1.md. Whitelist tách biệt; worker tự kiểm tra lại phần sửa, giữ log R0. Codex dừng sau khi xác nhận giao nhận; người dùng báo khi xong.

Đã gửi R1 vào A PID 11344 và B PID 17724 bằng console input/output, không CUA hay worker mới. Đọc lại xác nhận A đã mở C-REVIEW-01.md và AGY-A-T02-R1.md, B đã mở C-REVIEW-01.md và AGY-B-T01-R1.md. Codex dừng tại đây, không tiếp tục giám sát hoặc nghiệm thu thay đổi R1 chưa hoàn thành.

## Nghiệm thu R1 / lượt 2

Xem C-REVIEW-02.md. A T02 ACCEPTED (+3 điểm): 146 pass/0 skip từ log và XML, SELECT/SHOW độc lập xác nhận PG17.4, vector0.8.7, V1–V14 success và dữ liệu qua restart. Không chạy lại full tests. B T01 chưa đạt vì sai nghĩa FEAT, API/test giả và ref không khớp; chưa cộng điểm.

Snapshot source T02: D:/pvh-handoff-20261111/accepted-T02-R1/, 569 file đã đối chiếu hash. B đọc snapshot này, A sửa T03 ở project làm việc; hai tập file ghi không giao nhau. Migration V15__jdbc_sessions.sql cấp riêng cho A, xem MIGRATION-REGISTRY.md.

Phiếu mới: AGY-A-T03.md và AGY-B-T01-R2.md. Worker tự test/xác minh, lưu log/hash và dừng. Codex dừng sau xác nhận giao nhận, chờ người dùng báo tiếp.

Đã gửi đúng prompt T03 vào A PID11344 và T01 R2 vào B PID17724 qua console input/output, không CUA/focus hay worker mới. Readback: A đã mở C-REVIEW-02.md và AGY-A-T03.md, B hiển thị đầy đủ prompt R2 và Working. Codex dừng tại đây; chưa nghiệm thu T03 hoặc T01 R2.

## Nghiệm thu T03 / T01 R2

Xem C-REVIEW-03.md: A154 pass/0skip và PG V15 là hợp lệ, nhưng thiếu HTTP TCP/restart đóng server cũ/rotation và luồng thay password/quyền; chưa đạt T03. B đã sửa hết lỗi ref dạng R1, nhưng evidence còn gán sai hành vi, thiếu gap dataset/tải/restore và thống kê không đồng bộ; chưa đạt T01.

Không chạy lại full suite. Đã đọc20 hash của A và19 hash của B, không mismatch; đọc raw log/XML/source và SELECT PG. Giữ T02 đã ACCEPTED; chưa cộng điểm mới, chưa mở T04/T09.

Phiếu sửa: AGY-A-T03-R1.md và AGY-B-T01-R3.md, ownership tách biệt. Codex dừng sau xác nhận giao nhận, chờ người dùng báo kết quả.

Đã gửi T03 R1 vào A PID11344 và T01 R3 vào B PID17724 bằng console input/output, không CUA/focus hay worker mới. Readback xác nhận A mở C-REVIEW-03.md/AGY-A-T03-R1.md; B có đầy đủ prompt R3 và Working. Codex dừng tại đây, chưa nghiệm thu các phần sửa mới.
