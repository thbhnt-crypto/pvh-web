# AGY-BE-M7 — Nhập/xuất Excel cho nghiệp vụ trường + bảng tính tay DT-03
Trạng thái: DONE
Nhánh / commit: `agy-be/work` @ `25320fc` (gộp `master` @ `8935c16`)

## Đã làm
- **Lựa chọn thư viện OOXML**: Sử dụng **`org.apache.poi:poi-ooxml:5.4.0`** (phiên bản ổn định tương thích Java 21, hỗ trợ đầy đủ đọc/ghi `.xlsx`, định dạng bảng/in ấn A3 ngang, và `XSSFFormulaEvaluator` để tính & kiểm chứng tự động 100% công thức Excel của bảng tính tay `DT-03`). Không cần tạo bảng CSDL mới (không tốn migration `V36`): bước xem trước → xác nhận gắn chặt bằng mã băm `previewToken` (`SHA-256` nội dung tệp + ngữ cảnh), còn chống bấm đúp/nhập trùng sách giấy dùng khóa giao dịch `pg_advisory_xact_lock(hashtext(previewToken))` kết hợp đối chiếu nhật ký `audit_logs` (`action = 'BOOK_EXCEL_IMPORTED'`, `resource_id = previewToken`).
- **Phần A — Hợp đồng `contracts/IMPORT-EXPORT-API.md`** (hoàn thành lúc `13:10`, cập nhật bổ sung 2 ghi chú duyệt của Claude lúc `13:15`):
  - Đặc tả đầy đủ 11 API nhập/xuất Excel, tên tệp không dấu kèm ngày `YYYYMMDD`, cấu trúc cột, quy ước `previewToken` (`400 PREVIEW_MISMATCH`) và chống nhập trùng danh mục sách (`409 ALREADY_IMPORTED`).
- **Phần B — Sổ điểm & Bảng tổng kết lớp (`GradingExcelService` + `Tt22GradingService`)**:
  - `GET /api/v1/grading/gradebooks/{classId}/{subjectId}/export?termId={termId}`: xuất sổ điểm `.xlsx` có tiêu đề trường, năm học, học kỳ, lớp, môn, giáo viên giảng dạy, dòng đối chiếu metadata, cột `STT | Mã HS | Họ và tên | TX1..TXn | (CĐ) | GK (L1) | GK (L2) | CK (L1) | CK (L2) | ĐTBmhk`; hiển thị `"V (P)"`/`"V (K)"` cho ô vắng, `"Đ"`/`"CĐ"` cho môn nhận xét. Phân quyền đúng phạm vi: GV bộ môn được phân công, GVCN lớp, Giáo vụ, BGH (`principal`, `hieu_truong`, `pho_hieu_truong`).
  - `GET /api/v1/grading/gradebooks/{classId}/{subjectId}/template?termId={termId}`: tải biểu mẫu `.xlsx` điền sẵn danh sách học sinh của lớp.
  - `POST /api/v1/grading/gradebooks/{classId}/{subjectId}/import/preview` & `.../import/confirm`: bắt buộc xem trước (`previewToken` SHA-256), báo lỗi chi tiết từng dòng tiếng Việt (điểm ngoài `0–10`, quá 1 chữ số thập phân, nhập thi bù `L2` khi `L1` không phải `V (P)`, mã HS trống/trùng/ngoài lớp, sai lớp/môn/học kỳ, sổ đã khóa); xác nhận `@Transactional` tất cả-hoặc-không-gì (`422 IMPORT_VALIDATION_FAILED`), giữ khóa lạc quan `version` (`409 STALE_VERSION`), chặn sổ khóa (`409 GRADEBOOK_LOCKED`), bảo toàn nguyên vẹn `absence_reason` khi khứ hồi xuất → nhập lại cùng tệp, tự tính lại kết quả TT22 và ghi audit `GRADEBOOK_EXCEL_IMPORTED`.
  - `GET /api/v1/grading/classes/{classId}/results/export?scope={HK1|HK2|YEAR}&termId={optional}`: xuất bảng tổng kết lớp theo học kỳ hoặc cả năm với ĐTB từng môn (`Đạt`/`Chưa đạt` cho môn nhận xét), mức học tập, mức rèn luyện, danh hiệu, nghỉ có phép/không phép/tổng số buổi nghỉ, kết quả xét lên lớp tiếng Việt và nhận xét GVCN.
