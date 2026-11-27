# KẾ HOẠCH KIỂM THỬ VÀ NGHIỆM THU CHẤP NHẬN TOÀN DIỆN (TEST PLAN)

> Cập nhật native 12/11/2026: [Chỉ mục 144 yêu cầu](../coordination/2026-11-12/C-CURRENT-REQUIREMENTS.csv), [bàn giao web](../handover/WEB-BAN-GIAO-2026-11-12.md). Đây là tiêu chí dự kiến, không phải 144 ca đã pass; nghiên cứu chờ duyệt dữ liệu, các gate chưa chạy giữ mở. Runtime hiện hành không Docker/Redis.
## DỰ ÁN: HỆ SINH THÁI WEBSITE THPT PHAN VĂN HỚN TÍCH HỢP AI & NESTED LEARNING
**Mã tài liệu:** `docs/implementation/TEST-PLAN.md`  
**Giai đoạn:** M00 — Khảo sát, Đặc tả yêu cầu & Thiết kế kiểm thử (Bản cập nhật điều chỉnh theo Coordinator Review)  
**Người thực hiện:** Worker B (AGY-B)  
**Căn cứ pháp lý & Kỹ thuật chính thức trong Repository:**
- Văn bản kế hoạch gốc có thẩm quyền cao nhất trong repository: [`Ke_hoach_Website_THPT_Phan_Van_Hon_AI_10_tuan.docx`](file:///D:/đồ%20án%20chuyên%20ngành/Ke_hoach_Website_THPT_Phan_Van_Hon_AI_10_tuan.docx)
- Lộ trình thực hiện 10 tuần: [`docs/ROADMAP.md`](file:///D:/đồ%20án%20chuyên%20ngành/docs/ROADMAP.md)
- Bảng ma trận tính năng đã chuẩn hóa phân hệ: [`docs/implementation/FEATURE-MATRIX.md`](file:///D:/đồ%20án%20chuyên%20ngành/docs/implementation/FEATURE-MATRIX.md)
- Ngữ cảnh hỗ trợ do điều phối viên cung cấp (External Context): `ORIGINAL-PLAN.txt` và `APPROVED-BRIEF.md`

---

## 1. MỤC TIÊU VÀ NGUYÊN TẮC KIỂM THỬ NGHIỆM THU

Kế hoạch kiểm thử này xác định **144 ca kiểm thử chấp nhận cụ thể** (được đánh số duy nhất từ `TC-M01-01` đến `TC-M13-07`), gắn kết 1-1 với toàn bộ các tính năng trong `FEATURE-MATRIX.md`. Các nguyên tắc kiểm thử then chốt:

1. **Môi trường kiểm thử độc lập trên hạ tầng thật (Real Testcontainers):**
   - Backend nghiệp vụ Java sử dụng **JUnit 5** và **Testcontainers** khởi chạy trực tiếp cơ sở dữ liệu **PostgreSQL 17 + pgvector** thật, không dùng H2 in-memory nhằm đảm bảo tính tương thích tuyệt đối của các kiểu dữ liệu vector, Flyway migrations và cú pháp SQL.
   - Thử nghiệm gửi email tích hợp với **Mailpit** nội bộ; kiểm tra lưu trữ file trên container **MinIO**.
2. **Kiểm thử giao diện & Hợp đồng API (Vitest & Playwright E2E):**
   - Frontend sử dụng **Vitest** để kiểm tra logic component và **Playwright** cho các kịch bản trình duyệt xuyên suốt.
   - Kiểm tra đầy đủ: *Happy path*, *Dữ liệu không hợp lệ*, *Truy cập ẩn danh / Vượt quyền (Cross-scope)*, *Tính toàn vẹn sau khi tải lại trang (`F5`)*, và *Hành vi khi máy chủ mất kết nối*.
3. **Kiểm thử hồi quy các lỗ hổng bảo mật đã phát hiện (Mandatory Security Gates):**
   - Xây dựng các ca kiểm thử bảo mật tự động nhằm bảo đảm các lỗ hổng phát hiện trong ZIP (lộ danh sách hồ sơ hành chính công khai, giáo viên sửa điểm vượt quyền ngoài phân công, tra cứu điểm công khai lộ học bạ, nuốt lỗi báo thành công giả) vĩnh viễn không tái diễn.
4. **Nguyên tắc khoa học và Tiêu chí nghiệm thu AI:**
   - **Tách biệt rạch ròi giữa An toàn chức năng và Chỉ tiêu thực nghiệm:**
     * *Rào chắn an toàn bắt buộc (Hard Security Gates):* Chặn 100% rò rỉ tài liệu nội bộ vượt quyền; tự động chặn nguồn bị thu hồi ngay trong lúc LLM đang sinh câu trả lời; nghiệp vụ Java hoạt động liên tục ngay cả khi dịch vụ AI sập. Các bài test dùng Mock LLM chỉ để kiểm tra luồng tích hợp hệ thống, không được coi là bằng chứng chất lượng RAG thật.
     * *Chỉ tiêu thực nghiệm theo kế hoạch gốc (Empirical Targets):* Đồ án hướng tới các mục tiêu thực nghiệm: macro-F1 định tuyến phòng ban đạt từ 0.80 trở lên; tỷ lệ câu hỏi trả lời được có độ đúng đạt từ 85%; ít nhất 90% nguồn trích dẫn hỗ trợ nội dung trả lời. *Đây là các chỉ tiêu thực nghiệm khảo sát khoa học, không bắt buộc mô hình học đa nhịp rút gọn phải chiến thắng mọi baseline trong mọi thước đo*. Không tuyên bố tỷ lệ từ chối OOD tuyệt đối 100% vô căn cứ; điểm softmax không được mặc định là xác suất tin cậy đã hiệu chỉnh mà phải xác định ngưỡng bằng tập Validation.
5. **Đặc tả hiển thị bảng điểm kiểu SMAS:**
   - Việc hiển thị bảng điểm định dạng SMAS là hành vi minh họa nghiệp vụ trên bản demo (demo behavior), không cấu thành cam kết hay tuyên bố pháp lý về sổ điểm/học bạ chính thức theo quy chế giáo dục hiện hành.

---

## 2. VAI TRÒ VÀ TÁC NHÂN KIỂM THỬ (TEST PERSONAS)

| Mã Persona | Tên Vai Trò | Danh Tính & Tài Khoản Mẫu | Phạm Vi Quyền Hạn Dữ Liệu (Data Scope) |
| :--- | :--- | :--- | :--- |
| **P-GUEST** | Khách vãng lai / Người dân | Ẩn danh (Không có Session/Cookie) | Xem thông tin công khai, hỏi AI về quy định chung, tra cứu tiến độ hồ sơ qua mã bí mật. |
| **P-ADMIN** | Quản trị viên Kỹ thuật | `admin_pvh` | Quản trị tài khoản, phân quyền RBAC, cấu hình hệ thống, xem nhật ký kiểm toán hệ thống. **Không được tự ý đọc/sửa học bạ học sinh**. |
| **P-BGH** | Hiệu trưởng / Ban Giám Hiệu | `hieutruong_pvh` | Giám sát KPI toàn trường, phê duyệt tin bài, ban hành thông báo, xem báo cáo khảo thí toàn trường. |
| **P-GIAOVU** | Cán bộ Phòng Giáo Vụ | `giaovu_pvh` | Quản lý năm học, danh mục lớp, phân công giảng dạy, hồ sơ học sinh toàn trường, giám sát sổ điểm. |
| **P-GIAMTHI** | Cán bộ Giám thị | `giamthi_pvh` | Theo dõi chuyên cần, tiếp nhận và duyệt đơn xin phép vắng/trễ học theo khối phụ trách. |
| **P-GVCN** | Giáo viên Chủ nhiệm | `gv_chunhiem` (Lớp 12A1) | Toàn quyền quản lý chuyên cần, sổ nhận xét, bảng vàng danh hiệu của Lớp 12A1. Không sửa điểm môn khác. |
| **P-GVBM** | Giáo viên Bộ môn | `gv_bomon` (Môn Toán) | Nhập điểm, giao bài tập, chấm bài môn Toán tại các lớp được phân công (12A1, 11A2). Không sửa điểm môn Văn. |
| **P-DOAN** | Cán bộ Đoàn Trường | `doan_truong` | Quản lý đoàn viên, chi đoàn, duyệt hoạt động thanh niên, điều chỉnh điểm thi đua các lớp. |
| **P-STUDENT** | Học sinh chính thức | `hs_tranthib` (Lớp 12A1, PVH1201) | Xem thời khóa biểu, nộp bài tập, tra cứu điểm cá nhân của mình, làm quiz trắc nghiệm, gửi phản ánh. |
| **P-PARENT** | Phụ huynh đã xác minh | `ph_tranthib` (Liên kết PVH1201) | Xem điểm, chuyên cần của học sinh PVH1201; gửi đơn xin phép vắng học cho con. |

---

## 3. DANH MỤC 144 CA KIỂM THỬ CHẤP NHẬN THEO MODULE (M01 - M13)

### MODULE M01: HẠ TẦNG, MONOREPO, POSTGRESQL & SHELL CHUNG (7 CA KIỂM THỬ)

| Mã Kiểm Thử | Tên Ca Kiểm Thử | Tác Nhân | Kịch Bản & Thao Tác Chi Tiết | Kết Quả Mong Đợi (Acceptance Criteria) | Công Cụ Kiểm Thử |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-M01-01** | Khởi động toàn bộ cụm hạ tầng Docker Compose | DevOps / Admin | Chạy `docker compose up -d` với đầy đủ Postgres 17, pgvector, Redis, MinIO, Mailpit, Nginx. | Toàn bộ container ở trạng thái `healthy`; các cổng dịch vụ phản hồi tốt. | Shell / Compose Test |
| **TC-M01-02** | Khởi chạy Flyway Database Migrations từ đầu | Hệ thống | Khởi động ứng dụng Spring Boot với cấu hình Flyway trên DB PostgreSQL rỗng. | Tất cả migration scripts V1..Vn chạy thành công; bảng `flyway_schema_history` ghi nhận đầy đủ checksum. | JUnit / Testcontainers |
| **TC-M01-03** | Khởi tạo tách biệt 2 Namespace trên Redis | Hệ thống | Kiểm tra ghi session Java vào namespace `pvh:session:` và queue Python vào `pvh:rq:`. | Không xảy ra xung đột key giữa phiên làm việc và hàng đợi tác vụ nền. | Integration Test |
| **TC-M01-04** | Lưu trữ và tải file đính kèm qua MinIO | P-GVBM, P-STUDENT | Upload file bài tập `.pdf` dung lượng 5MB lên MinIO qua Java backend, sinh pre-signed URL để tải. | File được lưu toàn vẹn; pre-signed URL hết hạn chính xác; mã độc đuôi thực thi bị từ chối. | JUnit / MinIO S3 API |
| **TC-M01-05** | Nginx Gateway định tuyến cùng Origin (Same-Origin) | P-GUEST | Trình duyệt gọi `/` vào React Vite và `/api/v1/` vào Java Backend qua cổng 80 Nginx. | Không xảy ra lỗi CORS; Cookie được truyền tải thông suốt không bị chặn bởi chính sách trình duyệt. | Playwright E2E |
| **TC-M01-06** | Kiểm tra hiển thị Shell giao diện Ant Design & Font chữ tiếng Việt | P-GUEST | Tải giao diện trang chủ, kiểm tra cỡ chữ nội dung >= 16px, bảng dữ liệu Ant Design hiển thị tiếng Việt chuẩn UTF-8. | Giao diện chuẩn mực, không vỡ layout, font chữ sắc nét trên cả desktop và mobile viewport. | Vitest / Playwright |
| **TC-M01-07** | Transactional Outbox Event khi có thay đổi dữ liệu nghiệp vụ | P-BGH | Ban hành 1 thông báo mới: ghi bản ghi vào `school_announcements` và sự kiện vào `outbox_events` trong 1 transaction. | Nếu transaction rollback thì cả 2 bảng đều không có dữ liệu; nếu commit thì sự kiện sẵn sàng cho worker xử lý. | JUnit / PostgreSQL |

---

### MODULE M02: XÁC THỰC, TÀI KHOẢN, PHÒNG BAN & PHÂN QUYỀN (14 CA KIỂM THỬ)

| Mã Kiểm Thử | Tên Ca Kiểm Thử | Tác Nhân | Kịch Bản & Thao Tác Chi Tiết | Kết Quả Mong Đợi (Acceptance Criteria) | Công Cụ Kiểm Thử |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-M02-01** | Đăng nhập thành công với tài khoản & mật khẩu đúng | P-GVCN | Gửi `POST /api/v1/auth/login` với username `gv_chunhiem` và mật khẩu hợp lệ. | HTTP 200; Trả về Cookie `SESSIONID` với cờ `HttpOnly`, `Secure`, `SameSite=Lax`, kèm mã chống CSRF. | Vitest / Playwright |
| **TC-M02-02** | Đăng nhập thất bại khi sai mật khẩu & Khóa tạm thời (Rate Limit) | P-GUEST | Gửi thông tin đăng nhập sai 5 lần liên tiếp. | HTTP 401; Thông báo lỗi trung thực, không lộ username; cơ chế rate-limiting khóa tạm thời sau 5 lần sai. | JUnit / MockMvc |
| **TC-M02-03** | Duy trì trạng thái phiên sau khi Refresh (`F5`) | P-STUDENT | Đăng nhập thành công, mở trang Dashboard học sinh, bấm `F5` tải lại trình duyệt. | Gọi `/api/v1/auth/me` thành công qua cookie; trạng thái đăng nhập giữ nguyên, không bị đăng xuất đột ngột. | Playwright E2E |
| **TC-M02-04** | Đổi mật khẩu cá nhân có xác thực mật khẩu hiện tại | P-GVBM | Gửi yêu cầu đổi mật khẩu mới (nhập mật khẩu hiện tại đúng, mật khẩu mới >= 8 ký tự). | HTTP 200; Mật khẩu mới được băm bằng bcrypt cost factor 12; mật khẩu cũ không còn đăng nhập được. | JUnit / Integration |
| **TC-M02-05** | Đăng xuất an toàn & Hủy phiên làm việc trên máy chủ | P-GVCN | Bấm "Đăng xuất", kiểm tra phía máy chủ và trình duyệt. | Cookie phiên bị xóa sạch; session trên Redis bị hủy; gọi lại `/api/v1/auth/me` lập tức nhận HTTP 401. | Playwright E2E |
| **TC-M02-06** | Đăng ký tài khoản công khai & Kích hoạt qua Email Mailpit | P-GUEST | Đăng ký tài khoản phụ huynh mới, kiểm tra hòm thư Mailpit nhận mã kích hoạt, nhập mã kích hoạt. | Tài khoản được tạo ở trạng thái `PENDING_VERIFICATION`; sau khi nhập đúng token qua Mailpit thì chuyển `ACTIVE`. | Playwright / Mailpit |
| **TC-M02-07** | Quên mật khẩu & Đặt lại mật khẩu an toàn | P-STUDENT | Bấm "Quên mật khẩu", nhập email, nhận link reset trong Mailpit, thiết lập mật khẩu mới. | Link chỉ dùng được 1 lần và hết hạn sau 15 phút; mật khẩu cũ bị vô hiệu hóa ngay lập tức. | JUnit / Mailpit |
| **TC-M02-08** | Admin quản lý danh sách tài khoản người dùng hệ thống | P-ADMIN | Admin gửi `GET /api/v1/admin/users`, lọc danh sách theo vai trò giáo viên, học sinh. | HTTP 200; Trả về danh sách tài khoản kèm vai trò và trạng thái; phân trang chính xác. | JUnit / MockMvc |
| **TC-M02-09** | Admin tạo mới tài khoản cán bộ kèm vai trò & scope | P-ADMIN | Admin tạo tài khoản giáo viên mới, gán role `TEACHER`, gán scope Tổ Toán. | HTTP 201; Tài khoản mới đăng nhập được; vai trò và phạm vi dữ liệu được lưu chuẩn xác trong `user_role_scopes`. | JUnit / MockMvc |
| **TC-M02-10** | Cập nhật vai trò (Role) & Phạm vi công việc người dùng | P-ADMIN | Đổi role của người dùng từ Giáo viên sang Giáo viên chủ nhiệm Lớp 12A1. | HTTP 200; Quyền hạn mới có hiệu lực ngay trong phiên làm việc tiếp theo của người dùng. | JUnit / MockMvc |
| **TC-M02-11** | Admin đặt lại mật khẩu cho người dùng quên thông tin | P-ADMIN | Admin thực hiện reset mật khẩu cho tài khoản học sinh bị mất quyền truy cập. | HTTP 200; Mật khẩu mới được mã hóa an toàn; học sinh bắt buộc phải đổi mật khẩu ở lần đăng nhập đầu. | JUnit / MockMvc |
| **TC-M02-12** | **Chặn Admin kỹ thuật tự ý truy cập học bạ cá nhân** | P-ADMIN | Admin gửi request xem chi tiết bảng điểm cá nhân của học sinh lớp 12A1 (`GET /api/v1/students/{id}/grades`). | **HTTP 403 Forbidden**: Phân quyền kỹ thuật (Technical Admin) không bao gồm quyền đọc dữ liệu bí mật học vụ. | JUnit / MockMvc |
| **TC-M02-13** | Chặn Admin tự hạ quyền hoặc tự xóa tài khoản của chính mình | P-ADMIN | Admin gửi `DELETE /api/v1/admin/users/{adminId}` hoặc đổi role của mình thành `STUDENT`. | HTTP 400 Bad Request kèm thông báo: "Không thể tự xóa hoặc hạ quyền tài khoản quản trị của chính mình". | JUnit / MockMvc |
| **TC-M02-14** | Quản lý danh mục Phòng ban & Tổ chuyên môn (`departments`) | P-ADMIN, P-BGH | Tạo phòng ban mới "Tổ Toán - Tin học", gán Trưởng bộ môn và phân bổ các thành viên. | Bản ghi lưu vào `departments` và `department_members`; hiển thị đúng trên sơ đồ cơ cấu tổ chức trường. | JUnit / MockMvc |

---

### MODULE M03: HỌC VỤ, NĂM HỌC, KHỐI LỚP & HỒ SƠ HỌC SINH (9 CA KIỂM THỬ)

| Mã Kiểm Thử | Tên Ca Kiểm Thử | Tác Nhân | Kịch Bản & Thao Tác Chi Tiết | Kết Quả Mong Đợi (Acceptance Criteria) | Công Cụ Kiểm Thử |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-M03-01** | Thiết lập Năm học mới & Kích hoạt Học kỳ hiện hành | P-GIAOVU | Tạo năm học `2026 - 2027`, thiết lập Học kỳ 1 và Học kỳ 2 kèm ngày bắt đầu, kết thúc. | Hệ thống chỉ có duy nhất 1 học kỳ hiện hành; toàn bộ nghiệp vụ mới tự động liên kết với học kỳ này. | JUnit / JPA |
| **TC-M03-02** | Khởi tạo Khối lớp & Danh mục lớp học (`classes`) | P-GIAOVU | Khởi tạo danh mục lớp Khối 10, 11, 12, phân công GVCN cho từng lớp. | Mỗi lớp thuộc đúng 1 khối; sĩ số khởi tạo = 0; GVCN được liên kết chính xác trong năm học. | JUnit / Testcontainers |
| **TC-M03-03** | Quản lý Danh mục Môn học theo chương trình GDPT | P-GIAOVU | Thiết lập danh mục môn: Toán, Ngữ Văn, Tiếng Anh, Vật Lý, Hóa Học, Sinh Học, Lịch Sử, Địa Lý, GDCD. | Danh mục môn học được chuẩn hóa mã số và số tiết định mức trong tuần. | JUnit / MockMvc |
| **TC-M03-04** | Phân công Giảng dạy theo Lớp, Môn và Giáo viên | P-GIAOVU | Phân công Thầy Nguyễn Văn A dạy môn Toán lớp 12A1 và 11A2 trong học kỳ 1. | Lưu bản ghi vào `teaching_assignments`; thiết lập Scoped Grants cho giáo viên tương ứng. | JUnit / MockMvc |
| **TC-M03-05** | Thêm mới hồ sơ học sinh thủ công & Chống trùng lặp mã | P-GIAOVU | Thêm học sinh mã `PVH1201`, CCCD, họ tên, ngày sinh, lớp 12A1. Thử nhập lại mã `PVH1201`. | Lần 1 HTTP 201; tự động tăng sĩ số lớp 12A1 lên +1. Lần 2 báo lỗi HTTP 409 Conflict do trùng mã. | JUnit / MockMvc |
| **TC-M03-06** | Nhập danh sách học sinh từ file CSV có kiểm tra lỗi & ghi log | P-GIAOVU | Tải lên file CSV chứa 100 học sinh, trong đó có 3 dòng sai định dạng ngày sinh và 2 dòng trùng mã. | Transaction rollback toàn bộ hoặc chế độ validate báo lỗi chi tiết từng dòng; không ghi nhận dữ liệu rác. | Vitest / JUnit |
| **TC-M03-07** | Xuất danh sách học sinh ra file định dạng Excel/CSV | P-GIAOVU | Bấm xuất danh sách học sinh lớp 12A1 ra file Excel kèm cột điểm rèn luyện và ngày sinh. | File Excel tải về mở được, đúng định dạng UTF-8 tiếng Việt, đầy đủ các trường thông tin. | Vitest / FileExport |
| **TC-M03-08** | **Chặn Phụ huynh chưa xác minh xem thông tin học sinh** | P-PARENT (Unverified) | Phụ huynh mới tạo tài khoản cố tình gọi API xem điểm của một học sinh bất kỳ. | **HTTP 403 Forbidden**: Chặn truy cập; yêu cầu xác minh quan hệ phụ huynh - học sinh tại văn phòng nhà trường. | JUnit / MockMvc |
| **TC-M03-09** | Theo dõi Sĩ số và Biến động học sinh (chuyển đi/đến) | P-GIAOVU, P-BGH | Tiếp nhận quyết định chuyển trường cho 2 học sinh; cập nhật biến động trạng thái học sinh sang `TRANSFERRED_OUT`. | Tự động giảm sĩ số lớp tương ứng; ghi nhận lịch sử biến động sĩ số và nhật ký học vụ; hiển thị thống kê chính xác trên báo cáo giáo vụ. | JUnit / MockMvc |

---

### MODULE M04: CHUYÊN CẦN, ĐIỂM DANH & ĐƠN XIN PHÉP (8 CA KIỂM THỬ)

| Mã Kiểm Thử | Tên Ca Kiểm Thử | Tác Nhân | Kịch Bản & Thao Tác Chi Tiết | Kết Quả Mong Đợi (Acceptance Criteria) | Công Cụ Kiểm Thử |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-M04-01** | Điểm danh học sinh theo ngày và buổi thành công | P-GVCN | GVCN Lớp 12A1 mở buổi điểm danh sáng 24/10/2026, đánh dấu 38 Có mặt, 1 Có phép, 1 Trễ. | HTTP 200; Dữ liệu lưu thành công vào `attendance_records`; tính toán chính xác tỷ lệ chuyên cần của lớp. | Playwright / MockMvc |
| **TC-M04-02** | Chống tạo bản ghi điểm danh trùng lặp trong cùng buổi | P-GVCN | Thực hiện điểm danh 2 lần liên tiếp cho cùng 1 học sinh trong cùng một buổi học. | Ràng buộc khóa duy nhất `UNIQUE(student_id, session_id)` từ chối bản ghi trùng lặp. | JUnit / PostgreSQL |
| **TC-M04-03** | Khóa sổ điểm danh & Cơ chế chỉnh sửa bắt buộc lý do | P-GVCN, P-GIAMTHI | Buổi điểm danh bị khóa sau giờ quy định. Giám thị điều chỉnh trạng thái từ Vắng sang Có phép. | Bắt buộc phải nhập trường `reason`; ghi nhận lịch sử chỉnh sửa, người sửa và timestamp vào `attendance_changes`. | JUnit / MockMvc |
| **TC-M04-04** | Kiểm soát cập nhật cạnh tranh điểm danh (Optimistic Locking) | P-GVCN, P-GIAMTHI | GVCN và Giám thị cùng mở form sửa điểm danh của 1 học sinh cùng lúc và bấm lưu lần lượt. | Người lưu trước thành công (version 1 -> 2); người lưu sau nhận lỗi HTTP 409 Version Conflict và được yêu cầu tải lại. | JUnit / Testcontainers |
| **TC-M04-05** | Phụ huynh gửi đơn xin phép vắng học kèm ảnh chứng từ | P-PARENT | Phụ huynh đã xác minh gửi đơn xin nghỉ ốm 1 ngày cho con kèm ảnh chụp giấy khám bệnh. | HTTP 201; Tạo đơn ở trạng thái `SUBMITTED`; tự động gửi thông báo đến GVCN và Giám thị phụ trách. | Playwright E2E |
| **TC-M04-06** | GVCN xem xét và phê duyệt đơn xin nghỉ học | P-GVCN | GVCN xem chi tiết đơn xin phép của lớp mình, kiểm tra ảnh đính kèm và bấm "Phê duyệt". | Trạng thái đơn chuyển sang `APPROVED`; tự động đồng bộ làm căn cứ hợp lệ khi điểm danh buổi học tương ứng. | Vitest / MockMvc |
| **TC-M04-07** | **Chặn Giáo viên khác lớp phê duyệt đơn xin nghỉ** | P-GVBM | Giáo viên không chủ nhiệm lớp 12A1 cố tình gọi API phê duyệt đơn của học sinh lớp 12A1. | **HTTP 403 Forbidden**: Giáo viên ngoài phạm vi không có quyền can thiệp vào đơn từ của lớp khác. | JUnit / MockMvc |
| **TC-M04-08** | Thống kê tỷ lệ chuyên cần theo lớp, khối và toàn trường | P-BGH, P-GIAMTHI | Xem báo cáo chuyên cần tuần 8: tổng số lượt vắng có phép, không phép, đi trễ toàn trường. | Số liệu tính toán trực tiếp từ các bản ghi điểm danh thật; phân biệt rõ giữa chưa điểm danh và vắng học. | JUnit / MockMvc |

---

### MODULE M05: ĐIỂM SỐ, SỔ ĐIỂM SMAS & TOÀN BỘ LỊCH TRÌNH / KẾ HOẠCH (11 CA KIỂM THỬ)

| Mã Kiểm Thử | Tên Ca Kiểm Thử | Tác Nhân | Kịch Bản & Thao Tác Chi Tiết | Kết Quả Mong Đợi (Acceptance Criteria) | Công Cụ Kiểm Thử |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-M05-01** | Bảng điểm điện tử kiểu SMAS (Hành vi demo nghiệp vụ) | P-GVBM | Xem bảng điểm tổng hợp định dạng SMAS gồm các cột Miệng, 15p, 1 tiết, Giữa kỳ, Cuối kỳ. | Giao diện hiển thị bảng điểm đầy đủ, rõ ràng; ghi chú rõ ràng đây là bản demo hỗ trợ giáo viên, không phải học bạ pháp lý. | Vitest / Component |
| **TC-M05-02** | Giáo viên bộ môn nhập điểm kiểm tra hợp lệ (0.0 đến 10.0) | P-GVBM | GVBM Toán nhập điểm 15 phút cho 40 học sinh lớp 12A1 với các giá trị từ 5.0 đến 10.0. | HTTP 200; Điểm được lưu thành công; kiểm tra công thức tính điểm trung bình môn chính xác đến 1 chữ số thập phân. | JUnit / MockMvc |
| **TC-M05-03** | Chặn nhập điểm không hợp lệ (Điểm âm, điểm > 10, ký tự chữ) | P-GVBM | Gửi điểm kiểm tra với giá trị `-1.5`, `10.5` hoặc chuỗi text `"ABC"`. | HTTP 400 Bad Request kèm thông báo lỗi Bean Validation: "Điểm số phải nằm trong khoảng từ 0.0 đến 10.0". | JUnit / MockMvc |
| **TC-M05-04** | **Hồi quy lỗ hổng bảo mật: Chặn giáo viên nhập điểm ngoài phân công** | P-GVBM (Toán) | Giáo viên Toán cố tình gọi `PUT /api/v1/scores/{id}` để sửa điểm môn Ngữ Văn của lớp 12A1. | **HTTP 403 Forbidden**: Hệ thống kiểm tra Scoped Grants và từ chối ngay lập tức; không cho phép sửa điểm môn khác. | JUnit / Spring Security |
| **TC-M05-05** | Quy trình đề xuất chỉnh sửa điểm sau khi đã công bố | P-GVBM, P-GIAOVU | Sau khi công bố điểm, GVBM gửi yêu cầu sửa điểm kèm lý do và ảnh bài thi phúc khảo. | Điểm không đổi ngay; tạo yêu cầu `PENDING_APPROVAL`; chỉ khi Giáo vụ hoặc BGH duyệt thì điểm mới cập nhật. | Vitest / MockMvc |
| **TC-M05-06** | Học sinh tra cứu điểm cá nhân chính chủ (Đã đăng nhập) | P-STUDENT | Học sinh đăng nhập tài khoản, mở tab "Điểm số", xem bảng điểm SMAS học kỳ 1 của mình. | Hiển thị đầy đủ điểm các môn của chính học sinh; không thể xem hoặc suy đoán điểm của học sinh khác. | Playwright E2E |
| **TC-M05-07** | **Hồi quy bảo mật: Chặn API tra cứu điểm công khai lộ thông tin** | P-GUEST | Người dùng ẩn danh gọi `GET /api/v1/public/grades?code=PVH1201` như phiên bản ZIP cũ. | **HTTP 401 Unauthorized hoặc Chuyển hướng đăng nhập**. Không trả dữ liệu học bạ cá nhân cho khách vãng lai. | JUnit / API Test |
| **TC-M05-08** | Hiển thị Lịch báo giảng của Giáo viên (Thời khóa biểu dạy) | P-GVBM | Giáo viên xem lịch giảng dạy trong tuần (thứ, tiết, lớp, bài học, phòng học). | Hiển thị đúng các tiết dạy được phân công; tích hợp hiển thị tại Cổng Giáo viên (`TeacherPortal`). | Vitest / Component |
| **TC-M05-09** | Quản lý Kế hoạch bài dạy (Giáo án điện tử theo tuần) | P-GVBM | Giáo viên tải lên kế hoạch bài dạy theo phân phối chương trình, liên kết với từng tiết báo giảng. | Kế hoạch bài dạy được lưu trữ an toàn, tổ trưởng chuyên môn có thể xem và kiểm tra trực tuyến. | Vitest / MockMvc |
| **TC-M05-10** | Lịch phân công coi thi & Khảo thí tập trung | P-GVBM, P-GIAOVU | Giáo vụ lập lịch coi thi học kỳ, phân công giáo viên coi thi tại các phòng thi cụ thể. | Giáo viên nhận thông báo lịch coi thi; hiển thị rõ ràng ngày, giờ, phòng thi và môn thi tương ứng. | JUnit / MockMvc |
| **TC-M05-11** | Quản lý Lịch công tác tuần của Ban Giám Hiệu & Toàn trường | P-BGH | Hiệu trưởng tạo lịch công tác tuần: Họp giao ban BGH, Họp hội đồng sư phạm, Tiếp đoàn thanh tra. | Hiển thị lịch công tác BGH; phân quyền xem nội bộ BGH hoặc công khai cho toàn thể hội đồng sư phạm. | Vitest / MockMvc |

---

### MODULE M06: CỔNG THÔNG TIN CÔNG KHAI & QUẢN TRỊ NỘI DUNG (16 CA KIỂM THỬ)

| Mã Kiểm Thử | Tên Ca Kiểm Thử | Tác Nhân | Kịch Bản & Thao Tác Chi Tiết | Kết Quả Mong Đợi (Acceptance Criteria) | Công Cụ Kiểm Thử |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-M06-01** | Tải trang chủ công khai & Hiển thị tin tức mới nhất | P-GUEST | Mở URL trang chủ, kiểm tra Banner, Ticker thông báo khẩn, Tin tức sự kiện, Khối Không gian văn hóa HCM. | Trang tải nhanh dưới 1.0 giây; toàn bộ hình ảnh và bài viết công khai hiển thị rõ nét, responsive trên mobile. | Playwright E2E |
| **TC-M06-02** | Xem chi tiết bài viết công khai & Tải file đính kèm | P-GUEST | Bấm vào bài viết "Kế hoạch tổ chức đối thoại với học sinh", đọc nội dung và bấm tải file PDF đính kèm. | Mở modal đọc đầy đủ nội dung; file PDF tải về mở được, không bị lỗi 404 hoặc corrupt file. | Playwright E2E |
| **TC-M06-03** | Biên tập viên soạn bài viết mới & Gửi duyệt | P-GVBM | Giáo viên soạn tin bài chuyên đề STEM, tải ảnh đại diện và bấm "Gửi duyệt Ban Giám Hiệu". | Bài viết được lưu ở trạng thái `PENDING_REVIEW`; bài viết này CHƯA xuất hiện trên trang chủ công khai. | JUnit / MockMvc |
| **TC-M06-04** | Hiệu trưởng phê duyệt và Xuất bản bài viết | P-BGH | Hiệu trưởng mở Bàn làm việc, xem bài viết chờ duyệt, nhập nhận xét và bấm "Duyệt xuất bản". | Bài viết chuyển sang `PUBLISHED`; ngay lập tức xuất hiện trên trang chủ và danh mục tin tức tương ứng. | Vitest / MockMvc |
| **TC-M06-05** | Hiệu trưởng từ chối hoặc Yêu cầu chỉnh sửa bài viết | P-BGH | Hiệu trưởng bấm "Yêu cầu chỉnh sửa", nhập lý do: "Cần bổ sung dự trù kinh phí". | Bài viết chuyển sang `NEEDS_REVISION`; tác giả nhận thông báo kèm lý do để tiến hành sửa đổi. | Vitest / MockMvc |
| **TC-M06-06** | Lên lịch xuất bản tự động theo giờ hẹn (Asia/Ho_Chi_Minh) | P-BGH | Đặt lịch xuất bản bài viết vào lúc 08:00 sáng ngày hôm sau theo múi giờ Việt Nam. | Trước 08:00 bài viết ở trạng thái `SCHEDULED` (khách không thấy); đúng 08:00 scheduler kích hoạt chuyển thành `PUBLISHED`. | JUnit / Quartz Test |
| **TC-M06-07** | **Chặn xuất bản nội dung chưa được phê duyệt** | P-GUEST | Người dùng gọi API xem trực tiếp bài viết ở trạng thái `DRAFT` hoặc `NEEDS_REVISION` qua ID. | **HTTP 404 Not Found hoặc HTTP 403 Forbidden**. Khách tuyệt đối không được đọc các bản nháp chưa công bố. | JUnit / MockMvc |
| **TC-M06-08** | Hiển thị luồng tin từ Sở GD&ĐT TP.HCM (Department Feed) | P-GUEST | Mở tab "Tin từ Sở GD&ĐT", xem các thông báo chỉ đạo chuyên môn của Sở. | Danh sách tin hiển thị đúng nguồn ban hành, ngày đăng; liên kết mở văn bản gốc hoạt động tốt. | Playwright E2E |
| **TC-M06-09** | Thư viện hình ảnh và Video hoạt động nhà trường | P-GUEST | Mở mục "Thư viện ảnh", xem ảnh hoạt động ngoại khóa, lễ khai giảng, hội trại truyền thống. | Album ảnh tải mượt mà; lightbox phóng to ảnh xem chi tiết hoạt động bình thường. | Playwright E2E |
| **TC-M06-10** | Chuyên mục Tuyển sinh vào lớp 10 & Hướng dẫn hồ sơ | P-GUEST | Mở chuyên mục Tuyển sinh 10, xem chỉ tiêu, quy chế và bấm liên kết `ts10.hcm.edu.vn`. | Nội dung tuyển sinh rõ ràng, link cổng tuyển sinh của Sở mở tab mới chính xác. | Playwright E2E |
| **TC-M06-11** | Sơ đồ website đầy đủ phân cấp (SitemapModal) | P-GUEST | Bấm liên kết "Sơ đồ website", duyệt qua các nhánh: Cổng thông tin, Học vụ, Đoàn trường, Thư viện. | Modal sitemap hiển thị đầy đủ cấu trúc các trang; bấm vào từng mục điều hướng đúng trang đích. | Vitest / Component |
| **TC-M06-12** | Tìm kiếm nội dung bài viết toàn trang theo từ khóa | P-GUEST | Nhập từ khóa "học bổng" vào thanh tìm kiếm toàn trang. | Trả về danh sách các bài viết có tiêu đề hoặc tóm tắt chứa từ khóa tương ứng; làm nổi bật từ khóa tìm kiếm. | Playwright E2E |
| **TC-M06-13** | Chỉnh sửa nội dung bài viết đã xuất bản | P-GVBM, P-BGH | Tác giả chỉnh sửa lỗi chính tả trong bài viết đã xuất bản. | Nếu sửa bài đã xuất bản, hệ thống lưu bản ghi revision mới; nếu sửa bản đã lên lịch phải duyệt lại. | JUnit / MockMvc |
| **TC-M06-14** | Xóa bài viết khỏi hệ thống (Có kiểm tra quyền tác giả/BGH) | P-BGH | Hiệu trưởng thực hiện xóa một bài viết cũ không còn giá trị. | Bài viết bị xóa khỏi DB hoặc đánh dấu soft-delete; không còn xuất hiện trên bất kỳ danh mục nào. | JUnit / MockMvc |
| **TC-M06-15** | Quản lý Danh mục tin tức (Categories CRUD) | P-ADMIN | Admin tạo danh mục mới "Chuyên đề STEM", chỉnh sửa mô tả danh mục. | Danh mục mới xuất hiện trong bộ lọc tin tức; bài viết có thể gán vào danh mục này. | JUnit / MockMvc |
| **TC-M06-16** | Ghim bài viết nổi bật lên trang chủ (Featured Articles) | P-BGH | Hiệu trưởng đánh dấu ghim bài viết "Thông báo khai giảng" thành tin tiêu điểm. | Bài viết xuất hiện đầu tiên trên Hero Slider hoặc vị trí nổi bật nhất của trang chủ. | Vitest / MockMvc |

---

### MODULE M07: THƯ VIỆN SỐ, DỊCH VỤ CÔNG MỘT CỬA & TIẾP NHẬN (9 CA KIỂM THỬ)

| Mã Kiểm Thử | Tên Ca Kiểm Thử | Tác Nhân | Kịch Bản & Thao Tác Chi Tiết | Kết Quả Mong Đợi (Acceptance Criteria) | Công Cụ Kiểm Thử |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-M07-01** | Tìm kiếm tài liệu số trong Thư viện theo phân quyền | P-STUDENT, P-GUEST | Khách tìm tài liệu công khai; Học sinh đăng nhập tìm sách giáo khoa và tài liệu nội bộ. | Khách chỉ thấy tài liệu `PUBLIC`; Học sinh thấy thêm tài liệu học tập dành riêng cho học sinh (`STUDENT`). | JUnit / MockMvc |
| **TC-M07-02** | Đăng ký nhu cầu mượn sách thư viện trực tuyến | P-STUDENT | Học sinh chọn sách "Đại số & Giải tích nâng cao", bấm "Đăng ký mượn sách". | Tạo yêu cầu mượn ở trạng thái `PENDING`; thủ thư nhận thông báo để chuẩn bị sách và duyệt lịch hẹn nhận sách. | Vitest / MockMvc |
| **TC-M07-03** | Nộp hồ sơ thủ tục hành chính công trực tuyến | P-GUEST / P-PARENT | Điền form nộp hồ sơ xin chuyển trường trực tuyến, đính kèm file, bấm gửi. | HTTP 201; Hệ thống cấp mã hồ sơ bí mật định dạng `HS-XXXXXX`; lưu trữ an toàn vào DB. | Playwright E2E |
| **TC-M07-04** | Tra cứu tiến độ hồ sơ hành chính bằng mã bí mật | P-GUEST / P-PARENT | Nhập mã `HS-XXXXXX` vào khung tra cứu. | Trả về thông tin tiến độ: Ngày tiếp nhận, Cán bộ thụ lý, Trạng thái (Đang thẩm định / Đã hoàn thành), Ghi chú trả lời. | Playwright E2E |
| **TC-M07-05** | **Hồi quy bảo mật: Chặn lộ toàn bộ danh sách hồ sơ hành chính** | P-GUEST | Người dùng ẩn danh gọi `GET /api/v1/public/admin-requests` không truyền tham số mã hồ sơ. | **HTTP 401/403 hoặc Chỉ trả về form rỗng**. Tuyệt đối không trả về danh sách hồ sơ của các công dân khác. | JUnit / Security Test |
| **TC-M07-06** | **Hồi quy: Chặn cơ chế Fake-Success khi Backend gặp sự cố** | P-GUEST | Giả lập ngắt kết nối mạng hoặc tắt backend, người dùng bấm nộp hồ sơ hành chính. | **Giao diện hiển thị thông báo lỗi trung thực**: "Không thể kết nối đến máy chủ. Vui lòng thử lại sau", KHÔNG tự sinh mã giả. | Playwright Network Mock |
| **TC-M07-07** | Cán bộ tiếp nhận, thẩm định & Cập nhật trạng thái hồ sơ hành chính | P-GIAOVU, P-ADMIN | Cán bộ mở danh sách hồ sơ cần xử lý, cập nhật trạng thái sang `PROCESSING` hoặc `APPROVED` kèm lời phê và ngày hẹn trả kết quả. | Bản ghi cập nhật thành công, công dân tra cứu qua mã bí mật thấy ngay trạng thái mới. | JUnit / MockMvc |
| **TC-M07-08** | Tra cứu Lịch tiếp công dân định kỳ của Ban Giám Hiệu | P-GUEST | Mở modal "Lịch tiếp công dân", xem quy định tiếp dân, thời gian và địa điểm phòng tiếp dân. | Hiển thị rõ ràng lịch tiếp dân hàng tuần của Hiệu trưởng và Phó Hiệu trưởng; nội dung chuẩn xác. | Vitest / Component |
| **TC-M07-09** | Gửi thông tin liên hệ & Hộp thư phản ánh góp ý trực tuyến | P-GUEST | Điền form liên hệ gửi nhà trường phản ánh về cơ sở vật chất cổng trường. | Yêu cầu được lưu vào danh mục phản ánh; văn phòng nhà trường nhận thông báo tiếp nhận. | Vitest / MockMvc |

---

### MODULE M08: HỌC TẬP TRỰC TUYẾN, BÀI TẬP, QUIZ & CỔNG GIÁO VIÊN (13 CA KIỂM THỬ)

| Mã Kiểm Thử | Tên Ca Kiểm Thử | Tác Nhân | Kịch Bản & Thao Tác Chi Tiết | Kết Quả Mong Đợi (Acceptance Criteria) | Công Cụ Kiểm Thử |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-M08-01** | Giáo viên xem danh sách bài tập đã giao & Số liệu nộp | P-GVBM | GVBM Toán xem danh sách bài tập đã giao cho lớp 12A1 kèm số lượng: Đã giao, Đã nộp, Đã chấm. | Số liệu nộp bài tính toán chính xác; lọc được các bài tập còn hạn hoặc đã quá hạn. | Vitest / MockMvc |
| **TC-M08-02** | Giáo viên giao bài tập về nhà mới kèm hạn nộp và file đề | P-GVBM | Tạo bài tập "Khảo sát hàm số", hạn nộp 24/10/2026, tải lên file đề bài PDF. | HTTP 201; Tự động phân phối bài tập cho toàn bộ học sinh lớp 12A1; bắn thông báo nội bộ học sinh. | Vitest / MockMvc |
| **TC-M08-03** | Xem danh sách bài nộp của học sinh theo từng bài tập | P-GVBM | Giáo viên mở chi tiết bài tập, xem danh sách bài nộp của 40 học sinh lớp 12A1. | Danh sách hiển thị rõ ràng: học sinh đã nộp, chưa nộp, thời gian nộp bài, xem được file bài làm. | Vitest / MockMvc |
| **TC-M08-04** | Giáo viên chấm điểm (0-10) và gửi nhận xét bài làm | P-GVBM | Nhập điểm 9.0/10 và nhận xét: "Lời giải rõ ràng, tiếp tục phát huy". | Trạng thái chuyển thành `GRADED`; học sinh nhận thông báo kết quả điểm số và lời phê của giáo viên. | Vitest / MockMvc |
| **TC-M08-05** | Học sinh xem danh sách bài tập được giao & Lọc trạng thái | P-STUDENT | Học sinh mở tab Bài tập, xem bài tập môn Toán, Lý; lọc bài chưa làm, bài đã nộp, bài đã có điểm. | Danh sách bài tập hiển thị trực quan; hiển thị đồng hồ đếm ngược đến hạn nộp bài. | Playwright E2E |
| **TC-M08-06** | Học sinh làm và nộp bài tập về nhà (Text / Attachment) | P-STUDENT | Học sinh nhập lời giải và đính kèm file ảnh bài làm, bấm "Nộp bài". | Trạng thái chuyển thành `SUBMITTED`; ghi nhận thời gian nộp bài; học sinh không thể nộp đè sau khi quá hạn nộp chót. | Playwright E2E |
| **TC-M08-07** | Học sinh tự luyện trắc nghiệm "Chơi Mà Học" (SGK 12) | P-STUDENT | Học sinh mở mục tự luyện, chọn môn Vật Lý 12, trả lời 5 câu hỏi có đồng hồ đếm ngược 30s. | Hệ thống chấm điểm tự động; hiển thị giải thích chi tiết đáp án đúng theo SGK; tích lũy điểm rèn luyện. | Vitest / Component |
| **TC-M08-08** | Khởi tạo phòng thi đấu Live Quiz có mã PIN ngẫu nhiên | P-GVBM | Giáo viên chọn bộ đề Toán 12 (5 câu), tạo phòng thi đấu trực tiếp. | Tạo phòng thi có mã PIN dạng `PVH-XXXX`; trạng thái phòng là `WAITING`; sẵn sàng nhận kết nối từ học sinh. | Vitest / MockMvc |
| **TC-M08-09** | Học sinh tham gia Live Quiz bằng mã PIN & Gửi đáp án | P-STUDENT | Học sinh nhập PIN `PVH-8826`, tham gia trả lời từng câu hỏi với đồng hồ đếm ngược 30 giây. | Học sinh gửi đáp án đúng thời gian quy định; hệ thống ghi nhận điểm và hiển thị kết quả tổng kết cuối phiên. | Playwright Multi-Tab |
| **TC-M08-10** | Vòng quay may mắn gọi học sinh ngẫu nhiên theo danh sách lớp | P-GVCN | Giáo viên bấm "Quay bánh xe may mắn" trên giao diện lớp 12A1. | Vòng quay dừng ngẫu nhiên tại 1 học sinh trong danh sách lớp active; hiển thị thông báo học sinh được gọi tên. | Vitest / Component |
| **TC-M08-11** | Soạn câu hỏi trắc nghiệm mới vào Ngân hàng câu hỏi | P-GVBM | Giáo viên biên soạn câu hỏi trắc nghiệm mới (4 đáp án A, B, C, D, chọn đáp án đúng, nhập lời giải). | Câu hỏi lưu vào ngân hàng đề; có thể sử dụng cho các phiên Live Quiz hoặc tự luyện tiếp theo. | Vitest / MockMvc |
| **TC-M08-12** | Sổ nhận xét học sinh của Giáo viên chủ nhiệm | P-GVCN | GVCN cập nhật nhận xét hạnh kiểm, ý thức chuyên cần cho từng học sinh lớp 12A1. | Dữ liệu nhận xét được lưu trữ máy chủ có thẩm quyền (không phải chỉ lưu `localStorage`); hiển thị đầy đủ trên học bạ demo. | Vitest / MockMvc |
| **TC-M08-13** | **Hợp nhất bảo mật: Chặn truy cập tự do vào `teacher-dashboard.html`** | P-GUEST | Người dùng gõ trực tiếp URL `http://localhost:5173/teacher-dashboard.html`. | **Chuyển hướng bắt buộc về trang đăng nhập `/login` hoặc báo lỗi 403**. Chỉ tài khoản có vai trò Giáo viên mới được truy cập. | Playwright E2E |

---

### MODULE M09: PHÂN HỆ ĐOÀN TRƯỜNG, THI ĐUA & KHEN THƯỞNG (17 CA KIỂM THỬ)

| Mã Kiểm Thử | Tên Ca Kiểm Thử | Tác Nhân | Kịch Bản & Thao Tác Chi Tiết | Kết Quả Mong Đợi (Acceptance Criteria) | Công Cụ Kiểm Thử |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-M09-01** | Xem bảng điều khiển Tổng quan Đoàn trường (KPI & Thống kê) | P-DOAN | Đăng nhập cán bộ Đoàn, kiểm tra số lượng đoàn viên, chi đoàn, hoạt động chờ duyệt. | Thống kê số liệu trực tiếp từ DB: đoàn viên đang sinh hoạt, 30 chi đoàn, số hoạt động sắp diễn ra. | Vitest / MockMvc |
| **TC-M09-02** | Quản lý danh sách Đoàn viên (Tìm kiếm, Lọc lớp/trạng thái) | P-DOAN | Tìm kiếm đoàn viên theo tên "Trần Thị B", lọc theo lớp 12A1 và trạng thái Đang sinh hoạt. | Danh sách lọc chính xác; hiển thị đầy đủ mã đoàn viên, chức vụ, ngày vào Đoàn. | Vitest / MockMvc |
| **TC-M09-03** | Thêm mới Đoàn viên & Kiểm tra chống trùng mã thẻ Đoàn | P-DOAN | Thêm đoàn viên mới mã `DV-1201`, họ tên, chi đoàn 12A1. Thử nhập lại mã `DV-1201`. | Lần đầu thành công; lần 2 báo lỗi HTTP 400: "Mã đoàn viên DV-1201 đã tồn tại trên hệ thống"; tự động tăng sĩ số chi đoàn. | JUnit / MockMvc |
| **TC-M09-04** | Chỉnh sửa và Xóa hồ sơ Đoàn viên (Tự động cập nhật sĩ số) | P-DOAN | Cập nhật số điện thoại đoàn viên; thử xóa 1 đoàn viên đã chuyển trường. | Bản ghi cập nhật thành công; khi xóa đoàn viên, sĩ số chi đoàn tương ứng tự động giảm -1; ghi log kiểm toán. | JUnit / MockMvc |
| **TC-M09-05** | Quản lý danh mục Chi đoàn (30 lớp, Bí thư, Xếp loại) | P-DOAN | Cập nhật thông tin Bí thư chi đoàn lớp 12A2, xếp loại thi đua chi đoàn. | Danh mục chi đoàn được lưu trữ chính xác; hiển thị đầy đủ danh sách 30 chi đoàn toàn trường. | Vitest / MockMvc |
| **TC-M09-06** | Lập kế hoạch hoạt động Đoàn & Quy trình duyệt 2 cấp | P-DOAN, P-BGH | Cán bộ Đoàn tạo hoạt động "Hội trại truyền thống 9/1" (cấp duyệt Hiệu trưởng). BGH bấm duyệt. | Hoạt động quy mô toàn trường bắt buộc Hiệu trưởng duyệt mới được xuất bản; Bí thư Đoàn không thể tự duyệt cấp Hiệu trưởng. | JUnit / MockMvc |
| **TC-M09-07** | Điểm danh hoạt động Đoàn bằng DB Transaction | P-DOAN | Ghi nhận điểm danh cho 100 đoàn viên tham gia Ngày Chủ nhật xanh (có mặt / vắng phép). | Toàn bộ 100 bản ghi được lưu trong 1 transaction; tính chính xác tỷ lệ tham gia đạt 95%. | JUnit / Testcontainers |
| **TC-M09-08** | Bảng xếp hạng Thi đua tuần các lớp | P-DOAN | Xem bảng xếp hạng thi đua tuần 8 của 30 lớp học. | Thứ hạng (ranking) được tính tự động từ điểm cao nhất đến thấp nhất; hiển thị rõ ràng lớp dẫn đầu. | Vitest / MockMvc |
| **TC-M09-09** | Điều chỉnh điểm thi đua (Cộng/Trừ điểm nề nếp, phong trào) | P-DOAN, P-GIAMTHI | Cộng 5 điểm phong trào cho lớp 12A1; trừ 2 điểm đi trễ cho lớp 10A1. | Điểm tổng kết tự động tính lại (`final_score = base + bonus - penalty`); thứ hạng cập nhật tức thời; ghi log chi tiết. | JUnit / MockMvc |
| **TC-M09-10** | Xem lịch sử ghi nhận điểm thi đua của từng lớp | P-GVCN, P-DOAN | GVCN lớp 12A1 mở lịch sử điểm thi đua tuần 8 của lớp mình. | Hiển thị chi tiết từng lần cộng/trừ điểm: người thực hiện, lý do, số điểm, thời gian ghi nhận. | Vitest / Component |
| **TC-M09-11** | Soạn thảo, Duyệt và Đăng bài viết Tin tức Đoàn | P-DOAN | Cán bộ Đoàn viết bài tuyên truyền về ngày 26/3, Bí thư duyệt và đăng lên chuyên mục Đoàn thể. | Bài viết xuất hiện trên chuyên mục Tin tức Đoàn trường và trang chủ cổng thông tin. | Vitest / MockMvc |
| **TC-M09-12** | Đăng tải & Duyệt Video hoạt động Đoàn thanh niên | P-DOAN | Đăng video YouTube recap hoạt động tình nguyện Hoa Phượng Đỏ, duyệt và hiển thị trên thư viện video. | Video hiển thị đúng thumbnail, link YouTube nhúng phát mượt mà trên giao diện cổng thông tin. | Vitest / Component |
| **TC-M09-13** | Báo cáo thống kê thi đua và cơ cấu đoàn viên theo khối | P-DOAN, P-BGH | Xem biểu đồ cơ cấu đoàn viên khối 10, 11, 12 và điểm thi đua trung bình từng khối. | Biểu đồ trực quan, số liệu thống kê chính xác từ cơ sở dữ liệu thật. | Vitest / Component |
| **TC-M09-14** | Nhật ký kiểm toán thao tác Đoàn trường (Youth Audit Log) | P-DOAN, P-BGH | Thực hiện xóa 1 đoàn viên; mở tab "Nhật ký kiểm toán" kiểm tra vết thao tác. | Ghi nhận đầy đủ: Người thực hiện, vai trò, hành động "Xóa", đối tượng, địa chỉ IP và timestamp. | JUnit / MockMvc |
| **TC-M09-15** | Bục vinh danh thi đua học sinh (Podium Top 3) | P-GVCN, P-DOAN | Xem bục trao giải 3 cột vinh danh Quán quân (#1 Hồ Quang Hải), Hạng 2 (#2 Hà Phương Thảo), Hạng 3 (#3 Lê Thùy Dung). | Hiển thị bục vinh danh trực quan; dữ liệu thuộc M09 và được hiển thị tái sử dụng tại Cổng Giáo viên (`TeacherPortal`). | Vitest / Component |
| **TC-M09-16** | Quy trình 4 bước bình xét Bảng vàng danh hiệu | P-GVCN, P-DOAN | Thực hiện quy trình 4 bước: Chọn kỳ xét -> Chọn danh hiệu -> Duyệt ứng viên -> Công bố bảng vàng. | Dữ liệu thuộc M09; stepper hoạt động mượt mà; lưu trữ bảng vàng vào DB và hiển thị trên bảng tin vinh danh. | Vitest / MockMvc |
| **TC-M09-17** | Quản lý Bảng thành tích & Khen thưởng nhà trường (Achievements CRUD) | P-BGH | Thêm thành tích: "Giải Nhất Học sinh Giỏi Toán cấp Thành phố", người nhận, lớp 12A1, cấp khen thưởng. | Dữ liệu thuộc M09; lưu trữ an toàn vào DB; hiển thị tái sử dụng tại Bàn làm việc BGH và Trang chủ. | JUnit / MockMvc |

---

### MODULE M10: THÔNG BÁO, BÁO CÁO, BÀN LÀM VIỆC BGH & KIỂM TOÁN (12 CA KIỂM THỬ)

| Mã Kiểm Thử | Tên Ca Kiểm Thử | Tác Nhân | Kịch Bản & Thao Tác Chi Tiết | Kết Quả Mong Đợi (Acceptance Criteria) | Công Cụ Kiểm Thử |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-M10-01** | Bàn làm việc Hiệu trưởng: Thống kê chỉ đạo toàn trường | P-BGH | Hiệu trưởng xem dashboard tổng quan: Tỷ lệ học lực, chuyên cần toàn trường, việc cần xử lý. | Số liệu tính toán trực tiếp từ các bảng nghiệp vụ thật; hiển thị danh sách bài viết và thông báo chờ duyệt. | Vitest / MockMvc |
| **TC-M10-02** | Ban hành Thông báo chính thức & Phân loại độ khẩn | P-BGH | Tạo thông báo số `142/TB-THPT-PVH`, độ khẩn `URGENT`, đối tượng toàn thể cán bộ và học sinh. | HTTP 201; Thông báo xuất hiện nổi bật tại thanh Ticker; tự động tạo thông báo nội bộ cho toàn bộ tài khoản học sinh. | Vitest / MockMvc |
| **TC-M10-03** | Thu hồi thông báo chính thức có hiệu lực ngay lập tức | P-BGH | Hiệu trưởng bấm "Thu hồi thông báo", xác nhận lý do thu hồi. | Thông báo chuyển trạng thái `REVOKED`; biến mất khỏi thanh Ticker và cổng công khai ngay lập tức. | Vitest / MockMvc |
| **TC-M10-04** | Giám sát danh sách Giáo viên & Số tiết dạy trong tuần | P-BGH | Xem danh sách giáo viên theo từng tổ chuyên môn, số tiết dạy thực tế theo thời khóa biểu. | Hiển thị chính xác số tiết dạy hàng tuần; phát hiện các giáo viên chưa đủ hoặc thừa số tiết định mức. | JUnit / MockMvc |
| **TC-M10-05** | Giám sát chất lượng học tập và xếp loại Học sinh toàn trường | P-BGH | Xem danh sách học sinh toàn trường, lọc theo khối, lớp, học lực Giỏi, Khá, Trung bình, Yếu. | Dữ liệu học sinh hiển thị đầy đủ, chính xác; hỗ trợ Ban Giám Hiệu theo dõi sát sao chất lượng giáo dục. | JUnit / MockMvc |
| **TC-M10-06** | Báo cáo phổ điểm khảo thí & Phân tích chất lượng giáo dục | P-BGH | Mở tab Báo cáo khảo thí, xem biểu đồ phổ điểm các môn Toán, Văn, Anh giữa kỳ 1. | Biểu đồ tính toán đúng điểm trung bình toàn khối, tỷ lệ Giỏi, Khá, Trung bình, Yếu theo quy chế mới. | Vitest / Component |
| **TC-M10-07** | Thông báo nội bộ học sinh (Xem, Lọc, Đánh dấu đã đọc) | P-STUDENT | Học sinh xem thông báo gửi từ thầy cô giáo, bấm đánh dấu đã đọc hoặc đánh dấu tất cả đã đọc. | Trạng thái `is_read` chuyển thành 1; số lượng thông báo chưa đọc trên chuông thông báo giảm tương ứng. | Vitest / MockMvc |
| **TC-M10-08** | Gửi email thông báo tự động qua Mailpit khi đổi trạng thái | Hệ thống | Khi đơn xin phép vắng học được duyệt, hệ thống kích hoạt gửi email thông báo cho phụ huynh qua Mailpit. | Hòm thư Mailpit nhận được email thông báo định dạng HTML đẹp mắt, đầy đủ nội dung kết quả duyệt đơn. | JUnit / Mailpit Test |
| **TC-M10-09** | Thống kê số lượt truy cập website thời gian thực (Site Stats Hit) | P-GUEST | Người dùng mở trang chủ; backend ghi nhận sự kiện tăng hit counter. | Bộ đếm `total_visits` và `today` trong `site_statistics` tăng chính xác +1; chống spam bằng session rate limit. | JUnit / MockMvc |
| **TC-M10-10** | Bảng điều khiển Thống kê kỹ thuật hệ thống (Admin Stats) | P-ADMIN | Admin xem tổng số người dùng theo vai trò, số bài viết, số danh mục, số ảnh trong thư viện. | Thống kê số liệu kỹ thuật chính xác phục vụ công tác quản trị và bảo trì hệ thống. | JUnit / MockMvc |
| **TC-M10-11** | Bảng điều khiển Nhật ký kiểm toán toàn hệ thống (Audit Logs UI) | P-ADMIN, P-BGH | Xem toàn bộ nhật ký thay đổi dữ liệu trọng yếu: sửa điểm, duyệt đơn, đổi vai trò người dùng. | Hiển thị chi tiết: Thời điểm, người thực hiện, vai trò, thao tác, dữ liệu trước và sau khi thay đổi, IP. | JUnit / MockMvc |
| **TC-M10-12** | Hồ sơ cá nhân Hiệu trưởng & Cập nhật thông tin BGH | P-BGH | Hiệu trưởng xem và cập nhật số điện thoại, email liên hệ công vụ trong hồ sơ cá nhân. | Thông tin được cập nhật an toàn; đồng bộ hiển thị trên trang Giới thiệu Ban Giám Hiệu. | Vitest / MockMvc |

---

### MODULE M11: TRÍ TUỆ NHÂN TẠO RAG & TRỢ LÝ NHÀ TRƯỜNG (11 CA KIỂM THỬ)

| Mã Kiểm Thử | Tên Ca Kiểm Thử | Tác Nhân | Kịch Bản & Thao Tác Chi Tiết | Kết Quả Mong Đợi (Acceptance Criteria) | Công Cụ Kiểm Thử |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-M11-01** | Ingestion Pipeline: Nạp file PDF và chia đoạn (Chunking) | AI Worker | Nạp tài liệu "Quy chế đánh giá học sinh 2026.pdf", trích xuất văn bản, chia đoạn theo Tokenizer MiniLM. | Tạo ra các chunk có độ dài tối đa 128 tokens; mỗi chunk gắn metadata: Document ID, Version, Scope. | pytest / Ingestion |
| **TC-M11-02** | Từ chối tài liệu scan chất lượng kém chưa qua OCR | AI Worker | Nạp file PDF dạng ảnh scan mờ không có text layer. | Pipeline phát hiện text rỗng, đánh dấu trạng thái `REJECTED_NEEDS_OCR`, không đưa vào vector index. | pytest / Ingestion |
| **TC-M11-03** | Lập chỉ mục Hybrid Search (pgvector L2 + Full-Text RRF) | AI Worker | Lưu embedding 384 chiều vào cột `embedding vector(384)` và lập chỉ mục HNSW; kết hợp RRF ranking. | Tìm kiếm ngữ nghĩa và từ khóa trả về top 5 đoạn trích phù hợp nhất với điểm tương đồng cao. | pytest / pgvector |
| **TC-M11-04** | Luồng RAG 2 lớp: Java thẩm định quyền trước khi gửi LLM | P-STUDENT | Học sinh hỏi: "Quy trình chuyển trường cần giấy tờ gì?". Java truy xuất candidate chunks và kiểm tra quyền. | Java lọc bỏ các chunk thuộc phạm vi tài liệu nội bộ BGH; chỉ gửi các chunk hợp lệ sang LLM prompt. | JUnit / Python API |
| **TC-M11-05** | Sinh câu trả lời có cấu trúc và dẫn nguồn phiên bản | Python AI | LLM sinh câu trả lời kèm citation JSON: `[{"source_id": "DOC-01", "version": "v1.2", "title": "..."}]`. | Câu trả lời chính xác, trích dẫn đúng số hiệu văn bản; không xuất hiện hiện tượng bịa nguồn (hallucination). | pytest / Responses API |
| **TC-M11-06** | **Chặn nguồn tài liệu bị thu hồi ngay trong lúc xử lý (Mid-Request)** | P-BGH | Tài liệu bị Hiệu trưởng thu hồi đúng thời điểm LLM đang sinh câu trả lời; Java re-validate trước khi trả frontend. | **Java phát hiện nguồn đã bị thu hồi (`REVOKED`), lập tức chặn câu trả lời** và thông báo: "Tài liệu tham chiếu đã hết hiệu lực". | JUnit / Integration |
| **TC-M11-07** | Xử lý minh bạch khi câu hỏi không có đủ nguồn thông tin | P-GUEST | Người dùng hỏi một câu hỏi không có trong kho dữ liệu trường (VD: "Điểm chuẩn đại học năm 2030"). | Trợ lý từ chối lịch sự: "Xin lỗi, hệ thống không tìm thấy tài liệu chính thức quy định về vấn đề này". | pytest / Eval Set |
| **TC-M11-08** | Hỏi đáp dữ liệu cá nhân sử dụng Java Template (Không qua RAG) | P-STUDENT | Học sinh hỏi: "Học kỳ này em có bao nhiêu điểm 10 môn Toán?". | Hệ thống nhận diện ý định dữ liệu cá nhân, chuyển sang gọi API Java an toàn và trả kết quả theo mẫu bảo mật. | Playwright E2E |
| **TC-M11-09** | Đánh giá bộ 240 câu hỏi RAG chuẩn hóa (Chỉ tiêu thực nghiệm) | AI Researcher | Chạy đánh giá trên bộ 240 câu hỏi chia 6 nhóm với mô hình snapshot `gpt-4.1-mini-2025-04-14`. | Báo cáo chỉ tiêu thực nghiệm: Answer Correctness (mục tiêu >= 85%), Citation Support (mục tiêu >= 90%). | pytest / RAG Benchmark |
| **TC-M11-10** | Giao diện Trợ lý AI Hỏi đáp, Tóm tắt tài liệu & Soạn nháp | P-GUEST, P-GVBM | Sử dụng giao diện chatbot trên cổng thông tin để hỏi đáp và yêu cầu tóm tắt văn bản quy chế. | Giao diện hiển thị trực quan, có danh sách nguồn trích dẫn bấm vào xem được tài liệu gốc. | Vitest / Component |
| **TC-M11-11** | Giao diện Trợ lý AI Hỏi đáp, Tóm tắt tài liệu & Soạn nháp tin tức | P-GUEST, P-GVBM | Người dùng mở thanh Trợ lý AI trên Cổng thông tin, nhập yêu cầu hỏi đáp hoặc tóm tắt quy chế tuyển sinh. | Giao diện hiển thị phản hồi dạng stream/card rõ ràng, hiển thị danh sách trích dẫn nguồn có thể nhấp để mở tài liệu đối soát; không bị vỡ layout trên mobile. | Vitest / Component |

---

### MODULE M12: NGHIÊN CỨU NESTED LEARNING ĐA NHỊP (10 CA KIỂM THỬ)

| Mã Kiểm Thử | Tên Ca Kiểm Thử | Tác Nhân | Kịch Bản & Thao Tác Chi Tiết | Kết Quả Mong Đợi (Acceptance Criteria) | Công Cụ Kiểm Thử |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-M12-01** | Kiểm tra Cấu trúc 3 MLP độc lập (384 -> 128 -> ReLU -> 8) | AI Researcher | Khởi tạo mô hình định tuyến với 3 khối MLP riêng biệt; kiểm tra số lượng tham số và tensor output shape. | Mỗi khối nhận vector 384-dim, trả về logits 8-dim; tổng hợp bằng trung bình cộng xác suất (Ensemble 1/3). | pytest / PyTorch |
| **TC-M12-02** | Cơ chế học đa nhịp cập nhật tham số sau 1, 4, 8 minibatches | AI Researcher | Huấn luyện với dòng dữ liệu batch=8; kiểm tra bước optimizer step của khối Nhanh (1), Trung bình (4), Chậm (8). | Khối 1 cập nhật sau mỗi batch; Khối 2 tích lũy buffer cập nhật sau mỗi 4 batch; Khối 3 cập nhật sau mỗi 8 batch. | pytest / PyTorch |
| **TC-M12-03** | Khả năng Serialization Checkpoint (Lưu đủ buffer & optimizer) | AI Researcher | Lưu checkpoint sau 5 batch; tải lại checkpoint trên một process mới và tiếp tục huấn luyện. | Checkpoint chứa đầy đủ trọng số model, pending buffer của các khối, step counters và AdamW optimizer states. | pytest / PyTorch |
| **TC-M12-04** | Đảm bảo tính toàn vẹn của tập phân chia Grouped Split | AI Researcher | Kiểm tra 1.200 mẫu định tuyến (8 ý định x 30 tình huống x 5 cách diễn đạt) chia train/val/test (60/20/20). | Toàn bộ 5 cách diễn đạt của cùng 1 tình huống nằm chung trong 1 tập; tuyệt đối không rò rỉ dữ liệu giữa train và test. | pytest / Data Audit |
| **TC-M12-05** | Thực nghiệm huấn luyện 3 giai đoạn với 3 Seeds (42, 43, 44) | AI Researcher | Chạy thực nghiệm qua 3 giai đoạn: Khởi tạo (4 ý định), Đợt 1 (+2 ý định), Đợt 2 (+2 ý định còn lại). | Chạy đầy đủ 3 seeds; ghi nhận chính xác Macro-F1 (mục tiêu >= 0.80), New Class Accuracy, Old Class Accuracy và Forgetting. | pytest / Experiment Script |
| **TC-M12-06** | Đánh giá so sánh 7 cấu hình đối chứng (Baselines & Ablation) | AI Researcher | Chạy đối chứng: MLP cố định, 1 nhịp, Replay, MLP 384->384->8, Đồng nhịp 1/1/1, Đa nhịp 1/4/8, Bỏ khối chậm. | Xuất bảng số liệu so sánh trung thực, đồ thị diễn biến mức độ quên (forgetting curves); không ép mô hình phải thắng baseline. | pytest / Benchmark |
| **TC-M12-07** | Cơ chế Từ chối câu hỏi Ngoài phạm vi (OOD Rejection) | AI Researcher | Đánh giá 120 câu hỏi OOD; chọn ngưỡng tin cậy trên tập Validation và khóa ngưỡng trước khi đo trên tập Test. | Báo cáo tỷ lệ Precision và Recall từ chối OOD thực tế; không tự bịa đặt tỷ lệ từ chối hoàn hảo 100%. | pytest / Eval |
| **TC-M12-08** | Tiếp nhận phản hồi đã duyệt vào tập huấn luyện liên tục | P-GIAOVU | Cán bộ chỉnh sửa nhãn gợi ý sai của AI và bấm duyệt phản hồi; worker nhận nhãn mới đưa vào buffer học tiếp. | Dữ liệu phản hồi được version hóa; mô hình cập nhật nhãn mới mà không làm suy giảm đột ngột các nhãn cũ. | pytest / API Test |
| **TC-M12-09** | Định tuyến yêu cầu đến đúng bộ phận và gợi ý mở biểu mẫu | P-GUEST | Nhập câu hỏi: "Tôi muốn xin chuyển trường cho con gái vào lớp 10". | Mô hình định tuyến đúng ý định "Văn phòng, thủ tục" hoặc "Giáo vụ"; tự động gợi ý nút mở biểu mẫu thủ tục hành chính. | pytest / FastApi Test |
| **TC-M12-10** | Quản lý phiên bản Dataset, Model Checkpoint & Rollback | AI Researcher | Kiểm tra chức năng quay lui (Rollback) về checkpoint phiên bản trước khi mô hình mới bị suy giảm chất lượng. | Khôi phục mô hình phiên bản cũ thành công; hệ thống tiếp tục hoạt động ổn định với checkpoint ổn định. | pytest / Admin UI |

---

### MODULE M13: HỢP NHẤT TOÀN DIỆN, HIỆU NĂNG, TẢI & RELEASE (7 CA KIỂM THỬ)

| Mã Kiểm Thử | Tên Ca Kiểm Thử | Tác Nhân | Kịch Bản & Thao Tác Chi Tiết | Kết Quả Mong Đợi (Acceptance Criteria) | Công Cụ Kiểm Thử |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-M13-01** | Kiểm tra biên dịch TypeScript nghiêm ngặt (Zero TS Errors) | Frontend Team | Chạy lệnh kiểm tra kiểu `tsc --noEmit` trên toàn bộ mã nguồn frontend đã chuyển đổi. | Mã kết thúc 0; không có bất kỳ lỗi kiểu dữ liệu (`any` bừa bãi bị cấm trong các contract chính). | TypeScript Compiler |
| **TC-M13-02** | Loại bỏ hoàn toàn runtime Express & SQLite cũ | DevOps / QA | Kiểm tra toàn bộ codebase không còn phụ thuộc runtime `better-sqlite3` hay `node server/index.js`. | Hệ thống chạy hoàn toàn trên kiến trúc mục tiêu Java Spring Boot và Python FastAPI. | File Audit |
| **TC-M13-03** | Kiểm thử Tải Nghiệp vụ Java (50 Virtual Users đồng thời) | QA Team | Chạy kịch bản giả lập 50 người dùng đồng thời: Đăng nhập, xem tin tức, tra cứu điểm, điểm danh. | **Mục tiêu đạt được: Độ trễ p95 < 1.0 giây, tỷ lệ lỗi HTTP 5xx < 1.0%**; máy chủ CPU/RAM duy trì ổn định. | k6 / Locust |
| **TC-M13-04** | Kiểm thử Tải Dịch vụ AI (5 yêu cầu hỏi đáp RAG đồng thời) | QA Team | Giả lập 5 người dùng cùng gửi câu hỏi RAG phức tạp đến dịch vụ AI. | **Mục tiêu: Độ trễ p95 < 15.0 giây**, không xảy ra crash worker, trả lời đầy đủ kèm trích dẫn. | k6 / Locust |
| **TC-M13-05** | Kiểm thử Phục hồi Thảm họa Cơ sở dữ liệu (Database Disaster Recovery) | DevOps | Tạo bản backup PostgreSQL bằng `pg_dump`; giả lập xóa DB rỗng; thực hiện khôi phục từ file dump. | Cơ sở dữ liệu được phục hồi 100% dữ liệu nguyên vẹn; ứng dụng kết nối lại và hoạt động bình thường. | Shell / Postgres CLI |
| **TC-M13-06** | Diễn tập sự cố: AI Service sập, Nghiệp vụ Java vẫn hoạt động bình thường | QA Team | Giả lập dừng container Python AI (`docker stop ai-service`); người dùng thực hiện điểm danh và nhập điểm trên Java. | **Nghiệp vụ cốt lõi của trường hoạt động bình thường 100%**; chỉ riêng chức năng chatbot AI báo đang bảo trì. | Playwright / Chaos Test |
| **TC-M13-07** | Đóng gói sản phẩm nghiệm thu hoàn chỉnh & Khởi chạy demo | GVHD / Reviewer | Thực hiện triển khai từ đầu trên máy chủ Linux/Windows sạch theo đúng tài liệu hướng dẫn. | Ứng dụng khởi động thành công với `docker compose up`; seed đầy đủ tài khoản demo, dữ liệu mẫu và tài liệu RAG. | Acceptance Gate |

---

## 4. TỔNG HỢP ĐỐI SOÁT VÀ PHÂN ĐỊNH RẠCH RÒI TIÊU CHÍ NGHIỆM THU

### 4.1. Tổng số ca kiểm thử nghiệm thu chấp nhận
- **Tổng số ca kiểm thử chấp nhận được xác định:** **144 Ca kiểm thử** (`TC-M01-01` đến `TC-M13-07`), khớp 1-1 với 144 tính năng trong `FEATURE-MATRIX.md`.
- **Phân bổ theo Module:**
  - M01 (Hạ tầng, Monorepo, Shell): **7 ca** (`TC-M01-01` -> `TC-M01-07`)
  - M02 (Xác thực, Phân quyền, Phòng ban): **14 ca** (`TC-M02-01` -> `TC-M02-14`)
  - M03 (Học vụ, Năm học, Hồ sơ học sinh): **9 ca** (`TC-M03-01` -> `TC-M03-09`)
  - M04 (Chuyên cần, Điểm danh, Đơn xin phép): **8 ca** (`TC-M04-01` -> `TC-M04-08`)
  - M05 (Điểm số, Bảng điểm SMAS, Lịch trình & Kế hoạch): **11 ca** (`TC-M05-01` -> `TC-M05-11`)
  - M06 (Cổng thông tin công khai & CMS): **16 ca** (`TC-M06-01` -> `TC-M06-16`)
  - M07 (Thư viện số & Dịch vụ công một cửa): **9 ca** (`TC-M07-01` -> `TC-M07-09`)
  - M08 (Bài tập, Quiz, Cổng Giáo viên): **13 ca** (`TC-M08-01` -> `TC-M08-13`)
  - M09 (Đoàn Trường, Thi đua & Khen thưởng): **17 ca** (`TC-M09-01` -> `TC-M09-17`)
  - M10 (Thông báo, Báo cáo, Bàn làm việc BGH, Audit): **12 ca** (`TC-M10-01` -> `TC-M10-12`)
  - M11 (AI RAG & Trợ lý Nhà trường): **11 ca** (`TC-M11-01` -> `TC-M11-11`)
  - M12 (Nghiên cứu Nested Learning Đa nhịp): **10 ca** (`TC-M12-01` -> `TC-M12-10`)
  - M13 (Hợp nhất, Tải, Sao lưu & Release): **7 ca** (`TC-M13-01` -> `TC-M13-07`)

### 4.2. Ranh giới rạch ròi giữa Tiêu chuẩn An toàn và Chỉ tiêu Nghiên cứu Thực nghiệm
1. **Tiêu chuẩn An toàn & Nghiệp vụ Bắt buộc (Hard Security & Functional Gates):**
   - 100% ca kiểm thử phân quyền Scoped Grants và RBAC phải vượt qua.
   - 100% tài liệu bị thu hồi phải bị chặn ngay lập tức, không để lọt vào câu trả lời AI.
   - Nghiệp vụ trường học chạy trên Java Spring Boot không được phép phụ thuộc hay bị tê liệt khi dịch vụ AI gặp sự cố.
   - Toàn bộ 6 lỗ hổng bảo mật hồi quy phải được kiểm thử đóng chặt trước khi nghiệm thu.
2. **Chỉ tiêu Nghiên cứu Thực nghiệm (Empirical Research Reporting):**
   - Đồ án hướng tới các chỉ tiêu thực nghiệm: macro-F1 >= 0.80, độ đúng trả lời RAG >= 85%, độ tin cậy trích dẫn >= 90%.
   - Kết quả đo đạc thực tế của mô hình học đa nhịp Continuum Memory System (CMS) rút gọn được báo cáo khoa học, khách quan; không ép buộc mô hình phải vượt trội hơn mọi baseline trong mọi kịch bản nếu dữ liệu thực nghiệm cho thấy kết quả khác biệt.
