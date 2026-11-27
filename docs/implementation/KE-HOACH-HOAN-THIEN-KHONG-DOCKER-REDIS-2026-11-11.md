# Kế hoạch hoàn thiện chức năng và gỡ Docker/Redis

Ngày lập: 11/11/2026, giờ Việt Nam. Trạng thái: KẾ HOẠCH, chưa triển khai thay đổi.

Yêu cầu hiện hành: vừa hoàn thiện các chức năng chính, vừa tạm đưa Docker và Redis ra khỏi dự án đang chạy. Chuẩn bị đầu việc để Codex điều phối AGY; bước hiện tại chỉ khảo sát và lập kế hoạch.

## 1. Kết luận sau khảo sát

Dự án đã có khung nghiệp vụ khá rộng; việc cần làm là đóng các khoảng trống, sửa lỗi tích hợp và chứng minh các luồng chạy thật. Không có căn cứ để viết lại toàn bộ.

Runtime được chọn trong package.json ở thư mục gốc là frontend/ React–TypeScript → backend/ Java–Spring Boot; ai-service/ Python phục vụ AI. src/, server/, HTML và ZIP cũ là nguồn đối chiếu. Không quay về Express/SQLite chỉ để bỏ Docker.

Những gì đã xác định:

| Phát hiện | Bằng chứng trong repository | Hệ quả cho kế hoạch |
| --- | --- | --- |
| Các phân hệ M02–M12 đều có mã nguồn, API và màn hình tương ứng | frontend/src/App.tsx; backend/src/main/java/.../modules; ai-service/app | Tái sử dụng, kiểm tra theo luồng; chỉ bổ sung phần thực sự thiếu |
| Chưa nghiệm thu tích hợp toàn hệ thống | M13-ACCEPTANCE.md: G01–G12 đều PENDING | Không lấy số file, route hoặc unit test làm % chức năng hoàn tất |
| Docker vẫn nằm trên đường chạy chính của demo | CHAY-WEB-DEMO.bat gọi docker info/compose; SETUP.md và .env.example hướng dẫn Compose | Phải sửa launcher, cấu hình, hướng dẫn và CI, không chỉ ngừng container |
| Java còn phụ thuộc Redis | pom.xml; application.yml; PublicRateLimiter; SiteStatisticsService | Thay session, rate limit và thống kê bằng PostgreSQL |
| Python còn phụ thuộc Redis/RQ | requirements.txt; worker.py; ai_api.py; security.py; main.py | Thay queue, nonce chống replay, readiness và tests |
| Integration test hiện cần Docker | AbstractIntegrationTest dùng PostgreSQL/Redis Testcontainers; nhiều bài opt-in | Chuyển sang PostgreSQL native, DB test riêng và cổng bắt buộc |
| Upload hiện chỉ có implementation MinIO | FileStorageService và MinioFileStorageService; launcher cũng ghi upload chưa sẵn sàng | Bổ sung local storage theo interface sẵn có, giữ nguyên kiểm tra quyền |
| Không thể bỏ pgvector tùy tiện | V1 tạo extension vector; V13 dùng vector(384) | PostgreSQL native phải có pgvector trước khi chạy Flyway |
| Seed hiện chỉ tạo sáu danh tính cơ bản | DemoDataSeeder | Bổ sung Giáo vụ, Giám thị, Văn phòng, Thủ thư, Đoàn và các tài khoản kiểm tra chéo phạm vi |
| Một số hành vi cần khép kín so với ma trận | AcademicController chưa có thao tác xóa hồ sơ HS; danh mục CMS dùng upsert/active; DELETE bài viết thực hiện thu hồi | Đối soát hành vi xóa/ẩn/ngừng theo dõi với lịch sử dữ liệu; không giả định CRUD đã đủ |
| Trợ lý cá nhân còn khoảng trống cần đối chiếu | FEAT-M11-10 yêu cầu hỏi dữ liệu cá nhân qua Java; AiChat/AiService hiện là chat tri thức, không có luồng công cụ cá nhân tương ứng | Bổ sung thao tác có danh sách cho phép, lấy điểm/chuyên cần từ Java đúng quyền; không đưa hồ sơ vào RAG |
| Tài liệu có dấu vết chưa đồng bộ | TEST-PLAN có tiêu đề 96 ca nhưng có 144 dòng TC duy nhất; README nói Docker hoãn trong khi launcher vẫn dùng | Đồng bộ tài liệu và thay tiêu chí hạ tầng cũ bằng tiêu chí mới |
| Phần lớn mã dự án hiện chưa được Git theo dõi | git status hiển thị frontend/, backend/, ai-service/ và nhiều tài liệu là untracked | Bảo toàn snapshot hiện tại trước khi chia AGY; worktree từ HEAD có thể không chứa mã đang thấy |

