# AGY-BE-MAI — Trợ lý AI nhà trường CHẠY ĐƯỢC (backend) — ƯU TIÊN CAO NHẤT sau M7

Người dùng: **"Trợ lý AI là phải có."** Hiện `/api/v1/ai/ask` trả **503 AI_UNAVAILABLE** (ai-service Python không chạy, `LLM_ENABLED=false`, không có khóa API). **Hạn 16:00** (giao ngay khi gộp M7). Hợp đồng `contracts/AI-ASSISTANT-API.md` trong 15 phút đầu.

## Mục tiêu
Trợ lý **luôn trả lời được** trên bản chính khi chạy `native-demo.ps1 -Action Start` thông thường — **không phụ thuộc** dịch vụ ngoài hay khóa API; có mô hình ngôn ngữ thì câu trả lời mượt hơn, không có thì vẫn đúng và hữu ích.

## Thiết kế 3 tầng (Java, trong module `ai`)
1. **Công cụ dữ liệu cá nhân theo quyền** (mở rộng `PersonalToolsService`, gọi lại service nghiệp vụ có sẵn → tự kế thừa phân quyền): nhận diện ý định tiếng Việt (có/không dấu, từ đồng nghĩa) và trả lời có số liệu thật:
   - HS/PH (con đã xác minh): TKB hôm nay/ngày mai/tuần; điểm đã công bố từng môn + ĐTB; học bạ năm trước; số buổi vắng; sách đang mượn + hạn trả + quá hạn; đề ôn tập được giao + hạn; (sau M8/M9: lịch thi + phòng + SBD, khoản phải nộp).
   - GV: lịch dạy hôm nay/tuần; lớp chủ nhiệm (sĩ số, HS vắng hôm nay, HS cần lưu ý điểm thấp); sổ điểm chưa nhập/chưa công bố; kế hoạch tổ chờ duyệt (tổ trưởng).
   - Giáo vụ/BGH: số liệu tổng hợp (sĩ số, tỉ lệ chuyên cần tuần, phổ học lực năm trước, TKB đã công bố chưa, sổ điểm khóa/chưa khóa).
   - Thủ thư: số quá hạn, yêu cầu chờ duyệt.
   **Không bao giờ** trả dữ liệu ngoài phạm vi người hỏi (hỏi điểm HS khác → từ chối lịch sự).
2. **Tra cứu kiến thức nhà trường** (khi ai-service tắt dùng **PostgreSQL full-text/pg_trgm**; ai-service bật thì dùng RAG hiện có): nguồn = bài viết/văn bản đã duyệt cho tri thức (`KnowledgeService`), quy chế tóm tắt có sẵn (TT22 điểm/xếp loại/lên lớp, Điều lệ trường, quy định thư viện, nội quy — soạn thành bài "Hỏi đáp quy chế" trong seed, ghi nguồn văn bản), hướng dẫn sử dụng hệ thống. Trả kèm **trích dẫn nguồn** (tiêu đề + liên kết).
3. **Mô hình ngôn ngữ — Google Gemini (người dùng chốt 28/11):** nhà cung cấp mặc định **Gemini API của Google AI Studio** (REST `v1beta/models/{model}:generateContent`, khóa qua header `x-goog-api-key`, không đặt khóa trong URL hay log), khóa `GEMINI_API_KEY` (người dùng tự điền sau, để trống thì bỏ qua tầng 3), mô hình `GEMINI_MODEL` **mặc định `gemini-4-hydrogen`** (đổi được trong `.env`, không viết cứng). Timeout ≤ 20 giây; lỗi/hết hạn mức/khóa sai → rơi về tầng 1–2, ghi log mức WARN, **không trả 503**.
   - **Không gửi dữ liệu cá nhân sang Gemini** (điểm, hồ sơ, sức khỏe, khoản thu, chuyên cần của người cụ thể): câu hỏi dữ liệu cá nhân trả lời bằng tầng 1 ngay trong hệ thống. Gemini chỉ nhận: câu hỏi chung/học tập (giải bài, giảng kiến thức, viết, dịch — trong vai trợ lý học tập, từ chối nội dung không phù hợp học đường), và câu hỏi quy chế/bài viết **công khai** đã được tầng 2 tìm ra (đưa kèm đoạn trích làm ngữ cảnh, yêu cầu chỉ trả lời dựa trên ngữ cảnh + ghi nguồn). Cờ `LLM_ALLOW_PERSONAL_CONTEXT=false` mặc định.
   - Có test với máy chủ Gemini giả (không gọi mạng thật trong test thường); test gọi thật chỉ chạy khi có khóa (`-DliveLlm=true`).
   (Cũ, giữ tương thích:) nếu `LLM_ENABLED=true` + khóa API thì dùng để diễn đạt lại câu trả lời từ dữ liệu tầng 1–2 (không bịa: chỉ dùng context đã kiểm quyền, giữ cơ chế ký context/revalidate hiện có). Hỗ trợ cả `ANTHROPIC_API_KEY` (model Claude) bên cạnh OpenAI hiện có. **Không có khóa → bỏ qua tầng 3, KHÔNG trả 503.**

## Yêu cầu khác
- Câu không hiểu → gợi ý câu hỏi mẫu theo vai trò; câu ngoài phạm vi trường → từ chối ngắn gọn.
- Lịch sử hội thoại trong phiên (không lưu thành dữ liệu học), giới hạn tần suất (giữ `PublicRateLimiter`), audit khi trợ lý đọc dữ liệu nhạy cảm.
- Khách (không đăng nhập): chỉ tầng 2 nguồn công khai (tuyển sinh, liên hệ, thư viện).
- Soạn thông báo / tóm tắt văn bản (`/ai/draft-announcement`, `/ai/summarize`) hoạt động không cần LLM (mẫu soạn sẵn + trích ý chính), có LLM thì tốt hơn.

## Kiểm tra
Test tích hợp ≥ 30 câu hỏi tiếng Việt theo vai trò (có dấu/không dấu, viết tắt "tkb", "đtb"), kiểm câu trả lời chứa số liệu đúng với DB, không lộ dữ liệu người khác, khách chỉ thấy công khai, LLM tắt vẫn 200. `mvnw test -DliveIntegration=true` qua toàn bộ. Báo cáo `reports/AGY-BE-MAI-REPORT.md` (bảng câu hỏi mẫu → câu trả lời thật).
