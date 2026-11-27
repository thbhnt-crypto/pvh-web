# Backlog điều phối AGY — hoàn thiện chức năng, không Docker/Redis

Ngày lập: 11/11/2026. Trạng thái toàn bộ ticket: PLANNED. Chưa có worker được giao/chạy trong bước lập kế hoạch.

Đọc cùng KE-HOACH-HOAN-THIEN-KHONG-DOCKER-REDIS-2026-11-11.md. Có 40 ticket, tổng 100 điểm. Owner C = Codex điều phối; A/B = AGY-A/AGY-B. Owner chịu trách nhiệm đầu ra trọn vẹn, kể cả API/UI/check cần thiết trong phạm vi ticket.

Không coi việc nhiều mã nguồn đã có là lý do viết lại. Bắt đầu mỗi ticket bằng tái hiện hoặc xác minh hành vi hiện tại; giữ phần đang đúng, sửa phần thiếu/sai và thêm kiểm tra cho lỗi thực.

## 1. Bảng giao việc

### P0 — Khóa baseline và phạm vi: 5 điểm

| Ticket | Điểm | Owner | Phụ thuộc | Cách làm/phạm vi | Nghiệm thu và bằng chứng |
| --- | ---: | --- | --- | --- | --- |
| T00 — Baseline và luật tích hợp | 2 | C | Không | Snapshot mã hiện tại gồm file untracked; giữ ZIP/DB/.env riêng an toàn; lập danh sách owner file chung, migration registry và dữ liệu đích demo/test; ghi toolchain | Snapshot khôi phục được đủ frontend/backend/AI; so danh sách/hash source; không reset/clean hay đè thay đổi người dùng; có baseline ID và quy tắc tích hợp |
| T01 — Đối soát 144 chức năng | 3 | B | T00 | FEATURE-MATRIX, TEST-PLAN, routing, controller/service; ánh xạ FEAT→TC→API/UI/schema→ticket; phân biệt đã có/thiếu/chờ live; ghi mapping hạ tầng native thay Docker/Redis | Đủ 144 ID duy nhất mỗi bên, không rơi tính năng; các nghi vấn xóa HS/danh mục, lịch lớp/tuần, trợ lý cá nhân có kết luận đọc mã và ca kiểm tra; sửa sai tiêu đề 96 khi cập nhật tài liệu |

### P1 — Nền tảng không Docker/Redis: 15 điểm

| Ticket | Điểm | Owner | Phụ thuộc | Cách làm/phạm vi | Nghiệm thu và bằng chứng |
| --- | ---: | --- | --- | --- | --- |
| T02 — PostgreSQL native và test DB | 3 | A | T00 | Preflight cài đặt/đường dẫn; PostgreSQL17 + pgvector; application-local/test; test fixture DB riêng; thay AbstractIntegrationTest/Testcontainers bằng cấu hình DB thực được truyền vào | Flyway V1–V14 và migration mới cần thiết chạy sạch; Hibernate validate; boot hai lần giữ dữ liệu; DB demo và test không trùng; PG tắt gây lỗi rõ; log SQL/version/extensions được che secret |
| T03 — Session JDBC | 3 | A | T02 | pom.xml, application*.yml, SecurityConfig, auth/session tests; thêm schema JDBC session qua migration được giữ số; bỏ Spring Session Redis | Login/F5/logout/timeout; session ID đổi sau login; session JDBC hợp lệ sau restart theo TTL; logout token cũ bị từ chối; đổi password/quyền/disable không tái dùng phiên cũ trái phép; giữ CSRF/cookie |
| T04 — Rate limit và visitor stats SQL | 2 | A | T02 | PublicRateLimiter, SiteStatisticsService; bảng/counter/unique key, UPSERT, hết hạn và cleanup; giữ format API cũ | Gửi đồng thời không vượt logic limit hoặc double count; 429 đúng ngưỡng; DB lỗi trả lỗi đúng; total/today/online khớp truy vấn độc lập, test mốc ngày Việt Nam và cửa sổ 5 phút |
| T05 — Nonce chống replay SQL | 1 | A | T02 | ai-service/app/security.py; nonce store PostgreSQL; không thay các kiểm tra JWT/body binding; test đơn vị và live | Hai request cùng jti đồng thời chỉ một được nhận; token sai body/path/method/iss/aud/hạn bị chặn; DB lỗi fail closed; nonce dọn đúng hạn; không cần Redis |
| T06 — Ingestion worker PostgreSQL | 3 | A | T02, T05 | worker.py, ai_api.py, tasks.py, KnowledgeService.dispatch; bảng job chuyên ingestion; source/revision idempotency, claim/lease/fencing/heartbeat, retry tối đa và backoff; giữ contract 202/jobId | Restart API/worker không mất job; worker chết được reclaim; hai worker không commit trùng; worker lease cũ không ghi đè; QUEUED không đè READY/FAILED; nguồn thu hồi/đổi revision không được nhập lại |
| T07 — Upload local có quyền | 2 | A | T02 | FileStorageService + LocalFileStorageService mới; cấu hình chọn provider; StoredFile/FileController/SafeFileUpload và callers cần thiết; giữ MinIO tùy chọn | Upload/download thực cho đơn phép, giáo án, bài tập, CMS/thư viện/hồ sơ; MIME/size/owner/scope đúng; path traversal/symlink bị chặn; rollback không mất tệp đang dùng; DB restart vẫn đọc đúng |
| T08 — Launcher, CI và gỡ dependency | 1 | A | T03, T04, T05, T06, T07 | CHAY-WEB-DEMO.bat hoặc PS1, start/stop/preflight, env example, README/SETUP/hướng dẫn, requirements, pom, workflow và health; archive Compose/Dockerfile; bỏ UI nhắc Redis; mode chạy bundle build | Chạy khi không có Docker/Redis, không gọi socket/6379; nạp .env thống nhất; health thật và stop đúng process; Mailpit native nhận email; suite live không yêu cầu Testcontainers; CI không services container; quét dependency/entrypoint sạch |

