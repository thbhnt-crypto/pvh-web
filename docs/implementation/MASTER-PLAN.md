# MASTER PLAN — HỆ SINH THÁI WEBSITE TRƯỜNG THPT PHAN VĂN HỚN TÍCH HỢP AI

> Cập nhật 01/11/2026: Codex thực hiện trực tiếp một mình, hai AGY/lịch điều phối đã dừng. Kế hoạch giữ M00–M13; trạng thái thực tế xem [PROGRESS.md](PROGRESS.md) và [M13-ACCEPTANCE.md](M13-ACCEPTANCE.md). Docker tạm hoãn; không mặc định xem các cổng trong tài liệu này đã đạt.

> **Dự án:** Website THPT Phan Văn Hớn với AGENT  
> **Căn cứ tài liệu trong repository:** Kế hoạch gốc đồ án 10 tuần (`Ke_hoach_Website_THPT_Phan_Van_Hon_AI_10_tuan.docx`), Lộ trình thực hiện (`docs/ROADMAP.md`), Mã nguồn nguyên bản từ ZIP lưu trữ (`thptphanvanhon.zip`).  
> *(Tham chiếu thêm ngữ cảnh bàn giao điều phối ngoài repository: `APPROVED-BRIEF.md` và `ORIGINAL-PLAN.txt`)*  
> **Chủ sở hữu tài liệu:** AGY Account A (Worker A — Kiến trúc, Lộ trình, Hợp đồng Dữ liệu & API).  
> **Trạng thái:** `READY_FOR_REVIEW` (Chờ Điều phối viên duyệt nghiệm thu).

---

## 1. TỔNG QUAN VÀ NGUYÊN TẮC THIẾT KẾ KIẾN TRÚC

### 1.1. Tầm nhìn và Mục tiêu
Xây dựng một hệ sinh thái số toàn diện, bảo mật và hiện đại cho Trường THPT Phan Văn Hớn. Hệ thống hợp nhất ba trụ cột:
1. **Cổng thông tin điện tử & Dịch vụ công trực tuyến:** Truyền thông nhà trường, công bố thông báo chính thức, tiếp nhận thủ tục hành chính, tra cứu điểm và thư viện số.
2. **Hệ thống điều hành học vụ & Quản lý sư phạm chuyên sâu:** Sổ chủ nhiệm số, thời khóa biểu, lịch báo giảng, lịch coi thi, giáo án, chấm bài tập về nhà, đấu trường tri thức trực tiếp (Quiz), vòng quay may mắn, sổ nhận xét học sinh, quản lý thi đua và công tác Đoàn thanh niên.
3. **Trợ lý AI bảo mật & Nghiên cứu Khoa học Đa nhịp (Multi-Rate Learning):** Hệ thống RAG trả lời có dẫn nguồn với cơ chế phân quyền 2 lớp (Retrieve → Authorize → Generate → Revalidate) và mô-đun nghiên cứu học tham số đa nhịp theo ý tưởng Nested Learning / Continuum Memory System (CMS) phân loại ý định 8 phòng ban.

### 1.2. Nguyên tắc Không cắt giảm tính năng (Preserve ALL ZIP Capabilities)
Kế hoạch bảo toàn nguyên vẹn 100% các tính năng hiện diện trong kho lưu trữ ZIP prototype, nâng cấp lên kiến trúc công nghiệp chuẩn mực, tuyệt đối không cắt giảm tính năng (no silent feature cuts):
- **Phân hệ Giáo viên & Sổ Chủ Nhiệm:** Giữ nguyên vẹn tính năng Lịch báo giảng (teaching schedules), Giáo án (lesson plans), Lịch coi thi (proctor schedules), Sổ nhận xét học sinh (teacher comments), Bục vinh danh thi đua (podium 3 cấp bậc) và Thiết lập Bảng vàng danh hiệu (4-step honors wizard). Đảm bảo tính tương đương hoàn toàn với giao diện `teacher-dashboard.html`.
- **Phân hệ Học tập & Tương tác:** Giao bài tập về nhà đa phương tiện, nộp bài, chấm điểm phản hồi; Ngân hàng câu hỏi trắc nghiệm chuẩn SGK 12; Đấu trường Quiz trực tiếp qua mã PIN (REST Polling); Vòng quay may mắn gọi tên học sinh ngẫu nhiên.
- **Phân hệ Đoàn Trường (Youth Union):** Quản lý chi đoàn, đoàn viên, kế hoạch hoạt động phong trào, duyệt hoạt động nhiều cấp, điểm danh hoạt động, bảng tổng hợp thi đua tuần/tháng với cơ chế cộng/trừ điểm có lưu vết kiểm toán (audit log), kênh tin tức và video Đoàn.
- **Học vụ & Tra cứu điểm:** Hiển thị bảng điểm dạng SMAS (SMAS-style grade display) kế thừa từ ZIP prototype dưới dạng tính năng mô phỏng phục vụ đồ án (demo behavior), ghi nhận rõ các giả định công thức điểm (ví dụ: `(Oral + 15m + 1p*2 + Midterm*2 + Final*3) / 9`), không đưa ra khẳng định chưa có căn cứ về tính tuân thủ pháp lý học bạ hay xếp loại chính thức của Bộ GD&ĐT. Điểm số cá nhân được bảo vệ quyền riêng tư: chỉ hiển thị cho cán bộ/giáo viên nhà trường có thẩm quyền trong phạm vi được giao (GV bộ môn môn phụ trách, GVCN lớp chủ nhiệm, Giáo vụ, BGH) và học sinh/phụ huynh đã xác minh liên kết.

