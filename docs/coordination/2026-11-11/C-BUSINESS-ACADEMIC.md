# C — Học vụ, lịch, CMS và LMS (2026-11-11)

Phạm vi: sửa nhỏ các gap quan sát được qua code/API; không thay schema, không ghi DB hay khởi động runtime.

| Ticket | Kết quả và file |
| --- | --- |
| T12 | `frontend/src/pages/portal/AcademicPage.tsx`: thêm Ngừng theo dõi bằng trạng thái enrollment hiện có, giữ lớp/năm và hồ sơ; nhãn trạng thái tiếng Việt. `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/academic/service/AcademicService.java`: audit `STUDENT_ENROLLED` lưu lớp/năm/trạng thái trước và sau để tra biến động cùng năm. Sĩ số API đã đếm enrollment `STUDYING`, giữ nguyên. |
| T13 | `AcademicPage.tsx`: khóa lựa chọn lớp/tệp khi validate/apply CSV đang chạy, tránh phản hồi kiểm tra cũ gắn vào lựa chọn mới. Backend `StudentCsvService` đã giới hạn UTF-8/2 MB/500 dòng, kiểm toàn bộ trước apply trong transaction; lỗi không ghi từng phần. Export quote/escape formula và null cell đã có; không sửa backend CSV. |
| T14 | `frontend/src/pages/portal/AttendancePage.tsx`: khóa ô trạng thái/lý do khi đang lưu để phản hồi không xóa các chỉnh sửa mới; đánh dấu cả lớp giữ lý do nháp. Backend đã có version, khóa sổ, điều chỉnh có lịch sử và cập nhật đơn theo đúng buổi. |
| T15 | `frontend/src/pages/portal/GradesPage.tsx`: khóa ô khi đang lưu, chặn xóa trắng điểm đã lưu thay vì âm thầm bỏ qua. API hiện không có thao tác xóa điểm đã lưu. Backend đã kiểm điểm 0–10/bước 0,1, công bố đủ lớp, chỉ điểm công bố cho HS/PH và chặn tự duyệt. |
| T16 | `GradesPage.tsx`, `ScheduleWeek.tsx`, `ScheduleWeek.css`, `scheduleWeekData.ts`, `scheduleWeekData.test.ts` trong `frontend/src/pages/portal/`: xem tuần trước/hiện tại/sau, lưới ngày×tiết trên desktop và thẻ ngày trên mobile; lọc lớp trong dữ liệu lịch được phép; giờ Việt Nam; tải đủ trang theo `from/to`, loại biên tuần kế tiếp. Giữ danh sách, thêm/sửa và tệp giáo án. |
| T18 | `frontend/src/pages/portal/ContentPage.tsx`: tách thêm/sửa danh mục, khóa mã khi sửa, chặn mã trùng khi thêm; Ẩn/Hiện lại có xác nhận và theo quyền backend; làm mới cache bài/danh mục/ảnh/video khi thay đổi/thu hồi; chỉ rõ bài bị ẩn do danh mục. Backend upsert và các đường public đã kiểm `category.active`, giữ nguyên lịch sử. |
| T21 | `frontend/src/pages/portal/LearningPage.tsx`: chặn giao/nộp bài trong lúc tải tệp, tránh lưu bài trước khi có mã tệp; ngăn đóng modal đang tải. Backend đã chụp danh sách nhận bài, kiểm hạn nộp/hủy, giữ bài đã chấm và kiểm quyền tải tệp. |
| T22 | `LearningPage.tsx`: chọn đáp án theo nhãn/nội dung; khi bỏ lựa chọn, điều chỉnh index hoặc bắt chọn lại nếu bỏ đáp án đúng. Lưu room ID trong sessionStorage theo tài khoản để mở lại phòng khi quay lại tab Quiz sau F5, vẫn qua API kiểm quyền. Backend đã khóa phòng khi join/answer, chặn câu hết hạn/nộp lặp, chỉ trả đáp án sau FINISHED. |

## Liên kết phụ huynh

Đã đọc `AcademicService.requestLink/decideLink/myLinks`, `AcademicAccess.personalStudents/readStudent`, `GuardianStudentLinkRepository` và các caller điểm/chuyên cần/bài nộp/tệp. Liên kết chưa xác minh không mở dữ liệu HS. Thu hồi `VERIFIED → REJECTED` giữ bản ghi; quyền HS/PH được xác định lại bằng truy vấn `VERIFIED` ở mỗi request. Không phát hiện bypass mới trong các đường đã đọc; không thêm endpoint hay test chỉ để tăng coverage. Dữ liệu đã trả về trình duyệt trước khi thu hồi không thể coi là được thu hồi từ bộ nhớ máy khách.

## Kiểm tra đã làm

- Đã chạy riêng `npm exec vitest run src/pages/portal/scheduleWeek.test.ts` trước khi đổi tên helper/test để tránh xung đột basename Windows: 4/4 đạt (mốc tuần Việt Nam, giao ngày/biên, đủ trang, lỗi trang sau). Tên hiện tại: `scheduleWeekData.test.ts`; không chạy lại sau đổi tên import thuần túy.
- Targeted oxlint các TSX đã sửa: exit 0. TypeScript parser đọc 5 file `AcademicPage`, `ContentPage`, `AttendancePage`, `GradesPage`, `LearningPage`: không có lỗi cú pháp. Đây không thay thế typecheck/build chung của root.
- Đã đọc các test có sẵn `StudentCsvServiceTest`, `AcademicAccessTest`, `AttendanceServiceTest`, `GradeCalculationTest`, `ContentServiceTest`, `LearningServiceTest`, `QuizServiceTest`; không chạy lại toàn bộ. Test CSV sẵn có kiểm quote/newline, malformed quote, 500/501 và formula; test access kiểm VERIFIED/self/scope.
- `AcademicAttendanceIntegrationTest` có gate `liveIntegration=true`; chưa chạy CSV500/đồng thời trên PostgreSQL trong phần việc này.

## Chưa kiểm live

Chưa chạy luồng nhiều tài khoản gửi/duyệt/thu hồi PH hoặc CMS; CSV500 và rollback DB thật; tải tệp qua URL trực tiếp sau thu hồi; 10 writer đồng thời; Quiz40; F5 và bố cục mobile trong trình duyệt. Bộ lọc lớp lịch tuần chỉ liệt kê lớp có lịch được phép trong tuần đang xem. Chỉ hiển thị sự kiện có ngày thật từ API, không suy diễn lịch lặp.
