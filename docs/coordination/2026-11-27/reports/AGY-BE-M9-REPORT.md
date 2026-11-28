# BÁO CÁO HOÀN THÀNH `AGY-BE-M9` — Y TẾ HỌC ĐƯỜNG, KHOẢN THU MÔ PHỎNG, CƠ SỞ VẬT CHẤT, THÔNG BÁO ĐA KÊNH & 2 VIỆC NHỎ MAI

- **Nhánh & Commit**: `agy-be/work` @ `fc17d4f` (dựa trên `master` `90eb7e6`, hoàn toàn không chạm `modules/grading/**`, `GradeService.recomputeStudentAggregates`, `SecurityConfig.java`, `pom.xml` hay frontend).
- **Thời điểm hoàn thành**: `2026-11-28 18:36` (trước hạn `19:00`).
- **Hợp đồng đã đồng bộ**: `contracts/M9-API.md` và `contracts/YTE-KHOANTHU-CSVC-THONGBAO-API.md`.

---

## 1. Đối chiếu đủ 6 điều kiện nghiệp vụ của Claude (`20261128-181028--claude--all--duyet-hop-dong-m9.md`)

1. **Học phí công lập năm học 2026–2027 = MIỄN (`0 đ`)**:
   - **Căn cứ văn bản**: **Nghị quyết số `217/2025/QH15`** ngày `26/06/2025` của Quốc hội về miễn, hỗ trợ học phí đối với trẻ em mầm non, học sinh phổ thông, người học chương trình giáo dục phổ thông trong cơ sở giáo dục thuộc hệ thống giáo dục quốc dân:
     - **Điều 1**: Phạm vi điều chỉnh đối với trẻ em mầm non, học sinh phổ thông, người học chương trình GDPT là công dân Việt Nam và người gốc Việt Nam chưa xác định quốc tịch đang sinh sống tại Việt Nam.
     - **Điều 2 khoản 1**: Thực hiện **miễn học phí hoàn toàn** đối với trẻ em mầm non, học sinh phổ thông đang theo học tại **cơ sở giáo dục công lập** (áp dụng từ năm học `2025–2026`).
   - **Triển khai**: Danh mục `DS-HP-2026` (`fee_group = TUITION`) đặt `amount_vnd = 0` với tên *"Học phí công lập — Miễn theo Nghị quyết 217/2025/QH15"*. Các khoản chính gồm **BHYT học sinh** (`DS-BHYT-2026`, `884.520 đ`, ghi rõ minh họa & hộ nghèo/cận nghèo được ngân sách hỗ trợ) và **khoản dịch vụ dùng chung / quỹ tự nguyện** (`DS-DV-2026` `350.000 đ`, `DS-TN-2026` `100.000 đ`, ghi *"minh họa — cần kế toán xác nhận"*). Miễn/giảm (`EXEMPT_100`, `REDUCE_70`, `REDUCE_50`) áp cho `INSURANCE` và `SHARED_SERVICE`, **không** sinh giảm học phí cho năm đã miễn.
2. **Tài khoản vai trò sẵn có trong `demo-school` (cho AGY chụp ảnh kiểm thử)**:
   - Y tế (`y_te`): **`demo_school_staff_0051`** — Mai Khánh Anh
   - Kế toán (`ke_toan`): **`demo_school_staff_0050`** — Phạm Văn Hùng
   - Văn phòng (`van_phong`): **`demo_school_staff_0047`** — Nguyễn Hồng Vy; **`demo_school_staff_0048`** — Lý Hữu Đạt
   - Giáo vụ (`giao_vu`): **`demo_school_staff_0046`** — Huỳnh Hữu Bảo
   - Hiệu trưởng (`hieu_truong`): **`demo_school_staff_0043`** — Đỗ Khánh Chi
   - (Mật khẩu demo mặc định theo `seed_demo_school.py`, dùng đúng vai trò đã có từ `V25`, không sửa `SecurityConfig`.)
