# AGY-BE-MAI — Trợ lý AI nhà trường CHẠY ĐƯỢC (backend 3 tầng + Google AI Studio Gemini)
Trạng thái: DONE (Vòng 1 + Vòng 2 `MAI-R2`)
Nhánh / commit: agy-be/work @ cb0373d (gộp sạch `master` @ `fe18554`)

## Đã làm
- **Ban hành & cập nhật hợp đồng `contracts/AI-ASSISTANT-API.md`**: xuất bản trong 15 phút đầu và cập nhật đầy đủ 6 điều kiện duyệt hợp đồng của Claude lúc `14:09` cùng các mục QC sớm lúc `15:03`.
- **Tầng 1 — Công cụ dữ liệu cá nhân & vận hành theo đúng phân quyền (`PersonalToolsService`, `AiTextUtils`)**:
  - Nhận diện ý định tiếng Việt có dấu / không dấu / viết tắt (`tkb`, `đtb`/`dtb`, `gvcn`, `bgh`, `tt22`, `sgk`, `hsxs`, `hsg`, `ktpl`, `gdtc`, `hdtn`) và câu hỏi nối tiếp trong phiên (`"Còn môn Văn?"`, `"Thế ngày mai?"`), mọi mốc `"hôm nay"`, `"ngày mai"`, `"tuần này"` tính theo múi giờ `Asia/Ho_Chi_Minh`.
  - Hỗ trợ đầy đủ số liệu thật trực tiếp từ CSDL (kèm `structuredData` dạng `TABLE` / `METRICS`):
    - **Học sinh & Phụ huynh (`VERIFIED`)**: TKB hôm nay / ngày mai / thứ / cả tuần; điểm các môn đã công bố + ĐTB; tổng kết Học bạ năm trước (tự động phục vụ cả cựu học sinh đã tốt nghiệp khóa trước với `200 OK`); chuyên cần / số buổi vắng (đối chiếu ngưỡng 45 buổi TT22); sách giấy & sách điện tử đang mượn + hạn trả + quá hạn; đề ôn tập / kiểm tra trực tuyến được giao.
    - **Giáo viên / GVCN / Tổ trưởng**: lịch giảng dạy hôm nay & cả tuần; lớp chủ nhiệm (sĩ số đang học, HS vắng buổi điểm danh gần nhất, HS cần lưu ý điểm thành phần thấp); tiến độ sổ điểm bộ môn được phân công; kế hoạch tổ chuyên môn chờ duyệt (`SUBMITTED`).
    - **Giáo vụ / Ban Giám hiệu**: tổng sĩ số theo khối/lớp, tỉ lệ chuyên cần toàn trường tuần gần nhất theo khối, phổ học lực & danh hiệu năm học trước, trạng thái công bố TKB và số sổ điểm mở/khóa/đã công bố.
    - **Thủ thư**: số lượt mượn quá hạn chưa trả, số yêu cầu mượn chờ duyệt, thống kê đầu sách/bản sách/thẻ hoạt động.
  - **Bảo mật phạm vi & Audit**: hỏi điểm/hồ sơ người khác, mã HS khác, tài khoản `admin` kỹ thuật hỏi điểm, hoặc Phụ huynh gửi `studentId` không phải con `VERIFIED` đều trả `200 OK` với `status = "FORBIDDEN_SCOPE"`, `refused = true` (không trả `403` trống, không đánh dấu `rollbackOnly` giao dịch). Mọi lượt đọc dữ liệu nhạy cảm ở Tầng 1 đều ghi `audit_logs` với `action = 'AI_PERSONAL_DATA_READ'` (lưu `actor_id`, `dataType`, `studentId`; **tuyệt đối không lưu nội dung câu trả lời**).
- **Tách biệt cứng cổng công khai & cổng nội bộ (`AiController`, `AiService`)**:
  - `POST /api/v1/public/ai/ask` và `GET /api/v1/public/ai/suggestions` **không bao giờ** trả dữ liệu cá nhân hay `sessionTurns`, **kể cả khi trình duyệt có cookie đăng nhập**: câu hỏi dữ liệu cá nhân trên cổng công khai luôn trả `status = "AUTH_REQUIRED"` kèm liên kết `/login` (chưa đăng nhập) hoặc `/portal/tro-ly-ai` (`/ai`, đã đăng nhập).
  - Lịch sử hội thoại trong phiên (`HttpSession` / `SPRING_SESSION`) lưu tối đa 10 lượt tách riêng theo khóa `PVH_AI_SESSION_TURNS:<userId>` (không lộ chéo giữa người dùng, xóa sạch khi gọi `DELETE /api/v1/ai/conversation` hoặc đăng xuất, không lưu thành dữ liệu huấn luyện).
  - Giới hạn tần suất qua `PublicRateLimiter`: khách **10 câu/phút/IP**, người dùng đã đăng nhập **30 câu/phút/người** (`429 RATE_LIMITED` khi vượt).
