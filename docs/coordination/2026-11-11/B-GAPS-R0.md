# BÁO CÁO PHÂN TÍCH KHOẢNG TRỐNG VÀ ĐỐI SOÁT CHỨC NĂNG (B-GAPS)

**Mã tài liệu:** `docs/coordination/2026-11-11/B-GAPS.md`  
**Nhiệm vụ:** AGY-B — T01: Đối soát 144 chức năng và bằng chứng  
**Baseline kiểm chiếu:** `PVH-20261111-HANDOFF-01` (Snapshot 562 files, SHA256 đối chiếu tại `D:/pvh-handoff-20261111/baseline`)  
**Người thực hiện:** AGY-B (Profile B)  
**Nguyên tắc triển khai:** Lazy Senior Dev (Ponytail) — Nhận diện chính xác căn nguyên lỗi từ mã nguồn thật, đề xuất giải pháp tối giản, không tái tạo mã thừa, bảo vệ ranh giới bảo mật và toàn vẹn dữ liệu.

---

## 1. TỔNG QUAN KẾT QUẢ ĐỐI SOÁT

Qua quá trình đối soát chi tiết 144 tính năng (`FEAT-M01-01` đến `FEAT-M13-07`) và 144 ca kiểm thử chấp nhận (`TC-M01-01` đến `TC-M13-07`) trên toàn bộ mã nguồn `backend/` (Java 21, Spring Boot), `frontend/` (React 19, TypeScript, Ant Design) và `ai-service/` (Python 3.12, FastAPI), kết quả hiện trạng được phân loại như sau:

| Trạng thái hiện thực (Implementation State) | Số lượng | Tỷ lệ (%) | Ý nghĩa kỹ thuật |
| :--- | :---: | :---: | :--- |
| **PRESENT** (Đã có mã nguồn nghiệp vụ) | **129** | **89.6%** | Đã có Controller, Service, Repository JPA, Schema DB và UI tương ứng |
| **PARTIAL** (Đã có một phần, còn khoảng trống) | **14** | **9.7%** | Đã có khung logic nhưng thiếu thao tác cụ thể hoặc phụ thuộc hạ tầng cũ |
| **ABSENT** (Chưa hiện thực) | **1** | **0.7%** | `FEAT-M11-10` (Công cụ trợ lý cá nhân tra cứu điểm/chuyên cần qua mẫu Java) |
| **NEEDS_VERIFICATION** | **0** | **0.0%** | Toàn bộ 144 tính năng đều đã được định vị mã nguồn cụ thể |
| **TỔNG CỘNG** | **144** | **100.0%** | Khớp 100% danh mục 13 Modules (7/14/9/8/11/16/9/13/17/12/11/10/7) |

---

## 2. PHÂN LOẠI 1: CÁC KHOẢNG TRỐNG VÀ LỖI ĐÃ CHỨNG MINH TĨNH QUA MÃ NGUỒN (STATIC PROVEN GAPS)

### GAP-01: Thiếu thao tác Xóa / Ngừng theo dõi học sinh (FEAT-M03-05, FEAT-M03-09)
- **Vị trí phát hiện:**
  - Backend: `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/academic/controller/AcademicController.java:59-65`, `AcademicService.java:212-225`.
  - Frontend: `frontend/src/pages/portal/AcademicPage.tsx:164-165`, `frontend/src/api/academic.ts:20-21`.
- **Hành vi quan sát:**
  - `AcademicController` chỉ cung cấp `GET /students`, `POST /students`, `PUT /students/{id}`, `POST /students/{id}/enrollments`. Hoàn toàn không có `@DeleteMapping("/students/{id}")` hoặc endpoint cập nhật trạng thái học sinh sang ngừng theo dõi (`TRANSFERRED_OUT`, `DROPPED`, `GRADUATED`).
  - Trên giao diện `AcademicPage.tsx:165`, cột hành động của bảng học sinh chỉ có 2 nút: `<Button onClick={() => setEditing(r)}>Sửa</Button>` và `<Button onClick={() => setTransfer(r)}>Xếp/chuyển lớp</Button>`. Không có nút xóa hoặc chuyển trạng thái.