### P2 — Tài khoản, tổ chức, quyền: 10 điểm

| Ticket | Điểm | Owner | Phụ thuộc | Cách làm/phạm vi | Nghiệm thu và bằng chứng |
| --- | ---: | --- | --- | --- | --- |
| T09 — Seed đủ persona và fixture | 2 | B | T01, T02 | DemoDataSeeder và fixture test; các vai trò thiếu, lớp/môn/scope/PH khác nhau; 40 HS Quiz; CSV500 fixture riêng; bổ sung chi đoàn/lớp theo ma trận M09; mailbox test không .invalid để test email | Seed hai lần không nhân đôi, không reset password hoặc gán quyền cho danh tính cũ không phải demo; chạy chỉ khi bật profile demo; có bảng tài khoản/quyền và ID fixture ổn định, không in secret vào báo cáo |
| T10 — Auth hoàn chỉnh | 4 | A | T03, T08, T09 | modules/auth, frontend context/forms và tests; register/verify/login/logout/change/reset/profile; mailbox Mailpit native; chỉ sửa lỗi tái hiện | Browser thật đi hết các nhánh; token một lần và race, khóa 5 lần sai, hết hạn; không lộ tồn tại user; cookie/CSRF đúng; .env không bị bỏ qua; lưu screenshot đã che token và test output |
| T11 — Users, tổ chức và scoped RBAC | 4 | A | T09, T10 | user/organization/security; admin users/departments/members/role scopes, selector cần thiết; ma trận role+scope, phân công và quan hệ PH | Tạo/sửa/khóa/reset/gán quyền có audit; chống tự xóa admin; GV sai lớp/môn, PH chưa VERIFIED/con khác, admin kỹ thuật đọc điểm bị chặn ở API; UI không mời thao tác chắc chắn bị cấm |

### P3 — Học vụ, điểm danh, điểm và lịch: 15 điểm

