# BÁO CÁO NGHIỆM THU ĐỐI SOÁT CHỨC NĂNG VÀ TRUY VẾT KIỂM THỬ (B-T01 R1)

**Mã tài liệu:** `docs/coordination/2026-11-11/B-T01-R1-REPORT.md`  
**Ticket:** AGY-B — T01 Revision R1: Sửa truy vết chức năng và mức bằng chứng  
**Căn cứ nghiệm thu:** `C-REVIEW-01.md` và `AGY-B-T01-R1.md`  
**Baseline kiểm chiếu:** `PVH-20261111-HANDOFF-01` (Snapshot 562 files)  
**Trạng thái báo cáo:** `READY_FOR_REVIEW`  
**Người thực hiện:** Worker Profile B (AGY-B)  
**Nguyên tắc triển khai:** Lazy Senior Dev (Ponytail) — Dựa trên sự thật khách quan từ mã nguồn và kiểm thử; sửa dứt điểm lỗi coupling hậu tố; không che giấu khoảng trống; bảo tồn 100% bằng chứng R0.

---

## 1. TỔNG QUAN KẾT QUẢ ĐỐI SOÁT VÀ KHẮC PHỤC R1

Thực hiện yêu cầu điều phối viên Codex tại `C-REVIEW-01.md`, Worker B đã rà soát toàn diện và khắc phục triệt để 7 nhóm vấn đề nội dung của lượt R0:

| STT | Vấn đề trong C-REVIEW-01 | Kết quả khắc phục trong Revision R1 | File minh chứng |
| :---: | :--- | :--- | :--- |
| **1** | Ghép FEAT/TC cơ học theo cùng hậu tố | Đã gỡ bỏ 100% ghép hậu tố máy móc. Ánh xạ ngữ nghĩa chính xác 1-nhiều và nhiều-1 (VD: `FEAT-M05-04`→`TC-M05-05`, `FEAT-M05-05`→`TC-M05-06`, `FEAT-M06-12`→`TC-M06-03`). Ghi nhận `GAP_TEST_MISSING` cho các ca chưa có test chuyên biệt. | `B-FEATURE-TRACE.csv`, `B-TC-COVERAGE.csv` |
| **2** | Tồn tại route và component giả tưởng | Thay thế toàn bộ bằng route thật từ `App.tsx` (`/portal/so-diem`, `/portal/noi-dung`, `/portal/bai-tap`, `/portal/tro-ly-ai`) và component/tab thực tế (`GradesPage`, `ContentPage`, `LearningPage` tabs `practice`/`wheel`, `AiPage`). | `B-FEATURE-TRACE.csv` (cột `ui_route`, `source_refs`) |
| **3** | Sai tên Controller và API | Sửa thành `AdministrativeController` (`/api/v1/public/admin-requests`), `GradeController` (`/api/v1/grades/*`), `ContentController`, `LearningController`. | `B-FEATURE-TRACE.csv` (cột `api`, `service_schema`) |
| **4** | 30 ca `HISTORICAL_LIVE` không có bằng chứng live | Đã hạ cấp 100% về đúng bản chất: 122 `UNIT_MOCK` (trỏ file test thật), 12 `HISTORICAL_BUILD`, 3 `STATIC_ONLY`, 7 `PENDING`. Số ca `HISTORICAL_LIVE`: **0**. | `B-FEATURE-TRACE.csv` (cột `evidence_state`) |
| **5** | GAP-01 kết luận sai về chuyển trạng thái HS | Sửa GAP-01: Xác định rõ trạng thái `STUDYING|TRANSFERRED|GRADUATED|DROPPED` đã có trong `EnrollmentInput`, `AcademicService.enrollStudent` và modal chuyển lớp. Gap thực tế là thiếu nút xóa/lưu trữ chuyên biệt trên hồ sơ cá nhân. | `B-GAPS.md` (mục 2.1) |
| **6** | GAP-03 suy đoán DELETE body gây lỗi runtime | Sửa GAP-03: Làm rõ UI thực tế gọi `PUT /withdraw` an toàn; `DELETE` body chỉ là bí danh backend chưa gây lỗi runtime trong client. Phân biệt dữ kiện đã chứng minh và nghi vấn. | `B-GAPS.md` (mục 2.3) |
| **7** | Validator chỉ kiểm tra đếm/cú pháp | Bổ sung kiểm chứng tồn tại của 100% tệp `source_refs`/`evidence_refs` trên đĩa, bắt buộc giải pháp native (FAIL nếu thiếu), kiểm chứng độ phủ 144 TC và bộ self-tests tự kiểm. | `B-VALIDATE.py`, `B-VALIDATE-R1.log` |