- **Phân tích rủi ro & Cách sửa tối thiểu (Ponytail):**
  - *Rủi ro:* Nếu xóa cứng bản ghi học sinh (`DELETE FROM students`), cơ sở dữ liệu sẽ vi phạm ràng buộc khóa ngoại với các bảng điểm số (`scores`), điểm danh (`attendance_records`), bài tập nộp (`student_submissions`).
  - *Cách sửa tối thiểu:* Bổ sung endpoint `PUT /api/v1/students/{id}/status` hoặc `DELETE /api/v1/students/{id}` thực hiện chuyển trạng thái enrollment sang `TRANSFERRED_OUT` hoặc `DROPPED`, tự động giảm `student_count` của lớp tương ứng, ghi nhận vào `audit_events`, không xóa cứng dữ liệu lịch sử.
- **Mức ưu tiên:** `P1` | **Owner đề xuất:** AGY-A (Backend) & AGY-B (Frontend UI) | **Ticket:** `T12`
- **Nghiệm thu:** Chuyển trạng thái học sinh sang `TRANSFERRED_OUT`: sĩ số lớp giảm -1; học sinh không còn trong danh sách active; lịch sử học tập được bảo toàn.

---

### GAP-02: Cơ chế Quản lý danh mục bài viết là Upsert/Active, thiếu DELETE (FEAT-M06-14)
- **Vị trí phát hiện:**
  - Backend: `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/content/controller/ContentController.java:50-51`, `ContentService.java:59-64`.
  - Frontend: `frontend/src/api/content.ts`, `frontend/src/pages/portal/ContentPage.tsx`.
- **Hành vi quan sát:**
  - Trong Express ZIP cũ, `FEAT-M06-14` hỗ trợ `GET, POST, DELETE /api/admin/categories`.
  - Trong Java backend hiện tại, quản lý danh mục chỉ có `GET /admin/categories` và `POST /admin/categories` (nhận `CategoryInput(id, name, active)`). `ContentService.saveCategory` thực hiện upsert: tìm category theo ID, nếu chưa có thì tạo mới, nếu có thì cập nhật `name` và cờ `active`. Không có endpoint `DELETE` danh mục.
  - Khi một danh mục được đặt `active = false`:
    1. Query bài viết công khai `publicPosts` lập tức lọc bỏ: `cb.isTrue(root.get("category").get("active"))` (`ContentService.java:48`).
    2. Scheduler xuất bản bài viết hẹn giờ `publishDue` tự động hủy xuất bản: `post.setStatus("WITHDRAWN"); event("SYSTEM","CONTENT_PUBLICATION_CANCELLED",post)` (`ContentService.java:132`).
- **Phân tích rủi ro & Cách sửa tối thiểu:**
  - Thiết kế dùng cờ `active` (Soft-deactivate) là an toàn vì xóa cứng danh mục sẽ làm mồ côi hoặc vi phạm khóa ngoại của các bài viết đã xuất bản.
  - Cần chuẩn hóa tài liệu và giao diện để người dùng quản trị hiểu rõ: muốn "xóa" danh mục thì chuyển cờ `active = false`. Nếu thực sự cần endpoint `DELETE`, chỉ cho phép xóa khi danh mục không chứa bất kỳ bài viết nào (`countByCategoryId == 0`).
- **Mức ưu tiên:** `P2` | **Owner đề xuất:** AGY-B | **Ticket:** `T18`
- **Nghiệm thu:** Chuyển danh mục sang không hoạt động (`active=false`): toàn bộ bài viết thuộc danh mục đó biến mất khỏi cổng công khai; mở lại active: bài viết hiển thị bình thường.

---

### GAP-03: Thao tác DELETE bài viết thực chất là Withdraw (Thu hồi) và bắt buộc Request Body (FEAT-M06-13)
- **Vị trí phát hiện:**
  - Backend: `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/content/controller/ContentController.java:46`, `ContentService.java:122-126`.
  - Frontend: `frontend/src/api/content.ts:14`.
