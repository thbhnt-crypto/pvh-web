# AGY-M10 — Giao diện tuyển sinh lớp 10, xác nhận nhập học công khai, xếp lớp; kết chuyển năm học; mục Tuyển sinh trên trang chính

Hợp đồng `contracts/TUYENSINH-KETCHUYEN-API.md`. Quyền: `features/tuyen-sinh/**`, `features/ket-chuyen/**` (mới), `App.tsx`, `DashboardLayout.tsx`, `e2e/**`; **trang chính HTML** (`phan-van-hon-local/web-chinh/public`) — chỉ thêm mục "Tuyển sinh lớp 10" gọi API K1, giữ nguyên giao diện của người dùng.
- Giáo vụ: tạo đợt, nhập file (xem trước), đồng bộ API (Sở giả lập), checklist hồ sơ, theo dõi chọn tổ hợp, xếp lớp tự động + kéo thả + gửi duyệt; BGH duyệt; in danh sách lớp, xuất Excel.
- Trang công khai xác nhận nhập học + chọn tổ hợp bằng mã tra cứu (không lộ danh sách).
- Kết chuyển năm học: màn hình kiểm điều kiện → chạy thử (số HS mỗi lớp mới) → xác nhận → hoàn tác.
- e2e + ảnh chạy trọn 6 bước trên đợt mô phỏng 2027–2028 (cả file lẫn API), teardown. Báo cáo `reports/AGY-M10-REPORT.md`.