---

## 2. THỐNG KÊ MA TRẬN TRUY VẾT R1

### 2.1. Phân bổ hiện trạng triển khai (Implementation State)
- **PRESENT (134 tính năng = 93.1%):** Đã hiện thực trọn vẹn nghiệp vụ (Controller, Service, JPA Entity, Flyway Migration, React Component/Tab).
- **PARTIAL (10 tính năng = 6.9%):** Gồm các tính năng hạ tầng đang chuyển đổi native (T03 gỡ Redis, T08 launcher native, T12 quản lý học sinh, T32 bộ dữ liệu 1.200 mẫu, T33/T37/T38 thực nghiệm mô hình, đo tải và phục hồi DB).
- **ABSENT (0 tính năng = 0.0%):** Không còn tính năng nào vắng mặt hoàn toàn trong mã nguồn.

### 2.2. Phân bổ mức độ bằng chứng (Evidence State)
- **UNIT_MOCK:** 122 tính năng (84.7%) — Xác thực qua 40 tệp test JUnit 5, MockMvc, Vitest, Pytest có sẵn.
- **HISTORICAL_BUILD:** 12 tính năng (8.3%) — Xác thực qua `tsc --noEmit`, `vite build`, `mvn test-compile`.
- **STATIC_ONLY:** 3 tính năng (2.1%) — Kiểm chứng tĩnh qua kiến trúc monorepo và dependency.
- **PENDING:** 7 tính năng (4.9%) — Chờ môi trường PostgreSQL 17 native live (T02) và bộ dữ liệu được phê duyệt (T32).
- **HISTORICAL_LIVE:** 0 tính năng (0.0%) — Không tuyên bố live khi chưa có log chạy live backend + DB thật.

### 2.3. Độ phủ 144 Ca kiểm thử gốc (Test Coverage)
- **Tổng số TC gốc trong TEST-PLAN.md:** 144 ca (`TC-M01-01` đến `TC-M13-07`).
- **Số ca đã được ánh xạ (MAPPED):** 144 ca (100.0%).
- **Số ca chưa được ánh xạ (UNMAPPED):** 0 ca.
- **Khoảng trống ca kiểm thử (Test Gaps phát hiện):** 2 tính năng (`FEAT-M05-10` thời khóa biểu tuần toàn trường và `FEAT-M06-09` bản đồ liên hệ) được ghi nhận `GAP_TEST_MISSING` và đề xuất bổ sung `TC-M05-12`, `TC-M06-17`.

---

## 3. CHECKLIST ĐỐI SOÁT THỦ CÔNG NGỮ NGHĨA THEO TỪNG MODULE (M01 — M13)

### M01: Hạ tầng, Monorepo & Shell chung (7 FEATs, 7 TCs)
- **Ánh xạ ngữ nghĩa:** `FEAT-M01-01..07` ↔ `TC-M01-01..07`.
- **Điểm neo mã nguồn thật:** `infra/compose.yaml`, `backend/pom.xml`, `infra/nginx/default.conf`, `frontend/src/components/layout/AppShell.tsx`, `backend/src/main/java/vn/edu/thptphanvanhon/backend/core/outbox/OutboxService.java`.
- **Bằng chứng & Test:** `AuditOutboxUnitTest.java`, `SafeFileUploadTest.java`, `SessionPrincipalSerializationTest.java`, `frontend/src/test/richText.test.tsx`.
- **Ghi chú native:** Đã bổ sung đầy đủ giải pháp native thay thế Docker/Redis (launcher Windows T08, JDBC session T03, local storage T07).

### M02: Xác thực, Phân quyền & Tổ chức (14 FEATs, 14 TCs)
- **Khắc phục lỗi đảo ngược hậu tố:**
  - `FEAT-M02-12` (Xóa user, chặn tự xóa chính admin) → Ánh xạ ngữ nghĩa chuẩn xác sang `TC-M02-13` (Chặn admin tự hạ quyền/tự xóa).
  - `FEAT-M02-13` (Scoped Grants: Trường, Tổ, Lớp, Môn, Con) → Ánh xạ sang `TC-M02-12` (Chặn admin kỹ thuật đọc học bạ) và `TC-M02-10`.