- **Hành vi quan sát:**
  - Tại dòng 46 `ContentController.java`:
    ```java
    @DeleteMapping("/admin/articles/{id}")
    public ApiResponse<PostDto> remove(@PathVariable Long id, @Valid @RequestBody TransitionInput r, Authentication a) {
        return ApiResponse.ok(service.withdraw(id, r, p(a)));
    }
    ```
  - Điểm bất thường 1: Endpoint `@DeleteMapping` lại yêu cầu `@Valid @RequestBody TransitionInput r`. Nhiều thư viện HTTP client chuẩn, proxy, hoặc cấu hình trình duyệt tự động loại bỏ body của HTTP DELETE, dẫn tới lỗi `400 Bad Request` (thiếu request body).
  - Điểm bất thường 2: Thao tác `remove` thực chất gọi `service.withdraw`, chỉ chuyển `post.setStatus("WITHDRAWN")`. Bài viết không bao giờ bị xóa khỏi cơ sở dữ liệu.
  - Điểm bất thường 3: Frontend `frontend/src/api/content.ts:14` chỉ định nghĩa hàm `withdraw` gọi `PUT /admin/articles/${id}/withdraw`, hoàn toàn không có hàm gọi `DELETE /admin/articles/${id}`.
- **Phân tích rủi ro & Cách sửa tối thiểu:**
  - Sửa `ContentController`: Cho phép `@RequestBody(required = false) TransitionInput r` trên `@DeleteMapping`, nếu không có body thì lấy lý do mặc định ("Yêu cầu xóa bài").
  - Nếu bài viết ở trạng thái `DRAFT` hoặc `WITHDRAWN`, cho phép xóa vật lý hoặc chuyển cờ `is_deleted = true`.
- **Mức ưu tiên:** `P1` | **Owner đề xuất:** AGY-B | **Ticket:** `T18`
- **Nghiệm thu:** Gọi `DELETE /api/v1/admin/articles/{id}` qua fetch/curl không truyền body không bị lỗi 400; bài viết chuyển trạng thái thu hồi hoặc xóa an toàn.

---

### GAP-04: Thiếu màn hình hiển thị Thời khóa biểu ma trận theo Lớp & Tuần (FEAT-M05-10)
- **Vị trí phát hiện:**
  - Backend: `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/grading/controller/GradeController.java:35-39`, `ScheduleService.java:57-75`.
  - Frontend: `frontend/src/pages/portal/GradesPage.tsx:112-163`, `frontend/src/api/grading.ts:12`.
- **Hành vi quan sát:**
  - Backend đã hỗ trợ entity `SchoolSchedule` và API `GET /api/v1/schedules/{kind}` với các bộ lọc `classId`, `from`, `to`.
  - Tuy nhiên, trên giao diện frontend `GradesPage.tsx:114`, component `Schedules` chỉ gọi `api.schedules(kind, page)` mà không truyền `classId`, hiển thị danh sách dạng bảng phân trang đơn thuần.
  - Hoàn toàn thiếu màn hình ma trận thời khóa biểu theo tuần (Thứ 2 đến Thứ 7, Tiết 1 đến Tiết 5) cho từng lớp học như đặc tả `FEAT-M05-10` và prototype cũ `AcademicAffairsPortal.jsx:51`. Học sinh và phụ huynh vào cổng không có chỗ xem thời khóa biểu tuần của lớp mình.
- **Phân tích rủi ro & Cách sửa tối thiểu:**
  - Bổ sung component hiển thị ma trận Thời khóa biểu tuần trên Cổng học vụ (`AcademicPage`) và Cổng học sinh (`StudentPortalPage`), gọi API `GET /schedules/teaching?classId=...` và ánh xạ dữ liệu theo `dayOfWeek` và `periodNumber`.
- **Mức ưu tiên:** `P2` | **Owner đề xuất:** AGY-A (Backend query) & AGY-B (Frontend matrix view) | **Ticket:** `T16`
- **Nghiệm thu:** Chọn lớp 12A1 và tuần học: giao diện hiển thị đúng ma trận các môn học từ Tiết 1 đến Tiết 5 trong tuần.

---

### GAP-05: Hoàn toàn thiếu Công cụ Trợ lý cá nhân qua Java API mẫu (FEAT-M11-10)
- **Vị trí phát hiện:**
  - Backend: `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/ai/AiController.java:23-25`, `AiService.java:17-32`.
