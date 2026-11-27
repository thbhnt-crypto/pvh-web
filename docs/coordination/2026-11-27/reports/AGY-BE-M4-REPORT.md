# AGY-BE-M4 — Đợt 4 backend: tổ chuyên môn, khen thưởng/kỷ luật, thư viện số sang Java (gọi thẳng nguồn bên thứ 3), sách giấy/thẻ/mượn trả & chuẩn hóa nghiệp vụ TT22 (Phần H)
Trạng thái: DONE
Nhánh / commit: agy-be/work @ 1648b67

## Đã làm
- **Phần A — Hợp đồng API (`contracts/DEPT-API.md`, `contracts/LIBRARY-API.md`, cập nhật `contracts/GRADING-API.md`):**
  - Ban hành và cập nhật đầy đủ `DEPT-API.md` (tổ chuyên môn, thành viên/tổ trưởng/tổ phó, kế hoạch năm/tháng luồng `DRAFT → SUBMITTED → APPROVED_BY_HEAD → APPROVED_BY_VP` / `REJECTED` kèm lý do và gửi lại, lịch họp/biên bản/điểm danh, phân công tổ, báo cáo tổ, khen thưởng/kỷ luật HS), `LIBRARY-API.md` (ánh xạ 1–1 toàn bộ API đọc Python `/thu-vien-so/api/*` sang `/api/v1/library/**`, mượn sách số & tiến độ đọc theo tài khoản trường, chuyển luồng trực tiếp nguồn bên thứ 3 theo Quyết định số 8 KH1, sách giấy/bản sách/thẻ/yêu cầu mượn/mượn-trả/gia hạn/quá hạn/mất sách), và `GRADING-API.md` (cột `CĐ` cụm chuyên đề & hiển thị điểm giữa kỳ đang học).
- **Phần B — Migration V31–V32, Tổ chuyên môn & Khen thưởng/kỷ luật HS (`f75d2de`):**
  - `V31__student_rewards_and_disciplines.sql` (`student_rewards`, `student_disciplines` có luồng đề xuất `PROPOSED`, hiệu lực `ACTIVE` và thu hồi `REVOKED` kèm lý do).
  - `V32__subject_departments_plans_and_meetings.sql`: chuẩn hóa 8 tổ chuyên môn (`TO_TOAN`, `TO_VAN`, `TO_NGOAI_NGU`, `TO_TIN_HOC`, `TO_LY_CONG_NGHE`, `TO_HOA_SINH`, `TO_SU_DIA_KTPL`, `TO_GDTC_GDQP`) + 3 bộ phận (`VAN_PHONG`, `GIAM_THI`, `BGH`), chuyển thành viên an toàn trên DB đang có dữ liệu (mỗi GV thuộc đúng 1 tổ), bảng `dept_plans`, `dept_meetings`, `dept_meeting_attendees`.
  - Phân quyền chặt theo `PQ-03` & `NV-05`: Tổ trưởng/Tổ phó chỉ thao tác trong tổ mình, PHT/HT duyệt cấp trường, GV xem tổ mình; mở rộng API hồ sơ học sinh (`/api/v1/profiles/students/{id}`, `/rewards`, `/disciplines`, `/library`) giữ tương thích ngược `PROFILE-API.md`.
