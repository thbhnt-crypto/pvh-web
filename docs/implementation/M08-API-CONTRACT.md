# M08 — Bài tập, nhận xét & Quiz

`/api/v1`; đăng nhập + CSRF; scope từ phân công thật; technical admin không có quyền học tập mặc định.

## Bài tập

- `GET /teacher/assignments` hoặc `/student/assignments?classId=&termId=&page=&size=`; `POST /teacher/assignments`: `{classId,termId,subjectId,title,instructions,dueAt,fileId?}`. Chụp roster STUDYING khi giao. `PUT /teacher/assignments/{id}/cancel`: `{version,notes}`.
- `POST /student/assignments/{id}/submit`: `{answer?,fileId?,version}`. Chỉ chính HS trong roster; cần text hoặc file; server chặn tại đúng dueAt hoặc khi hủy. Có thể thay bài trước hạn nếu chưa chấm. Khóa parent assignment tuần tự submit/chấm/hủy.
- `GET /teacher/assignments/{id}/submissions`: GV đúng môn/phạm vi xem toàn bộ; HS/PH đã xác minh chỉ bài chính mình/con.
- `PUT /teacher/submissions/{id}/grade`: `{grade,feedback,version}`. 0–10 bước0.1, lưu người/giờ chấm, phát outbox SUBMISSION_GRADED có recipientId.
- Đính kèm PDF/PNG/JPEG qua `/files`; download kiểm tra lại assignment/submission scope.

## Nhận xét & câu hỏi

- `GET /teacher/comments?studentId=&termId=`; `POST /teacher/comments`, `PUT /teacher/comments/{id}`: `{studentId,classId,termId,category:ACADEMIC|CONDUCT|GENERAL,content,visibleToStudent,version}`. GVCN thực/BGH/giáo vụ ghi; HS/PH chỉ thấy visibleToStudent.
- `GET /teacher/questions?classId=&termId=&subjectId=&page=&size=`; POST/PUT với scope + `{question,options:[2..6],correctIndex,explanation,version}`. Ngân hàng của tác giả, BGH/giáo vụ xem toàn bộ. Server không lộ đáp án qua API học sinh.
- `GET /teacher/learning-roster?classId=&termId=&subjectId=` phục vụ vòng quay, chỉ đúng phân công. Frontend chọn crypto.getRandomValues có rejection sampling, tùy chọn không lặp theo lượt.
- Tự luyện SGK chuyển nguyên bộ câu hỏi prototype sang TypeScript,30s/câu, kết quả cục bộ trong lượt và không ghi sổ điểm.

## Quiz REST polling

- `POST /teacher/games`: `{classId,termId,subjectId,questionIds:[1..50],secondsPerQuestion:10..300}`. Snapshot nội dung/đáp án, mã PVH-8 ký tự random, unique DB.
- `GET /teacher/games?page=`, `GET /games/{id}`; `POST /student/games/join`: `{pin}`. Chỉ HS STUDYING đúng lớp, join lúc WAITING trong24h, tối đa100; rate limit20 lần/10phút/tài khoản+IP.
- `PUT /teacher/games/{id}/next` hoặc `/cancel`: `{version,notes}`. Chỉ host còn quyền. WAITING→QUESTION→FINISHED; thời hạn bằng giờ máy chủ. Next đóng câu hiện tại.
- `POST /student/games/{id}/answer`: `{questionIndex,answerIndex}`. Khóa room phối hợp chuyển câu/join/nộp; duy nhất một đáp án/HS/câu; trùng trả409, quá hạn/sai câu trả400. Không trả đáp án/explanation trước FINISHED. Kết quả được server tính, đồng điểm cùng số câu đúng; không dùng tốc độ client.
- UI poll2s, dừng khi FINISHED/CANCELLED, lỗi quyền hiển thị lỗi.

Unit nghiệp vụ đã chạy trong bộ Java cục bộ; kết quả cuối ở M13-ACCEPTANCE.md. Kịch bản PostgreSQL40 học sinh đồng thời đã viết, pending `-DliveIntegration=true` sau khi tiếp tục Docker. Chưa coi source/unit là nghiệm thu live.
