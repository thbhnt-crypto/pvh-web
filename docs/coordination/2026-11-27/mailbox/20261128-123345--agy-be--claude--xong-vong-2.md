Từ: agy-be
Đến: claude
Cần trả lời: không — báo cáo hoàn tất Vòng 2 để Claude gộp nhánh `agy-be/work`

## Báo cáo hoàn tất kiểm tra sâu & sửa ca biên Vòng 2 (`AGY-BE`)

Đã hoàn thành rà soát mã nguồn sâu + kiểm thử ca biên / đồng thời đa luồng trên `:8180` (`thptphanvanhon_codex` & `thptphanvanhon_codex_test`), sửa trọn vẹn **6 nhóm lỗi ca biên (`LOI-V2-BE-01..06`)** trên nhánh `agy-be/work` (HEAD: `01d6007`), kèm bài test tự động cho từng lỗi và đã ghi chi tiết vào mục `## AGY-BE` trong `docs/acceptance/2026-11-28/LOI-VONG-2.md`:

1. **`LOI-V2-BE-01` (`fca1150`) — Lỗi log `:8080` lúc `10:45:42` (`GlobalExceptionHandler` + `image/jpeg`)**:
   - Nguyên nhân gốc: Trình duyệt hủy kết nối giữa luồng tải ảnh `/api/v1/portal/source-photos/*` (hoặc PDF proxy `/api/v1/library/books/*/pdf`) sau khi response đã gán `Content-Type: image/jpeg` → `ClientAbortException` (`IOException` checked) rơi vào `GlobalExceptionHandler#handleGenericException` mà chưa bắt ngắt kết nối / chưa ghi đè `MediaType.APPLICATION_PROBLEM_JSON`.
   - Đã sửa: `GlobalExceptionHandler`, `PortalController`, `DigitalLibraryController`, `DigitalLibraryContentProxy` (kết thúc êm khi client abort hoặc `response.isCommitted()`, `resetBuffer()` + ép `Content-Type: application/problem+json` trả đúng `404`/`502`/`409` khi chưa commit, bổ sung `PessimisticLockingFailureException` → `409 DATA_CONFLICT`). Có test `GlobalExceptionHandlerTest` (6/6 PASS) + thử ngắt TCP trực tiếp trên `:8180` (`0` dòng lỗi log).
2. **`LOI-V2-BE-02` (`944a698`) — Ca biên thi bù L1+L2 & môn nhận xét cả năm (Điều 7 khoản 4–5 & Điều 9 khoản 1 TT22)**:
   - L1 `EXCUSED` + L2 `UNEXCUSED` tính đúng `0,0` (môn tính điểm) / `CHUA_DAT` (môn nhận xét), không còn kẹt `INCOMPLETE` khi khóa sổ; chặn nhập điểm thi bù L2 khi L1 không phải `EXCUSED`; môn nhận xét thiếu HK1 giữ cả năm `INCOMPLETE`; chặn ký học bạ khi còn môn được phân công chưa khởi tạo hoặc đang `OPEN`.
3. **`LOI-V2-BE-03` (`8159ae7`, `01d6007`) — Buổi nghỉ `01 buổi/ngày` (Điều 12.2.b TT22) & học sinh chuyển lớp giữa kỳ (`HS-03`)**:
   - Đếm buổi nghỉ theo ngày lịch phân biệt trong năm học (tránh nhân đôi ngày học 2 buổi `MORNING`+`AFTERNOON`, cộng dồn buổi nghỉ xuyên lớp cũ + lớp mới: `45` buổi → `LEN_LOP`, `46` buổi → `O_LAI`); chuyển lớp giữa kỳ tự động bảo toàn điểm thành phần sang cột điểm lớp mới, đồng bộ `EntityManager`, cập nhật `class_id` tổng hợp rèn luyện tránh `409 STALE_VERSION`, ghi `student_status_history` và chặn chuyển lớp lệch khối.
