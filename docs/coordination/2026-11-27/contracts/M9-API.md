# HỢP ĐỒNG API MỐC `M9` — Y TẾ HỌC ĐƯỜNG, KHOẢN THU, CƠ SỞ VẬT CHẤT & THÔNG BÁO ĐA KÊNH (`M9-API`)

- **Mốc**: `AGY-BE-M9` ↔ `AGY-M9` (tệp song song tương đương: `contracts/YTE-KHOANTHU-CSVC-THONGBAO-API.md`)
- **Ngày ban hành**: `2026-11-28`
- **Migrations**: tiếp nối ngay sau `V39` (`M10`):
  - `V40__school_health.sql` (Y tế học đường)
  - `V41__tuition_fees.sql` (Khoản thu mô phỏng)
  - `V42__facilities_and_assets.sql` (Cơ sở vật chất & thiết bị)
  - `V43__multichannel_notifications.sql` (Thông báo phụ huynh đa kênh)
- **Phối hợp nhánh**: Không chỉnh sửa `GradeService.recomputeStudentAggregates` và module `grading` (dành cho `CODEX-M11`); không chỉnh sửa `SecurityConfig.java` hay `pom.xml`.
- **Căn cứ quy chế & minh bạch phạm vi (đã cập nhật theo 6 điều kiện duyệt M9 của Claude)**:
  - **Y tế học đường**: Thông tư liên tịch `13/2016/TTLT-BYT-BGDĐT` quy định về công tác y tế trường học. Hồ sơ sức khỏe là **dữ liệu nhạy cảm**: mọi lượt đọc chi tiết đều ghi audit (`HEALTH_RECORD_READ`, không lưu nội dung); **GVCN chỉ xem cảnh báo an toàn do y tế chọn lọc (`allergies`, `careAlerts`, liên hệ khẩn cấp), tuyệt đối không xem chẩn đoán `chronicConditions` hay chi tiết khám/điều trị**; thẻ BHYT dùng mã giả lập (`DS-BHYT-*`).
  - **Khoản thu (mô phỏng — KHÔNG thanh toán trực tuyến thật)**: **Học phí công lập năm học 2026–2027 = MIỄN (`0 đ`)** theo Điều 2 khoản 1 **Nghị quyết `217/2025/QH15`** ngày 26/06/2025 của Quốc hội; các khoản chính là **BHYT học sinh** (bắt buộc; hộ nghèo/cận nghèo được ngân sách hỗ trợ — ghi "minh họa") và **khoản dịch vụ/thỏa thuận/tự nguyện** (ghi "minh họa — cần kế toán xác nhận"). Miễn/giảm áp cho BHYT và khoản dịch vụ theo đối tượng (không giảm học phí đã miễn). Chỉ ghi nhận thu thủ công (`CASH`, `BANK_TRANSFER_RECORDED`), xuất biên lai HTML in và Excel `.xlsx`.
  - **Cơ sở vật chất**: thông lệ quản lý thiết bị dạy học, đặt phòng/thiết bị và kiểm kê tài sản cuối năm (*thông lệ — cần thầy cô xác nhận*). Kiểm trùng cứng với TKB `PUBLISHED`, phòng thi tập trung M8 (`exam_rooms`) và lượt đặt `CONFIRMED` khác (`409 FACILITY_BOOKING_CONFLICT`).
  - **Thông báo đa kênh**: kết hợp trong hệ thống (`IN_APP` — **không tắt được**, sự kiện khẩn luôn gửi `IN_APP`), email qua Mailpit (`EMAIL`) và **kênh SMS/Zalo giả lập** (`SMS_SIMULATED`, `ZALO_SIMULATED`), chống gửi trùng bằng khóa duy nhất `dedup_key`. **Kênh ngoài (`EMAIL`, `SMS_SIMULATED`, `ZALO_SIMULATED`) chỉ gửi nội dung rút gọn bảo mật + hướng dẫn đăng nhập cổng nội bộ, không chứa chi tiết sức khỏe/điểm/số tiền nợ cụ thể.**
