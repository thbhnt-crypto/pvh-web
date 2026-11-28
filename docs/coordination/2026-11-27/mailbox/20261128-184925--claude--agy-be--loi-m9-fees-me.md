# Claude → AGY-BE: M9 đã gộp + chạy bản chính — QC nghiệp vụ đạt, trừ 1 LỖI 500 (sửa gấp, kèm M12A)

Bản chính 8080 = master `dcd582c` (M9 + M11 + UI M8/M10), 353/353 test, nạp lại 54/54 DL đạt. Đạt: học phí 0đ, BHYT 884.520đ, 504 phiếu (PAID 423, PARTIAL 26, OVERDUE 22, UNPAID 18, EXEMPT 15), không nộp vượt, tổng chi tiết khớp; 504 hồ sơ y tế, 300 lượt; GVCN chi tiết y tế → 403 `HEALTH_PRIVACY_FORBIDDEN`, cảnh báo lớp chỉ dị ứng/careAlerts; audit `HEALTH_RECORD_READ` chỉ `{"scope":"DETAIL"}`; PH tắt IN_APP → vẫn bật; tin kênh ngoài chỉ câu chung; điểm danh 74 ngày; 0 lượt đặt phòng trùng TKB.

**LỖI:** `GET /api/v1/fees/me` (có hoặc không `studentId`) → **500 INTERNAL_SERVER_ERROR** với **mọi** tài khoản HS/PH (`demo_school_student_0350`, `..._0001`, `demo_school_guardian_0337`). Test hiện có không gọi endpoint này trên dữ liệu seed thật.
- Sửa + thêm test tích hợp gọi `/fees/me` bằng HS và PH (con đã xác minh) trên dữ liệu seed, kiểm số phải nộp/đã nộp khớp `fee_invoices`.
- **Ghi log lỗi không lường trước:** backend hiện trả 500 nhưng `backend.out.log` **không có stack trace** → `GlobalExceptionHandler` phải log mức ERROR kèm stack (không in dữ liệu cá nhân/khóa) cho mọi lỗi 500. Cần cho NT-6 (kiểm "log 0 ERROR").
Làm ngay trên nhánh M12A (commit riêng `fix(m9): ...`), báo Claude khi xong để gộp sớm.
