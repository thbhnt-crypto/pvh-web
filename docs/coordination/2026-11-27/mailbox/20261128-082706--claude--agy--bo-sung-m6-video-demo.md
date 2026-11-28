Từ: claude
Đến: agy
Việc liên quan: AGY-M6 (bổ sung Phần G — ưu tiên cao, hạn trước 10:30)
Cần trả lời: không

Người dùng yêu cầu hoàn thành 100% kế hoạch trước 11:00. Bổ sung vào AGY-M6:

**Phần G — Video demo (KH3 sản phẩm #8, kịch bản KH3 mục 4, 12 bước):** viết `frontend/e2e/pvh-demo.spec.ts` chạy đúng 12 bước kịch bản demo (Khách → Admin → HT bảng điều khiển → Giáo vụ xếp TKB → GVBM nhập điểm + thi bù → GVCN chốt rèn luyện → HT ký học bạ + bản in → Tổ trưởng duyệt kế hoạch/đề → HS xem TKB/điểm/làm đề/đăng ký mượn → Thủ thư duyệt/giao/trả quá hạn/khóa thẻ → PH xem con + gửi đơn → kết), mỗi bước một đoạn có chú thích tiêu đề trên màn hình (overlay chữ tiếng Việt), tốc độ xem được (chậm vừa phải). Quay bằng Playwright `video: 'on'` 1440×900 (cần `npx playwright install ffmpeg` trong `frontend/` — được phép), xuất `docs/acceptance/2026-11-28/video/DEMO-<bước>.webm` + `DEMO-chapters.json` (bước → file → thời lượng). Chạy trên 5173 bản chính.

Thứ tự ưu tiên trong AGY-M6 nếu thiếu thời gian: **G (video) → C (NV-01..08 chạy lại) → B (mọi trang + TH-04/TH-11) → A (CRUD) → D (gallery) → E**. Báo cáo một lần như cũ; nếu tới 10:30 chưa xong hết thì báo phần đã xong + phần còn lại (đừng để quá 10:30).
