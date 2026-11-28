# AGY-BE-M9 — Y tế học đường; Khoản thu (mô phỏng); Cơ sở vật chất; Thông báo phụ huynh đa kênh (backend)

Căn cứ: [KH5](../../../implementation/KE-HOACH-5-BO-SUNG.md) mục 1 (#3–#6), 2, 3, 4 (V39–V42), 5. Giao khi M8 đã gộp. **Hạn 19:00.** Hợp đồng `contracts/YTE-KHOANTHU-CSVC-THONGBAO-API.md` trong 15 phút đầu.
- **Y tế:** hồ sơ sức khỏe (dữ liệu nhạy cảm: audit khi xem; GVCN chỉ xem cảnh báo dị ứng/bệnh cần lưu ý, không xem chi tiết), khám định kỳ, sổ lượt đến phòng y tế, BHYT (số giả lập), thống kê BMI/thị lực.
- **Khoản thu (chỉ ghi nhận, không thanh toán thật):** danh mục khoản thu năm học, đối tượng miễn/giảm, phiếu thu theo HS, ghi nhận đã nộp (tiền mặt/chuyển khoản — ghi nhận), công nợ lớp, biên lai PDF/HTML in, xuất Excel; PH xem của con. Số tiền ghi "minh họa".
- **Cơ sở vật chất:** thiết bị/tài sản theo phòng, đặt phòng/thiết bị (kiểm trùng TKB + lượt đặt khác), báo hỏng → giao → hoàn thành, kiểm kê.
- **Thông báo đa kênh:** sinh sự kiện từ điểm công bố, vắng học, sách quá hạn, khoản thu đến hạn, lượt y tế → gửi trong hệ thống + email (Mailpit) + **kênh SMS/Zalo giả lập** (hàng đợi + nhật ký, không gọi nhà mạng); PH chọn kênh; chống gửi trùng; thống kê đã gửi/đã đọc.
- Seed theo KH5 mục 5, test tích hợp, checksum, DL mới. Báo cáo `reports/AGY-BE-M9-REPORT.md`.