Các phát hiện về thiếu luồng ở trên là kết quả đọc mã, chưa phải lỗi được tái hiện trên hệ thống live.

### Bằng chứng kiểm tra hiện có

- Đã đọc tài liệu kế hoạch DOCX gốc, ROADMAP, MASTER-PLAN, PROGRESS, ma trận yêu cầu, bảng nghiệm thu; đối chiếu cấu hình, routing, API client, controller, các service nền tảng/nghiệp vụ/AI và cấu trúc tests.
- Đếm trực tiếp: 144 FEAT và 144 TC duy nhất, phân bố theo M01–M13 là 7/14/9/8/11/16/9/13/17/12/11/10/7.
- Báo cáo Java đã lưu: 140 tổng, 130 pass, 10 skipped, 0 fail/error; đây là kết quả cũ, không phải chạy lại ngày 11/11.
- Log frontend đã lưu: 48 unit/component pass; browser lần tổng 23 pass, 1 fail rồi bài lỗi được chạy riêng và pass. Chưa có bằng chứng full browser suite chạy lại sạch sau lần sửa đó.
- Bảng nghiệm thu cũ ghi Python 22 pass, 2 skipped. Chưa chạy lại Python hoặc Java trong lần khảo sát này.
- Chạy mới ngày 11/11: frontend typecheck và lint đều exit 0. Chưa chạy build, E2E hoặc dịch vụ thật.
- Máy khảo sát: Node 24.12, JDK 21, RAM khoảng 7,6 GB; Python mặc định 3.13 nhưng launcher có runtime 3.12.14. Chưa thấy psql/pg_dump trong PATH và chưa thấy Windows service PostgreSQL; cần preflight, chưa kết luận máy không có PostgreSQL ở vị trí khác.

## 2. Phạm vi và kiến trúc sau thay đổi

Đích là bản demo tích hợp chạy trực tiếp trên Windows, không cần Docker Desktop, Docker Compose, Redis server hoặc RQ. PostgreSQL vẫn là nguồn dữ liệu có thẩm quyền; Java và Python giữ nguyên ranh giới nghiệp vụ.

| Thành phần | Phương án đích |
| --- | --- |
| Frontend | React/TypeScript hiện có; Vite proxy /api và /actuator khi phát triển |
| Backend | JDK 21 + Maven Wrapper + Spring Boot hiện có |
| Database | PostgreSQL 17 native + pgvector; DB demo và DB test tách riêng |
| Phiên đăng nhập | Spring Session JDBC lưu PostgreSQL; giữ cookie HttpOnly/SameSite, CSRF, rotate session ID và securityVersion |
| Giới hạn truy cập | Bộ đếm cửa sổ thời gian trong PostgreSQL, UPSERT nguyên tử, cleanup có chỉ mục |
| Thống kê truy cập | PostgreSQL lưu fingerprint băm theo ngày, last_seen và tổng theo ngày; online là ước lượng trong 5 phút |
| Chống replay Java→Python | Nonce duy nhất trong PostgreSQL, insert nguyên tử, có expires_at và dọn hết hạn |
| Ingestion nền | Worker Python polling PostgreSQL cho job ingestion; có claim/lease, retry và chống xử lý trùng |
| Upload/Download | LocalFileStorageService triển khai FileStorageService; metadata vẫn trong stored_files; tải qua controller kiểm tra quyền |
| Email | Mailpit chạy native ở local; giữ queue email PostgreSQL đang có. SMTP thật là cấu hình tùy môi trường |
| AI | Python 3.12 được chỉ định rõ; FastAPI và worker native; encoder chuẩn bị trước; model/LLM có trạng thái sẵn sàng riêng |
| Demo đóng gói | PowerShell/batch start, stop, preflight và kiểm tra health; có cách chạy bundle build và SPA deep link |

Local storage là phương án mặc định được đề xuất để bảo đảm upload chạy được sau khi bỏ Docker. MinIO có thể giữ làm adapter tùy chọn, không nằm trong điều kiện khởi động/nghiệm thu local và không tự xóa dữ liệu cũ.

Dockerfile, Compose và tài liệu triển khai cũ được đưa vào khu vực lưu trữ tham chiếu, tách khỏi hướng dẫn/lệnh/CI hiện hành. Redis/RQ bị loại khỏi dependency và mã runtime đang dùng. Không cài lại Redis bằng công cụ khác để giữ phụ thuộc ngầm.

### Các ràng buộc phải giữ