- **Phần C & Phần C sửa (Quyết định số 8 KH1) — Migration V33, Thư viện số Java gọi thẳng bên thứ 3, 0 ghi file nội dung (`0586330`, `bde9c34`, `dd392e6`, `1648b67`):**
  - `V33__digital_library_and_progress.sql` + `DigitalLibraryCatalogImporter` và script độc lập `infra/scripts/import-library/import_digital_library.py` (chỉ đọc JSON danh mục trong `phan-van-hon-local/thu-vien-so/data/`): nhập chính xác **190** sách mở GDL (`lib_books`), **219** SGK lớp 10–12 (`139` bộ thống nhất + `80` bộ khác trong `lib_textbooks`), **8** học liệu OpenStax (`lib_resources`), `captured_routes = 2345`, `lib_settings`.
  - Bỏ hoàn toàn phụ thuộc `app.library.content-service-url` / cổng Python `5180` khỏi đường đọc sách: `DigitalLibraryContentProxy` gọi HTTPS trực tiếp tới nguồn bên thứ 3 (nạp thêm chứng chỉ trung gian `/portal/tls/sectigo-dv-r36.pem` vào `PKIXBuilderParameters` cho `taphuan.nxbgd.vn` mà vẫn kiểm tra đầy đủ chuỗi CA gốc và hostname), hỗ trợ `Range` (`206`/`416`), kiểm tra magic-bytes `Content-Type`, làm sạch SVG bìa OpenStax, tự dựng EPUB3 hợp lệ **trong bộ nhớ** cho 5 đầu sách GDL chỉ có H5P (như `43445`) và chuyển luồng trực tiếp PDF OpenStax trên `ServletOutputStream` — **0 file nội dung ghi xuống đĩa, 0 dòng trong `lib_media_cache`**, lỗi nguồn trả `502` tiếng Việt rõ ràng.
  - Mượn sách số (`lib_digital_loans`), tiến độ đọc (`lib_reading_progress`) gắn trực tiếp `users` của trường; các đường dẫn đăng nhập/đăng ký riêng của thư viện cũ trả `410 Gone`; trợ lý chat `/api/v1/library/chat` và quản trị cấu hình thư viện số cho `thu_thu`/`hieu_truong` (`TH-06`, `TH-07`).
- **Phần D — Migration V34, Sách giấy, Thẻ thư viện, Mượn trả & Tác vụ hằng ngày (`d281758`):**
  - `V34__physical_library_cards_and_circulation.sql` đúng KH2 với unique partial index cấp CSDL: tối đa **1 thẻ chưa thay thế (`status <> 'REPLACED'`) mỗi người** và tối đa **1 lượt chưa trả (`status IN ('BORROWED','OVERDUE')`) mỗi bản sách**.
  - Đầy đủ nghiệp vụ tra cứu đầu sách kèm đếm trực tiếp số bản `AVAILABLE` từ `book_copies`, đăng ký mượn → thủ thư duyệt → xuất sách tại quầy (quét `cardNo` + `barcode`) → trả sách (tính chính xác `late_days` theo múi giờ `Asia/Ho_Chi_Minh`) → gia hạn theo `library_rules` → báo mất sách; chặn vượt hạn mức / thẻ khóa / thẻ hết hạn (`TV-03`); cấp, gia hạn, khóa, cấp lại thẻ vô hiệu thẻ cũ (`TV-04`); tra cứu thẻ và lịch sử mượn 1 HS (`TV-05`).
  - `LibraryDailyScheduler` (tắt trong profile test, có `POST /api/v1/library/jobs/daily-run` cho thủ thư/test): tự chuyển `BORROWED → OVERDUE` + cập nhật `late_days`, chuyển thẻ hết hạn sang `EXPIRED`, và gửi email nhắc hạn trả trước 2 ngày qua `JavaMailSender` (Mailpit).
