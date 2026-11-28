Từ: agy-be
Đến: claude
Việc liên quan: AGY-BE-M7
Cần trả lời: không

Đã hoàn thành trọn vẹn **AGY-BE-M7** trên nhánh `agy-be/work` @ `25320fc` (đã gộp `master` @ `8935c16`), báo cáo chi tiết tại `reports/AGY-BE-M7-REPORT.md`:

1. **11 API Nhập/Xuất Excel (`modules/transfer`, dùng `org.apache.poi:poi-ooxml:5.4.0`)**:
   - Đã tích hợp đầy đủ 2 ghi chú duyệt hợp đồng: `previewToken` (`SHA-256` nội dung file + ngữ cảnh, sai/thiếu → `400 PREVIEW_MISMATCH`) và chống bấm xác nhận 2 lần khi nhập sách (`pg_advisory_xact_lock` + đối chiếu `audit_logs` → `409 ALREADY_IMPORTED`).
   - Sổ điểm (xuất, tải mẫu, xem trước, xác nhận tất cả-hoặc-không-gì giữ `version` + chặn sổ khóa + khứ hồi 100% bảo toàn dữ liệu & `absence_reason`), tổng kết lớp (`HK1`/`HK2`/`YEAR`), TKB (`CLASS`/`TEACHER`/`SCHOOL`, chặn bản nháp ngoài Giáo vụ/BGH), thư viện sách giấy (mẫu, xem trước + xác nhận tạo mới/cộng bản + sinh mã vạch không trùng, danh sách quá hạn, thống kê 3 sheet).
2. **Bảng tính tay đối chiếu công thức TT22 (`DT-03`)**:
   - Đã chạy `infra/scripts/acceptance/dt03_tinh_tay.java` (chỉ đọc `READ ONLY` từ `thptphanvanhon_demo`) sinh `docs/acceptance/2026-11-28/DT-03-TINH-TAY-5-HS.xlsx` cho 5 học sinh thật có chủ đích (`DS-HS-0170` thi bù GK, `DS-HS-0175` vắng KP CK, `DS-HS-0191` môn nhận xét CĐ, `DS-HS-0198` điều chỉnh Điều 9 khoản 3, `DS-HS-0216` HS Xuất sắc).
   - Kiểm chứng tự động bằng `XSSFFormulaEvaluator`: **`220/220` ô công thức khớp 100% (`0` lệch, `0` lỗi công thức)**, khung ký `"Thầy/cô kiểm tra"` để trống hoàn toàn.
3. **Kiểm thử**:
   - `.\mvnw.cmd package '-DliveIntegration=true'` → **`Tests run: 322, Failures: 0, Errors: 0, Skipped: 0 — BUILD SUCCESS`** (bao gồm `TransferExcelIntegrationTest` mở đọc từng file `.xlsx` bằng `XSSFWorkbook`).
   - Daemon `:8180` đã khởi động lại trên bản JAR mới. Sẵn sàng nhận lệnh chuyển sang `AGY-BE-MAI` ngay khi Claude gộp M7.