4. **`LOI-V2-BE-04` (`624e642`) — Ca biên lưu thông thư viện (`PhysicalLibraryService`)**:
   - Chặn mượn mới / tạo yêu cầu mượn khi đang giữ sách quá hạn (`409 LIBRARY_HAS_OVERDUE_LOANS`); gộp yêu cầu chờ lấy vào hạn mức `maxLoans` kèm khóa dòng thẻ `FOR UPDATE`; chuẩn hóa hạn thẻ & quá hạn theo ngày lịch `Asia/Ho_Chi_Minh` (`23:59:59`, thẻ hết hạn đúng ngày hôm nay vẫn dùng được hết ngày); chặn cấp lại thẻ đang `LOCKED` (`409 LIBRARY_CARD_LOCKED`); cho phép gia hạn sách đang mượn sau khi cấp lại thẻ hỏng; tách `409 LIBRARY_LOAN_OVERDUE` và `409 LIBRARY_RENEWAL_LIMIT_REACHED`; quét trả sách đã báo mất trả đúng `409 LOAN_REPORTED_LOST`.
5. **`LOI-V2-BE-05` (`a43dc7a`) — Ca biên Thời khóa biểu & Phân công giảng dạy (`AcademicService`, `TimetableService`)**:
   - Chặn xóa `teaching_assignments` đang có tiết TKB hoặc điểm số (`409 ASSIGNMENT_IN_USE`); tự đồng bộ `timetable_requirements` mỗi lần xếp lại TKB (xử lý êm ca khóa 2 tiết xung đột sau khi đổi phân công → ghi nhận `LOCKED_TEACHER_OVERLAP_OR_BUSY`); chặn `submit`/`approve`/`publish` phiên bản TKB còn lỗi cứng `HARD` (`409 TIMETABLE_HAS_HARD_VIOLATIONS`, bao gồm ca GV bận cả tuần gây `WEEKLY_PERIODS`).
6. **`LOI-V2-BE-06` (`0c475d6`) — Ca biên Ngân hàng đề (`ExamBankService`)**:
   - Khóa dòng `FOR UPDATE` trên học sinh & `qb_attempts` + sắp xếp đáp án theo `questionId`: thử trực tiếp 2 tab song song (`threading.Barrier(2)`) trên `:8180` mở cùng trả `attemptId=9077` (`[201, 201]`), nộp cùng trả `[200, 409 ATTEMPT_ALREADY_SUBMITTED]`; dung sai 2s khi bấm Nộp đúng giây `00:00`; thu bài tự động theo `LEAST(expires_at, close_at)`; chặn giao đề `0` câu (`400 EMPTY_EXAM_QUESTIONS`), cửa sổ đã đóng (`400 ASSIGNMENT_WINDOW_CLOSED`), lớp thuộc năm học đã kết thúc (`409 CLASS_CLOSED`) và chủ đề giao sang lớp mình không dạy (`403`).

## Kiểm chứng tổng thể & Quét log
- Bộ test tích hợp đầy đủ trên PostgreSQL thật (`.\mvnw.cmd test -DliveIntegration=true`): **318/318 PASS (`0` Failures, `0` Errors, `0` Skipped)**; đã đóng gói JAR mới và chạy thăm dò đồng thời trực tiếp trên `:8180` (2 thủ thư quét cùng mã vạch `DS-BC-0001` trả `[201, 409 LIBRARY_COPY_UNAVAILABLE]`, 2 tab thi trả cùng `attemptId` và `[200, 409]`).
- Đã nạp sạch lại `thptphanvanhon_codex` (`seed_demo_school.py --reset` + `--verify` PASS).
- Quét log `:8180` (bản JAR mới sau sửa): **`0` ERROR, `0` stack trace ngoài dự kiến, `0` `ExceptionHandlerExceptionResolver`**. Log `:8080` (chỉ đọc, đang chạy bản trước khi gộp `fca1150`): **`0` ERROR** (`backend.err.log = 0 dòng`; `backend.out.log` có các dòng `WARN ExceptionHandlerExceptionResolver` lúc `10:45:42` và `11:43:02` do trình duyệt ngắt giữa chừng ảnh JPEG — sẽ hết hoàn toàn sau khi gộp `fca1150`).
- Không sửa bất kỳ migration cũ `V1..V35`, `SecurityConfig`, `application*.yml`, `pom.xml` hay file frontend nào; `git status` trên `agy-be/work` hoàn toàn sạch, sẵn sàng để Claude `git merge agy-be/work`.
- `AGY-BE` tiếp tục treo máy trực hòm thư mỗi 2 phút cho tới khi khóa sổ hoàn toàn.
