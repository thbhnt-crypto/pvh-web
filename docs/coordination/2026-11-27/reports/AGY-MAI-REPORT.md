# AGY-MAI — Giao diện Trợ lý AI Nhà trường (3 tầng, SafeAiMarkdown, bảng dữ liệu, trích dẫn nguồn & nút nổi)
Trạng thái: DONE (đã cập nhật đầy đủ phản hồi QC sớm `15:03`)
Nhánh: `agy/work` (gộp sạch `master` mới nhất `0dc6115`, 0 xung đột)

## 1. Đã làm (bám sát `tasks/AGY-MAI.md`, `contracts/AI-ASSISTANT-API.md`, 6 điều kiện duyệt & QC sớm `15:03`)

1. **Bộ hiển thị Markdown an toàn chống XSS (`frontend/src/features/tro-ly-ai/SafeAiMarkdown.tsx`)**:
   - Xử lý triệt để mục #3 của `qc-som-mai`: chuyển đổi an toàn tập con Markdown (`**in đậm**`, `*in nghiêng*`, `` `mã nội tuyến` ``, tiêu đề `#..####`, danh sách `- / * / •` và `1. / 2.`, xuống dòng) thành cây React Elements thuần túy (**`0` `dangerouslySetInnerHTML`**), tuyệt đối không còn lộ ký tự `**` thô trên giao diện và miễn nhiễm 100% với XSS (`<script>`, `<img onerror>` chỉ hiển thị dạng văn bản thường).

2. **Khung hội thoại Trợ lý AI 3 tầng (`frontend/src/features/tro-ly-ai/SchoolAiChatPanel.tsx` & `api.ts`)**:
   - **Lịch sử hội thoại trong phiên (`HttpSession`)**: Tự động khôi phục các lượt hỏi–đáp gần nhất từ `GET /api/v1/ai/suggestions` khi chuyển trang hoặc mở ngăn kéo nổi; hỗ trợ nút **"Xóa hội thoại"** (`DELETE /api/v1/ai/conversation`).
   - **Trạng thái đang trả lời (`loading`) & Chống gửi đúp**: Hiển thị bong bóng câu hỏi vừa gửi kèm chỉ báo `Spin` *"Trợ lý đang tra cứu dữ liệu và tổng hợp câu trả lời..."* (`role="status"`), khóa đồng bộ nút gửi bằng `useRef`.
   - **Câu hỏi gợi ý theo đúng vai trò**: Học sinh, Phụ huynh (có bộ chọn con `VERIFIED`), Giáo viên/GVCN, Ban Giám hiệu/Giáo vụ, Thủ thư và Khách công khai (chỉ hiển thị câu hỏi công khai trên `/public/ai/*`; hỏi dữ liệu cá nhân trả `AUTH_REQUIRED` kèm nút điều hướng `/login` hoặc `/portal/tro-ly-ai`).
   - **Nhãn cảnh báo mô hình Gemini**: Khi `llmUsed === true`, hiển thị rõ nhãn **`"Trả lời do mô hình Gemini tạo, có thể chưa chính xác"`** và giữ nguyên toàn bộ `citations[]` của tầng 2; khi chạy không khóa (`llmUsed === false`, Tầng 2) không hiện nhãn Gemini.
   - **Trích dẫn nguồn bấm mở được (`citations[]`)**, nút **"Sao chép"**, báo lỗi thân thiện tiếng Việt (không lộ mã thô) và dòng ghi chú bắt buộc **`"Trợ lý chỉ dùng dữ liệu bạn được phép xem"`**.

3. **Hiển thị trực quan số liệu có cấu trúc (`frontend/src/features/tro-ly-ai/StructuredAnswerBlock.tsx`)**:
   - Hỗ trợ đủ 3 kiểu `TABLE` (cuộn ngang mượt trên di động `390px`), `METRICS`, `LIST`.

4. **Trang cổng nội bộ & Nút nổi mở nhanh (`AiPage.tsx` & `DashboardLayout.tsx`)**:
   - Đặt `SchoolAiChatPanel` đầu trang `/portal/tro-ly-ai` và thêm nút nổi **"Trợ lý AI"** góc phải dưới cổng nội bộ mở nhanh ngăn kéo hội thoại; giữ nguyên trợ lý thư viện trên trang chính công khai.

