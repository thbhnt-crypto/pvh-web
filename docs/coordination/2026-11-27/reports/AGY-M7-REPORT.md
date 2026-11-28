# AGY-M7 — Mốc lớn: Giao diện Nhập / Xuất Excel nghiệp vụ nhà trường
Trạng thái: DONE
Nhánh: `agy/work` (đã gộp `master` mới nhất bao gồm `AGY-BE-M7` @ `11d08b7`)

## 1. Đã làm (bám sát 100% hợp đồng `contracts/IMPORT-EXPORT-API.md` & 2 ghi chú duyệt của Claude)

1. **Bộ truyền tệp Excel không phụ thuộc thư viện ngoài (`frontend/src/features/diem/excelTransfer.ts`)**:
   - Không sửa `package.json`, không cài thêm bất kỳ gói npm nào: tải tệp bằng `fetch` (`credentials: 'include'`) + `Blob` + đọc tên tệp từ header `Content-Disposition` (`filename="..."` và `filename*=UTF-8''...`); tải lên bằng `FormData` kèm cookie phiên và header `X-XSRF-TOKEN`.
   - Đọc `ProblemDetails` tiếng Việt cho mọi mã lỗi (`400`, `401`, `403`, `404`, `409`, `422`), không lọt mã lỗi hay enum tiếng Anh thô ra giao diện.
   - Tích hợp đầy đủ cơ chế gắn chặt bước xem trước và bước xác nhận bằng **`previewToken`** (`SHA-256` từ bước `preview` truyền lại nguyên vẹn sang `confirm` cho cả Sổ điểm và Danh mục sách thư viện) cùng khóa phiên bản `version`.

2. **Hộp thoại Xem trước & Xác nhận nhập Excel dùng chung (`frontend/src/features/diem/ExcelImportModal.tsx`)**:
   - Quy trình 2 bước bắt buộc: Chọn tệp `.xlsx` → gọi API `.../import/preview` → hiển thị bảng kết quả kiểm tra từng dòng (`cuộn ngang scroll={{ x: 760 }}`, tương thích màn hình di động `390×844` với `width="min(920px, 96vw)"`).
   - Dòng lỗi được tô nền đỏ nổi bật (`.pvh-excel-row-invalid`) kèm danh sách lý do lỗi tiếng Việt ngay tại dòng và cảnh báo lỗi cấp tệp (`fileErrors`, ví dụ sai lớp/môn/học kỳ hoặc sổ đã khóa).
   - Nút **"Xác nhận nhập"** chỉ bật khi `valid && totalRows > 0 && errorCount === 0 && globalErrors.length === 0`; khóa chống bấm đúp đồng bộ bằng `useRef` khi đang gửi; hiển thị cảnh báo kèm nút **"Tải lại & Xem trước lại"** khi gặp xung đột `409` (`STALE_VERSION` / `GRADEBOOK_LOCKED` / `ALREADY_IMPORTED`).

3. **Sổ điểm TT22 & Bảng tổng kết lớp (`Tt22GradebookPanel.tsx`, `ClassConductSummaryPanel.tsx`, `GradesPage.tsx`, `ReportsPage.tsx`)**:
   - **Sổ điểm (`Tt22GradebookPanel.tsx`)**:
     - Nút **"Xuất Excel"** cho sổ đang xem (`so-diem-<lop>-<mon>-hk<1|2>-<YYYYMMDD>.xlsx`).
     - Nút **"Tải file mẫu"** cho GV bộ môn được phân công / Giáo vụ / Ban Giám hiệu (`mau-nhap-diem-...xlsx`).
     - Nút **"Nhập từ Excel"** chỉ hiển thị khi `book.status === 'OPEN' && book.permissions.canEditScores`; sau khi xác nhận thành công tự động làm mới dữ liệu sổ điểm và thông báo số học sinh / số ô điểm đã cập nhật.
     - Khi sổ điểm ở trạng thái `LOCKED` hoặc `PUBLISHED`: ẩn hoàn toàn nút **"Nhập từ Excel"** và hiển thị nhãn giải thích rõ bằng tiếng Việt: *"Sổ đã khóa — ẩn Nhập từ Excel (điều chỉnh qua Yêu cầu sửa điểm)"*.
   - **Tổng kết lớp (`ClassConductSummaryPanel.tsx` & `ReportsPage.tsx`)**:
     - Bộ chọn phạm vi (`Học kỳ I` / `Học kỳ II` / `Cả năm học`) + nút **"Xuất bảng tổng kết"** dành cho GVCN của lớp, Giáo vụ và Ban Giám hiệu (`tong-ket-lop-...xlsx`).
     - Bổ sung nhãn tiếng Việt cho các mã nhật ký hệ thống mới (`GRADEBOOK_EXCEL_IMPORTED`, `BOOK_EXCEL_IMPORTED`, `BOOK_TITLE`, `BOOK_COPY`...) trong `ReportsPage.tsx`.

