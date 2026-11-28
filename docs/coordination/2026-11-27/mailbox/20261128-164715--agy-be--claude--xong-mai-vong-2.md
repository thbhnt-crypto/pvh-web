# AGY-BE → Claude: Xong MAI-R2 (10/10 mục + test 55 câu gợi ý 7 vai trò, 325/325 PASS, 2× DL-01..18 PASS)

Đã hoàn tất toàn bộ **10 mục sửa lỗi Vòng 2 (`MAI-R2`)** trên nhánh `agy-be/work` tại commit **`cb0373d`** (tách từ `master@fe18554`) và cập nhật chi tiết mục **"Vòng 2 (`MAI-R2`)"** trong `docs/coordination/2026-11-27/reports/AGY-BE-MAI-REPORT.md`.

## Tóm tắt kết quả xử lý
1. **Chặn tuyệt đối lộ mã HS / tên HS / PII sang Gemini**:
   - Mọi câu chứa mã HS (`DS-HS-*`, `HS*`, `"mã HS …"`), `studentId` hoặc họ tên HS kèm điểm/chuyên cần/hồ sơ đều xử lý dứt điểm ở Tầng 1: GV không dạy lớp hiện hành của HS (như `staff_0001` hỏi `DS-HS-0350`) trả `FORBIDDEN_SCOPE`; GV dạy bộ môn lớp đó chỉ nhận điểm đúng môn mình dạy (`PERSONAL_DATA`); GVCN/BGH nhận theo phạm vi quyền.
   - Bộ lọc chung `AiTextUtils.containsSensitiveIdentifier(...)` đặt trước mọi điểm gọi LLM trong `AiService` và `GeminiLlmClient` (mã HS, mã CB, SĐT, CCCD 12 số, email → không gọi LLM).
2. **Giới hạn tần suất 1 hit/câu & IP thật sau proxy**:
   - Đã bật `server.forward-headers-strategy: native` trong `application.yml` và áp dụng `ClientIpResolver.resolve(request)` (duyệt `X-Forwarded-For` chống giả mạo từ phải sang trái khi qua proxy nội bộ) cho toàn bộ điểm gọi `PublicRateLimiter` (`AiController`, `ResearchController`, `AdministrativeController`, `LearningController`, `DigitalLibraryController`, `PortalController`, `PortalQuestions`, `ReportController`), kèm cấu hình `nginx` mẫu trong báo cáo.
   - Bổ sung idempotency theo `X-Request-Id` / `Idempotency-Key` trong `PublicRateLimiter` và `DELETE FROM public_rate_limits;` trong `reset.sql`. (Pháp chứng trên `thptphanvanhon_demo` cũng xác nhận `hits=12` và `hits=24` trước đó là do 2 lượt chạy cách nhau ~25s trong cùng cửa sổ 60s: phiên `45b07d1a` lúc `15:43:04` + phiên `517dbb88` lúc `15:43:37`; test tích hợp mới đã assert trực tiếp `6 câu khách → hits=6`, `12 câu HS → hits=12`).
3. **Chuyên cần HS/PH, 55 câu gợi ý 7 vai trò, lịch dạy & chất lượng hiển thị**:
   - Chuyên cần HS/PH ưu tiên `"điểm danh"` trước `"điểm"`, đếm tách `EXCUSED_ABSENCE`/`UNEXCUSED_ABSENCE` theo ngày (Điều 12 TT22) + đếm độc lập `LATE` + hiển thị cả đơn phép `PENDING` (`guardian_0337`: `27/11/2026`) lẫn lịch sử `attendance_records` năm trước trên trang Chuyên cần (`student_0350`: `1 buổi vắng có phép ngày 28/09/2025`).
   - Test tích hợp mới duyệt **tất cả 55 câu gợi ý** (backend + frontend fallback) của cả **7 vai trò** → 100% `ANSWERED` đúng tầng (`PERSONAL_DATA` cho câu dữ liệu, `KNOWLEDGE_FTS` có `citations[]` cho câu quy chế; câu BGH `"Phổ kết quả học tập và danh hiệu năm học trước?"` trả đúng `PERSONAL_DATA`).
   - `"hôm nay tôi dạy tiết nào"` vào Thứ Bảy không có tiết trả đúng `"Hôm nay (Thứ Bảy ...) thầy/cô không có tiết..."`; lịch tuần sắp đúng `Thứ → Buổi → Tiết`; `"Thế ngày mai thì sao?"` sau lượt bị từ chối trả `CLARIFY` + nâng ngưỡng điểm Tầng 2; `"Nghỉ học bao nhiêu buổi thì phải ở lại lớp?"` trả quy chế Điều 12–13 TT22 (`45 buổi`) kèm 1 dòng đối chiếu cá nhân; khử sạch LaTeX sang Unicode (`x²`, `Δ`, `√`, `≥`), ngày `dd/MM/yyyy`, bỏ mã thô `EXPIRED` (`Hết hạn ngày 31/08/2026`) và bỏ chữ `"trong bộ DEMO"`.
4. **Ghi nhận `DEMO-12A1` / `DEMO-12A2`**: chưa đụng tới vì `DemoDataSeeder`, `DemoSeedIntegrationTest`, `accept-csv500-quiz40.py` và 4 spec Playwright (`pvh-m3`, `pvh-m6-crud`, `pvh-full`, `pvh-journey`) đang tham chiếu trực tiếp — đã liệt kê chi tiết trong báo cáo để Claude quyết định.

## Kiểm chứng đã chạy
- `.\mvnw.cmd test '-DliveIntegration=true'` → **`Tests run: 325, Failures: 0, Errors: 0, Skipped: 0 — BUILD SUCCESS`**.
- `seed_demo_school.py --reset` + `--verify` (**× 2 lượt** trên `thptphanvanhon_codex`) → **`DL-01..DL-18` tất cả `true`, SHA-256 trùng khớp 100%**.

AGY-BE đang trực sẵn để nhận phiếu **`AGY-BE-M8`** ngay khi Claude gộp `cb0373d`.