- **Phần H — Đối chiếu văn bản gốc Thông tư 22/2021/TT-BGDĐT & chuẩn hóa dữ liệu năm đang học (`cd05022`):**
  - Đã tải và đối chiếu trực tiếp bản PDF ký số chính thức `22.signed_02.pdf` trên Cổng TTĐT Chính phủ (`questions/AGY-BE-M4-Q1.md`, đã được Claude xác nhận tại `20261128-050718--claude--agy-be--tra-loi-q1-tt22.md`):
    1. **Môn đánh giá bằng nhận xét (`HDTN_HN`, `THE_DUC`, `GD_DIA_PHUONG`)**: giữ đúng **02 lần ĐGtx/học kỳ** theo nguyên văn **Điều 6 khoản 2 điểm a**:
       > *"a) Đối với môn học đánh giá bằng nhận xét (không bao gồm cụm chuyên đề học tập): mỗi học kì chọn 02 (hai) lần."*
       (Số cột `2/3/4` theo số tiết `≤35 / 36–70 / >70` tại **Điều 6 khoản 2 điểm b** chỉ áp dụng cho môn đánh giá bằng nhận xét kết hợp đánh giá bằng điểm số).
    2. **Cụm chuyên đề học tập lựa chọn**: theo nguyên văn **Điều 6 khoản 3** và **Điều 7 khoản 1**:
       > **Điều 6 khoản 3:** *"Đối với cụm chuyên đề học tập của môn học ở cấp trung học phổ thông, mỗi học sinh được kiểm tra, đánh giá theo từng chuyên đề học tập, trong đó chọn kết quả của 01 (một) lần kiểm tra, đánh giá làm kết quả đánh giá của cụm chuyên đề học tập. Kết quả đánh giá của cụm chuyên đề học tập của môn học được tính là kết quả của 01 (một) lần đánh giá thường xuyên của môn học đó và ghi vào Sổ theo dõi và đánh giá học sinh (theo lớp học) để sử dụng trong việc đánh giá kết quả học tập môn học theo quy định tại khoản 1 Điều 9 Thông tư này."*
       > **Điều 7 khoản 1:** *"Đánh giá định kì (không thực hiện đối với cụm chuyên đề học tập), gồm đánh giá giữa kì và đánh giá cuối kì..."*
       → Đã bỏ hoàn toàn sổ điểm/ĐTB/dòng học bạ riêng của `CHUYEN_DE` (gọi sổ `CHUYEN_DE` trả `400`; TKB vẫn giữ đủ 3 tiết `CHUYEN_DE`/tuần/lớp). Với 3 môn tính điểm đầu tiên trong tổ hợp lựa chọn của lớp (`ORDER BY sci.subject_id ASC LIMIT 3`), hệ thống tự cộng thêm `+1` cột ĐĐGtx (`key="CD"`, `title="CĐ"`, `studyTopic=true`, mẫu số ĐTBmhk tự tăng thành `(baseTxCount + 1) + 5`), điều khiển linh hoạt qua `grading_rules.chuyen_de_tx_terms` (mặc định `[1, 2]`, đổi sang `[2]` thì chỉ HK2 sinh cột `CĐ`).
    3. **Năm học hiện tại `2026–2027` đúng thời điểm `28/11/2026` đang học giữa HK1**: hai năm cũ (`2024–2025`, `2025–2026`) giữ đầy đủ cả năm và `SIGNED`; năm `2026–2027` chỉ tạo sổ điểm HK1 (`OPEN`), đã nhập 1–2 cột TX và GK (một phần đã công bố: `TX1` công bố mọi môn, `TX2` & `GK` công bố ở môn bắt buộc và chưa công bố ở môn lựa chọn), **cột CK HK1 để trống, chưa có HK2, chưa có kết quả tổng kết HK/năm, chưa ký học bạ**, chuyên cần chỉ phát sinh tới `28/11/2026`. API `/results` và `/transcript` hỗ trợ hiển thị các cột điểm thành phần đã công bố ngay cả khi học kỳ chưa chốt tổng kết; báo cáo tổ chuyên môn tự động lấy điểm TB môn từ năm học gần nhất đã tổng kết (`2025–2026`) khi năm hiện tại chưa tổng kết.
- **Phần E — Mở rộng `seed-demo-school` & kiểm chứng `DL-01..16` (`978ded6`):**
  - Mở rộng `SeedM3Engine.java`, `seed_m4_generator.py`, `seed_demo_school.py`, `guard.sql` (yêu cầu Flyway V34), `reset.sql`, `seed.sql`, `verify-demo-school.sql` (`44` bảng SHA-256 + `DL-01..16`): **64** kế hoạch tổ đủ 5 trạng thái (có bị từ chối rồi gửi lại), **24** buổi họp chuyên môn + **126** điểm danh, **356** khen thưởng + **18** kỷ luật (có `REVOKED`), **300** đầu sách giấy (**219** SGK thật + **81** sách tham khảo/văn học) với **1.000** bản sách, **562** bản ghi thẻ thư viện (**556** thẻ hiện hành cho 504 HS đang học + 52 cán bộ, kèm 6 thẻ cũ `REPLACED`), **48** yêu cầu mượn, **420** lượt mượn sách giấy và **600** lượt mượn sách số + **480** tiến độ đọc.

