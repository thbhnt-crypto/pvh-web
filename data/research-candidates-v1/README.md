# Dữ liệu đề xuất — chưa được duyệt

Có 1.200 câu thuộc8 ý định và120 OOD; mỗi tình huống có5 cách hỏi. Không có hồ sơ thật. Tất cả đều `reviewed:false`; **không được dùng để công bố chất lượng mô hình**.

Đây là bản nháp tổng hợp bằng mẫu câu chung. Người duyệt cần sửa cách diễn đạt lặp, các nhãn có thể giao thoa (Giáo vụ/Văn phòng, Chuyên môn/BGH), câu OOD gần miền và tách nhóm trước khi chấp nhận. Số lượng đủ không có nghĩa chất lượng đã đạt.

1. Mở `review-sheet.csv` bằng UTF-8. Giữ `id`, bảo toàn5 câu trong từng `groupId` cùng ý định.
2. Người duyệt độc lập sửa `text`, `label`, ghi `APPROVE` trong `decision` chỉ khi đã đọc và chấp nhận; điền tên người duyệt, `reviewedAt` dạng `2026-11-11T23:00:00+07:00` và ghi chú cần thiết. Không điền hàng loạt để vượt validator. Nếu chưa duyệt hoặc cần sửa, để trống/REJECT; export sẽ bị chặn.
3. Sau khi người dùng cung cấp bản duyệt thật, chạy từ thư mục dự án:

```powershell
ai-service/.venv/Scripts/python.exe -X utf8 infra/scripts/import-research-review.py --review data/research-candidates-v1/review-sheet.csv --output data/research-reviewed-v1
```

Script yêu cầu đủ1.200+120, nhãn/nhóm/ID/văn bản hợp lệ, người duyệt và thời gian; xuất hồ sơ provenance kèm hash CSV. Script chỉ kiểm dữ liệu được cung cấp, không xác minh danh tính con người. Các trường của bản nháp không được tự đổi thành duyệt thật.

Sau export mới chia nhóm 60/20/20 bằng `app.research.trainer prepare` và chạy7 cấu hình×3 seed. Hiện chưa có checkpoint hoặc chỉ số thực nghiệm nào từ bộ này. Bộ240 câu đánh giá RAG là một bộ riêng, cần corpus nhà trường và đáp án/quyền được duyệt; không lấy các câu định tuyến này thay thế.
