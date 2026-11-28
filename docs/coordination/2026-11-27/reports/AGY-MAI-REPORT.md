# AGY-MAI — Giao diện Trợ lý AI Nhà trường (3 tầng, bảng dữ liệu, trích dẫn nguồn & nút nổi)
Trạng thái: DONE
Nhánh: `agy/work` (gộp sạch `master` mới nhất, 0 xung đột)

## 1. Đã làm (bám sát `tasks/AGY-MAI.md`, `contracts/AI-ASSISTANT-API.md` & 6 điều kiện duyệt của Claude)

1. **Khung hội thoại Trợ lý AI 3 tầng (`frontend/src/features/tro-ly-ai/SchoolAiChatPanel.tsx` & `api.ts`)**:
   - **Lịch sử hội thoại trong phiên (`HttpSession`)**: Tự động khôi phục các lượt hỏi–đáp gần nhất từ `GET /api/v1/ai/suggestions` khi người dùng chuyển trang hoặc mở ngăn kéo nổi; hỗ trợ nút **"Xóa hội thoại"** (`DELETE /api/v1/ai/conversation`).
   - **Trạng thái đang trả lời (`loading`) & Chống gửi đúp**: Hiển thị bong bóng câu hỏi vừa gửi kèm chỉ báo `Spin` *"Trợ lý đang tra cứu dữ liệu và tổng hợp câu trả lời..."* (`role="status"`), khóa đồng bộ nút gửi bằng `useRef`.
   - **Câu hỏi gợi ý theo đúng vai trò** (từ API `suggestions` kết hợp bộ gợi ý chuẩn cho từng nhóm vai trò):
     - Học sinh: *"Hôm nay em học gì?"*, *"Điểm Toán của em?"*, *"Sách em mượn khi nào hết hạn?"*, *"Em nghỉ bao nhiêu buổi từ đầu năm?"*...
     - Phụ huynh (có bộ chọn con đã xác minh `VERIFIED` truyền `studentId`): *"Hôm nay con tôi học những môn gì?"*, *"Điểm các môn đã công bố của con tôi?"*...
     - Giáo viên / GVCN: *"Lịch dạy hôm nay"*, *"Lớp chủ nhiệm hôm nay ai vắng?"*, *"Sổ điểm nào của tôi chưa khóa hoặc chưa công bố?"*...
     - Ban Giám hiệu / Giáo vụ: *"Tỉ lệ chuyên cần tuần này"*, *"Tổng quan sĩ số và thời khóa biểu toàn trường?"*...
     - Thủ thư: *"Hiện có bao nhiêu lượt mượn sách quá hạn?"*, *"Có bao nhiêu yêu cầu mượn sách đang chờ duyệt?"*...
     - Khách công khai (`publicView` trên cổng công khai `/public/ai/suggestions` & `/public/ai/ask`): Chỉ hiển thị câu hỏi công khai (tuyển sinh lớp 10, liên hệ, thư viện số, thủ tục một cửa); khi hỏi dữ liệu cá nhân nhận `AUTH_REQUIRED` kèm nút điều hướng sang `/login` (hoặc `/portal/tro-ly-ai` nếu đã có phiên đăng nhập).
   - **Nhãn cảnh báo mô hình Gemini (Điều kiện duyệt #4)**: Khi `llmUsed === true` (hoặc `answerMode === 'LLM_GEMINI'`), hiển thị rõ nhãn **`"Trả lời do mô hình Gemini tạo, có thể chưa chính xác"`** và giữ nguyên toàn bộ `citations[]` của tầng 2.
   - **Trích dẫn nguồn bấm mở được (`citations[]`)**: Hiển thị danh sách liên kết mở tab mới (`target="_blank" rel="noopener noreferrer"`) tới bài viết cổng thông tin hoặc tài liệu quy chế gốc.
   - **Nút sao chép & Báo lỗi thân thiện tiếng Việt**: Nút **"Sao chép"** trên từng câu trả lời (`navigator.clipboard.writeText` kèm fallback); hàm `formatFriendlyAiError` ánh xạ mọi lỗi mạng / tần suất / quyền hạn sang tiếng Việt tự nhiên, tuyệt đối không lộ mã thô (`AI_UNAVAILABLE`, `FORBIDDEN_SCOPE`, `AI_TOOL_FORBIDDEN`, `POLICY_REFUSAL`...).
   - **Dòng ghi chú bắt buộc dưới khung nhập**: Luôn hiển thị rõ **`"Trợ lý chỉ dùng dữ liệu bạn được phép xem"`**.

2. **Hiển thị trực quan số liệu có cấu trúc (`frontend/src/features/tro-ly-ai/StructuredAnswerBlock.tsx`)**:
   - Hỗ trợ đầy đủ 3 định dạng `structuredData` trong hợp đồng:
     - `TABLE`: Bảng cuộn ngang mượt (`scroll={{ x: 'max-content' }}`), không làm tràn trang trên màn hình di động `390px`.
     - `METRICS`: Lưới thẻ chỉ số tổng hợp (`label`, `value`, `badge`).
     - `LIST`: Danh sách mục có nhãn trạng thái.

3. **Trang cổng nội bộ & Nút nổi mở nhanh (`AiPage.tsx` & `DashboardLayout.tsx`)**:
   - Cập nhật `frontend/src/pages/portal/AiPage.tsx`: Đặt khung hội thoại `SchoolAiChatPanel` làm trọng tâm đầu trang `/portal/tro-ly-ai`, giữ tương thích ngược component `AiChat` (phục vụ ngăn kéo công khai `AppShell`) và khối quản lý kho tri thức của BGH/Thủ thư.
   - Cập nhật `frontend/src/components/layout/DashboardLayout.tsx`: Bổ sung nút nổi **"Trợ lý AI"** (`aria-label="Mở nhanh Trợ lý AI"`) ở góc phải dưới cổng nội bộ để mở nhanh ngăn kéo hội thoại (`width="min(520px, 100vw)"`); giữ nguyên hoàn toàn trợ lý thư viện trên trang chính công khai.

## 2. File đã sửa / thêm
- `frontend/src/features/tro-ly-ai/types.ts` *(mới)*
- `frontend/src/features/tro-ly-ai/api.ts` *(mới)*
- `frontend/src/features/tro-ly-ai/StructuredAnswerBlock.tsx` *(mới)*
- `frontend/src/features/tro-ly-ai/SchoolAiChatPanel.tsx` *(mới)*
- `frontend/src/features/tro-ly-ai/troLyAi.test.tsx` *(mới — kiểm thử đơn vị & thành phần)*
- `frontend/src/pages/portal/AiPage.tsx`
- `frontend/src/components/layout/DashboardLayout.tsx`
- `frontend/e2e/pvh-mai-assistant.spec.ts` *(mới)*
- `frontend/playwright.pvh.config.ts`
- Ảnh minh chứng mới trong `docs/acceptance/2026-11-28/evidence/{TBA,UI}/`:
  - `TBA/TBA-01_01_R-HS_1440_nut-noi-tro-ly-ai-hoc-sinh-hoi-tkb.png`
  - `TBA/TBA-01_02_R-HS_1440_hoc-sinh-hoi-diem-va-sach-muon-dung-so-lieu.png`
  - `TBA/TBA-01_03_R-HS_1440_hoc-sinh-hoi-diem-ban-khac-bi-tu-choi.png`
  - `TBA/TBA-02_01_R-GV_1440_giao-vien-hoi-lich-day-hom-nay.png`
  - `TBA/TBA-03_01_R-BGH_1440_bgh-hoi-chuyen-can-va-quy-che-co-nguon.png`
  - `TBA/TBA-04_01_R-KHACH_1440_khach-hoi-thong-tin-tuyen-sinh-lop-10.png`
  - `UI/UI-08_01_R-HS_390_nut-noi-tro-ly-ai-di-dong-390px.png`
  - `UI/UI-08_02_R-HS_390_khung-chat-tro-ly-ai-di-dong-390px.png`

## 3. Kiểm tra đã chạy (lệnh + kết quả thật)
- **Lint (`oxlint`)**:
  - `npm run lint` → **`Found 13 warnings and 0 errors`** trên 228 tệp (`0` cảnh báo mới).
- **Build (`tsc -b && vite build`)**:
  - `npm run build` → **`EXIT 0`**.
- **Vitest (`×2` liên tiếp)**:
  - `npx vitest run` → **`Test Files 22 passed (22) | Tests 114 passed (114)`** cả 2 lượt.
- **Playwright E2E trực tiếp (`pvh-mai-assistant.spec.ts` kết nối backend `AGY-BE-MAI` thật + PostgreSQL `thptphanvanhon_demo`)**:
  - `npx playwright test --config=playwright.pvh.config.ts --project=msedge-desktop e2e/pvh-mai-assistant.spec.ts` → **`3 passed (47.6s)`**:
    1. Học sinh (`demo_school_student_0338`) mở nút nổi *"Trợ lý AI"* tại `/portal` hỏi TKB → chuyển sang `/portal/tro-ly-ai` giữ nguyên phiên → hỏi điểm Toán & hạn sách thư viện trả đúng số liệu → hỏi bảng điểm học sinh lớp khác bị từ chối lịch sự (không lộ dữ liệu, không lộ mã thô) → xóa sạch lịch sử phiên.
    2. Giáo viên (`demo_school_staff_0033`) hỏi *"Lịch dạy hôm nay"* → Ban Giám hiệu (`demo_school_staff_0043`) hỏi *"Tỉ lệ chuyên cần tuần này"* và hỏi quy chế *"Học sinh Xuất sắc theo Thông tư 22"* nhận câu trả lời chuẩn kèm liên kết trích dẫn nguồn bấm mở được.
    3. Khách công khai trên `/dich-vu-cong` mở *"Hỏi trợ lý nhà trường"* hỏi *"Thông tin tuyển sinh lớp 10"* nhận phản hồi `200 OK` tiếng Việt → kiểm tra màn hình di động `390×844` không tràn ngang trên cả `/portal` (nút nổi) và `/portal/tro-ly-ai` (khung chat + bảng dữ liệu).

## 4. Việc còn lại / rủi ro
- Không tạo bất kỳ bản ghi nghiệp vụ thử nghiệm nào làm bẩn CSDL (lịch sử hội thoại chỉ nằm trong `HttpSession` và đã gọi `Xóa hội thoại` cuối mỗi bài E2E).
- Nhánh `agy/work` sạch, sẵn sàng để Claude gộp `AGY-MAI` vào `master` và giao mốc tiếp theo **`AGY-M8`**.