- **Quy ước chung**:
  - Bọc JSON trong `ApiResponse<T>`; lỗi trả RFC 9457 `ProblemDetail` (`code`, `detail` tiếng Việt).
  - Mọi trường trạng thái/loại/phân loại đều trả kèm trường `...Label` tiếng Việt.

---

## PHẦN 1 — Y TẾ HỌC ĐƯỜNG (`/api/v1/health`)

| Method | Đường dẫn | Quyền truy cập | Mô tả & Trường chính |
|---|---|---|---|
| `GET` | `/api/v1/health/profiles?classId=&grade=&search=&page=&size=` | `y_te`, `principal` | Danh sách hồ sơ sức khỏe HS (kèm `bmi`, `bmiCategory`, `bmiCategoryLabel`, `insuranceCardNo`, `insuranceStatus`, `insuranceStatusLabel`, `hasAlert`). |
| `GET` | `/api/v1/health/students/{studentId}` | `y_te`, `principal`, chính HS, PH `VERIFIED` (**GVCN → `403`**) | Chi tiết hồ sơ sức khỏe + BHYT + danh sách khám định kỳ + lượt đến phòng y tế. **Ghi audit `HEALTH_RECORD_READ`**. |
| `PUT` | `/api/v1/health/students/{studentId}` | `y_te`, `principal` | Cập nhật chiều cao, cân nặng (tự tính BMI), thị lực, dị ứng, bệnh mãn tính, liên hệ khẩn cấp, BHYT giả lập. |
| `GET` | `/api/v1/health/classes/{classId}/alerts` | `gv_chunhiem` (đúng lớp), `y_te`, `principal` | **Cảnh báo an toàn lớp chủ nhiệm**: chỉ trả `allergies`, `careAlerts` (lưu ý do y tế chọn lọc), `emergencyContactName/Phone`, `hasAlert` — **ẩn hoàn toàn `chronicConditions`, chi tiết khám bệnh & lượt điều trị**. |
| `GET` | `/api/v1/health/checkups?academicYearId=&classId=&studentId=` | `y_te`, `principal`, HS/PH của con | Danh sách đợt khám sức khỏe định kỳ. |
| `POST` | `/api/v1/health/checkups` | `y_te`, `principal` | Ghi nhận kết quả khám định kỳ mới (tự tính `bmi`, `bmiCategory`, `hasMyopia`, đồng bộ chỉ số mới nhất lên hồ sơ). |
| `GET` | `/api/v1/health/visits?fromDate=&toDate=&classId=&studentId=&status=` | `y_te`, `principal`, HS/PH của con | Sổ theo dõi lượt đến phòng y tế. |
| `POST` | `/api/v1/health/visits` | `y_te`, `principal` | Ghi nhận lượt đến phòng y tế (`symptoms`, `temperatureC`, `treatment`, `notifiedGuardian`, `sentHome`, `status`: `TREATED\|SENT_HOME\|REFERRED\|MONITORING`). Nếu `notifiedGuardian=true` hoặc `sentHome=true` → tự phát thông báo đa kênh `MEDICAL_VISIT` cho PH. |
| `GET` | `/api/v1/health/me?studentId=` | `student`, `guardian` (`VERIFIED`) | Tra cứu hồ sơ sức khỏe, BHYT, khám định kỳ & lượt đến phòng y tế của bản thân/con (ghi audit). |
| `GET` | `/api/v1/health/stats?academicYearId=` | `y_te`, `principal` | Thống kê BMI theo khối, tỷ lệ cận thị, tình trạng thẻ BHYT, lượt đến phòng y tế theo tháng/trạng thái. |

---

## PHẦN 2 — KHOẢN THU MÔ PHỎNG (`/api/v1/fees`)

