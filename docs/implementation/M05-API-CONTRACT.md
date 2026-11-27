# M05 — điểm SMAS demo và hệ thống lịch

Đã có nguồn Java/TypeScript; live PostgreSQL còn pending. Không còn trả cấu trúc điểm trống giả ở controller M02.

## Điểm

- `GET /api/v1/scores/class/{classId}/subject/{subjectId}?termId=`: `GradebookDto` gồm `assessments,scores,averages`. `averages` do Java tính theo ID học sinh.
- `GET/POST /assessments`; tạo `{classId,termId,subjectId,title,assessmentType}`. Loại `ORAL,QUIZ15,TEST1,MIDTERM,FINAL`, hệ số `1,1,2,2,3`.
- `PUT /scores/batch-save`: `{assessmentId,version,scores:[{studentId,value,version?}]}`. Điểm 0–10, bước 0.1. Toàn batch phải đúng roster và phiên bản. Khóa hàng assessment điều phối ghi điểm với công bố.
- `PUT /assessments/{id}/publish`: `{version}`. Cần đủ điểm roster đang học. Điểm công bố không sửa qua batch.
- `POST /score-change-requests`: `{scoreId,version,newValue,reason}`. Một đề xuất pending mỗi điểm.
- `GET /score-change-requests?status=&page=&size=`: Giáo vụ/BGH toàn trường xem hàng chờ, người gửi chỉ xem đề xuất của mình.
- `PUT /score-change-requests/{id}/resolve`: `{version,status:APPROVED|REJECTED,reviewNotes}`. Người duyệt độc lập, có grant GLOBAL giáo vụ/BGH. Khi duyệt kiểm tra lại phiên bản điểm gốc.
- `GET /scores/my-grades?termId=&studentId=` hoặc `/students/{id}/grades?termId=`: dữ liệu học sinh đúng phạm vi; PH/HS chỉ nhận cột đã công bố; GVBM chỉ nhận môn được giao; admin kỹ thuật không đọc.

**Công thức mô phỏng đồ án:** tổng (điểm × hệ số) / tổng hệ số của các điểm đã nhập, làm tròn HALF_UP một chữ số. Một bộ 5 loại tương ứng có mẫu số 9. Nhiều cột cùng loại được tính hệ số từng cột. Điểm chưa nhập không tự biến thành 0. Đây không phải cam kết tuân thủ công thức học bạ chính thức.

## Lịch

`GET/POST /api/v1/schedules/{kind}` và `PUT /schedules/{kind}/{id}` với kind `teaching,lesson-plans,proctoring,executive`.

Input: `{title,classId?,subjectId?,teacherId?,startAt,endAt,periodNumber?,location?,notes?,fileId?,version}`. Ngày giờ ISO có offset, lưu Instant; UI hiển thị/nhập giờ Việt Nam. Lịch chuyên môn cần lớp/môn/giáo viên; lịch công tác cho phép để trống.

Giáo vụ/BGH quản lý, giáo viên chỉ tự ghi báo giảng/giáo án đúng phân công; lịch coi thi/công tác do cấp quản lý phân công. Khóa hàng người phụ trách/lớp và kiểm tra khoảng thời gian để chống trùng lịch dạy/coi thi. Tệp là UUID của storage riêng tư, tải qua Java và kiểm tra liên kết với lịch hiện hành. Danh sách có phân trang; HS/PH chỉ xem lịch dạy của bản thân/con đã xác minh.

Kiểm tra công thức 100 bộ điểm khác nhau đã được viết; không dùng các kết quả tính toán này thay cho kiểm thử tích hợp luồng phê duyệt.
