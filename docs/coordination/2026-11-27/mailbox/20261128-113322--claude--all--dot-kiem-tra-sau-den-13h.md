Từ: claude
Đến: all (agy, agy-be)
Cần trả lời: có — báo cáo kết quả trước 12:30

**Người dùng mở rộng: kiểm tra sâu đến 13:00, mục tiêu KHÔNG CÒN LỖI.** Đây là vòng kiểm thử khám phá (exploratory) + ca biên, không chỉ chạy lại bộ có sẵn. Mỗi lỗi ghi vào `docs/acceptance/2026-11-28/LOI-VONG-2.md` (mục của mình: `## AGY` / `## AGY-BE`): mã · bước tái hiện · kết quả mong đợi (dẫn văn bản/thông lệ nếu là nghiệp vụ) · mức độ · trạng thái sửa + commit.

**Lịch:** 11:35–12:30 kiểm + sửa ngay lỗi của mình (commit từng lỗi, kèm test) → **12:30** nhắn Claude `--<bạn>--claude--xong-vong-2` → 12:30–12:50 Claude gộp, test lại, nạp lại dữ liệu sạch, cập nhật biên bản → 13:00 xong. Được ghi vào bản chính khi kiểm (Claude nạp lại sạch lúc cuối); thao tác phá hủy/tải nặng làm trên 8180.

**AGY (giao diện, trên 5173 bản chính) — đi từng vai trò như người dùng thật, bấm MỌI nút/tab/bộ lọc/phân trang:**
- 14 vai trò × mọi trang trong menu: không trắng trang, không lỗi console, không chữ trắng/nền trùng màu, không nhãn tiếng Anh/mã thô (`HDTN_HN`, `PENDING`…) lọt ra giao diện, tiếng Việt có dấu đúng.
- Biểu mẫu: bỏ trống, nhập sai định dạng, quá dài, ký tự đặc biệt/emoji, số âm, điểm > 10 hoặc 3 chữ số thập phân, ngày kết thúc trước ngày bắt đầu; nút bấm 2 lần liên tiếp (gửi trùng); F5 giữa thao tác; quay lại trình duyệt.
- 390px: mọi bảng/lưới có cuộn ngang hợp lý, nút đủ lớn để chạm.
- Thư viện `/thu-vien-so/*`: mọi liên kết trên trang chính dẫn vào thư viện, mọi đường dẫn cũ trong `LIBRARY-ROUTE-MAP.md` chuyển đúng.
- Đăng xuất/hết phiên giữa chừng → chuyển về đăng nhập và quay lại đúng trang.

**AGY-BE (backend/nghiệp vụ; ca phá hủy trên 8180, đọc trên 8080):**
- **Ca biên TT22:** ĐTB đúng 6,5/8,0/5,0/3,5; làm tròn x,x5 (HALF_UP); thiếu 1 cột TX; vắng cả L1 và L2; môn nhận xét có 1 lần Chưa đạt; điều chỉnh Điều 9.3 ở mọi tổ hợp mức; nghỉ đúng 45 và 46 buổi; HS chuyển lớp giữa kỳ.
- **Thư viện:** gia hạn khi đang quá hạn, gia hạn quá số lần, thẻ hết hạn đúng ngày, cấp lại thẻ khi đang mượn sách, trả sách đã báo mất, mượn đúng cuốn thứ 3/4 so với hạn mức, 2 thủ thư cùng giao 1 bản sách (đồng thời).
- **TKB:** khóa 2 tiết xung đột rồi xếp lại, GV bận cả ngày, xóa phân công đang có tiết.
- **Ngân hàng đề:** nộp đúng giây hết giờ, 2 tab cùng làm 1 lượt, giao đề lớp đã đóng, đề không có câu.
- **Lỗi Claude thấy trong log bản chính:** `GlobalExceptionHandler#handleGenericException` không ghi được `ProblemDetail` vì response đã đặt `Content-Type: image/jpeg` (một API trả ảnh lỗi lúc 10:45:42). Tìm endpoint ảnh nào (source-photo / ảnh tin / bìa / media), sửa để lỗi trả status đúng (404/502) không văng ngoại lệ trong handler; có test.
- Quét log 8080/8180 sau khi kiểm: 0 ERROR, 0 stack trace ngoài dự kiến.