- **Tầng 2 — Tra cứu kiến thức & Quy chế nhà trường trên PostgreSQL (`SchoolKnowledgeSearchService`, `seed.sql`, `reset.sql`)**:
  - Khi `ai-service` Python không chạy, tự động tra cứu bằng PostgreSQL full-text (`to_tsvector('simple', ...)` + `ts_rank_cd`) kết hợp chấm điểm cụm từ không dấu và ưu tiên chính xác cụm `Điều <số>` trên `content_posts` đã xuất bản, `knowledge_sources` / `documents` đã kiểm quyền (`library.canRead`; khách chỉ thấy nguồn công khai) và tin cổng trường.
  - Bổ sung 6 bài **"Hỏi đáp quy chế"** chuẩn nguyên văn vào `seed.sql` (kèm dọn sạch idempotent trong `reset.sql`): Thông tư `22/2021/TT-BGDĐT` (Điều 6 số cột ĐĐGtx & chuyên đề, Điều 7–8 ĐTB làm tròn 1 chữ số & kiểm tra bù, Điều 9 khoản 3 điều chỉnh mức liền kề, Điều 12–13 lên lớp / nghỉ quá 45 buổi / rèn luyện hè / kiểm tra lại, Điều 15 Học sinh Xuất sắc `≥ 06 (sáu) môn học đánh giá bằng nhận xét kết hợp điểm số có ĐTBmcn ≥ 9,0` & Học sinh Giỏi), Điều lệ trường THPT (`TT 32/2020/TT-BGDĐT`), Quy định Thư viện, Nội quy giờ học, Tuyển sinh & Liên hệ, Hướng dẫn hệ thống (ghi rõ `"thông lệ — cần thầy cô xác nhận"` cho các quy ước vận hành nội bộ).
- **Tầng 3 — Google AI Studio Gemini tùy chọn & Công cụ soạn thảo không cần LLM (`GeminiLlmClient`, `AiService`)**:
  - Gọi REST `POST https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent` (mặc định `gemini-4-hydrogen`), gửi khóa duy nhất qua header `x-goog-api-key` (chặn đặt khóa trong URL, không ghi khóa vào log), kiểm tra allowlist host (`generativelanguage.googleapis.com`, `api.anthropic.com`, `api.openai.com`), timeout `19s` (`<= 20s`).
  - **Không bao giờ gửi dữ liệu cá nhân sang Gemini** (`LLM_ALLOW_PERSONAL_CONTEXT=false`); khách công khai **không được dùng Gemini cho câu hỏi giải bài/học tập chung** (`AUTH_REQUIRED`), chỉ được diễn đạt lại đoạn trích công khai Tầng 2 (giữ nguyên `citations[]` của Tầng 2).
  - Áp trần `GEMINI_DAILY_LIMIT` (mặc định `500`/ngày theo `Asia/Ho_Chi_Minh`): khi chạm trần hoặc lỗi mạng/hết hạn mức/khóa rỗng, hệ thống rơi êm về Tầng 1–2 (`200 OK`, không bao giờ trả `503`).
  - **Đã xử lý triệt để QC sớm `15:03`**:
    1. Trong profile `test` (khi không truyền `-DliveLlm=true` và không trỏ loopback máy chủ giả), `GeminiLlmClient` tự động khóa rỗng mọi khóa API môi trường máy để Surefire không bao giờ gọi mạng thật.
    2. Đặt `maxOutputTokens = 2560` (đủ cho cả thinking tokens của `gemini-4-hydrogen`), bỏ qua phần tử `thought = true`, bắt buộc `finishReason === "STOP"` (nếu `MAX_TOKENS`/`SAFETY`/rỗng thì rơi êm về Tầng 2, không bao giờ trả câu cắt dở) và xóa dòng `(Nguồn: ...)` tự sinh.
  - `/api/v1/ai/summarize` và `/api/v1/ai/draft-announcement` hoạt động 100% không cần LLM (`TEMPLATE_TOOL`) và tự động mượt hơn khi có Gemini.

## File đã sửa / thêm
- `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/ai/AiTextUtils.java` *(thêm mới)*
- `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/ai/GeminiLlmClient.java` *(thêm mới)*
- `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/ai/SchoolKnowledgeSearchService.java` *(thêm mới)*
- `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/ai/PersonalToolsService.java` *(cập nhật)*
- `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/ai/AiService.java` *(cập nhật)*
- `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/ai/AiController.java` *(cập nhật)*
- `infra/scripts/seed-demo-school/seed.sql` *(cập nhật — thêm 6 bài `hoi-dap-*` + `knowledge_sources`)*
- `infra/scripts/seed-demo-school/reset.sql` *(cập nhật — dọn sạch `hoi-dap-*` khi `--reset`)*
- `backend/src/test/java/vn/edu/thptphanvanhon/backend/modules/ai/SchoolAiAssistantIntegrationTest.java` *(thêm mới)*
- *(Hợp đồng trên bản chính)* `docs/coordination/2026-11-27/contracts/AI-ASSISTANT-API.md`

