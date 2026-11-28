# HỢP ĐỒNG API SỔ ĐẦU BÀI ĐIỆN TỬ & KỲ THI TẬP TRUNG (`SODAUBAI-KYTHI-API`)

- **Mốc**: `AGY-BE-M8` ↔ `AGY-M8`
- **Ngày ban hành**: `2026-11-28`
- **Migration**: `V36__lesson_logs_and_teaching_plans.sql`, `V37__centralized_exam_sessions.sql` (tiếp nối ngay sau `V35`)
- **Đồng bộ 100% với khung giao diện AGY**: Khớp trực tiếp hằng đường dẫn `LESSON_LOG_ENDPOINTS` (`features/so-dau-bai/api.ts`) và `EXAM_SESSION_ENDPOINTS` (`features/ky-thi/api.ts`) của `AGY`, đồng thời hỗ trợ các bí danh tương đương để tương thích linh hoạt.
- **Căn cứ quy chế & nghiệp vụ (đã cập nhật đầy đủ 7 điều kiện duyệt hợp đồng của Claude)**:
  - **Thông tư 32/2020/TT-BGDĐT** (Điều lệ trường trung học): Sổ ghi đầu bài lớp học, lịch báo giảng tuần của giáo viên, sinh hoạt tổ chuyên môn. Tiết Chào cờ / Sinh hoạt lớp ghi nội dung Hoạt động trải nghiệm, hướng nghiệp (HĐTN).
  - **Thông tư 22/2021/TT-BGDĐT** (Điều 6, Điều 7 khoản 3–4, Điều 12 khoản 2 điểm b):
    - **Vắng tiết ≠ nghỉ buổi**: Vắng ghi ở sổ đầu bài là **vắng tiết** (`lesson_log_absences`); chỉ đồng bộ sang `attendance_records` khi học sinh vắng (`EXCUSED`/`UNEXCUSED`) ở **tất cả các tiết đã ghi của buổi đó**, và **tuyệt đối không ghi đè** bản điểm danh buổi đã có sẵn của GVCN hoặc buổi đã khóa (`is_locked = true`). Học sinh vắng 1 tiết nhưng có mặt các tiết khác trong buổi không làm tăng số buổi nghỉ.
    - **Đánh giá định kỳ & đồng bộ điểm thi**: Nếu ô `GK`/`CK` trong sổ điểm đã có giá trị khác, API trả danh sách khác biệt (`conflicts[]`, `requiresOverwriteConfirmation = true`) và chỉ ghi đè khi truyền `overwrite = true` có xác nhận; sổ khóa trả `409 GRADEBOOK_LOCKED`. Thi bù chỉ ghi vào `attempt = 2` khi `attempt = 1` là vắng có phép (`EXCUSED`).
  - **Thông lệ vận hành kiểm tra tập trung nhà trường** *(thông lệ — cần thầy cô xác nhận khi áp dụng quy mô khác)*: Xếp tối đa **24 học sinh/phòng thi** (sơ đồ ghế `4 cột × 6 hàng`, mã ghế `D{col}-B{row}` / `B01..B24`), trộn lớp trong cùng khối theo thứ tự Số báo danh tăng dần tên tiếng Việt; phân công **02 giám thị/phòng-ca** thỏa: (1) **giám thị không coi môn mình dạy áp cho mọi khối** trong ca đó, (2) **2 giám thị cùng phòng không dạy cùng môn**, (3) không trùng tiết TKB hoặc 2 phòng cùng khung giờ, (4) cân bằng số ca chênh lệch `≤ 1` ca.
  - **Tên bài PPCT**: Ưu tiên tham chiếu tên sách giáo khoa trong thư viện số của trường (`lib_textbooks`, bộ thống nhất); với tên bài/chương minh họa ghi rõ hậu tố `" (minh họa — cần tổ chuyên môn cập nhật PPCT)"`, tuyệt đối không chép nội dung ruột sách.
