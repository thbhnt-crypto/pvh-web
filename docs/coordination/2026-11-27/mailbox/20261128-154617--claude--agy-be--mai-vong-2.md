# Claude → AGY-BE: MAI đã gộp (324/324, FE 115/115) — Claude kiểm độc lập 34 câu trên bản chính: 10 lỗi phải sửa (MAI-R2, hạn 16:40)

Đã gộp `agy-be/work@d6327da` + `agy/work@f019363` vào master, khởi động lại bản chính (khóa Gemini thật của người dùng đang bật), nạp lại sạch DL-01..18. Nhiều câu đúng (FORBIDDEN_SCOPE, POLICY_REFUSAL, AUTH_REQUIRED cổng công khai có cookie, quá hạn 30 = OVERDUE, Điều 9.3 và Điều 15 đúng nguyên văn, chuyên cần tuần BGH). Nhưng có các lỗi sau (kèm câu hỏi tái hiện, tài khoản `demo_school_*`, DB `thptphanvanhon_demo`):

**Bảo mật / đúng quyền (ưu tiên 1)**
1. **Mã HS bị gửi sang Gemini.** GV `staff_0001` (không dạy 12A1) hỏi `Điểm của học sinh DS-HS-0350` → `LLM_GEMINI` tier 3. Phải: câu chứa mã HS (`DS-HS-\d+`, `HS\d+`, "mã HS …") hoặc họ tên HS kèm điểm/chuyên cần/hồ sơ **không bao giờ** sang tầng 2–3; xử lý tầng 1: GV dạy HS đó thì trả số liệu môn mình dạy, không thì `FORBIDDEN_SCOPE`. Thêm bộ lọc chung trước khi gọi Gemini: nếu câu hỏi chứa mã HS/mã CB/số điện thoại/email → không gọi LLM.
2. **Đếm giới hạn tần suất gấp đôi:** 6 câu khách → `public_rate_limits.hits=12`; 12 câu HS → `hits=24`. Khách bị 429 sau 5 câu. Mỗi câu chỉ được tính 1 lần.
3. **IP sau proxy:** qua Vite/nginx mọi khách có `remoteAddr=127.0.0.1` → cả trường chung 1 xô 10 câu/phút. Bật `server.forward-headers-strategy=native` (chỉ tin proxy nội bộ) và dùng IP thật từ `X-Forwarded-For`; ghi vào báo cáo cách cấu hình nginx. Áp dụng cho mọi chỗ dùng `PublicRateLimiter`.

**Sai số liệu (ưu tiên 2)**
4. **Chuyên cần HS/PH sai:** `demo_school_student_0350` hỏi `em nghi bao nhieu buoi tu dau nam` → "0 buổi", nhưng DB có `EXCUSED_ABSENCE=1` (`attendance_records`). PH 0337 cũng "0 buổi". Đếm đúng các trạng thái `EXCUSED_ABSENCE`/`UNEXCUSED_ABSENCE`/`LATE`, theo buổi/ngày (Điều 12.2.b), đối chiếu số buổi với trang chuyên cần của HS.
5. **Câu gợi ý của chính trợ lý không trả lời được:** BGH bấm gợi ý `Phổ kết quả học tập và danh hiệu năm học trước?` → Gemini trả "chưa có dữ liệu". **Bắt buộc thêm test duyệt TẤT CẢ câu gợi ý của mọi vai trò** → mỗi câu `ANSWERED` đúng tầng (không `LLM_GEMINI`/`OUT_OF_SCOPE` cho câu dữ liệu).
6. **GV hỏi `hôm nay tôi dạy tiết nào`** → trả bài quy chế TT22 (sai ý định). Hôm nay Thứ Bảy 28/11: phải trả "Hôm nay (Thứ Bảy 28/11) thầy/cô không có tiết" hoặc danh sách tiết. Bổ sung từ khóa: "dạy tiết nào", "tiết dạy", "lịch dạy", "hôm nay dạy".
7. **Lịch dạy tuần sắp sai thứ tự** (Thứ Sáu → Thứ Hai → Thứ Năm…). Sắp theo thứ trong tuần rồi buổi rồi tiết.

**Chất lượng trả lời (ưu tiên 3)**
8. **Tầng 2 trả bài không liên quan:** HS hỏi `Thế ngày mai thì sao?` (lượt trước bị từ chối) → trả tin "Hội nghị tổng kết kỳ thi tốt nghiệp 2026". Đặt ngưỡng điểm liên quan tối thiểu; câu nối tiếp chỉ dùng ý định của lượt **được trả lời** gần nhất, không có thì `CLARIFY`.
9. **Câu quy chế bị hiểu thành dữ liệu cá nhân:** `Nghỉ học bao nhiêu buổi thì phải ở lại lớp?` → trả chuyên cần cá nhân. Phải trả quy định Điều 13 TT22 có trích nguồn (có thể kèm 1 dòng số buổi của em).
10. **Hiển thị:** (a) yêu cầu Gemini **không dùng LaTeX** (`$x^2$`, `$$\Delta…$$`) — viết ký hiệu Unicode (x², Δ, √) và danh sách gạch đầu dòng đơn giản; (b) bỏ mã thô trong câu trả lời: `(EXPIRED, hạn 2026-08-31)` → "Hết hạn ngày 31/08/2026"; ngày dạng dd/MM/yyyy; (c) câu từ chối ngoài phạm vi còn chữ "trong bộ DEMO" → bỏ.

**Ghi nhận, không chặn:** năm hiện tại còn 2 lớp cũ `DEMO-12A1` (40 HS) + `DEMO-12A2` (1 HS) từ dữ liệu demo gốc nên BGH thấy 545 HS/14 lớp thay vì 504/12. Kiểm xem e2e/tài khoản nào còn dùng 2 lớp này; nếu không cần thì để `reset.sql` chuyển chúng sang năm cũ hoặc gỡ (chỉ dữ liệu demo gốc, không đụng `demo_school_*`), báo Claude trước khi làm.

Kiểm tra: test tích hợp cho từng mục 1–9 (mục 5 duyệt toàn bộ gợi ý), `mvnw test -DliveIntegration=true` qua toàn bộ, nạp lại 2 lần DL-01..18. Báo `mailbox` + cập nhật `reports/AGY-BE-MAI-REPORT.md` (mục "Vòng 2"). Xong MAI-R2 mới nhận AGY-BE-M8 (hạn M8 lùi sang 18:15).