### 1.3. Kiến trúc Cố định (Fixed Target Architecture)
Hệ thống tuân thủ mô hình đơn khối mô-đun (Modular Monolith) kết hợp dịch vụ AI nội bộ, không sử dụng kiến trúc cluster hay hạ tầng quy mô sản xuất dư thừa:
- **Backend Nghiệp vụ:** Java 21, Spring Boot 4.1.1, Spring Security, Spring Data JPA, Bean Validation, Flyway migrations. Thiết kế dạng ứng dụng đơn khối chia mô-đun nội bộ (Modular Monolith), không phân tán microservice nhằm tối ưu chi phí vận hành và tính nhất quán dữ liệu.
- **Dịch vụ AI & Nghiên cứu:** Python 3.12, FastAPI, RQ (Redis Queue), PyTorch, Sentence Transformers (`paraphrase-multilingual-MiniLM-L12-v2`), scikit-learn.
- **Frontend Thống nhất:** React 19, Vite 8, TypeScript, Ant Design, React Router, TanStack Query, React Hook Form, Tailwind CSS, Lucide Icons.
- **Cơ sở dữ liệu & Lưu trữ:** PostgreSQL 17 kết hợp tiện ích `pgvector`, **01 phiên bản Redis duy nhất (Single Instance)** phân tách 2 namespace độc lập (`session:*` cho Spring Session và `rq:*` cho hàng đợi tác vụ AI), MinIO cho lưu trữ tệp tin và đính kèm.
- **Môi trường & Cổng vào:** Docker Compose và Nginx cấu hình cùng origin (Same-Origin), chống CORS phức tạp, định tuyến `/api/v1/*` tới Java và `/` tới React. Máy chủ SMTP mô phỏng Mailpit cho môi trường kiểm thử và phát triển demo.

```text
Trình duyệt (React 19 / Vite 8 / TS / Ant Design)
                     │
                     ▼
         Nginx Reverse Proxy (:80/:443)
          ├── /               ──> React Static Frontend
          └── /api/v1/*       ──> Spring Boot 4.1.1 Modular Backend (:8080)
                                      │
              ┌───────────────────────┼────────────────────────┐
              ▼                       ▼                        ▼
       PostgreSQL 17          Redis 7.x (Single Node)        MinIO
        + pgvector             (session:* & rq:*)       (S3 Object Store)
              ▲                       ▲
              │                       │
              └───────────────┬───────┘
                              ▼
                Python 3.12 AI Service (:8000)
                (FastAPI + PyTorch + RQ Worker)
```

---

## 2. MA TRẬN 14 MÔ-ĐUN VÀ LỘ TRÌNH NGHIỆM THU THEO CỔNG KIỂM SOÁT (M00 — M13)

Lộ trình triển khai không cam kết theo ngày lịch cứng nhắc mà vận hành theo **Cổng Nghiệm Thu Chặt Chẽ (Acceptance Gates)**: một mô-đun chỉ được coi là hoàn tất khi toàn bộ mã nguồn backend, frontend, schema migration và bộ kiểm thử tự động đạt 100% tiêu chí chấp thuận.

```mermaid
flowchart TD
    M00["M00: Kiến trúc, Dữ liệu, API & Ma trận Nghiệm thu"] --> M01["M01: Khung Monorepo, Hạ tầng & Nền tảng Kỹ thuật"]
    M01 --> M02["M02: Xác thực, Tài khoản, Tổ chức & Phân quyền Scoped RBAC"]
    M02 --> M03["M03: Cấu trúc Học vụ, Lớp học, Học sinh & Liên kết Phụ huynh"]
    M03 --> M04["M04: Điểm danh Chuyên cần & Quy trình Đơn Xin phép"]
    M04 --> M05["M05: Bảng điểm SMAS, Phê duyệt Sửa điểm & Hệ thống Lịch"]
    M05 --> M06["M06: Cổng thông tin Công khai, Quản trị Tin tức & CMS BGH"]
    M06 --> M07["M07: Thư viện Số & Tiếp nhận Thủ tục Hành chính Trực tuyến"]
    M07 --> M08["M08: Bài tập Về nhà, Sổ Nhận xét, Ngân hàng Đề & Đấu trường Quiz"]
    M08 --> M09["M09: Hệ sinh thái Đoàn Trường, Điểm Thi đua & Bảng Vàng Danh hiệu"]
    M09 --> M10["M10: Hệ thống Thông báo, Hộp thư Email, Thống kê & Audit Trail"]
    M10 --> M11["M11: Pipeline Tri thức, RAG Trợ lý AI Bảo vệ Nguồn 2 Lớp"]
    M11 --> M12["M12: Nghiên cứu Học Đa nhịp Nested Learning (3-MLP 1/4/8) & Đánh giá"]
    M12 --> M13["M13: Tích hợp Toàn diện, Loại bỏ Runtime Cũ, Tải & Đóng gói Bàn giao"]
```

---

### M00 — THIẾT KẾ KIẾN TRÚC, HỢP ĐỒNG DỮ LIỆU, API VÀ MA TRẬN NGHIỆM THU
- **Mục tiêu:** Khảo sát toàn diện mã nguồn mẫu và tài liệu gốc, chuẩn hóa ERD 12 phân vùng nghiệp vụ, ma trận quyền hạn scoped, đặc tả nhóm API chuyển đổi `/api/v1`, quy trình ký phân quyền Java-Python, thiết lập ma trận tính năng và kế hoạch kiểm thử tự động.
- **Sản phẩm bàn giao:**
  - `docs/implementation/MASTER-PLAN.md` (Worker A).
  - `docs/implementation/DATA-AND-API.md` (Worker A).
  - `docs/implementation/M00-A-REPORT.md` (Worker A).
  - `docs/implementation/FEATURE-MATRIX.md` (Worker B).
  - `docs/implementation/TEST-PLAN.md` (Worker B).
  - `docs/implementation/M00-B-REPORT.md` (Worker B).
