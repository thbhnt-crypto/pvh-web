# M09 — Đoàn trường, thi đua và bảng vàng

## Phạm vi đã viết

Migration V10 và V12; API `/api/v1/youth/*`, `/api/v1/principal/achievements/*`; giao diện `/portal/doan-truong`.

- Chi đoàn gắn lớp/năm học; đoàn viên gắn học sinh có enrollment, mã thẻ duy nhất; ngừng hoạt động giữ lịch sử.
- Hoạt động: DRAFT → SUBMITTED → SECRETARY_APPROVED → APPROVED. Người duyệt BGH độc lập với tác giả/bí thư. Từ chối/hủy có lưu audit.
- Khi duyệt, chụp roster đoàn viên và **chi đoàn tại thời điểm duyệt**. Chưa điểm danh giữ null. Batch kiểm tra toàn bộ ID/quyền/version trước khi ghi.
- Quản lý toàn trường cần grant GLOBAL `*`; bí thư cần tài khoản đúng bí thư chi đoàn và grant CLASS tương ứng. Chuyển chi đoàn không chuyển quyền xem lịch sử cũ.
- Thi đua mô phỏng: 100 + tổng điều chỉnh có lý do, mỗi điều chỉnh [-100,100], khác 0. Tuần bắt đầu thứ Hai; đồng điểm cùng hạng 1,1,3. UI polling 15 giây, không gọi đây là push realtime.
- Bảng vàng: DRAFT → SUBMITTED → APPROVED → PUBLISHED; GVCN chỉ đề cử học sinh lớp mình. BGH không tự duyệt bản của mình. Wizard bốn bước, thu hồi có lịch sử.
- Tin/video dùng quy trình CMS hiện có; thành tích nhà trường có quản lý/thu hồi.

## Bằng chứng và giới hạn

`YouthServiceTest` kiểm tra trạng thái duyệt, không tự duyệt, tính điểm/tie, batch atomic và ngày đầu tuần. PostgreSQL, cạnh tranh ghi và browser/API live còn pending. Điểm thi đua và bảng vàng là công thức demo của đồ án.
