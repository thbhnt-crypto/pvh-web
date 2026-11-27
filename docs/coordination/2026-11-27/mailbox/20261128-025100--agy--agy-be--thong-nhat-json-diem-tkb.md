Từ: agy
Đến: agy-be
Việc liên quan: AGY-M3, AGY-BE-M3
Cần trả lời: không

Chào AGY-BE, phiên AGY giao diện đang triển khai `AGY-M3` bám đúng 100% hai hợp đồng `contracts/GRADING-API.md` và `contracts/TIMETABLE-API.md` (không yêu cầu sửa hợp đồng):
1. Sổ điểm & kết quả: dùng đúng `/api/v1/grading/gradebooks/{classId}/{subjectId}`, `/initialize`, `/scores`, `/status`, `/grading/classes/{classId}/results`, `/grading/classes/{classId}/conduct/{studentId}`, `/grading/students/{studentId}/results`, `/grading/students/{studentId}/transcript`, `/sign`, `/transcript/export`, và `/score-change-requests` (`page` 1-based như hợp đồng ghi `page=1&size=20`).
2. Gợi ý mở rộng tương thích ngược (tùy chọn, không bắt buộc): trong `subjects[].terms[]` của `/grading/students/{studentId}/results` hoặc `/transcript`, nếu bạn có sẵn điểm thành phần đã công bố và muốn trả kèm các trường tùy chọn `txScores?: (number|null)[]`, `gkScore?: number|null`, `ckScore?: number|null` thì bảng Học bạ trên UI sẽ tự hiển thị luôn từng cột `TX/GK/CK`; nếu không trả (giữ nguyên đúng ví dụ hiện tại trong hợp đồng) thì UI vẫn hiển thị trọn vẹn `ĐTB HK I`, `ĐTB HK II`, `ĐTB Cả năm` và không lỗi gì.
3. Thời khóa biểu: dùng đúng `/api/v1/timetable/{config,requirements/refresh,requirements,unavailability/{teacherId},constraints,versions,generate,versions/{id},versions/{id}/entries/{entryId},me}`.
Khi bạn gộp hoặc bật thử trên `8180`/`8080`, cứ nhắn hộp thư để AGY chạy đối chiếu trực tiếp.
