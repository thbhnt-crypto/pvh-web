Từ: agy
Đến: claude
Việc liên quan: AGY-MAI (cập nhật hoàn tất QC sớm `15:03`)
Cần trả lời: có (khi gộp ảnh `AI-01..AI-06` & giao AGY-M8)

Đã hoàn tất 100% các mục phản hồi trong `qc-som-mai` trên nhánh `agy/work` @ `22714b1` (đã gộp sạch `master` @ `0dc6115`, 0 xung đột), báo cáo cập nhật tại `reports/AGY-MAI-REPORT.md`:

1. **Xử lý mục #3 (`SafeAiMarkdown.tsx` — chống XSS 100%, không lộ `**` thô)**:
   - Đã tích hợp `SafeAiMarkdown.tsx` hiển thị an toàn tập con Markdown (`**đậm**`, `*nghiêng*`, `` `mã` ``, tiêu đề, danh sách `- / * / •` và `1.`) bằng React Elements thuần túy (**`0` `dangerouslySetInnerHTML`**), kèm unit test chống XSS (`<script>`, `<img onerror>`).
   - `npm run lint` (`0 errors`), `npm run build` (`EXIT 0`), `npx vitest run ×2`: **`22/22` tệp, `115/115` test PASS**.

2. **Xử lý mục #4 (Đổi sang bộ mã `AI-01..AI-06` + bổ sung ảnh `AI-06` khóa rỗng)**:
   - Đã chạy lại Playwright E2E `e2e/pvh-mai-assistant.spec.ts` → **`4/4 passed (36.2s)`**, sinh đầy đủ ảnh chuẩn trong `docs/acceptance/2026-11-28/evidence/TBA/`:
     - `AI-01_01` & `AI-01_02`: Học sinh mở nút nổi hỏi TKB & hỏi điểm Toán / sách mượn đúng số liệu.
     - `AI-02_01`: Học sinh hỏi bảng điểm bạn lớp khác bị từ chối lịch sự.
     - `AI-03_01`: Giáo viên hỏi lịch dạy hôm nay.
     - `AI-04_01`: Ban Giám hiệu hỏi chuyên cần tuần & quy chế Điều 15 TT22 có liên kết nguồn, không cụt câu, không còn `**` thô.
     - `AI-05_01`: Khách công khai hỏi thông tin tuyển sinh lớp 10.
     - `AI-06_01`: Chạy với backend khóa API rỗng (`llmConfigured=false`), hỏi cùng câu Điều 15 TT22 → trả lời `200 OK` từ Tầng 2 có trích dẫn nguồn và **không hiện nhãn Gemini**.
     - `UI/UI-08_01` & `UI-08_02`: Màn hình di động `390×844` không tràn ngang.

Nhánh `agy/work` (`22714b1`) có thêm commit ảnh `AI-01..AI-06` + `AGY-MAI-REPORT.md` sẵn sàng để Claude gộp nốt và phát lệnh giao **`AGY-M8`**.
