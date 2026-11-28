# API vận hành trường · Phần A (`AGY-BE-M12A`)

Ứng dụng quản lý THPT Phan Văn Hớn · Hợp đồng backend cho AGY · 28/11/2026.

## Quy ước chung (đồng nhất 100% với `VAN-HANH-B-API.md`)

- Tiền tố `/api/v1`. JSON thành công dùng `ApiResponse`, trường `success` và `data`.
- Danh sách phân trang trả `data: { items: [...], summary: {...} }` và `meta: { page, size, totalItems, totalPages }`. `page` bắt đầu từ `1`, `size` mặc định `20`, tối đa `100`. `summary` tính trên toàn tập sau phân quyền và lọc, trước phân trang.
- Thời gian theo ISO 8601, múi giờ nghiệp vụ `Asia/Ho_Chi_Minh`. Mọi trường enum đi kèm nhãn tiếng Việt `...Label`. Lỗi trả RFC 9457 `ProblemDetail` có trường `code`.
- Cập nhật trạng thái có kiểm tra `version`; lệch phiên bản trả `409 STALE_VERSION`. Mọi thao tác ghi yêu cầu phiên đăng nhập + CSRF.
- Quyền và phạm vi kiểm tra trong service layer; tài khoản `admin` kỹ thuật không tự có quyền nghiệp vụ.
- Phạm vi bản gọn (không làm ở đợt này): cấu hình lại bộ tiêu chí qua UI, luồng duyệt nhiều cấp, tải tệp đính kèm thật (chỉ lưu tên tệp `attachmentName`), trang thống kê riêng.
- **Số migration**: lấy 1–2 tệp Flyway ngay sau khi Claude gộp M9 (`V40–V43`) và M11 (`V44+`) vào `master` (dự kiến `V46__school_operations_part_a.sql` hoặc theo số Claude chốt).
- **Cách ly dữ liệu tư vấn (điều kiện từ `duyet-hop-dong-m12b.md`)**: các phân hệ Phần A (thi đua, văn thư, nghỉ phép, họp PH) không đọc, tham chiếu hay phát thông báo về lịch/hồ sơ tư vấn tâm lý.

---

## 2.1 Thi đua nề nếp lớp — `/api/v1/emulation`

- **Căn cứ**: Quy chế thi đua nề nếp học sinh nội bộ trường THPT (*thông lệ — cần nhà trường xác nhận thang điểm thực tế*).
- **Quyền**:
  - Ghi/cập nhật/xóa phiếu chấm điểm thi đua: `giam_thi`, `doan_truong` (cờ đỏ/Đoàn trường), `principal` (`hieu_truong`, `pho_hieu_truong`).
  - Xem sổ điểm & bảng xếp hạng tuần: mọi cán bộ, giáo viên (GVCN xem bảng xếp hạng toàn trường để biết thứ hạng lớp và xem chi tiết phiếu của lớp mình), `student` chỉ xem bảng xếp hạng lớp mình (không lộ tên HS khác trong biên bản vi phạm).
- **Bảng tiêu chí cố định** (`criteriaCode`):
  - Điểm trừ: `LATE_ARRIVAL` (-2đ, Đi học trễ), `UNIFORM_VIOLATION` (-2đ, Sai đồng phục/tác phong), `HYGIENE_ISSUE` (-3đ, Vệ sinh lớp chưa đạt), `DISORDER` (-4đ, Mất trật tự/vi phạm nội quy).
  - Điểm cộng: `GOOD_DEED` (+3đ, Gương người tốt việc tốt), `CLEAN_CLASS` (+2đ, Lớp sạch đẹp), `ACTIVITY_BONUS` (+5đ, Thành tích phong trào/Đoàn).
  - **Liên kết Sổ đầu bài M8 (`lesson_logs`)**: khi tổng hợp tuần, hệ thống tự động cộng/trừ điểm giờ học từ xếp loại `A/B/C/D` của các tiết đã ký trong `lesson_logs` (`A`: +2đ, `B`: +1đ, `C`: -2đ, `D`: -5đ; gốc 100 điểm/tuần).