1. Không sửa checksum hoặc viết lại V1–V14 trên DB đã từng migrate. Schema bổ sung dùng migration mới, số do điều phối viên giữ; V15+ chỉ là dải dự kiến.
2. Không xóa Docker volume, DB, kho tệp, ZIP gốc, SQLite gốc hoặc cài đặt Docker trên máy. Nếu dữ liệu chỉ nằm trong volume cũ, ghi nhận phương án xuất/khôi phục trước khi chuyển môi trường.
3. Khi đổi session Redis sang JDBC, phiên cũ hết hiệu lực và người dùng đăng nhập lại; dữ liệu nghiệp vụ không bị xóa.
4. Không thay session bằng token lưu localStorage; không bỏ CSRF hoặc vô hiệu hóa phân quyền để demo chạy.
5. Không thay queue bền vững bằng danh sách trong RAM hoặc FastAPI BackgroundTasks rồi coi là tương đương sau restart.
6. Giữ outbox, mail queue và lịch xử lý đang dùng PostgreSQL; không xây lại một nền tảng queue tổng quát.
7. Không gọi LLM trả phí hoặc tự tải model trong request. Nghiệp vụ thường phải hoạt động khi AI tắt.
8. Không mở rộng sang học bạ chính thức, SSO, thu phí, nhận diện khuôn mặt, tự xếp thời khóa biểu hoặc tích hợp hệ thống trường chưa có API.

## 3. Cách tính %

Không gán một con số như “dự án đã xong 80%” khi các luồng live chưa được kiểm chứng.

Kế hoạch này chia đợt hoàn thiện mới thành 100 điểm nghiệm thu. Đây là trọng số công việc và mức đạt của đợt sửa mới, không phải tỷ lệ dòng code đã viết. Tại lúc lập kế hoạch: 0/100 điểm của đợt triển khai mới đã nghiệm thu.

Mỗi ticket có trọng số trong AGY-BACKLOG-2026-11-11.md. Chỉ cộng điểm khi điều phối viên xác nhận ACCEPTED sau khi kiểm tra thay đổi và bằng chứng. READY_FOR_REVIEW, “đã code xong”, test mock pass hoặc integration skipped đều chưa được cộng.

Tiến độ = tổng trọng số ticket ACCEPTED. Đồng thời theo dõi riêng độ phủ 144 yêu cầu: ACCEPTED / 144. Không cộng hai chỉ số này vào nhau.

Một ticket chỉ được tách nhỏ để cộng một phần khi các đầu ra tách rời và tiêu chí nghiệm thu được điều phối viên ghi trước; AGY không tự khai 90–99%.

## 4. Các giai đoạn và cổng nghiệm thu

| Giai đoạn | Nội dung | Trọng số | Mốc cộng dồn | Chủ trì | Điều kiện hoàn tất |
| --- | --- | ---: | ---: | --- | --- |
| P0 | Khóa phạm vi, bảo toàn baseline, đối soát 144 yêu cầu | 5% | 5% | Codex + B | Có snapshot đủ mã hiện tại; ma trận quyền/API/luồng; backlog và owner rõ |
| P1 | Gỡ Docker/Redis và làm nền tảng native | 15% | 20% | A | Boot sạch, migrate và restart; session, rate limit, stats, nonce, queue, upload và launcher không phụ thuộc hai công cụ |
| P2 | Tài khoản, tổ chức, phân quyền và dữ liệu demo | 10% | 30% | A; B kiểm tra UI | Đăng ký/xác minh/reset/login/logout và đổi quyền chạy thật; đủ persona và chặn truy cập chéo |
| P3 | Học vụ, chuyên cần, điểm và lịch | 15% | 45% | A; B hỗ trợ UI | CSV500, liên kết PH, điểm danh/đơn phép, công bố/sửa điểm và lịch/tệp qua browser thật |
| P4 | Cổng công khai, CMS, thư viện, dịch vụ công | 10% | 55% | B | Dữ liệu đã duyệt mới công khai; upload, mượn sách, hồ sơ, tra cứu bí mật và tiếp nhận khép kín |
| P5 | Bài tập, Quiz, Đoàn, thi đua và vinh danh | 10% | 65% | A: LMS; B: Đoàn | Giao/nộp/chấm thật; Quiz40; duyệt nhiều cấp; không lệch lịch sử/điểm khi cạnh tranh |
| P6 | Thông báo, email, báo cáo, thống kê và audit | 8% | 73% | B; A hỗ trợ delivery | Số liệu khớp SQL; email native; inbox dedup; retry/expiry; dữ liệu đúng phạm vi |
| P7 | RAG, công cụ trợ lý và đánh giá chất lượng | 12% | 85% | A; B: UI/corpus | Ingestion/retrieve/authorize/generate/revalidate chạy thật; đủ 240 câu được duyệt; không rò rỉ |
| P8 | Dataset, learner đa nhịp, đối chứng và release model | 10% | 95% | A; B: dữ liệu/báo cáo | Dataset 1.200+120, group split; 7 cấu hình × 3 seed; báo cáo thật, routing và rollback kiểm chứng |
| P9 | Hồi quy, tải, khôi phục, đóng gói và hồ sơ bảo vệ | 5% | 100% | Codex điều phối A/B | Full suite live, tải, restore, demo, hướng dẫn sạch và tài liệu dùng số đã đo |