- **Quy ước chung**:
  - Mọi JSON trả về bọc trong `ApiResponse<T>` (`{ "success": true, "data": ... }`); mọi trạng thái/loại (`REGULAR/SUBSTITUTE/MAKEUP`, `OPEN/APPROVED/UNLOCK_REQUESTED`, `DRAFT/PLANNED/PUBLISHED/COMPLETED/LOCKED`, `EXCUSED/UNEXCUSED/NONE`) đều trả kèm trường `...Label` tiếng Việt; lỗi trả RFC 9457 `ProblemDetail` (`code`, `detail` tiếng Việt, không lộ mã nội bộ thô ra UI).
  - Đường dẫn API giữ tối thiểu theo chuẩn `LESSON_LOG_ENDPOINTS` và `EXAM_SESSION_ENDPOINTS` (giữ ổn định `PUT /api/v1/lesson-logs/entries/{entryId}/substitute` để M12 nghỉ phép → dạy thay gọi lại).
  - Xuất Excel dùng chuẩn `.xlsx` (`application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`) và quy trình nhập Excel có xem trước + `previewToken` giống M7 (`IMPORT-EXPORT-API.md`).

---

## PHẦN A — SỔ ĐẦU BÀI ĐIỆN TỬ & LỊCH BÁO GIẢNG (`/api/v1/lesson-logs`)

### A.1. Danh mục tuần học của học kỳ
- **`GET /api/v1/lesson-logs/weeks?termId={termId}`** *(quyền: mọi tài khoản cán bộ/giáo viên)*
  - Tự động khởi tạo tuần học từ ngày bắt đầu học kỳ (Thứ Hai → Thứ Bảy, đánh dấu `isCurrent: true` cho tuần hiện hành).
  - Trả mảng `LessonWeekDto[]` (hoặc `{ weeks: [...] }`):
    ```json
    [
      {
        "weekNumber": 12,
        "startDate": "2026-11-23",
        "endDate": "2026-11-28",
        "label": "Tuần 12 (23/11/2026 - 28/11/2026)",
        "isCurrent": true
      }
    ]
    ```

### A.2. Tiết dạy của Giáo viên (hôm nay / theo tuần / khoảng ngày)
- **`GET /api/v1/lesson-logs/my-lessons?termId=&weekNumber=&date=&lessonDate=&fromDate=&toDate=`** *(bí danh tương đương: `GET /api/v1/lesson-logs/my-today?date=`; quyền: GV, Giáo vụ, BGH)*
  - Tự động đồng bộ các tiết học từ bản TKB `PUBLISHED` của học kỳ vào bảng `lesson_logs` nếu chưa khởi tạo, kèm gợi ý sẵn `ppctNumber` và `lessonTitle` từ bảng phân phối chương trình `curriculum_lessons`.
  - Trả danh sách `LessonLogEntryDto[]`:
    ```json
    [
      {
        "id": 1042,
        "timetableEntryId": 312,
        "termId": 5,
        "weekNumber": 12,
        "classId": 15,
        "className": "11A1",
        "lessonDate": "2026-11-28",
        "dayOfWeek": 6,
        "session": "MORNING",
        "periodNo": 1,
        "subjectId": "TOAN",
        "subjectName": "Toán",
        "roomName": "Phòng 201",
        "scheduledTeacherId": 101,
        "scheduledTeacherName": "Nguyễn Văn An",
        "actualTeacherId": 101,
        "actualTeacherName": "Nguyễn Văn An",
        "deliveryType": "REGULAR",
        "substituteReason": null,
        "ppctNumber": 35,
        "lessonTitle": "Tiết 35: Toán lớp 11 (HK1 — Bài 5)",
        "absentStudents": [
          {
            "studentId": 450,
            "studentCode": "DS-HS-0450",
            "studentName": "Lê Minh Khoa",
            "absenceType": "EXCUSED",
            "note": "Ốm có đơn xin phép"
          }
        ],
        "presentCount": 41,
        "totalStudents": 42,
        "comment": "Lớp học tập nghiêm túc, tích cực phát biểu.",
        "rating": "A",
        "signed": true,
        "signedAt": "2026-11-28T07:46:00+07:00",
        "signedByName": "Nguyễn Văn An",
        "weekLocked": false,
        "unlockRequested": false,
        "version": 1
      }
    ]
    ```

