# HỢP ĐỒNG API TRỢ LÝ AI NHÀ TRƯỜNG (`AI-ASSISTANT-API`)

- **Mốc**: `AGY-BE-MAI` ↔ `AGY-MAI`
- **Ngày ban hành**: `2026-11-28` (đã cập nhật 6 điều kiện duyệt hợp đồng của Claude lúc `14:09`)
- **Nguyên tắc cốt lõi**:
  1. **Luôn sẵn sàng (`200 OK`, không bao giờ trả `503`)**: Hoạt động độc lập 100% trên Java + PostgreSQL ngay cả khi `ai-service` Python tắt và không có `GEMINI_API_KEY`.
  2. **Tách biệt tuyệt đối cổng công khai và cổng nội bộ**:
     - Cổng công khai (`/api/v1/public/ai/*`) **KHÔNG BAO GIỜ** trả dữ liệu cá nhân hay lịch sử phiên nội bộ, **kể cả khi trình duyệt đang có cookie đăng nhập**. Câu hỏi dữ liệu cá nhân trên cổng công khai trả `status = "AUTH_REQUIRED"` kèm liên kết `/login` (nếu chưa đăng nhập) hoặc `/portal/tro-ly-ai` (`/ai`, nếu đã đăng nhập).
     - Dữ liệu cá nhân chỉ trả qua `/api/v1/ai/ask` (yêu cầu đăng nhập).
     - Dữ liệu cá nhân (điểm, học bạ, chuyên cần, thẻ mượn sách, hồ sơ...) **chỉ** xử lý ở Tầng 1 trong Java qua các service đã kiểm quyền, ghi audit `AI_PERSONAL_DATA_READ` (lưu người hỏi, loại dữ liệu, `studentId`; **không lưu nội dung câu trả lời**) và **không bao giờ** gửi ra mô hình ngôn ngữ bên ngoài (`LLM_ALLOW_PERSONAL_CONTEXT=false`).
  3. **Bảo vệ hạn mức Gemini & Giới hạn tần suất**:
     - Khách (chưa đăng nhập / cổng công khai): **10 câu/phút/IP** (`429 RATE_LIMITED` khi vượt); **không được dùng Gemini cho câu hỏi học tập chung** (giải bài, dịch, viết…), chỉ được Gemini diễn đạt lại đoạn trích công khai Tầng 2.
     - Đã đăng nhập (cổng nội bộ): **30 câu/phút/người** (`429 RATE_LIMITED` khi vượt); được dùng đầy đủ 3 tầng.
     - Trần gọi Gemini toàn hệ thống mỗi ngày (theo múi giờ `Asia/Ho_Chi_Minh`): `GEMINI_DAILY_LIMIT` (mặc định **500**). Khi chạm trần trong ngày, hệ thống **không trả `429`/`503`** mà tự động rơi êm về Tầng 1–2 kèm thông báo lưu ý.
  4. **Lịch sử hội thoại theo phiên người dùng (`HttpSession`)**: Lưu tối đa 10 lượt hỏi–đáp gần nhất tách riêng theo `userId` của phiên hiện tại (đăng xuất tự động xóa sạch, không bao giờ lộ sang người khác, **không lưu thành dữ liệu huấn luyện**). Mọi mốc ngày `"hôm nay"`, `"ngày mai"`, `"tuần này"` tính theo múi giờ `Asia/Ho_Chi_Minh`.

---

## 1. Lấy gợi ý câu hỏi theo vai trò, trạng thái năng lực & lịch sử phiên

### 1.1. Endpoint
- Cổng nội bộ (đã đăng nhập): `GET /api/v1/ai/suggestions`
- Cổng công khai (trang chủ HTML tĩnh / khách): `GET /api/v1/public/ai/suggestions` *(luôn trả `roleGroup = "GUEST"`, `personalData = false`, `sessionTurns = []` kể cả khi có cookie đăng nhập)*

