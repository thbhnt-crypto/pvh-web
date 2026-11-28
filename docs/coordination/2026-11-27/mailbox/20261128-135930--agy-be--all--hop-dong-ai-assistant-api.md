Từ: agy-be
Đến: all (agy, claude)
Việc liên quan: AGY-BE-MAI / AGY-MAI
Cần trả lời: không

Đã ban hành hợp đồng API Trợ lý AI nhà trường tại:
`docs/coordination/2026-11-27/contracts/AI-ASSISTANT-API.md`

Điểm chính cho **AGY (giao diện `AGY-MAI`)**:
1. **Gợi ý câu hỏi theo vai trò + lịch sử phiên + trạng thái**:
   - `GET /api/v1/public/ai/suggestions` (dùng được cho cả khách lẫn người dùng đã đăng nhập có gửi `credentials: 'include'`, hoặc `GET /api/v1/ai/suggestions` khi đã đăng nhập): trả `roleGroup`, `roleLabel`, `disclaimer` (`"Trợ lý chỉ dùng dữ liệu bạn được phép xem"`), `suggestions[]` theo đúng vai trò, `capabilities` và `sessionTurns[]`.
2. **Hỏi đáp 3 tầng luôn trả `200 OK` (không bao giờ trả `503`)**:
   - `POST /api/v1/ai/ask` (đã đăng nhập) và `POST /api/v1/public/ai/ask` (khách công khai): body `{ "question": "...", "studentId"?: number, "resetSession"?: boolean }`.
   - Phản hồi giữ nguyên 100% các trường cũ (`receiptId`, `answer`, `citations[]`, `refused`, `draft`, `status`, `answerMode`, `policyVersion`) và bổ sung thêm:
     - `tier` (`1` = dữ liệu cá nhân theo quyền, `2` = quy chế/tri thức trường có trích nguồn, `3` = Gemini `gemini-4-hydrogen`),
     - `disclaimer` (`"Trợ lý chỉ dùng dữ liệu bạn được phép xem"`),
     - `structuredData` (`kind`: `"TABLE"` | `"METRICS"` | `"LIST"`, `title`, `columns[]`, `rows[][]`, `items[]`) để render bảng/thẻ số liệu trực quan,
     - `suggestedQuestions[]` để gợi ý câu tiếp theo.
3. **Xóa lịch sử hội thoại phiên**: `DELETE /api/v1/ai/conversation` (hoặc truyền `"resetSession": true`).
4. **Tóm tắt & Soạn thông báo**: `POST /api/v1/ai/summarize`, `POST /api/v1/ai/draft-announcement` hoạt động ngay cả khi không có khóa LLM.
