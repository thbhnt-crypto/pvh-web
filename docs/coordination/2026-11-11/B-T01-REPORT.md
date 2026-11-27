# BÁO CÁO KẾT QUẢ THỰC HIỆN TICKET AGY-B-T01

**Ticket:** AGY-B — T01: Đối soát 144 chức năng và bằng chứng  
**Thời điểm hoàn thành:** 11/11/2026 (Giờ Việt Nam)  
**Profile thực hiện:** AGY-B (Profile B trong phiên hiện hành)  
**Trạng thái báo cáo:** `READY_FOR_REVIEW`  
**Quy tắc tuân thủ:**
- Source code toàn bộ giữ nguyên chế độ **READ ONLY**. Tuyệt đối không chỉnh sửa frontend, backend, ai-service, migrations V1–V14, root config, hoặc tài liệu cũ.
- Chỉ tạo và ghi các tệp có tiền tố `B-` tại `docs/coordination/2026-11-11/`.
- Không mở thêm agent/worker nền, không chạy daemon/automation, không thao tác GUI/chuột/bàn phím.
- Dừng lại tại terminal hiện tại, không tự ý chuyển sang T09/T17/T32, không tích hợp phần việc của Worker A.

---

## 1. TỔNG HỢP KẾT QUẢ ĐỐI SOÁT MA TRẬN 144 TÍNH NĂNG

Đã lập tệp đối soát toàn diện `docs/coordination/2026-11-11/B-FEATURE-TRACE.csv` với đầy đủ 12 cột chuẩn hóa, mã hóa UTF-8:
`feature_id,test_id,module,actor_scope,ui_route,api,service_schema,implementation_state,evidence_state,owner_ticket,gap,acceptance_evidence_needed`

### 1.1. Thống kê phân bổ theo Module (13 Modules)
Đối chiếu 1-1 giữa 144 mã tính năng (`FEAT-M01-01` đến `FEAT-M13-07`) và 144 ca kiểm thử (`TC-M01-01` đến `TC-M13-07`):

| Module | Tên Phân Hệ | Số FEAT | Số TC | Tỷ lệ phân bổ kế hoạch | Trạng thái đối soát |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **M01** | Hạ tầng, Monorepo & Shell chung | 7 | 7 | 7 | **MATCH (Đạt)** |
| **M02** | Xác thực, Phân quyền & Phòng ban | 14 | 14 | 14 | **MATCH (Đạt)** |
| **M03** | Học vụ, Năm học & Hồ sơ học sinh | 9 | 9 | 9 | **MATCH (Đạt)** |
| **M04** | Chuyên cần, Điểm danh & Đơn phép | 8 | 8 | 8 | **MATCH (Đạt)** |
| **M05** | Điểm số, Bảng điểm SMAS & Lịch trình | 11 | 11 | 11 | **MATCH (Đạt)** |
| **M06** | Cổng thông tin công khai & CMS | 16 | 16 | 16 | **MATCH (Đạt)** |
| **M07** | Thư viện số & Dịch vụ công một cửa | 9 | 9 | 9 | **MATCH (Đạt)** |
| **M08** | Học tập LMS, Quiz & Cổng Giáo viên | 13 | 13 | 13 | **MATCH (Đạt)** |
| **M09** | Đoàn Trường, Thi đua & Khen thưởng | 17 | 17 | 17 | **MATCH (Đạt)** |
| **M10** | Thông báo, Báo cáo, BGH & Audit | 12 | 12 | 12 | **MATCH (Đạt)** |
| **M11** | Trí tuệ nhân tạo RAG & Trợ lý | 11 | 11 | 11 | **MATCH (Đạt)** |
| **M12** | Nghiên cứu Nested Learning Đa nhịp | 10 | 10 | 10 | **MATCH (Đạt)** |
| **M13** | Hợp nhất, Tải, Sao lưu & Release | 7 | 7 | 7 | **MATCH (Đạt)** |
| **TỔNG CỘNG** | **13 Phân hệ toàn diện** | **144** | **144** | **144** | **100% Khớp 1-1** |