| Ticket | Điểm | Owner | Phụ thuộc | Cách làm/phạm vi | Nghiệm thu và bằng chứng |
| --- | ---: | --- | --- | --- | --- |
| T12 — Cấu trúc học vụ và PH | 4 | A | T11 | AcademicService/Access/controller, AcademicPage/api/types; năm/học kỳ/lớp/môn/phân công, HS, enroll/chuyển trạng thái, ngừng theo dõi có audit; liên kết PH | Đổi năm/học kỳ không giữ dữ liệu lớp/scope sai; sĩ số khớp enrollments; bảo toàn lịch sử; gửi/duyệt/thu hồi PH qua hai tài khoản và URL trực tiếp; không xóa cứng lịch sử học vụ |
| T13 — CSV500 và export | 2 | A | T12 | StudentCsvService và import/export UI; UTF-8/quoted fields, duplicate/date/email/identity, all-or-nothing, error từng dòng | 500 dòng hợp lệ ghi đúng; một lỗi không ghi một phần; upload lại không trùng; export khớp SQL và chống formula; bằng chứng số dòng trước/sau và test live |
| T14 — Chuyên cần và đơn phép | 3 | A | T12, T07 | attendance service/controller/page, file ACL; bốn trạng thái, khóa/sửa có lý do, đơn nghỉ/trễ và phê duyệt | PH gửi → GVCN/Giám thị duyệt → đúng buổi cập nhật; chưa điểm danh không thành vắng; 10 writer cùng version không mất update; sau khóa có history; F5/restart giữ dữ liệu |
| T15 — Sổ điểm và duyệt sửa | 4 | A | T12, T07 | grading service/controller/GradesPage; cột điểm/lưu/công bố/công thức demo/request/review | Điểm 0–10 và bước 0,1; HS chỉ thấy điểm công bố; missing khác 0; người đề xuất không tự duyệt trái quy tắc; hai reviewer không sửa hai lần; revoke PH chặn ngay; số trung bình đối chiếu độc lập |
| T16 — Lịch và giáo án | 2 | A | T12, T07 | ScheduleService/GradesPage, lịch TEACHING/LESSON/PROCTOR/EXECUTIVE và màn xem theo lớp/tuần; file đúng quyền | Tạo/sửa/xem đúng người/lớp/năm; start/end hợp lệ, giờ Việt Nam; giáo án lưu và tải lại được; HS/PH xem lịch được phép; user không thuộc scope không tải tệp |

### P4 — Nội dung, thư viện, thủ tục: 10 điểm

| Ticket | Điểm | Owner | Phụ thuộc | Cách làm/phạm vi | Nghiệm thu và bằng chứng |
| --- | ---: | --- | --- | --- | --- |
| T17 — Cổng công khai và mobile | 2 | B | T01, T08 | Các page/component public, AppShell/MainNav; bảo toàn 16 nhóm M06, search/sitemap/gallery/ticker/nguồn Sở/tuyển sinh/giới thiệu; không hardcode số nghiệp vụ | Browser desktop và mobile không tràn; link/deep link/F5 đúng; search có dữ liệu thật; empty/error phân biệt; nguồn demo ghi nhãn; không nhầm nội dung tĩnh với CMS quản trị được |
| T18 — CMS và lịch đăng | 3 | B | T11, T07 | modules/content, ContentPage/api và scheduler; đối soát xóa/thu hồi, danh mục upsert/ẩn với lịch sử; revisions/approval/media | Nháp→gửi→sửa/duyệt→đăng/lên lịch→thu hồi qua nhiều account; sửa bản đã duyệt không lộ revision chưa duyệt; giờ đăng thực đúng; category ẩn xử lý bài liên quan nhất quán; XSS/file ACL |
| T19 — Thư viện và mượn/trả | 3 | B | T11, T07 | modules/library, LibraryPage/api; phạm vi đọc/tải, phiên bản, duyệt/thu hồi, đăng ký mượn và xử lý | Guest/role/class đọc đúng; đường download trực tiếp không bypass ACL; tài liệu thu hồi không tải được bằng link cũ; mượn→duyệt/nhận→trả hoặc từ chối; F5 giữ trạng thái |
| T20 — Hồ sơ, liên hệ và tra cứu | 2 | B | T04, T07, T11 | administration service/controller, PublicProceduresForm, RequestsPage và liên hệ/tiếp công dân; mã bí mật, assign, transitions, timeline | Guest nộp→biên nhận thật→tra cứu; cán bộ tiếp nhận/assign/xử lý→người giữ mã thấy phản hồi; chặn dò mã, liệt kê và file riêng; 500 không fake success; lịch tiếp dân có nhãn nguồn phù hợp |

### P5 — LMS, Quiz, Đoàn: 10 điểm

