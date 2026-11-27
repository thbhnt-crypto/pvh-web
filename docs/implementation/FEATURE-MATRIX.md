# BẢNG MA TRẬN TÍNH NĂNG TOÀN DIỆN (FEATURE MATRIX)

> Cập nhật native 12/11/2026: [Chỉ mục 144 yêu cầu](../coordination/2026-11-12/C-CURRENT-REQUIREMENTS.csv), [bàn giao web](../handover/WEB-BAN-GIAO-2026-11-12.md). Đây là ma trận yêu cầu, không phải chứng nhận nghiệm thu; nghiên cứu chờ duyệt dữ liệu. Codex làm trực tiếp, runtime hiện hành không Docker/Redis.
## DỰ ÁN: HỆ SINH THÁI WEBSITE THPT PHAN VĂN HỚN TÍCH HỢP AI & NESTED LEARNING
**Mã tài liệu:** `docs/implementation/FEATURE-MATRIX.md`  
**Giai đoạn:** M00 — Khảo sát, Đặc tả yêu cầu, Ma trận tính năng & Thiết kế kiểm thử  
**Người thực hiện:** Worker B (AGY-B)  
**Căn cứ pháp lý & Kỹ thuật chính thức trong Repository:**
- Văn bản kế hoạch gốc có thẩm quyền cao nhất trong repository: [`Ke_hoach_Website_THPT_Phan_Van_Hon_AI_10_tuan.docx`](file:///D:/đồ%20án%20chuyên%20ngành/Ke_hoach_Website_THPT_Phan_Van_Hon_AI_10_tuan.docx)
- Lộ trình thực hiện 10 tuần: [`docs/ROADMAP.md`](file:///D:/đồ%20án%20chuyên%20ngành/docs/ROADMAP.md)
- Ngữ cảnh hỗ trợ do điều phối viên cung cấp (External Context): `ORIGINAL-PLAN.txt` và `APPROVED-BRIEF.md` (chỉ đóng vai trò tài liệu tham chiếu bối cảnh, không phải tệp gốc của repository)
- Mã nguồn thực tế giải nén từ ZIP: `src/`, `server/`, `teacher-dashboard.html`, `public/`.

---

## 1. NGUYÊN TẮC THIẾT KẾ VÀ ĐỊNH NGHĨA TRẠNG THÁI

1. **Bảo tồn toàn vẹn mọi năng lực (Full Capability Retention):** Ma trận bao quát toàn bộ yêu cầu trong Kế hoạch gốc DOCX VÀ toàn bộ tính năng nghiệp vụ đã được xây dựng trong mã nguồn ZIP (kể cả các phân hệ mở rộng như Đoàn Trường, Bàn làm việc Hiệu trưởng KPI, Sổ nhận xét học sinh, Giao bài tập & chấm điểm, Live Quiz mã PIN, Vòng quay may mắn, Bảng vàng danh hiệu).
2. **Quy chuẩn kiến trúc đích (Fixed Target Architecture):**
   - **Backend nghiệp vụ:** Java 21, Spring Boot 4.1.1, Maven Wrapper, Spring Security, Spring Data JPA, Bean Validation, Flyway. Toàn bộ API gọi qua prefix `/api/v1/`.
   - **Frontend:** React 19, Vite 8, TypeScript, Ant Design, React Router, TanStack Query, React Hook Form. Không gọi trực tiếp `http://localhost:5000`.
   - **Xác thực & Bảo mật phiên:** Chuyển đổi sang Cookie `HttpOnly`, `Secure`, `SameSite` kết hợp Token chống CSRF. *Lưu ý kỹ thuật chính xác:* Cơ chế hiện tại dùng JWT lưu trong `localStorage` gửi qua header `Authorization: Bearer <token>` có rủi ro lộ token nếu bị tấn công XSS; việc bổ sung CSRF là yêu cầu di chuyển bắt buộc cho kiến trúc phiên dựa trên Cookie mới (do trình duyệt tự động đính kèm cookie), không phải bằng chứng lỗi CSRF của lược đồ header cũ.
   - **Phân quyền đa tầng (RBAC & Scoped Grants):** Phân định rạch ròi giữa quyền quản trị kỹ thuật (Technical Admin) và quyền đọc hồ sơ học vụ nhạy cảm. Phân quyền truy cập dữ liệu theo phạm vi: Trường, Phòng ban, Tổ bộ môn, Khối, Lớp, Môn học, Con đã xác minh.
   - **Tính toàn vẹn dữ liệu:** Loại bỏ triệt để các cơ chế giả lập thành công (fake-success fallbacks). Hiển thị lỗi trung thực khi máy chủ không phản hồi.
   - **Hợp nhất ứng dụng giáo viên:** Hợp nhất mã nguồn độc lập `teacher-dashboard.html` vào Cổng Giáo viên (`TeacherPortal`) chính thức được bảo vệ bởi phiên đăng nhập, không duy trì ứng dụng riêng lẻ không kiểm soát bảo mật.
   - **Đặc tả hiển thị bảng điểm kiểu SMAS:** Hệ thống hiển thị bảng điểm tổng hợp định dạng SMAS phục vụ mục đích minh họa nghiệp vụ nhà trường (demo behavior), không cấu thành cam kết hay tuyên bố pháp lý về học bạ chính thức theo quy chế Bộ GD&ĐT.
   - **Phân hệ AI & Nghiên cứu:** Python 3.12, FastAPI, PyTorch, Sentence Transformers (`paraphrase-multilingual-MiniLM-L12-v2`), Scikit-learn. Kiến trúc RAG 2 lớp thẩm định nguồn (Java Authorize Candidates -> LLM Generate -> Java Revalidate Source). Mô-đun học đa nhịp Continuum Memory System (CMS) rút gọn gồm 3 MLP độc lập cập nhật theo nhịp 1/4/8 minibatch.

### Định nghĩa chính xác các trạng thái mã nguồn (Status Definitions):
- **Real:** Tính năng đã có giao diện người dùng, có API backend Express tương ứng và thực hiện thao tác đọc/ghi vào cơ sở dữ liệu SQLite `school.db`.
- **Mock:** Tính năng trên giao diện gọi dữ liệu tĩnh từ `src/data/mockData.js`, `academicAffairsData.js` hoặc giả lập trễ bằng `setTimeout`.
- **Fake-success:** Giao diện có nút thao tác, khi gọi API thất bại hoặc máy chủ ngoại tuyến thì tự sinh mã giả (ví dụ: `HS-XXXXXX`) hoặc hiển thị thông báo thành công dù dữ liệu không được ghi nhận trên máy chủ.
- **Local-only (Bộ nhớ tạm React):** Tính năng chỉ thao tác trên bộ nhớ trạng thái React component (`useState`), **mất toàn bộ dữ liệu ngay khi tải lại trang (`F5`)**.
- **Client-storage (Lưu trữ trình duyệt):** Dữ liệu được lưu trữ trong `localStorage` trình duyệt client, **vẫn tồn tại sau khi tải lại trang (`F5`) nhưng KHÔNG phải là dữ liệu lưu trữ máy chủ có thẩm quyền và không được chia sẻ giữa các người dùng/thiết bị khác nhau**.
- **Absent:** Tính năng có trong văn bản Kế hoạch gốc DOCX nhưng chưa có mã nguồn hiện thực trong thư mục dự án.

---

## 2. PHÂN BỔ TRÁCH NHIỆM MODULE (M01 - M13) THEO BRIEF ĐÃ PHÊ DUYỆT

Sắp xếp và chuẩn hóa quyền sở hữu phân hệ tuân thủ chính xác theo định hướng của Điều phối viên:
- **M01:** Monorepo, cấu hình hạ tầng Docker Compose, PostgreSQL 17 + pgvector, Redis, MinIO, Nginx gateway, Flyway migration nền tảng, typed frontend shell, shared upload/audit/outbox.
- **M02:** Xác thực, tài khoản người dùng, **Phòng ban & Tổ chức (`departments`, `department_members`)**, vai trò cán bộ và phạm vi phân quyền (`user_role_scopes`), giao diện quản trị tài khoản Admin.
- **M03:** Năm học, học kỳ, khối lớp, danh mục môn học, phân công giảng dạy, hồ sơ học sinh, nhập xuất CSV có nhật ký, xác minh liên kết Phụ huynh - Học sinh; giao diện Giáo vụ (School-affairs UI).
- **M04:** Chuyên cần theo ngày và buổi, đơn xin phép vắng/trễ học trực tuyến, quy trình phê duyệt, khóa sổ, lý do chỉnh sửa, kiểm soát cập nhật cạnh tranh (Optimistic Locking) và giao diện các vai trò.
- **M05:** Điểm số, công bố điểm, quy trình phê duyệt sửa điểm; bảng điểm kiểu SMAS và tra cứu điểm cá nhân có xác thực; **Toàn bộ Lịch trình & Kế hoạch thời gian: Lịch báo giảng (teaching schedules), Kế hoạch bài dạy (lesson plans), Lịch coi thi (exam/proctor schedules), Thời khóa biểu lớp học, Lịch công tác BGH** (hiển thị tái sử dụng tại Cổng Giáo viên và Bàn làm việc BGH).
- **M06:** Cổng thông tin công khai, quản lý nội dung (CMS), truyền thông, tìm kiếm, liên hệ, sơ đồ sitemap; quy trình duyệt bài viết, lên lịch xuất bản tự động múi giờ `Asia/Ho_Chi_Minh`, thu hồi bài viết và giao diện BGH CMS.
- **M07:** Thư viện số (danh mục tài liệu, phân quyền đọc/tải, đăng ký mượn sách); Dịch vụ công một cửa trực tuyến (nộp hồ sơ, tra cứu tiến độ bằng mã bí mật), tiếp nhận và xử lý yêu cầu/phản ánh, lịch tiếp công dân định kỳ.
- **M08:** Học tập trực tuyến LMS: Giao bài tập về nhà, nộp bài, chấm điểm & nhận xét; Ngân hàng câu hỏi trắc nghiệm SGK 12, tự luyện thi; Đấu trường Live Quiz trực tiếp (REST polling với mã PIN), kết quả thi đấu; Vòng quay may mắn (Lucky Wheel) dựa trên danh sách lớp; Sổ nhận xét học sinh của GVCN; Hợp nhất an toàn ứng dụng `teacher-dashboard.html`.
- **M09:** **Phân hệ Quản lý Đoàn Trường & Thi đua Khen thưởng:** Đoàn viên, Chi đoàn 30 lớp, kế hoạch hoạt động thanh niên & duyệt 2 cấp, điểm danh hoạt động, sổ điểm thi đua tuần/tháng & nhật ký cộng trừ điểm, tin tức/video Đoàn; **Hệ thống Khen thưởng & Vinh danh: Bục vinh danh thi đua (Podium Top 3), Bảng vàng danh hiệu (4 bước bình xét), Bảng thành tích nhà trường** (dữ liệu thuộc M09, hiển thị tái sử dụng tại Cổng Giáo viên và Bàn làm việc BGH).
- **M10:** Thông báo nội bộ & dịch vụ gửi Email (Mailpit/SMTP), Bàn làm việc Hiệu trưởng tổng hợp KPI toàn trường, theo dõi giám sát giáo viên và học sinh, thống kê lượt truy cập thời gian thực (Site stats hit counter), Bảng điều khiển kiểm toán hệ thống (Audit Logs UI).
- **M11:** Dịch vụ AI Ingestion & RAG: Nạp tài liệu (PDF text/DOCX/HTML), lọc văn bản scan chưa OCR, chia đoạn theo tokenizer, hybrid search pgvector + full-text RRF, quy trình RAG 2 lớp thẩm định nguồn (Java Authorize -> LLM Generate -> Java Revalidate), chặn nguồn thu hồi tức thời, FAQ có duyệt, giao diện hỏi đáp có dẫn nguồn.
- **M12:** Dịch vụ Nghiên cứu Nested Learning: Định tuyến 8 nhóm ý định phòng ban, trích xuất đặc trưng MiniLM 384-dim cố định, mô-đun học đa nhịp 3 MLP độc lập cập nhật nhịp 1/4/8 minibatch, bộ dữ liệu 1.200 mẫu có nhãn + 120 OOD grouped split, 3 giai đoạn học, 7 cấu hình đối chứng, 3 random seeds (42, 43, 44), đo lường mức độ quên (Forgetting metric), tiếp nhận phản hồi có duyệt, quản trị checkpoint và khả năng phục hồi rollback.
- **M13:** Kiểm thử tích hợp toàn diện, hoàn tất chuyển đổi TypeScript, loại bỏ runtime Express/SQLite cũ, kiểm thử tải nghiệp vụ Java (50 VU, p95 < 1s, lỗi < 1%), kiểm thử tải AI (5 VU, p95 < 15s), diễn tập phục hồi thảm họa sao lưu PostgreSQL/MinIO, đóng gói phát hành Docker Compose.

---

## 3. DANH MỤC MA TRẬN TÍNH NĂNG CHI TIẾT (EXHAUSTIVE FEATURE MATRIX - 144 TÍNH NĂNG)

### BẢNG 1: NỀN TẢNG HẠ TẦNG, MONOREPO & SHELL CHUNG (MODULE M01 - 7 TÍNH NĂNG)

| Mã Tính Năng | Tên Tính Năng Chi Tiết | Vị Trí Mã Nguồn Hiện Tại (ZIP) | UI / Route / Actions / API Hiện Tại | Trạng Thái Hiện Tại | Module Đích | Vai Trò & Phạm Vi Dữ Liệu | Mã Kiểm Thử Chấp Nhận |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| **FEAT-M01-01** | Cấu trúc Monorepo & Khởi chạy Docker Compose | `package.json`, `server/`, `src/` | N/A (chạy npm riêng rẽ 2 cổng 5000 và 5173) | Mock / Cần chuẩn hóa | **M01** | DevOps / System Admin | `TC-M01-01` |
| **FEAT-M01-02** | Khởi tạo PostgreSQL 17 + pgvector & Flyway Migrations | `server/db.js` (dùng `better-sqlite3`) | Khởi tạo `school.db` cục bộ khi start server | Mock (SQLite) | **M01** | System Admin (DBA) | `TC-M01-02` |
| **FEAT-M01-03** | Khởi tạo Redis (Namespace phiên Java & Queue RQ Python) | Không có trong mã nguồn | N/A | Absent | **M01** | System Backend | `TC-M01-03` |
| **FEAT-M01-04** | Lưu trữ File MinIO (S3 compatible) & Dịch vụ Mailpit | Không có trong mã nguồn | Link CDN ngoài Unsplash / Shieldix | Absent | **M01** | Authenticated / Public | `TC-M01-04` |
| **FEAT-M01-05** | Cấu hình Nginx Reverse Gateway định tuyến Same-Origin | `vite.config.js` | Gọi trực tiếp cổng chéo `localhost:5000` | Mock / Thiếu Nginx | **M01** | All Users | `TC-M01-05` |
| **FEAT-M01-06** | Khung Giao diện Tiêu chuẩn (Frontend Shell, AntD, Typography) | `src/App.jsx`, `src/index.css` | Giao diện Tailwind CSS v4, chưa cấu hình AntD | Cần chuyển đổi AntD | **M01** | All Users | `TC-M01-06` |
| **FEAT-M01-07** | Bảng Transactional Outbox Event & Shared Audit Nền tảng | `server/db.js` (chỉ có `youth_audit_logs`) | Chưa có outbox dùng chung cho transaction | Mock bộ phận | **M01** | System Audit / BGH | `TC-M01-07` |

---

### BẢNG 2: XÁC THỰC, TÀI KHOẢN, PHÒNG BAN & PHÂN QUYỀN RBAC/SCOPES (MODULE M02 - 14 TÍNH NĂNG)

| Mã Tính Năng | Tên Tính Năng Chi Tiết | Vị Trí Mã Nguồn Hiện Tại (ZIP) | UI / Route / Actions / API Hiện Tại | Trạng Thái Hiện Tại | Module Đích | Vai Trò & Phạm Vi Dữ Liệu | Mã Kiểm Thử Chấp Nhận |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| **FEAT-M02-01** | Đăng nhập hệ thống (Username/Email + Password) | `src/components/LoginPage.jsx`, `server/index.js:22` | `POST /api/auth/login` -> Trả JWT token | Real (Lưu localStorage) | **M02** | Khách, Toàn bộ người dùng | `TC-M02-01` |
| **FEAT-M02-02** | Phiên làm việc an toàn (HttpOnly Cookie, Token chống CSRF) | `server/middleware/auth.js` | Đang đọc header `Authorization: Bearer` | Cần di chuyển sang Cookie | **M02** | Toàn bộ phiên đăng nhập | `TC-M02-02` |
| **FEAT-M02-03** | Lấy thông tin tài khoản hiện tại (`/auth/me`) | `server/index.js:82`, `src/context/AuthContext.jsx` | `GET /api/auth/me` | Real | **M02** | Authenticated User | `TC-M02-03` |
| **FEAT-M02-04** | Đổi mật khẩu cá nhân có xác thực mật khẩu hiện tại | `src/components/ChangePasswordModal.jsx`, `server/index.js:99` | `POST /api/auth/change-password` | Real | **M02** | Authenticated User | `TC-M02-04` |
| **FEAT-M02-05** | Đăng xuất an toàn & Hủy phiên làm việc phía máy chủ | `src/context/AuthContext.jsx`, `src/components/Navigation.jsx` | Xóa `token` trong client `localStorage` | Cần Server-side Revoke | **M02** | Authenticated User | `TC-M02-05` |
| **FEAT-M02-06** | Đăng ký tài khoản công khai & Xác minh mã qua Email | Chưa có trong giao diện và Express backend | `ORIGINAL-PLAN.txt:37, 171` | Absent (có trong plan) | **M02** | Khách vãng lai, Phụ huynh | `TC-M02-06` |
| **FEAT-M02-07** | Quên mật khẩu & Gửi link đặt lại qua Email | Chưa có trong giao diện và Express backend | `ORIGINAL-PLAN.txt:37` | Absent (có trong plan) | **M02** | Khách, Toàn bộ người dùng | `TC-M02-07` |
| **FEAT-M02-08** | Quản lý danh sách tài khoản người dùng hệ thống (Admin) | `src/components/AdminDashboard.jsx:83`, `server/index.js:184` | `GET /api/admin/users` | Real | **M02** | Admin (Kỹ thuật), Hiệu trưởng | `TC-M02-08` |
| **FEAT-M02-09** | Tạo mới tài khoản cán bộ, giáo viên, học sinh | `src/components/AdminDashboard.jsx:40`, `server/index.js:195` | `POST /api/admin/users` | Real | **M02** | System Admin Only | `TC-M02-09` |
| **FEAT-M02-10** | Cập nhật vai trò (Role) & Phạm vi công việc của người dùng | `src/components/AdminDashboard.jsx`, `server/index.js:236` | `PUT /api/admin/users/:id/role` | Real | **M02** | System Admin Only | `TC-M02-10` |
| **FEAT-M02-11** | Đặt lại mật khẩu người dùng (Admin Password Reset) | `src/components/AdminDashboard.jsx`, `server/index.js:268` | `PUT /api/admin/users/:id/reset-password` | Real | **M02** | System Admin Only | `TC-M02-11` |
| **FEAT-M02-12** | Xóa tài khoản người dùng (chặn tự xóa chính tài khoản admin) | `src/components/AdminDashboard.jsx`, `server/index.js:286` | `DELETE /api/admin/users/:id` | Real | **M02** | System Admin Only | `TC-M02-12` |
| **FEAT-M02-13** | Cơ chế phân quyền Scoped Grants (Trường, Tổ, Lớp, Môn, Con) | Chưa có cơ chế scope chi tiết trong Express | Express chỉ check role mảng tĩnh | Mock / Thiếu Scopes | **M02** | Toàn bộ Cán bộ / Giáo viên | `TC-M02-13` |
| **FEAT-M02-14** | Quản lý Phòng ban & Tổ chuyên môn (`departments`, `members`) | `src/components/SubPages.jsx`, `AcademicAffairsPortal.jsx:48` | `mockDepartmentProgress`, danh sách tĩnh | Mock | **M02** | Ban Giám Hiệu, Giáo vụ, Admin | `TC-M02-14` |

---

### BẢNG 3: HỌC VỤ, NĂM HỌC, KHỐI LỚP & HỒ SƠ HỌC SINH (MODULE M03 - 9 TÍNH NĂNG)

| Mã Tính Năng | Tên Tính Năng Chi Tiết | Vị Trí Mã Nguồn Hiện Tại (ZIP) | UI / Route / Actions / API Hiện Tại | Trạng Thái Hiện Tại | Module Đích | Vai Trò & Phạm Vi Dữ Liệu | Mã Kiểm Thử Chấp Nhận |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| **FEAT-M03-01** | Quản lý Năm học & Học kỳ hoạt động (`academic_years`, `terms`) | `src/components/AcademicAffairsPortal.jsx` | Chọn năm học tĩnh `2026 - 2027` trên top bar | Mock | **M03** | Giáo vụ, Ban Giám Hiệu | `TC-M03-01` |
| **FEAT-M03-02** | Quản lý Khối lớp & Danh mục lớp học (`classes`) | `src/components/AcademicAffairsPortal.jsx:85`, `TeacherPortal.jsx:80` | `mockClasses`, State nội bộ `classesList` | Mock | **M03** | Giáo vụ, Ban Giám Hiệu | `TC-M03-02` |
| **FEAT-M03-03** | Quản lý Danh mục Môn học (`subjects`) theo chương trình GDPT | `src/components/AcademicAffairsPortal.jsx:48` | `initialSubjects` (danh sách môn học tĩnh) | Mock | **M03** | Giáo vụ, Tổ trưởng chuyên môn | `TC-M03-03` |
| **FEAT-M03-04** | Phân công Giảng dạy (GVCN & GV bộ môn theo môn/lớp) | `src/components/AcademicAffairsPortal.jsx:47`, `TeacherPortal.jsx:60` | Phân vai GVCN / Lớp bộ môn trên UI | Mock | **M03** | Giáo vụ, Hiệu trưởng | `TC-M03-04` |
| **FEAT-M03-05** | Quản lý Hồ sơ học sinh (Thêm, Sửa, Xóa, Tra cứu chi tiết) | `src/components/AcademicAffairsPortal.jsx:84-150` | `initialStudents`, State nội bộ `students` | Local-only (React state) | **M03** | Giáo vụ, Giám thị, GVCN | `TC-M03-05` |
| **FEAT-M03-06** | Nhập danh sách học sinh từ file CSV có kiểm tra lỗi & ghi log | `src/components/AcademicAffairsPortal.jsx:38` | Nút bấm hiện thông báo giả lập chưa xử lý file | Mock / Nút giả | **M03** | Giáo vụ | `TC-M03-06` |
| **FEAT-M03-07** | Xuất danh sách học sinh ra file định dạng Excel/CSV | `src/components/AcademicAffairsPortal.jsx:23` | Nút Export Excel giả lập giao diện | Mock | **M03** | Giáo vụ, GVCN | `TC-M03-07` |
| **FEAT-M03-08** | Xác minh và thiết lập liên kết Phụ huynh - Học sinh | Chưa có trong Express schema và UI | `ORIGINAL-PLAN.txt:43, 171, 187` | Absent (có trong plan) | **M03** | Giáo vụ, Giám thị, Phụ huynh | `TC-M03-08` |
| **FEAT-M03-09** | Theo dõi Sĩ số và Biến động học sinh (chuyển đi/đến) | `src/components/AcademicAffairsPortal.jsx` | Thống kê số lượng học sinh theo trạng thái | Mock | **M03** | Giáo vụ, Ban Giám Hiệu | `TC-M03-09` |

---

### BẢNG 4: CHUYÊN CẦN, ĐIỂM DANH & ĐƠN XIN PHÉP (MODULE M04 - 8 TÍNH NĂNG)

| Mã Tính Năng | Tên Tính Năng Chi Tiết | Vị Trí Mã Nguồn Hiện Tại (ZIP) | UI / Route / Actions / API Hiện Tại | Trạng Thái Hiện Tại | Module Đích | Vai Trò & Phạm Vi Dữ Liệu | Mã Kiểm Thử Chấp Nhận |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| **FEAT-M04-01** | Điểm danh học sinh theo ngày và buổi (Sáng/Chiều) | `teacher-dashboard.html:120`, `TeacherPortal.jsx` | Tab "Điểm danh" trỏ về danh sách học sinh | Mock / Chưa hoàn thiện | **M04** | GVCN, Giáo viên đứng lớp, Giám thị | `TC-M04-01` |
| **FEAT-M04-02** | Ghi nhận trạng thái: Có mặt, Vắng có phép, Vắng không phép, Trễ | `ORIGINAL-PLAN.txt:46`, `server/db.js` | Chưa có bảng `attendance_records` trong SQLite | Absent / Cần xây mới | **M04** | GVCN, Giám thị | `TC-M04-02` |
| **FEAT-M04-03** | Khóa sổ điểm danh & Ràng buộc chống bản ghi trùng lặp | `ORIGINAL-PLAN.txt:174, 206` | Chưa có logic khóa sổ và unique constraint buổi | Absent | **M04** | GVCN, Giám thị, Giáo vụ | `TC-M04-03` |
| **FEAT-M04-04** | Nhật ký chỉnh sửa điểm danh có lý do & Optimistic Locking | `ORIGINAL-PLAN.txt:174, 207` | Chưa có bảng ghi vết `attendance_changes` | Absent | **M04** | Giám thị, GVCN (bắt buộc lý do) | `TC-M04-04` |
| **FEAT-M04-05** | Phụ huynh gửi đơn xin phép vắng học / trễ học trực tuyến | `src/components/AdminProceduresModal.jsx:68` | `POST /api/public/admin-request` (loại đơn vắng học) | Real một phần | **M04** | Phụ huynh đã xác minh | `TC-M04-05` |
| **FEAT-M04-06** | Quy trình tiếp nhận, phê duyệt hoặc từ chối đơn xin nghỉ học | `server/index.js:949` | `PUT /api/admin/admin-requests/:id` | Real | **M04** | GVCN, Giám thị | `TC-M04-06` |
| **FEAT-M04-07** | Học sinh và Phụ huynh theo dõi trạng thái đơn xin nghỉ | `src/components/AdminProceduresModal.jsx:85` | `GET /api/public/admin-requests?code=...` | Real (có fallback mock) | **M04** | Học sinh, Phụ huynh | `TC-M04-07` |
| **FEAT-M04-08** | Báo cáo chuyên cần theo lớp, khối và toàn trường | `src/components/AcademicAffairsPortal.jsx`, `PrincipalDashboard.jsx` | Thống kê số lượng chuyên cần giả lập | Mock | **M04** | Ban Giám Hiệu, Giám thị, GVCN | `TC-M04-08` |

---

### BẢNG 5: ĐIỂM SỐ, SỔ ĐIỂM SMAS & TOÀN BỘ LỊCH TRÌNH / KẾ HOẠCH (MODULE M05 - 11 TÍNH NĂNG)

| Mã Tính Năng | Tên Tính Năng Chi Tiết | Vị Trí Mã Nguồn Hiện Tại (ZIP) | UI / Route / Actions / API Hiện Tại | Trạng Thái Hiện Tại | Module Đích | Vai Trò & Phạm Vi Dữ Liệu | Mã Kiểm Thử Chấp Nhận |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| **FEAT-M05-01** | Bảng điểm điện tử kiểu SMAS (Minh họa nghiệp vụ demo) | `src/components/SmasGradeTable.jsx` | Hiển thị điểm miệng, 15p, 1 tiết, HK, ĐTB | Real giao diện | **M05** | Giáo viên, Học sinh, Phụ huynh | `TC-M05-01` |
| **FEAT-M05-02** | Giáo viên bộ môn xem bảng điểm lớp được phân công | `server/index.js:410`, `TeacherPortal.jsx` | `GET /api/teacher/grades?className=...` | **Lỗ hổng: Không kiểm tra scope lớp/môn** | **M05** | GVBM được phân công | `TC-M05-02` |
| **FEAT-M05-03** | Nhập & Cập nhật điểm kiểm tra (Miệng, 15p, 1 tiết, Thi) | `server/index.js:422` | `PUT /api/teacher/grades/:id` -> Tự tính ĐTB | Real (tính công thức cứng) | **M05** | GVBM được phân công | `TC-M05-03` |
| **FEAT-M05-04** | Quy trình đề xuất chỉnh sửa điểm sau khi đã công bố | `src/components/AcademicAffairsPortal.jsx:87` | `initialRequests` (danh sách duyệt sửa điểm) | Mock | **M05** | GVBM đề xuất, Giáo vụ/BGH duyệt | `TC-M05-04` |
| **FEAT-M05-05** | Tra cứu điểm cá nhân của Học sinh (Đã đăng nhập) | `server/index.js:765`, `StudentPortal.jsx:90` | `GET /api/student/grades` (xác thực token) | Real | **M05** | Học sinh chính chủ | `TC-M05-05` |
| **FEAT-M05-06** | **Hồi quy bảo mật: Chặn tra cứu điểm công khai không xác thực** | `server/index.js:857`, `PublicGradeLookupModal.jsx` | `GET /api/public/grades?code=...` | **Lỗ hổng: Rò rỉ thông tin cá nhân** | **M05** | **Yêu cầu: Đóng endpoint public lộ điểm** | `TC-M05-06` |
| **FEAT-M05-07** | Lịch báo giảng của Giáo viên (Thời khóa biểu giảng dạy) | `server/index.js:403`, `teacher-dashboard.html:295` | `GET /api/teacher/schedules`, 5 tiết mẫu | Real backend + Mock HTML | **M05** | GVBM (Tái sử dụng tại TeacherPortal) | `TC-M05-07` |
| **FEAT-M05-08** | Quản lý Kế hoạch bài dạy (Giáo án điện tử theo tuần) | `src/components/TeacherPortal.jsx:64` | Subtab `giao_an` hiển thị danh sách giáo án | Mock (Tái sử dụng tại TeacherPortal) | **M05** | Giáo viên, Tổ trưởng chuyên môn | `TC-M05-08` |
| **FEAT-M05-09** | Lịch phân công coi thi & Khảo thí giáo viên | `src/components/TeacherPortal.jsx:64`, `AcademicAffairsPortal.jsx:88` | Subtab `coi_thi`, `mockExamSchedules` | Mock (Tái sử dụng tại TeacherPortal) | **M05** | Giáo viên, Giáo vụ | `TC-M05-09` |
| **FEAT-M05-10** | Thời khóa biểu toàn trường theo lớp & tuần học | `src/components/AcademicAffairsPortal.jsx:51` | `mockTimetableData` (ma trận tiết học các lớp) | Mock | **M05** | Toàn trường (Xem), Giáo vụ (Sửa) | `TC-M05-10` |
| **FEAT-M05-11** | Lịch công tác tuần của Ban Giám Hiệu & Sự kiện trường | `server/index.js:2181`, `PrincipalDashboard.jsx:9` | `GET, POST, PUT, DELETE /api/principal/schedules` | Real | **M05** | Ban Giám Hiệu, Thư ký Hội đồng | `TC-M05-11` |

---

### BẢNG 6: CỔNG THÔNG TIN CÔNG KHAI & QUẢN TRỊ NỘI DUNG (MODULE M06 - 16 TÍNH NĂNG)

| Mã Tính Năng | Tên Tính Năng Chi Tiết | Vị Trí Mã Nguồn Hiện Tại (ZIP) | UI / Route / Actions / API Hiện Tại | Trạng Thái Hiện Tại | Module Đích | Vai Trò & Phạm Vi Dữ Liệu | Mã Kiểm Thử Chấp Nhận |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| **FEAT-M06-01** | Trang chủ, Banner trình chiếu (HeroSlider), Thanh Ticker | `src/components/HeroSlider.jsx`, `LiveTicker.jsx` | Dữ liệu `bannerSlides`, `urgentAlerts` | Real UI (dữ liệu mockData) | **M06** | Khách, Toàn bộ người dùng | `TC-M06-01` |
| **FEAT-M06-02** | Menu điều hướng đa cấp & Responsive Mobile Drawer | `src/components/Navigation.jsx`, `Header.jsx`, `TopBar.jsx` | Menu 9 mục chính + menu con, đóng mở drawer | Real UI | **M06** | Khách, Toàn bộ người dùng | `TC-M06-02` |
| **FEAT-M06-03** | Khối thông tin Giới thiệu, Ban Giám Hiệu, Cơ cấu tổ chức | `src/components/AboutSection.jsx`, `SubPages.jsx` | SubPages hiển thị lịch sử, BGH, sơ đồ tổ chức | Real UI (dữ liệu tĩnh) | **M06** | Khách, Toàn bộ người dùng | `TC-M06-03` |
| **FEAT-M06-04** | Không gian Văn hóa Hồ Chí Minh & Hoạt động truyền thống | `src/components/CulturalSpaceSection.jsx` | Triển lãm ảnh, tư liệu Bác Hồ với thanh thiếu nhi | Real UI (dữ liệu tĩnh) | **M06** | Khách, Toàn bộ người dùng | `TC-M06-04` |
| **FEAT-M06-05** | Tin tức sự kiện & Thông báo nhà trường (Public Articles) | `server/index.js:840`, `NewsSection.jsx` | `GET /api/public/articles?category=...` | Real (SQLite `articles`) | **M06** | Khách, Toàn bộ người dùng | `TC-M06-05` |
| **FEAT-M06-06** | Xem chi tiết bài viết trong Modal (ArticleModal) | `src/components/ArticleModal.jsx` | Mở popup đọc nội dung chi tiết bài viết | Real | **M06** | Khách, Toàn bộ người dùng | `TC-M06-06` |
| **FEAT-M06-07** | Luồng tin từ Sở GD&ĐT TP.HCM (Department Feed) | `server/index.js:1012`, `DepartmentFeedSection.jsx` | `GET /api/public/department-feed?tab=...` | Real (SQLite `department_notices`) | **M06** | Khách, Toàn bộ người dùng | `TC-M06-07` |
| **FEAT-M06-08** | Thư viện hình ảnh & Video hoạt động (Gallery) | `server/index.js:851`, `GallerySection.jsx` | `GET /api/public/gallery` | Real (SQLite `gallery`) | **M06** | Khách, Toàn bộ người dùng | `TC-M06-08` |
| **FEAT-M06-09** | Chuyên mục Tuyển sinh vào lớp 10 (AdmissionSection) | `src/components/AdmissionSection.jsx` | Hướng dẫn hồ sơ, chỉ tiêu, link `ts10.hcm.edu.vn` | Real UI (dữ liệu tĩnh) | **M06** | Khách, Phụ huynh, Học sinh | `TC-M06-09` |
| **FEAT-M06-10** | Sơ đồ website đầy đủ (SitemapModal) | `src/components/SitemapModal.jsx` | Modal phân cấp toàn bộ cây thư mục website | Real UI | **M06** | Khách, Toàn bộ người dùng | `TC-M06-10` |
| **FEAT-M06-11** | Tìm kiếm nội dung bài viết toàn trang (SearchModal) | `src/components/SearchModal.jsx` | Tìm kiếm theo từ khóa trên danh sách bài viết | Real UI (lọc client) | **M06** | Khách, Toàn bộ người dùng | `TC-M06-11` |
| **FEAT-M06-12** | Soạn bài viết mới & Lưu nháp (Admin/BGH/Giáo vụ/Đoàn) | `server/index.js:306`, `AdminDashboard.jsx:51` | `POST /api/admin/articles` | Real | **M06** | Biên tập viên, Cán bộ Đoàn, BGH | `TC-M06-12` |
| **FEAT-M06-13** | Chỉnh sửa và Xóa bài viết | `server/index.js:331, 344` | `PUT /api/admin/articles/:id`, `DELETE ...` | Real | **M06** | Tác giả bài viết, BGH, Admin | `TC-M06-13` |
| **FEAT-M06-14** | Quản lý Danh mục tin tức (Categories CRUD) | `server/index.js:351`, `AdminDashboard.jsx:62` | `GET, POST, DELETE /api/admin/categories` | Real | **M06** | Admin, Ban Giám Hiệu | `TC-M06-14` |
| **FEAT-M06-15** | Quy trình Duyệt bài viết & Yêu cầu chỉnh sửa của BGH | `server/index.js:1811, 1848`, `PrincipalDashboard.jsx:66` | `PUT /api/principal/articles/:id/review` (approve/reject/request_revision) | Real | **M06** | Ban Giám Hiệu, Hiệu trưởng | `TC-M06-15` |
| **FEAT-M06-16** | Đăng tin tự động theo lịch hẹn giờ (Asia/Ho_Chi_Minh) | `ORIGINAL-PLAN.txt:177` | Chưa có scheduler trong backend Express | Absent (có trong plan) | **M06** | Hệ thống Scheduler, BGH | `TC-M06-16` |

---

### BẢNG 7: THƯ VIỆN SỐ, DỊCH VỤ CÔNG MỘT CỬA & TIẾP NHẬN (MODULE M07 - 9 TÍNH NĂNG)

| Mã Tính Năng | Tên Tính Năng Chi Tiết | Vị Trí Mã Nguồn Hiện Tại (ZIP) | UI / Route / Actions / API Hiện Tại | Trạng Thái Hiện Tại | Module Đích | Vai Trò & Phạm Vi Dữ Liệu | Mã Kiểm Thử Chấp Nhận |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| **FEAT-M07-01** | Danh mục tài liệu số & Tìm kiếm theo phân quyền | `ORIGINAL-PLAN.txt:58, 178, 195` | `src/components/SubPages.jsx` (mục Thư viện tĩnh) | Mock / Cần xây mới | **M07** | Toàn bộ vai trò (theo quyền) | `TC-M07-01` |
| **FEAT-M07-02** | Đăng ký nhu cầu mượn sách & Tiếp nhận yêu cầu mượn | `ORIGINAL-PLAN.txt:58, 178, 228` | Chưa có API và form mượn sách chi tiết | Absent | **M07** | Học sinh, Giáo viên, Thủ thư | `TC-M07-02` |
| **FEAT-M07-03** | Nộp đơn thủ tục hành chính trực tuyến (Chuyển trường, cấp bản sao) | `server/index.js:881`, `AdminProceduresModal.jsx:22` | `POST /api/public/admin-request` -> Sinh mã `HS-XXXXXX` | Real (có fake-success fallback) | **M07** | Khách, Phụ huynh, Học sinh | `TC-M07-03` |
| **FEAT-M07-04** | Tra cứu tiến độ giải quyết hồ sơ theo mã bí mật | `server/index.js:933`, `AdminProceduresModal.jsx:40` | `GET /api/public/admin-requests?code=...` | Real | **M07** | Người nộp hồ sơ có mã bí mật | `TC-M07-04` |
| **FEAT-M07-05** | **Hồi quy bảo mật: Chặn lộ toàn bộ danh sách hồ sơ hành chính** | `server/index.js:944` | `GET /api/public/admin-requests` (không truyền code) | **Lỗ hổng: Anonymous gọi xem toàn bộ hồ sơ** | **M07** | **Cần chuyển thành Scoped Admin API** | `TC-M07-05` |
| **FEAT-M07-06** | **Hồi quy: Chặn cơ chế Fake-Success khi Backend gặp sự cố** | `server/index.js:881`, `AdminProceduresModal.jsx:77` | Báo lỗi trung thực khi máy chủ sập, không tự sinh mã giả | Cần sửa đổi giao diện | **M07** | Khách, Phụ huynh | `TC-M07-06` |
| **FEAT-M07-07** | Cán bộ tiếp nhận, thẩm định & Cập nhật trạng thái hồ sơ | `server/index.js:949` | `PUT /api/admin/admin-requests/:id` | Real | **M07** | Văn phòng, Giáo vụ, Ban Giám Hiệu | `TC-M07-07` |
| **FEAT-M07-08** | Tra cứu Lịch tiếp công dân định kỳ của Ban Giám Hiệu | `src/components/CitizenReceptionModal.jsx` | Modal hiển thị quy định và lịch tiếp dân hàng tháng | Real UI (dữ liệu tĩnh) | **M07** | Khách, Người dân, Phụ huynh | `TC-M07-08` |
| **FEAT-M07-09** | Gửi thông tin liên hệ & Hộp thư phản ánh góp ý trực tuyến | `src/components/ContactModal.jsx` | Modal điền form liên hệ gửi nhà trường | Real UI (giả lập submit) | **M07** | Khách, Người dân | `TC-M07-09` |

---

### BẢNG 8: HỌC TẬP TRỰC TUYẾN, BÀI TẬP, QUIZ & CỔNG GIÁO VIÊN (MODULE M08 - 13 TÍNH NĂNG)

| Mã Tính Năng | Tên Tính Năng Chi Tiết | Vị Trí Mã Nguồn Hiện Tại (ZIP) | UI / Route / Actions / API Hiện Tại | Trạng Thái Hiện Tại | Module Đích | Vai Trò & Phạm Vi Dữ Liệu | Mã Kiểm Thử Chấp Nhận |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| **FEAT-M08-01** | Giáo viên xem danh sách bài tập đã giao & Số liệu nộp bài | `server/index.js:450`, `teacher-dashboard.html:404` | `GET /api/teacher/assignments` | Real | **M08** | GVBM, GVCN | `TC-M08-01` |
| **FEAT-M08-02** | Giáo viên giao bài tập về nhà mới kèm hạn nộp và file | `server/index.js:489`, `TeacherPortal.jsx:149` | `POST /api/teacher/assignments` | Real (tự động giao cả lớp) | **M08** | Giáo viên bộ môn | `TC-M08-02` |
| **FEAT-M08-03** | Xem danh sách bài nộp của học sinh theo từng bài tập | `server/index.js:552`, `teacher-dashboard.html:484` | `GET /api/teacher/assignments/:id/submissions` | Real | **M08** | Giáo viên bộ môn | `TC-M08-03` |
| **FEAT-M08-04** | Giáo viên chấm điểm (0-10) và gửi nhận xét bài làm | `server/index.js:580` | `POST /api/teacher/submissions/:id/grade` | Real (tự bắn notif học sinh) | **M08** | Giáo viên bộ môn | `TC-M08-04` |
| **FEAT-M08-05** | Học sinh xem danh sách bài tập được giao & Lọc trạng thái | `server/index.js:772`, `StudentPortal.jsx:48` | `GET /api/student/assignments` | Real | **M08** | Học sinh chính chủ | `TC-M08-05` |
| **FEAT-M08-06** | Học sinh làm và nộp bài tập về nhà (Text / Attachment) | `server/index.js:778`, `StudentPortal.jsx:56` | `POST /api/student/assignments/:id/submit` | Real | **M08** | Học sinh chính chủ | `TC-M08-06` |
| **FEAT-M08-07** | Học sinh tự luyện trắc nghiệm "Chơi Mà Học" (SGK 12) | `src/components/StudentPortal.jsx:72`, `data/sgkGameData.js` | Tự luyện 4 môn Toán, Lý, Sử, Anh có đồng hồ 30s | Real UI (dữ liệu SGK tĩnh) | **M08** | Học sinh | `TC-M08-07` |
| **FEAT-M08-08** | Khởi tạo phòng thi đấu trắc nghiệm trực tiếp (Live Quiz) | `server/index.js:656`, `teacher-dashboard.html:609` | `POST /api/teacher/games/create` -> Tạo PIN `PVH-XXXX` | Real | **M08** | Giáo viên bộ môn | `TC-M08-08` |
| **FEAT-M08-09** | Học sinh tham gia Live Quiz bằng mã PIN & Gửi đáp án | `server/index.js:701`, `teacher-dashboard.html:714` | REST Polling theo dõi trạng thái và nộp bài | Real | **M08** | Giáo viên (chủ trì), Học sinh | `TC-M08-09` |
| **FEAT-M08-10** | Vòng quay may mắn gọi học sinh ngẫu nhiên (Lucky Wheel) | `teacher-dashboard.html:775`, `TeacherPortal.jsx` | Quay ngẫu nhiên học sinh trong danh sách lớp active | Real UI (DOM animation) | **M08** | Giáo viên đứng lớp | `TC-M08-10` |
| **FEAT-M08-11** | Soạn câu hỏi trắc nghiệm mới vào Ngân hàng câu hỏi | `server/index.js:730`, `teacher-dashboard.html:823` | `POST /api/teacher/questions` | Real (SQLite `teacher_custom_questions`) | **M08** | Giáo viên bộ môn | `TC-M08-11` |
| **FEAT-M08-12** | Sổ nhận xét học sinh của Giáo viên chủ nhiệm | `src/components/TeacherPortal.jsx:87` | Quản lý nhận xét hạnh kiểm, học lực từng học sinh | Client-storage (`localStorage`) | **M08** | Giáo viên chủ nhiệm | `TC-M08-12` |
| **FEAT-M08-13** | Hợp nhất bảo mật ứng dụng `teacher-dashboard.html` | `teacher-dashboard.html` độc lập | Truy cập trực tiếp không cần đăng nhập | **Khuyết tật: Thiếu bảo vệ phiên** | **M08** | **Yêu cầu: Hợp nhất vào TeacherPortal** | `TC-M08-13` |

---

### BẢNG 9: PHÂN HỆ ĐOÀN TRƯỜNG, THI ĐUA & KHEN THƯỞNG (MODULE M09 - 17 TÍNH NĂNG)

| Mã Tính Năng | Tên Tính Năng Chi Tiết | Vị Trí Mã Nguồn Hiện Tại (ZIP) | UI / Route / Actions / API Hiện Tại | Trạng Thái Hiện Tại | Module Đích | Vai Trò & Phạm Vi Dữ Liệu | Mã Kiểm Thử Chấp Nhận |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| **FEAT-M09-01** | Bảng điều khiển Tổng quan Đoàn trường (KPI & Thống kê) | `server/index.js:1042`, `YouthUnionPortal.jsx:84` | `GET /api/youth/overview` | Real (có fallback mock) | **M09** | Cán bộ Đoàn, BGH, Admin | `TC-M09-01` |
| **FEAT-M09-02** | Quản lý danh sách Đoàn viên (Tìm kiếm, Lọc lớp/trạng thái) | `server/index.js:1081`, `YouthUnionPortal.jsx:97` | `GET /api/youth/members?search=...` | Real | **M09** | Cán bộ Đoàn, Bí thư chi đoàn | `TC-M09-02` |
| **FEAT-M09-03** | Thêm mới Đoàn viên & Kiểm tra chống trùng mã thẻ Đoàn | `server/index.js:1109, 1126` | `GET .../check-code/:code`, `POST .../members` | Real | **M09** | Cán bộ Đoàn, Admin | `TC-M09-03` |
| **FEAT-M09-04** | Chỉnh sửa và Xóa hồ sơ Đoàn viên (Tự động cập nhật sĩ số) | `server/index.js:1176, 1230` | `PUT, DELETE /api/youth/members/:id` | Real | **M09** | Cán bộ Đoàn, Admin | `TC-M09-04` |
| **FEAT-M09-05** | Quản lý danh mục Chi đoàn (30 lớp, Bí thư, Xếp loại) | `server/index.js:1256, 1265, 1289` | `GET, POST, PUT /api/youth/branches` | Real | **M09** | Cán bộ Đoàn, Admin | `TC-M09-05` |
| **FEAT-M09-06** | Lập Kế hoạch hoạt động Đoàn & Quy trình duyệt 2 cấp (Bí thư / BGH) | `server/index.js:1308, 1332, 1370` | `GET, POST /api/youth/activities`, `PATCH .../status` | Real (check quyền duyệt BGH) | **M09** | Cán bộ Đoàn (tạo), BGH (duyệt) | `TC-M09-06` |
| **FEAT-M09-07** | Điểm danh hoạt động Đoàn bằng DB Transaction | `server/index.js:1409, 1430` | `GET, POST /api/youth/attendance/:activityId` | Real (dùng DB transaction) | **M09** | Cán bộ Đoàn, Bí thư chi đoàn | `TC-M09-07` |
| **FEAT-M09-08** | Bảng xếp hạng Thi đua các lớp theo tuần & năm học | `server/index.js:1462` | `GET /api/youth/emulation?week=...` | Real (tự tính ranking) | **M09** | Toàn trường (Xem), Cán bộ Đoàn | `TC-M09-08` |
| **FEAT-M09-09** | Điều chỉnh điểm thi đua (Cộng/Trừ điểm nề nếp, phong trào) | `server/index.js:1483` | `POST /api/youth/emulation/log` -> Cập nhật bảng tổng | Real | **M09** | Cán bộ Đoàn, Giám thị, BGH | `TC-M09-09` |
| **FEAT-M09-10** | Xem lịch sử ghi nhận điểm thi đua của từng lớp | `server/index.js:1534` | `GET /api/youth/emulation/logs/:className` | Real | **M09** | GVCN, Bí thư lớp, Cán bộ Đoàn | `TC-M09-10` |
| **FEAT-M09-11** | Soạn thảo, Phê duyệt & Đăng bài viết Tin tức Đoàn | `server/index.js:1545, 1562, 1593` | `GET, POST /api/youth/articles`, `PATCH .../status` | Real | **M09** | Cán bộ Đoàn, Ban Truyền thông | `TC-M09-11` |
| **FEAT-M09-12** | Đăng tải & Duyệt Video hoạt động Đoàn thanh niên | `server/index.js:1612, 1629, 1660` | `GET, POST /api/youth/videos`, `PATCH .../status` | Real | **M09** | Cán bộ Đoàn, Ban Truyền thông | `TC-M09-12` |
| **FEAT-M09-13** | Báo cáo thống kê thi đua và cơ cấu đoàn viên theo khối | `server/index.js:1679` | `GET /api/youth/reports` | Real | **M09** | Cán bộ Đoàn, Ban Giám Hiệu | `TC-M09-13` |
| **FEAT-M09-14** | Nhật ký kiểm toán thao tác Đoàn trường (Youth Audit Log) | `server/index.js:1028, 1718` | `GET /api/youth/audit-logs` | Real | **M09** | Cán bộ Đoàn, BGH, Admin | `TC-M09-14` |
| **FEAT-M09-15** | Bục vinh danh thi đua học sinh (Podium Top 3) | `teacher-dashboard.html:1037`, `TeacherPortal.jsx:52` | Hiển thị 3 cột vinh danh Quán quân, Hạng 2, Hạng 3 | Real UI (hiển thị tại Teacher) | **M09** | Toàn trường (Xem), Cán bộ Đoàn | `TC-M09-15` |
| **FEAT-M09-16** | Quy trình 4 bước bình xét Bảng vàng danh hiệu | `teacher-dashboard.html:1158`, `TeacherPortal.jsx:67` | Stepper: Kỳ xét -> Chọn danh hiệu -> Duyệt -> Công bố | Real UI (hiển thị tại Teacher) | **M09** | GVCN, Cán bộ Đoàn, BGH | `TC-M09-16` |
| **FEAT-M09-17** | Bảng thành tích & Khen thưởng nhà trường (Achievements CRUD) | `server/index.js:2144, 2171` | `POST, DELETE /api/principal/achievements` | Real (hiển thị tại BGH) | **M09** | Ban Giám Hiệu | `TC-M09-17` |

---

### BẢNG 10: THÔNG BÁO, BÁO CÁO, BÀN LÀM VIỆC BGH & KIỂM TOÁN (MODULE M10 - 12 TÍNH NĂNG)

| Mã Tính Năng | Tên Tính Năng Chi Tiết | Vị Trí Mã Nguồn Hiện Tại (ZIP) | UI / Route / Actions / API Hiện Tại | Trạng Thái Hiện Tại | Module Đích | Vai Trò & Phạm Vi Dữ Liệu | Mã Kiểm Thử Chấp Nhận |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| **FEAT-M10-01** | Bàn làm việc Hiệu trưởng: Bảng điều khiển KPI toàn trường | `server/index.js:1732`, `PrincipalDashboard.jsx:63` | `GET /api/principal/overview` | Real | **M10** | Hiệu trưởng, Ban Giám Hiệu | `TC-M10-01` |
| **FEAT-M10-02** | Quản lý & Ban hành Thông báo chính thức của nhà trường | `server/index.js:1899, 1927, 1963` | `GET, POST, PUT /api/principal/announcements` | Real | **M10** | Hiệu trưởng, BGH | `TC-M10-02` |
| **FEAT-M10-03** | Thu hồi thông báo chính thức có hiệu lực ngay lập tức | `server/index.js:1998` | `PUT /api/principal/announcements/:id/revoke` | Real | **M10** | Hiệu trưởng, BGH | `TC-M10-03` |
| **FEAT-M10-04** | Giám sát danh sách Giáo viên & Số tiết dạy trong tuần | `server/index.js:2024`, `PrincipalDashboard.jsx:100` | `GET /api/principal/teachers` (thống kê tiết dạy) | Real | **M10** | Ban Giám Hiệu | `TC-M10-04` |
| **FEAT-M10-05** | Giám sát chất lượng học tập và xếp loại Học sinh toàn trường | `server/index.js:2056` | `GET /api/principal/students` (lọc khối/lớp/học lực) | Real | **M10** | Ban Giám Hiệu, Giáo vụ | `TC-M10-05` |
| **FEAT-M10-06** | Báo cáo phổ điểm khảo thí & Phân tích chất lượng giáo dục | `server/index.js:2094` | `GET /api/principal/reports` | Real | **M10** | Ban Giám Hiệu | `TC-M10-06` |
| **FEAT-M10-07** | Thông báo nội bộ học sinh (Xem, Lọc, Đánh dấu đã đọc) | `server/index.js:820, 826, 832`, `StudentPortal.jsx` | `GET, PUT /api/student/notifications` | Real | **M10** | Học sinh, Người nhận | `TC-M10-07` |
| **FEAT-M10-08** | Gửi email thông báo khi tài khoản hoặc hồ sơ đổi trạng thái | `ORIGINAL-PLAN.txt:67` | Chưa tích hợp dịch vụ gửi mail qua SMTP | Absent (có trong plan) | **M10** | Hệ thống Mailer | `TC-M10-08` |
| **FEAT-M10-09** | Thống kê số lượt truy cập website thời gian thực (Site Stats) | `server/index.js:963, 989` | `GET /api/public/site-stats`, `POST .../hit` | Real | **M10** | Khách, Toàn bộ người dùng | `TC-M10-09` |
| **FEAT-M10-10** | Bảng điều khiển Thống kê kỹ thuật hệ thống (Admin Stats) | `server/index.js:161`, `AdminDashboard.jsx:28` | `GET /api/admin/stats` | Real | **M10** | System Admin | `TC-M10-10` |
| **FEAT-M10-11** | Bảng điều khiển Nhật ký kiểm toán hệ thống (Audit Logs UI) | `ORIGINAL-PLAN.txt:199, 210` | Đang phân tán trong `youth_audit_logs` | Cần chuẩn hóa toàn hệ thống | **M10** | System Admin, BGH | `TC-M10-11` |
| **FEAT-M10-12** | Hồ sơ cá nhân Hiệu trưởng & Cập nhật thông tin BGH | `server/index.js:2286, 2295` | `GET, PUT /api/principal/profile` | Real | **M10** | Ban Giám Hiệu | `TC-M10-12` |

---

### BẢNG 11: TRÍ TUỆ NHÂN TẠO RAG & TRỢ LÝ NHÀ TRƯỜNG (MODULE M11 - 11 TÍNH NĂNG)

| Mã Tính Năng | Tên Tính Năng Chi Tiết | Vị Trí Mã Nguồn Hiện Tại (ZIP) | UI / Route / Actions / API Hiện Tại | Trạng Thái Hiện Tại | Module Đích | Vai Trò & Phạm Vi Dữ Liệu | Mã Kiểm Thử Chấp Nhận |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| **FEAT-M11-01** | Pipeline nạp tài liệu (PDF có text, DOCX, HTML đã duyệt) | `ORIGINAL-PLAN.txt:408` | Chưa có service Python AI trong repo | Absent | **M11** | AI Worker, Biên tập viên | `TC-M11-01` |
| **FEAT-M11-02** | Xử lý file PDF scan chưa OCR (Đánh dấu từ chối lập chỉ mục) | `ORIGINAL-PLAN.txt:413` | Chưa có bộ lọc OCR check | Absent | **M11** | AI Ingestion Service | `TC-M11-02` |
| **FEAT-M11-03** | Chia đoạn văn bản (Chunking) theo Tokenizer của Encoder | `ORIGINAL-PLAN.txt:409` | Chưa có logic chunking theo tokenizer | Absent | **M11** | AI Ingestion Service | `TC-M11-03` |
| **FEAT-M11-04** | Lập chỉ mục Vector (pgvector) kết hợp Từ khóa (Hybrid Search RRF) | `ORIGINAL-PLAN.txt:410-411` | Chưa có cấu hình pgvector và RRF ranking | Absent | **M11** | AI Ingestion Service | `TC-M11-04` |
| **FEAT-M11-05** | Java kiểm tra phạm vi quyền và hiệu lực tài liệu trước LLM | `ORIGINAL-PLAN.txt:401` | Chưa có endpoint Java thẩm định candidates | Absent | **M11** | Java Backend -> AI Service | `TC-M11-05` |
| **FEAT-M11-06** | Sinh câu trả lời có dẫn nguồn cố định qua OpenAI Responses API | `ORIGINAL-PLAN.txt:402, 433` | Model: `gpt-4.1-mini-2025-04-14` snapshot | Absent (không gọi API trong M00) | **M11** | Python AI Service | `TC-M11-06` |
| **FEAT-M11-07** | Java tái thẩm định nguồn trích dẫn trước khi trả về Frontend | `ORIGINAL-PLAN.txt:403` | Thẩm định lại URL thật, phiên bản và hiệu lực | Absent | **M11** | Java Backend | `TC-M11-07` |
| **FEAT-M11-08** | Chặn nguồn hết hiệu lực hoặc bị thu hồi tức thời (Mid-request revoke) | `ORIGINAL-PLAN.txt:405, 414` | Ghi outbox transaction và Java chặn nguồn | Absent | **M11** | Java Backend | `TC-M11-08` |
| **FEAT-M11-09** | Xử lý từ chối trả lời khi thiếu bằng chứng / câu ngoài phạm vi | `ORIGINAL-PLAN.txt:575` | Thông báo thiếu nguồn tham chiếu minh bạch | Absent | **M11** | Trợ lý AI | `TC-M11-09` |
| **FEAT-M11-10** | Trợ lý hỏi đáp thông tin cá nhân qua Java API mẫu (Không qua RAG) | `ORIGINAL-PLAN.txt:399, 438` | Tách biệt hoàn toàn điểm/chuyên cần với RAG | Absent | **M11** | Java Backend | `TC-M11-10` |
| **FEAT-M11-11** | Giao diện Trợ lý AI Hỏi đáp, Tóm tắt tài liệu & Soạn nháp tin tức | `ORIGINAL-PLAN.txt:73, 162, 389` | Lối vào Trợ lý AI trên trang chủ & thanh công cụ | Absent | **M11** | Khách, Toàn bộ người dùng | `TC-M11-11` |

---

### BẢNG 12: NGHIÊN CỨU NESTED LEARNING ĐA NHỊP (MODULE M12 - 10 TÍNH NĂNG)

| Mã Tính Năng | Tên Tính Năng Chi Tiết | Vị Trí Mã Nguồn Hiện Tại (ZIP) | UI / Route / Actions / API Hiện Tại | Trạng Thái Hiện Tại | Module Đích | Vai Trò & Phạm Vi Dữ Liệu | Mã Kiểm Thử Chấp Nhận |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| **FEAT-M12-01** | Trích xuất đặc trưng với Encoder `paraphrase-multilingual-MiniLM-L12-v2` | `ORIGINAL-PLAN.txt:312, 316` | Vector 384 chiều, chuẩn hóa L2, cố định trọng số | Absent | **M12** | Python AI Service | `TC-M12-01` |
| **FEAT-M12-02** | Khởi tạo 3 khối MLP định tuyến (384 -> 128 -> ReLU -> 8) | `ORIGINAL-PLAN.txt:318, 320` | Khởi tạo sao chép từ checkpoint nền | Absent | **M12** | Python AI Service | `TC-M12-02` |
| **FEAT-M12-03** | Cơ chế học đa nhịp cập nhật sau 1, 4 và 8 minibatch | `ORIGINAL-PLAN.txt:327, 335` | AdamW, lr=0.001, wd=0.01, norm clip 1.0, batch 8 | Absent | **M12** | Python AI Worker | `TC-M12-03` |
| **FEAT-M12-04** | Tổng hợp xác suất dự đoán (Ensemble trọng số 1/3 mỗi khối) | `ORIGINAL-PLAN.txt:330` | Trung bình cộng xác suất 8 nhóm ý định | Absent | **M12** | Python AI Service | `TC-M12-04` |
| **FEAT-M12-05** | Phân loại 8 nhóm ý định phòng ban và gợi ý mở biểu mẫu | `ORIGINAL-PLAN.txt:298-306` | 8 nhóm ý định: Tuyển sinh, Giáo vụ, Chuyên cần,... | Absent | **M12** | Khách, Học sinh, Phụ huynh | `TC-M12-05` |
| **FEAT-M12-06** | Bộ dữ liệu định tuyến 1.200 mẫu + 120 OOD Grouped Split | `ORIGINAL-PLAN.txt:338-344` | Chia theo nhóm tình huống (60/20/20), chống rò rỉ | Absent | **M12** | Nghiên cứu AI | `TC-M12-06` |
| **FEAT-M12-07** | Luồng huấn luyện 3 giai đoạn: Khởi tạo, Đợt 1, Đợt 2 | `ORIGINAL-PLAN.txt:346-360` | Khởi tạo 240, Đợt 1 240, Đợt 2 240 (3 seeds: 42, 43, 44) | Absent | **M12** | Nghiên cứu AI | `TC-M12-07` |
| **FEAT-M12-08** | Bộ 7 cấu hình đối chứng & Đánh giá mức độ quên (Forgetting Metric) | `ORIGINAL-PLAN.txt:362-385` | Đo macro-F1, New/Old class accuracy, Forgetting | Absent | **M12** | Nghiên cứu AI | `TC-M12-08` |
| **FEAT-M12-09** | Quy trình tiếp nhận & Phê duyệt phản hồi người dùng vào tập học | `ORIGINAL-PLAN.txt:252, 285` | `POST /internal/ai/approved-feedback` (Java -> Python) | Absent | **M12** | Cán bộ nghiệp vụ duyệt | `TC-M12-09` |
| **FEAT-M12-10** | Quản lý phiên bản Dataset, Model Checkpoint & Khả năng Rollback | `ORIGINAL-PLAN.txt:201, 335` | Checkpoint lưu đủ bộ đếm, pending buffer, optimizer | Absent | **M12** | Quản trị AI, BGH | `TC-M12-10` |

---

### BẢNG 13: HỢP NHẤT TOÀN DIỆN, HIỆU NĂNG, TẢI & RELEASE (MODULE M13 - 7 TÍNH NĂNG)

| Mã Tính Năng | Tên Tính Năng Chi Tiết | Vị Trí Mã Nguồn Hiện Tại (ZIP) | UI / Route / Actions / API Hiện Tại | Trạng Thái Hiện Tại | Module Đích | Vai Trò & Phạm Vi Dữ Liệu | Mã Kiểm Thử Chấp Nhận |
| :--- | :--- | :--- | :--- | :---: | :---: | :--- | :--- |
| **FEAT-M13-01** | Chuyển đổi 100% Frontend sang TypeScript nguyên bản | `src/` (toàn bộ đang là `.jsx` và `.js`) | Dự án hiện tại không có file `.tsx` | Cần chuyển đổi TS | **M13** | Frontend Team | `TC-M13-01` |
| **FEAT-M13-02** | Loại bỏ hoàn toàn Runtime Node.js Express & Better-sqlite3 cũ | `server/index.js`, `server/db.js` | Backend hiện tại chạy hoàn toàn bằng Express | Cần gỡ bỏ runtime cũ | **M13** | Toàn bộ hệ thống | `TC-M13-02` |
| **FEAT-M13-03** | Kiểm thử Tải Nghiệp vụ Java (50 người dùng đồng thời, p95 < 1s, lỗi < 1%) | `ORIGINAL-PLAN.txt:570` | Chưa có kịch bản kiểm thử tải | Absent | **M13** | Toàn bộ người dùng | `TC-M13-03` |
| **FEAT-M13-04** | Kiểm thử Tải Dịch vụ AI (5 yêu cầu đồng thời, p95 < 15s) | `ORIGINAL-PLAN.txt:570` | Chưa có kịch bản đo tải AI | Absent | **M13** | Người dùng AI | `TC-M13-04` |
| **FEAT-M13-05** | Kiểm thử Sao lưu & Khôi phục sự cố thảm họa (PostgreSQL & MinIO) | `ORIGINAL-PLAN.txt:568, 606` | Chưa có kịch bản restore diễn tập | Absent | **M13** | DevOps / System Admin | `TC-M13-05` |
| **FEAT-M13-06** | Diễn tập sự cố: AI Service sập, Nghiệp vụ Java vẫn hoạt động bình thường | `ORIGINAL-PLAN.txt:566, 592` | Chưa có bài test chaos fault injection | Absent | **M13** | QA / System Admin | `TC-M13-06` |
| **FEAT-M13-07** | Đóng gói nghiệm thu Docker Compose, Dữ liệu tổng hợp mẫu & Tài liệu | `ORIGINAL-PLAN.txt:594-602` | Chưa có bộ compose hợp nhất | Absent | **M13** | GVHD, Ban Giám khảo | `TC-M13-07` |

---

## 4. TỔNG HỢP SỐ LIỆU ĐỐI SOÁT VÀ TÍNH NHẤT QUÁN 1-1

- **Tổng số tính năng được lập ma trận:** **144 Tính năng** (từ Bảng 1 đến Bảng 13).
- **Tổng số mã kiểm thử chấp nhận duy nhất:** **144 Ca kiểm thử** (`TC-M01-01` đến `TC-M13-07`).
- **Tính nhất quán đối soát 1-1:** 100% các tính năng trong Bảng Ma trận tính năng đều có mã kiểm thử tương ứng được định nghĩa cụ thể, đầy đủ kịch bản, tác nhân, kết quả kỳ vọng và công cụ kiểm thử trong tài liệu [`TEST-PLAN.md`](file:///D:/đồ%20án%20chuyên%20ngành/docs/implementation/TEST-PLAN.md).