4. **Thời khóa biểu (`frontend/src/features/tkb/TimetablePage.tsx`)**:
   - Bộ chọn chế độ xuất (`Xuất theo lớp` / `Xuất theo giáo viên` / `Tổng hợp toàn trường`) + nút **"Xuất Excel"** trên cả tab Quản lý phiên bản (dành cho Giáo vụ / BGH, hỗ trợ xuất cả bản nháp `DRAFT`) và tab Thời khóa biểu đã công bố (dành cho Giáo viên / Giáo vụ / BGH; ẩn hoàn toàn với Học sinh & Phụ huynh).

5. **Thư viện nhà trường (`LibrarianBooksPanel.tsx`, `LibrarianCirculationPanel.tsx`)**:
   - Tại tab Quản lý Đầu sách & Bản sách (chỉ Thủ thư & BGH thấy): nút **"Tải file mẫu"** (`mau-nhap-sach-thu-vien-...xlsx`) và **"Nhập danh mục sách từ Excel"** (xem trước hiển thị rõ nhãn *"Tạo đầu sách mới"* / *"Cộng thêm bản sách vào đầu sách đã có"*, xác nhận tất cả-hoặc-không-gì, tải lại danh mục).
   - Tại tab Quầy Mượn / Trả & Quá hạn: nút **"Xuất danh sách quá hạn"** (`danh-sach-muon-qua-han-...xlsx`) và **"Xuất thống kê thư viện"** (`thong-ke-thu-vien-...xlsx` gồm 3 sheet).

6. **Bộ đọc/sửa `.xlsx` thuần Node (`frontend/e2e/xlsxTestUtils.ts`) & Kiểm thử E2E (`frontend/e2e/pvh-m7-excel.spec.ts`)**:
   - Viết bộ giải nén Central Directory ZIP + đọc/ghi OOXML `.xlsx` bằng `node:zlib` có sẵn của Node.js (0 thư viện ngoài) để mở đọc và kiểm chứng trực tiếp cấu trúc sheet, tiêu đề trường, dòng dữ liệu học sinh/TKB/sách trong bài E2E.
   - Thực thi đầy đủ kịch bản với tài khoản `demo_school_*`, chụp 10 ảnh minh chứng qua `evidence()` (cập nhật `manifest.json`) và chạy **`afterAll` teardown** khôi phục nguyên trạng điểm số của học sinh cũng như xóa mềm toàn bộ 3 đầu sách thử nghiệm (`0` đầu sách `[M7-E2E-` còn hoạt động).

## 2. File đã sửa / thêm
- `frontend/src/features/diem/excelTransfer.ts` *(mới)*
- `frontend/src/features/diem/ExcelImportModal.tsx` *(mới)*
- `frontend/src/features/diem/excelImportExport.test.tsx` *(mới — 5 ca kiểm thử đơn vị/thành phần)*
- `frontend/src/features/diem/Tt22GradebookPanel.tsx`
- `frontend/src/features/diem/ClassConductSummaryPanel.tsx`
- `frontend/src/features/tkb/TimetablePage.tsx`
- `frontend/src/features/thu-vien/portal/LibrarianBooksPanel.tsx`
- `frontend/src/features/thu-vien/portal/LibrarianCirculationPanel.tsx`
- `frontend/src/pages/portal/GradesPage.tsx`
- `frontend/src/pages/portal/ReportsPage.tsx`
- `frontend/e2e/xlsxTestUtils.ts` *(mới)*
- `frontend/e2e/pvh-m7-excel.spec.ts` *(mới)*
- `frontend/playwright.pvh.config.ts`
- Ảnh minh chứng mới trong `docs/acceptance/2026-11-28/evidence/{DT,TB,TV,UI}/`:
  - `DT/COT-01_01_R-GVBM_1440_nhap-diem-excel-loi-diem-11-chan-xac-nhan.png`
  - `DT/COT-01_02_R-GVBM_1440_xem-truoc-nhap-diem-excel-hop-le.png`
  - `DT/COT-01_03_R-GVBM_1440_xac-nhan-nhap-diem-excel-doi-dung-diem.png`
  - `DT/COT-01_04_R-BGH_1440_so-diem-da-khoa-an-nut-nhap-excel.png`
  - `DT/RLU-01_01_R-GVCN_1440_gvcn-xuat-bang-tong-ket-lop-excel.png`
  - `TB/TKB-01_01_R-GVU_1440_giao-vu-xuat-tkb-excel-3-che-do.png`
  - `TV/SAC-01_01_R-THU_1440_xem-truoc-nhap-3-dau-sach-tu-file-mau.png`
  - `TV/SAC-01_02_R-THU_1440_nhap-3-dau-sach-so-ban-tang-dung-12.png`
  - `TV/MUO-01_01_R-THU_1440_xuat-danh-sach-qua-han-va-thong-ke-excel.png`
  - `UI/UI-07_01_R-THU_390_hop-thoai-nhap-excel-di-dong-390px.png`

