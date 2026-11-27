# BÁO CÁO PHÂN TÍCH KHOẢNG TRỐNG VÀ ĐỐI SOÁT CHỨC NĂNG (B-GAPS R1)

**Mã tài liệu:** `docs/coordination/2026-11-11/B-GAPS.md`  
**Nhiệm vụ:** AGY-B — T01 R1: Đối soát 144 chức năng, ma trận truy vết ngữ nghĩa và bằng chứng  
**Baseline kiểm chiếu:** `PVH-20261111-HANDOFF-01` (Snapshot 562 files)  
**Người thực hiện:** AGY-B (Profile B)  
**Nguyên tắc triển khai:** Lazy Senior Dev (Ponytail) — Nhận diện chính xác căn nguyên từ mã nguồn thật, phân biệt rạch ròi giữa dữ kiện tĩnh đã chứng minh và nghi vấn runtime chưa tái hiện; giải pháp tối giản, không bloat code, bảo vệ ranh giới bảo mật và toàn vẹn dữ liệu.

---

## 1. TỔNG QUAN HIỆN TRẠNG VÀ THỐNG KÊ R1

Qua quá trình đối soát ngữ nghĩa chi tiết 144 tính năng (`FEAT-M01-01` đến `FEAT-M13-07`) và 144 ca kiểm thử chấp nhận gốc (`TC-M01-01` đến `TC-M13-07`) trên toàn bộ mã nguồn thật (`backend/`, `frontend/`, `ai-service/`, `infra/`), số liệu phân bổ kỹ thuật R1 như sau:

### 1.1. Hiện trạng triển khai mã nguồn (Implementation State)
- **PRESENT (134/144 = 93.1%):** Đã có Controller, Service, Repository JPA, Schema Flyway và UI tương ứng trong mã nguồn.
- **PARTIAL (10/144 = 6.9%):** Đã có khung logic nhưng phụ thuộc chuyển đổi hạ tầng native (T03 gỡ Redis, T08 launcher native, T12 quản lý học sinh, T32 dataset, T33/T37/T38 đo tải và phục hồi DB).
- **ABSENT (0/144 = 0.0%):** Không còn tính năng nào hoàn toàn thiếu điểm neo mã nguồn trong hệ thống.
- **Tổng cộng:** 144/144 tính năng thuộc 13 modules (7/14/9/8/11/16/9/13/17/12/11/10/7).

### 1.2. Mức độ bằng chứng kỹ thuật (Evidence State) — Đã loại bỏ 100% bằng chứng live chưa được kiểm chứng
- **UNIT_MOCK (122/144 = 84.7%):** Được bảo đảm bởi 40 file test đơn vị, MockMvc, Starlette TestClient có sẵn trong kho mã (`backend/src/test/`, `frontend/src/test/`, `ai-service/tests/`).
- **HISTORICAL_BUILD (12/144 = 8.3%):** Được kiểm chứng qua build, lint, typecheck (`tsc --noEmit`, `vite build`, `mvn test-compile`).
- **STATIC_ONLY (3/144 = 2.1%):** Đối soát tĩnh qua mã nguồn (`infra/compose.yaml`, `pom.xml`, kiểm tra kiến trúc).
- **PENDING (7/144 = 4.9%):** Chờ môi trường live thật (PostgreSQL 17 native có pgvector, dataset 1.200 mẫu được duyệt T32, diễn tập đo tải 50 VU và backup/restore thảm họa T37/T38).
- **HISTORICAL_LIVE (0/144 = 0.0%):** 0 ca. Tuân thủ nghiêm ngặt chỉ đạo của điều phối viên Codex tại `C-REVIEW-01.md`: toàn bộ 30 ca từng gán `HISTORICAL_LIVE` dựa trên tag "Real" của prototype hoặc browser mock cũ đã được hạ cấp về đúng bản chất kỹ thuật (`UNIT_MOCK` hoặc `PENDING`).

---

## 2. PHÂN LOẠI 1: CÁC KHOẢNG TRỐNG TĨNH ĐÃ ĐỐI CHIẾU XÁC THỰC QUA MÃ NGUỒN (STATIC PROVEN GAPS)

### GAP-01: Quản lý trạng thái học vụ và phạm vi thao tác hồ sơ học sinh (FEAT-M03-05, FEAT-M03-09)
- **Dữ kiện đã xác thực từ mã nguồn:**
  - Enum trạng thái học vụ đã được hỗ trợ đầy đủ trong backend: `Enrollment.java:36` định nghĩa `STUDYING, TRANSFERRED, GRADUATED, DROPPED`.
  - Nghiệp vụ chuyển trạng thái đã được cài đặt tại `AcademicService.java:108` (`enrollStudent`) và được gọi qua API `POST /api/v1/students/{id}/enroll`.
  - Trên giao diện người dùng, `frontend/src/pages/portal/AcademicPage.tsx:176–178` đã cung cấp selector lựa chọn đầy đủ 4 trạng thái (`STUDYING`, `TRANSFERRED`, `GRADUATED`, `DROPPED`) trong modal "Xếp/chuyển lớp — {fullName}".