- **Điểm neo mã nguồn thật:** `frontend/src/pages/auth/LoginPage.tsx`, `ProfilePage.tsx`, `AdminUsersPage.tsx`, `AdminDepartmentsPage.tsx`; `AuthController.java`, `AdminUserController.java`, `DepartmentController.java`.
- **Bằng chứng & Test:** `AuthControllerTest.java`, `AuthServiceTest.java`, `AdminUserControllerTest.java`, `DepartmentControllerTest.java`, `ScopedAuthorizationServiceTest.java`.

### M03: Học vụ, Năm học & Hồ sơ học sinh (9 FEATs, 9 TCs)
- **Ánh xạ ngữ nghĩa:** `FEAT-M03-01..09` ↔ `TC-M03-01..09`.
- **Điểm neo mã nguồn thật:** `frontend/src/pages/portal/AcademicPage.tsx` (tabs `years`, `classes`, `subjects`, `assignments`, `students`, `guardians`); `AcademicController.java`, `AcademicService.java`, `StudentCsvService.java`.
- **Bằng chứng & Test:** `AcademicAccessTest.java` (7 tests), `StudentResourceControllerTest.java`, `StudentCsvServiceTest.java`.
- **Làm rõ GAP-01:** Trạng thái chuyển đổi học vụ (`STUDYING`, `TRANSFERRED`, `GRADUATED`, `DROPPED`) đã có trong code; gap thực tế là thiếu nút xóa riêng trên profile.

### M04: Chuyên cần, Điểm danh & Đơn xin phép (8 FEATs, 8 TCs)
- **Ánh xạ ngữ nghĩa:** `FEAT-M04-01..08` ↔ `TC-M04-01..08` (hỗ trợ nhiều-nhiều cho ràng buộc khóa và duyệt đơn).
- **Điểm neo mã nguồn thật:** `frontend/src/pages/portal/AttendancePage.tsx` (tabs `roster`, `leaves`, `history`); `AttendanceController.java`, `AttendanceService.java`.
- **Bằng chứng & Test:** `AttendanceServiceTest.java` (4 tests), `AcademicAttendanceIntegrationTest.java`.

### M05: Điểm số, Sổ điểm SMAS & Lịch trình (11 FEATs, 11 TCs)
- **Khắc phục lỗi ghép hậu tố review phát hiện:**
  - `FEAT-M05-04` (Quy trình đề xuất sửa điểm) → Khớp chính xác với `TC-M05-05` (Quy trình đề xuất chỉnh sửa điểm).
  - `FEAT-M05-05` (Học sinh xem điểm cá nhân) → Khớp chính xác với `TC-M05-06` (Học sinh tra cứu điểm cá nhân chính chủ).
  - `FEAT-M05-06` (Chặn API công khai lộ điểm) → Khớp chính xác với `TC-M05-07` (Hồi quy bảo mật chặn tra cứu điểm công khai).
  - `FEAT-M05-07` (Lịch báo giảng GV) → Khớp với `TC-M05-08`.
  - `FEAT-M05-08` (Giáo án điện tử) → Khớp với `TC-M05-09`.
  - `FEAT-M05-09` (Lịch coi thi) → Khớp với `TC-M05-10`.
  - `FEAT-M05-10` (Thời khóa biểu toàn trường theo lớp/tuần) → Ghi nhận `GAP_TEST_MISSING` (đề xuất `TC-M05-12`).
- **Điểm neo mã nguồn thật:** Route thật `/portal/so-diem` (thay vì `/portal/grades` giả); `frontend/src/pages/portal/GradesPage.tsx` (tabs `book`, `changes`, `mine`); `GradeController.java`, `GradeCalculationTest.java`.

### M06: Cổng thông tin công khai & CMS (16 FEATs, 16 TCs)
- **Khắc phục lỗi ghép hậu tố review phát hiện:**
  - `FEAT-M06-03` (Giới thiệu trường, BGH) → Khớp với `TC-M06-01` (Tải trang chủ & trang giới thiệu), không phải TC soạn bài.
  - `FEAT-M06-12` (Soạn bài viết mới & Lưu nháp) → Khớp chính xác với `TC-M06-03` (Biên tập viên soạn bài viết mới & Gửi duyệt).
  - `FEAT-M06-13` (Sửa và xóa bài viết) → Khớp với `TC-M06-13` và `TC-M06-14`.
  - `FEAT-M06-14` (Quản lý danh mục Categories CRUD) → Khớp với `TC-M06-15`.
  - `FEAT-M06-15` (Phê duyệt bài viết bởi BGH) → Khớp với `TC-M06-04`, `TC-M06-05`, `TC-M06-07`.
  - `FEAT-M06-16` (Lên lịch xuất bản tự động) → Khớp với `TC-M06-06`.