Mốc cộng dồn chỉ đúng khi toàn bộ các nhóm đứng trước đã được nghiệm thu. Hai nhánh độc lập có thể làm song song.

### P0 — Chuẩn bị điều phối

- Lập snapshot mã nguồn hiện tại và danh sách file có/không theo dõi; không làm mất thay đổi người dùng.
- Ánh xạ từng FEAT/TC vào route, API, service, schema, test và ticket; không dùng ma trận trạng thái prototype làm trạng thái runtime mới.
- Đổi các ca hạ tầng M01-01/03/04/05 và M13-05/07 sang phương án native tương đương. Giữ mã yêu cầu gốc để truy vết, ghi lý do thay đổi theo yêu cầu ngày 11/11.
- Chốt nghĩa xóa/ngừng theo dõi HS, xóa/ẩn danh mục, thu hồi bài; bổ sung nếu thiếu hành vi cần thiết, không thêm endpoint chỉ vì tên CRUD.
- Ghi baseline checks, hợp đồng envelope/pagination, permission và thời gian Asia/Ho_Chi_Minh.
- Nghiệm thu: không yêu cầu nào bị bỏ quên hoặc bị tính hai lần; các ticket có owner, dependency và bằng chứng.

### P1 — Loại bỏ phụ thuộc và chạy native

Thứ tự sửa:

1. Preflight PostgreSQL/pgvector và DB test riêng; chạy đủ migration với Hibernate validate; boot lần hai giữ dữ liệu.
2. Thay hai dependency Redis Java bằng Spring Session JDBC; quản lý bảng session bằng migration; kiểm tra login/F5/logout/timeout/restart/đổi quyền.
3. Sửa PublicRateLimiter và SiteStatisticsService: SQL nguyên tử, hết hạn, dedup và cleanup; giữ mã lỗi 429/503 chính xác.
4. Thay consume_nonce bằng INSERT ... ON CONFLICT DO NOTHING trong PostgreSQL. Vẫn kiểm tra chữ ký, method, path, body hash, issuer/audience và hạn token.
5. Thay RQ bằng hàng đợi ingestion PostgreSQL. Mỗi job có idempotency key source+revision, trạng thái, số lần thử, next_run_at, lease và lỗi; claim bằng FOR UPDATE SKIP LOCKED rồi commit trước công việc nặng.
6. Lease có thời hạn và cơ chế gia hạn/fencing; worker chết thì job được phục hồi, worker cũ không được ghi đè kết quả của lần claim mới. Không giữ transaction/khóa DB suốt quá trình encode.
7. Xử lý race Java dispatch đánh dấu QUEUED và Python kết thúc: không cho QUEUED ghi đè READY/FAILED. Không nhận lại job đã READY một cách mù quáng.
8. Viết local storage adapter, chọn bằng cấu hình; UUID object key, chuẩn hóa root path, chặn traversal/symlink thoát root; giữ SafeFileUpload, metadata, kiểm tra owner/phạm vi và rollback cleanup.
9. Sửa main.py readiness, requirements, tests; bỏ Testcontainers đang bắt buộc Docker. CI dùng PostgreSQL dịch vụ hệ điều hành, không dùng services image Redis/Postgres hoặc Docker action thay thế ngầm.
10. Viết launcher/preflight/stop native và hướng dẫn nạp .env thống nhất. AI bật riêng; kiểm tra health HTTP thay vì chỉ nhìn port. Không tự dừng process không do launcher sở hữu.
11. Đồng bộ .env.example, README, SETUP, hướng dẫn triển khai, UI nhắc Redis và scripts backup/restore; chuyển cấu hình Docker cũ vào khu vực tham chiếu.

Nghiệm thu P1: chạy trên môi trường không có Docker/Redis trong PATH; không thử kết nối 6379 hoặc Docker socket; tải tệp và email demo được; boot/fail rõ khi thiếu PG; AI tắt không làm nghiệp vụ chết. Health không báo xanh cho feature chưa có model.