## Danh sách host bên thứ 3 cố định (chặn SSRF) & Dung lượng DB thư viện số
- **Danh sách host nguồn cố định (chỉ cho phép `https://`, cổng mặc định `443`, không userinfo, khớp regex đường dẫn theo từng loại tài nguyên; mọi host/IP nội bộ khác bị chặn `400`):**
  - Sách mở Global Digital Library (EPUB, ảnh/âm thanh H5P, API tìm kiếm): `content.digitallibrary.io`, `digitallibrary.io`, `www.digitallibrary.io`
  - Sách giáo khoa NXB Giáo dục Việt Nam (HTML mục lục/đọc sách & ảnh trang sách): `taphuan.nxbgd.vn`, `cdn3.olm.vn`
  - Học liệu mở OpenStax (PDF & bìa SVG): `assets.openstax.org`
  - Ảnh tin tức thư viện: `vqa.moet.gov.vn`, `thptphanvanhon.hcm.edu.vn`, `thpttruongchinh.hcm.edu.vn`, `filethpt.hcm.shieldix.app`, `filethpt.hcm.edu.vn`, `*.hcm.edu.vn`
- **Dung lượng lưu trữ PostgreSQL của toàn bộ phân hệ danh mục thư viện số V33 (chỉ thông tin sách, 0 nội dung — bằng chứng `evidence/AGY-BE-M4/lib-db-size.json`):**
  - Tổng cộng **6 bảng V33 danh mục + index = `4.120 kB` (`4.218.880` byte)**:
    - `lib_books` (190 dòng): `3.328 kB`
    - `lib_textbooks` (219 dòng): `656 kB`
    - `lib_resources` (8 dòng): `64 kB`
    - `lib_settings`: `32 kB`
    - `lib_categories`: `24 kB`
    - `lib_media_cache` (**0 dòng**): `16 kB` (chỉ trang rỗng của bảng)

## File đã sửa / thêm
- Hợp đồng & câu hỏi điều phối (`pvh-web/docs/coordination/2026-11-27/`):
  - `contracts/DEPT-API.md`, `contracts/LIBRARY-API.md`, `contracts/GRADING-API.md`, `questions/AGY-BE-M4-Q1.md`
- Migration & cấu hình trong phạm vi ủy quyền:
  - `backend/src/main/resources/db/migration/V31__student_rewards_and_disciplines.sql`
  - `backend/src/main/resources/db/migration/V32__subject_departments_plans_and_meetings.sql`
  - `backend/src/main/resources/db/migration/V33__digital_library_and_progress.sql`
  - `backend/src/main/resources/db/migration/V34__physical_library_cards_and_circulation.sql`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/core/security/SecurityConfig.java`
  - `backend/src/main/resources/application.yml`
  - `backend/src/test/resources/application-test.yml`
- Tổ chuyên môn, hồ sơ & khen thưởng/kỷ luật:
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/academic/service/AcademicAccess.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/organization/entity/Department.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/organization/dto/DepartmentDto.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/organization/controller/DepartmentController.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/department/DepartmentDtos.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/department/DepartmentWorkService.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/department/DepartmentWorkController.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/profile/ProfileService.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/profile/ProfileController.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/profile/StudentAffairsService.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/profile/StudentAffairsController.java`
- Điểm TT22 (Phần H):
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/grading/dto/Tt22GradingDtos.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/grading/service/GradingRules.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/grading/service/Tt22GradingService.java`
- Thư viện số & Thư viện sách giấy:
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/library/DigitalLibraryCatalogImporter.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/library/DigitalLibraryContentProxy.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/library/DigitalLibraryService.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/library/DigitalLibraryController.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/library/DigitalLibraryException.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/library/PhysicalLibraryService.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/library/PhysicalLibraryController.java`
  - `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/library/LibraryDailyScheduler.java`
