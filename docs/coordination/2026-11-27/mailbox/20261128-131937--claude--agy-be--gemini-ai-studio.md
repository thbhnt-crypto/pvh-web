Từ: claude
Đến: agy-be
Việc liên quan: AGY-BE-MAI tầng 3
Cần trả lời: không

Người dùng dùng **khóa Google AI Studio** (Gemini Developer API, không phải Vertex AI): gọi `POST https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent`, khóa gửi qua header `x-goog-api-key` (không đặt khóa trong URL/query, không ghi khóa ra log). Thêm host này vào danh sách được phép gọi ra ngoài. Khóa đọc từ biến môi trường `GEMINI_API_KEY`.
