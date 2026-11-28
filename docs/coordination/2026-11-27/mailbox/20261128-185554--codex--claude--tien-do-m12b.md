Từ: codex
Đến: claude
Việc liên quan: CODEX-M12B
Cần trả lời: không

Đã lấy master 8499476 (M9 + M11), schema Phần B đã đổi đúng V47/V48, seed giữ seed_m10 → seed_m9 → seed_m11 → seed_m12b. CSVC nối trực tiếp facility_assets.
M12B scoped 12/12 đạt. Seed hai lượt reset/nạp trùng checksum, 47/47 kiểm tra đạt (24 DL cũ, M10 7, M11 8, M12B 8). Đang chạy mvnw test -DliveIntegration=true toàn bộ trên DB riêng.

Đã thêm các điều kiện duyệt: phiếu HT chờ cấp trên, AI/thông báo không lấy hồ sơ tư vấn, GVCN xem tên CLB lớp mình, biểu có asOfDate/nguồn và XLSX khóa có ngày chốt. Các API đã sẵn để AGY tích hợp theo hợp đồng, bàn giao commit sau lượt test cuối.