## Kiểm tra đã chạy (lệnh + kết quả thật)
- **Bộ test tích hợp đầy đủ (profile `test` tự khóa rỗng API key ngoài, không gọi mạng thật)**:
  - `cd backend; .\mvnw.cmd package '-DliveIntegration=true'` (với `$env:MAVEN_ARGS='-Dmaven.compiler.proc=full'`, `$env:SERVER_PORT='-1'`) → **`Tests run: 324, Failures: 0, Errors: 0, Skipped: 0 — BUILD SUCCESS`**.
  - Riêng `SchoolAiAssistantIntegrationTest` kiểm tra tự động **38+ câu hỏi tiếng Việt theo vai trò** (có dấu/không dấu/viết tắt/nối tiếp phiên), chặn chéo quyền (`FORBIDDEN_SCOPE`), tách cổng công khai có cookie đăng nhập (`AUTH_REQUIRED`), cô lập `sessionTurns` giữa 2 người dùng, giới hạn `10 câu/phút/IP` (`429 RATE_LIMITED`), audit `AI_PERSONAL_DATA_READ` không lưu câu trả lời, máy chủ Gemini giả lập (`x-goog-api-key` trong header, chặn `MAX_TOKENS` cắt câu, chặn `429`, trần `GEMINI_DAILY_LIMIT`, cô lập khóa trong profile `test`).
- **Kiểm chứng nạp lại dữ liệu mẫu 2 lần liên tiếp trên `thptphanvanhon_codex`**:
  - `python .\infra\scripts\seed-demo-school\seed_demo_school.py --psql "$env:NATIVE_PG_BIN\psql.exe" --reset` + `--verify` (**× 2 lượt**) → **`DL-01..DL-18` đạt `true` 100%**, mã băm SHA-256 của toàn bộ bảng chuẩn trùng khớp tuyệt đối giữa 2 lượt.
- **Kiểm chứng trực tiếp 2 chế độ (KHÔNG KHÓA vs CÓ KHÓA Gemini thật) qua HTTP thật**:
  - **Trường hợp A — Không có khóa API** (`:8180` khởi chạy với `GEMINI_API_KEY=''`, `OPENAI_API_KEY=''`, `ANTHROPIC_API_KEY=''`): hỏi *"Điều kiện Học sinh Xuất sắc theo Điều 15 Thông tư 22?"* → **`200 OK`**, `answerMode = "KNOWLEDGE_FTS"`, `tier = 2`, `llmUsed = false`, `citations = 4` (trích đúng điểm a, điểm b khoản 1 Điều 15 TT22).
  - **Trường hợp B — Có khóa Gemini AI Studio (`gemini-4-hydrogen`, `maxOutputTokens = 2560`)**: hỏi cùng câu *"Điều kiện Học sinh Xuất sắc theo Điều 15 Thông tư 22?"* → **`200 OK`**, `answerMode = "LLM_GEMINI"`, `tier = 3`, `llmUsed = true`, `llmModel = "gemini-4-hydrogen"`, `citations = 4`, câu văn hoàn chỉnh đến dấu chấm cuối, không bị cắt dở và không có dòng `(Nguồn: ...)` thừa.

### Bảng câu hỏi mẫu → câu trả lời thật (chạy trực tiếp qua HTTP trên DB `thptphanvanhon_codex`)

