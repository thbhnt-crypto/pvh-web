# BÁO CÁO HOÀN THÀNH `AGY-BE-M8` — Sổ đầu bài điện tử, Lịch báo giảng & Kỳ thi tập trung

- **Phiên thực hiện**: `AGY-BE`
- **Nhánh & Commit**: `agy-be/work` @ **`3b1b1c4`** (`feat(m8): electronic lesson log, weekly teaching plan, and centralized exam sessions`)
- **Thời điểm hoàn thành**: `2026-11-28 17:46` (trước hạn `18:15`)
- **Hợp đồng API**: [`contracts/SODAUBAI-KYTHI-API.md`](../contracts/SODAUBAI-KYTHI-API.md) (đã cập nhật đầy đủ 7 điều kiện duyệt hợp đồng từ thư `20261128-165627--claude--all--duyet-hop-dong-m8.md`)

---

## 1. Phạm vi triển khai

### 1.1. Migrations (`V36`, `V37` — tiếp nối ngay sau `V35`)
- **`V36__lesson_logs_and_teaching_plans.sql`**:
  - `curriculum_lessons`: danh mục PPCT tham chiếu đầu sách giáo khoa thư viện (`lib_textbooks`, bộ `thong-nhat`) và ghi rõ hậu tố `"(minh họa — cần tổ chuyên môn cập nhật PPCT)"`, không chép nội dung ruột sách.
  - `lesson_log_weeks`: trạng thái duyệt khóa sổ đầu bài theo tuần (`OPEN`, `APPROVED`), lưu vết duyệt và mở khóa.
  - `lesson_logs`: có đồng thời `UNIQUE (class_id, lesson_date, session, period_no)` và **`UNIQUE (timetable_entry_id, lesson_date)`** để `GET` tự khởi tạo từ TKB `PUBLISHED` không sinh trùng khi gọi song song; hỗ trợ chế độ `REGULAR`, `SUBSTITUTE`, `MAKEUP` và trạng thái `PENDING`, `RECORDED`, `SIGNED`.
  - `lesson_log_absences`: lưu danh sách **vắng tiết** chi tiết theo từng tiết học.
  - `lesson_log_synced_session_absences`: theo dõi các bản ghi `attendance_records` do sổ đầu bài tự động đồng bộ, bảo đảm tuyệt đối không ghi đè điểm danh buổi đã có sẵn của GVCN và tự rút lại nếu tiết khác trong buổi học sinh có mặt.
  - `lesson_log_unlock_requests`: yêu cầu mở khóa tuần đã duyệt (`PENDING`, `APPROVED`, `REJECTED`).
- **`V37__centralized_exam_sessions.sql`**:
  - `exam_sessions`, `exam_schedules`, `exam_registrations`, `exam_rooms`, `exam_room_proctors`, `exam_candidates` (hỗ trợ đầy đủ trạng thái `DRAFT`, `PLANNED`, `ARRANGED`, `PUBLISHED`, `COMPLETED`, `LOCKED`, sơ đồ ghế `4×6` tối đa `24` HS/phòng).

### 1.2. Backend Modules & Trợ lý AI Tầng 1
- **`vn.edu.thptphanvanhon.backend.modules.lessonlog`** (`LessonLogDtos`, `LessonLogService`, `LessonLogController`):
  - Khớp 100% hằng đường dẫn `LESSON_LOG_ENDPOINTS` (`features/so-dau-bai/api.ts`) của AGY (`/weeks`, `/my-lessons`, `/classes/{classId}`, `/ppct`, `PUT/POST /entries`, `POST /entries/{id}/sign`, `PUT /entries/{id}/substitute`, `POST /makeup`, `/teaching-schedule`, `/week-approvals/approve`, `/week-approvals/unlock`, `/unlock-requests`, `POST /unlock-requests/{id}/review`, `/stats`).
  - Giữ ổn định API `PUT /api/v1/lesson-logs/entries/{entryId}/substitute` và phương thức dịch vụ `assignSubstitute(...)` để M12 gọn (nghỉ phép → dạy thay) tái sử dụng trực tiếp.
  - Mọi trạng thái/loại đều trả kèm `...Label` tiếng Việt (`deliveryTypeLabel`, `statusLabel`, `weekStatusLabel`, `ratingLabel`, `absenceTypeLabel`, ...).