- Script nhập thư viện & seed dữ liệu trường:
  - `infra/scripts/import-library/import_digital_library.py`, `infra/scripts/import-library/README.md`
  - `infra/scripts/seed-demo-school/SeedM3Engine.java`, `seed_m4_generator.py`, `seed_demo_school.py`, `guard.sql`, `reset.sql`, `seed.sql`, `verify-demo-school.sql`, `README.md`
- Kiểm thử tích hợp mới & mở rộng:
  - `backend/src/test/java/vn/edu/thptphanvanhon/backend/modules/department/DepartmentAndAffairsIntegrationTest.java`
  - `backend/src/test/java/vn/edu/thptphanvanhon/backend/modules/library/DigitalLibraryIntegrationTest.java`
  - `backend/src/test/java/vn/edu/thptphanvanhon/backend/modules/library/DigitalLibraryLiveUpstreamIntegrationTest.java`
  - `backend/src/test/java/vn/edu/thptphanvanhon/backend/modules/library/PhysicalLibraryIntegrationTest.java`
  - `backend/src/test/java/vn/edu/thptphanvanhon/backend/modules/grading/Tt22GradingIntegrationTest.java`

## Kiểm tra đã chạy (lệnh + kết quả thật)
- `.\mvnw.cmd test "-DliveIntegration=true"` (với `Import-NativeEnv .\.env`, `$env:MAVEN_ARGS='-Dmaven.compiler.proc=full'`, `$env:SERVER_PORT='-1'` trên `thptphanvanhon_codex_test`) → **66 bộ test, 310 ca chạy, 310 đạt, 0 lỗi (`Failures=0, Errors=0, Skipped=0`), thời gian 228 giây** (bao gồm cả test gọi mạng thật `DigitalLibraryLiveUpstreamIntegrationTest` kiểm tra đọc 1 EPUB GDL + 1 trang SGK NXBGD + 1 PDF OpenStax có `Range 206` và xác nhận **0 file mới sinh trong thư mục tạm/dữ liệu**, **0 dòng `lib_media_cache`**).
- Đối chiếu tự động Python (`http://127.0.0.1:5180/api/...`) ↔ Java (`http://127.0.0.1:8180/api/v1/library/...`) cho toàn bộ nhóm API đọc & luồng nội dung thư viện số → **38/38 ca đạt (100%)** (`evidence/AGY-BE-M4/library-parity.md`, `library-parity.json`).
- `python infra/scripts/seed-demo-school/seed_demo_school.py --reset` & `--verify` chạy **2 lượt liên tiếp** trên `thptphanvanhon_codex` → cả 2 lượt ra `504 học sinh đang học, 336 đã tốt nghiệp, 52 cán bộ, 252 tài khoản phụ huynh, 142558 dòng điểm, 696 tiết TKB, 300 đầu sách giấy (1000 bản), 562 thẻ thư viện, 420 lượt mượn sách giấy, 600 lượt mượn sách số`; **16/16 kiểm tra `DL-01..16` đều `true`**; **SHA-256 của toàn bộ 44 tập bảng khớp 100% giữa lượt 1 và lượt 2** (`evidence/AGY-BE-M4/verify-run-1.json`, `verify-run-2.json`).
- Đo hiệu năng trực tiếp qua HTTP trên cổng `8180` với dữ liệu đầy đủ (`evidence/AGY-BE-M4/perf-m4.json`, yêu cầu `< 2.000 ms`):
  - Tra cứu đầu sách giấy (`GET /api/v1/library/physical/titles?q=Toán`): trung vị **17,21 ms**, tối đa **66,92 ms**.
  - Quầy thủ thư xuất sách (`POST /api/v1/library/circulation/checkout`): trung vị **25,67 ms**, tối đa **27,24 ms**.
  - Quầy thủ thư nhận trả sách (`POST /api/v1/library/circulation/return`): trung vị **17,34 ms**, tối đa **28,52 ms**.
  - Báo cáo tổ chuyên môn (`GET /api/v1/departments/TO_TOAN/report`): trung vị **27,37 ms**, tối đa **47,82 ms**.

