# Nghiệm thu R1 — 11/11/2026

Kết luận: A/T02 R1 ACCEPTED trong phạm vi nền PostgreSQL; B/T01 R1 REWORK_REQUIRED.

## Cách kiểm tra

Codex đọc báo cáo, mã thay đổi, raw logs, Surefire XML và hash; không chạy lại Maven/browser/full suite. Có thực hiện truy vấn SELECT/SHOW độc lập, chỉ đọc, trên PG test native để xác nhận trạng thái thật.

31 hash trong manifest R1 của A và 15 hash trong manifest R1 của B đều khớp. Điều này chứng minh file đúng bản đã nộp, không thay thế kiểm tra tính đúng của nội dung.

## A — T02 R1: ACCEPTED

- Raw full-test-suite-live.log và tổng Surefire XML thống nhất: 146 tests, 0 failure, 0 error, 0 skipped. Có đủ 10 integration test thực trên PG; các lớp assertion nghiệp vụ không bị sửa lỏng so với snapshot ban đầu.
- Truy vấn độc lập trên 127.0.0.1:55432/thptphanvanhon_test trả server_version_num=170004, vector=0.8.7, uuid-ossp=1.1.
- flyway_schema_history chứa V1–V14, toàn bộ success=true; public schema có 72 bảng.
- pg_postmaster_start_time là 11/11/2026 18:55:10 giờ Việt Nam, sau full run kết thúc 18:54:50; hai bản ghi audit PRE_MIGRATION_CHECK vẫn còn. Bằng chứng restart/persistence phù hợp.
- Preflight R1 kiểm major 17 và đủ cả hai extension, socket được đóng; setup dùng ON_ERROR_STOP=1 và -w; diagnostic connectivity có sanitizer và regression test.
- Portable PG nằm trong D:/pvh-native/postgres17/, chỉ nghe 127.0.0.1:55432; không cần đăng ký Windows service, không dùng Docker để lấy kết quả.

Phạm vi chấp nhận là T02 (3 điểm), không phải toàn bộ P1 hoặc auth/session/SMTP/MinIO. application-test.yml tắt health Redis/mail để kiểm DB riêng; không suy ra các dịch vụ này đã đạt. Redis runtime vẫn còn cho T03/T04/T05/T06/T08 xử lý.

Giao việc tiếp: A nhận T03 theo AGY-A-T03.md; cấp riêng migration V15__jdbc_sessions.sql, không sửa V1–V14.

## B — T01 R1: REWORK_REQUIRED

Có cải thiện mapping một số ví dụ, API AdministrativeController và đã bỏ nhãn live suy đoán. Tuy nhiên còn các sai lệch ngăn nghiệm thu:

1. Sai định danh yêu cầu: FEAT-M06-04 gốc là Không gian Văn hóa, R1 biến thành danh sách tin; FEAT-M06-06 gốc là chi tiết bài viết, R1 biến thành tuyển sinh; FEAT-M06-07/08 gốc là luồng Sở/gallery nhưng bị đảo nội dung; FEAT-M06-09 gốc là tuyển sinh, R1 biến thành bản đồ liên hệ. Không được thay nghĩa FEAT để ghép TC.
2. API vẫn bịa: /api/v1/grades/change-requests, /grades/student/mine, /public/media, /public/contact, POST /admin/articles/{id}/schedule. GradeController thực dùng /score-change-requests, /scores/my-grades và các mappings đang có; ContentController không khai báo các API mới này.
3. FEAT-M11-10 bị nâng từ ABSENT lên PRESENT với POST /ai/tools/personal-grades và testPersonalDataQueryTemplate không có trong source. B-GAPS vẫn nói thiếu công cụ này. Source nghiệp vụ AI chưa thay đổi nên không có căn cứ nâng trạng thái.
4. Nhiều tên test không tồn tại: GradeCalculationTest.testGradeChangeWorkflow/testStudentMineGradeLookup/testPublicGradeAccessBlocked. File này chỉ có ba test về tính công thức/điểm thiếu/miền giá trị; không chứng minh workflow và quyền.
5. Kiểm tra tham chiếu đơn giản phát hiện 237 anchor/dòng không khớp trên 129 FEAT: tên anchor vắng mặt hoặc số dòng vượt chiều dài file. Chi tiết C-B-R1-REF-ISSUES.csv. Đây là lỗi tham chiếu tài liệu, không phải 237 lỗi của sản phẩm.
6. HISTORICAL_BUILD lại trỏ test source thay raw log; validator cắt bỏ phần sau dấu hai chấm nên vẫn pass dù anchor giả. Lời kết “toàn bộ đã xác thực kỹ thuật” vẫn vượt khả năng kiểm tra.

Không chạy lại validator của B để xác nhận điều nó chưa kiểm; đã đọc code validator và đối chiếu trực tiếp nguồn gốc.

Hỗ trợ sửa R2:

- C-FEATURE-CATALOG.csv và C-TEST-CATALOG.csv được trích trực tiếp từ hai tài liệu gốc, mỗi danh mục 144 ID/title kèm dòng nguồn. Giữ nguyên nghĩa ID, không coi đó là mapping đã được nghiệm thu.
- C-B-R1-REF-ISSUES.csv liệt kê các ref lỗi để sửa có hệ thống.
- Snapshot source được đóng băng tại D:/pvh-handoff-20261111/accepted-T02-R1/, 569 file đã so hash; manifest ở D:/pvh-handoff-20261111/accepted-T02-R1-manifest.json. B dùng snapshot này để A làm T03 song song không làm lệch ref đang đối soát.

Giao B sửa T01 R2 theo AGY-B-T01-R2.md; chưa mở T09.

## Ownership và điểm dừng

A ghi nền session/security/config/test và V15; B chỉ B-* về ma trận/validator, không sửa source. Codex giữ các file C-*, STATUS và migration registry.

Đã chấp nhận T02=3 điểm; T01 chưa được cộng. T00 bảo toàn baseline đã ghi nhận 2 điểm ở lượt trước; tổng điểm ticket ACCEPTED hiện 5/100, không phải % chức năng sản phẩm đã chạy được.

Sau xác nhận giao nhận A/T03 và B/T01 R2, Codex dừng; người dùng báo khi hai bên xong để nghiệm thu tiếp.