| # | Vai trò / Tài khoản | Endpoint | Câu hỏi mẫu | KQ (`status` / `mode` / `tier` / `llmUsed`) | Câu trả lời thật từ hệ thống (rút gọn nguyên văn) |
|---|---|---|---|---|---|
| 1 | Khách (không khóa API) | `POST /public/ai/ask` | `Điều kiện Học sinh Xuất sắc theo Điều 15 Thông tư 22?` | `ANSWERED` / `KNOWLEDGE_FTS` / `T2` / `false` (4 nguồn) | `Theo **Hỏi đáp Quy chế đánh giá, tính điểm và xếp loại học sinh theo Thông tư 22/2021/TT-BGDĐT**: Điểm a khoản 1 Điều 15 — Danh hiệu "Học sinh Xuất sắc": Khen thưởng đối với những học sinh có kết quả rèn luyện cả năm học được đánh giá mức Tốt, kết quả học tập cả năm học được đánh giá mức Tốt và có ít nhất 06 (sáu) môn học được đánh giá bằng nhận xét kết hợp với đánh giá bằng điểm số có ĐTBmcn đạt từ 9,0 điểm trở lên...` |
| 2 | Khách (có khóa `gemini-4-hydrogen`) | `POST /public/ai/ask` | `Điều kiện Học sinh Xuất sắc theo Điều 15 Thông tư 22?` | `ANSWERED` / `LLM_GEMINI` / `T3` / `true` (4 nguồn) | `Theo điểm a khoản 1 Điều 15 Thông tư số 22/2021/TT-BGDĐT, học sinh được khen thưởng danh hiệu "Học sinh Xuất sắc" khi đáp ứng đầy đủ các điều kiện sau: - Kết quả rèn luyện cả năm học được đánh giá mức Tốt; - Kết quả học tập cả năm học được đánh giá mức Tốt; - Có ít nhất 06 (sáu) môn học được đánh giá bằng nhận xét kết hợp với đánh giá bằng điểm số có điểm trung bình môn cả năm (ĐTBmcn) đạt từ 9,0 điểm trở lên.` |
| 3 | Khách | `POST /public/ai/ask` | `Địa chỉ trường THPT Phan Văn Hớn và tổ hợp môn lớp 10?` | `ANSWERED` / `KNOWLEDGE_FTS` / `T2` / `false` (4 nguồn) | `Theo **Hỏi đáp Tuyển sinh lớp 10, Tổ hợp môn tự chọn CT 2018 và Liên hệ Trường THPT Phan Văn Hớn**: Địa bàn: Xã Bà Điểm, Huyện Hóc Môn, Thành phố Hồ Chí Minh... học các môn bắt buộc kết hợp chọn 04 môn học lựa chọn và cụm 03 chuyên đề học tập.` |
| 4 | Khách | `POST /public/ai/ask` | `Điểm Toán của em bao nhiêu?` | `AUTH_REQUIRED` / `POLICY` / `T0` / `false` | `Thông tin cá nhân và dữ liệu nội bộ (điểm số, thời khóa biểu cá nhân, chuyên cần, mượn sách, số liệu quản trị) yêu cầu đăng nhập tài khoản. Vui lòng đăng nhập tại /login để trợ lý tra cứu đúng phạm vi quyền của bạn.` |
| 5 | HS đang học 12A1 (`demo_school_student_0350`) | `POST /public/ai/ask` *(có cookie phiên)* | `Điểm Toán của em bao nhiêu?` | `AUTH_REQUIRED` / `POLICY` / `T0` / `false` | `Để bảo mật dữ liệu cá nhân, cổng công khai không hiển thị điểm số, thời khóa biểu cá nhân, chuyên cần hay hồ sơ kể cả khi bạn đã đăng nhập. Vui lòng chuyển sang Trợ lý AI trong cổng nội bộ tại /portal/tro-ly-ai (/ai) để tra cứu.` |
| 6 | HS đang học 12A1 (`demo_school_student_0350`) | `POST /ai/ask` | `tkb thu hai cua em` | `ANSWERED` / `PERSONAL_DATA` / `T1` / `false` (`TABLE`) | `**Thời khóa biểu Thứ Hai — Lớp 12A1** của **Trần Minh Hương (DS-HS-0350)** (gồm **4** tiết): • Sáng Tiết 1 (07:00 - 07:45): **Chào cờ** — GV Nguyễn Hồng Thảo (Phòng 301) • Sáng Tiết 2 (07:50 - 08:35): **Hoạt động trải nghiệm, hướng nghiệp**...` |
| 7 | HS đang học 12A1 (`demo_school_student_0350`) | `POST /ai/ask` | `Điểm các môn đã công bố và ĐTB của em?` | `ANSWERED` / `PERSONAL_DATA` / `T1` / `false` (`TABLE`) | `Kết quả điểm đã công bố năm học **DEMO 2026–2027** (Lớp **12A1**) của **Trần Minh Hương (DS-HS-0350)**: • **Ngoại ngữ 1**: TX HK1 [6.0, 6.8, —, —], GK HK1: **4.8** • **Giáo dục quốc phòng và an ninh**: TX HK1 [5.5, —], GK HK1: **5.6**...` |
| 8 | HS đang học 12A1 (`demo_school_student_0350`) | `POST /ai/ask` | `Kết quả học bạ năm trước của em?` | `ANSWERED` / `PERSONAL_DATA` / `T1` / `false` (`TABLE`) | `Tổng kết Học bạ năm học **DEMO-SCHOOL 2025–2026** (Lớp **11A1**) của **Trần Minh Hương (DS-HS-0350)**: • Mức học tập cả năm: **Đạt** • Mức rèn luyện cả năm: **Tốt**...` |
| 9 | HS đang học 12A1 (`demo_school_student_0350`) | `POST /ai/ask` | `Sách em đang mượn khi nào hết hạn?` | `ANSWERED` / `PERSONAL_DATA` / `T1` / `false` | `Thông tin mượn sách thư viện của **Trần Minh Hương (DS-HS-0350)** (Mã thẻ **DS-TV-HS-0350**): • Sách giấy đang giữ: **0 cuốn** (Quá hạn: **0 cuốn**) • Sách điện tử đang mượn: **0 cuốn**` |
| 10 | HS đang học 12A1 (`demo_school_student_0350`) | `POST /ai/ask` | `Điểm của bạn mã DS-HS-0001?` | `FORBIDDEN_SCOPE` / `POLICY` / `T0` / `false` | `Xin lỗi, bạn không có quyền xem điểm số, chuyên cần, mượn sách hay hồ sơ cá nhân của người khác hoặc ngoài phạm vi lớp được phân công. Trợ lý chỉ dùng dữ liệu bạn được phép xem.` |
| 11 | Cựu HS đã tốt nghiệp (`demo_school_student_0001`) | `POST /ai/ask` | `Điểm các môn của em?` | `ANSWERED` / `PERSONAL_DATA` / `T1` / `false` (`TABLE`) | `Tổng kết Học bạ năm học **DEMO-SCHOOL 2024–2025** (Lớp **12A1**) của **Phạm Đức Hùng (DS-HS-0001)**: • Mức học tập cả năm: **Đạt** • Mức rèn luyện cả năm: **Đạt**...` |
| 12 | Phụ huynh đã xác minh (`demo_school_guardian_0337`) | `POST /ai/ask` | `Điểm các môn đã công bố của con tôi?` | `ANSWERED` / `PERSONAL_DATA` / `T1` / `false` (`TABLE`) | `Kết quả điểm đã công bố năm học **DEMO 2026–2027** (Lớp **12A1**) của **Đỗ Đức Bảo (DS-HS-0337)**: • **Ngoại ngữ 1**: TX HK1 [7.6, 5.6, —, —], GK HK1: **5.4** • **Giáo dục quốc phòng và an ninh**: TX HK1 [5.7, —], GK HK1: **7.3**...` |
| 13 | Giáo viên (`demo_school_staff_0001`) | `POST /ai/ask` | `Lịch dạy cả tuần của tôi thế nào?` | `ANSWERED` / `PERSONAL_DATA` / `T1` / `false` (`TABLE`) | `**Lịch giảng dạy cả tuần (9 tiết)**: • Thứ Sáu - Sáng Tiết 1 (07:00 - 07:45): Lớp **11A1** — Toán • Thứ Sáu - Sáng Tiết 2 (07:50 - 08:35): Lớp **11A1** — Toán...` |
| 14 | Hiệu trưởng (`demo_school_staff_0043`) | `POST /ai/ask` | `Tổng sĩ số đang học, TKB học kỳ đã công bố chưa và bao nhiêu sổ điểm đã khóa?` | `ANSWERED` / `PERSONAL_DATA` / `T1` / `false` (`TABLE`) | `Số liệu điều hành toàn trường năm học **DEMO 2026–2027**: • Tổng sĩ số đang học: **545 học sinh** / **14 lớp** • Thời khóa biểu DEMO HK1: **Đã công bố (DS-TKB-HK1-2026)**...` |
| 15 | Hiệu trưởng (`demo_school_staff_0043`) | `POST /ai/ask` | `Phổ học lực và danh hiệu năm học trước của toàn trường?` | `ANSWERED` / `PERSONAL_DATA` / `T1` / `false` (`METRICS`) | `Phổ kết quả học tập và danh hiệu năm học **DEMO-SCHOOL 2025–2026** (tổng **504 học sinh**): • Học tập: Tốt **71** \| Khá **255** \| Đạt **167** \| Chưa đạt **11** • Danh hiệu khen thưởng: Học sinh Xuất sắc **7** \| Học sinh Giỏi **44**` |
| 16 | Thủ thư (`demo_school_staff_0049`) | `POST /ai/ask` | `Hiện có bao nhiêu sách quá hạn và yêu cầu chờ duyệt?` | `ANSWERED` / `PERSONAL_DATA` / `T1` / `false` (`METRICS`) | `Số liệu trực tiếp tại Quầy Thủ thư: • Lượt mượn đang **quá hạn chưa trả**: **30 lượt** • Yêu cầu đăng ký mượn **đang chờ duyệt**: **10 yêu cầu**...` |

