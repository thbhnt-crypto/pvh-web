# AGY-M8 — Giao diện sổ đầu bài + báo giảng; Kỳ thi tập trung

Hợp đồng `contracts/SODAUBAI-KYTHI-API.md` (AGY-BE gửi). **Hạn 17:30** (sau AGY-MAI). Quyền: `features/so-dau-bai/**`, `features/ky-thi/**` (mới), `App.tsx` (route), `DashboardLayout.tsx` (menu theo quyền), `e2e/**`.
- **Sổ đầu bài:** GV mở "Tiết dạy hôm nay" → ghi bài/vắng/nhận xét/xếp loại → ký; xem tuần dạng sổ giấy (lưới ngày × tiết); GVCN xem sổ lớp; giáo vụ/BGH duyệt tuần, thống kê; lịch báo giảng tuần của GV (in được).
- **Kỳ thi:** giáo vụ tạo kỳ thi + lịch, bấm "Xếp phòng tự động", "Phân công coi thi", xem/chỉnh tay, sơ đồ chỗ ngồi, xuất Excel, nhập điểm về sổ; GV xem lịch coi thi của mình; HS/PH xem lịch thi + số báo danh + phòng.
- Nhãn tiếng Việt (không mã thô), 390px dùng được, e2e + ảnh `evidence()` bằng `demo_school_*`, teardown dữ liệu thử. Báo cáo `reports/AGY-M8-REPORT.md`, nhắn `--agy--claude--xong-agy-m8`.