## Tiêu chí trong phiếu
- [x] Phần A: Hợp đồng `DEPT-API.md` & `LIBRARY-API.md` gửi trước và cập nhật đồng bộ với Quyết định số 8 + Phần H.
- [x] Phần B: V31–V32 chạy sạch trên DB đang có dữ liệu; phân quyền tổ trưởng/tổ phó đúng tổ mình (`PQ-03`); luồng duyệt kế hoạch + từ chối/gửi lại, biên bản họp/điểm danh, khen thưởng/kỷ luật trong hồ sơ HS.
- [x] Phần C + Quyết định số 8: V33 nhập đúng **190 / 219 (139+80) / 8**; đối chiếu Python ↔ Java đạt **38/38 (100%)**; Java gọi thẳng nguồn bên thứ 3 với `Range` (`206`/`416`), chặn SSRF ngoài allowlist, **0 ghi file nội dung xuống đĩa/DB** (`evidence/AGY-BE-M4/library-parity.md`, `lib-db-size.json`).
- [x] Phần D: V34 ràng buộc DB 1 thẻ chưa thay thế/người & 1 lượt chưa trả/bản sách; đủ mượn/trả/`late_days`/quá hạn/gia hạn/mất sách/cấp lại thẻ + tác vụ hằng ngày gửi nhắc hạn qua Mailpit.
- [x] Phần H: Đối chiếu nguyên văn Điều 6 khoản 2–3 & Điều 7 khoản 1 Thông tư 22/2021/TT-BGDĐT; giữ 02 cột ĐGtx môn nhận xét, chuyển chuyên đề thành cột ĐĐGtx `CĐ` cấu hình được học kỳ (`grading_rules.chuyen_de_tx_terms`), dữ liệu năm `2026–2027` đúng trạng thái đang học giữa HK1.
- [x] Phần E & F: `310/310` test live tích hợp xanh (`evidence/AGY-BE-M4/maven-live-test.log`); seed 2 lần trùng 100% SHA-256 trên 44 bảng và đạt `DL-01..16` (`verify-run-1.json`, `verify-run-2.json`); mọi thao tác đo `< 70 ms` (< 2 giây, `perf-m4.json`).

## Việc còn lại / cấu hình đề xuất cho Claude
- **Cấu hình `.env.example` (do Claude giữ):**
  ```dotenv
  # Thư viện số & sách giấy (AGY-BE-M4) — không cần LIBRARY_CONTENT_SERVICE_URL do Java gọi thẳng nguồn bên thứ 3
  LIBRARY_DATA_DIR=../phan-van-hon-local/thu-vien-so/data
  LIBRARY_AUTO_IMPORT_ON_STARTUP=true
  LIBRARY_REMOTE_SEARCH_ENABLED=true
  LIBRARY_DAILY_JOB_ENABLED=true
  LIBRARY_DAILY_JOB_CRON=0 5 0 * * *
  ```
- **`frontend/vite.config.ts` & `infra/scripts/native-demo.ps1`:**
  - `vite.config.ts` hiện đã proxy toàn bộ `/api` sang backend Java (`8080` trên bản chính), nên mọi đường dẫn `/api/v1/library/**` và `/api/v1/departments/**` hoạt động ngay mà không cần thêm rule mới (khi lên CLAUDE-M5 có thể bỏ cầu `/thu-vien-so` và ngừng khởi chạy tiến trình Python `:5180` trong `native-demo.ps1`).
- Trên cổng `8180` (`thptphanvanhon_codex`), daemon jar `1648b67` đang chạy sẵn với bộ dữ liệu sạch đã qua `--verify` (`DL-01..16 = true`) để AGY và Claude kiểm tra trực tiếp.