- **Cổng nghiệm thu:**
  - *Backend & Dữ liệu:* Thiết kế ERD chuẩn hóa 3NF bảo toàn 100% thực thể; đặc tả nhóm API chuyển đổi, quy ước endpoint và hợp đồng dữ liệu đại diện rõ ràng. Bản đặc tả M00 không bắt buộc phải sinh toàn bộ DTO Java chi tiết cuối cùng của các mô-đun tương lai trước khi khởi động M01.
  - *Frontend:* Sơ đồ luồng giao diện người dùng ánh xạ đầy đủ các màn hình hiện có và các cổng mới theo vai trò.
  - *Kiểm thử:* Ma trận kiểm thử bao phủ toàn bộ use case bắt buộc của đề cương và các tính năng ZIP.

---

### M01 — KHUNG MONOREPO, HẠ TẦNG DOCKER & NỀN TẢNG KỸ THUẬT
- **Mục tiêu:** Khởi tạo cấu trúc repository chuẩn monorepo (`frontend/`, `backend/`, `ai-service/`, `infra/`), thiết lập `docker-compose.yml` (Postgres, pgvector, Redis đơn node, MinIO, Mailpit, Nginx), khởi tạo nền tảng Flyway migration, cấu trúc ứng dụng Spring Boot 4.1.1 với Maven Wrapper (`mvnw`), khung dịch vụ Python 3.12 FastAPI, khung giao diện React 19 Vite TypeScript với Ant Design Shell (cho phép tạm thời chứa các thành phần JSX cũ được bảo lưu từ file ZIP trong khi từng mô-đun được chuyển đổi dần sang TypeScript; không yêu cầu viết lại toàn bộ frontend kiểu big-bang ngay tại M01), và hệ thống dùng chung (File Storage, Audit Log, Outbox Pattern).
- **Sản phẩm bàn giao:**
  - `infra/docker-compose.yml`, `infra/nginx/nginx.conf`, biến môi trường mẫu `.env.example`.
  - `backend/mvnw`, `backend/pom.xml`, cấu hình Flyway migration `V1__init_schema.sql`.
  - `backend/src/main/java/vn/edu/thptphanvanhon/core/{audit,outbox,storage,security}`.
  - `ai-service/Dockerfile`, `ai-service/requirements.txt`, `ai-service/app/main.py`.
  - `frontend/package.json`, `frontend/vite.config.ts`, cấu hình TypeScript, Ant Design ConfigProvider, Axios/Fetch client đính kèm CSRF.
- **Cổng nghiệm thu:**
  - *Backend:* Lệnh `./mvnw clean test` chạy thành công với Testcontainers Postgres và Redis; Flyway thực thi khởi tạo thành công; hệ thống Outbox ghi nhận sự kiện trong cùng giao dịch DB.
  - *Frontend:* `npm run build` và `npm run lint` không có lỗi; layout Shell chính tải mượt mà với sidebar điều hướng theo vai trò.
  - *Hạ tầng:* `docker compose up -d` khởi động đồng bộ 6 dịch vụ; Nginx điều hướng đúng các endpoint `/api/v1` và static bundle; MinIO và Mailpit sẵn sàng nhận kết nối.

---

### M02 — XÁC THỰC, TÀI KHOẢN, TỔ CHỨC & PHÂN QUYỀN SCOPED RBAC
- **Mục tiêu:** Hiện thực hóa mô hình xác thực dựa trên HttpOnly, Secure, SameSite Cookie phiên (Spring Session Redis) kèm mã chống CSRF; cơ chế đăng nhập, đổi mật khẩu, quên mật khẩu; quản lý phòng ban (`departments`), tổ chuyên môn; ma trận phân quyền phân cấp 2 chiều (Role + Scope: trường, phòng ban, tổ bộ môn, lớp, học sinh).
- **Sản phẩm bàn giao:**
  - Backend Entities & Repositories: `User`, `Role`, `Permission`, `UserRoleScope`, `Department`, `DepartmentMember`.
  - Spring Security Filter Chain: Session Cookie, CsrfFilter, ScopedAccessDecisionVoter/Aspect.
  - REST API: `/api/v1/auth/*`, `/api/v1/departments/*`, `/api/v1/users/*`, `/api/v1/role-assignments/*`.
  - Frontend: Màn hình Đăng nhập đẹp mắt (logo trường THPT Phan Văn Hớn), Quên mật khẩu, Hồ sơ cá nhân, Bảng điều khiển Quản trị viên Kỹ thuật (AdminDashboard) quản lý người dùng, gán vai trò và phạm vi.
- **Cổng nghiệm thu:**
  - *Backend:* Không sử dụng Bearer Token lưu ở localStorage; phiên làm việc bị hủy khi đăng xuất; chặn truy cập chéo phạm vi; tài khoản bị khóa sau 5 lần nhập sai liên tiếp.
  - *Frontend:* Tự động chuyển hướng đúng trang tổng quan theo vai trò sau khi đăng nhập; thông báo lỗi trực quan khi không đủ quyền hạn (403 Forbidden).
  - *Kiểm thử:* 100% unit & integration test đạt cho luồng xác thực và ma trận phân quyền.

---

### M03 — CẤU TRÚC HỌC VỤ, LỚP HỌC, HỒ SƠ HỌC SINH & LIÊN KẾT PHỤ HUYNH
- **Mục tiêu:** Quản lý năm học (`academic_years`), học kỳ (`terms`), danh mục khối và lớp học (`classes`), môn học (`subjects`), hồ sơ học sinh (`students`), phân công giảng dạy (`teaching_assignments`), nhập danh sách học sinh từ tệp CSV có kiểm tra dữ liệu và ghi nhật ký; quy trình thiết lập và phê duyệt liên kết Phụ huynh - Học sinh (`guardian_student_links`).
- **Sản phẩm bàn giao:**
  - Backend: `AcademicYear`, `Term`, `SchoolClass`, `Subject`, `Student`, `Enrollment`, `Guardian`, `GuardianStudentLink`, `TeachingAssignment`.
  - Dịch vụ Import CSV học sinh có kiểm tra trùng lặp mã học sinh, số căn cước, định dạng ngày sinh, ghi log chi tiết từng dòng lỗi.
  - REST API: `/api/v1/academic-years/*`, `/api/v1/classes/*`, `/api/v1/subjects/*`, `/api/v1/students/*`, `/api/v1/guardians/*`.
  - Frontend: Phân hệ Cán bộ Giáo vụ chuyển đổi sang TypeScript, Quản lý hồ sơ lớp, Danh sách học sinh theo khối/lớp, Modal nhập tệp CSV, Giao diện xác minh phụ huynh.