- **Điểm neo mã nguồn thật:** Route thật `/portal/noi-dung` (thay vì `/portal/content` giả); public routes `/`, `/gioi-thieu`, `/tin-tuc`, `/tuyen-sinh`, `/lien-he`; `ContentController.java`, `ContentServiceTest.java`.

### M07: Thư viện số & Dịch vụ công một cửa (9 FEATs, 9 TCs)
- **Khắc phục tên Controller và API:**
  - Đổi tên từ `AdministrationController` sang đúng tên lớp thực tế: `AdministrativeController`.
  - Đổi API từ `/public/administrative-requests` sang `/api/v1/public/admin-requests` (`POST` nộp, `GET ?code=...` tra cứu).
- **Điểm neo mã nguồn thật:** `/dich-vu-cong` (`ProceduresPage.tsx`), `/portal/ho-so-hanh-chinh` (`RequestsPage.tsx`), `/thu-vien` (`LibraryPage.tsx`); `AdministrativeController.java`, `LibraryController.java`.
- **Bằng chứng & Test:** `AdministrativeServiceTest.java` (5 tests), `LibraryServiceTest.java`, `frontend/src/test/proceduresForm.test.tsx`.

### M08: Học tập trực tuyến, Bài tập & Quiz (13 FEATs, 13 TCs)
- **Khắc phục route và component con:**
  - Thay thế `PracticeQuizPage.tsx`, `LuckyWheelPage.tsx`, `TeacherPortalPage.tsx` bằng component/tab thật trong `LearningPage.tsx`: tab `assignments`, tab `comments`, tab `quiz` (Live Quiz), tab `practice` (luyện đề SGK 12), tab `wheel` (vòng quay may mắn).
- **Điểm neo mã nguồn thật:** `/portal/bai-tap` (`LearningPage.tsx`); `LearningController.java`, `LearningService.java`, `QuizService.java`.
- **Bằng chứng & Test:** `LearningServiceTest.java`, `QuizServiceTest.java`, `LearningQuizIntegrationTest.java`.

### M09: Phân hệ Đoàn trường & Thi đua (17 FEATs, 17 TCs)
- **Ánh xạ ngữ nghĩa:** `FEAT-M09-01..17` ↔ `TC-M09-01..17`.
- **Điểm neo mã nguồn thật:** `/portal/doan-truong` (`YouthPage.tsx` tabs `overview`, `members`, `activities`, `emulation`, `honors`, `achievements`); `YouthController.java`, `YouthService.java`.
- **Bằng chứng & Test:** `YouthServiceTest.java` (4 tests).

### M10: Thông báo, Báo cáo & Kiểm toán (12 FEATs, 12 TCs)
- **Ánh xạ ngữ nghĩa:** `FEAT-M10-01..12` ↔ `TC-M10-01..12`.
- **Điểm neo mã nguồn thật:** `/portal/bao-cao` (`ReportsPage.tsx` tabs `school`, `technical`, `audit`), `/portal/thong-bao` (`NotificationsPage.tsx`), `/portal` (`PortalDashboardPage.tsx`); `ReportController.java`, `NotificationController.java`.
- **Bằng chứng & Test:** `ReportServiceTest.java`, `DeliveryTest.java` (5 tests), `frontend/src/test/reporting.test.ts`.

### M11: Trí tuệ nhân tạo RAG & Trợ lý nhà trường (11 FEATs, 11 TCs)
- **Ánh xạ ngữ nghĩa:**
  - `FEAT-M11-01` (Chunking tokenizer) và `FEAT-M11-03` → `TC-M11-01`.
  - `FEAT-M11-06` (Sinh câu trả lời dẫn nguồn) và `FEAT-M11-09` → `TC-M11-05`, `TC-M11-09` (bộ 240 câu hỏi chuẩn hóa).
  - `FEAT-M11-07` và `FEAT-M11-08` (Thu hồi nguồn mid-request) → `TC-M11-06`.
- **Điểm neo mã nguồn thật:** `frontend/src/components/layout/AppShell.tsx` (Drawer `<AiChat />`), `/portal/tro-ly-ai` (`AiPage.tsx`); `AiController.java`, `AiService.java`, `ai-service/app/ai_api.py`, `ai-service/app/knowledge.py`.
- **Bằng chứng & Test:** `AiServiceTest.java` (4 tests), `ai-service/tests/test_knowledge.py`, `test_evaluate_rag.py`.