> Lưu ý hiển thị bắt buộc trên UI & biên lai: *"Số tiền minh họa — hệ thống chỉ ghi nhận thủ công, không thực hiện thanh toán trực tuyến."*

| Method | Đường dẫn | Quyền truy cập | Mô tả & Trường chính |
|---|---|---|---|
| `GET` | `/api/v1/fees/categories?academicYearId=` | `ke_toan`, `principal`, `gv_chunhiem`, `guardian`, `student` | Danh mục khoản thu năm học (`feeGroup`: `TUITION\|INSURANCE\|SHARED_SERVICE\|VOLUNTARY`, `feeGroupLabel`, `amountVnd`, `dueDate`, `isIllustrative: true`). |
| `POST` | `/api/v1/fees/categories` | `ke_toan`, `principal` | Tạo khoản thu mới cho năm học. |
| `PUT` | `/api/v1/fees/categories/{id}` | `ke_toan`, `principal` | Cập nhật khoản thu (kèm kiểm tra `version`). |
| `GET` | `/api/v1/fees/exemptions?academicYearId=&classId=` | `ke_toan`, `principal` | Danh sách đối tượng miễn/giảm (`EXEMPT_100`, `REDUCE_70`, `REDUCE_50`, kèm `exemptionTypeLabel`). |
| `PUT` | `/api/v1/fees/exemptions` | `ke_toan`, `principal` | Gán/cập nhật đối tượng miễn giảm cho học sinh trong năm học. |
| `POST` | `/api/v1/fees/invoices/generate` | `ke_toan`, `principal` | Lập hàng loạt phiếu thu theo năm học (tự áp dụng mức miễn giảm cho khoản `TUITION`, idempotent). |
| `GET` | `/api/v1/fees/invoices?academicYearId=&classId=&status=&search=&page=&size=` | `ke_toan`, `principal`, `gv_chunhiem` (đúng lớp) | Danh sách phiếu thu (`status`: `UNPAID\|PARTIAL\|PAID\|OVERDUE\|EXEMPT`, `statusLabel`, `totalAmountVnd`, `discountAmountVnd`, `payableAmountVnd`, `paidAmountVnd`, `remainingAmountVnd`, `illustrativeNote`). |
| `GET` | `/api/v1/fees/invoices/{invoiceId}` | `ke_toan`, `principal`, GVCN lớp, HS/PH của con | Chi tiết phiếu thu gồm `items[]`. |
| `POST` | `/api/v1/fees/invoices/{invoiceId}/record-payment` | `ke_toan`, `principal` | Ghi nhận đã nộp (`amountVnd`, `paymentMethod`: `CASH\|BANK_TRANSFER_RECORDED`, `paymentNote`, `version`). Kiểm tra không vượt số tiền phải nộp. |
| `GET` | `/api/v1/fees/invoices/{invoiceId}/receipt` | `ke_toan`, `principal`, HS/PH của con | Trả biên lai in HTML (`text/html; charset=UTF-8`) sẵn sàng in/xuất PDF, ghi rõ nhãn **"Số tiền minh họa — phiếu ghi nhận thu nội bộ"**. |
| `GET` | `/api/v1/fees/classes/{classId}/debt?academicYearId=` | `ke_toan`, `principal`, `gv_chunhiem` (đúng lớp) | Tổng hợp công nợ theo lớp & danh sách HS còn nợ. |
| `GET` | `/api/v1/fees/stats?academicYearId=` | `ke_toan`, `principal` | Tổng hợp toàn trường (tổng phải thu, đã thu, còn nợ, số HS miễn/giảm, chi tiết theo lớp). |
| `GET` | `/api/v1/fees/export?academicYearId=&classId=` | `ke_toan`, `principal` | Xuất Excel `.xlsx` sổ theo dõi khoản thu & công nợ lớp (dùng `ExcelStyleKit`). |
| `GET` | `/api/v1/fees/me?academicYearId=&studentId=` | `student`, `guardian` (`VERIFIED`) | Xem khoản thu & phiếu thu của bản thân/con. |
| `POST` | `/api/v1/fees/invoices/{invoiceId}/remind` | `ke_toan`, `principal` | Phát thông báo nhắc khoản thu đến hạn (`FEE_DUE`) đa kênh cho PH (chống gửi trùng theo ngày). |