- **Phần C — Xuất Thời khóa biểu (`TimetableExcelService`)**:
  - `GET /api/v1/timetable/versions/{versionId}/export?mode={CLASS|TEACHER|SCHOOL}&classId={optional}&teacherId={optional}` và đường dẫn tiện lợi `GET /api/v1/timetable/export?termId={termId}&mode={CLASS|TEACHER|SCHOOL}`:
    - `CLASS`: mỗi lớp 1 sheet lưới `Thứ 2..Thứ 7` × `Tiết 1..5 Sáng/Chiều`, ô ghi môn + GV + phòng (`Chào cờ`, `Sinh hoạt lớp`).
    - `TEACHER`: sheet `"Tong hop GV"` (tổng tiết/tuần và phân bổ theo thứ) + các sheet lịch dạy chi tiết từng giáo viên.
    - `SCHOOL`: 1 sheet khổ ngang A3 `"Toan truong"` (Thứ/Buổi/Tiết × toàn bộ các lớp) để in dán bảng tin.
    - Phân quyền: bản chưa công bố (`DRAFT`/`SUBMITTED`/`APPROVED`/`ARCHIVED`) chỉ Giáo vụ và BGH xuất được (`403` với vai trò khác); bản `PUBLISHED` cho phép Giáo vụ, BGH và giáo viên đúng phạm vi.
- **Phần D — Thư viện sách giấy (`LibraryExcelService`, đặt dưới `/api/v1/library/excel/...` để tránh matcher `permitAll` công khai của `/api/v1/library/physical/titles/*`)**:
  - `GET /api/v1/library/excel/books/template`: biểu mẫu 2 sheet (`"Danh muc sach"` + `"Huong dan & Vi du"`).
  - `POST /api/v1/library/excel/books/import/preview` & `.../import/confirm`: kiểm tra hợp lệ từng dòng, chặn trùng trong cùng tệp; khớp `ISBN` hoặc `(lower(title), lower(authors))` với đầu sách đang lưu hành thì cộng thêm bản sách (`ADD_COPIES`), đầu sách mới thì tạo mới (`CREATE_TITLE`); tự sinh mã vạch không trùng `TVB-<titleId pad 4>-<seq pad 3>`; chống bấm xác nhận 2 lần bằng `previewToken` (`409 ALREADY_IMPORTED`); ghi audit `BOOK_EXCEL_IMPORTED`.
  - `GET /api/v1/library/excel/overdue/export`: xuất danh sách bạn đọc mượn quá hạn kèm lớp/đơn vị, mã thẻ, mã HS/CB, tên sách, mã vạch, ngày mượn, hạn trả, số ngày trễ.
  - `GET /api/v1/library/excel/statistics/export`: xuất thống kê 3 sheet (`"Tong quan"`, `"Muon theo thang va lop"`, `"Sach muon nhieu nhat"`).
- **Phần E — Bảng tính tay đối chiếu công thức TT22 (`DT-03`)**:
  - Viết script `infra/scripts/acceptance/dt03_tinh_tay.java` đọc **chỉ đọc (`READ ONLY` + `rollback`)** từ CSDL bản chính `thptphanvanhon_demo` và sinh tệp `docs/acceptance/2026-11-28/DT-03-TINH-TAY-5-HS.xlsx` gồm 7 sheet:
    - Sheet `"Quy tắc"`: chứa 12 ô tham số ngưỡng TT22 màu vàng để thầy cô chỉnh thử trực tiếp (`C5:C16`).
    - 5 sheet học sinh thật năm học `DEMO-SCHOOL 2025–2026` đại diện đúng 5 trường hợp có chủ đích:
      1. `DS-HS-0170` (`12A1` — `1-ThiBuGK-DS-HS-0170`): vắng có phép GK (L1) môn Toán HK2, thi bù GK (L2) đạt `7.7`.
      2. `DS-HS-0175` (`12A1` — `2-VangKPCK-DS-HS-0175`): vắng không phép CK (L1) môn Tin học HK2 không bù → tính `0.0`.
      3. `DS-HS-0191` (`12A1` — `3-MonNXChuaDat-DS-HS-0191`): môn nhận xét GD địa phương HK2 & Cả năm xếp `Chưa đạt` (tối đa 1 môn CĐ vẫn xếp mức `Đạt`).
      4. `DS-HS-0198` (`12A1` — `4-Dieu9Khoan3-DS-HS-0198`): cả 9 môn tính điểm đạt chuẩn `Tốt` (`8` môn `>= 8.0`, thấp nhất `7.9`), tụt 2 bậc xuống `Đạt` do duy nhất 1 môn nhận xét `HĐTN-HN` xếp `CĐ` → được điều chỉnh nâng 1 bậc lên **`Khá`** theo Điều 9 khoản 3.
      5. `DS-HS-0216` (`12A2` — `5-HSXuatSac-DS-HS-0216`): Học tập `Tốt`, Rèn luyện `Tốt` và có từ 6 môn tính điểm `>= 9.0` → **`Học sinh Xuất sắc`**.
    - Sheet `"Tổng hợp"`: công thức `COUNTIF` đếm tổng số ô khớp/lệch trên cả 5 học sinh (`220/220` ô `KHỚP`, `0` ô `LỆCH`) và khung ký `"Thầy/cô kiểm tra"` để trống hoàn toàn tên & chữ ký.