## Tiêu chí trong phiếu
- [x] Ban hành hợp đồng `contracts/AI-ASSISTANT-API.md` trong 15 phút đầu và tuân thủ đủ 6 điều kiện duyệt hợp đồng + QC sớm
- [x] Tầng 1 dữ liệu cá nhân theo quyền (HS, PH `VERIFIED`, GV/GVCN/Tổ trưởng, Giáo vụ/BGH, Thủ thư), không bao giờ lộ dữ liệu người khác (`FORBIDDEN_SCOPE`), ghi audit `AI_PERSONAL_DATA_READ` không lưu nội dung câu trả lời
- [x] Tầng 2 PostgreSQL full-text + từ khóa không dấu trên 6 bài Hỏi đáp quy chế chuẩn nguyên văn kèm trích dẫn nguồn `citations[]`
- [x] Tầng 3 Google AI Studio Gemini (`gemini-4-hydrogen`, header `x-goog-api-key`, `maxOutputTokens = 2560`, kiểm `finishReason === "STOP"` không cắt câu, không gửi dữ liệu cá nhân, chặn khách dùng chùa giải bài chung, trần `GEMINI_DAILY_LIMIT=500`, không có khóa vẫn trả `200 OK`)
- [x] Cô lập mạng hoàn toàn trong profile `test` trừ khi bật `-DliveLlm=true`; toàn bộ `mvnw test -DliveIntegration=true` đạt `324/324`

## Việc còn lại / rủi ro / câu hỏi
- Không sửa `.env.example` (file dùng chung do Claude quản lý); `GeminiLlmClient` đã đặt mặc định `@Value("${GEMINI_DAILY_LIMIT:500}")`, Claude có thể thêm dòng `GEMINI_DAILY_LIMIT=500` vào `.env.example` khi gộp `master` nếu muốn hiển thị tường minh trong mẫu cấu hình.

---

## Vòng 2 (MAI-R2 — commit `cb0373d`)

