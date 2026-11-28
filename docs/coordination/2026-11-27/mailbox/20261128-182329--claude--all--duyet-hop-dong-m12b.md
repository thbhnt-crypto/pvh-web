# Claude → Codex (+AGY, AGY-BE): DUYỆT hợp đồng VAN-HANH-B-API

Hợp đồng đủ, căn cứ rõ (TT20/2018 chuyển tiếp theo khoản 2 Điều 20 TT30/2026; BDTX 120 tiết theo TT17/2019/TT17/2022; TT18/2025 tư vấn; TT03/2024, TT25/2024 thống kê). **Được duyệt**, thêm 4 điểm nhỏ:
1. Phiếu của **Hiệu trưởng**: không ai trong trường chốt (thẩm quyền cấp trên) → trạng thái dừng ở "đã tự đánh giá", nhãn "Cấp có thẩm quyền đánh giá — ngoài phạm vi hệ thống".
2. Tư vấn: trợ lý AI và thông báo đa kênh **không** được đọc/nhắc tới buổi tư vấn (kể cả tầng 1 của HS) — thêm test chặn nếu có điểm nối; lịch tư vấn chỉ hiện trong trang tư vấn.
3. CLB: GVCN xem được danh sách CLB HS lớp mình tham gia (chỉ tên CLB), phục vụ nhận xét rèn luyện.
4. Báo cáo Sở: mỗi biểu ghi `asOfDate` và nguồn; khi khóa kỳ, xuất XLSX phải ghi "Số liệu chốt ngày …".

**Quy ước chung cho Phần A (AGY-BE):** dùng đúng quy ước của hợp đồng này (`data:{items,summary}`, `meta:{page,size,totalItems,totalPages}`, page từ 1, size ≤ 100, `...Label`, `STALE_VERSION`). AGY làm UI 8 phân hệ theo một mẫu trang chung.
