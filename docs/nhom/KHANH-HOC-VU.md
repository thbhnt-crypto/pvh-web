# Khánh — Học vụ và học tập

## Phạm vi

Quản lý hoạt động học tập từ danh sách lớp đến điểm danh, điểm số và bài tập. Giáo vụ quản lý cơ cấu; giáo viên làm việc theo phân công; học sinh/phụ huynh chỉ xem phạm vi của mình/con đã xác minh.

| Nhóm việc | Màn hình | Dữ liệu chính |
|---|---|---|
| Năm học, lớp, môn, học sinh, phân công | `/portal/hoc-vu` | `academic_years`, `terms`, `classes`, `subjects`, `students`, `enrollments`, `teaching_assignments` |
| Liên kết phụ huynh và học sinh | Học vụ và hồ sơ cá nhân | `guardians`, `guardian_student_links` |
| Điểm danh, đơn xin phép, duyệt/khóa sổ | `/portal/diem-danh` | `attendance_sessions`, `attendance_records`, `leave_requests`, `leave_reviews`, `attendance_changes` |
| Sổ điểm, công bố, đề nghị sửa điểm | `/portal/so-diem` | `assessments`, `scores`, `score_change_requests` |
| Thời khóa biểu, lịch báo giảng/coi thi/kế hoạch | Các tab lịch trong học vụ/sổ điểm theo vai trò | `school_schedules` |
| Bài tập, nộp bài/chấm, nhận xét, ngân hàng câu hỏi, Quiz | `/portal/bai-tap` | `class_assignments`, `student_submissions`, `teacher_comments`, `question_bank`, `game_rooms`, `game_responses` |

## Một luồng hoàn chỉnh

Giáo vụ tạo lớp và phân công giáo viên → giáo viên chọn lớp được phân công → tạo phiên điểm danh hoặc bài tập → lưu dữ liệu → học sinh/phụ huynh được phép xem kết quả. Sổ điểm có trạng thái công bố; chỉnh sửa sau bước kiểm soát phải đi qua quy trình tương ứng.

Frontend chỉ giúp chọn đối tượng và nhập dữ liệu. Controller nhận yêu cầu; service kiểm năm học/lớp/môn và phạm vi người dùng trước khi repository ghi PostgreSQL. Không chỉ ẩn nút trên giao diện rồi coi là đã phân quyền.

## Đọc code

- Frontend: `frontend/src/pages/portal/AcademicPage.tsx`, `AttendancePage.tsx`, `GradesPage.tsx`, `LearningPage.tsx`; lịch dùng `ScheduleWeek.tsx`.
- Backend: `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/academic`, `attendance`, `grading`, `learning`.
- Quyền dùng chung: `academic/service/AcademicAccess.java`.
- Schema: migration V3, V5, V6, V9 và các migration bổ sung phía sau. Tìm `@RequestMapping` ở controller trong từng module để xem API thực tế.

## Demo và nghiệm thu gọn

1. Giáo vụ mở danh sách lớp/học sinh và phân công; chỉ ra dữ liệu lưu trên server.
2. Giáo viên chọn lớp, ghi một lượt điểm danh hoặc tạo bài tập thử; F5 vẫn còn.
3. Học sinh xem/nộp bài hoặc xem điểm đã công bố; phụ huynh chỉ chọn được con đã xác minh.
4. Thử tài khoản ngoài phạm vi lớp: yêu cầu bị từ chối, không lộ dữ liệu.

Nếu sửa Quiz, kiểm một vòng tạo phòng → tham gia → trả lời → xem kết quả. Nếu sửa điểm, kiểm riêng luồng nhập/công bố/sửa điểm. Không chạy lại toàn bộ hệ thống cho một thay đổi nhãn giao diện.

## Phối hợp và giải thích

Trí dùng dữ liệu học vụ thông qua công cụ đã kiểm quyền; Khánh sở hữu cách tính/hiển thị điểm và quy tắc lớp. Kiệt sở hữu tài khoản và cấp vai trò. Không nhập bảng điểm vào kho kiến thức chatbot.

Thuyết minh: “Em phụ trách quy trình học vụ và học tập. Người dùng làm việc theo lớp/môn được phân công; mọi lần xem và ghi dữ liệu đều được kiểm quyền ở backend, sau đó lưu PostgreSQL.” Các điểm demo không được giới thiệu là học bạ chính thức của trường.