- **Hành vi quan sát:**
  - `FEAT-M11-10` yêu cầu: Trợ lý AI có khả năng trả lời thông tin cá nhân (tra cứu điểm, số buổi chuyên cần của chính học sinh hoặc con đã xác minh) bằng cách gọi trực tiếp Java API an toàn theo mẫu template bảo mật, tách biệt 100% với luồng Python RAG nhằm chống rò rỉ PII.
  - Hiện tại, `AiController` và `AiService` chỉ hiện thực duy nhất luồng RAG tri thức nhà trường (`ai.call("retrieve") -> guard.authorize -> ai.call("generate") -> guard.revalidate`).
  - Khi học sinh hoặc phụ huynh hỏi các câu như "Học kỳ này em có bao nhiêu điểm 10 môn Toán?" hoặc "Hôm nay con tôi có đi học không?", hệ thống đưa toàn bộ câu hỏi vào RAG, tìm không thấy chunk tài liệu quy chế nào và trả về `Chưa có nguồn được phép hỗ trợ câu hỏi này` (`refused=true`).
- **Phân tích rủi ro & Cách sửa tối thiểu:**
  - Đây là tính năng duy nhất trong 144 tính năng ở trạng thái `ABSENT`.
  - Cần bổ sung bộ phân loại ý định cục bộ trong Java (hoặc tích hợp intent classifier từ Python): nếu nhận diện câu hỏi tra cứu dữ liệu cá nhân (`PERSONAL_GRADE`, `PERSONAL_ATTENDANCE`), hệ thống bỏ qua RAG và gọi trực tiếp `GradeService.studentGrades` hoặc `AttendanceService`, ghép kết quả vào mẫu câu trả lời chuẩn bảo mật.
- **Mức ưu tiên:** `P1` | **Owner đề xuất:** AGY-B (Chủ trì luồng công cụ) & AGY-A (Hỗ trợ API) | **Ticket:** `T30`
- **Nghiệm thu:** Học sinh đăng nhập hỏi điểm môn Toán: Java trả lời đúng số điểm của học sinh mà không gửi dữ liệu học sinh sang service AI ngoài.

---

### GAP-06: Dữ liệu mẫu (DemoDataSeeder) thiếu vai trò và kịch bản phân quyền chéo (T09)
- **Vị trí phát hiện:**
  - Backend: `backend/src/main/java/vn/edu/thptphanvanhon/backend/core/seed/DemoDataSeeder.java:88-156, 199-225`.
- **Hành vi quan sát:**
  - `DemoDataSeeder` hiện tại chỉ tạo đúng 6 danh tính cơ bản:
    1. `admin` (Quản trị kỹ thuật)
    2. `principal` (Hiệu trưởng)
    3. `gv_chunhiem` (GVCN lớp DEMO-12A1)
    4. `gv_bomon` (GV Toán)
    5. `student` (Học sinh DEMO-HS-001)
    6. `guardian` (Phụ huynh đã xác minh)
  - Hoàn toàn thiếu các vai trò persona theo quy định của `TEST-PLAN.md` và `AGY-BACKLOG`:
    - `giaovu_pvh` (Cán bộ Giáo Vụ - `P-GIAOVU`)
    - `giamthi_pvh` (Cán bộ Giám Thị - `P-GIAMTHI`)
    - `van_phong` (Cán bộ Văn Phòng nhà trường)
    - `thu_thu` (Cán bộ Thư Viện)
    - `doan_truong` (Cán bộ Đoàn Thanh Niên - `P-DOAN`)
    - `P-PARENT` (Phụ huynh chưa xác minh để test chặn truy cập)
  - Về mặt dữ liệu học vụ: Seeder chỉ tạo duy nhất 1 lớp (`DEMO-12A1`), 1 học sinh (`DEMO-HS-001`), 1 môn (`TOAN`). Do đó không thể thực hiện các bài test phân quyền chéo (Cross-scope: giáo viên lớp này không sửa điểm lớp kia) và không thể chạy kiểm thử phòng Live Quiz 40 học sinh (`TC-M08-09`).
- **Phân tích rủi ro & Cách sửa tối thiểu:**
  - Bổ sung vào `DemoDataSeeder` các tài khoản cán bộ còn thiếu, tạo thêm lớp `DEMO-11A2`, môn `VAN`, tài khoản học sinh thứ hai và phụ huynh chưa liên kết.
  - Chuẩn bị fixture 40 học sinh độc lập cho bài test Live Quiz.