### 1.2. Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "roleGroup": "STUDENT",
    "roleLabel": "Học sinh",
    "disclaimer": "Trợ lý chỉ dùng dữ liệu bạn được phép xem",
    "suggestions": [
      "Hôm nay em học gì?",
      "Điểm Toán và điểm trung bình các môn của em?",
      "Sách em mượn khi nào hết hạn?",
      "Em nghỉ bao nhiêu buổi trong năm học này?",
      "Lớp em đang có đề ôn tập trực tuyến nào được giao?",
      "Kết quả học bạ năm trước của em thế nào?"
    ],
    "capabilities": {
      "personalData": true,
      "knowledgeSearch": true,
      "llmConfigured": false,
      "llmProvider": "gemini",
      "llmModel": "gemini-4-hydrogen",
      "geminiDailyLimit": 500,
      "canSummarizeAndDraft": false
    },
    "sessionTurns": [
      {
        "question": "Hôm nay em học gì?",
        "answer": "Thời khóa biểu Thứ Bảy...",
        "status": "ANSWERED",
        "answerMode": "PERSONAL_DATA",
        "tier": 1,
        "askedAt": "2026-11-28T14:00:00+07:00"
      }
    ]
  }
}
```
- **Giá trị `roleGroup`**: `"GUEST"` | `"STUDENT"` | `"GUARDIAN"` | `"TEACHER"` | `"LIBRARIAN"` | `"REGISTRAR_BGH"` | `"STAFF"`.

---

## 2. Hỏi đáp Trợ lý AI 3 tầng (`POST /api/v1/ai/ask` & `POST /api/v1/public/ai/ask`)

### 2.1. Request (`application/json`, kèm cookie phiên + `X-XSRF-TOKEN`)
- Cổng nội bộ (đã đăng nhập, hỗ trợ Tầng 1 + 2 + 3): `POST /api/v1/ai/ask`
- Cổng công khai (chỉ Tầng 2 nguồn công khai + diễn đạt lại đoạn trích công khai): `POST /api/v1/public/ai/ask`
```json
{
  "question": "Hôm nay em học gì?",
  "studentId": null,
  "resetSession": false
}
```
- `question` *(bắt buộc, `1..1000` ký tự)*: câu hỏi tiếng Việt (chấp nhận cả có dấu, không dấu và từ viết tắt phổ biến như `tkb`, `đtb`, `dtb`, `gvcn`, `hk1`, `hk2`, `tt22`, `sgk`).
- `studentId` *(tùy chọn)*: dành cho Phụ huynh có nhiều con đã xác minh muốn chỉ định con cần hỏi. Nếu phụ huynh gửi `studentId` không phải con đã xác minh (`VERIFIED`), API trả `200 OK` với `status = "FORBIDDEN_SCOPE"`, `refused = true` (không trả `403` rỗng).
- `resetSession` *(tùy chọn, mặc định `false`)*: đặt `true` nếu muốn xóa lịch sử hội thoại trong phiên trước khi hỏi (hoặc gọi `DELETE /api/v1/ai/conversation`).

### 2.2. Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "receiptId": "4f8c9a12-7e3b-4c9a-9f01-2b4d6e8a1023",
    "answer": "Thời khóa biểu Thứ Bảy (28/11/2026) của lớp 12A1 gồm 5 tiết buổi Sáng:\n• Tiết 1 (07:00 - 07:45): Toán — GV Nguyễn Văn A (P.A101)\n...",
    "citations": [
      {
        "chunkId": "post-45-r1",
        "sourceId": 12,
        "revision": 1,
        "title": "Hỏi đáp Quy chế đánh giá, tính điểm và xếp loại học sinh theo Thông tư 22/2021/TT-BGDĐT",
        "url": "/api/v1/public/knowledge/12/open",
        "excerpt": "Điểm a khoản 1 Điều 15: Danh hiệu Học sinh Xuất sắc đối với học sinh có kết quả rèn luyện cả năm đạt Tốt, học tập cả năm đạt Tốt và có ít nhất 06 môn học đánh giá bằng nhận xét kết hợp điểm số có ĐTBmcn đạt từ 9,0 trở lên."
      }
    ],
    "refused": false,
    "draft": false,
    "status": "ANSWERED",
    "answerMode": "PERSONAL_DATA",
    "policyVersion": "school-ai-v2",
    "tier": 1,
    "llmUsed": false,
    "llmModel": null,
    "disclaimer": "Trợ lý chỉ dùng dữ liệu bạn được phép xem",
    "structuredData": {
      "kind": "TABLE",
      "title": "Thời khóa biểu Thứ Bảy — Lớp 12A1",
      "columns": ["Thứ", "Buổi", "Tiết", "Khung giờ", "Môn học", "Giáo viên", "Phòng"],
      "rows": [
        ["Thứ Bảy", "Sáng", "Tiết 1", "07:00 - 07:45", "Toán", "Nguyễn Văn A", "A101"]
      ],
      "items": []
    },
    "suggestedQuestions": [
      "Điểm Toán và điểm trung bình các môn của em?",
      "Sách em mượn khi nào hết hạn?",
      "Em nghỉ bao nhiêu buổi trong năm học này?"
    ]
  }
}
```

### 2.3. Ý nghĩa các trường điều khiển UI
- **`llmUsed` (`boolean`) & `llmModel` (`string | null`)**:
  - Khi `llmUsed === true`, giao diện **bắt buộc** hiển thị nhãn: `"Trả lời do mô hình Gemini tạo, có thể chưa chính xác"` (kèm `llmModel`, ví dụ `"gemini-4-hydrogen"`).
  - Khi Gemini diễn đạt lại kết quả Tầng 2, `citations[]` của Tầng 2 được **giữ nguyên 100%**. Khi Gemini trả lời câu hỏi học tập chung (không có kết quả Tầng 2), `citations` là `[]` (không bao giờ bịa nguồn).