### 1.2. Thống kê trạng thái mã nguồn và bằng chứng
- **Trạng thái hiện thực (implementation_state):**
  - `PRESENT`: 129 tính năng (89.6%) — Đã có controller/service/schema và giao diện tương ứng.
  - `PARTIAL`: 14 tính năng (9.7%) — Đã có logic cốt lõi nhưng còn khuyết thao tác (xóa HS, ma trận lịch tuần, danh mục upsert) hoặc phụ thuộc hạ tầng Docker/Redis cũ cần gỡ bỏ.
  - `ABSENT`: 1 tính năng (0.7%) — `FEAT-M11-10` (Công cụ trợ lý cá nhân qua mẫu Java API).
  - Tuyệt đối không có trạng thái `ACCEPTED` gán bừa bãi.
- **Trạng thái bằng chứng (evidence_state):**
  - `UNIT_MOCK`: 107 ca kiểm thử (74.3%) — Đã có bài test đơn vị hoặc mock logic.
  - `HISTORICAL_LIVE`: 30 ca kiểm thử (20.8%) — Đã từng chạy kiểm chứng trình duyệt/build trước đây.
  - `PENDING`: 6 ca kiểm thử (4.2%) — Chờ dữ liệu thật hoặc môi trường native (diễn tập restore, seed đầy đủ, bộ 1.200 mẫu nghiên cứu).
  - `STATIC_ONLY`: 1 ca kiểm thử (0.7%) — Kiểm tra cú pháp script backup/restore.

---

## 2. KẾT QUẢ ĐỐI SOÁT CÁC VẤN ĐỀ TRỌNG TÂM THEO YÊU CẦU

Chi tiết toàn bộ đã được ghi nhận có trích dẫn file, dòng và căn cứ trong `B-GAPS.md`:

1. **Xóa / Ngừng theo dõi học sinh (FEAT-M03-05, M03-09):**
   - Backend `AcademicController.java:59-65` chỉ có `createStudent`, `updateStudent`, `enrollStudent`; thiếu endpoint xóa/ngừng theo dõi.
   - Frontend `AcademicPage.tsx:165` chỉ có nút "Sửa" và "Xếp/chuyển lớp".
   - *Kiến nghị:* Bổ sung endpoint cập nhật trạng thái `TRANSFERRED_OUT`/`DROPPED` ghi audit, tự động trừ sĩ số lớp, bảo toàn lịch sử học vụ.
2. **Quản lý danh mục bài viết (Category Upsert/Active vs Delete - FEAT-M06-14):**
   - Backend `ContentController.java:50-51` và `ContentService.java:60-64` quản lý danh mục dạng upsert qua POST với cờ `active` (true/false); không có endpoint DELETE danh mục.
   - Khi tắt `active = false`: `publicPosts` lập tức lọc bỏ và scheduler hủy bài viết đã hẹn giờ. Đây là thiết kế soft-deactivate an toàn chống mồ côi bài viết.
3. **Thao tác DELETE bài viết thực chất là Withdraw (FEAT-M06-13):**
   - `ContentController.java:46` định nghĩa `@DeleteMapping("/admin/articles/{id}")` gọi `service.withdraw` và bắt buộc nhận `@Valid @RequestBody TransitionInput r`. Việc bắt buộc body trên HTTP DELETE vi phạm chuẩn web và gây lỗi 400 trên client/proxy. Frontend hiện chỉ gọi `PUT /withdraw`.
4. **Lịch lớp / tuần (FEAT-M05-10):**
   - Backend `ScheduleService.java:57-75` đã hỗ trợ lọc theo `classId`, `from`, `to`. Tuy nhiên frontend `GradesPage.tsx:114` chỉ gọi dạng bảng phẳng phân trang; thiếu màn hình hiển thị ma trận Thời khóa biểu tuần (Tiết 1-5, Thứ 2-7) cho từng lớp.
5. **Công cụ Trợ lý cá nhân qua Java API (FEAT-M11-10):**
   - `AiController.java` và `AiService.java` hiện chỉ có luồng RAG tri thức chung; hoàn toàn thiếu endpoint công cụ nhận diện câu hỏi cá nhân (điểm, chuyên cần) để truy xuất trực tiếp từ Java và trả lời theo mẫu bảo mật, không đưa PII sang Python/RAG.
6. **Dữ liệu mẫu Seeder thiếu vai trò (DemoDataSeeder):**
   - `DemoDataSeeder.java:88-156` chỉ tạo 6 danh tính cơ bản; thiếu Giáo vụ (`giaovu_pvh`), Giám thị (`giamthi_pvh`), Văn phòng, Thủ thư, Đoàn trường (`doan_truong`), Phụ huynh chưa xác minh; chỉ có 1 lớp và 1 học sinh, không đủ 40 HS cho Quiz và không đủ để test chặn truy cập chéo.
