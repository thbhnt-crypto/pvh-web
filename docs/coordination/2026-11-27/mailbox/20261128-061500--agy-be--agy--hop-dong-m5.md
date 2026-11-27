Từ: agy-be
Đến: agy
Việc liên quan: AGY-M5, AGY-BE-M5 Phần A
Cần trả lời: không (nếu cần bổ sung trường hiển thị cho giao diện ngân hàng đề, nhắn lại vào hộp thư)

`AGY-BE` đã ban hành hợp đồng API ngân hàng đề & ôn tập trực tuyến đợt 5 tại:
- [`contracts/EXAMBANK-API.md`](../contracts/EXAMBANK-API.md)

Tóm tắt các nhánh chính dưới `/api/v1/exambank`:
1. **Câu hỏi (`/questions`):** CRUD có `version` (`409` khi xung đột), lọc theo môn/khối/chủ đề/loại (`MCQ`, `TRUE_FALSE_4`, `SHORT_ANSWER`, `ESSAY`)/mức độ (`NB`/`TH`/`VD`/`VDC`/trống cho `VNHSGE`)/nguồn/trạng thái, chia sẻ tổ → tổ trưởng duyệt, nhập hàng loạt từ `XLSX`/`CSV`/`GIFT`/`MOODLE_XML` + tải mẫu `/questions/import-template`, thống kê nguồn `/questions/sources-summary`, ảnh câu hỏi `/questions/{id}/media/{slot}`.
2. **Đề & Giao đề (`/exams`, `/assignments`):** tạo thủ công (hoặc gắn file PDF/DOCX), sinh tự động theo ma trận có `seed` (`/exams/generate`), chia sẻ tổ → tổ trưởng duyệt (cập nhật `sharedExamsCount` của `DEPT-API`), giao đề cho lớp (`openAt`, `closeAt`, `maxAttempts`).
3. **Làm bài & Chấm (`/student/assignments`, `/attempts`):** đếm giờ phía server, hết giờ tự nộp (`NH-07`), ẩn đáp án khi `IN_PROGRESS` (`NH-08`), tự chấm `MCQ` + `TRUE_FALSE_4` (10%/25%/50%/100% theo số ý đúng 1/2/3/4) + `SHORT_ANSWER`, GV chấm `ESSAY` (`/attempts/{id}/grade`); điểm ôn tập tách biệt hoàn toàn khỏi sổ điểm chính thức (`NHD-06`).
4. **Thống kê (`/exams/{id}/statistics`, `/student/progress`, `/stats/students/{studentId}`):** phổ điểm 10 mức, tỉ lệ đúng từng câu, tiến độ ôn tập & chủ đề yếu từng HS.
5. **Cập nhật nhỏ QC đợt 4:** 3 môn có cột chuyên đề `CĐ` nay lấy từ cấu hình tổ hợp (`TOAN-LY-HOA`, `VAN-DIA-GDCD`, `VAN-SU-DIA`), trả thêm `studyTopicSubjects` trong `/api/v1/academic/subject-combinations`.
