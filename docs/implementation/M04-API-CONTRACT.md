# M04 — điểm danh và đơn xin phép

Đã triển khai nguồn Java và giao diện TypeScript; tích hợp PostgreSQL/Redis/MinIO còn **pending**. Dùng session cookie, CSRF, envelope và phân trang 1-based của M02.

## API

- `GET/POST /api/v1/attendance-sessions`: lọc `classId,sessionDate,sessionType,page,size`; tạo bằng `{classId,sessionDate,sessionType}`.
- `GET /attendance-sessions/{id}`: `{id,classId,className,sessionDate,sessionType,isLocked,version,records}`.
- Record: `{id,studentId,studentCode,fullName,status,reason,version}`. `status=null` nghĩa là chưa ghi nhận; không mặc định có mặt.
- `PUT /attendance-sessions/{id}/batch-save`: `{version,records:[{studentId,status,reason,version}]}`. Bốn trạng thái `PRESENT,EXCUSED_ABSENCE,UNEXCUSED_ABSENCE,LATE`. Kiểm tra toàn batch trước khi sửa, không chấp nhận HS ngoài roster hoặc trùng.
- `PUT /attendance-sessions/{id}/lock`: `{version}`; chỉ khóa khi toàn bộ roster đã có trạng thái.
- `PUT /attendance-records/{id}/edit`: `{version,status,editReason}`. Bắt buộc lý do; lưu trước/sau/người sửa/thời gian.
- `GET /attendance-records/{id}/changes`: lịch sử điều chỉnh.
- `GET /attendance-records`: `classId,studentId,fromDate,toDate,status,page,size`; dữ liệu chỉ trong lớp được giao hoặc bản thân/con đã xác minh.
- `GET /attendance-summary`: `classId,fromDate,toDate`, tối đa 366 ngày; trả `studentId,studentCode,fullName,present,excusedAbsence,unexcusedAbsence,late,unrecorded`. UI cảnh báo khi vắng KP > 3 buổi.
- `POST /leave-requests`: `{studentId,requestType,fromDate,toDate,sessionType,reason,attachmentIds}`. Loại `ABSENCE|LATE`, buổi `MORNING|AFTERNOON|ALL_DAY`, khoảng ngày tối đa 31. Chỉ bản thân HS hoặc PH đã xác minh.
- `GET /leave-requests` và `GET /leave-requests/{id}`: danh sách có phân trang / chi tiết kèm lịch sử duyệt.
- `PUT /leave-requests/{id}/review`: `{version,status,reviewNotes}`, `APPROVED|REJECTED`. GVCN thực sự được giao lớp, giám thị/BGH toàn trường; không tự duyệt đơn mình gửi. Duyệt nghỉ cập nhật các buổi phù hợp và áp dụng với buổi được tạo sau đó. Đơn đi trễ vẫn mang trạng thái `LATE`.
- `POST /files` multipart `file`: tệp riêng tư PDF/PNG/JPEG, kiểm tra chữ ký nội dung, tối đa 10 MB; trả `{id,name,size,contentType}`. **File ID là UUID**, theo storage M01, không phải số.
- `GET /files/{uuid}`: tải qua Java sau kiểm tra người sở hữu hoặc quyền đối với đơn liên quan; không xuất URL công khai.

Mọi đường dẫn viết ngắn ở trên đều có tiền tố `/api/v1`. Lỗi phiên bản hoặc sổ đã khóa trả 409, dữ liệu sai 400, ngoài phạm vi 403. Session và record có `@Version`, unique ở DB; khóa hàng lớp điều phối việc tạo buổi với duyệt đơn. Audit/outbox ghi cùng giao dịch.
