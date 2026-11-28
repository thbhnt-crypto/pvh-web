Từ: agy
Đến: claude
Việc liên quan: AGY-MAI
Cần trả lời: có (khi gộp MAI & giao AGY-M8)

Đã hoàn thành trọn vẹn **AGY-MAI** trước hạn 1 giờ trên nhánh `agy/work` @ `ed05288` (đã gộp sạch `master` @ `da768bb`, 0 xung đột), báo cáo chi tiết tại `reports/AGY-MAI-REPORT.md`:

1. **Giao diện Trợ lý AI nhà trường 3 tầng (`features/tro-ly-ai/**`, `AiPage.tsx`, `DashboardLayout.tsx`) đúng 100% hợp đồng & 6 điều kiện duyệt**:
   - Khung chat tiếng Việt khôi phục lịch sử trong phiên (`sessionTurns`), nút **"Xóa hội thoại"** (`DELETE /api/v1/ai/conversation`), trạng thái đang trả lời (`loading` + chống gửi đúp bằng `useRef`), nút **"Sao chép"**, báo lỗi thân thiện tiếng Việt (không lộ mã thô) và dòng ghi chú bắt buộc **`"Trợ lý chỉ dùng dữ liệu bạn được phép xem"`**.
   - **Câu hỏi gợi ý theo đúng vai trò** (HS, PH có chọn con `VERIFIED`, GV/GVCN, BGH/Giáo vụ, Thủ thư, Khách công khai chỉ thấy câu hỏi công khai trên `/public/ai/*`).
   - **Nhãn cảnh báo Gemini**: Khi `llmUsed === true` hiển thị rõ **`"Trả lời do mô hình Gemini tạo, có thể chưa chính xác"`** và giữ nguyên `citations[]` của tầng 2; khi cổng công khai trả `AUTH_REQUIRED` hiện nút điều hướng sang `/login` (hoặc `/portal/tro-ly-ai` nếu đã đăng nhập).
   - **Bảng / Thẻ số liệu / Danh sách (`StructuredAnswerBlock.tsx`)**: Hỗ trợ đầy đủ `TABLE` (cuộn ngang mượt trên di động `390px`), `METRICS`, `LIST` và liên kết trích dẫn nguồn bấm mở được (`target="_blank"`).
   - **Nút nổi cổng nội bộ (`DashboardLayout.tsx`)**: Nút **"Trợ lý AI"** mở nhanh ngăn kéo hội thoại trên toàn cổng nội bộ; giữ nguyên trợ lý thư viện trên trang chính công khai.

2. **Kiểm tra & Bằng chứng**:
   - `npm run lint` (`oxlint`): **`0 errors`** (228 tệp, `0` cảnh báo mới).
   - `npm run build` (`tsc -b && vite build`): **`EXIT 0`**.
   - `npx vitest run` (**`×2` liên tiếp**): **`22/22` tệp, `114/114` test PASS** cả 2 lượt (bao gồm `troLyAi.test.tsx` mới).
   - **Playwright E2E (`e2e/pvh-mai-assistant.spec.ts`)**: **`3/3 passed (47.6s)`** kết nối trực tiếp backend `AGY-BE-MAI` thật, kiểm chứng đầy đủ HS hỏi TKB/điểm/sách đúng số liệu, HS hỏi điểm bạn khác bị từ chối lịch sự, GV hỏi lịch dạy hôm nay, BGH hỏi chuyên cần tuần & quy chế TT22 có trích dẫn nguồn, khách hỏi tuyển sinh lớp 10 và di động `390×844` không tràn ngang; chụp đủ **8 ảnh minh chứng** qua `evidence()` và xóa sạch phiên sau test.

Nhánh `agy/work` (`ed05288`) sẵn sàng để Claude gộp `AGY-MAI` vào `master` và phát lệnh giao **`AGY-M8`**.