- **Mức ưu tiên:** `P1` | **Owner đề xuất:** AGY-B | **Ticket:** `T09`
- **Nghiệm thu:** Bật profile `demo`: tạo đủ tất cả vai trò persona; đăng nhập được bằng từng tài khoản; thực hiện được các ca kiểm tra chặn truy cập chéo.

---

### GAP-07: Các thành phần phụ thuộc ngầm vào Redis và Docker cần loại bỏ (P1)
- **Vị trí phát hiện:**
  - Java Backend:
    - `backend/pom.xml:53-57`: `spring-boot-starter-data-redis` và `spring-session-data-redis`.
    - `backend/src/main/resources/application.yml:37-44`: cấu hình `spring.session.store-type: redis` và host `localhost:6379`.
    - `backend/src/main/java/.../core/security/PublicRateLimiter.java:4-18`: gọi `StringRedisTemplate` và Redis Lua script.
    - `backend/src/main/java/.../modules/reporting/service/SiteStatisticsService.java:5-19`: gọi `StringRedisTemplate` tính online và visitor hit counter.
  - Python AI Service:
    - `ai-service/app/main.py:41-93`: endpoint `/health/ready` probe gọi `check_redis_health()`, trả về HTTP 503 degraded nếu không có Redis.
    - `ai-service/app/security.py:35`: `consume_nonce()` lưu trữ và kiểm tra nonce một lần trên Redis.
    - `ai-service/app/worker.py:14-45`, `ai_api.py:39-40`, `tasks.py:8-9`: dùng hàng đợi Python RQ kết nối Redis.
    - `ai-service/tests/test_live_redis.py`, `test_worker.py`: kịch bản test yêu cầu kết nối Redis server thật.
  - Scripts & Tài liệu:
    - `CHAY-WEB-DEMO.bat:28-44`: kiểm tra Docker Desktop, khởi động Docker Desktop và chạy `docker compose ... up -d postgres redis mailpit`.
    - `SETUP.md:79-91`: hướng dẫn người dùng chạy Docker Desktop.
    - `frontend/src/pages/portal/PortalDashboardPage.tsx:87`: giao diện in dòng chữ cứng *"Phiên làm việc phân quyền theo chuẩn Spring Session & Redis"*.
- **Phân tích rủi ro & Cách sửa tối thiểu (Gói công việc P1):**
  - Java: Thay thế `spring-session-data-redis` bằng `spring-session-jdbc`, lưu phiên vào bảng `spring_session` trong PostgreSQL (T03).
  - Rate Limiter & Site Stats: Thay thế Redis scripts bằng bảng đếm trong PostgreSQL sử dụng `INSERT ... ON CONFLICT DO UPDATE` nguyên tử (T04).
  - Python: Thay thế nonce Redis bằng bảng `ai_nonces` trong PostgreSQL; thay thế RQ bằng hàng đợi polling bảng `ai_ingestion_jobs` trong PostgreSQL (T05, T06).
  - Launcher: Thay thế `CHAY-WEB-DEMO.bat` bằng script native Windows khởi động trực tiếp Java, Vite và Python không gọi Docker (T08).
  - Giao diện: Xóa bỏ dòng chữ nhắc Redis trong `PortalDashboardPage.tsx` và type `redis` trong `types/api.ts` (T27).
- **Mức ưu tiên:** `P0` (Blocker cho mục tiêu gỡ bỏ Docker/Redis) | **Owner đề xuất:** AGY-A (Chủ trì hạ tầng) | **Ticket:** `T02`, `T03`, `T04`, `T05`, `T06`, `T08`
- **Nghiệm thu:** Khởi động hệ thống trên máy sạch không có Docker Desktop và Redis trong PATH; 100% chức năng hoạt động bình thường; không mở port 6379.

---

