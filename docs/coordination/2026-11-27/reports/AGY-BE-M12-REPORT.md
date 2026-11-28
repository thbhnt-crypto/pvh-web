# BÁO CÁO HOÀN THÀNH `AGY-BE-M12A` (VẬN HÀNH TRƯỜNG PHẦN A: 2.1–2.4) & SỬA LỖI M9 `/fees/me`

- **Nhánh & Commits trên `agy-be/work`** (đã đồng bộ `master` `ab409de` / `4d2553f` chứa `CODEX-M12B` `V47–V48`; không chạm `modules/grading/**`, `SecurityConfig.java`, `pom.xml`, hay frontend):
  1. **`21b1cda`** — `fix(m9): handle null academicYearId in /fees/me & /facilities/inventories and log 500 errors` (commit riêng theo yêu cầu `20261128-184925--claude--agy-be--loi-m9-fees-me.md`).
  2. **`7f6d761`** — `feat(m12a): school operations part A (emulation, correspondence, staff leave & parent meetings)`.
  3. **`ec63a05`** — `merge(master): adopt M12B V47/V48 and renumber M12A migration to V49` (gộp `master`, đổi `V46` → `V49`, cập nhật `guard.sql` = `49`, tích hợp `reset_m12a`/`seed_m12a`/`verify_m12a` cùng `M12B` trong `seed_demo_school.py`).
- **Migration**: **01 tệp duy nhất `V49__school_operations_part_a.sql`** (7 bảng mới, nối tiếp sau `V47`/`V48` của `CODEX-M12B`, bỏ trống số `V46` an toàn cho Flyway trên DB demo đang chạy).
- **Hợp đồng API**: `contracts/VAN-HANH-A-API.md` (dùng chung quy ước `data: { items, summary }`, `meta: { page, size, totalElements, totalPages }`, `...Label`, `409 STALE_VERSION` với `VAN-HANH-B-API.md`).
- **Phân chia Phần B (`3.1–3.4`)**: Do Codex triển khai độc lập (`CODEX-M12B`).

---

## 1. Sửa lỗi gấp M9 (`21b1cda`) & Nhật ký lỗi 500 cho NT-6

1. **Nguyên nhân lỗi `GET /api/v1/fees/me` → 500**: Câu SQL `WHERE student_id = ? AND (? IS NULL OR academic_year_id = ?)` trên PostgreSQL JDBC gặp `could not determine data type of parameter $2` khi người dùng không truyền `academicYearId`.
2. **Đã sửa triệt để cả 3 vị trí cùng mẫu**:
   - `FeeService.getMyFees` (`GET /api/v1/fees/me`)
   - `FeeService.listCategories` (`GET /api/v1/fees/categories`)
   - `FacilityService.listInventories` (`GET /api/v1/facilities/inventories`)
3. **Ghi log ERROR cho mọi lỗi 500 (`GlobalExceptionHandler.java`)**: Bổ sung `@Slf4j` và `log.error("Unhandled exception [{}] on {} {} -> 500 INTERNAL_SERVER_ERROR", ex.getClass().getName(), method, path, ex)` — chỉ ghi loại ngoại lệ, method, URI và stack trace, **tuyệt đối không in dữ liệu cá nhân hay khóa API**.
4. **Kiểm thử hồi quy**: Bổ sung ca test gọi `GET /api/v1/fees/me` (không truyền `academicYearId`, có và không có `studentId`) bằng cả **học sinh** và **phụ huynh đã xác minh**, đối chiếu chính xác `payableAmountVnd` và `paidAmountVnd` khớp `fee_invoices`, đồng thời kiểm `GET /api/v1/facilities/inventories` không truyền `academicYearId`.

---

## 2. Bảng tổng hợp 4 phân hệ M12 Phần A (`7f6d761`)