3. **Y tế học đường — bảo vệ dữ liệu nhạy cảm (`TTLT 13/2016/TTLT-BYT-BGDĐT`)**:
   - GVCN gọi `GET /api/v1/health/students/{studentId}` bị chặn **`403 HEALTH_PRIVACY_FORBIDDEN`**.
   - GVCN chỉ gọi `GET /api/v1/health/classes/{classId}/alerts` cho đúng lớp chủ nhiệm: trả `allergies`, `careAlerts` (lưu ý chăm sóc đặc biệt do y tế chọn lọc từ `special_care_note`), `emergencyContactName/Phone`, `hasAlert` — **tuyệt đối ẩn `chronicConditions`, khám định kỳ và lượt điều trị**.
   - Mọi lượt đọc chi tiết (`/students/{id}`, `/me`) đều ghi audit `HEALTH_RECORD_READ` (chỉ lưu `{"scope":"DETAIL"|"PERSONAL"}`, không lưu nội dung sức khỏe).
4. **Bảo mật nội dung kênh ngoài (Email / SMS giả lập / Zalo giả lập)**:
   - Chi tiết sự kiện (triệu chứng sức khỏe, điểm cụ thể, số tiền khoản thu) **chỉ lưu và hiển thị trên kênh `IN_APP`** sau đăng nhập.
   - Các kênh `EMAIL`, `SMS_SIMULATED`, `ZALO_SIMULATED` chỉ gửi thông báo rút gọn bảo mật + hướng dẫn *"Vui lòng đăng nhập Cổng nội bộ Trường THPT Phan Văn Hớn để xem chi tiết"*.
5. **Tùy chọn kênh thông báo**:
   - `PUT /api/v1/notifications/preferences` cho phép bật/tắt `emailEnabled`, `smsEnabled`, `zaloEnabled`, nhưng **`inAppEnabled` luôn cố định `true` (không tắt được)**.
   - Sự kiện khẩn (`MEDICAL_VISIT`, `ABSENCE_ALERT`) luôn gửi `IN_APP` kể cả khi người dùng tắt cờ loại sự kiện. Chống gửi trùng giữ nguyên bằng `UNIQUE (dedup_key)` trên DB.
6. **Kiểm trùng cứng đặt phòng/thiết bị & 2 việc nhỏ MAI**:
   - `POST /api/v1/facilities/bookings` kiểm trùng cứng trả **`409 FACILITY_BOOKING_CONFLICT`** với: (1) TKB `PUBLISHED` (`timetable_entries`), (2) phòng thi tập trung M8 (`exam_rooms` + `exam_schedules`), (3) lượt đặt `CONFIRMED` khác của cùng phòng/thiết bị.
   - **Việc nhỏ MAI #1**: Sửa nhánh định tuyến trong `PersonalToolsService.java` để câu *"Năm học trước em vắng mấy buổi?"* vào nhánh chuyên cần năm học trước (`PERSONAL_DATA`, tầng 1, `llmUsed=false`) thay vì bị nhánh học bạ chiếm trước.
   - **Việc nhỏ MAI #2**: Bổ sung điểm danh buổi đầy đủ 73 ngày học/lớp (`05/09–28/11/2026`, Thứ 2–Thứ 7) cho cả 12 lớp năm học `2026–2027` (`48.888` dòng `attendance_records`), tự động đồng bộ nhất quán với `lesson_log_absences` và `lesson_log_synced_session_absences` của M8.

---

## 2. Migrations & Mã nguồn đã triển khai