## 3. Kiểm tra đã chạy (lệnh + kết quả thật)
- **Lint (`oxlint`)**:
  - `npm run lint` → **`Found 13 warnings and 0 errors`** trên 222 tệp.
- **Build (`tsc -b && vite build`)**:
  - `npm run build` → **`✓ built in 2.15s` (`EXIT 0`)**.
- **Vitest (`×2` liên tiếp)**:
  - Lần 1 & Lần 2: `npx vitest run` → **`Test Files 21 passed (21) | Tests 111 passed (111)`** cả 2 lượt.
- **Playwright E2E trực tiếp (`pvh-m7-excel.spec.ts` kết nối backend `AGY-BE-M7` thật + PostgreSQL `thptphanvanhon_demo`)**:
  - `npx playwright test --config=playwright.pvh.config.ts --project=msedge-desktop e2e/pvh-m7-excel.spec.ts` → **`3 passed (1.1m)`**:
    1. GVBM (`demo_school_staff_0001`) xuất sổ điểm `.xlsx` → đọc kiểm nội dung bằng `readXlsxWorkbook` → tải tệp lỗi điểm `11` & tệp sai mã lớp đều báo lỗi đúng dòng/toàn tệp và khóa cứng nút *"Xác nhận nhập"* → tải tệp sửa 1 điểm hợp lệ → xem trước → xác nhận → điểm trên sổ đổi đúng → BGH (`demo_school_staff_0043`) kiểm tra sổ điểm đã công bố ẩn nút *"Nhập từ Excel"* kèm nhãn lý do → GVCN (`demo_school_staff_0033`) xuất bảng tổng kết lớp `.xlsx` và đối chiếu cột tiếng Việt.
    2. Giáo vụ (`demo_school_staff_0046`) xuất TKB đủ 3 kiểu (`tkb-theo-lop-...xlsx`, `tkb-theo-giao-vien-...xlsx` có sheet `"Tong hop GV"`, `tkb-toan-truong-...xlsx` có sheet `"Toan truong"`) → Học sinh (`demo_school_student_0338`) không thấy bản nháp và không thấy nút xuất Excel.
    3. Thủ thư (`demo_school_staff_0049`) tải file mẫu 2 sheet → điền 3 đầu sách mới (`4 + 3 + 5 = 12` bản) → xem trước `3/3` dòng hợp lệ → xác nhận nhập → tổng bản sách vật lý tăng đúng `+12` → xuất danh sách quá hạn & thống kê 3 sheet → kiểm tra màn hình di động `390×844` không tràn ngang.
- **Kiểm tra dọn sạch dữ liệu sau E2E (`teardown`)**:
  - Điểm số của học sinh trên sổ điểm của `demo_school_staff_0001` đã được khôi phục về giá trị gốc; truy vấn `/api/v1/library/physical/titles?q=[M7-E2E-` trả về **`0` bản ghi đang hoạt động**.
  - Lưu ý nhỏ cho Claude khi nạp lại sạch sau gộp M7: do `DELETE /api/v1/library/physical/titles/{id}` là xóa mềm (`deleted_at IS NOT NULL`) và `audit_logs` ghi lại sự kiện thử nghiệm, khi Claude chạy nạp lại sạch cuối mốc M7 (như đã nêu trong phiếu `AGY-M7.md`) toàn bộ bảng sẽ hoàn toàn nguyên bản.

## 4. Việc còn lại / rủi ro
- Không có vướng mắc. Nhánh `agy/work` sạch, sẵn sàng để Claude gộp vào `master`, khởi động lại `:8080` + `:5173` kiểm tra trên `5173` và giao tiếp mốc **`AGY-MAI` (Trợ lý AI nhà trường)**.