- **Cổng nghiệm thu:**
  - *Backend:* Toàn bộ hồ sơ gắn chặt với năm học; phụ huynh chưa được xác minh tuyệt đối không xem được hồ sơ con; import CSV xử lý an toàn giao dịch.
  - *Frontend:* Bảng dữ liệu hỗ trợ phân trang, lọc theo khối/lớp/trạng thái; hiển thị tiến trình tải tệp CSV và danh sách dòng bị từ chối rõ ràng.
  - *Kiểm thử:* Kiểm thử tích hợp kịch bản nhập CSV 500 bản ghi; kiểm thử bảo mật chặn phụ huynh A truy cập thông tin học sinh B.

---

### M04 — ĐIỂM DANH CHUYÊN CẦN & QUY TRÌNH ĐƠN XIN PHÉP VẮNG/TRỄ
- **Mục tiêu:** Số hóa toàn diện công tác điểm danh theo ngày và buổi (Sáng/Chiều); ghi nhận các trạng thái: Có mặt, Vắng có phép, Vắng không phép, Đi trễ; cơ chế khóa sổ điểm danh; chỉnh sửa sau khi khóa bắt buộc ghi rõ lý do và lưu vết; phân hệ nộp đơn xin phép vắng/trễ từ Phụ huynh/Học sinh, quy trình duyệt của GVCN và Giám thị, tự động liên kết trạng thái đơn vào sổ điểm danh.
- **Sản phẩm bàn giao:**
  - Backend: `AttendanceSession`, `AttendanceRecord`, `AttendanceChangeLog`, `LeaveRequest`, `LeaveRequestAttachment`.
  - Cơ chế Optimistic Locking (`@Version`) chống ghi đè khi 2 giáo viên cùng điểm danh.
  - REST API: `/api/v1/attendance-sessions/*`, `/api/v1/attendance-records/*`, `/api/v1/leave-requests/*`.
  - Frontend: Giao diện Điểm danh nhanh cho Giáo viên; Sổ theo dõi chuyên cần toàn trường cho Giám thị; Giao diện nộp đơn xin nghỉ học và theo dõi kết quả cho Phụ huynh.
- **Cổng nghiệm thu:**
  - *Backend:* Đảm bảo mỗi học sinh chỉ có duy nhất 1 bản ghi trong một buổi điểm danh; sửa đổi sau khi khóa sinh ra bản ghi kiểm toán; đơn xin nghỉ duyệt xong tự động cập nhật trạng thái vắng có phép vào buổi tương ứng.
  - *Frontend:* Thao tác điểm danh chỉ với 1 click cho cả lớp; hiển thị cảnh báo đỏ với học sinh vắng không phép quá 3 buổi.
  - *Kiểm thử:* Kiểm thử tương tranh (concurrency test) giả lập 10 yêu cầu sửa đồng thời không làm sai lệch dữ liệu.

---

### M05 — BẢNG ĐIỂM SMAS, PHÊ DUYỆT SỬA ĐIỂM & HỆ THỐNG LỊCH NHÀ TRƯỜNG
- **Mục tiêu:** Quản lý điểm thành phần (Miệng, 15 phút, 1 tiết, Giữa kỳ, Cuối kỳ); hiển thị bảng điểm dạng SMAS kế thừa từ ZIP prototype với giả định công thức điểm rõ ràng (phục vụ mô phỏng demo, không khẳng định tuân thủ pháp lý học bạ chính thức); quy trình gửi yêu cầu phê duyệt sửa điểm sau khi đã công bố (Giáo viên bộ môn gửi đề xuất → Giáo vụ / BGH duyệt); Tra cứu điểm cá nhân an toàn (chỉ cán bộ trong phạm vi và học sinh/phụ huynh đã xác minh); Quản lý toàn bộ hệ thống lịch: Lịch báo giảng, Giáo án, Lịch coi thi, Lịch công tác BGH.
- **Sản phẩm bàn giao:**
  - Backend: `Assessment`, `Score`, `ScoreChangeRequest`, `TeachingSchedule`, `LessonPlan`, `ProctorSchedule`, `SchoolWorkingSchedule`.
  - REST API: `/api/v1/assessments/*`, `/api/v1/scores/*`, `/api/v1/score-change-requests/*`, `/api/v1/schedules/teaching/*`, `/api/v1/schedules/lesson-plans/*`, `/api/v1/schedules/proctoring/*`, `/api/v1/schedules/executive/*`.
  - Frontend: `SmasGradeTable.tsx` chuẩn hóa, Bảng nhập điểm nhanh cho Giáo viên bộ môn, Modal phê duyệt điều chỉnh điểm của Giáo vụ, Phân hệ quản lý lịch 4 tab.
- **Cổng nghiệm thu:**
  - *Backend:* Điểm số nằm trong khoảng [0.0, 10.0] với bước nhảy 0.1; công thức điểm trung bình tính toán chính xác trên máy chủ theo giả định đồ án; sửa điểm sau công bố bắt buộc qua phê duyệt; loại bỏ API tra cứu điểm công khai không cần đăng nhập.
  - *Frontend:* Bảng điểm SMAS hiển thị chuẩn xác màu sắc học lực; giáo viên dễ dàng tải lên tệp giáo án và xem phân công coi thi trực quan.
  - *Kiểm thử:* Kiểm thử tính toán điểm trung bình trên 100 bộ điểm mẫu; kiểm thử luồng đề xuất và phê duyệt sửa điểm.