| Ticket | Điểm | Owner | Phụ thuộc | Cách làm/phạm vi | Nghiệm thu và bằng chứng |
| --- | ---: | --- | --- | --- | --- |
| T21 — Bài tập và sổ nhận xét | 3 | A | T12, T07, T10 | learning service/page/API; giao bài/snapshot HS/hạn/tệp, nộp/chấm/cancel/comments | GV giao→HS đúng lớp nộp→GV chấm→HS/PH đúng quyền xem; trước/sau deadline, nộp lại, tệp user khác và đổi lớp được xử lý theo đặc tả; điểm bài tập không tự lẫn sổ điểm |
| T22 — Quiz40 và tương tác | 3 | A | T21, T09 | QuizService, bank, room/PIN/polling/results; giữ SGK practice/LuckyWheel và hợp nhất giáo viên an toàn | 40 HS join/answer thật; submit lặp cùng câu chỉ một kết quả; trả lời quá hạn/ngoài phòng bị chặn; không lộ đáp án trước kết thúc; F5 khôi phục room hợp lý; vòng quay không lặp trong lượt |
| T23 — Đoàn viên và hoạt động | 2 | B | T12, T11 | YouthService/YouthPage, chi đoàn/member card/create/update/archive, activity workflow/attendance, news/video qua CMS | Mã thẻ trùng bị chặn; số đoàn viên đúng; duyệt hai cấp; attendance lưu snapshot chi đoàn; chuyển thành viên không làm đổi thống kê lịch sử; news/video chưa duyệt không công khai |
| T24 — Thi đua và bảng vàng | 2 | B | T23, T18 | Emulation/honor/achievement services và UI; cộng trừ/log/ranking tuần-tháng/podium/wizard4 | Hai request đồng thời không cộng trừ sai hoặc nhân đôi; có lý do/audit; podium khớp bảng điểm; đủ bốn bước chọn-đề cử-duyệt-công bố; sửa/thu hồi thành tích đúng quyền |

### P6 — Thông báo và số liệu: 8 điểm

| Ticket | Điểm | Owner | Phụ thuộc | Cách làm/phạm vi | Nghiệm thu và bằng chứng |
| --- | ---: | --- | --- | --- | --- |
| T25 — Outbox/inbox/email | 3 | A | T10, T14, T15, T20, T21 | NotificationDispatcher/MailQueue/repository/scheduler và Notification UI; giữ PostgreSQL delivery đang có, bổ sung event/caller thiếu | Event có transaction/rollback đúng; replay dispatcher không trùng inbox; đọc/đọc tất cả/chuông đúng; SMTP down→retry→up gửi được, expiry xóa body; không đưa điểm/PII vào email; ghi rõ rủi ro SMTP duplicate sau crash |
| T26 — Dashboard và báo cáo | 3 | B | T14, T15, T16, T23 | ReportService, PortalDashboard/ReportsPage; KPI BGH, phổ điểm/chất lượng demo, chuyên cần, tải dạy và technical stats | Seed số biết trước; UI/API khớp SQL độc lập; lọc năm/học kỳ/lớp không rò scope; phân biệt null/0; cảnh báo thiếu dữ liệu đúng; thay đổi nghiệp vụ phản ánh lên báo cáo |
| T27 — Visitor stats/audit/profile | 2 | B | T04, T25 | SiteStatistics UI, audit viewer, profile; bỏ thông tin kỹ thuật Redis khỏi UI; kiểm tra audit các quy trình | Total/today/online đọc đúng dữ liệu SQL mới; audit tìm/lọc/phân trang theo quyền, không lộ secret; profile sửa/lưu/F5; DB lỗi không tự thay bằng số giả |

### P7 — Tri thức và trợ lý: 12 điểm