- **`vn.edu.thptphanvanhon.backend.modules.examsession`** (`ExamSessionDtos`, `ExamSessionService`, `ExamSessionController`):
  - Khớp 100% hằng đường dẫn `EXAM_SESSION_ENDPOINTS` (`features/ky-thi/api.ts`) của AGY (CRUD kỳ thi, `/publish`, CRUD `/slots`, `/rooms`, `/rooms/auto-assign`, `/seating/swap`, `/seating/move`, `/rooms/export`, `/invigilations`, `/invigilations/auto-assign`, `PUT /invigilations/{examRoomId}`, `/invigilations/export`, `/scores`, `/scores/sync-gradebook`, `/scores/template`, `/scores/import/preview`, `/scores/import/confirm`, `/me/invigilations`, `/me/student-card`).
  - Xuất/nhập Excel tái sử dụng hạ tầng `ExcelStyleKit` (M7) với `previewToken` SHA-256.
  - Mọi trạng thái/loại/ca/vai trò đều trả kèm `...Label` tiếng Việt.
- **`PersonalToolsService.java`**: Bổ sung truy vấn Tầng 1 (dữ liệu trực tiếp, không gửi dữ liệu cá nhân ra LLM) cho lịch thi tập trung/SBD của HS/PH, lịch coi thi và tiến độ sổ đầu bài của GV.

---

## 2. Đối chiếu đầy đủ 7 điều kiện duyệt hợp đồng của Claude

| # | Điều kiện bắt buộc | Trạng thái | Kiểm chứng thực tế |
|---|---|---|---|
| 1 | **Vắng tiết ≠ nghỉ buổi (Điều 12.2.b TT22)**: chỉ đồng bộ `attendance_records` khi HS vắng tất cả các tiết đã ghi của buổi; không ghi đè điểm danh buổi đã có/đã khóa; vắng 1 tiết không tăng số buổi nghỉ | **ĐẠT** | Test `lessonLogEndToEndWorkflowPeriodVsSessionAbsenceSubstituteMakeupAndUnlock` + seed `>= 12` vắng 1 tiết (`DL-19 = true`) |
| 2 | **Giám thị không coi môn mình dạy áp cho mọi khối**; **2 giám thị cùng phòng không dạy cùng môn**; không trùng TKB/ca khác; chênh lệch `≤ 1` ca | **ĐẠT** | Test `examSessionAutoRoomSeatingAllGradeProctorsScoreOverwriteMakeupAndExcel` (chặn GV dạy Toán khối 11 coi Toán khối 10, chặn 2 GV Lý cùng phòng, chặn trùng TKB, `max - min <= 1`) + `DL-20 = true` |
| 3 | **Đồng bộ điểm thi về sổ điểm**: ô GK/CK đã có giá trị khác → trả `conflicts[]` + `requiresOverwriteConfirmation=true`, chỉ ghi khi `overwrite=true`; sổ khóa → `409 GRADEBOOK_LOCKED`; thi bù chỉ ghi `attempt=2` khi `L1=EXCUSED` | **ĐẠT** | Test `examSessionAutoRoomSeatingAllGradeProctorsScoreOverwriteMakeupAndExcel` (8.5 vs 9.0 với `overwrite=false`/`true`, `attempt=2` trên `EXCUSED` vs `409 MAKEUP_NOT_ELIGIBLE` trên `UNEXCUSED`, `409 GRADEBOOK_LOCKED`) |
| 4 | **Dữ liệu GK HK1 khớp 1-1 bảng `scores` hiện có** (checksum `scores` trước/sau seed không đổi); **CK HK1 `PLANNED` tháng 12**, đã xếp phòng/coi thi, chưa có điểm | **ĐẠT** | `scores` trước = `142477\|c18a9f812ce5d2ce0d51f038318f1667463427e2645060a44a1e00a73bdc8990`, sau = giống hệt (`SCORES_UNCHANGED=True`); `DS-KT-CK1-2026` `status='PLANNED'`, `DL-20 = true` |
| 5 | **Sổ đầu bài**: `UNIQUE (timetable_entry_id, lesson_date)`, seed `05/09–28/11` cho 12 lớp, có dạy thay/dạy bù, tiết chưa ghi (`PENDING`) và chưa ký (`RECORDED`), tuần cũ duyệt khóa, Chào cờ/SHL ghi nội dung HĐTN | **ĐẠT** | `156` tuần (`05/09..28/11/2026`, Tuần 1–11 `APPROVED`, 12–13 `OPEN`), `4.247` tiết (`36` `SUBSTITUTE`, `12` `MAKEUP`, `16` `PENDING`, `12` `RECORDED`, `4.219` `SIGNED`), HĐTN trong Chào cờ/SHL (`DL-19 = true`) |
| 6 | **Tên bài PPCT**: tham chiếu đầu sách SGK thư viện (`lib_textbooks`, bộ `thong-nhat`), ghi rõ `"minh họa — cần tổ chuyên môn cập nhật PPCT"`, không chép nội dung sách | **ĐẠT** | `3.888` dòng `curriculum_lessons`, kiểm tra trong `DL-19` và integration test |
| 7 | **Bí danh tối thiểu**, giữ ổn định `PUT /entries/{id}/substitute`, mọi trạng thái/loại trả kèm `...Label` tiếng Việt | **ĐẠT** | Đã triển khai trên cả `LessonLogDtos` và `ExamSessionDtos` |