---

### M06 — CỔNG THÔNG TIN CÔNG KHAI, QUẢN TRỊ NỘI DUNG & CMS BAN GIÁM HIỆU
- **Mục tiêu:** Xây dựng cổng thông tin đối ngoại chính thức: Giới thiệu, Ban giám hiệu, Cơ cấu tổ chức, Tin tức sự kiện, Thư viện ảnh, Tuyển sinh, Lịch công tác trường, Liên hệ, Bản đồ site; Quy trình biên tập và xuất bản bài viết (Soạn thảo Rich Text → Gửi duyệt → BGH xem xét duyệt/từ chối/yêu cầu sửa → Lên lịch đăng tự động theo múi giờ `Asia/Ho_Chi_Minh` → Xuất bản / Thu hồi).
- **Sản phẩm bàn giao:**
  - Backend: `Category`, `Post`, `PostRevision`, `PostApprovalAction`, `GalleryItem`, `PublicationJob`.
  - Spring Task Scheduler định kỳ kiểm tra và xuất bản nội dung đến giờ hẹn (idempotent execution).
  - REST API: `/api/v1/public/articles/*`, `/api/v1/public/gallery/*`, `/api/v1/admin/articles/*`, `/api/v1/admin/categories/*`, `/api/v1/principal/articles/*`, `/api/v1/principal/announcements/*`.
  - Frontend: Trang chủ trường THPT Phan Văn Hớn sang trọng, chuẩn nhận diện; Màn hình BGH duyệt bài viết với đầy đủ phản hồi góp ý.
- **Cổng nghiệm thu:**
  - *Backend:* Bài viết chưa được BGH duyệt tuyệt đối không lộ ra API công khai; tác vụ scheduler chỉ xuất bản 1 lần duy nhất cho mỗi bài viết; bài viết bị thu hồi lập tức phát sự kiện xóa khỏi chỉ mục tìm kiếm.
  - *Frontend:* Responsive hoàn hảo trên di động; thanh công cụ trợ năng (Accessibility Toolbar).
  - *Kiểm thử:* Kiểm thử lên lịch xuất bản tự động; kiểm thử chặn rò rỉ bài nháp trên API khách vãng lai.

---

### M07 — THƯ VIỆN SỐ & TIẾP NHẬN THỦ TỤC HÀNH CHÍNH TRỰC TUYẾN
- **Mục tiêu:** Thư viện tài liệu học tập điện tử (danh mục, tìm kiếm, phân quyền xem/tải theo vai trò, đăng ký nhu cầu mượn sách giấy); Cổng dịch vụ công trực tuyến một cửa (nộp hồ sơ chuyển trường, xin cấp bản sao học bạ, xác nhận học sinh, khiếu nại/góp ý công dân) với mã hồ sơ bí mật để tra cứu tiến độ xử lý mà không làm lộ danh sách hồ sơ nhạy cảm khác.
- **Sản phẩm bàn giao:**
  - Backend: `Document`, `DocumentRevision`, `DocumentAccessRule`, `BorrowingRequest`, `AdministrativeRequest`, `RequestMessage`, `RequestAssignment`.
  - REST API: `/api/v1/documents/*`, `/api/v1/borrowing-requests/*`, `/api/v1/public/admin-requests/*`, `/api/v1/admin/admin-requests/*`.
  - Frontend: Giao diện Thư viện số, Modal nộp thủ tục hành chính công khai, Modal tra cứu tình trạng hồ sơ bằng mã biên nhận, Phân hệ cán bộ văn phòng tiếp nhận, phân công và xử lý hồ sơ.
- **Cổng nghiệm thu:**
  - *Backend:* API tra cứu thủ tục bằng mã chỉ trả về duy nhất trạng thái hồ sơ tương ứng, tuyệt đối không trả danh sách hàng loạt; tài liệu nội bộ được bảo vệ đường dẫn tải an toàn.
  - *Frontend:* Trải nghiệm nộp đơn mượt mà, hỗ trợ đính kèm ảnh/tài liệu; hiển thị mã tra cứu rõ ràng để người dân lưu lại.
  - *Kiểm thử:* Kiểm thử phân quyền tải tài liệu mật; kiểm thử an toàn API tra cứu mã hồ sơ (chống brute-force query).

---

### M08 — BÀI TẬP VỀ NHÀ, SỔ NHẬN XÉT, NGÂN HÀNG ĐỀ & ĐẤU TRƯỜNG QUIZ
- **Mục tiêu:** Bảo toàn 100% tính năng ZIP: Giao bài tập về nhà theo lớp, đính kèm tệp, học sinh nộp bài và nhận phản hồi chấm điểm; Sổ nhận xét học sinh đa chiều của GVCN; Ngân hàng câu hỏi trắc nghiệm SGK lớp 12 (Toán, Lý, Hóa, Sử, Anh) và công cụ tự soạn đề của giáo viên; Đấu trường Quiz thi trắc nghiệm trực tiếp theo phòng mã PIN (cơ chế REST Polling); Vòng quay may mắn gọi học sinh ngẫu nhiên trên lớp.
- **Sản phẩm bàn giao:**
  - Backend: `ClassAssignment`, `StudentSubmission`, `TeacherComment`, `QuestionBank`, `GameRoom`, `GameParticipant`, `GameResponse`.
  - REST API: `/api/v1/teacher/assignments/*`, `/api/v1/student/assignments/*`, `/api/v1/teacher/comments/*`, `/api/v1/teacher/questions/*`, `/api/v1/teacher/games/*`, `/api/v1/student/games/*`.
  - Frontend: Giao diện Quản lý Bài tập và Chấm điểm trực quan; Màn hình Sổ nhận xét học sinh; Phân hệ Đấu trường Quiz; Mô phỏng Vòng quay may mắn.