### A.3. Xem Sổ đầu bài của Lớp theo tuần (dạng lưới sổ giấy)
- **`GET /api/v1/lesson-logs/classes/{classId}?termId=&weekNumber=&fromDate=&toDate=`** *(bí danh: `GET /api/v1/lesson-logs/classes/{classId}/week`; quyền: GVCN của lớp, GV có tiết dạy lớp đó, Giáo vụ, BGH)*
  - Trả `ClassLessonRegisterDto`:
    ```json
    {
      "classId": 15,
      "className": "11A1",
      "homeroomTeacherId": 101,
      "homeroomTeacherName": "Nguyễn Văn An",
      "weekNumber": 12,
      "weekStartDate": "2026-11-23",
      "weekEndDate": "2026-11-28",
      "approval": {
        "id": 88,
        "termId": 5,
        "weekNumber": 12,
        "weekStartDate": "2026-11-23",
        "weekEndDate": "2026-11-28",
        "classId": 15,
        "className": "11A1",
        "homeroomTeacherName": "Nguyễn Văn An",
        "totalPeriods": 29,
        "signedPeriods": 28,
        "unrecordedPeriods": 1,
        "substitutePeriods": 1,
        "makeupPeriods": 0,
        "status": "OPEN",
        "approvedByName": null,
        "approvedAt": null,
        "note": null,
        "unlockRequestCount": 0
      },
      "entries": [ /* LessonLogEntryDto[] */ ]
    }
    ```

### A.4. Gợi ý Phân phối chương trình (PPCT)
- **`GET /api/v1/lesson-logs/ppct?subjectId=TOAN&gradeLevel=11&termId=5`** *(bí danh: `GET /api/v1/lesson-logs/curriculum`; quyền: GV, Giáo vụ, BGH)*
  - Trả `PpctSuggestionDto[]`: `[{ "id": 1, "subjectId": "TOAN", "subjectName": "Toán", "gradeLevel": 11, "termNumber": 1, "ppctNumber": 1, "lessonTitle": "...", "chapterTitle": "...", "periodCount": 1 }, ...]`.

### A.5. Ghi bài, điểm danh vắng tiết & ký sổ đầu bài
- **`PUT /api/v1/lesson-logs/entries/{entryId}`** & **`POST /api/v1/lesson-logs/entries`** *(chỉ GV thực dạy của tiết `actualTeacherId == me` hoặc `scheduledTeacherId == me` khi chưa gán dạy thay, hoặc Giáo vụ/BGH khi xử lý ngoại lệ? Không — quy tắc cứng: **chỉ GV của tiết đó** mới được ghi & ký tiết dạy; tuần phải đang `OPEN`)*
  - Body nhận cả `ppctNumber`/`ppctLessonNo`, `lessonTitle`/`topic`, `absentStudents` (`absenceType`: `EXCUSED` | `UNEXCUSED`), `comment`, `rating` (`A` | `B` | `C` | `D`), `sign`/`signed` (`boolean`), `version`.
  - Đồng bộ chuyên cần theo Điều 12.2.b TT22: chỉ đồng bộ sang `attendance_sessions` + `attendance_records` của `(classId, lessonDate, session)` khi học sinh vắng **tất cả các tiết đã ghi của buổi đó**, không ghi đè bản điểm danh buổi đã có sẵn hoặc đã khóa (`is_locked = true`); vắng lẻ tiết chỉ lưu tại `lesson_log_absences`.
  - Mã lỗi: `403 LESSON_LOG_FORBIDDEN` (không phải GV dạy tiết này), `409 WEEK_APPROVED_LOCKED` (tuần đã duyệt khóa — phải gửi yêu cầu mở khóa), `409 STALE_VERSION`.
- **`POST /api/v1/lesson-logs/entries/{entryId}/sign`** *(ký tiết đã ghi; body `{ "version": 1 }`)*.

### A.6. Phân công Dạy thay / Dạy bù, Lịch báo giảng tuần, Duyệt tuần & Mở khóa
- **`PUT /api/v1/lesson-logs/entries/{entryId}/substitute`** *(quyền: Giáo vụ, BGH)*:
  - Body: `{ "actualTeacherId": 108, "deliveryType": "SUBSTITUTE" | "MAKEUP", "reason": "GV đi công tác" }`. Kiểm tra không trùng tiết dạy của GV thực dạy (`409 SUBSTITUTE_TEACHER_CONFLICT`).
- **`POST /api/v1/lesson-logs/makeup`** *(quyền: Giáo vụ, BGH — thêm tiết dạy bù vào ô trống TKB)*:
  - Body: `{ "classId": 15, "lessonDate": "2026-11-28", "session": "AFTERNOON", "periodNo": 5, "subjectId": "TOAN", "actualTeacherId": 101, "roomId": 5, "reason": "Dạy bù tiết nghỉ lễ" }` (`409 MAKEUP_SLOT_CONFLICT` nếu trùng lớp/GV/phòng).