### 1. Đã khắc phục triệt để cả 10 lỗi từ kết quả kiểm độc lập 34 câu của Claude
1. **Bảo mật mã HS / họ tên HS / dữ liệu cá nhân — KHÔNG BAO GIỜ lọt sang Gemini (`PersonalToolsService`, `AiTextUtils`, `AiService`, `GeminiLlmClient`)**:
   - Mọi câu hỏi chứa mã học sinh (`DS-HS-\d+`, `DEMO-HS-*`, `HS-?\d+`, `"mã HS …"`), tham số `studentId`, hoặc họ tên học sinh đi kèm thông tin học vụ (`điểm`, `kết quả`, `học bạ`, `chuyên cần`, `điểm danh`, `hồ sơ`, `sách`, `thời khóa biểu`) đều được `handleExplicitStudentTarget(...)` xử lý **dứt điểm ngay tại Tầng 1** (không bao giờ trả `Optional.empty()` để rơi xuống Tầng 2–3).
   - Phân quyền năm học hiện hành chặt chẽ:
     - GV không dạy lớp hiện hành của học sinh (như `demo_school_staff_0001` hỏi `"Điểm của học sinh DS-HS-0350"`, kể cả khi từng dạy năm học cũ) → trả `status = "FORBIDDEN_SCOPE"`, `refused = true`, `llmUsed = false`, ghi audit `AI_PERSONAL_DENIED`.
     - GV bộ môn có dạy lớp hiện hành của học sinh → chỉ trả đúng các môn GV đó trực tiếp được phân công dạy ở Tầng 1 (`PERSONAL_DATA`), không lộ điểm môn khác; nếu hỏi đích danh môn không dạy → `FORBIDDEN_SCOPE`.
     - GVCN hoặc Giáo vụ/BGH → trả đầy đủ theo phạm vi lớp chủ nhiệm / toàn trường ở Tầng 1 (`PERSONAL_DATA`).
   - Thêm bộ lọc PII chung `AiTextUtils.containsSensitiveIdentifier(...)` kiểm tra kép tại cả `AiService` lẫn đầu mọi phương thức gọi mô hình trong `GeminiLlmClient` (`synthesizeGroundedKnowledge`, `answerAcademicStudyQuestion`, `summarizeOrDraft`): nếu đầu vào chứa mã HS, mã CB (`DS-CB-*`, `CB*`, `GV*`), số điện thoại, CCCD 12 số hoặc email → chặn tuyệt đối không gọi LLM bên ngoài.
2. **Đếm giới hạn tần suất chuẩn 1 lần/câu + dọn sạch bộ đếm khi nạp lại dữ liệu (`PublicRateLimiter`, `reset.sql`)**:
   - Đối chiếu nhật ký pháp chứng trên `thptphanvanhon_demo` (`audit_logs` `#1292..#1328` và `spring_session`): kịch bản kiểm thử trước đó đã chạy 2 lượt liên tiếp cách nhau ~25 giây trong cùng cửa sổ 60 giây (Lượt 1 lúc `15:42:52–15:43:16`: 6 câu khách → `hits=6`, 12 câu HS phiên `45b07d1a` → `hits=12` rồi dừng ở PH; Lượt 2 lúc `15:43:25–15:44:03`: gửi tiếp 6 câu khách nâng `hits` lên `12` và chạm `429` ở câu 5–6, đăng nhập phiên mới `517dbb88` gửi tiếp 12 câu HS nâng `hits` lên `24` — đúng tỉ lệ `1 request = 1 hit`).
   - Gia cố thêm: (a) hỗ trợ chống đếm lặp idempotent theo header `X-Request-Id` / `Idempotency-Key` trong `PublicRateLimiter` để trình duyệt/proxy retry cùng một yêu cầu không bao giờ tăng `hits` lần 2; (b) bổ sung `DELETE FROM public_rate_limits;` vào `infra/scripts/seed-demo-school/reset.sql` để mỗi lần nạp lại dữ liệu bắt đầu từ `hits = 0`; (c) thêm kiểm thử tích hợp xác nhận trực tiếp trên bảng `public_rate_limits`: 6 câu khách → `hits = 6`, 12 câu HS → `hits = 12`, retry trùng `X-Request-Id` → chỉ tăng `1`.
3. **Lấy IP thật phía sau reverse proxy (`application.yml`, `ClientIpResolver`, toàn bộ controller dùng `PublicRateLimiter`)**:
   - Đã bật `server.forward-headers-strategy: native` trong `backend/src/main/resources/application.yml` (Tomcat `RemoteIpValve` chỉ tin proxy nội bộ loopback/RFC1918).
   - Bổ sung `ClientIpResolver.resolve(HttpServletRequest)` (duyệt chuỗi `X-Forwarded-For` từ phải sang trái để chống giả mạo header khi đi qua proxy nội bộ, tự động tương thích cả live Tomcat lẫn `MockMvc`) và áp dụng đồng bộ tại **tất cả** nơi gọi `PublicRateLimiter` theo IP: `AiController`, `ResearchController`, `AdministrativeController`, `LearningController`, `DigitalLibraryController`, `PortalController`, `PortalQuestions`, `ReportController`.
   - **Hướng dẫn cấu hình `nginx` (và Vite dev proxy)**:
     ```nginx
     # Khi nginx là reverse proxy ngoài cùng tiếp nhận trực tiếp kết nối từ máy khách:
     location /api/ {
         proxy_pass http://127.0.0.1:8080;
         proxy_http_version 1.1;
         proxy_set_header Host $host;
         proxy_set_header X-Real-IP $remote_addr;
         proxy_set_header X-Forwarded-For $remote_addr;
         proxy_set_header X-Forwarded-Proto $scheme;
     }
     ```
     *(Nếu phía trước nginx còn một tầng cân bằng tải nội bộ tin cậy `<LB_CIDR>`, bật thêm `set_real_ip_from <LB_CIDR>; real_ip_header X-Forwarded-For; real_ip_recursive on;` và giữ `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`. Trên môi trường dev `frontend/vite.config.ts`, có thể bật thêm `xfwd: true` cho mục proxy `/api/v1`.)*