- **Cổng nghiệm thu:**
  - *Backend:* Học sinh chỉ nộp được bài trong hạn chót; giáo viên chấm bài gửi kèm nhận xét và kích hoạt thông báo tự động; mã PIN phòng game duy nhất và xử lý đồng thời nhiều học sinh gửi đáp án.
  - *Frontend:* Đấu trường Quiz hoạt động mượt mà qua cơ chế polling không bị giật lag; vòng quay may mắn chọn ngẫu nhiên minh bạch từ danh sách lớp.
  - *Kiểm thử:* Kiểm thử mô phỏng 40 học sinh đồng thời tham gia phòng Quiz và nộp đáp án; kiểm thử luồng chấm điểm bài tập.

---

### M09 — HỆ SINH THÁI ĐOÀN TRƯỜNG, ĐIỂM THI ĐUA & BẢNG VÀNG DANH HIỆU
- **Mục tiêu:** Tái cấu trúc toàn bộ phân hệ Đoàn trường từ ZIP thành mô-đun chuẩn mực: Quản lý chi đoàn các lớp, danh sách đoàn viên; Kế hoạch hoạt động phong trào và quy trình phê duyệt; Điểm danh đoàn viên tham gia hoạt động; Sổ ghi nhận điểm thi đua tuần/tháng với các sự kiện cộng/trừ điểm và lý do minh bạch; Bục vinh danh thi đua (Podium Hạng 1, 2, 3); Trình tạo Bảng vàng danh hiệu 4 bước; Tin tức và video chuyên mục Đoàn.
- **Sản phẩm bàn giao:**
  - Backend: `YouthBranch`, `YouthMember`, `YouthActivity`, `ActivityAttendance`, `YouthEmulation`, `YouthEmulationLog`, `SchoolAchievement`.
  - REST API: `/api/v1/youth/overview`, `/api/v1/youth/members/*`, `/api/v1/youth/branches/*`, `/api/v1/youth/activities/*`, `/api/v1/youth/emulation/*`, `/api/v1/youth/articles/*`, `/api/v1/youth/videos/*`, `/api/v1/principal/achievements/*`.
  - Frontend: Phân hệ Đoàn trường tái cấu trúc, Bảng xếp hạng thi đua nề nếp toàn trường, Giao diện bục vinh danh cấp bậc học sinh, Stepper 4 bước bình xét Bảng vàng danh hiệu, Kênh truyền thông video thanh niên.
- **Cổng nghiệm thu:**
  - *Backend:* Bảng thi đua nề nếp tính toán chính xác điểm gốc + điểm thưởng - điểm phạt; mọi thao tác cộng trừ điểm đều bắt buộc lưu vết kiểm toán (`youth_audit_logs`); chỉ vai trò Đoàn trường, BGH và Admin mới được duyệt hoạt động.
  - *Frontend:* Bảng xếp hạng cập nhật thời gian thực; giao diện bục vinh danh và Bảng vàng trang trọng, tôn vinh học sinh.
  - *Kiểm thử:* Kiểm thử tính toán điểm thi đua tự động; kiểm thử quyền hạn cập nhật nề nếp của sao đỏ / cán bộ Đoàn.

---

### M10 — HỆ THỐNG THÔNG BÁO, HỘP THƯ EMAIL, THỐNG KÊ & AUDIT TRAIL
- **Mục tiêu:** Trung tâm thông báo đa kênh trong hệ thống (Notification Inbox) và chuyển tiếp Email (SMTP / Mailpit); đánh dấu đã đọc/chưa đọc; Bảng điều khiển thống kê chuyên sâu theo phạm vi (BGH: KPI toàn trường, tỷ lệ học lực, tỷ lệ chuyên cần; Giáo vụ: tiến độ nhập điểm, thời khóa biểu; Giáo viên: bài tập nộp, lịch dạy; Học sinh: thông báo cá nhân); Trình xem nhật ký kiểm toán toàn hệ thống (System Audit Trail).
- **Sản phẩm bàn giao:**
  - Backend: `Notification`, `NotificationDelivery`, `SiteStatistic`, `AuditLog`.
  - Worker bất đồng bộ gửi Email qua hàng đợi nội bộ; cơ chế đếm lượt truy cập website an toàn chống spam.
  - REST API: `/api/v1/notifications/*`, `/api/v1/reports/*`, `/api/v1/public/site-stats/*`, `/api/v1/admin/audit-logs/*`.
  - Frontend: Chuông thông báo trên thanh điều hướng với popup xem nhanh; Trang danh sách thông báo đầy đủ; Báo cáo thống kê trực quan; Màn hình giám sát nhật ký bảo mật cho Quản trị viên.
- **Cổng nghiệm thu:**
  - *Backend:* Sự kiện quan trọng tự động sinh thông báo và audit log; gửi email không làm nghẽn luồng xử lý chính (async execution).
  - *Frontend:* Chuông thông báo hiển thị đúng số lượng tin chưa đọc; số liệu thống kê phản ánh chính xác từ cơ sở dữ liệu.
  - *Kiểm thử:* Kiểm thử gửi email qua Mailpit; kiểm thử hiệu năng truy vấn báo cáo thống kê trên cơ sở dữ liệu lớn.

---