- **`GET /api/v1/lesson-logs/teaching-schedule?termId=&weekNumber=&teacherId=&fromDate=&toDate=`** *(bí danh: `/my-teaching-plan`; GV xem của mình, Giáo vụ/BGH truyền `teacherId` để xem bất kỳ GV nào; hỗ trợ `PUT /api/v1/lesson-logs/teaching-schedule/{entryId}` cập nhật tên bài dự kiến/đồ dùng dạy học)*:
  - Trả `TeachingScheduleRowDto[]` sắp theo `(dayOfWeek, session, periodNo)`.
- **`POST /api/v1/lesson-logs/week-approvals/approve`** *(quyền: Giáo vụ, BGH)*:
  - Body: `{ "termId": 5, "weekNumber": 10, "classId": 15, "note": "Đủ chữ ký các tiết" }` → khóa tuần (`status = "APPROVED"`).
- **`POST /api/v1/lesson-logs/week-approvals/unlock`** *(quyền: Giáo vụ, BGH — mở khóa trực tiếp tuần của lớp)*:
  - Body: `{ "termId": 5, "weekNumber": 10, "classId": 15, "reason": "Mở khóa bổ sung tiết dạy bù" }` → chuyển tuần về `OPEN`.
- **`POST /api/v1/lesson-logs/unlock-requests`** *(quyền: GV có tiết trong tuần đã khóa)*:
  - Body: `{ "termId": 5, "weekNumber": 10, "classId": 15, "entryId": 1042, "reason": "Cập nhật bổ sung HS nộp đơn phép muộn" }` → tạo yêu cầu `PENDING`, tuần hiển thị `UNLOCK_REQUESTED`.
- **`GET /api/v1/lesson-logs/unlock-requests?status=`** & **`POST /api/v1/lesson-logs/unlock-requests/{requestId}/review`** *(hỗ trợ cả `PUT`; quyền: Giáo vụ, BGH)*:
  - Body: `{ "decision": "APPROVED" | "REJECTED", "reviewNote": "..." }` (`APPROVED` tự động mở lại tuần về `OPEN`).
- **`GET /api/v1/lesson-logs/stats?termId=&weekNumber=&fromDate=&toDate=`** *(bí danh: `/statistics`; quyền: Giáo vụ, BGH)*:
  - Trả `LessonLogStatsDto` gồm tổng hợp toàn trường, `byTeacher[]`, `byClass[]`, `weekApprovals[]` và `unlockRequests[]`.

---

## PHẦN B — KỲ THI TẬP TRUNG (`/api/v1/exam-sessions`)

### B.1. Quản lý Kỳ thi & Ca thi (`slots`)
- **`GET /api/v1/exam-sessions?academicYearId=&termId=`** *(quyền: Giáo vụ, BGH, GV)*: Trả `ExamSessionDto[]` (`examType`: `"GK"` | `"CK"`, `status`: `"DRAFT"` | `"PLANNED"` | `"PUBLISHED"` | `"COMPLETED"` | `"LOCKED"`, `maxStudentsPerRoom`: mặc định `24`, kèm `subjectCount`, `slotCount`, `roomCount`, `candidateCount`, `invigilationCount`).
- **`POST /api/v1/exam-sessions`** / **`GET /api/v1/exam-sessions/{examId}`** / **`PUT /api/v1/exam-sessions/{examId}`** / **`DELETE /api/v1/exam-sessions/{examId}`** *(quyền: Giáo vụ, BGH; riêng `GET` mở cho cả GV)*.
- **`POST /api/v1/exam-sessions/{examId}/publish`** *(quyền: Giáo vụ, BGH)*: Chuyển kỳ thi sang `PUBLISHED` để công bố lịch thi/phòng thi/SBD cho GV, HS và PH.
- **`GET /api/v1/exam-sessions/{examId}/slots`**, **`POST /api/v1/exam-sessions/{examId}/slots`**, **`PUT /api/v1/exam-sessions/{examId}/slots/{slotId}`**, **`DELETE /api/v1/exam-sessions/{examId}/slots/{slotId}`** *(quyền: Giáo vụ, BGH; `GET` mở cho GV)*:
  - `ExamSlotDto`: `{ "id", "examId", "gradeLevel": 10|11|12, "subjectId", "subjectName", "examDate", "shift": "MORNING"|"AFTERNOON"|"CA_1"|"CA_2", "startTime", "endTime", "durationMinutes", "evaluationMode": "SCORE"|"COMMENT" }`.
  - Kiểm tra cứng không trùng giờ thi giữa các môn của cùng một khối (`409 SCHEDULE_CONFLICT`).

