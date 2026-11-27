# Nghiệm thu lượt 1 — 11/11/2026

Kết luận: T02 của A CHƯA ĐẠT; T01 của B CHƯA ĐẠT. Giữ nguyên dependency, chưa chuyển A sang T03 hoặc B sang T09. Giao một lượt sửa R1 cho cả hai rồi Codex dừng theo yêu cầu người dùng.

## Phạm vi kiểm tra của Codex

- Đọc báo cáo A/B, raw log tổng Maven, cấu hình, SQL/scripts, diff so với baseline và ma trận CSV/validator.
- Đối chiếu SHA256: 8 file sửa/tạo và 22 input của A đều khớp; 5 artifact của B đều khớp.
- Ba file đã có trong snapshot bị sửa là pom.xml, AbstractIntegrationTest.java và application-test.yml, đều thuộc phạm vi A. B không sửa các source này.
- Không chạy lại Maven, browser hoặc validator của B. Những kết luận dưới đây từ raw log, nội dung mã và đối chiếu tĩnh, không nhận là test live mới.

## A / T02: BLOCKED + REWORK_REQUIRED

Phần được ghi nhận: bỏ dependency/Testcontainers lifecycle; có guard tên DB; có log từ chối DB demo/offline; giữ các assertion nghiệp vụ. Chưa có PostgreSQL/pgvector thật nên chưa thể nghiệm thu migration, Hibernate validate, rollback và restart.

Các yêu cầu sửa:

1. Raw log A-T02-logs/unit-tests.log ghi Tests run: 145, Failures: 0, Errors: 0, Skipped: 10. Kết quả đúng là 135 pass + 10 skipped, không phải 145 pass. Sửa báo cáo và JSON, không cần chạy lại chỉ để sửa phép tính.
2. pg-native-preflight.ps1:81 chỉ in SELECT version(), không kiểm tra major=17. Dòng 91–93 coi query pg_extension exit0 là đủ, ngay cả khi trả về thiếu vector/uuid-ossp. Có thể báo READY sai. Phải kiểm tra giá trị trả về.
3. pg-native-setup-dbs.ps1:29 chưa dùng ON_ERROR_STOP; SQL lỗi không được phép bị các câu sau che thành thành công. Cần fail sớm, chạy không hỏi password tương tác và truyền đúng lỗi.
4. AbstractIntegrationTest.java:78 nối nguyên DATABASE_URL vào thông báo lỗi; URL có password/query credential sẽ bị lộ. Chỉ đưa host/port/database đã làm sạch vào diagnostic.
5. Kết luận phải cài Administrator đang dựa vào installer/service. Chưa chứng minh không thể chạy PostgreSQL native dạng portable/user-space bằng initdb/pg_ctl. Mở rộng phạm vi R1 để A khảo sát và dùng bản native riêng của dự án nếu khả thi; không thay bằng Docker, SQLite hoặc giả lập PG.
6. Sau khi có PG: cần thực nghiệm migrate hai lần, Hibernate validate, transaction rollback và restart bảo toàn dữ liệu. Nếu vẫn thiếu binary/pgvector/compiler/quyền, báo blocker cụ thể kèm nguồn/log; không ghi hoàn thành toàn bộ T02.

## B / T01: REWORK_REQUIRED

Phần được ghi nhận: đủ 144 FEAT, CSV hợp lệ về cấu trúc, có validator và hash, tuân thủ phạm vi chỉ ghi B-*.

Các lỗi nội dung ngăn nghiệm thu:

1. Toàn bộ 144 dòng ghép FEAT/TC bằng cùng hậu tố. Điều này sai về use case: FEAT-M05-04 sửa điểm thuộc TC-M05-05, còn TC-M05-04 là chặn GV ngoài phân công. FEAT-M05-05 xem điểm thuộc TC-M05-06. FEAT-M06-03 giới thiệu trường không phải TC-M06-03 soạn/gửi bài; FEAT-M06-12 soạn nháp không phải TC-M06-12 tìm kiếm.
2. Nhiều route/API/class được ghi không tồn tại: /portal/grades, /portal/content, /portal/student/practice-quiz, /portal/teacher/lucky-wheel; PracticeQuizPage.tsx, LuckyWheelPage.tsx, AiAssistantModal.tsx, TeacherPortalPage.tsx. Routing thật ở App.tsx và các component con LearningPage/AiPage.
3. Ma trận ghi /public/administrative-requests, /public/feedback và AdministrationController. Mã thật là AdministrativeController với /api/v1/public/admin-requests; góp ý dùng cùng mô hình yêu cầu. Cần đối chiếu tất cả dòng, không chỉ sửa các ví dụ.
4. 30 HISTORICAL_LIVE chưa có bằng chứng live phù hợp; browser fixtures/build không chứng minh Java/DB thật. Chưa được nâng trạng thái vì prototype cũ có chữ Real hoặc browser mock từng pass.
5. GAP-01 kết luận không có chuyển trạng thái HS là sai: EnrollmentInput hỗ trợ STUDYING|TRANSFERRED|GRADUATED|DROPPED; AcademicService.enrollStudent sử dụng status; AcademicPage.tsx:176–178 có selector trong Xếp/chuyển lớp. Không đề xuất TRANSFERRED_OUT không thuộc enum và thêm endpoint trùng.
6. GAP-03 chưa có bằng chứng DELETE kèm body gây lỗi trong client hiện có; UI đang gọi PUT withdraw. Không kết luận bắt buộc đổi API chỉ từ HTTP verb; ghi đúng điều đã quan sát và nghi vấn chưa tái hiện.
7. B-VALIDATE chỉ kiểm tra hình thức/đếm/enum; không xác nhận liên kết use case, đường dẫn hay bằng chứng. Kết luận hợp lệ 100% đang vượt phạm vi validator.

Điều chỉnh tiêu chí T01 để phản ánh thực tế tài liệu gốc: 144 FEAT và 144 TC là hai danh mục; mapping có thể nhiều-nhiều. Không ép song ánh hoặc cùng số thứ tự. Ca chưa có yêu cầu hoặc yêu cầu chưa có test phải được ghi GAP rõ, không dựng link để đủ số.

## Điểm và lượt kế tiếp

Chưa cộng 3 điểm T01 hoặc 3 điểm T02. Không coi phần trăm PRESENT của ma trận là % hoàn tất sản phẩm. Hai đầu việc sửa giữ whitelist tách biệt: A nền PG/backend/scripts; B chỉ B-* về truy vết/bằng chứng.

Tài liệu giao sửa: AGY-A-T02-R1.md và AGY-B-T01-R1.md. Sau khi xác nhận gửi vào hai phiên hiện hành, Codex dừng; người dùng báo khi worker xong để nghiệm thu tiếp.