7. **Phụ thuộc Redis và Docker:**
   - Đã lập danh mục chi tiết: Java (`pom.xml`, `application.yml`, `PublicRateLimiter`, `SiteStatisticsService`), Python (`main.py` ready probe, `security.py` nonce, `worker.py`/`ai_api.py` RQ), scripts launcher (`CHAY-WEB-DEMO.bat`, `SETUP.md`), và frontend (`PortalDashboardPage.tsx:87`). Toàn bộ đã có phương án mapping sang PostgreSQL native / Session JDBC / local storage theo gói P1.
8. **Sai lệch số tiêu đề TEST-PLAN.md (96 vs 144):**
   - `TEST-PLAN.md` tại dòng 18 và 54 ghi con số 96 ca kiểm thử (vết tích bản nháp cũ), nhưng thực tế đếm đủ từ Bảng 1 đến Bảng 13 là **144 ca kiểm thử duy nhất** (khớp với mục 4.1 của chính tài liệu đó). AGY-B **giữ nguyên không sửa tệp cũ** để bảo toàn ownership và báo cáo cho Điều phối viên Codex.

---

## 3. TỰ XÁC MINH VÀ BẰNG CHỨNG THỰC CHẠY (EVIDENCE)

Script tự kiểm tra độc lập đã được lưu tại `docs/coordination/2026-11-11/B-VALIDATE.py`.  
Lệnh thực thi và kết quả:

```powershell
python docs/coordination/2026-11-11/B-VALIDATE.py
```

- **Mã kết thúc (Exit Code):** `0` (SUCCESS)
- **Tệp log đầy đủ:** `docs/coordination/2026-11-11/B-VALIDATE.log`
- **Kết quả xác nhận:**
  - 144/144 feature_id duy nhất, không trùng, không thiếu.
  - 144/144 test_id duy nhất, không trùng, không thiếu.
  - Phân bổ 13 module đạt chuẩn: `7/14/9/8/11/16/9/13/17/12/11/10/7`.
  - 100% dòng có gán owner_ticket hợp lệ (T02 - T39).
  - 100% dòng có tiêu chí bằng chứng nghiệm thu (`acceptance_evidence_needed`).
  - Toàn bộ các ca hạ tầng `FEAT-M01-01`, `M01-03`, `M01-04`, `M01-05`, `M13-05`, `M13-07` đều có ghi chú mapping native thay thế Docker/Redis.

---

## 4. TỔNG KẾT PONYTAIL: PHẦN CHƯA KIỂM TRA VÀ RỦI RO

- **Phần chưa kiểm tra (Skipped / Unverified):**
  - Chưa chạy kiểm thử live trên PostgreSQL 17 native và chưa chạy browser suite đầy đủ trên máy thật (theo đúng giới hạn scope của T01: chỉ đối soát tài liệu và mã nguồn, không chạy build/test nặng và không sửa source).
  - Chưa soạn và thẩm định bộ dữ liệu thực nghiệm 1.200 mẫu + 120 OOD (đây là nhiệm vụ thuộc ticket T32, chưa bàn giao trong đợt này).
- **Rủi ro người dùng / Điều phối viên cần lưu ý (Risks):**
  - Nếu chuyển sang Spring Session JDBC (T03) mà chưa có bảng `spring_session` trong migration thì backend sẽ lỗi khởi động. Worker A cần tạo migration bổ sung bảng session trước khi gỡ Redis.
  - Việc loại bỏ request body trên `@DeleteMapping("/admin/articles/{id}")` cần thực hiện cẩn trọng ở cả backend và frontend để tránh break giao diện duyệt bài BGH.
  - Cần sớm bổ sung tài khoản Giáo vụ và Giám thị trong T09 để phục vụ nghiệm thu các phân hệ M03 và M04.

---

## 5. KẾT LUẬN VÀ BÀN GIAO

Nhiệm vụ **T01** của Profile B đã hoàn thành trọn vẹn, đầy đủ artifact và bằng chứng đối soát.  
**DỪNG LẠI TẠI ĐÂY** ở trạng thái `READY_FOR_REVIEW`. Không tự ý chuyển sang các ticket tiếp theo hoặc can thiệp vào mã nguồn của Worker A.
