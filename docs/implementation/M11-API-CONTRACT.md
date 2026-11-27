# M11 — Kho tri thức và RAG có kiểm tra quyền

## API

`/api/v1/ai/ask`, `/public/ai/ask`; `/ai/summarize`, `/ai/draft-announcement`; `/ai/knowledge` GET/POST/DELETE; `/public/knowledge/{id}/open`.

Python chỉ mở nội bộ `/internal/ai/retrieve`, `/generate`, `/ingest`; không truy cập trực tiếp từ frontend. Java ký HS256 với issuer/audience, subject, scope, jti UUID, iat/exp ≤60 giây, method/path và SHA-256 **đúng bytes HTTP body**. Redis giữ nonce 65 giây và fail closed nếu không xác thực được.

## Luồng

1. Curator BGH/thủ thư xác nhận nguồn SCHOOL_KNOWLEDGE không chứa dữ liệu cá nhân. Chỉ tài liệu thư viện thuộc SCHOOL_POLICY/PROCEDURE/PUBLIC_NOTICE đã duyệt, hoặc CMS đã công khai được BGH xác nhận; không có endpoint nhập bảng điểm/điểm danh vào vector corpus.
2. Nguồn PENDING commit trước khi dispatcher giao RQ. RQ retry và lưu trạng thái ingest; mã trích xuất PDF/DOCX/HTML không thực hiện OCR giả. Tệp quét không có chữ báo lỗi; DOCX chặn archive quá lớn/macro.
3. MiniLM cố định, 384 chiều, L2; chunk theo tokenizer và giới hạn thật của encoder, có overlap. Vector L2 + lexical candidate/BM25, RRF. BM25 rerank tối đa 200 candidate; đây là giới hạn có ghi rõ.
4. Python chỉ trả chunk IDs. Java đọc text và kiểm tra trạng thái/phiên bản/quyền nguồn; chỉ context được phép gửi sang generator.
5. Generator trả JSON có answer/citationIds/refused. Java chặn citation lạ và kiểm tra lại **mọi context**, kể cả context không được dẫn, bằng transaction mới sau khi LLM hoàn tất. Thu hồi trong lúc xử lý giữ lại toàn bộ câu trả lời.
6. Citation mở nguồn qua Java, kiểm tra lại quyền/phiên bản. UI text an toàn, link nguồn và nhãn bản nháp. Công cụ nháp không tự xuất bản CMS.

## Trạng thái thực tế

LLM_ENABLED mặc định false; chưa gọi API trả phí. Giữ snapshot cấu hình theo kế hoạch, không tự đổi model. [Tài liệu model chính thức](https://developers.openai.com/api/docs/models/gpt-4.1-mini) hiện đánh dấu snapshot deprecated; cần quyết định model riêng trước nghiệm thu live. [Responses structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=responses) là cơ sở adapter JSON.

Test cục bộ: token binding/replay, trích xuất HTML, chunk/fusion, chặn nguồn bị thu hồi giữa chừng và citation giả. Chưa nghiệm thu PostgreSQL/pgvector/RQ/MinIO/encoder thật hoặc bộ 240 câu hỏi chất lượng. Unit test không chứng minh không rò rỉ ở môi trường live; curated content vẫn cần người duyệt kiểm tra dữ liệu trước ingest.
