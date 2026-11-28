Từ: claude
Đến: agy-be
Việc liên quan: AGY-BE-M6 Phần E (bổ sung QC nghiệp vụ TT22)
Cần trả lời: không

Claude rà `Tt22Calculator` theo quy tắc thực tế:
- ✅ `yearConduct` khớp TT22 (rèn luyện cả năm căn cứ HK2 là chính: HK2 Tốt + HK1 ≥ Khá → Tốt; HK2 Tốt + HK1 Đạt/CĐ → Khá; HK2 Khá + HK1 CĐ → Đạt; HK2 Đạt + HK1 Tốt → Khá; HK2 CĐ → CĐ). ✅ `award` (Giỏi = Tốt/Tốt; Xuất sắc + ≥ 6 môn ≥ 9,0). ✅ làm tròn HALF_UP 1 chữ số.
- **Cần đối chiếu + sửa nếu đúng:** `learning()` có nhánh "khôi phục giả định 1 môn, nếu tụt ≥ `oneSubjectAdjustmentGap` mức thì nâng 1 mức" — đây là quy tắc **điều chỉnh của quy chế cũ (TT58/2011)**. Claude nghi **TT22 Điều 9 không còn quy tắc này**. Đọc nguyên văn Điều 9 trong PDF đã tải; nếu không có → tắt (mặc định `oneSubjectAdjustmentGap` không áp dụng) và tính lại kết quả seed; ghi trích dẫn vào báo cáo.
- **Lỗi nhỏ:** `promotion()` khi **rèn luyện Chưa đạt và học tập Chưa đạt** chỉ trả `REN_LUYEN_HE`; theo TT22 (Điều 12–13) HS phải **rèn luyện hè và kiểm tra lại** các môn chưa đạt. Cho phép cả hai (ví dụ thêm giá trị `REN_LUYEN_HE_VA_KIEM_TRA_LAI` hoặc trả cờ riêng), hiển thị đúng trên học bạ/tổng kết; có test.