### M11 — PIPELINE TRI THỨC, RAG TRỢ LÝ AI BẢO VỆ NGUỒN 2 LỚP
- **Mục tiêu:** Xây dựng dịch vụ ingestion tài liệu số (PDF, DOCX, thông báo HTML) vào kho vector `pgvector` sử dụng mô hình embedding chuẩn; Trợ lý hỏi đáp thông minh tuân thủ nghiêm ngặt quy trình 2 lớp: **Retrieve → Authorize (Java) → Generate (Python LLM) → Revalidate (Java)**; Tự động trích dẫn nguồn có phiên bản; Từ chối trung thực khi thiếu dữ liệu; Ngăn chặn triệt để rò rỉ dữ liệu hồ sơ cá nhân vào kho tài liệu dùng chung.
- **Sản phẩm bàn giao:**
  - Python AI Service: Ingestion pipeline với bộ chia nhỏ văn bản (chunking) nhận biết tokenizer; Tìm kiếm kết hợp (Hybrid Search: Vector L2 distance + Keyword BM25) với thuật toán Reciprocal Rank Fusion (RRF); Tích hợp mô hình OpenAI Responses API snapshot `gpt-4.1-mini-2025-04-14` (cấu hình qua biến môi trường).
  - Java Business Layer: Phát hành token ngữ cảnh dịch vụ có chữ ký số chuẩn JWT/JWS (issuer, audience, expiry <= 60s, request body hash, authorized source revisions; xác thực qua thư viện chuẩn nimbus-jose-jwt / PyJWT); Bộ lọc kiểm tra hiệu lực tài liệu và quyền truy cập trước khi gửi context cho LLM; Kiểm tra tái thẩm tra nguồn trích dẫn trước khi trả lời người dùng. Chi tiết kiểm thử triển khai thuộc M11.
  - REST API: `/api/v1/ai/ask`, `/api/v1/ai/summarize`, `/api/v1/ai/draft-announcement`, `/internal/ai/*`.
  - Frontend: Cửa sổ Chatbot AI tích hợp thông minh trên Cổng thông tin (có hiển thị chip trích dẫn nguồn, phiên bản văn bản, nút mở tài liệu gốc, đánh giá câu trả lời).
- **Cổng nghiệm thu:**
  - *Bảo mật:* Tuyệt đối không để lộ dữ liệu ngoài quyền hạn (Zero unauthorized disclosure) trên bộ kiểm thử bảo mật đã định nghĩa (đây là cổng kiểm soát cứng - hard gate); tài liệu bị thu hồi hoặc hết hạn lập tức không xuất hiện trong câu trả lời dù LLM đã tạo xong; thông tin điểm và chuyên cần tuyệt đối không nằm trong vector corpus.
  - *Chất lượng:* Đánh giá trên bộ 240 câu hỏi chuẩn bám sát mục tiêu ban đầu của kế hoạch gốc: tỷ lệ câu hỏi trả lời được có độ đúng >= 85%; ít nhất 90% nguồn trích dẫn hỗ trợ nội dung tương ứng. Năng lực từ chối câu hỏi ngoài phạm vi được đo kiểm thực tế, không cam kết võ đoán 100%.
  - *Kiểm thử:* Kiểm thử kịch bản thu hồi tài liệu giữa chừng (mid-request revocation); kiểm thử tấn công Prompt Injection qua tài liệu tải lên.

---

### M12 — NGHIÊN CỨU HỌC ĐA NHỊP NESTED LEARNING (3-MLP 1/4/8) & ĐÁNH GIÁ
- **Mục tiêu:** Hiện thực hóa trọn vẹn mô hình nghiên cứu khoa học đề cương: Bộ mã hóa cố định `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` (384 chiều, L2 norm); Ba khối mạng MLP độc lập `384 → 128 → ReLU → 8` học theo 3 nhịp cập nhật minibatch: Khối 1 (sau mỗi 1 minibatch), Khối 2 (sau mỗi 4 minibatch), Khối 3 (sau mỗi 8 minibatch); Tổng hợp trung bình xác suất (1/3 mỗi khối); Bộ dữ liệu 1.200 mẫu gán nhãn + 120 câu OOD phân tách cách ly nhóm tình huống (Group-Split Isolation); Thực nghiệm đối chứng 7 cấu hình trên 3 hạt ngẫu nhiên (seeds 42, 43, 44); Đo lường Macro-F1, Forgetting, độ trễ và kích thước checkpoint; Tích hợp quy trình phê duyệt phản hồi từ người dùng vào dữ liệu huấn luyện.
- **Sản phẩm bàn giao:**
  - Python Research Module: `ai-service/app/research/{model,dataset,trainer,evaluator}.py`.
  - Dữ liệu nghiên cứu: `ai-service/data/{train,val,test,ood}.json` được cô lập theo nhóm tình huống.
  - Quản trị mô hình: Serialization checkpoint lưu đầy đủ weights, optimizer states, counters và pending buffers.
  - REST API: `/api/v1/ai/route`, `/api/v1/ai/feedback`, `/internal/ai/route`, `/internal/ai/approved-feedback`.
  - Frontend: Giao diện Quản trị viên Nghiên cứu AI (xem bảng so sánh baseline, ma trận nhầm lẫn Confusion Matrix, biểu đồ Forgetting qua các pha học, màn hình duyệt nhãn phản hồi).
- **Cổng nghiệm thu:**
  - *Tính đúng đắn & Khoa học:* Không có rò rỉ dữ liệu giữa tập huấn luyện và kiểm thử; quy trình đánh giá hoàn toàn dựa trên tập validation để chọn ngưỡng từ chối và checkpoint tối ưu; báo cáo trung thực kết quả của cả 7 cấu hình và 3 seed (bao gồm cả kết quả âm nếu có); không đặt điều kiện bắt buộc cấu hình đa nhịp 1/4/8 phải vượt mọi baseline.
  - *Mục tiêu định lượng:* Mục tiêu ban đầu Macro-F1 định tuyến đạt từ 0.80 trở lên.
  - *Tích hợp:* Tính năng gợi ý phòng ban hoạt động ổn định trên biểu mẫu tiếp nhận trực tuyến với thời gian phản hồi CPU < 50ms.
  - *Kiểm thử:* Bộ kiểm thử tự động xác minh tính toàn vẹn của checkpoint, bộ đếm nhịp cập nhật và cơ chế xóa buffer đúng chu kỳ.