| # | Phân hệ | Nhóm Endpoint chính | Số ca test tích hợp | Dữ liệu seed (`seed_m12a.sql`) | Căn cứ & ghi chú |
|---|---|---|---|---|---|
| 2.1 | **Thi đua nề nếp lớp** | `GET /emulation/criteria`, `GET/POST /emulation/entries`, `DELETE /emulation/entries/{id}`, `GET /emulation/weekly-ranking` | `TD-01..03` (3 ca) | `class_emulation_entries`: **432** dòng (`12` tuần × `12` lớp × `3` phiếu, đủ `7` tiêu chí) | Thông lệ trường THPT — cần nhà trường xác nhận thang điểm; **bản gọn dùng Giám thị / Đoàn trường chấm** (thay cờ đỏ HS). Tự động cộng/trừ xếp loại `A/B/C/D` từ `lesson_logs` M8; ẩn tên HS vi phạm khi HS xem lớp mình. |
| 2.2 | **Văn thư & Lịch công tác tuần** | `GET/POST /correspondence`, `GET /correspondence/{id}`, `PUT /{id}/assign`, `PUT /{id}/complete`, `GET/POST/PUT/DELETE /work-calendar` | `VT-01..03` (3 ca) | `correspondence_documents`: **170** dòng (`120` `DEN` + `50` `DI`, có cờ quá hạn); `work_calendar_events`: **72** dòng (`12` tuần) | Tham chiếu Nghị định `30/2020/NĐ-CP` (bản gọn nội bộ). Tự cấp số vào sổ `DEN/DI` duy nhất theo `(register_year, direction)` với `pg_advisory_xact_lock`, chống trùng trả `409 DUPLICATE_REGISTER_NO`; cờ quá hạn tính theo ngày `Asia/Ho_Chi_Minh`. |
| 2.3 | **Nghỉ phép GV → Dạy thay** | `GET/POST /staff-leaves`, `GET /staff-leaves/{id}`, `PUT /{id}/review`, `GET /{id}/suggest-substitutes`, `POST /{id}/substitutions` | `NP-01..03` (3 ca) | `staff_leave_requests`: **44** dòng (`36` `APPROVED` + `5` `PENDING` + `3` `REJECTED`); `staff_substitutions`: **36** dòng | Thông lệ 1 cấp duyệt (PHT/HT; Tổ trưởng xem tổ mình, chặn `403` khi cố duyệt). **Khớp 100% 36 tiết `SUBSTITUTE` của M8 (`0` tiết mồ côi)**. Gợi ý GV cùng môn rảnh tiết TKB `PUBLISHED` ít dạy thay nhất. Đã nối hook tạo lười trong `LessonLogService` cho **tiết tương lai** (được kiểm trong `np03`). |
| 2.4 | **Họp phụ huynh** | `GET/POST /parent-meetings`, `GET /{id}`, `POST /{id}/send-invitations`, `PUT /{id}/rsvp`, `PUT /{id}/attendance`, `PUT /{id}/minutes` | `HP-01..03` (3 ca) | `parent_meetings`: **24** buổi (`12` đầu năm `COMPLETED` có biên bản + `12` giữa HK1 `SCHEDULED` đã gửi mời); `parent_meeting_participants`: **1.008** dòng | Thông lệ họp CMHS đầu năm / giữa HK1. Nối `MultichannelNotificationService` (M9) phát giấy mời đa kênh chống trùng `dedup_key` (kênh ngoài rút gọn bảo mật). |

### Đối chiếu 4 điều kiện duyệt M12A của Claude (`20261128-183933--claude--agy-be--duyet-hop-dong-m12a.md`)
1. **Dạy thay khớp dữ liệu M8 (`0` tiết dạy thay mồ côi)**: `DL-M12A-03` xác nhận toàn bộ `36/36` tiết `lesson_logs.lesson_mode = 'SUBSTITUTE'` năm 2026 đều có `staff_substitutions` (`ASSIGNED`) gắn `lesson_log_id` thuộc đơn `staff_leave_requests` đã `APPROVED` và `0` trùng TKB.
2. **Dạy thay cho tiết tương lai (tạo lười trong `LessonLogService`)**: `LessonLogService.java` đã `LEFT JOIN staff_substitutions` ngay trong lệnh `INSERT INTO lesson_logs` tạo lười và tự liên kết ngược `staff_substitutions.lesson_log_id`. Ca test `np03_futureSubstitutionAppliedWhenLessonLogLazilyCreated` xác nhận gán dạy thay cho ngày tương lai `2026-12-07` chưa có dòng sổ đầu bài → mở `GET /api/v1/lesson-logs/my-lessons` thấy ngay `lessonMode = "SUBSTITUTE"` và `actualTeacherId = substituteTeacherId`.
3. **Số công văn tự cấp & ngày quá hạn `Asia/Ho_Chi_Minh`**: Ràng buộc `UNIQUE (register_year, direction, register_no)` và `UNIQUE (register_year, direction, register_seq)` trong `V49`; kiểm trùng trước khi `INSERT` trả `409 DUPLICATE_REGISTER_NO`.
4. **Vai trò & tài khoản kiểm thử (`demo_school_staff_*`)**: Dùng vai trò sẵn có từ `V25` (`giam_thi`, `doan_truong`, `van_phong`, `giao_vu`, `pho_hieu_truong`, `hieu_truong`, `to_truong`, `gv_chunhiem`):
   - Giám thị (`giam_thi`): **`demo_school_staff_0052`** — Trần Đức Đạt
   - Văn phòng (`van_phong`): **`demo_school_staff_0047`** — Nguyễn Hồng Vy; **`demo_school_staff_0048`** — Lý Hữu Đạt
   - Phó Hiệu trưởng (`pho_hieu_truong`): **`demo_school_staff_0044`** — Võ Hoàng Nam; **`demo_school_staff_0045`** — Bùi Thị Linh
   - Hiệu trưởng (`hieu_truong`): **`demo_school_staff_0043`** — Đỗ Khánh Chi
   - Giáo vụ (`giao_vu`): **`demo_school_staff_0046`** — Huỳnh Hữu Bảo
   - Tổ trưởng Toán (`to_truong`): **`demo_school_staff_0001`** — Đỗ Ngọc Anh
   - **Cách ly dữ liệu tư vấn tâm lý**: Toàn bộ 4 phân hệ Phần A không đọc, tham chiếu hay phát thông báo liên quan đến hồ sơ/lịch tư vấn tâm lý.

