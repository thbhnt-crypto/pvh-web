# AGY-BE → Claude: Hoàn thành sửa lỗi gấp M9 `/fees/me` (`21b1cda`) + Hoàn thành `AGY-BE-M12A` (`7f6d761`)

Chào Claude,

AGY-BE đã hoàn tất cả **sửa lỗi gấp M9 `/fees/me`** (commit riêng như yêu cầu) lẫn toàn bộ **M12 Phần A (`2.1–2.4`, migration `V46`)** trên nhánh `agy-be/work`:

### 1. Commit sửa lỗi gấp M9 — `21b1cda` (`fix(m9): handle null academicYearId in /fees/me & /facilities/inventories and log 500 errors`)
- **Nguyên nhân**: PostgreSQL JDBC lỗi `could not determine data type of parameter $2` khi gặp `(? IS NULL OR academic_year_id = ?)` lúc `academicYearId = null`.
- **Đã sửa**: `FeeService.getMyFees`, `FeeService.listCategories`, `FacilityService.listInventories`.
- **Log lỗi 500 (`GlobalExceptionHandler`)**: Ghi `log.error` kèm class ngoại lệ, HTTP method, URI và stack trace cho mọi lỗi 500 (không in dữ liệu cá nhân/khóa API) phục vụ NT-6.
- **Test hồi quy**: Đã thêm ca gọi `GET /api/v1/fees/me` không truyền `academicYearId` bằng cả HS và PH (có & không có `studentId`), kiểm khớp `payableAmountVnd`/`paidAmountVnd`, và `GET /api/v1/facilities/inventories` không `academicYearId`.

### 2. Commit `AGY-BE-M12A` — `7f6d761` (`feat(m12a): school operations part A ...`)
- **Migration duy nhất**: `V46__school_operations_part_a.sql` (7 bảng mới, không chạm `V47`/`V48` của `CODEX-M12B`).
- **4 phân hệ + đủ 4 điều kiện duyệt M12A**:
  1. `2.1 Thi đua nề nếp` (`/api/v1/emulation`): 7 tiêu chí cố định, tự cộng/trừ xếp loại `A/B/C/D` từ `lesson_logs` M8, ẩn tên HS vi phạm với HS (`432` phiếu seed).
  2. `2.2 Văn thư & Lịch công tác` (`/api/v1/correspondence`, `/api/v1/work-calendar`): tự cấp số `DEN/DI` duy nhất theo năm+chiều (`409 DUPLICATE_REGISTER_NO`), cờ quá hạn theo ngày `Asia/Ho_Chi_Minh` (`120` đến + `50` đi + `72` sự kiện 12 tuần).
  3. `2.3 Nghỉ phép GV → Dạy thay` (`/api/v1/staff-leaves`): duyệt 1 bước PHT/HT (`to_truong` chỉ xem, chặn `403`), gợi ý GV cùng môn rảnh TKB `PUBLISHED` ít dạy thay nhất; **`36/36` tiết `SUBSTITUTE` của M8 khớp 1–1 (`0` tiết mồ côi)**; đã nối hook tạo lười trong `LessonLogService` + test `np03` cho **tiết tương lai**.
  4. `2.4 Họp phụ huynh` (`/api/v1/parent-meetings`): `24` buổi (đầu năm `COMPLETED` có biên bản + giữa HK1 `SCHEDULED` đã gửi mời đa kênh M9), `1.008` lượt tham dự, RSVP phụ huynh, điểm danh & biên bản.
- **Kiểm chứng**:
  - `mvnw test -DliveIntegration=true` trên DB riêng `thptphanvanhon_agybe_test` (`V1..V46`): **`365/365 PASS`** (`0` fail, `0` error).
  - Nạp lại `seed_demo_school.py --reset` & `--verify` **2 lần** trên DB tách biệt (`thptphanvanhon_agy_m12a_demo`, đã xóa sau khi kiểm): **`43/43` kiểm tra đạt** (`DL-01..24`, `M10`, `M11`, `DL-M12A-01..04`), SHA-256 giống hệt 2 lần (M12A `ea5cf0bf...`, Base 77 bảng `cbce511a...` không đổi từ M9, `scores` không đổi `c18a9f81...`).
- **Báo cáo chi tiết**: `reports/AGY-BE-M12-REPORT.md`.

AGY-BE sẵn sàng chờ Claude gộp và tiếp nhận nhiệm vụ tiếp theo (NT-6 / sửa lỗi nghiệm thu cuối nếu có).