| Ticket | Điểm | Owner | Phụ thuộc | Cách làm/phạm vi | Nghiệm thu và bằng chứng |
| --- | ---: | --- | --- | --- | --- |
| T28 — Encoder và ingestion thật | 3 | A | T06, T07, T18, T19 | knowledge.py, KnowledgeService/Scheduler/Guard, source admin; chuẩn bị model local rõ bước, không tải trong request | PDF text/DOCX/HTML được duyệt sinh chunk/vector384; scan không text báo cần OCR; tài liệu sai/quá lớn từ chối; retry/restart/idempotency đúng; SQL kiểm tra READY và số chunk, revision/hash |
| T29 — RAG và bảo mật nguồn | 3 | A | T28, T11 | AiGateway/AiService/KnowledgeGuard, Python generate/retrieve/security; hybrid search và authorize→generate→revalidate | Request thật Java→Python xác thực nonce SQL; cross-scope, injection, revoke nguồn/user giữa request không phát hành đáp án không hợp lệ; kiểm tra cả context không trích; timeout/provider lỗi không trả đáp án giả |
| T30 — Chat, tools cá nhân và draft | 2 | B | T29, T14, T15, T17 | AiChat/KnowledgeAdmin, endpoint công cụ Java allowlist cần bổ sung; private data không đi Python/RAG; UI mở nguồn/summary/draft/feedback | Guest hỏi tri thức công khai; PH chọn con VERIFIED xem điểm/chuyên cần qua Java đúng quyền; revoke chặn ngay; nguồn mở đúng revision; draft không tự đăng CMS; không cần hỏi tự do bằng LLM để bypass schema |
| T31 — Bộ 240 câu và đánh giá RAG | 4 | B | T28, T29, T30; corpus được duyệt; provider sẵn sàng | Soạn candidate sớm sau T01; chốt corpus/đáp án/quyền/người chấm trước run; dùng evaluate_rag, lưu đầu ra/chấm/phiên bản | Đủ 240 câu được duyệt, không dùng test fixture làm corpus; đo đúng ≥85%, nguồn hỗ trợ ≥90%, safety đạt; có bảng lỗi và tái hiện; chưa có điều kiện thì BLOCKED/PENDING, không tự bật dịch vụ trả phí |

### P8 — Dữ liệu và nghiên cứu đa nhịp: 10 điểm

| Ticket | Điểm | Owner | Phụ thuộc | Cách làm/phạm vi | Nghiệm thu và bằng chứng |
| --- | ---: | --- | --- | --- | --- |
| T32 — Dataset 1.200 + 120 OOD | 3 | B | T01; người duyệt dữ liệu | Có thể chuẩn bị ngay đầu dự án; candidate tổng hợp/khử PII; 8 intent, groupId, các cách diễn đạt; reviewer độc lập, version/hash và split | Đủ số, ID/text không trùng; group không rò giữa split; 720/240/240 và OOD60/60 theo runbook; có nhật ký người duyệt thật; không tự reviewed:true hoặc nhập dữ liệu test tổng hợp để giả bộ đạt |
| T33 — Thực nghiệm 7×3 | 3 | A | T32, T28 | research/dataset/model/trainer/evaluator; giữ encoder frozen/MLP384→128→8/nhịp1-4-8; chạy 7 cấu hình × seed42/43/44, checkpoint/resume | Đủ 21 manifest/checkpoint/log; counter/buffer/optimizer/RNG đúng; không ghi đè output; chọn checkpoint/ngưỡng bằng validation; bảng mean/std/F1/forgetting/OOD/update time/size, ghi cả kết quả âm |
| T34 — Serving model và rollback | 2 | A | T33, T11 | ResearchService/Controller, research_api và DepartmentSuggestion; release/checkpoint hash/permission; feedback consent và review độc lập | Kích hoạt/route đúng8 nhãn; confidence thấp/OOD từ chối; đo latency gồm encoder/HTTP riêng MLP; feedback không tự huấn luyện; bản chưa duyệt không release; rollback khôi phục routing và có audit |
| T35 — Báo cáo nghiên cứu và UI | 2 | B | T33, T34 | ResearchPage, nghiên cứu runbook, báo cáo/đồ thị/bảng confusion/forgetting; liên kết log và dataset version | UI chỉ báo cáo MEASURED thật; F1 target≥0,80 được ghi theo kết quả; không dùng test chọn model; phân tích nếu đa nhịp không hơn baseline; model phục vụ và số liệu trong báo cáo khớp manifest |

### P9 — Đóng nghiệm thu: 5 điểm