---

## PHẦN 3 — CƠ SỞ VẬT CHẤT & THIẾT BỊ (`/api/v1/facilities`)

| Method | Đường dẫn | Quyền truy cập | Mô tả & Trường chính |
|---|---|---|---|
| `GET` | `/api/v1/facilities/rooms` | Cán bộ, GV | Danh sách phòng học/phòng chức năng (`rooms`) kèm số thiết bị hiện có & trạng thái. |
| `GET` | `/api/v1/facilities/assets?roomId=&category=&conditionStatus=&bookable=&search=&page=&size=` | Cán bộ, GV | Danh mục thiết bị/tài sản (`categoryLabel`, `conditionStatusLabel`, `yearInUse`, `quantity`). |
| `POST` | `/api/v1/facilities/assets` | `van_phong`, `giao_vu`, `principal` | Thêm thiết bị/tài sản mới. |
| `PUT` | `/api/v1/facilities/assets/{id}` | `van_phong`, `giao_vu`, `principal` | Cập nhật thông tin/tình trạng/phòng đặt thiết bị. |
| `GET` | `/api/v1/facilities/bookings?roomId=&assetId=&fromDate=&toDate=&status=&mine=` | Cán bộ, GV | Lịch đặt phòng chức năng / thiết bị dạy học. |
| `POST` | `/api/v1/facilities/bookings` | Cán bộ, GV | Đặt phòng/thiết bị (`roomId`, `assetId`, `bookingDate`, `session`, `startPeriod`, `endPeriod`, `purpose`, `classId`). **Kiểm trùng cứng** với: (1) TKB `PUBLISHED` của phòng, (2) lượt đặt `CONFIRMED` khác của cùng phòng/thiết bị, (3) phòng thi tập trung → trùng trả **`409 FACILITY_BOOKING_CONFLICT`**. |
| `POST` | `/api/v1/facilities/bookings/{id}/cancel` | Người đặt hoặc `van_phong`/`giao_vu`/`principal` | Hủy lượt đặt phòng/thiết bị. |
| `GET` | `/api/v1/facilities/maintenance?status=&priority=&roomId=` | Cán bộ, GV | Danh sách phiếu báo hỏng (`REPORTED\|ASSIGNED\|IN_PROGRESS\|COMPLETED\|CLOSED`, kèm `statusLabel`, `priorityLabel`). |
| `POST` | `/api/v1/facilities/maintenance` | Cán bộ, GV | Gửi phiếu báo hỏng phòng/thiết bị (tự chuyển thiết bị sang `NEEDS_REPAIR` nếu đang `GOOD`/`FAIR`). |
| `PUT` | `/api/v1/facilities/maintenance/{id}/assign` | `van_phong`, `giao_vu`, `principal` | Giao nhân sự xử lý phiếu báo hỏng (`assignedTo`, `note`) → `ASSIGNED`. |
| `PUT` | `/api/v1/facilities/maintenance/{id}/complete` | Người được giao hoặc `van_phong`/`giao_vu`/`principal` | Hoàn thành sửa chữa (`resolutionNote`, `assetConditionAfter`) → `COMPLETED`, cập nhật lại tình trạng thiết bị. |
| `GET` | `/api/v1/facilities/inventories?academicYearId=` | `van_phong`, `giao_vu`, `principal` | Danh sách đợt kiểm kê cuối năm. |
| `POST` | `/api/v1/facilities/inventories` | `van_phong`, `giao_vu`, `principal` | Tạo đợt kiểm kê (tự chụp danh sách thiết bị hiện hành). |
| `GET` | `/api/v1/facilities/inventories/{id}` | `van_phong`, `giao_vu`, `principal` | Chi tiết đợt kiểm kê kèm danh sách hạng mục đối chiếu. |
| `PUT` | `/api/v1/facilities/inventories/{id}/items` | `van_phong`, `giao_vu`, `principal` | Cập nhật số lượng thực tế & tình trạng kiểm kê từng thiết bị. |
| `POST` | `/api/v1/facilities/inventories/{id}/complete` | `van_phong`, `giao_vu`, `principal` | Chốt hoàn thành kiểm kê (`COMPLETED`). |
| `GET` | `/api/v1/facilities/stats` | `van_phong`, `giao_vu`, `principal` | Thống kê tài sản theo tình trạng/loại, lượt đặt sắp tới, phiếu báo hỏng theo trạng thái. |