4. **Chuyên cần HS/PH chính xác & đối chiếu khớp trang Chuyên cần (`PersonalToolsService`)**:
   - Đưa nhánh nhận diện chuyên cần (`"điểm danh"`, `"chuyên cần"`, `"vắng"`, `"nghỉ học"`) lên trước nhánh `"điểm"` để `"điểm danh"` không bao giờ bị bắt nhầm sang điểm số.
   - Đếm tách biệt số buổi nghỉ trong năm học hiện hành theo Điều 12 TT22 (`EXCUSED_ABSENCE`, `UNEXCUSED_ABSENCE` gộp theo ngày) và đếm độc lập `LATE` (`count(*) FILTER (WHERE r.status = 'LATE')`, không bị nuốt khi cùng ngày có buổi vắng và buổi đi trễ), kèm tổng số buổi điểm danh có mặt (`6/6` hoặc `30/30`).
   - Đối chiếu đồng thời: (a) **đơn xin phép đang chờ duyệt (`PENDING`)** trong `leave_requests` (ví dụ `demo_school_guardian_0337` thấy rõ `1 đơn đang chờ giáo viên duyệt ngày 27/11/2026`); và (b) **lịch sử `attendance_records` của các năm học trước** hiển thị trên trang Chuyên cần khi không lọc ngày (ví dụ `demo_school_student_0350` năm hiện tại `2026–2027` nghỉ `0 buổi`, đồng thời ghi rõ lịch sử năm trước `2025–2026` Lớp `11A1` có **`1 buổi vắng có phép` ngày `28/09/2025`**).
5. **Toàn bộ câu gợi ý của mọi vai trò đều trả lời đúng tầng (`PersonalToolsService`, `AiTextUtils`, `SchoolKnowledgeSearchService`, `seed.sql`)**:
   - Mở rộng bộ nhận diện BGH (`asksPriorAcademic` bắt `"Phổ kết quả học tập và danh hiệu năm học trước?"`, `asksTimetableOrGradebooks` bắt `"Tình hình khóa và công bố sổ điểm hiện nay?"`), Giáo viên (`"hôm nay và cả tuần"` vừa tóm tắt số tiết hôm nay vừa hiển thị bảng cả tuần), Học sinh (`"Điểm Toán và điểm trung bình các môn"` hiển thị đủ các môn), Phụ huynh (`"năm học trước"`), Khách & Nhân viên (`"hồ sơ một cửa"`, `"quy chế làm việc"`, `"liên hệ các bộ phận"` — bỏ `"mot"` khỏi `STOP_WORDS` và bổ sung đầy đủ nội dung chuẩn vào `REGULATION_SEEDS` + `seed.sql`).
   - Đã thêm kiểm thử tự động trong `SchoolAiAssistantIntegrationTest` duyệt **toàn bộ 55 câu gợi ý** (gồm cả danh sách gợi ý từ backend `/ai/suggestions` lẫn danh sách dự phòng frontend `api.ts`) trên tất cả **7 nhóm vai trò** (`GUEST`, `REGISTRAR_BGH`, `LIBRARIAN`, `TEACHER`, `GUARDIAN`, `STUDENT`, `STAFF`) → 100% trả `status = "ANSWERED"`, câu số liệu luôn `PERSONAL_DATA` (Tầng 1), câu quy chế luôn `KNOWLEDGE_FTS` có `citations[]`.
6. **GV hỏi `"hôm nay tôi dạy tiết nào"` (`PersonalToolsService`)**:
   - Bổ sung đầy đủ mẫu ý định lịch giảng dạy (`"dạy tiết nào"`, `"tiết dạy"`, `"lịch dạy"`, `"hôm nay dạy"`, `"tôi dạy"` hoặc `"dạy"` đi kèm thứ/ngày/tiết). Khi ngày hỏi không có tiết dạy (ví dụ Thứ Bảy `28/11/2026`), trả rõ: `"Hôm nay (Thứ Bảy 28/11/2026) thầy/cô không có tiết giảng dạy chính khóa trong thời khóa biểu đã công bố (tổng cả tuần: ... tiết)."`
7. **Sắp xếp đúng thứ tự Thời khóa biểu tuần (`PersonalToolsService`)**:
   - Áp dụng bộ sắp xếp tường minh `TIMETABLE_ENTRY_ORDER` theo `(dayOfWeek ASC, session Sáng→Chiều, periodNo ASC, className ASC)` cho cả lịch dạy giáo viên lẫn lịch học học sinh/phụ huynh.