| Ticket | Điểm | Owner | Phụ thuộc | Cách làm/phạm vi | Nghiệm thu và bằng chứng |
| --- | ---: | --- | --- | --- | --- |
| T36 — Full regression live | 2 | C | T08; toàn bộ P2–P8 | Điều phối A/B chạy suite; test configs native; full typecheck/lint/build/unit/integration/E2E trên source hiện tại, desktop/mobile và nhiều vai trò | Full run xanh với exit code; mandatory live cases không skipped/mock; file ACL/revoke/CSRF/concurrency/F5/restart và AI down đạt; các fail có ticket sửa rồi chạy lại phạm vi bị ảnh hưởng |
| T37 — Tải và tài nguyên | 1 | A | T36 | load_test.py, account/seed thực có quyền; chạy riêng nghiệp vụ/AI, warm-up/máy/dataset/timing/error semantics rõ | 50 user nghiệp vụ p95<1s, lỗi<1%; 5 AI p95<15s; không bỏ failed request để đẹp p95; AI off nghiệp vụ vẫn lưu được; lưu raw result/cấu hình RAM/CPU và giới hạn |
| T38 — Backup và restore local | 1 | A | T36, T07 | Sửa backup.ps1/restore-drill.ps1 cho PG + local files + manifest; cấu hình khóa cần phục hồi giữ riêng; DB/root đích mới | Tạo dump, hash tệp, restore vào nơi mới; so row count/metadata/hash và chạy lại login+file+nghiệp vụ; tổng<15phút; không đụng DB/root hiện hành; ghi mọi bước cần hoàn thành, không chỉ parser pass |
| T39 — Gói bàn giao và demo | 1 | B | T36, T37, T38, T35 | Source/env mẫu/lockfiles/migration/data/checkpoint đúng phạm vi, hướng dẫn native/theo vai trò; báo cáo/slides/video10bước; PROGRESS/M13-ACCEPTANCE mới | Chạy thư mục sạch; không Docker/Redis/Express runtime ngầm; đủ FEAT/TC mapping; số liệu đúng release; không kèm .env thật/password/token/PII/cache; hạn chế và các tiêu chí chưa đạt được nêu rõ |

## 2. Thứ tự cấp việc cho hai AGY

Không cấp toàn bộ 40 ticket một lần.

1. Codex làm T00; B nhận T01. A có thể nhận T02 sau khi snapshot và quy tắc DB đã chốt.
2. A đóng các ticket nền T03–T08 theo dependency; B làm T09 và chuẩn bị candidate dữ liệu T32/corpus T31, xác minh UI. Không chạy quality gate khi chưa đủ dependency.
3. A làm T10/T11 rồi T12–T16; B làm T17–T20 khi các dependency tương ứng đã ACCEPTED.
4. A làm T21/T22/T25; B làm T23/T24/T26/T27. Hai worker được chia module, không cùng sửa file chung.
5. A làm T28/T29 rồi T33/T34; B làm T30/T31/T35 và khép dữ liệu T32. T32 phải chuẩn bị từ đầu, không đợi đến bước 5 mới soạn 1.320 mẫu.
6. Codex điều phối T36; sau đó A chạy T37/T38 tuần tự để kiểm soát tài nguyên, B chuẩn bị T39. Chỉ chốt T39 sau kết quả tải/restore.

Ưu tiên giải quyết blocker: boot/migration → session/quyền → dữ liệu/tệp → nghiệp vụ sai số hoặc mất dữ liệu → luồng UI → AI/data → tải/tài liệu. Mọi lỗi lộ dữ liệu/vượt quyền đứng trước công việc làm đẹp.

## 3. Phạm vi file và migration

Mỗi lần giao việc ghi rõ whitelist thực tế. Các nhóm dưới đây là phạm vi tham chiếu, không phải quyền sửa tự do mọi file.

| Nhóm | File/thư mục tham chiếu |
| --- | --- |
| Runtime Java | backend/pom.xml; backend/src/main/resources/application*.yml; core/security; core/storage; test AbstractIntegrationTest và cấu hình DB test |
| Runtime AI | ai-service/requirements.txt; app/main.py; app/worker.py; app/security.py; app/ai_api.py; app/tasks.py và tests tương ứng |
| Migrations | backend/src/main/resources/db/migration; giữ số qua Codex trước khi tạo; không sửa V1–V14 đã áp dụng |
| Nghiệp vụ | backend/.../modules/{auth,user,organization,academic,attendance,grading,content,library,administration,learning,youth,notification,reporting,ai} |
| UI | frontend/src/pages; components; api; types; context; test và e2e của đúng module |
| Chạy/CI/tài liệu | .env.example, package scripts, launcher, .github/workflows, infra/scripts, README/SETUP/HUONG-DAN và docs/implementation |