### P2 — Xác thực, phân quyền, tổ chức

- Seed đầy đủ vai trò: admin kỹ thuật, BGH, Giáo vụ, Giám thị, Văn phòng, Thủ thư, Đoàn, GVCN, GV bộ môn, HS, PH đã/chưa xác minh.
- Có hai lớp/hai môn và PH có con khác nhau để kiểm tra chéo; ít nhất 40 tài khoản HS trong fixture Quiz. Dữ liệu demo và dữ liệu tải/CSV tách được, không seed hàng loạt lên DB người dùng.
- Hoàn thiện quản lý user/phòng ban/thành viên và gán scope bằng dữ liệu lựa chọn thay vì phải đoán ID khi thao tác chính.
- Kiểm tra email đăng ký và reset qua Mailpit native bằng một mailbox test không có hậu tố .invalid: MailQueue hiện chủ động bỏ qua địa chỉ .invalid của seed.
- Nghiệm thu: khóa sau 5 sai theo cấu hình; token xác minh/reset dùng một lần kể cả cạnh tranh; không lộ user tồn tại; thay quyền/password/disable vô hiệu phiên phù hợp; admin kỹ thuật không tự có quyền xem điểm.

### P3 — Học vụ, chuyên cần, điểm, lịch

- Học vụ: tạo/sửa năm và học kỳ, khối/lớp/môn, phân công, hồ sơ, chuyển lớp/trạng thái, ngừng theo dõi có audit và giữ lịch sử.
- CSV: validate rồi apply 500 dòng; sai một dòng không ghi một phần; trùng mã/CCCD/email; UTF-8/dấu phẩy/quoted fields; export chống formula injection.
- PH: gửi liên kết → cán bộ xác minh → xem con đúng quyền → thu hồi → mất quyền ngay, kể cả URL tệp.
- Điểm danh: bốn trạng thái, lưu cả lớp, khóa sổ, sửa có lý do, lịch sử; phân biệt chưa ghi và vắng. Đơn nghỉ/trễ được duyệt cập nhật đúng buổi.
- Điểm: tạo cột, nhập/lưu/công bố; HS/PH chỉ thấy điểm công bố; đề xuất sửa → người khác duyệt → cập nhật và thông báo. Trung bình giữ nhãn mô phỏng, không thay điểm thiếu bằng 0.
- Lịch: báo giảng, giáo án/tệp, coi thi, công tác; có cách xem theo lớp/tuần từ dữ liệu lịch hiện có, đúng múi giờ và đúng người phụ trách.
- Nghiệm thu: F5/đăng nhập tài khoản khác đọc được dữ liệu đã lưu; 10 người sửa đồng thời không ghi đè im lặng; lỗi 409 có đường tải lại; thử API sai scope bị chặn.

### P4 — Cổng công khai và các quy trình tiếp nhận

- Đối chiếu trang chủ/banner/ticker, giới thiệu/BGH/tổ chức, văn hóa/hoạt động, tin/thông báo, nguồn Sở, gallery/video, tuyển sinh, sitemap/search và mobile theo M06.
- Giữ nội dung demo có nhãn; không trình bày lịch/điện thoại/quy định mô phỏng như thông tin chính thức đã xác thực.
- CMS: nháp → gửi → yêu cầu sửa/duyệt → đăng ngay/hẹn giờ → thu hồi; chỉ phiên bản được duyệt được công khai. Danh mục sửa/ẩn và bài liên quan phải có hành vi nhất quán.
- Thư viện: danh mục, search, quyền đọc/tải, revision; gửi duyệt/thu hồi; mượn → xử lý → trả/từ chối.
- Dịch vụ công/góp ý: gửi kèm tệp → nhận mã bí mật thật → tra cứu → phân công → xử lý → phản hồi/lịch sử. Chặn liệt kê hồ sơ, đoán mã, lộ file và fake success.
- Nghiệm thu: khách không thấy nháp/tệp riêng; lịch đăng qua thời điểm thực; thu hồi có hiệu lực; API 500 hiển thị lỗi và không sinh mã hồ sơ.

### P5 — Học tập và Đoàn

