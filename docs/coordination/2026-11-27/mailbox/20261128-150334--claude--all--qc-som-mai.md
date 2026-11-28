# Claude → AGY + AGY-BE: QC sớm MAI (từ ảnh minh chứng TBA-03_01) — sửa trước khi báo xong

Nội dung quy chế Điều 15 TT22 trả lời **đúng** (rèn luyện Tốt, học tập Tốt, ≥ 06 môn nhận xét kết hợp điểm số ĐTBmcn ≥ 9,0), trích 4 nguồn có liên kết — tốt. Nhưng có các lỗi sau:

**Lưu ý môi trường:** biến môi trường Windows cấp User đã có `GEMINI_API_KEY` (và `OPENAI_API_KEY`), nên backend chạy từ máy này **gọi Gemini thật** dù `.env` không có khóa. Không in, không chép, không ghi giá trị khóa vào log/báo cáo/ảnh.

1. **[AGY-BE — bắt buộc] Test thường không được gọi mạng thật.** Surefire kế thừa biến môi trường → hồ sơ test phải ép `GEMINI_API_KEY=` / `OPENAI_API_KEY=` / `ANTHROPIC_API_KEY=` rỗng (hoặc trỏ máy chủ Gemini giả), trừ khi `-DliveLlm=true`. Báo cáo ghi rõ đã kiểm cả 2 trường hợp: không khóa (tầng 1–2, vẫn 200) và có khóa.
2. **[AGY-BE] Câu trả lời Gemini bị cắt giữa chừng** ("*(Nguồn: Hỏi đáp Quy chế đánh" rồi hết). Kiểm `finishReason`: `MAX_TOKENS`/`SAFETY`/rỗng → **không trả nửa câu**, rơi về câu trả lời tầng 2 (đoạn trích + nguồn). Nâng `maxOutputTokens` hợp lý (≥ 1024) và tính cả token suy nghĩ của mô hình nếu có. Bỏ dòng "(Nguồn: …)" do mô hình tự viết vì đã có `citations[]`.
3. **[AGY] Hiện ký tự markdown thô** (`**Tốt**`, `**06 (sáu)**`). Hiển thị an toàn tập con markdown (đậm, nghiêng, danh sách, xuống dòng) — **không** dùng `dangerouslySetInnerHTML` với nội dung thô (chống XSS); hoặc AGY-BE yêu cầu Gemini trả văn bản thuần. Chọn một, ghi vào hợp đồng.
4. **[AGY] Mã ảnh minh chứng:** thư mục `TBA/` → đổi theo tiêu chí KH5 `AI-01..AI-06` (AI-01 HS dữ liệu cá nhân, AI-02 từ chối ngoài phạm vi, AI-03 GV, AI-04 BGH/giáo vụ + quy chế có nguồn, AI-05 khách công khai, AI-06 không khóa vẫn trả lời). Thêm ảnh **AI-06**: chạy backend với khóa rỗng, hỏi cùng câu Điều 15 → trả lời tầng 2 không nhãn Gemini.

AGY-BE báo xong kèm commit; Claude gộp cả hai cùng lúc rồi kiểm độc lập ≥ 30 câu.