Migration registry đề xuất theo nhóm, số thực tế cấp khi triển khai:

- Session JDBC.
- Public rate-limit/visitor tables, nonce TTL và cleanup indexes.
- AI ingestion jobs với source/revision/idempotency/lease và index polling.
- Các bổ sung nghiệp vụ thực sự cần sau khi tái hiện lỗi.

Không gom thay đổi nghiệp vụ không liên quan vào migration hạ tầng. Không thêm Redis shim, broker thay thế hoặc một hệ thống job tổng quát.

## 4. Mẫu lệnh giao việc có thể dùng trực tiếp

### Mẫu chung

> Ticket: Txx — tên. Owner: AGY-A/B. Baseline: ID snapshot/commit hiện hành. Trọng số: n điểm.
>
> Mục tiêu: mô tả hành vi người dùng hoặc trạng thái hệ thống phải đạt.
>
> Đọc trước: kế hoạch 11/11, hàng ticket, FEAT/TC liên quan, source/callers và tests hiện có.
>
> File được sửa: danh sách whitelist cụ thể; file chung và migration chỉ sửa sau khi Codex cấp owner/số.
>
> Cách làm: tái hiện trước; giữ chức năng đang đúng; sửa tối thiểu đủ API/UI/schema/caller/fixture; không đổi kiến trúc ngoài ticket.
>
> Ràng buộc: không Docker/Redis/RQ/Testcontainers; không localStorage token; không bỏ CSRF/ACL; không fake success; không sửa checksum migration cũ; không đụng dữ liệu người dùng; không gọi trả phí.
>
> Nghiệm thu: sao chép tiêu chí observable của ticket; liệt kê dữ liệu, vai trò và lệnh kiểm chứng.
>
> Đầu ra: thay đổi review được, báo cáo theo mẫu dưới và artifact bằng chứng. Dừng ở READY_FOR_REVIEW; không tự ACCEPTED hoặc tự chuyển sang ticket khác.

### Gói đầu tiên cho AGY-A sau T00

> Nhận T02. Làm PostgreSQL17/pgvector native và DB integration test riêng cho dự án hiện có. Trước hết kiểm tra máy có PG ở đâu, psql/pg_dump và extension vector có sẵn hay chưa; không giả định không có chỉ vì thiếu PATH. Không chạy Docker.
>
> Đọc V1–V14, application.yml/application-test.yml, AbstractIntegrationTest và các bài integration đang opt-in. Thiết lập cấu hình DB thực truyền từ môi trường và kiểm tra không trỏ vào DB demo. Bỏ phụ thuộc lifecycle Testcontainers trong nền test, giữ nguyên các assertion nghiệp vụ.
>
> Bằng chứng: phiên bản PG/extension, migration clean/validate, boot/restart giữ dữ liệu, một bài rollback DB thật và cách suite live thất bại rõ khi DB test chưa sẵn sàng. Không tính skipped là đạt. Báo vấn đề pgvector/native ngay nếu chặn, kèm log đã che secret.
>
> Chưa sửa session, queue hoặc nghiệp vụ trong T02; ghi nhu cầu để Codex cấp ticket tiếp.

### Gói đầu tiên cho AGY-B sau T00

> Nhận T01. Đối chiếu đủ 144 FEAT/TC với runtime frontend/backend/AI hiện tại, không dùng trạng thái prototype trong FEATURE-MATRIX để kết luận runtime mới đã xong.
>
> Tập trung hành vi xóa/ngừng theo dõi HS, category upsert/ẩn, bài viết thu hồi, lịch theo lớp/tuần, trợ lý dữ liệu cá nhân qua Java, seed đủ vai trò và các ca Docker/Redis phải thay. Mỗi nghi vấn phải có file/API/UI và kết quả đọc hoặc ca tái hiện; không kết luận thiếu endpoint chỉ vì không dùng đúng một HTTP verb.
>
> Đầu ra: bảng 144 hàng có FEAT, TC, actor/scope, route, API, service/schema, ticket, trạng thái, bằng chứng còn thiếu. Giữ ID gốc, mô tả tiêu chí native mới cho hạ tầng; không sửa implementation ở ticket khảo sát.