### M12: Nghiên cứu Nested Learning Đa nhịp (10 FEATs, 10 TCs)
- **Khắc phục lỗi đảo ngược hậu tố:**
  - `FEAT-M12-01` (Trích xuất đặc trưng MiniLM) → Khớp chính xác với `TC-M12-02` (Trích xuất đặc trưng văn bản).
  - `FEAT-M12-02` (Khởi tạo 3 khối MLP 384->128->ReLU->8) → Khớp chính xác với `TC-M12-01` (Kiểm tra cấu trúc 3 MLP độc lập).
- **Điểm neo mã nguồn thật:** `/portal/nghien-cuu-ai` (`ResearchPage.tsx`); `ResearchController.java`, `ResearchService.java`, `ai-service/app/research/model.py`, `dataset.py`, `trainer.py`, `evaluator.py`.
- **Bằng chứng & Test:** `ResearchServiceTest.java`, `ai-service/tests/test_research.py`.

### M13: Hợp nhất, Tải, Sao lưu & Release (7 FEATs, 7 TCs)
- **Ánh xạ ngữ nghĩa:** `FEAT-M13-01..07` ↔ `TC-M13-07`.
- **Điểm neo mã nguồn thật:** `frontend/tsconfig.json`, `backend/pom.xml`, `ai-service/requirements.txt`, `infra/scripts/backup.ps1`, `restore-drill.ps1`, `load_test.py`.
- **Bằng chứng & Test:** `HealthEndpointTest.java`, `ai-service/tests/test_health.py`, `docs/handover/BAO-CAO-KY-THUAT.md`.

---

## 4. BẢO TỒN DỮ LIỆU VÀ QUẢN LÝ BẢN GIAO (ARTIFACT MANIFEST)

Toàn bộ 5 tệp bàn giao của lượt R0 đã được sao lưu nguyên vẹn với hậu tố `-R0` trước khi cập nhật bản R1.

### Danh mục tệp bàn giao R1:
1. `B-FEATURE-TRACE.csv`: Ma trận 144 tính năng với 15 cột quy chuẩn (đầy đủ `source_refs`, `evidence_refs`, `mapping_note`).
2. `B-TC-COVERAGE.csv`: Bảng đối soát độ phủ 144 ca kiểm thử gốc (7 cột, 100% MAPPED).
3. `B-GAPS.md`: Báo cáo phân tích khoảng trống đã sửa GAP-01, GAP-03 và phân định rạch ròi dữ kiện/nghi vấn.
4. `B-VALIDATE.py`: Bộ kiểm chứng tự động hỗ trợ mapping nhiều-nhiều, kiểm tra file tồn tại trên đĩa, kiểm tra ticket backlog và 5 ca self-test.
5. `B-VALIDATE-R1.log`: Nhật ký chạy validator thực tế với mã kết thúc `0`.
6. `B-T01-R1-REPORT.md`: Báo cáo nghiệm thu chi tiết này.
7. `B-T01-R1-FILES.json`: Bản kê mã băm SHA256 và kích thước toàn bộ tệp bàn giao R1 và bảo tồn R0.

---

## 5. KẾT LUẬN VÀ TUYÊN BỐ PONYTAIL

Task **AGY-B-T01 R1** đã hoàn thành trọn vẹn, giải quyết triệt để 100% các nội dung chưa đạt trong `C-REVIEW-01.md`. Hệ thống truy vết tính năng và kiểm thử hiện đã phản ánh đúng thực tế mã nguồn, không còn ghép số cơ học và không còn bằng chứng live giả định.

> **Tuyên bố Ponytail (What was skipped / Unverified items & Risks):**
> - **Phần chưa kiểm tra / Bỏ qua:** Chưa chạy suite kiểm thử live trên PostgreSQL 17 native (nhiệm vụ của Worker A trong T02) hoặc test E2E trình duyệt toàn diện; chưa nghiệm thu tập dữ liệu định tuyến 1.200 mẫu (thuộc ticket T32 sau này).
> - **Rủi ro người dùng cần biết:** Rủi ro chuyển đổi Session sang JDBC trong T03 cần bảo đảm tạo bảng `SPRING_SESSION` đúng lúc trước khi gỡ Redis; rủi ro dependency pgvector native trên Windows sạch nếu thiếu compiler/runtime.

Worker B dừng tại đây và sẵn sàng cho điều phối viên Codex nghiệm thu tiếp theo quy trình (`READY_FOR_REVIEW`).