### GAP-08: Tiêu đề tài liệu TEST-PLAN.md ghi 96 ca kiểm thử trong khi thực tế có 144 ca duy nhất
- **Vị trí phát hiện:**
  - `docs/implementation/TEST-PLAN.md:18`: *"Kế hoạch kiểm thử này xác định 96 ca kiểm thử chấp nhận cụ thể..."*
  - `docs/implementation/TEST-PLAN.md:54`: *"## 3. DANH MỤC 96 CA KIỂM THỬ CHẤP NHẬN THEO MODULE (M01 - M13)"*
  - `docs/implementation/TEST-PLAN.md:294`: *"### 4.1. Tổng số ca kiểm thử nghiệm thu chấp nhận: 144 Ca kiểm thử (TC-M01-01 đến TC-M13-07)"*
- **Hành vi quan sát:**
  - Khi đếm thực tế các bảng kiểm thử từ Module M01 đến M13 trong `TEST-PLAN.md`, có chính xác **144 ca kiểm thử duy nhất** (`TC-M01-01` đến `TC-M13-07`), khớp 1-1 với 144 tính năng trong `FEATURE-MATRIX.md`.
  - Phân bổ theo 13 module: 7 + 14 + 9 + 8 + 11 + 16 + 9 + 13 + 17 + 12 + 11 + 10 + 7 = 144.
  - Con số "96" tại dòng 18 và dòng 54 là vết tích từ bản nháp ban đầu trước khi Worker B bổ sung đầy đủ các kịch bản cho phân hệ Đoàn trường, LMS và Nghiên cứu.
- **Quy tắc xử lý:**
  - Theo chỉ đạo của AGY-B-T01: Worker B **không tự ý chỉnh sửa tệp `TEST-PLAN.md` cũ** để bảo toàn tính toàn vẹn của baseline và quyền sở hữu tệp; chỉ ghi nhận chính xác sai lệch này vào báo cáo `B-T01-REPORT.md` và `B-GAPS.md` để Điều phối viên / Codex cập nhật tập trung.
- **Mức ưu tiên:** `P3` | **Owner đề xuất:** Codex điều phối | **Ticket:** Đồng bộ tài liệu

---

## 3. PHÂN LOẠI 2: CÁC NGHI VẤN CẦN KIỂM CHỨNG TRÊN MÔI TRƯỜNG LIVE (SUSPECTED LIVE VERIFICATION NEEDED)

Bên cạnh các lỗi đã xác minh qua phân tích mã nguồn tĩnh, có những khía cạnh bắt buộc phải chạy trên môi trường PostgreSQL native và browser thật để kết luận:

| Mã nghi vấn | Phân hệ / Tính năng | Mô tả nghi vấn cần kiểm chứng live | Điều kiện và kịch bản nghiệm thu live | Ticket liên quan |
| :--- | :--- | :--- | :--- | :---: |
| **SUSP-01** | M04, M05 — Cập nhật cạnh tranh (Concurrency) | Khả năng xử lý khi 10 giáo viên cùng lưu điểm hoặc điểm danh đồng thời: liệu cơ chế Optimistic Locking trên PostgreSQL native có trả đúng HTTP 409 Conflict mà không làm sai lệch dữ liệu hay nuốt lỗi im lặng? | Chạy kịch bản đa luồng (10 threads) cùng cập nhật điểm 1 học sinh với cùng 1 version ban đầu: 1 request thành công, 9 requests còn lại nhận 409 Conflict. | `T14`, `T15` |
| **SUSP-02** | M01, M02 — Bền vững phiên làm việc JDBC qua Restart | Khi máy chủ Spring Boot khởi động lại hoặc tắt đột ngột, phiên làm việc lưu trong bảng `spring_session` có phục hồi thông suốt cho người dùng không? | Người dùng đăng nhập -> khởi động lại tiến trình backend -> người dùng F5 trên trình duyệt: phiên làm việc vẫn duy trì, không bị đăng xuất. | `T03`, `T10` |
| **SUSP-03** | M06, M10 — Hàng đợi nạp và gửi Email Native qua Restart | Khi Mailpit bị tắt hoặc quá tải, các email trong bảng `mail_queue` có được lưu trữ bền vững và tự động gửi lại (retry with backoff) khi Mailpit hoạt động trở lại không? | Đăng ký tài khoản khi Mailpit tắt; bật Mailpit; scheduler quét và gửi thành công email kích hoạt. | `T25` |
| **SUSP-04** | M11 — RAG Safety Mid-request Revocation | Khi Hiệu trưởng thu hồi một tài liệu đúng lúc mô hình LLM đang sinh câu trả lời: Java có thực sự bắt được ở bước `guard.revalidate()` và hủy câu trả lời trước khi gửi về client không? | Giả lập trễ LLM 2 giây; trong thời gian đó gọi API thu hồi tài liệu; câu trả lời phải bị chặn và trả về lỗi 502/410. | `T29` |
| **SUSP-05** | M12 — Nghiên cứu Nested Learning trên tập dữ liệu thực | Mô hình 3 MLP nhịp 1/4/8 có thực sự đạt Macro-F1 >= 0.80 trên bộ dữ liệu 1.200 mẫu + 120 OOD được duyệt hay không? Nếu không đạt, cần báo cáo trung thực kết quả âm. | Chạy thực nghiệm 7 cấu hình x 3 seeds (42, 43, 44); xuất bảng chỉ số khách quan từ dữ liệu đo thật. | `T33`, `T35` |
| **SUSP-06** | M13 — Hiệu năng tải trên máy RAM 8GB | Kịch bản 50 người dùng nghiệp vụ đồng thời (p95 < 1s) và 5 RAG requests đồng thời (p95 < 15s) có bị tràn bộ nhớ hoặc nghẽn CPU khi chạy native trên máy 8GB RAM không? | Chạy `load_test.py` với cấu hình tham số JVM `-Xmx384m`; ghi nhận mức tiêu thụ CPU/RAM thực tế và tỷ lệ lỗi HTTP 5xx. | `T37` |