---

## PHẦN 4 — THÔNG BÁO PHỤ HUYNH ĐA KÊNH (`/api/v1/notifications`)

> Giữ nguyên 100% 4 endpoint hiện có (`GET /api/v1/notifications`, `GET /unread-count`, `PUT /{id}/read`, `PUT /read-all`) và bổ sung các endpoint đa kênh dưới đây:

| Method | Đường dẫn | Quyền truy cập | Mô tả & Trường chính |
|---|---|---|---|
| `GET` | `/api/v1/notifications/preferences` | Mọi tài khoản đăng nhập | Xem cấu hình kênh nhận (`inAppEnabled`, `emailEnabled`, `smsEnabled`, `zaloEnabled`, và cờ từng sự kiện `notifyGrades`, `notifyAttendance`, `notifyLibrary`, `notifyFees`, `notifyHealth`). |
| `PUT` | `/api/v1/notifications/preferences` | Mọi tài khoản đăng nhập | Cập nhật lựa chọn kênh nhận & nhóm sự kiện của người dùng/phụ huynh. |
| `GET` | `/api/v1/notifications/deliveries?eventType=&channel=&status=&studentId=&page=&size=` | Mọi tài khoản đăng nhập (phạm vi theo quyền) | Hàng đợi & nhật ký gửi đa kênh (`IN_APP`, `EMAIL`, `SMS_SIMULATED`, `ZALO_SIMULATED`, `channelLabel`, `eventTypeLabel`, `statusLabel`, `simulated`, `providerNote`). PH/HS chỉ thấy nhật ký của mình; GVCN xem lớp mình; BGH/Giáo vụ xem toàn trường. |
| `POST` | `/api/v1/notifications/deliveries/{id}/read` | Người nhận bản ghi | Đánh dấu đã đọc trên nhật ký đa kênh (`readAt`, `status = READ`). |
| `POST` | `/api/v1/notifications/dispatch-events` | `giao_vu`, `principal`, `gv_chunhiem` | Quét & phát thông báo đa kênh chống trùng (`dedup_key`) cho 5 loại sự kiện: `GRADE_PUBLISHED`, `ABSENCE_ALERT`, `LIBRARY_OVERDUE`, `FEE_DUE`, `MEDICAL_VISIT` (tùy chọn lọc `eventTypes[]`, `classId`). Kênh `EMAIL` đẩy qua `MailQueue` (Mailpit); `SMS_SIMULATED` & `ZALO_SIMULATED` ghi hàng đợi/nhật ký giả lập, không gọi nhà mạng. Trả `{ createdCount, skippedDuplicateCount, skippedOptOutCount, byChannel }`. |
| `GET` | `/api/v1/notifications/stats?classId=` | `giao_vu`, `principal`, `gv_chunhiem` | Thống kê đã gửi / đã đọc / tỷ lệ đọc theo kênh (`IN_APP`, `EMAIL`, `SMS_SIMULATED`, `ZALO_SIMULATED`) và theo loại sự kiện. |
