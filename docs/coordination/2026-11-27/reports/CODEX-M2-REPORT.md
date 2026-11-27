# CODEX-M2 — Phân quyền, hồ sơ và dữ liệu người demo-school

Trạng thái: DONE  
Nhánh / commit: codex/work @ 61fa0e8

## Đã làm

- V25 bổ sung sáu vai trò và 16 quyền, ba phạm vi GRADE/SELF/DOMAIN, cùng ánh xạ HEAD/DEPUTY/MEMBER. Hiệu trưởng và Phó hiệu trưởng có quyền BGH khi có grant GLOBAL. Lỗi truy cập học vụ trả giải thích theo thao tác. API không tồn tại trả ProblemDetail 404 sau xác thực.
- V26/V27 lưu hồ sơ, gia đình, lịch sử học, hồ sơ cán bộ, quá trình công tác và khen thưởng. API học sinh, cán bộ, hồ sơ của tôi và các tab phụ theo PROFILE-API đã chốt ở CODEX-M2-Q1. PUT liên lạc và gia đình dùng chung version. Hồ sơ cơ bản, giá trị đã che, thông tin sensitive và dấu vết audit áp dụng theo lớp, tổ hoặc quan hệ đã xác minh.
- Script Python/SQL dùng hạt giống cố định, xác thực môi trường demo, khóa theo giao dịch và dùng namespace riêng. Tạo 504 HS đang học, 336 đã tốt nghiệp, 252 tài khoản PH, 52 cán bộ, 36 lớp qua ba năm, 936 phân công môn/học kỳ, tám tổ chuyên môn và ba bộ phận. Giữ vai trò, tài khoản và các liên kết cũ khi chạy lại.
- Sửa nguồn Trung ương Đoàn theo thư 01:46. Máy chủ thiếu intermediate Sectigo DV R36. Java chỉ bổ sung ứng viên trung gian cho đúng host khi có lỗi PKIX và vẫn xác minh theo kho tin cậy JDK. Nhật ký lưu loại lỗi TLS, timeout, DNS hoặc mã HTTP mà nguồn trả.

## File đã sửa / thêm

- V25, V26, V27 trong backend/src/main/resources/db/migration/.
- GlobalExceptionHandler, AcademicAccess, GrantScopeValidator và UserService cho phân quyền và lỗi API.
- backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/profile/ và bộ test tích hợp hồ sơ.
- infra/scripts/seed-demo-school/ gồm trình seed, guard, reset, verify và hướng dẫn.
- Bộ tải tin portal, phân loại lỗi, chứng chỉ trung gian công khai và test hồi quy.

## Kiểm tra đã chạy (lệnh + kết quả thật)

- mvnw.cmd -Dtest=GlobalExceptionHandlerTest,AcademicAccessTest,UserServiceTest test → 18/18 đạt. mvnw.cmd -Dtest=ProfileIntegrationTest,NewsSourceHttpClientTest,PortalNewsStoreIntegrationTest test → 15/15 đạt.
- mvnw.cmd test với JDK 23 và DB thptphanvanhon_codex_test → 291 ca, 252 đạt, 39 bỏ qua theo cấu hình mặc định, 0 failure/error.
- mvnw.cmd -DliveIntegration=true test trên cùng DB, với SERVER_PORT=-1 trong tiến trình test → 291/291 đạt, 0 bỏ qua, 0 failure/error. Ca tái tạo session kế thừa cổng 8180 ở lần đầu và gây xung đột với backend demo. Tách cấu hình cổng trong lần chạy lại giải quyết xung đột.
- PostgreSQL áp dụng V25–V27 bằng Flyway trên DB test đã có V24. psql -X -qAt -v ON_ERROR_STOP=1 chạy toàn bộ V1–V27 trong một schema trắng thuộc DB test, xác nhận 19 vai trò và hai bảng hồ sơ mới, rồi rollback schema.
- py -3.12 -I infra/scripts/seed-demo-school/seed_demo_school.py --reset, lần chạy thường và --verify tương ứng trên DB thptphanvanhon_codex cho cùng số dòng và SHA-256 của 16 tập bảng. DL-01..06, DL-12, DL-13 đều đạt. Đối chiếu trước/sau reset xác nhận sáu tài khoản demo gốc giữ nguyên. Hai ca database bản chính và host ngoài máy đều bị từ chối trước kết nối. [Verify lần 1](../evidence/CODEX-M2/seed-verify-first.json) · [Verify lần 2](../evidence/CODEX-M2/seed-verify-second.json).
- Backend demo chạy bằng JAR trên 8180. Kiểm thử qua HTTP và phiên đăng nhập thật đạt 6/6 vai trò. Truy vấn 503 hồ sơ khác bằng tài khoản HS nhận 503 phản hồi 403. GVCN kiêm GVBM chỉ thấy bản cơ bản của lớp không chủ nhiệm mà người đó dạy. [Ma trận HTTP và audit](../evidence/CODEX-M2/profile-access.md).
- Probe Java/curl/OpenSSL xác nhận thiếu intermediate. Hai chu kỳ Java thật sau thay đổi đồng bộ nguồn Đoàn thành công, API trả cached:false. Offline test kiểm phạm vi host khi thử TLS lại, nhãn lỗi và fallback DB. [Bằng chứng TLS](../evidence/CODEX-M2/youth-tls.md).

## Tiêu chí trong phiếu

- [x] Phần A–E và bản sửa nguồn Youth có commit trên codex/work. Các commit 6d77d8c, c1f0be6, 198841b, dfc09b8, 61fa0e8.
- [x] Migration đã chạy với schema sạch và qua Flyway trên DB có dữ liệu.
- [x] API hồ sơ khớp hợp đồng đã cập nhật. Kiểm tra scope, masking, audit, version và nhóm tab rỗng qua test.
- [x] Suite Maven mặc định và live đều thành công. Dữ liệu seed vượt các kiểm tra và checksum khớp qua hai lần chạy.

## Việc còn lại / rủi ro / câu hỏi

- Các hồ sơ cán bộ cần dòng staff_profiles. Bộ demo-school đã tạo cho toàn bộ 52 cán bộ của bộ mới. Các tài khoản demo cũ giữ dữ liệu tài khoản và nghiệp vụ hiện hữu.
- schooling.combination là null theo CODEX-M2-Q1 cho đến mốc V29. Các tab học sinh đã đặt hợp đồng trả mảng rỗng theo phiếu.
- Để có mật khẩu đăng nhập cho bộ demo-school ở máy khác, có thể cung cấp BCrypt qua biến tiến trình lúc tạo theo README của seed. Hash ngẫu nhiên không tham gia tổng kiểm.
- Backend 8180 vẫn sẵn sàng để review. Bản chính thuộc Claude, kết quả TLS trong mốc này được đo ở backend Codex.