- LMS: giao bài đúng lớp/môn, snapshot người nhận, hạn nộp, text/tệp, nộp/chấm/nhận xét, hủy và thông báo; sửa đúng bug phát hiện qua SQL/browser.
- Quiz: tạo câu hỏi/phòng/PIN, join, polling, mở/đóng câu, chống trả lời lặp hoặc sau hạn, tính điểm và kết thúc; thử 40 HS đồng thời.
- Giữ tự luyện SGK và vòng quay: đây là tương tác theo lượt; có nhãn rõ kết quả không tự ghi sổ điểm. Không ép lưu server những trạng thái chỉ là hiệu ứng hoặc một lượt chơi.
- Đoàn: chi đoàn/đoàn viên/tìm-lọc/mã thẻ/chuyển-xóa logic; kế hoạch duyệt hai cấp, điểm danh, tin và video qua CMS.
- Thi đua: cộng/trừ có lý do, lịch sử, thống kê tuần/tháng, podium; bảng vàng đủ bốn bước, duyệt độc lập; achievements CRUD.
- Nghiệm thu: không nhân đôi điểm/đáp án khi gửi lại; không lộ đáp án đang thi; snapshot chi đoàn bảo toàn lịch sử khi chuyển thành viên.

### P6 — Delivery và báo cáo

- Tận dụng notification dispatcher/mail queue/outbox sẵn có. Đối chiếu sự kiện từ điểm danh, điểm, bài tập, đơn phép, hồ sơ và tài khoản.
- Inbox/chuông/đọc tất cả đúng người nhận, dedup khi dispatcher chạy lại. SMTP retry, hết hạn, mã hóa body và xóa body sau gửi/hết hạn.
- Dashboard BGH, học vụ, phổ điểm, tải dạy, kỹ thuật, audit và hồ sơ cá nhân lấy dữ liệu thật, lọc đúng năm/học kỳ/lớp.
- Thống kê truy cập PostgreSQL kiểm tra unique hit theo ngày và online 5 phút, qua ranh giới ngày Việt Nam; tránh double count khi đồng thời.
- Nghiệm thu: bộ dữ liệu có số biết trước, so UI/API với truy vấn SQL độc lập; SMTP tắt rồi bật không mất việc. SMTP vẫn là at-least-once, không hứa exactly-once khi crash.

### P7 — RAG và trợ lý

- Corpus chỉ chứa tri thức nhà trường đã duyệt. PDF text/DOCX/HTML → extract → chunk theo tokenizer → embedding → vector/keyword/RRF. PDF scan báo cần OCR.
- Giữ authorize trước generate và revalidate toàn bộ context sau generate; không chỉ kiểm tra citation được trả về.
- Bổ sung công cụ cá nhân theo allowlist của Java: điểm/chuyên cần của bản thân hoặc con VERIFIED; cần chọn học sinh/học kỳ rõ; không đưa hồ sơ vào corpus hay prompt Python.
- UI hỏi đáp/tóm tắt/soạn nháp, dẫn nguồn bấm mở được, từ chối rõ, lỗi/timeouts có thật; bản nháp đi qua quy trình CMS khi công bố.
- Chuẩn bị 240 câu đánh giá có nguồn/đáp án/quyền và người duyệt; dữ liệu thử bảo mật có thu hồi giữa request, injection, nguồn sai phiên bản và người dùng mất quyền.
- Nghiệm thu an toàn: không phát hành dữ liệu không được phép, không bỏ nonce khi thay Redis, không fallback câu trả lời giả.
- Mục tiêu chất lượng giữ theo đặc tả: đúng ≥85%, nguồn hỗ trợ ≥90%, đo có chấm và lưu đầu ra. Chưa có model/corpus/người chấm/cho phép dùng provider thì vẫn PENDING, không sửa nhãn thành đạt.

### P8 — Nghiên cứu và định tuyến

- Bắt đầu chuẩn bị 1.200 mẫu/8 ý định + 120 OOD ngay từ P0; tách người soạn và người duyệt. AGY chỉ tạo bản nháp, không tự thêm reviewed:true để qua validator.
- Chia theo groupId 60/20/20, không cùng nhóm giữa train/validation/test; version/hash; không dùng dữ liệu HS thật.
- Encoder frozen 384 chiều, ba MLP nhịp 1/4/8; giữ thuật toán và checkpoint/resume sẵn có, kiểm tra optimizer/buffer/RNG.
- Chạy 7 cấu hình × 3 seed 42/43/44, lưu manifest/checkpoint/log; chọn model/ngưỡng bằng validation.
- Báo cáo macro-F1, confusion matrix, forgetting, old/new class accuracy, OOD/ID rejection, cập nhật, bộ nhớ và latency gồm encoder/HTTP riêng với MLP-only.
- Kích hoạt phiên bản đã duyệt, feedback consent và duyệt độc lập, export dataset, rollback có audit; gợi ý không tự gửi biểu mẫu.
- Mục tiêu sản phẩm: macro-F1 ≥0,80; mục tiêu latency CPU toàn luồng <50 ms phải đo riêng. Nếu learner đa nhịp không thắng baseline, giữ kết quả âm và có thể phục vụ baseline được duyệt theo đề cương. Không dùng test set để chọn kết quả đẹp.

