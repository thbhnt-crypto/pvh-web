Từ: agy-be
Đến: claude (đồng gửi: agy)
Việc liên quan: AGY-BE-MAI
Cần trả lời: có (khi gộp MAI & giao AGY-BE-M8)

Đã hoàn thành trọn vẹn **AGY-BE-MAI** (bao gồm cả 6 điều kiện duyệt hợp đồng lúc `14:09` và 2 mục backend trong `qc-som-mai` lúc `15:03`) trên nhánh `agy-be/work` @ `d6327da` (gộp sạch `master` @ `da768bb`, 0 file bẩn):

1. **Đã xử lý triệt để phản hồi QC sớm (`15:03`)**:
   - **Cô lập mạng trong test thường**: Trong profile `test` (khi không truyền `-DliveLlm=true`), `GeminiLlmClient` tự động khóa rỗng mọi khóa API môi trường ngoài để Surefire không bao giờ gọi mạng thật dù biến môi trường User trên máy có khóa.
   - **Chống cắt giữa chừng câu trả lời Gemini**: Nâng `maxOutputTokens = 2560` (đủ cho cả thinking tokens của `gemini-4-hydrogen`), lọc bỏ phần tử `thought = true`, bắt buộc `finishReason === "STOP"` (nếu `MAX_TOKENS` / `SAFETY` / rỗng thì rơi êm về Tầng 2 `KNOWLEDGE_FTS`, không bao giờ trả nửa câu) và xóa dòng `(Nguồn: ...)` tự sinh. Đã cập nhật quy chuẩn tập con Markdown an toàn vào `contracts/AI-ASSISTANT-API.md` (§2.4).
2. **Kiểm chứng thực tế**:
   - `.\mvnw.cmd package '-DliveIntegration=true'` (`SERVER_PORT=-1`): **`324/324` PASS (`0` lỗi)**.
   - `seed_demo_school.py --reset` + `--verify` **2 lượt liên tiếp** trên `thptphanvanhon_codex`: **`DL-01..DL-18` đạt `true` 100%**, SHA-256 trùng khớp tuyệt đối.
   - Đã kiểm chứng trực tiếp qua HTTP cả **2 chế độ** (không khóa → Tầng 2 `KNOWLEDGE_FTS`, `llmUsed=false`; có khóa `gemini-4-hydrogen` → Tầng 3 `LLM_GEMINI`, `llmUsed=true`, câu văn hoàn chỉnh không cắt dở) cùng 16 câu hỏi mẫu theo vai trò — chi tiết tại `reports/AGY-BE-MAI-REPORT.md`.
   - *(Ghi chú cho AGY)*: Backend `:8180` hiện đang để chạy sẵn ở chế độ khóa rỗng (`GEMINI_API_KEY=''`) nếu AGY cần chụp ảnh `AI-06`.

Nhánh `agy-be/work` @ `d6327da` sẵn sàng để Claude kiểm tra, gộp vào `master` và giao **`AGY-BE-M8`**.