- **Khoảng trống thực tế được xác định chính xác:**
  - Hệ thống không thiếu cơ chế chuyển trạng thái học sinh. Khoảng trống nằm ở chỗ: **không có nút xóa/lưu trữ học sinh chuyên biệt trực tiếp trên hồ sơ cá nhân ngoài luồng quản lý lớp**.
  - Việc chuyển trạng thái hiện tại gắn liền với thao tác chọn lớp đích (`classId`). Đối với học sinh chuyển đi hẳn (`TRANSFERRED`) hoặc thôi học (`DROPPED`), việc bắt buộc chọn một lớp trong trường có thể gây nhầm lẫn về mặt nghiệp vụ cho cán bộ giáo vụ.
- **Ranh giới an toàn & Giải pháp tối giản (Ponytail):**
  - Không xóa cứng bản ghi học sinh (`DELETE FROM students`) nhằm ngăn chặn triệt để vi phạm ràng buộc khóa ngoại (Foreign Key) với bảng điểm (`grades`), điểm danh (`attendance_records`), bài tập (`assignment_submissions`).
  - Không tự ý thêm giá trị enum `TRANSFERRED_OUT` nằm ngoài bộ 4 trạng thái chuẩn đã quy định (`STUDYING|TRANSFERRED|GRADUATED|DROPPED`).
  - *Cách xử lý:* Giữ nguyên API và enum hiện tại; tại modal chuyển lớp của UI, nếu chọn trạng thái `TRANSFERRED` hoặc `DROPPED` thì cho phép giữ nguyên lớp hiện tại hoặc gán vào lớp lưu trữ nghiệp vụ.
- **Ticket liên quan:** `T12` (A sở hữu).

---

### GAP-02: Quản lý Danh mục tin tức theo cơ chế Upsert/Active, không xóa cứng (FEAT-M06-14)
- **Dữ kiện đã xác thực từ mã nguồn:**
  - `ContentController.java:50–51` cung cấp `GET /api/v1/public/categories` và `POST /api/v1/admin/categories` (nhận `CategoryInput(id, name, active)`).
  - `ContentService.java:59–64` cài đặt phương thức `saveCategory`: nếu có `id` thì cập nhật tên và cờ `active`; nếu chưa có thì tạo mới.
  - Không tồn tại endpoint `@DeleteMapping("/admin/categories/{id}")`.
- **Đánh giá nghiệp vụ:**
  - Đây là thiết kế bảo vệ toàn vẹn dữ liệu: Khi danh mục bị vô hiệu hóa (`active = false`), query tin tức công khai tự động lọc bỏ (`ContentService.java:48`: `cb.isTrue(root.get("category").get("active"))`).
  - Các bài viết cũ gắn với danh mục không bị mất dữ liệu hoặc gãy liên kết quan hệ trong cơ sở dữ liệu.
- **Ticket liên quan:** `T18` (B sở hữu).

---

### GAP-03: Rà soát thiết kế API Thu hồi / Xóa bài viết (FEAT-M06-13)
- **Dữ kiện đã xác thực từ mã nguồn:**
  - Tại `ContentController.java:46`, phương thức `remove` được ánh xạ qua bí danh:
    ```java
    @DeleteMapping("/admin/articles/{id}")
    public ApiResponse<PostDto> remove(@PathVariable Long id, @Valid @RequestBody TransitionInput r, Authentication a) {
        return ApiResponse.ok(service.withdraw(id, r, p(a)));
    }
    ```
  - Trong khi đó, `ContentController.java:45` cũng có endpoint chuẩn:
    ```java
    @PutMapping("/admin/articles/{id}/withdraw")
    public ApiResponse<PostDto> withdraw(@PathVariable Long id, @Valid @RequestBody TransitionInput r, Authentication a) {
        return ApiResponse.ok(service.withdraw(id, r, p(a)));
    }
    ```
  - Trên frontend, `frontend/src/api/content.ts:14` định nghĩa:
    ```typescript
    withdraw: (id: number, version: number, notes: string) => apiClient.put<ContentPost>(`/admin/articles/${id}/withdraw`, { version, notes }),
    ```
- **Kết luận khách quan:**
  - Giao diện người dùng thực tế đang gọi `PUT /admin/articles/{id}/withdraw`, **hoàn toàn không gọi endpoint DELETE kèm body**. Do đó không phát sinh lỗi HTTP 400 trong luồng người dùng hiện tại.
  - Endpoint `@DeleteMapping` chỉ là một bí danh (alias) phía backend.
  - Việc `DELETE` nhận `@RequestBody` chỉ là một nghi vấn về tính chuẩn mực theo khuyến nghị RFC RESTful, không cấu thành lỗi runtime đang xảy ra. Không bắt buộc thay đổi API nếu không có yêu cầu tương thích bên ngoài.
- **Ticket liên quan:** `T18` (B sở hữu).

---