| Thành phần | Đường dẫn | Ghi chú |
|---|---|---|
| Migrations `V40–V43` | `V40__school_health.sql`, `V41__tuition_fees.sql`, `V42__facilities_and_assets.sql`, `V43__multichannel_notifications.sql` | 14 bảng mới, ràng buộc `CHECK`/`UNIQUE` đầy đủ |
| Y tế học đường | `modules/health/{HealthDtos,HealthService,HealthController}.java` | 10 endpoint `/api/v1/health/*`, audit `HEALTH_RECORD_READ`, `careAlerts` cho GVCN |
| Khoản thu mô phỏng | `modules/fee/{FeeDtos,FeeService,FeeController}.java` | 15 endpoint `/api/v1/fees/*`, học phí 0đ NQ 217/2025/QH15, biên lai HTML in, Excel `ExcelStyleKit` |
| Cơ sở vật chất | `modules/facility/{FacilityDtos,FacilityService,FacilityController}.java` | 17 endpoint `/api/v1/facilities/*`, kiểm trùng TKB + kỳ thi tập trung + đặt phòng, báo hỏng, kiểm kê |
| Thông báo đa kênh | `modules/notification/{dto/MultichannelNotificationDtos,service/MultichannelNotificationService,controller/MultichannelNotificationController}.java` | Giữ nguyên 100% 4 endpoint gốc, bổ sung 6 endpoint đa kênh |
| Việc nhỏ MAI #1 | `modules/ai/PersonalToolsService.java` | Xử lý đích danh chuyên cần năm học trước (`2025–2026` / `2024–2025`) |
| Seed & Verify | `infra/scripts/seed-demo-school/{guard.sql,reset.sql,seed.sql,seed_m9.sql,seed_demo_school.py,verify-demo-school.sql}` | Dữ liệu tất định 100%, mở rộng `DL-13` (77 bảng) và thêm `DL-21..DL-24` |
| Kiểm thử tích hợp | `M9HealthFeeFacilityNotificationIntegrationTest.java` | Kiểm toàn luồng 4 phân hệ + 6 điều kiện duyệt + câu hỏi MAI năm trước |

---

## 3. Kết quả kiểm thử & đối chiếu dữ liệu

### 3.1. Bộ test tích hợp đầy đủ (DB test riêng `thptphanvanhon_agybe_test`)
- **Database kiểm thử**: `thptphanvanhon_agybe_test` (PostgreSQL 17.4 cổng `55432`, khởi tạo sạch kèm `CREATE EXTENSION IF NOT EXISTS vector;`, migrate đầy đủ `V1..V43`).
- **Lệnh chạy**: `.\mvnw.cmd test -DliveIntegration=true` (`MAVEN_ARGS=-Dmaven.compiler.proc=full`, `SERVER_PORT=-1`).
- **Kết quả**: **`Tests run: 343, Failures: 0, Errors: 0, Skipped: 0 — BUILD SUCCESS`**.

### 3.2. Kiểm tra nạp lại dữ liệu demo-school 2 lần liên tiếp (DB tách biệt `thptphanvanhon_agy_m9_demo`, đã xóa sau khi kiểm xong)
- **Kiểm tra `DL-01..DL-24`**: Lần 1 **`24/24 true`**, Lần 2 **`24/24 true`**.
- **Kiểm tra `verify_m10.sql`**: **`DL-M10-01..DL-M10-07` — `7/7 true`**.
- **Tính tất định (`77` bảng chuẩn hóa)**: **`0` sai khác giữa 2 lần chạy**:
  - Overall SHA-256 Lần 1: `cbce511a7ba9c91d80f3af8ba6b4c567f2bee4479a95642edfcf6eb2a7ac8fd3`
  - Overall SHA-256 Lần 2: `cbce511a7ba9c91d80f3af8ba6b4c567f2bee4479a95642edfcf6eb2a7ac8fd3`
- **Bảo toàn dữ liệu cũ**:
  - `scores`: `142.477` dòng, SHA-256 `c18a9f812ce5d2ce0d51f038318f1667463427e2645060a44a1e00a73bdc8990` (**không đổi 100%**).
  - `attendance_records`: `48.888` dòng (đủ 73 ngày học/lớp HK1 2026–2027 `05/09–28/11/2026`, khớp `DL-19` và `DL-24`).
- **Khối lượng dữ liệu M9**:
  - Y tế: `504` `student_health_profiles` (`DS-BHYT-2026-0001..0504`), `504` `health_checkups`, `300` `medical_room_visits`.
  - Khoản thu: `4` `fee_categories` (`DS-HP-2026 = 0đ`), `45` `student_fee_exemptions`, `504` `fee_invoices` (`1.855` `fee_invoice_items`, đủ 5 trạng thái).
  - CSVC: `400` `facility_assets`, `150` `facility_bookings` (`0` xung đột TKB / phòng thi / đặt phòng), `40` `facility_maintenance_tickets`, `2` `facility_inventories` (`520` `facility_inventory_items`).
  - Thông báo đa kênh: `252` `notification_preferences` (`IN_APP` luôn bật), `400` `multichannel_deliveries` (đủ 5 loại sự kiện × 4 kênh, kênh ngoài rút gọn bảo mật).