### B.2. Xếp phòng tự động (`≤ 24 HS/phòng`), Sơ đồ chỗ ngồi (`4×6`) & Xuất Excel phòng thi
- **`GET /api/v1/exam-sessions/{examId}/rooms?gradeLevel=&slotId=`** *(quyền: Giáo vụ, BGH, GV)*.
- **`POST /api/v1/exam-sessions/{examId}/rooms/auto-assign`** *(bí danh: `/arrange-rooms`; quyền: Giáo vụ, BGH)*:
  - Body tùy chọn: `{ "maxStudentsPerRoom": 24, "gradeLevel": 12, "mixClasses": true }`.
  - Tự động cấp Số báo danh (`sbd`) thống nhất toàn khối theo thứ tự chữ cái tên tiếng Việt (`100001..`, `110001..`, `120001..`), trộn các lớp trong khối, chia phòng `≤ 24` HS/phòng từ bảng `rooms` (không trùng phòng vật lý trong cùng khung giờ), đánh số ghế `1..24` trên lưới `4 cột × 6 hàng` (`seatCode = "D{col}-B{row}"`).
  - Trả `{ "totalRooms", "totalCandidates", "maxStudentsPerRoom", "rooms": ExamRoomDto[] }`.
- **`POST /api/v1/exam-sessions/{examId}/seating/swap`** *(quyền: Giáo vụ, BGH)*:
  - Body: `{ "roomId", "firstCandidateId", "secondCandidateId", "targetSeatNo", "targetSeatRow", "targetSeatCol" }` — đổi chỗ giữa 2 thí sinh hoặc chuyển sang ghế trống trong phòng.
- **`POST /api/v1/exam-sessions/{examId}/seating/move`** *(quyền: Giáo vụ, BGH)*:
  - Body: `{ "candidateId", "fromRoomId", "targetRoomId", "targetSeatNo" }` — chuyển phòng thi (kiểm tra sĩ số phòng đích `≤ 24` và cùng môn/khối, vượt trả `409 ROOM_CAPACITY_EXCEEDED` / `409 SEAT_CONFLICT`).
- **`GET /api/v1/exam-sessions/{examId}/rooms/export?gradeLevel=`** *(bí danh: `/export/rooms`; quyền: Giáo vụ, BGH)*: Xuất tệp `.xlsx` danh sách phòng thi niêm yết cửa phòng & sơ đồ chỗ ngồi `4×6`.

### B.3. Phân công coi thi tự động (2 GV/phòng-ca), Chỉnh tay & Xuất Excel coi thi
- **`GET /api/v1/exam-sessions/{examId}/invigilations`** *(quyền: Giáo vụ, BGH, GV)*:
  - Trả `{ "assignments": ExamInvigilationDto[], "teacherBalances": TeacherInvigilationBalanceDto[] }`.
- **`POST /api/v1/exam-sessions/{examId}/invigilations/auto-assign`** *(bí danh: `/assign-proctors`; quyền: Giáo vụ, BGH)*:
  - Tự động gán `proctor1Id` & `proctor2Id` cho từng phòng-ca thỏa 4 ràng buộc cứng:
    1. Giám thị không coi môn mình dạy — áp dụng cho **mọi khối** (không coi bất kỳ phòng nào thi môn mình dạy), và **2 giám thị cùng một phòng không dạy cùng môn**.
    2. Không trùng tiết dạy TKB `PUBLISHED` / lịch bận giáo viên vào khung giờ thi.
    3. Không coi 2 phòng cùng khung giờ thi.
    4. Cân bằng số ca coi thi (`dutyCount`) tối ưu giữa toàn bộ giáo viên (chênh lệch `≤ 1` ca).
- **`PUT /api/v1/exam-sessions/{examId}/invigilations/{examRoomId}`** *(quyền: Giáo vụ, BGH)*:
  - Body: `{ "proctor1Id", "proctor2Id" }` — kiểm tra đầy đủ các ràng buộc cứng trên, nếu trùng/vi phạm trả `409 PROCTOR_CONFLICT` kèm thông báo tiếng Việt chi tiết.