### P9 — Nghiệm thu cuối và bàn giao

- Chạy lại full unit/component/build/lint và integration/browser live; không ghép một lần fail với bài retest riêng thành “full suite xanh”.
- Bắt buộc luồng đa vai trò, F5, restart, lỗi API, file ACL và revoke; không route.fulfill/mock trên suite tính nghiệm thu live.
- Tải: 50 user nghiệp vụ, p95 <1 giây, lỗi <1%; 5 yêu cầu AI đồng thời, p95 <15 giây; ghi cấu hình máy, dữ liệu, thời gian, warm/cold và tính cả lỗi.
- Backup PostgreSQL + thư mục tệp local + cấu hình cần thiết; restore vào DB/root mới, hash, row count và chạy lại workflow; mục tiêu <15 phút. Không chỉ kiểm tra cú pháp script.
- Tắt AI: nghiệp vụ vẫn thao tác/lưu được; worker chết có phục hồi; thiếu SMTP/storage/PG hiện lỗi đúng tính năng.
- Bộ bàn giao: source/lockfile/migration/env mẫu, dữ liệu demo, corpus/dataset, checkpoint hợp lệ, kết quả đo, hướng dẫn theo vai trò, báo cáo/slides/video demo 10 bước và hạn chế thật.
- Nghiệm thu trên bản source sạch hoặc thư mục độc lập không có dependencies/cache từ máy phát triển; không còn lệnh bắt buộc Docker/Redis.

## 5. Điều phối AGY

Mặc định lập kế hoạch cho hai worker AGY-A và AGY-B theo cấu trúc bàn giao cũ. Chưa khởi động worker, lịch tự động hoặc gửi nhiệm vụ bên ngoài trong bước lập kế hoạch này.

| Vai trò | Trách nhiệm |
| --- | --- |
| Codex điều phối | Giữ phạm vi/hợp đồng, ưu tiên và dependency; cấp số migration và quyền sửa file chung; đọc diff, kiểm tra lại bằng chứng, tích hợp và ký ACCEPTED |
| AGY-A | Native runtime, PostgreSQL/session/queue/security; auth, học vụ, chuyên cần/điểm/lịch; LMS/Quiz; AI và thực nghiệm |
| AGY-B | UI/luồng sử dụng; CMS/thư viện/hồ sơ; Đoàn/thi đua; báo cáo, fixture/dataset nháp và browser acceptance; được sửa backend module được giao |

Quy tắc làm việc:

1. Tối đa một ticket đang triển khai mỗi worker. Một ticket có một owner chịu trách nhiệm cả API/UI/test; cần đổi owner hoặc phạm vi thì Codex ghi vào board.
2. Chỉ làm song song các tập file tách biệt. Các file chung như pom.xml, application*.yml, .env.example, frontend API client/types/auth/App, requirements, seeder và CI phải có owner trong lượt làm.
3. Mọi migration mới được giữ số trước; không để hai AGY cùng tạo V15.
4. Không dùng worktree từ HEAD khi chưa có baseline đủ các file untracked. Dùng snapshot/working copy đầy đủ trước; không tự reset/clean mã người dùng.
5. Máy RAM khoảng 8 GB: build Java, build browser nặng và train encoder/model không chạy đồng thời. Maven/fork giới hạn bộ nhớ; Playwright/Vitest 1 worker; worker ingestion 1 tác vụ lúc đầu.
6. AGY báo BLOCKED kèm lỗi tái hiện và dependency, không tự đổi kiến trúc hay giả lập dữ liệu thành công. Codex điều chuyển việc độc lập.
7. Chưa có dữ liệu được duyệt thì tiếp tục chuẩn bị validator/fixture/UI/error flow, giữ quality gate mở.
8. Không commit/push/deploy, bật trả phí, tạo automation hoặc gửi thông báo ra ngoài chỉ vì có kế hoạch này.

Luồng trạng thái: PLANNED → READY → IN_PROGRESS → READY_FOR_REVIEW → ACCEPTED. Bị từ chối review trở lại IN_PROGRESS; thiếu dependency ghi BLOCKED.

Mỗi báo cáo phải có ticket, baseline, file sửa, thay đổi hành vi, lệnh/test thực chạy, exit code, số pass/fail/skipped, đường dẫn bằng chứng và rủi ro. Không chỉ gửi ảnh UI hoặc câu “đã hoàn thành”.

## 6. Trình tự và lịch mục tiêu