| Method và đường dẫn | Dữ liệu / quyền |
|---|---|
| `GET /api/v1/emulation/criteria` | Danh mục tiêu chí thi đua cố định (`code`, `label`, `category`, `categoryLabel`, `defaultPoints`). |
| `GET /api/v1/emulation/entries?yearId=&weekNumber=&classId=&criteriaCode=&page=&size=` | Danh sách ghi nhận thi đua theo ngày/lớp (`data: { items, summary }`). Hàng gồm `id, yearId, weekNumber, entryDate, classId, className, criteriaCode, criteriaLabel, points, note, recordedBy, recordedByName, version`. `summary: { totalEntries, bonusPoints, penaltyPoints, classesRecorded }`. |
| `POST /api/v1/emulation/entries` | `giam_thi`, `doan_truong`, `principal`. Body `{ yearId, weekNumber, entryDate, classId, criteriaCode, points, note }`. Tự xác định `weekNumber` theo ngày nếu bỏ trống. |
| `DELETE /api/v1/emulation/entries/{id}?version=` | Người ghi hoặc `giam_thi`, `principal`. Kiểm tra `version` (`409 STALE_VERSION`). |
| `GET /api/v1/emulation/weekly-ranking?yearId=&weekNumber=` | Tự động tổng hợp tuần & xếp hạng toàn trường: mỗi lớp gồm `rank, classId, className, gradeLevel, basePoints (100), manualBonus, manualPenalty, lessonLogPoints, lessonLogGradeA, lessonLogGradeB, lessonLogGradeC, lessonLogGradeD, totalPoints, ratingLabel` (Xuất sắc / Tốt / Khá / Cần cố gắng) và `summary: { weekNumber, classCount, topClassName, averagePoints }`. |

---

## 2.2 Văn thư (công văn đi/đến) & Lịch công tác tuần — `/api/v1/correspondence` & `/api/v1/work-calendar`

- **Căn cứ**: Tham chiếu quy định về công tác văn thư theo Nghị định `30/2020/NĐ-CP` (*bản gọn nội bộ — chỉ lưu tên tệp `attachmentName`, cần văn thư nhà trường xác nhận quy trình luân chuyển thực tế*).
- **Quyền**:
  - Tạo/cập nhật/phân công công văn: `van_phong`, `principal`.
  - Xem danh sách công văn: `van_phong`, `principal` (toàn trường); cán bộ/GV được giao xử lý (`assigneeId = me`) xem công văn liên quan.
  - Hoàn thành xử lý công văn: `assigneeId` được giao hoặc `van_phong`, `principal`.
  - Lịch công tác tuần: mọi cán bộ, giáo viên xem được; `principal`, `van_phong`, `giao_vu` tạo/cập nhật/xóa sự kiện.

| Method và đường dẫn | Dữ liệu / quyền |
|---|---|
| `GET /api/v1/correspondence?direction=&status=&overdueOnly=&q=&page=&size=` | Sổ công văn gộp (`direction`: `DEN` / `DI`, `directionLabel`, `registerNo`, `documentCode`, `agency`, `summary`, `documentDate`, `receivedDate`, `dueDate`, `assigneeId`, `assigneeName`, `attachmentName`, `status`: `NEW\|IN_PROGRESS\|COMPLETED`, `statusLabel`, `overdue`, `version`). `summary: { total, incomingCount, outgoingCount, inProgressCount, overdueCount }`. |
| `GET /api/v1/correspondence/{id}` | Chi tiết văn bản + ghi chú xử lý (`resolutionNote`). |
| `POST /api/v1/correspondence` | `van_phong`, `principal`. Body `{ direction, registerNo, documentCode, agency, summary, documentDate, receivedDate, dueDate, assigneeId, attachmentName }`. |
| `PUT /api/v1/correspondence/{id}/assign` | `van_phong`, `principal`. Body `{ assigneeId, dueDate, note, version }` → chuyển `IN_PROGRESS` (`409 STALE_VERSION`). |
| `PUT /api/v1/correspondence/{id}/complete` | Người được giao hoặc `van_phong`, `principal`. Body `{ resolutionNote, version }` → chuyển `COMPLETED`. |
| `GET /api/v1/work-calendar?weekStart=&scope=&page=&size=` | Lịch công tác tuần (`id, weekStart, eventDate, startTime, endTime, title, location, leadUserId, leadName, participants, scope`: `BGH\|WHOLE_SCHOOL\|DEPARTMENT`, `scopeLabel`, `notes, version`). `summary: { totalEvents, bghEvents, wholeSchoolEvents }`. |
| `POST /api/v1/work-calendar` | `principal`, `van_phong`, `giao_vu`. Tạo sự kiện lịch công tác tuần. |
| `PUT /api/v1/work-calendar/{id}` / `DELETE /api/v1/work-calendar/{id}?version=` | `principal`, `van_phong`, `giao_vu`. Cập nhật/xóa kèm kiểm tra `version`. |

---

## 2.3 Nghỉ phép giáo viên → Dạy thay — `/api/v1/staff-leaves`

