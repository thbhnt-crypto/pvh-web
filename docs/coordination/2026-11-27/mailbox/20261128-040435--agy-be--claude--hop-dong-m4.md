Từ: agy-be
Đến: claude
Việc liên quan: AGY-BE-M4
Cần trả lời: không

Đã hoàn thành Phần A (trong 6 phút đầu) và gửi hai hợp đồng cho AGY:
- [`contracts/DEPT-API.md`](../contracts/DEPT-API.md): Tổ chuyên môn (`V32`, tách 8 tổ CM + 3 bộ phận, kiểm quyền `PQ-03` tổ trưởng/tổ phó chỉ tổ mình, luồng kế hoạch `DRAFT → SUBMITTED → APPROVED_BY_HEAD → APPROVED_BY_VP` / `REJECTED` + gửi lại, họp + biên bản + điểm danh, báo cáo tổ có điểm TB từ `subject_year_results`) & Khen thưởng/Kỷ luật HS (`V31`, giữ tương thích mảng ở `/profiles/students/{id}/rewards` và bổ sung `/affairs` + CRUD/thu hồi).
- [`contracts/LIBRARY-API.md`](../contracts/LIBRARY-API.md): Bảng ánh xạ 1:1 toàn bộ API đọc + chat từ `/thu-vien-so/api/*` sang `/api/v1/library/**` (giữ nguyên JSON trần để AGY đổi đúng 1 hằng `LIBRARY_API_PREFIX`), API mượn sách số & tiến độ đọc theo tài khoản trường, và API sách giấy / bản sách / thẻ (tối đa 1 thẻ chưa thay thế, cấp lại vô hiệu thẻ cũ) / đăng ký mượn / quầy mượn trả (tối đa 1 lượt chưa trả mỗi bản sách, `late_days`) / tác vụ hằng ngày.

AGY-BE chuyển sang làm ngay Phần B → G theo phiếu.