---

## 4. MA TRẬN PHÂN BỔ TRÁCH NHIỆM VÀ ĐỀ XUẤT XỬ LÝ THEO TICKET

| Nhóm khoảng trống | Mức độ | Hướng giải quyết tối giản (Ponytail) | Ticket phụ trách | Worker sở hữu |
| :--- | :---: | :--- | :---: | :---: |
| Gỡ bỏ Redis & Docker | **P0** | Chuyển Session sang JDBC; Nonce & Queue sang PostgreSQL; tạo launcher native | `T02 - T08` | **AGY-A** |
| Thiếu tài khoản và fixture | **P1** | Bổ sung đầy đủ 10 persona và fixture 40 HS vào DemoDataSeeder | `T09` | **AGY-B** |
| Thiếu xóa/ngừng theo dõi HS | **P1** | Bổ sung status update `TRANSFERRED_OUT` và nút chuyển trạng thái trên UI | `T12` | **AGY-A / AGY-B** |
| DELETE bài viết lỗi body | **P1** | Sửa RequestBody optional trên `@DeleteMapping`; chuẩn hóa API thu hồi | `T18` | **AGY-B** |
| Thiếu công cụ cá nhân AI | **P1** | Nhận diện intent cá nhân trong Java, truy xuất DB trực tiếp không qua RAG | `T30` | **AGY-B** |
| Thiếu lưới TKB tuần/lớp | **P2** | Bổ sung giao diện ma trận tuần gọi API lọc lịch giảng dạy theo lớp | `T16` | **AGY-A / AGY-B** |
| Quy ước xóa danh mục tin | **P2** | Giữ nguyên cơ chế soft-deactivate an toàn; bổ sung hướng dẫn thao tác | `T18` | **AGY-B** |
| Sai lệch số tiêu đề 96/144 | **P3** | Báo cáo Điều phối viên đồng bộ tiêu đề trong bản cập nhật tài liệu tập trung | `Coordination` | **Codex** |

---

## 5. KẾT LUẬN VÀ KIẾN NGHỊ

1. Ma trận 144 tính năng đã được ánh xạ chi tiết 1-1 với 144 ca kiểm thử chấp nhận trong `B-FEATURE-TRACE.csv`.
2. Không có bất kỳ tính năng nào bị bỏ quên. Toàn bộ các khoảng trống đã được chỉ rõ file, dòng lệnh và giải pháp khắc phục tối giản nhất theo triết lý Ponytail.
3. Worker B khuyến nghị Điều phối viên duyệt phân bổ các ticket sửa chữa theo bảng trên và tiến hành các bước tiếp theo sau khi Worker A hoàn thành nền tảng PostgreSQL native (T02).
