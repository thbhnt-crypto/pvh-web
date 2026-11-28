# AGY-MAI — Giao diện Trợ lý AI nhà trường — ƯU TIÊN CAO NHẤT sau M7

Hợp đồng `contracts/AI-ASSISTANT-API.md` (AGY-BE gửi). **Hạn 16:00.** Quyền: `pages/portal/AiPage.tsx`, `features/tro-ly-ai/**` (mới), widget nổi trên cổng nội bộ (`DashboardLayout.tsx` — chỉ thêm nút mở trợ lý), `e2e/**`.
- Khung chat tiếng Việt: lịch sử trong phiên, đang trả lời (loading), **câu hỏi gợi ý theo vai trò** (HS: "Hôm nay em học gì?", "Điểm Toán của em?", "Sách em mượn khi nào hết hạn?"; GV: "Lịch dạy hôm nay", "Lớp chủ nhiệm hôm nay ai vắng?"; BGH: "Tỉ lệ chuyên cần tuần này"…), hiển thị bảng/danh sách khi câu trả lời có số liệu, **trích dẫn nguồn** bấm mở được, nút sao chép, báo lỗi thân thiện (không hiện mã thô).
- Ghi rõ dưới khung: "Trợ lý chỉ dùng dữ liệu bạn được phép xem".
- Nút "Trợ lý AI" nổi ở góc cổng nội bộ mở nhanh khung chat; trên trang chính công khai đã có trợ lý thư viện — giữ nguyên.
- e2e + ảnh `evidence()` bằng `demo_school_*`: HS hỏi TKB/điểm/sách → câu trả lời đúng số liệu; HS hỏi điểm bạn khác → từ chối; GV hỏi lịch dạy; BGH hỏi chuyên cần; khách hỏi tuyển sinh. 390px dùng được. Báo cáo `reports/AGY-MAI-REPORT.md`.