## 5. Mẫu báo cáo AGY và điều kiện review

Mẫu báo cáo:

- Ticket / Owner / trạng thái: READY_FOR_REVIEW hoặc BLOCKED.
- Baseline ID và danh sách file thực sửa.
- Vấn đề tái hiện: input, role/scope, kết quả trước; hành vi sau.
- Thay đổi chính và lý do; thay đổi contract/migration nếu có.
- Lệnh đã chạy, toolchain và dữ liệu đích; exit code.
- Số pass/fail/skipped; chỉ rõ unit/mock/integration/live/browser/benchmark.
- Bằng chứng: logs/report/screenshots đã che secret, SQL đối chiếu hoặc manifest/hash.
- Phần chưa chạy/lỗi còn lại/rủi ro; cách rollback thay đổi và yêu cầu dependency.

Điều phối viên chỉ chuyển ACCEPTED khi:

1. Diff đúng ticket; không sửa file người khác hoặc xóa dữ liệu.
2. API/UI/schema/callers nhất quán; không đổi format đang dùng mà không cập nhật.
3. Test phù hợp chứng minh hành vi, bao gồm nhánh lỗi/quyền/tương tranh quan trọng; ảnh một màn hình không đủ.
4. Chạy lại ít nhất kiểm tra chính trên baseline tích hợp, không chỉ tin báo cáo AGY.
5. Không có lỗi P0/P1 mới; các dependency/native/no-Docker/no-Redis đạt đúng phạm vi.
6. Cập nhật FEAT/TC tương ứng và điểm sau nghiệm thu, ghi nguồn bằng chứng.

Nếu kiểm tra cần integration thật mà chỉ có mock thì giữ READY_FOR_REVIEW hoặc BLOCKED theo dependency; không cộng điểm.

## 6. Cổng kiểm chứng kỹ thuật

Lệnh hiện có, chỉ chạy khi môi trường của ticket sẵn sàng:

- Frontend: npm --prefix frontend run typecheck; npm --prefix frontend run lint; npm --prefix frontend test -- --maxWorkers=1; npm run build.
- Java: backend/mvnw.cmd test; giới hạn Maven và fork theo RAM; cổng integration được cấu hình DB test native. Không coi lệnh mặc định skip integration là đủ.
- Python: dùng đúng executable Python3.12/venv; python -m pytest ai-service/tests và các tests script; live queue/nonce phải chuyển sang PostgreSQL.
- Browser: bộ fixture hiện có là regression UI; bộ live riêng phải chỉ định base URL native và không mock network. gateway-integration cần bỏ giả định gateway Docker và bổ sung workflows thật.
- Scripts: parser check chỉ là bước đầu; launcher, backup và restore phải chạy trên đích demo/test và có kết quả observable.

Lệnh gỡ phụ thuộc không được dùng để xóa mù:

- Quét imports/dependencies/config/scripts/CI đang hoạt động cho Redis, RQ, Testcontainers và lệnh Docker.
- Nội dung archive, lịch sử nghiên cứu và mô tả quyết định có thể nhắc tên Docker/Redis; phân biệt với phụ thuộc runtime.
- Kiểm tra process/network chứng minh không có kết nối 6379/Docker socket từ bản đang nghiệm thu; không chỉ dựa vào kết quả rg.
- Không dùng docker system prune, compose down -v hoặc lệnh uninstall. Mục tiêu là bỏ phụ thuộc dự án, bảo toàn dữ liệu và công cụ trên máy.

## 7. Tiến độ ban đầu

- ACCEPTED: 0 ticket / 0 điểm của đợt triển khai mới.
- PLANNED: 40 ticket / 100 điểm.
- Điều phối hiện tại: chỉ chuẩn bị kế hoạch; không có lịch hoặc worker mới được bật.
- Kiểm tra mới trong đợt khảo sát: frontend typecheck và lint đạt; các số test khác là bằng chứng lịch sử theo tài liệu chính.

Các phần cần người phụ trách dữ liệu/GVHD tham gia: duyệt corpus, 240 câu RAG, 1.200 mẫu định tuyến +120 OOD, chấm chất lượng và xác nhận thay đổi tiêu chí nếu có. Chuẩn bị sớm; AGY không tự tạo dấu duyệt.