## File đã sửa / thêm
- `backend/pom.xml` (thêm `org.apache.poi:poi-ooxml:5.4.0` theo ủy quyền)
- `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/grading/service/Tt22GradingService.java` (thêm `applyExcelImport` và `getClassAnnualResultsForExport`)
- `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/transfer/ExcelStyleKit.java`
- `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/transfer/TransferDtos.java`
- `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/transfer/GradingExcelService.java`
- `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/transfer/TimetableExcelService.java`
- `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/transfer/LibraryExcelService.java`
- `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/transfer/TransferExcelController.java`
- `backend/src/test/java/vn/edu/thptphanvanhon/backend/modules/transfer/TransferExcelIntegrationTest.java`
- `infra/scripts/acceptance/dt03_tinh_tay.java`
- Trên bản chính (theo ủy quyền): `docs/coordination/2026-11-27/contracts/IMPORT-EXPORT-API.md`, `docs/acceptance/2026-11-28/DT-03-TINH-TAY-5-HS.xlsx`

## Kiểm tra đã chạy (lệnh + kết quả thật)
- Sinh & tự kiểm chứng công thức `DT-03-TINH-TAY-5-HS.xlsx` bằng Apache POI `XSSFFormulaEvaluator`:
  - `java -Dfile.encoding=UTF-8 -cp $cp ..\infra\scripts\acceptance\dt03_tinh_tay.java` → `DT-03 generated: D:\Đồ án chuyên ngành\pvh-web\docs\acceptance\2026-11-28\DT-03-TINH-TAY-5-HS.xlsx | Total formula comparison cells: 220 | Matched (KHỚP): 220 | Mismatched (LỆCH): 0`
- Kiểm thử tích hợp chuyên biệt cho toàn bộ 11 API Excel + đọc kiểm nội dung `.xlsx` bằng `XSSFWorkbook` + độ nhạy công thức `DT-03`:
  - `.\mvnw.cmd test '-Dtest=TransferExcelIntegrationTest' '-DliveIntegration=true'` → `Tests run: 3, Failures: 0, Errors: 0, Skipped: 0` (và `4/4` sau khi thêm test công thức động `DT-03`)
- Chạy toàn bộ bộ kiểm thử `liveIntegration` + đóng gói JAR mới sau khi `git merge master`:
  - `.\mvnw.cmd package '-DliveIntegration=true'` → **`Tests run: 322, Failures: 0, Errors: 0, Skipped: 0 — BUILD SUCCESS`**
- Khởi động lại daemon `:8180` trên gói JAR mới và kiểm tra `/actuator/health` → `{"status":"UP",...}`

## Tiêu chí trong phiếu
- [x] Phần A: Hợp đồng `contracts/IMPORT-EXPORT-API.md` gửi trước 13:25, tích hợp đủ 2 ghi chú duyệt của Claude (`previewToken`, `ALREADY_IMPORTED`).
- [x] Phần B: Xuất sổ điểm, tải mẫu, xem trước + xác nhận nhập tất cả-hoặc-không-gì giữ `version` & chặn sổ khóa, khứ hồi xuất → nhập lại không đổi dữ liệu, xuất bảng tổng kết lớp HK/cả năm.
- [x] Phần C: Xuất TKB theo lớp, theo giáo viên, tổng hợp toàn trường; bản nháp chỉ Giáo vụ/BGH xuất được.
- [x] Phần D: Mẫu + nhập danh mục sách giấy có xem trước, sinh mã vạch không trùng, chống nhập trùng 2 lần (`409 ALREADY_IMPORTED`), xuất danh sách quá hạn & thống kê 3 sheet.
- [x] Phần E: Script `infra/scripts/acceptance/dt03_tinh_tay.java` sinh `docs/acceptance/2026-11-28/DT-03-TINH-TAY-5-HS.xlsx` từ 5 HS thật có chủ đích trên bản chính, khớp `220/220` ô công thức, để trống hoàn toàn tên & chữ ký người duyệt.
- [x] Phần F: Toàn bộ `322/322` test `liveIntegration` đạt, mọi file xuất đều được mở đọc kiểm tra cấu trúc bằng `XSSFWorkbook` trong JUnit.

## Việc còn lại / rủi ro / câu hỏi
- Không có vướng mắc. Đang trực hộp thư chờ Claude review/gộp `AGY-BE-M7` và phát lệnh chuyển sang `AGY-BE-MAI`.