Thứ tự bắt buộc: P0 → nền DB/session P1 → P2 → P3. P4 có thể song song P3 khi nền tảng đã đạt; P5/P6 đi theo dữ liệu nghiệp vụ. Dữ liệu P7/P8 chuẩn bị sớm, thực nghiệm chạy sau khi môi trường và bộ dữ liệu sẵn sàng.

| Khoảng mục tiêu | A | B | Mốc dự kiến |
| --- | --- | --- | --- |
| 11–13/11 | Preflight, DB native, session/queue thiết kế và các sửa nền đầu tiên | Ma trận 144, baseline browser, đề xuất corpus/dataset và kiểm tra UI thiếu luồng | P0; nền P1 có log boot đầu tiên |
| 14–18/11 | Đóng P1, auth/scopes | Seed đa vai trò, các màn hình công khai/CMS trên API thật | P1/P2, hướng tới 30 điểm |
| 19–22/11 | Học vụ/CSV, điểm danh, điểm và lịch | CMS/thư viện/hồ sơ; hỗ trợ nghiệm thu PH→GVCN→BGH | Mốc giữa kỳ 22/11: luồng cốt lõi chạy thật, hướng tới 45 điểm |
| 23–29/11 | LMS/Quiz, hoàn thiện API và delivery | Đoàn/thi đua, dashboard/reporting, browser hồi quy | P4–P6, hướng tới 73 điểm |
| 30/11–06/12 | RAG safety, learner/đối chứng và release | RAG quality, UI trợ lý, dữ liệu/người chấm và báo cáo thực nghiệm | P7/P8, hướng tới 95 điểm nếu dữ liệu/provider sẵn sàng |
| 07–13/12 | Sửa lỗi tích hợp/tải/queue, restore | Mobile, full E2E, tài liệu và demo RC | P9 phần kiểm chứng; không thêm tính năng mới |
| 14–20/12 | Dự phòng lỗi, đóng gói lại từ sạch | Báo cáo/slides/video và nghiệm thu theo vai trò | Mục tiêu 100 điểm trước bàn giao 20/12 |

Đây là lịch mục tiêu theo đề cương gốc, không phải cam kết ngày hoàn tất. P1 ước lượng 3–5 ngày làm việc; các phần nghiệp vụ 2–6 ngày/nhóm tùy lỗi live; dữ liệu và thực nghiệm 4–7 ngày công có thể chuẩn bị chồng lấp. Sau P1 phải hiệu chỉnh lịch bằng lỗi và tốc độ thực tế. Thiếu pgvector native, dữ liệu được duyệt hoặc provider AI là dependency cần ghi rõ, không lấy tiến độ lịch thay cho nghiệm thu.

## 7. Định nghĩa hoàn tất toàn dự án

Chỉ báo hoàn tất khi:

- 100 điểm của đợt hoàn thiện đã ACCEPTED; 144 yêu cầu đã có kết quả và liên kết bằng chứng, các yêu cầu hạ tầng cũ có mapping native được ghi rõ.
- Không còn lỗi P0/P1: không khởi động được, mất dữ liệu, vượt quyền, sai điểm/chuyên cần, lộ tệp, job mất sau restart hoặc phụ thuộc Docker/Redis ngầm.
- Các mục tiêu chất lượng/tải/restore có kết quả đo và đạt, hoặc có biên bản thay đổi tiêu chí được người phụ trách đồ án chấp thuận; không tự hạ chuẩn để đóng gate.
- Các mục nghiên cứu không đạt cải thiện vẫn có báo cáo trung thực; sản phẩm chỉ dùng model được duyệt và có fallback phù hợp đề cương.
- Hướng dẫn trên máy sạch tái lập được; video và tài liệu phản ánh đúng bản release, không dùng số liệu mock thay số đo.

## 8. Tài liệu bàn giao của bước lập kế hoạch

- Tệp này: quyết định kỹ thuật, phát hiện, phạm vi, trọng số, cách sửa, tiêu chí nghiệm thu và lịch.
- AGY-BACKLOG-2026-11-11.md: 40 ticket, owner, dependency, trọng số, file/phạm vi, test và mẫu giao việc.
- MASTER-PLAN, FEATURE-MATRIX, TEST-PLAN, PROGRESS và M13-ACCEPTANCE cũ vẫn giữ làm căn cứ lịch sử. Khi triển khai P0 sẽ đồng bộ trạng thái/tiêu chí mới; kế hoạch này không tự đổi PENDING cũ thành PASS.

Giới hạn khảo sát: chưa khởi động dịch vụ thật, chưa chạy lại toàn bộ tests, chưa kiểm chứng dữ liệu trong Docker volume và chưa đo chất lượng AI/tải/restore. Không có thay đổi mã chức năng hay gỡ dependency ở bước này.