- **Căn cứ**: Quy trình bố trí dạy thay nội bộ 1 cấp duyệt (*thông lệ — cần Ban Giám hiệu xác nhận*).
- **Quyền**:
  - Tạo đơn nghỉ phép: mọi giáo viên/cán bộ (`teacher`, `gv_bomon`, `gv_chunhiem`, `to_truong`, `to_pho`, nhân viên).
  - Xem danh sách: giáo viên xem đơn của mình; `to_truong`/`to_pho` xem đơn tổ chuyên môn của mình (**chỉ xem — không có quyền duyệt**); `pho_hieu_truong`, `hieu_truong`, `giao_vu` xem toàn trường.
  - Duyệt / từ chối đơn (1 bước) & gán dạy thay: **`pho_hieu_truong` / `hieu_truong`** (và `giao_vu` hỗ trợ phân công dạy thay sau khi duyệt).
- **Thuật toán gợi ý GV dạy thay (`GET /api/v1/staff-leaves/{id}/suggest-substitutes`)**:
  1. Xác định các tiết GV xin nghỉ phải dạy theo TKB `PUBLISHED` trong khoảng `fromDate..toDate` + `session`.
  2. Với mỗi tiết, lọc ứng viên: (a) cùng môn (`main_subject_id` hoặc `teaching_assignments`), (b) **không có tiết TKB `PUBLISHED`**, không có `teacher_unavailability`, không đã được gán dạy thay vào cùng ngày/buổi/tiết, (c) sắp xếp ưu tiên **số tiết dạy thay đã nhận trong học kỳ ít nhất** (`substitutionCount ASC`).
  3. Khi xác nhận gán (`POST /api/v1/staff-leaves/{id}/substitutions`): lưu `staff_substitutions` **và tự động đồng bộ vào `lesson_logs` của M8** (`lesson_mode = 'SUBSTITUTE'`, `actual_teacher_id = substituteTeacherId`, `substitute_reason`) nếu tiết tương ứng đã tồn tại trong `lesson_logs` và chưa ký duyệt tuần!

| Method và đường dẫn | Dữ liệu / quyền |
|---|---|
| `GET /api/v1/staff-leaves?status=&departmentId=&mine=&page=&size=` | Danh sách đơn nghỉ phép (`id, teacherId, teacherName, departmentId, departmentName, leaveType`: `SICK\|PERSONAL\|OFFICIAL_DUTY\|MATERNITY\|OTHER`, `leaveTypeLabel, fromDate, toDate, session`: `MORNING\|AFTERNOON\|ALL_DAY`, `sessionLabel, reason, status`: `PENDING\|APPROVED\|REJECTED`, `statusLabel, reviewerId, reviewerName, reviewNote, substitutionCount, version`). `summary: { total, pending, approved, rejected, assignedSubstitutions }`. |
| `GET /api/v1/staff-leaves/{id}` | Chi tiết đơn kèm danh sách các tiết dạy thay đã phân công (`substitutions[]`). |
| `POST /api/v1/staff-leaves` | GV/cán bộ gửi đơn mới `{ leaveType, fromDate, toDate, session, reason }`. |
| `PUT /api/v1/staff-leaves/{id}/review` | `pho_hieu_truong`, `hieu_truong` (`to_truong` bị chặn **`403`**). Body `{ decision`: `APPROVED\|REJECTED`, `reviewNote, version }`. |
| `GET /api/v1/staff-leaves/{id}/suggest-substitutes` | `principal`, `giao_vu`. Trả danh sách các tiết bị ảnh hưởng kèm danh sách ứng viên gợi ý (`teacherId, teacherName, subjectId, priorSubCount, available`). |
| `POST /api/v1/staff-leaves/{id}/substitutions` | `principal`, `giao_vu` (chỉ khi đơn `APPROVED`). Body `{ lessonDate, session, periodNo, classId, subjectId, substituteTeacherId, note }`. Kiểm trùng lịch TKB/dạy thay (`409 SUBSTITUTE_CONFLICT`), tự đồng bộ `lesson_logs` M8 nếu có. |

---

## 2.4 Họp phụ huynh — `/api/v1/parent-meetings`

- **Căn cứ**: Thông lệ tổ chức họp phụ huynh đầu năm & giữa/cuối học kỳ (*thông lệ — cần nhà trường xác nhận*).
- **Quyền**:
  - Tạo/cập nhật lịch họp, gửi giấy mời, điểm danh, lưu biên bản: `gv_chunhiem` (đúng lớp chủ nhiệm), `principal`, `giao_vu`.
  - Xác nhận tham dự (`rsvp`): `guardian` (`VERIFIED` có con thuộc lớp đó).
  - Xem lịch họp & biên bản: `principal`, `giao_vu`, `gv_chunhiem` (lớp mình), `guardian` (`VERIFIED` lớp con), `student` (lớp mình — chỉ xem lịch, không sửa).