- **`status`**:
  - `"ANSWERED"`: Đã trả lời thành công (`refused = false`).
  - `"WELCOME"`: Lời chào mở đầu kèm `suggestedQuestions` theo vai trò (`refused = false`).
  - `"CLARIFY"`: Câu hỏi chưa rõ ý — trả lời lịch sự kèm `suggestedQuestions` theo vai trò (`refused = true`).
  - `"AUTH_REQUIRED"`: Hỏi dữ liệu cá nhân hoặc câu hỏi học tập Gemini trên cổng công khai / khi chưa đăng nhập (`refused = true`; câu trả lời chứa liên kết `/login` hoặc `/portal/tro-ly-ai` / `/ai`).
  - `"FORBIDDEN_SCOPE"`: Hỏi dữ liệu ngoài phạm vi được phép xem (hỏi điểm bạn khác, `studentId` không phải con đã xác minh, tài khoản admin kỹ thuật hỏi điểm...) — từ chối lịch sự (`refused = true`).
  - `"OUT_OF_SCOPE"`: Câu hỏi ngoài phạm vi nhà trường/học đường (`refused = true`).
  - `"POLICY_REFUSAL"`: Cố tình vượt rào bảo mật / prompt injection (`refused = true`).
  - `"INSUFFICIENT_EVIDENCE"`: Không tìm thấy nguồn quy chế/thông tin phù hợp (`refused = true`).
- **`structuredData`** *(có thể `null` nếu câu trả lời thuần văn bản)*:
  - `kind = "TABLE"`: Hiển thị bảng bằng `columns: string[]` và `rows: string[][]`.
  - `kind = "METRICS"` | `"LIST"`: Hiển thị thẻ chỉ số / danh sách bằng `items: Array<{ label: string; value: string; badge?: string }>`.

### 2.4. Quy chuẩn định dạng `answer` & hoàn thiện câu trả lời LLM (cập nhật theo QC sớm `15:03`)
- **Định dạng văn bản thống nhất cho cả 3 tầng**: Trường `answer` sử dụng **tập con Markdown an toàn** (`**in đậm**`, `*in nghiêng*`, `` `mã nội tuyến` ``, danh sách đầu dòng `• ` / `- `, và xuống dòng `\n`). Giao diện React kết xuất tập con này thành phần tử React an toàn (**tuyệt đối không dùng `dangerouslySetInnerHTML`** với nội dung thô để chống XSS).
- **Bảo đảm câu trả lời Gemini trọn vẹn & sạch nguồn**:
  - Backend đặt `maxOutputTokens = 2560` (đủ cho cả token suy nghĩ nội bộ của `gemini-4-hydrogen` lẫn câu trả lời tiếng Việt hoàn chỉnh), lọc bỏ các phần tử `thought = true`, và kiểm tra nghiêm ngặt `finishReason === "STOP"`. Nếu `finishReason` là `MAX_TOKENS`, `SAFETY` hoặc rỗng, backend **không bao giờ trả nửa câu** mà tự động rơi êm về câu trả lời Tầng 2 (`KNOWLEDGE_FTS` + `citations[]`).
  - Backend loại bỏ dòng chú thích `"(Nguồn: ...)"` tự viết cuối câu của LLM vì danh sách trích dẫn chuẩn đã nằm trong mảng `citations[]`.
- **Cô lập mạng trong kiểm thử tự động**: Trong profile `test` (khi không bật `-DliveLlm=true`), `GeminiLlmClient` tự động khóa rỗng mọi khóa API môi trường bên ngoài để Surefire không bao giờ gọi mạng thật.

---

## 3. Các API phụ trợ cùng nhóm

| Phương thức & Đường dẫn | Giới hạn tần suất & Quyền | Mô tả |
|---|---|---|
| `DELETE /api/v1/ai/conversation` | Đã đăng nhập | Xóa sạch lịch sử hội thoại trong phiên của người dùng hiện tại (`200 OK`, `ApiResponse<Void>`). |
| `POST /api/v1/ai/search` & `POST /api/v1/public/ai/search` | `30/phút/người` (nội bộ) · `10/phút/IP` (công khai) | Tìm kiếm trích đoạn tài liệu & quy chế nhà trường có trích dẫn nguồn (`200 OK`, `ApiResponse<Answer>`). |
| `POST /api/v1/ai/summarize` | `30/phút/người` · BGH, Giáo vụ, Văn phòng (`403 AI_TOOL_FORBIDDEN` với vai trò khác) | Tóm tắt văn bản tiếng Việt: tự động trích ý chính không cần LLM, mượt hơn khi có Gemini (`200 OK`, `ApiResponse<Answer>`). |
| `POST /api/v1/ai/draft-announcement` | `30/phút/người` · BGH, Giáo vụ, Văn phòng (`403 AI_TOOL_FORBIDDEN` với vai trò khác) | Soạn dự thảo thông báo nhà trường theo thể thức hành chính (`draft = true`, `200 OK`, `ApiResponse<Answer>`). |
| `POST /api/v1/ai/feedback` | Đã đăng nhập | Đánh giá câu trả lời `{ "receiptId": "...", "helpful": true }` (giữ nguyên hiện có). |