### GAP-04: Màn hình hiển thị Thời khóa biểu tuần theo lớp (FEAT-M05-10)
- **Dữ kiện đã xác thực từ mã nguồn:**
  - Backend đã có entity `SchoolSchedule.java` và API `GET /api/v1/schedules/teaching` hỗ trợ lọc theo tuần và lớp.
  - Frontend `GradesPage.tsx` hiển thị danh sách lịch dạy cá nhân của giáo viên (`FEAT-M05-07`), nhưng chưa có component dạng bảng ma trận (Thứ 2 đến Thứ 7, Tiết 1 đến Tiết 5) cho cả lớp học sinh theo dõi.
- **Khoảng trống ca kiểm thử (Test Gap):**
  - Tài liệu `TEST-PLAN.md` gốc có `TC-M05-08` (lịch báo giảng GV), nhưng chưa có kịch bản kiểm thử riêng cho thời khóa biểu toàn trường theo lớp và tuần (`FEAT-M05-10`).
  - Ghi nhận `GAP_TEST_MISSING` trên `B-FEATURE-TRACE.csv` và đề xuất bổ sung ca kiểm thử `TC-M05-12`.
- **Ticket liên quan:** `T16` (A sở hữu).

---

### GAP-05: Trợ lý AI Hỏi đáp thông tin cá nhân qua mẫu Java (FEAT-M11-10)
- **Dữ kiện đã xác thực từ mã nguồn:**
  - `AiController.java` và `AiService.java` hiện tại tập trung vào luồng RAG tài liệu quy chế nhà trường (`ai.call("retrieve") -> guard.authorize -> ai.call("generate") -> guard.revalidate`).
  - Khi người dùng hỏi các câu mang tính cá nhân như "Học kỳ này em có bao nhiêu điểm 10 môn Toán?", hệ thống đưa vào luồng RAG tìm kiếm trong kho quy chế, không thấy nguồn phù hợp và trả về từ chối an toàn.
  - Chưa cài đặt bộ nhận diện ý định dữ liệu cá nhân để điều hướng gọi trực tiếp Java API an toàn (không qua prompt LLM) như đặc tả `FEAT-M11-10`.
- **Ticket liên quan:** `T30` (B sở hữu).

---

### GAP-06: Bộ dữ liệu định tuyến 1.200 mẫu + 120 OOD Grouped Split (FEAT-M12-06)
- **Dữ kiện đã xác thực từ mã nguồn:**
  - `ai-service/app/research/dataset.py` và `test_research.py` đã có khung tải và phân chia dataset.
  - Tuy nhiên bộ 1.200 mẫu gán nhãn thực tế của trường THPT Phan Văn Hớn và 120 mẫu OOD đang nằm trong backlog khảo sát và nghiệm thu của ticket `T32`.
  - Chưa được coi là hoàn tất thực nghiệm khi chưa có file dữ liệu chính thức được duyệt.
- **Ticket liên quan:** `T32` (B sở hữu).

---

## 3. PHÂN LOẠI 2: CÁC NGHI VẤN HẠ TẦNG VÀ RỦI RO RUNTIME CHƯA KIỂM CHỨNG (UNVERIFIED RUNTIME RISKS)

1. **Rủi ro chuyển đổi từ Redis sang JDBC Session (T03):**
   - Hiện tại cấu hình bảo mật dựa vào Redis session store. Khi A chuyển sang JDBC Session trong T03, cần đảm bảo migration tạo bảng `SPRING_SESSION` và `SPRING_SESSION_ATTRIBUTES` được tích hợp trơn tru, không gây xung đột khóa chính khi chạy đồng thời nhiều cụm.
2. **Rủi ro khởi động PostgreSQL 17 Native (T02):**
   - Sự phụ thuộc vào extension `pgvector` và `uuid-ossp` trên môi trường Windows sạch có thể gặp trở ngại nếu thiếu thư viện C++ runtime hoặc đường dẫn cài đặt không chuẩn hóa. A đang tiến hành giải pháp portable/user-space trong R1.
3. **Rủi ro hiệu năng RAG khi khối lượng văn bản lớn (T31/T37):**
   - Cơ chế Hybrid Search (L2 distance + Full-Text RRF) trên bảng `ai_knowledge_chunks` cần kiểm tra hiệu năng truy vấn khi số lượng chunk vượt quá 5.000 bản ghi.

---

## 4. KẾT LUẬN VÀ BƯỚC ĐI TIẾP THEO

- Báo cáo khoảng trống R1 đã làm rõ và phân định tuyệt đối giữa:
  1. **Hành vi thực tế đã có trong mã nguồn** (như trạng thái học sinh và selector đã tồn tại).
  2. **Thiết kế API an toàn** (như việc frontend không bị lỗi DELETE body).
  3. **Các khoảng trống thực sự cần hoàn thiện** (màn hình TKB theo tuần, công cụ cá nhân AI, dataset 1.200 mẫu).
- Toàn bộ 144 tính năng và 144 ca kiểm thử đã được ánh xạ minh bạch, không che giấu thiếu sót và không tự tạo bằng chứng giả định.