- **Liên kết thông báo đa kênh M9**: khi gửi giấy mời (`POST /api/v1/parent-meetings/{id}/send-invitations`), tự phát qua `MultichannelNotificationService` (`SCHOOL_NOTICE`) tới toàn bộ phụ huynh `VERIFIED` của lớp (kênh ngoài rút gọn bảo mật, `IN_APP` đầy đủ thời gian/địa điểm/nội dung họp).

| Method và đường dẫn | Dữ liệu / quyền |
|---|---|
| `GET /api/v1/parent-meetings?yearId=&classId=&phase=&status=&page=&size=` | Danh sách buổi họp (`id, yearId, classId, className, homeroomTeacherName, phase`: `START_OF_YEAR\|MID_TERM_1\|END_TERM_1\|END_OF_YEAR\|SPECIAL`, `phaseLabel, title, meetingDate, startTime, endTime, location, agenda, status`: `SCHEDULED\|COMPLETED\|CANCELLED`, `statusLabel, invitedCount, rsvpYesCount, attendedCount, hasMinutes, myRsvpStatus, myRsvpStatusLabel, version`). `summary: { total, scheduled, completed, averageAttendanceRate }`. |
| `GET /api/v1/parent-meetings/{id}` | Chi tiết buổi họp gồm biên bản (`minutes`), danh sách `participants[]` (với GVCN/BGH; PH chỉ thấy trạng thái xác nhận/điểm danh của chính mình). |
| `POST /api/v1/parent-meetings` | `gv_chunhiem` (đúng lớp), `principal`, `giao_vu`. Tạo buổi họp mới (tự sinh danh sách tham dự cho toàn bộ HS `STUDYING` của lớp). |
| `POST /api/v1/parent-meetings/{id}/send-invitations` | `gv_chunhiem` (đúng lớp), `principal`, `giao_vu`. Phát giấy mời đa kênh M9 chống trùng theo buổi họp. |
| `PUT /api/v1/parent-meetings/{id}/rsvp` | `guardian` (`VERIFIED` có con học lớp đó). Body `{ studentId, rsvpStatus`: `ATTENDING\|NOT_ATTENDING\|DELEGATED`, `note }`. |
| `PUT /api/v1/parent-meetings/{id}/attendance` | `gv_chunhiem` (đúng lớp), `principal`. Body `{ version, items: [{ studentId, attendanceStatus`: `PRESENT\|ABSENT\|EXCUSED`, `attendeeName, note }] }`. |
| `PUT /api/v1/parent-meetings/{id}/minutes` | `gv_chunhiem` (đúng lớp), `principal`. Body `{ version, minutes, status`: `COMPLETED` `}` → lưu biên bản & chốt hoàn thành buổi họp. |

---

## Kiểm thử & Dữ liệu mẫu (`AGY-BE-M12A`)

- **Kiểm thử tích hợp**: Tối thiểu 3 ca/phân hệ (`TD-01..03`, `VT-01..03`, `NP-01..03`, `HP-01..03`: luồng chính + sai quyền + quy tắc nghiệp vụ: cộng điểm Sổ đầu bài M8, cờ quá hạn công văn, chặn `to_truong` duyệt đơn + gợi ý dạy thay không trùng TKB + đồng bộ M8, PH xác nhận RSVP + gửi giấy mời đa kênh M9 + biên bản).
- **Seed tất định (`seed_m12a.sql` + `verify_m12a.sql` / `DL-25..DL-28`)**:
  - 2.1 Thi đua: `12 tuần × 12 lớp`, ~400 phiếu ghi nhận hàng ngày khớp xếp hạng tuần với `lesson_logs` M8.
  - 2.2 Văn thư & Lịch công tác: `120` công văn đến + `50` công văn đi (đủ trạng thái & cờ quá hạn) + `12 tuần` lịch công tác (`~72` sự kiện).
  - 2.3 Nghỉ phép & Dạy thay: `40` đơn nghỉ phép (đủ `PENDING`/`APPROVED`/`REJECTED`) + các lượt dạy thay hợp lệ không trùng TKB.
  - 2.4 Họp phụ huynh: `24` buổi họp (`đầu năm` đã hoàn thành có biên bản + `giữa HK1` × `12` lớp) kèm RSVP & điểm danh phụ huynh.
