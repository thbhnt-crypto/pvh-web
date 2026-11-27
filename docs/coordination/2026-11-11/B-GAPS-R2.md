# Báo cáo Khoảng trống Nghiệp vụ và Bằng chứng (B-GAPS R2) — 11/11/2026

Báo cáo này được cập nhật trong đợt bàn giao Revision R2 cho ticket **AGY-B-T01**, dựa trên đối soát thực tế với mã nguồn đã đóng băng tại `accepted-T02-R1` và danh mục thẩm quyền `C-FEATURE-CATALOG.csv` / `C-TEST-CATALOG.csv`.

---

## 1. Tổng quan Trạng thái Kiểm kê

- **Tổng số tính năng trong Catalog**: 144 (`FEAT-M01-01` đến `FEAT-M13-07`).
- **Tổng số ca kiểm thử trong Catalog**: 144 (`TC-M01-01` đến `TC-M13-07`).
- **Số tính năng PRESENT (Đã có mã nguồn)**: 143 / 144 (99.3%).
- **Số tính năng PARTIAL (Hiện thực một phần)**: 0 / 144.
- **Số tính năng ABSENT (Chưa hiện thực)**: 1 / 144.
- **Số tính năng có khoảng trống (Gap / Chờ bằng chứng / Chuyển đổi)**: 4.

### Phân bố bằng chứng (evidence_state):
- `HISTORICAL_LIVE`: 2 tính năng (Chỉ ghi nhận cho các assertion đã được kiểm chứng live thực tế trên PostgreSQL 17 native trong T02 R1).
- `UNIT_MOCK`: 136 tính năng (Có test method thực tế trong bộ test unit/integration của frontend và backend).
- `HISTORICAL_BUILD`: 5 tính năng (Trỏ trực tiếp báo cáo kỹ thuật hoặc preflight build log).
- `STATIC_ONLY`: 0 tính năng.
- `PENDING`: 1 tính năng.

---

## 2. Chi tiết các Khoảng trống Nghiệp vụ và Bằng chứng

| Feature ID | Tên tính năng | Module | Implementation | Evidence | Ticket phụ trách | Khoảng trống & Hướng xử lý |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| `FEAT-M01-03` | Khởi tạo Redis (Namespace phiên Java & Queue RQ Python) | M01 | `PRESENT` | `UNIT_MOCK` | `T03` | Chuyển đổi sang JDBC session theo kế hoạch T03 (Cần: Thay thế Redis bằng JDBC session và PostgreSQL job queue trong T03/T06) |
| `FEAT-M01-04` | Lưu trữ File MinIO (S3 compatible) & Dịch vụ Mailpit | M01 | `PRESENT` | `UNIT_MOCK` | `T07` | Bổ sung LocalFileStorageService thay thế MinIO theo T07 (Cần: Chạy test upload/download cục bộ không cần cụm MinIO) |
| `FEAT-M06-04` | Không gian Văn hóa Hồ Chí Minh & Hoạt động truyền thống | M06 | `PRESENT` | `UNIT_MOCK` | `T17` | Bổ sung test ca riêng kiểm tra khối văn hóa HCM (Cần: Hiển thị khối Không gian Văn hóa Hồ Chí Minh trên trang chủ) |
| `FEAT-M11-10` | Trợ lý hỏi đáp thông tin cá nhân qua Java API mẫu (Không qua RAG) | M11 | `ABSENT` | `PENDING` | `T30` | Chưa hiện thực endpoint hoặc công cụ Java API mẫu phục vụ trợ lý hỏi đáp thông tin cá nhân (lớp/điểm/thời khóa biểu) (Cần: Hiện thực Java tools API cho cá nhân, tích hợp schema Function Calling và bổ sung unit test xác thực kiểm soát quyền người dùng theo session) |

---

## 3. Các điểm kỹ thuật trọng tâm đã xử lý trong R2

1. **Khôi phục toàn diện 100% tên và định nghĩa gốc**:
   - `FEAT-M06-04` là *Không gian Văn hóa Hồ Chí Minh & Hoạt động truyền thống*, không bị biến thành danh sách tin.
   - `FEAT-M06-06` là *Xem chi tiết bài viết trong Modal (ArticleModal)*.
   - `FEAT-M06-07` là *Luồng tin từ Sở GD&ĐT TP.HCM (Department Feed)*.
   - `FEAT-M06-08` là *Thư viện hình ảnh & Video hoạt động (Gallery)*.
   - `FEAT-M06-09` là *Chuyên mục Tuyển sinh vào lớp 10 (AdmissionSection)*.

2. **Khắc phục toàn bộ các API và Route không có thực**:
   - Trong `GradeController`: Sử dụng đúng các endpoint thực tế `/scores/class/{classId}/subject/{subjectId}`, `/scores/batch-save`, `/scores/my-grades`, `/score-change-requests`, `/score-change-requests/{id}/resolve`, `/schedules/{kind}`. Không còn xuất hiện `/grades/change-requests` hay `/grades/student/mine`.
   - Trong `ContentController`: Sử dụng đúng các endpoint `/public/articles`, `/public/articles/{id}`, `/public/categories`, `/public/department-feed`, `/public/gallery`, `/admin/articles`, `/principal/articles/{id}/review`.
   - Trong Frontend Routing: Cập nhật route `/tin-tuc` (sử dụng modal detail), không còn route bịa `/tin-tuc/:slug`.

3. **Xử lý trung thực tính năng FEAT-M11-10**:
   - Ghi nhận trạng thái `ABSENT` và `evidence_state = PENDING`.
   - Bàn giao cho Ticket `T30` hiện thực công cụ Java API mẫu phục vụ trợ lý cá nhân kèm unit test kiểm tra session scope.

4. **Xóa bỏ 100% anchor và method giả mạo**:
   - Toàn bộ 237 vấn đề tham chiếu trong `C-B-R1-REF-ISSUES.csv` đã được rà soát và khắc phục triệt để.
   - Mọi method anchor trong `evidence_refs` đều trích xuất trực tiếp từ danh mục kiểm thử thực có của hệ thống.