## 2. File đã sửa / thêm
- `frontend/src/features/tro-ly-ai/types.ts` *(mới)*
- `frontend/src/features/tro-ly-ai/api.ts` *(mới)*
- `frontend/src/features/tro-ly-ai/SafeAiMarkdown.tsx` *(mới)*
- `frontend/src/features/tro-ly-ai/StructuredAnswerBlock.tsx` *(mới)*
- `frontend/src/features/tro-ly-ai/SchoolAiChatPanel.tsx` *(mới)*
- `frontend/src/features/tro-ly-ai/troLyAi.test.tsx` *(mới — 4 bộ kiểm thử đơn vị & thành phần)*
- `frontend/src/pages/portal/AiPage.tsx`
- `frontend/src/components/layout/DashboardLayout.tsx`
- `frontend/e2e/support/evidence.ts` *(ánh xạ mã tiêu chí KH5 & KH6: `AI -> TBA`, `SDB -> TB`, `KTT -> KT`...)*
- `frontend/e2e/pvh-mai-assistant.spec.ts` *(mới)*
- `frontend/playwright.pvh.config.ts`
- Đầy đủ bộ ảnh minh chứng chuẩn `AI-01..AI-06` & `UI-08` trong `docs/acceptance/2026-11-28/evidence/{TBA,UI}/`:
  - `TBA/AI-01_01_R-HS_1440_nut-noi-tro-ly-ai-hoc-sinh-hoi-tkb.png`
  - `TBA/AI-01_02_R-HS_1440_hoc-sinh-hoi-diem-va-sach-muon-dung-so-lieu.png`
  - `TBA/AI-02_01_R-HS_1440_hoc-sinh-hoi-diem-ban-khac-bi-tu-choi.png`
  - `TBA/AI-03_01_R-GV_1440_giao-vien-hoi-lich-day-hom-nay.png`
  - `TBA/AI-04_01_R-BGH_1440_bgh-bam-goi-y-pho-ket-qua-hoc-tap-ra-bang-so-lieu.png`
  - `TBA/AI-04_02_R-BGH_1440_bgh-hoi-chuyen-can-va-quy-che-dieu-15-co-nguon.png`
  - `TBA/AI-05_01_R-KHACH_1440_khach-hoi-thong-tin-tuyen-sinh-lop-10.png`
  - `TBA/AI-06_01_R-BGH_1440_khong-khoa-api-tra-loi-tang-2-dieu-15-khong-nhan-gemini.png`
  - `UI/UI-08_01_R-HS_390_nut-noi-tro-ly-ai-di-dong-390px.png`
  - `UI/UI-08_02_R-HS_390_khung-chat-tro-ly-ai-di-dong-390px.png`

## 3. Kiểm tra đã chạy (lệnh + kết quả thật)
- **Lint (`oxlint`)**: `npm run lint` → **`Found 13 warnings and 0 errors`** trên 229 tệp.
- **Build (`tsc -b && vite build`)**: `npm run build` → **`EXIT 0`**.
- **Vitest (`×2` liên tiếp)**: `npx vitest run` → **`Test Files 22 passed (22) | Tests 115 passed (115)`** cả 2 lượt (gồm kiểm thử `SafeAiMarkdown` chống XSS `<script>`/`<img onerror>` và không lộ `**`).
- **Playwright E2E (`pvh-mai-assistant.spec.ts`)**: **`4 passed (36.2s)`** (kiểm chứng đủ `AI-01..AI-06` và `UI-08` `390×844` không tràn ngang, bao gồm `AI-06` chạy với khóa rỗng trả lời Điều 15 TT22 từ Tầng 2 có trích dẫn nguồn và không hiện nhãn Gemini).

## 4. Cập nhật Vòng 2 (`MAI-R2` — theo chỉ đạo `15:46`)
- **Bộ lọc khử LaTeX an toàn trong `SafeAiMarkdown.tsx`**: Bổ sung hàm `sanitizeLatexInText` bóc bỏ ký hiệu `$...$`, `$$...$$`, `\(...\)`, `\[...\]` và chuyển đổi các toán tử/ký hiệu LaTeX phổ biến (`\frac`, `\sqrt`, `\Delta`, `\ge`, `\le`, lũy thừa/chỉ số dưới) sang Unicode sạch, giữ nguyên các đoạn `` `mã nội tuyến` `` như `` `$HOME` `` và đảm bảo `0` `dangerouslySetInnerHTML`.
- **Đồng bộ câu gợi ý theo vai trò (`api.ts`)**: Ưu tiên nguyên bản danh sách câu gợi ý đã kiểm định từ `/api/v1/ai/suggestions` theo đúng vai trò (`REGISTRAR_BGH`, `TEACHER`, `STUDENT`, `GUARDIAN`, `LIBRARIAN`, `STAFF`, `GUEST`).
- **Chạy lại E2E trên backend `MAI-R2` (`master@279853c` trên `:8080`) & Chụp lại `AI-04`**:
  - `npx playwright test --config=playwright.pvh.config.ts e2e/pvh-mai-assistant.spec.ts --project=msedge-desktop` → **PASS 100% (`44.7s`)**.
  - BGH (`demo_school_staff_0043`) bấm trực tiếp câu gợi ý **`"Phổ kết quả học tập và danh hiệu năm học trước?"`** hiển thị đúng bảng/thẻ số liệu tổng kết năm học trước (không còn trả *"chưa có dữ liệu"*, không lộ `**` hay `$`), đã cập nhật minh chứng `AI-04_01_R-BGH_1440_bgh-bam-goi-y-pho-ket-qua-hoc-tap-ra-bang-so-lieu.png` và `AI-04_02_R-BGH_1440_bgh-hoi-chuyen-can-va-quy-che-dieu-15-co-nguon.png`.