---

### M13 — TÍCH HỢP TOÀN DIỆN, LOẠI BỎ RUNTIME CŨ, TẢI & ĐÓNG GÓI BÀN GIAO
- **Mục tiêu:** Hoàn thiện 100% chuyển đổi mã nguồn TypeScript trên toàn bộ frontend (kết thúc lộ trình chuyển đổi dần bắt đầu từ M01); loại bỏ hoàn toàn mã nguồn Express/SQLite cũ khỏi môi trường chạy chính (giữ lại file zip nguyên bản làm tài liệu tham khảo); Kiểm thử hồi quy toàn diện E2E bằng Playwright; Kiểm thử tải (50 người dùng đồng thời cho nghiệp vụ, 5 yêu cầu đồng thời cho AI); Kiểm thử sao lưu và khôi phục cơ sở dữ liệu (`backup & restore drill`); Hoàn thiện tài liệu hướng dẫn cài đặt, tài liệu vận hành và đóng gói sản phẩm bảo vệ đồ án.
- **Sản phẩm bàn giao:**
  - Toàn bộ frontend không còn phụ thuộc vào server Node.js cổng 5000; tệp `.env` sản xuất chuẩn mực; mã nguồn frontend 100% TypeScript.
  - Kịch bản kiểm thử tải k6 / Locust và biên bản đo kiểm p95 latency.
  - Kịch bản tự động sao lưu Postgres và MinIO kèm biên bản diễn tập khôi phục thành công.
  - Bộ tài liệu bàn giao đồ án: Báo cáo kỹ thuật 6 chương, Slide thuyết trình, Video demo kịch bản 10 bước, Hướng dẫn cài đặt mới `HUONG-DAN-TRIEN-KHAI.md`.
- **Cổng nghiệm thu:**
  - *Hiệu năng:* p95 thời gian phản hồi API nghiệp vụ < 1.0 giây với 50 người dùng đồng thời, tỷ lệ lỗi < 1%; p95 phản hồi RAG < 15 giây với 5 yêu cầu đồng thời.
  - *Khôi phục:* Khôi phục toàn bộ hệ thống từ bản sao lưu thành công trong vòng dưới 15 phút, dữ liệu toàn vẹn 100%.
  - *Đóng gói:* Khởi chạy toàn bộ hệ thống từ repository sạch chỉ với 1 lệnh `docker compose up -d` và chạy seed dữ liệu mẫu thành công.

---

## 3. CHI TIẾT CÁC CỔNG NGHIỆM THU THEO PHÂN LỚP (ACCEPTANCE GATE SPECIFICATION)

Để đảm bảo kỷ luật kỹ thuật "Ponytail" — giải pháp tối giản, dứt khoát, chất lượng cao nhất và không nợ kỹ thuật:

| Phân lớp | Tiêu chí Nghiệm thu Bắt buộc tại mỗi Mô-đun |
| :--- | :--- |
| **Backend (Java / Python)** | • 100% mã nguồn tuân thủ Spring Boot 4.1.1 & Java 21 LTS.<br>• Quản trị cấu trúc DB bằng Flyway: các bản migration có phiên bản (`V__*.sql`) chỉ áp dụng một lần duy nhất theo thứ tự; khi khởi động lại, Flyway kiểm tra tính toàn vẹn (checksum) và bảo toàn cơ sở dữ liệu hiện có, tuyệt đối không chạy lại SQL đã áp dụng. Tác vụ seed dữ liệu mẫu tổng hợp (synthetic seed) được phân tách độc lập và có thể chạy lặp lại.<br>• Kiểm tra hợp lệ dữ liệu (Bean Validation) tại mọi DTO đầu vào.<br>• Xử lý ngoại lệ tập trung (ControllerAdvice) trả về chuẩn RFC 7807 Problem Details.<br>• Phân quyền hai lớp (Role + Scope) được kiểm tra tại tầng Service/Repository.<br>• Mọi sửa đổi dữ liệu quan trọng đều ghi Outbox Event và Audit Log trong cùng giao dịch. |
| **Frontend (React 19 / Vite 8)** | • Lộ trình chuyển đổi TypeScript tiệm tiến: Khung M01 hỗ trợ cả JSX cũ được kế thừa và TypeScript mới; từ M02 đến M12 từng mô-đun được chuyển hóa hoàn toàn sang TypeScript; đạt 100% TypeScript nghiêm ngặt tại M13.<br>• Giao diện xây dựng trên Ant Design kết hợp Tailwind CSS, tương thích hoàn toàn trên Desktop, Tablet và Mobile.<br>• Mọi trạng thái biểu mẫu đều có hiển thị trực quan: Đang tải (Skeleton/Spinner), Lỗi (Alert/Notification), Trống dữ liệu (Empty State), và Thiếu quyền (403 Result).<br>• Quản trị trạng thái từ xa bằng TanStack Query với cơ chế invalidation chuẩn xác.<br>• Giao tiếp API sử dụng cookie phiên và đính kèm CSRF token; không lưu trữ token nhạy cảm trong localStorage. |
| **Kiểm thử & Bằng chứng** | • Kiểm thử đơn vị (Unit Test) cho mọi nghiệp vụ tính toán (điểm TB demo, thi đua, công thức).<br>• Kiểm thử tích hợp (Integration Test) với Testcontainers (PostgreSQL, Redis).<br>• Kiểm thử luồng giao diện chính bằng Playwright.<br>• Báo cáo kiểm thử tự động ghi nhận số lượng pass/fail minh bạch, giữ lại kết quả âm và không làm giả kết quả kiểm thử. |