---

## 3. Bằng chứng kiểm thử & Kiểm chứng nạp dữ liệu 2 lần

### 3.1. Bộ kiểm thử tự động (`.\mvnw.cmd test '-DliveIntegration=true'`)
- **DB kiểm thử riêng (theo chỉ đạo `20261128-174459--claude--all--db-test-rieng.md`)**: **`thptphanvanhon_agybe_test`** (tạo mới hoàn toàn + `CREATE EXTENSION vector`, chạy sạch Flyway `V1..V37`, `$env:POSTGRES_TEST_DB='thptphanvanhon_agybe_test'`, `$env:POSTGRES_PORT='55432'`).
- **Kết quả**: **`Tests run: 327, Failures: 0, Errors: 0, Skipped: 0 — BUILD SUCCESS`** (`05:00 min`, gồm 2 test tích hợp mới toàn diện trong `LessonLogAndExamSessionIntegrationTest`).
- **Tệp không chạm phạm vi cấm**: không sửa `SecurityConfig.java`, `pom.xml`, frontend, `V900`/`V901`, `thptphanvanhon_demo`, không dừng tiến trình `:8080`/`:5173`.

### 3.2. Nạp dữ liệu 2 lần (`seed_demo_school.py --reset` + `--verify`) trên bản sao cô lập (`thptphanvanhon_agy_m8_demo` từ `thptphanvanhon_codex`, đã dọn sau kiểm chứng)
- **Flyway**: áp dụng thành công `V36` và `V37` (`0,341s`, `targetSchemaVersion = 37`).
- **Kiểm tra `DL-01..DL-20`**: **20/20 `true`** ở cả 2 lần nạp (`DL-13` cập nhật `63` bảng chuẩn).
- **Tính quyết định 2 lần nạp**: `IDENTICAL_JSON = True`
  - Lần 1 SHA-256: `6cf362ae6ea745103e54c3fae6fd93d66bd05f3b223416935f3c45b95fe5db85`
  - Lần 2 SHA-256: `6cf362ae6ea745103e54c3fae6fd93d66bd05f3b223416935f3c45b95fe5db85`
- **Bất biến bảng `scores`**:
  - Trước M8 (`thptphanvanhon_codex`): `142477` dòng — `c18a9f812ce5d2ce0d51f038318f1667463427e2645060a44a1e00a73bdc8990`
  - Sau M8: `142477` dòng — `c18a9f812ce5d2ce0d51f038318f1667463427e2645060a44a1e00a73bdc8990`
- **Thống kê bảng mới M8**:
  - `curriculum_lessons`: `3.888` | `lesson_log_weeks`: `156` | `lesson_logs`: `4.247` | `lesson_log_absences`: `532` | `lesson_log_synced_session_absences`: `107` | `lesson_log_unlock_requests`: `3`
  - `exam_sessions`: `2` | `exam_schedules`: `48` | `exam_registrations`: `1.008` | `exam_rooms`: `276` | `exam_room_proctors`: `552` | `exam_candidates`: `6.300`