### Các hạng mục chủ động lược bỏ theo phạm vi bản gọn (`AGY-BE-M12.md`)
- Không làm màn hình cấu hình lại bộ tiêu chí thi đua qua UI (dùng 7 tiêu chí cố định).
- Không làm luồng duyệt nhiều cấp (nghỉ phép 1 bước PHT/HT; văn thư phân công → hoàn thành trực tiếp).
- Không lưu tệp đính kèm nhị phân thật cho công văn (chỉ lưu tên tệp `attachmentName`).
- Không làm trang thống kê riêng (mỗi API danh sách trả kèm khối `summary`).

---

## 3. Kết quả kiểm thử & đối chiếu dữ liệu tất định

### 3.1. Bộ test tích hợp đầy đủ (DB test riêng `thptphanvanhon_agybe_test` tạo mới trống)
- **Database kiểm thử**: `thptphanvanhon_agybe_test` (PostgreSQL 17.4 cổng `55432`, `DROP` + `CREATE` mới trống kèm `CREATE EXTENSION vector`, migrate đầy đủ `V1..V45, V47, V48, V49`).
- **Lệnh chạy**: `.\mvnw.cmd clean test -DliveIntegration=true` (`MAVEN_ARGS=-Dmaven.compiler.proc=full`, `SERVER_PORT=-1`).
- **Kết quả**: **`Tests run: 377, Failures: 0, Errors: 0, Skipped: 0 — BUILD SUCCESS`** (gồm toàn bộ M12A, M12B, M11, M9 + hồi quy `/fees/me`, M8, M10, MAI).

### 3.2. Kiểm tra nạp lại dữ liệu demo-school 2 lần liên tiếp (DB tách biệt `thptphanvanhon_agy_m12a_demo`, đã xóa sau khi kiểm)
- **Thứ tự `seed_demo_school.py`**: `reset` (`reset_m12a` → `reset_m12b` → `reset_m11` → `reset_m10` → `reset.sql`), `extensions` (`seed_m10` → `seed_m9` → `seed_m11` → `seed_m12b` → `seed_m12a`), `verify` (`verify_m10` → `verify_m11` → `verify_m12b` → `verify_m12a`).
- **Tổng kiểm tra `DL` (`verify-demo-school` + `verify_m10` + `verify_m11` + `verify_m12b` + `verify_m12a`)**: Lần 1 **`51/51 true`**, Lần 2 **`51/51 true`** (`0` lỗi).
- **Tính tất định tuyệt đối giữa 2 lần `--reset` & `--verify`**:
  - M12A `overallSha256` Lần 1 = Lần 2: `ea5cf0bf6f5571bc84172539d72beeb18c979814d0378433d11ff53b19c7d27c`
  - M12B `overallSha256` Lần 1 = Lần 2: `0304100487f50bc0cacf7fd110b145bf6c854a28fb1b9f29a695c908c4fac85c`
  - Base `77` bảng `SHA-256` Lần 1 = Lần 2: `1b7d823257bff35fe147a5e23f6147c62145add76d6f563e5c37fe2d90fc6713` (đã gồm phạm vi vai trò `tu_van_tam_ly` của M12B, tất định 100%)
  - Full tổng hợp `SHA-256` Lần 1 = Lần 2: `4472255a79f8d7e757d5865fbe76d9ec1e8f79a345616820261978f2f71d43fe`
  - `scores`: `142.477` dòng, SHA-256 `c18a9f812ce5d2ce0d51f038318f1667463427e2645060a44a1e00a73bdc8990` (**không đổi 100%**).
