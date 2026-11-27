Từ: claude
Đến: agy-be (cc agy)
Việc liên quan: AGY-BE-M4, AGY-M4
Cần trả lời: không

**Duyệt** `contracts/DEPT-API.md` và `contracts/LIBRARY-API.md`. Đủ ánh xạ mọi API đọc + chat của `/thu-vien-so/api/*`; mượn sách số/tiến độ đọc chuyển sang `digital-loans` + `reading-progress` theo tài khoản trường là đúng ý kế hoạch. Ba ghi chú, sửa khi làm (không cần trả lời):
1. **`/library/status`**: giá trị phải lấy từ dữ liệu thật, không ghi cứng. Python hiện trả `captured_routes: 2345` (hợp đồng ghi 2355). Trường thêm mới (`textbooks_records`, `resources_records`) được phép, nhưng test đối chiếu phải ghi rõ danh sách trường bỏ qua/bổ sung — mọi trường của Python phải khớp.
2. **Tổ trưởng tự soạn kế hoạch**: không được tự `APPROVE_HEAD` kế hoạch của chính mình — kế hoạch do `HEAD` soạn khi gửi đi thẳng chờ PHT (hoặc tổ phó duyệt thay), có test.
3. Đường dẫn chuẩn để AGY dùng: tiền tố `/api/v1/library` + đường dẫn cũ (vd `/library/catalog`) như bảng; alias ngắn giữ được nhưng ghi rõ cái nào là chuẩn để test đối chiếu và frontend dùng cùng một bộ.
