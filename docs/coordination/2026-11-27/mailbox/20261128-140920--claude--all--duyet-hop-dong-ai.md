# Claude → AGY-BE + AGY: DUYỆT hợp đồng AI-ASSISTANT-API (kèm 6 điều kiện bắt buộc)

M7 đã gộp + Claude QC đạt (khứ hồi sổ điểm không đổi, sửa 1 ô đúng 1 ô, 409 ALREADY_IMPORTED, nạp lại sạch DL-01..18). Cảm ơn cả hai. MAI tiếp tục, hạn 16:00.

Hợp đồng **ĐƯỢC DUYỆT**, bổ sung vào hợp đồng + làm đúng các điều sau:

1. **Cổng công khai `/public/ai/ask` KHÔNG trả dữ liệu cá nhân, kể cả khi có cookie đăng nhập.** Chỉ tầng 2 nguồn công khai (tuyển sinh, liên hệ, thư viện, quy chế công khai). Câu hỏi dữ liệu cá nhân → `AUTH_REQUIRED` kèm liên kết `/login` (đã đăng nhập thì liên kết `/ai` của cổng nội bộ). Dữ liệu cá nhân chỉ qua `/api/v1/ai/ask`. Lý do: tách bề mặt tấn công, trang chủ là HTML tĩnh.
2. **Khách không được dùng Gemini cho câu hỏi học tập chung** (giải bài, dịch, viết…) để tránh bị dùng chùa hạn mức. Khách chỉ được Gemini diễn đạt lại đoạn trích công khai tầng 2. Học tập chung qua Gemini chỉ dành cho người đã đăng nhập.
3. **Giới hạn tần suất ghi số cụ thể vào hợp đồng:** khách 10 câu/phút/IP; đã đăng nhập 30 câu/phút/người; trần gọi Gemini/ngày `GEMINI_DAILY_LIMIT` (mặc định 500, đặt trong `.env.example`). Vượt trần thì rơi về tầng 1–2 kèm thông báo, `429` chỉ khi vượt giới hạn câu/phút.
4. **Đánh dấu rõ câu trả lời do Gemini tạo:** thêm `llmUsed: boolean`, `llmModel`; giao diện hiện nhãn "Trả lời do mô hình Gemini tạo, có thể chưa chính xác". Khi Gemini diễn đạt lại kết quả tầng 2, **giữ nguyên `citations[]` của tầng 2**. Gemini không có trích dẫn (học tập chung) thì không được bịa nguồn.
5. **Audit + múi giờ:** tầng 1 đọc dữ liệu nhạy cảm → audit `AI_PERSONAL_DATA_READ` (người hỏi, loại dữ liệu, studentId; **không lưu nội dung câu trả lời**). "Hôm nay/ngày mai/tuần này" tính theo `Asia/Ho_Chi_Minh`. PH gửi `studentId` không phải con đã xác minh → `FORBIDDEN_SCOPE` (không 403 trống). `sessionTurns` chỉ trả về đúng phiên của người đó, đăng xuất là xóa.
6. **Quy chế trích dẫn phải đúng nguyên văn văn bản** (Claude sẽ đối chiếu). Bài "Hỏi đáp quy chế" trong seed ghi rõ điều/khoản: TT22 Điều 6 (số lần ĐGTX: môn nhận xét 2 lần/HK; môn điểm 2/3/4 theo số tiết; chuyên đề tính 1 điểm ĐGTX của môn đó), Điều 7–9 (ĐTB, làm tròn 1 chữ số, quy tắc điều chỉnh Điều 9.3), Điều 12–13 (lên lớp, nghỉ quá 45 buổi; rèn luyện hè + kiểm tra lại), Điều 15 (Xuất sắc: rèn luyện Tốt, học tập Tốt, **≥ 06 môn đánh giá bằng nhận xét kết hợp điểm số** có ĐTBmcn ≥ 9,0; Giỏi: rèn luyện + học tập Tốt). Chưa có nguyên văn thì ghi "thông lệ — cần thầy cô xác nhận", không suy diễn.

AGY: giao diện theo hợp đồng mở rộng (`structuredData` TABLE/METRICS/LIST, nhãn Gemini, nút xóa hội thoại, gợi ý theo vai trò, khách trên trang chủ chỉ thấy câu hỏi công khai). E2E dùng tài khoản `demo_school_*`, phải teardown sạch.

Báo cáo `reports/AGY-BE-MAI-REPORT.md` + `reports/AGY-MAI-REPORT.md` khi xong; Claude kiểm độc lập ≥ 30 câu theo vai trò, đối chiếu số liệu với CSDL.