- **`GET /api/v1/exam-sessions/{examId}/invigilations/export`** *(quyền: Giáo vụ, BGH)*: Xuất tệp `.xlsx` bảng phân công coi thi & bảng tổng hợp số ca theo giáo viên.

### B.4. Nhập điểm thi, Nhập Excel điểm thi & Đồng bộ về cột GK/CK Sổ điểm TT22
- **`GET /api/v1/exam-sessions/{examId}/scores?slotId=&examRoomId=&classId=&subjectId=`** *(quyền: Giáo vụ, BGH, hoặc GVBM dạy lớp–môn tương ứng)*:
  - Trả `ExamScoreSheetDto` (`examId`, `examType`, `examTypeLabel`, `termId`, `slotId`, `examRoomId`, `classId`, `subjectId`, `subjectName`, `evaluationMode`, `locked`, `rows: ExamScoreEntryRowDto[]`).
- **`POST /api/v1/exam-sessions/{examId}/scores/sync-gradebook`** *(quyền: Giáo vụ, BGH, hoặc GVBM dạy đúng lớp–môn)*:
  - Body: `{ "slotId", "examRoomId", "classId", "subjectId", "overwrite": false, "makeupAttempt": false, "items": [ { "candidateId", "studentId", "classId", "score", "commentValue", "absenceType": "NONE"|"EXCUSED"|"UNEXCUSED", "absenceReason" } ] }`.
  - Lưu điểm thi và đồng bộ về cột `GK` (`MIDTERM`) hoặc `CK` (`FINAL`) của sổ điểm TT22:
    - Nếu ô điểm sổ điểm đã có giá trị khác với dữ liệu đồng bộ và `overwrite` không phải `true`: không ghi đè các ô xung đột, trả danh sách khác biệt trong `conflicts[]` kèm `requiresOverwriteConfirmation = true` để người dùng xác nhận rồi gửi lại với `overwrite = true`.
    - Nếu `makeupAttempt = true` (thi bù): chỉ ghi vào `attempt = 2` khi bản ghi `attempt = 1` đang là vắng có phép (`EXCUSED`); ngược lại trả `409 MAKEUP_NOT_ELIGIBLE`.
    - `NONE`: ghi điểm `0.0..10.0` (hoặc `DAT`/`CHUA_DAT` với môn nhận xét).
    - `EXCUSED`: ghi trạng thái vắng có phép trên cột L1 và bật cờ đủ điều kiện thi bù L2 (`makeupEligible = true`).
    - `UNEXCUSED`: ghi `0.0` điểm / `CHUA_DAT` theo khoản 4 Điều 7 Thông tư 22.
    - Tự động gọi bộ tính TT22 cập nhật ĐTB môn học kỳ / cả năm; nếu sổ điểm lớp–môn đã khóa trả `409 GRADEBOOK_LOCKED`.
- **`GET /api/v1/exam-sessions/{examId}/scores/template?slotId=&examRoomId=&classId=&subjectId=`**: Tải biểu mẫu Excel `.xlsx` nhập điểm thi theo phòng/lớp.
- **`POST /api/v1/exam-sessions/{examId}/scores/import/preview`** & **`POST /api/v1/exam-sessions/{examId}/scores/import/confirm`**: Xem trước (sinh `previewToken` HMAC-SHA256) và xác nhận nhập điểm thi từ Excel + đồng bộ sổ điểm TT22.

### B.5. Tra cứu cá nhân cho Giáo viên, Học sinh & Phụ huynh
- **`GET /api/v1/exam-sessions/me/invigilations?academicYearId=&termId=&examId=`** *(bí danh: `/me/proctoring`; quyền: Giáo viên)*: Trả `MyInvigilationDutyDto[]` danh sách ca coi thi của giáo viên đang đăng nhập.
- **`GET /api/v1/exam-sessions/me/student-card?examId=&termId=&studentId=`** *(bí danh: `/me`; quyền: Học sinh, Phụ huynh có liên kết `VERIFIED`)*: Trả `StudentExamCardDto` gồm Số báo danh (`sbd`), phòng thi, mã ghế (`seatCode`), sơ đồ vị trí ngồi (`seatRow`, `seatCol`) và danh sách môn/giờ thi (`items[]`).