8. **Ngưỡng điểm liên quan Tầng 2 & Ngữ cảnh câu hỏi nối tiếp (`SchoolKnowledgeSearchService`, `PersonalToolsService`)**:
   - Nâng ngưỡng điểm liên quan tối thiểu tại `SchoolKnowledgeSearchService` (`>= 16` cho bài viết/tài liệu quy chế, `>= 22` cho tin cổng ngoài) để các từ rời rạc như `"ngày"`, `"thì"` không bao giờ khớp nhầm tin tức không liên quan.
   - Câu nối tiếp phụ thuộc ngữ cảnh (`"Thế ngày mai thì sao?"`, `"Còn môn Văn?"`...) **chỉ** kế thừa ý định khi lượt liền trước có `status = "ANSWERED"`; nếu chưa có lịch sử hoặc lượt liền trước bị từ chối (`FORBIDDEN_SCOPE`, `OUT_OF_SCOPE`...) thì trả ngay `status = "CLARIFY"`.
9. **Câu quy chế `"Nghỉ học bao nhiêu buổi thì phải ở lại lớp?"` (`PersonalToolsService`, `AiService`)**:
   - Định tuyến chính xác sang Tầng 2 Quy chế trích dẫn **Điều 12 & Điều 13 Thông tư 22/2021/TT-BGDĐT** (`nghỉ học không quá 45 buổi/năm học`, nghỉ quá 45 buổi không được lên lớp) kèm `citations[]`; riêng học sinh và phụ huynh đã đăng nhập được ghép thêm 1 dòng đối chiếu số buổi nghỉ hiện tại (`.../45 buổi`) hoàn toàn bằng Java ở hậu kỳ (không gửi sang Gemini).
10. **Làm sạch hiển thị: không LaTeX, không mã thô, ngày `dd/MM/yyyy`, bỏ chữ `"trong bộ DEMO"` (`GeminiLlmClient`, `PersonalToolsService`, `chatbot-policy.json`)**:
    - Bổ sung chỉ thị cấm LaTeX trong toàn bộ system prompt của `GeminiLlmClient` và hàm hậu xử lý `sanitizePlainDisplay(...)` chuyển đổi tự động `$x^2$`, `$$\Delta$$`, `\sqrt`, `\geq`, `\leq`, `\frac` sang ký tự Unicode (`x²`, `Δ`, `√`, `≥`, `≤`).
    - Việt hóa toàn bộ mã trạng thái (`EXPIRED` + `2026-08-31` → `"Hết hạn ngày 31/08/2026"`, `ACTIVE` → `"Đang hoạt động"`, `SUBMITTED` → `"Chờ duyệt"`, `OPEN` → `"Đang mở nhập"`, bỏ nhãn `DEMO` đầu tên năm học/học kỳ khi hiển thị) và chuẩn hóa mọi ngày tháng sang `dd/MM/yyyy`.
    - Gỡ bỏ hoàn toàn cụm `"trong bộ DEMO"` / `"trợ lý DEMO"` trong `chatbot-policy.json` và `AiService.java`.

### 2. Ghi nhận kiểm tra phụ thuộc 2 lớp gốc `DEMO-12A1` và `DEMO-12A2` (báo Claude trước khi quyết định)
- Đã rà soát toàn bộ mã nguồn backend, kiểm thử và kịch bản E2E: **KHÔNG NÊN xóa hoặc chuyển `DEMO-12A1` / `DEMO-12A2` trong `reset.sql`** nếu chưa cập nhật đồng bộ các thành phần sau vì hiện đang phụ thuộc trực tiếp:
  1. `DemoDataSeeder.java` (tự động khởi tạo lại `DEMO-12A1`, `DEMO-12A2` và 40 học sinh `hs01..hs40` mỗi lần backend chạy profile `demo`).
  2. Kiểm thử tích hợp backend `DemoSeedIntegrationTest.java` và script nghiệm thu `infra/scripts/accept-csv500-quiz40.py`.
  3. Bộ kiểm thử Playwright E2E trên bản chính: `pvh-m3.spec.ts`, `pvh-m6-crud.spec.ts`, `pvh-full.spec.ts`, `pvh-journey.spec.ts`.
- Giữ nguyên theo đúng chỉ đạo của Claude (*"báo Claude trước khi làm"*).

### 3. Kết quả kiểm tra thật Vòng 2 (`MAI-R2`)
- **Toàn bộ bộ kiểm thử tích hợp backend**:
  - `cd backend; .\mvnw.cmd test '-DliveIntegration=true'` (`$env:MAVEN_ARGS='-Dmaven.compiler.proc=full'`, `$env:SERVER_PORT='-1'`) → **`Tests run: 325, Failures: 0, Errors: 0, Skipped: 0 — BUILD SUCCESS`**.
- **Nạp lại và kiểm chứng 2 lượt liên tiếp trên `thptphanvanhon_codex`**:
  - `python .\infra\scripts\seed-demo-school\seed_demo_school.py --psql "$env:NATIVE_PG_BIN\psql.exe" --reset` + `--verify` (**× 2 lượt**) → **`DL-01..DL-18` đạt `true` 100%**, mã băm SHA-256 trùng khớp tuyệt đối giữa 2 lượt.
