# HỢP ĐỒNG API NHẬP / XUẤT EXCEL NGHIỆP VỤ TRƯỜNG (`IMPORT-EXPORT-API`)

- **Mốc**: `AGY-BE-M7` ↔ `AGY-M7`
- **Ngày ban hành**: `2026-11-28`
- **Định dạng tệp**: Chuẩn Excel OOXML `.xlsx` (`application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`), đọc/ghi bằng Apache POI (`XSSFWorkbook`).

---

## 1. Quy ước chung cho toàn bộ API Nhập / Xuất Excel

### 1.1. Tải tệp Excel (`GET`)
- **Headers phản hồi thành công (`200 OK`)**:
  - `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`
  - `Content-Disposition: attachment; filename="<ten-khong-dau>-<YYYYMMDD>.xlsx"` (ví dụ: `so-diem-10a1-toan-hk1-20261128.xlsx`)
  - `Cache-Control: no-store`
- **Cách gọi phía Frontend (`fetch` + `Blob`)**:
  - Gọi `fetch(url, { credentials: 'include' })`.
  - Nếu `!res.ok`: đọc JSON `ProblemDetail` (`res.json()`) lấy trường `detail` (tiếng Việt) để hiển thị lỗi.
  - Nếu `res.ok`: lấy tên file từ header `Content-Disposition` (`filename="..."`), tạo `Blob` và kích hoạt thẻ `<a download>` để tải về.

### 1.2. Xem trước & Xác nhận nhập từ Excel (`POST multipart/form-data`)
- **Yêu cầu bảo mật**: Phải gửi cookie phiên (`credentials: 'include'`) kèm header chống giả mạo `X-XSRF-TOKEN` như mọi API `POST` khác.
- **Form fields**: dùng `FormData`:
  - `file`: tệp `.xlsx` (giới hạn tối đa `5 MB`).
  - `previewToken` *(bắt buộc ở bước `confirm`)*: mã băm `SHA-256` do bước `preview` cấp, gắn chặt với đúng nội dung tệp và ngữ cảnh đã xem trước.
  - Các trường ngữ cảnh bổ sung tùy API (ví dụ `termId`, `version` cho sổ điểm).
- **Nguyên tắc 2 bước bắt buộc (`Preview` → `Confirm`) & Tất cả-hoặc-không-gì (`All-or-Nothing`)**:
  1. **Bước 1 (`.../import/preview`)**: Chỉ đọc & kiểm tra toàn bộ tệp (không ghi DB). Trả `200 OK` chứa `ApiResponse<PreviewDto>` gồm `previewToken` (SHA-256 hex), cờ `valid`, `canImport`, danh sách `fileErrors` (lỗi toàn tệp như sai lớp/môn, sổ đã khóa, tệp rỗng) và danh sách `rows[]` (từng dòng dữ liệu kèm `rowNumber`, `valid`, `errors[]` tiếng Việt).
     - Riêng tệp bị hỏng cấu trúc ZIP/OOXML (không đọc được bằng Excel) hoặc không truyền `file`: trả `400 Bad Request` (`INVALID_EXCEL_FILE`) với `detail` tiếng Việt.
     - Thiếu cột bắt buộc trong dòng tiêu đề: trả `400 Bad Request` (`MISSING_REQUIRED_COLUMNS`) với `detail` liệt kê rõ tên cột còn thiếu.
  2. **Bước 2 (`.../import/confirm`)**: Gửi lại cùng `FormData` (`file` + `previewToken` + tham số). Backend kiểm tra lại 100% trong một giao dịch `@Transactional`:
     - Thiếu `previewToken` hoặc nội dung `file` / ngữ cảnh không khớp `previewToken` đã xem trước → trả `400 Bad Request` (`code = "PREVIEW_MISMATCH"`).
     - Nếu có bất kỳ lỗi cấp tệp hoặc bất kỳ dòng nào không hợp lệ → trả `422 Unprocessable Entity` (`code = "IMPORT_VALIDATION_FAILED"`), **rollback toàn bộ, không lưu bất kỳ dòng nào**.
     - Nếu sổ điểm đã khóa/công bố → trả `409 Conflict` (`code = "GRADEBOOK_LOCKED"`).
     - Nếu `version` của sổ điểm đã thay đổi giữa lúc xem trước và lúc xác nhận → trả `409 Conflict` (`code = "STALE_VERSION"`).
     - Với nhập sách thư viện: nếu bấm xác nhận 2 lần hoặc gửi lại cùng `previewToken` đã nhập thành công trước đó → trả `409 Conflict` (`code = "ALREADY_IMPORTED"`), không cộng thêm bản sách lần nữa.

---

## 2. Phần B — Sổ điểm & Bảng tổng kết lớp (`/api/v1/grading/...`)

### 2.1. Xuất sổ điểm lớp–môn–học kỳ ra Excel
- **Endpoint**: `GET /api/v1/grading/gradebooks/{classId}/{subjectId}/export?termId={termId}`
- **Quyền truy cập** (y hệt `GET /api/v1/grading/gradebooks/{classId}/{subjectId}`):
  - Giáo viên bộ môn được phân công dạy `(classId, subjectId, termId)`, GVCN của `classId`, Giáo vụ (`giao_vu`), Ban Giám hiệu (`principal`, `hieu_truong`, `pho_hieu_truong`).
  - Sai phạm vi / Admin kỹ thuật / Học sinh / Phụ huynh → `403 Forbidden`.
- **Tên file tải về**: `so-diem-<lop>-<ma-mon>-hk<1|2>-<YYYYMMDD>.xlsx`
  - Ví dụ: `so-diem-10a1-toan-hk1-20261128.xlsx`
- **Cấu trúc sheet `"So diem"`**:
  - **Dòng 1**: `TRƯỜNG THPT PHAN VĂN HỚN`
  - **Dòng 2**: `SỔ ĐIỂM BỘ MÔN — NĂM HỌC <2026-2027> — <HK1>`
  - **Dòng 3**: `Lớp: <10A1> | Môn: <Toán> | Giáo viên giảng dạy: <Họ tên GV>`
  - **Dòng 4 (metadata đối chiếu khi nhập lại)**: `Mã lớp: <classId> | Mã học kỳ: <termId> | Mã môn: <TOAN> | Đánh giá: <Tính điểm / Nhận xét>`
  - **Dòng 5**: Ghi chú quy ước nhập liệu tiếng Việt (`0–10` tối đa 1 chữ số thập phân; `Đ`/`CĐ` cho môn nhận xét; `V (P)` = vắng có phép, `V (K)` = vắng không phép; `L2` chỉ nhập khi `L1` là `V (P)`).
  - **Dòng 7 (Header cột)**:
    `STT` | `Mã HS` | `Họ và tên` | `TX1` | ... | `TXn` | *(cột `CĐ` nếu môn có cụm chuyên đề)* | `GK (L1)` | `GK (L2)` | `CK (L1)` | `CK (L2)` | `ĐTBmhk`
  - **Dòng 8 trở đi (Danh sách học sinh của lớp)**:
    - Điểm số ghi dạng `8.5` (môn tính điểm) hoặc `Đ` / `CĐ` (môn nhận xét).
    - Ô vắng có phép ghi `"V (P)"`; ô vắng không phép ghi `"V (K)"`.
    - Cột `ĐTBmhk` hiển thị kết quả trung bình môn học kỳ (hoặc `Đ` / `CĐ` với môn nhận xét). Khi nhập lại file này, cột `ĐTBmhk` được bỏ qua và hệ thống tự tính lại chuẩn TT22.

### 2.2. Tải tệp mẫu nhập điểm lớp–môn–học kỳ
- **Endpoint**: `GET /api/v1/grading/gradebooks/{classId}/{subjectId}/template?termId={termId}`
- **Quyền truy cập**: GV bộ môn được phân công `(classId, subjectId, termId)`, Giáo vụ (`giao_vu`), Ban Giám hiệu. Sai phạm vi → `403`.
- **Tên file tải về**: `mau-nhap-diem-<lop>-<ma-mon>-hk<1|2>-<YYYYMMDD>.xlsx`
- **Nội dung**: Cùng bố cục dòng 1–7 như mục 2.1, điền sẵn toàn bộ danh sách `STT`, `Mã HS`, `Họ và tên` của học sinh đang học trong lớp `classId`, các ô điểm để trống để giáo viên điền trực tiếp.

### 2.3. Xem trước nhập điểm từ Excel
- **Endpoint**: `POST /api/v1/grading/gradebooks/{classId}/{subjectId}/import/preview`
- **Content-Type**: `multipart/form-data`
  - `file`: tệp `.xlsx`
  - `termId`: mã học kỳ (`Long`, truyền trong `FormData` hoặc query `?termId=...`)
- **Quyền truy cập**: Đúng như `PUT /api/v1/grading/gradebooks/{classId}/{subjectId}/scores` — chỉ Giáo viên bộ môn được phân công dạy `(classId, subjectId, termId)` (sai phạm vi → `403`).
- **Quy tắc kiểm tra hợp lệ**:
  - Kiểm tra metadata dòng 4 (nếu có): nếu tệp xuất từ lớp khác / môn khác / học kỳ khác → ghi lỗi vào `fileErrors` (`"Tệp Excel thuộc lớp 10A2 (mã 226), không khớp lớp đang chọn 10A1 (mã 225)"`) và đặt `canImport = false`.
  - Nếu sổ điểm đang `LOCKED` hoặc `PUBLISHED` → ghi vào `fileErrors` (`"Sổ điểm đã khóa hoặc công bố, không thể nhập trực tiếp từ Excel. Vui lòng gửi yêu cầu sửa điểm."`) và đặt `canImport = false`.
  - Từng dòng học sinh:
    - `Mã HS` trống hoặc không thuộc danh sách lớp `classId` → lỗi dòng.
    - Trùng `Mã HS` trong cùng tệp → lỗi dòng.
    - Môn `SCORE`: giá trị khác trống / `V (P)` / `V (K)` phải là số trong đoạn `[0, 10]` và tối đa **1 chữ số thập phân** (chấp nhận cả `8.5` lẫn `8,5`; ví dụ `11` hoặc `8.25` → báo lỗi rõ tên cột + giá trị).
    - Môn `COMMENT`: giá trị khác trống / `V (P)` / `V (K)` chỉ nhận `Đ` (`DAT`) hoặc `CĐ` (`CHUA_DAT`).
    - Cột `TX1..TXn`, `CĐ`: không nhận thi bù.
    - Cột `GK (L2)` hoặc `CK (L2)` có giá trị nhưng cột `L1` tương ứng không phải `V (P)` → báo lỗi theo khoản 4 Điều 7 TT22 (`"Cột GK (L2): chỉ được nhập điểm thi bù khi lần 1 vắng có phép V (P)"`).
- **Response (`200 OK`)**:
```json
{
  "data": {
    "previewToken": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    "classId": 225,
    "className": "10A1",
    "termId": 5,
    "subjectId": "TOAN",
    "subjectName": "Toán",
    "evaluationMode": "SCORE",
    "gradebookStatus": "OPEN",
    "version": 3,
    "valid": true,
    "canImport": true,
    "totalRows": 42,
    "validRowCount": 42,
    "errorRowCount": 0,
    "changedCellCount": 1,
    "columns": ["TX1", "TX2", "TX3", "TX4", "GK (L1)", "GK (L2)", "CK (L1)", "CK (L2)"],
    "fileErrors": [],
    "rows": [
      {
        "rowNumber": 8,
        "studentId": 6301,
        "studentCode": "HS20260001",
        "fullName": "Nguyễn Minh An",
        "cells": {
          "TX1": "8.5",
          "TX2": "9.0",
          "TX3": "8.0",
          "TX4": "9.0",
          "GK (L1)": "V (P)",
          "GK (L2)": "8.5",
          "CK (L1)": "9.0",
          "CK (L2)": ""
        },
        "valid": true,
        "changed": true,
        "errors": []
      }
    ]
  }
}
```

### 2.4. Xác nhận nhập điểm từ Excel
- **Endpoint**: `POST /api/v1/grading/gradebooks/{classId}/{subjectId}/import/confirm`
- **Content-Type**: `multipart/form-data`
  - `file`: tệp `.xlsx` đã xem trước
  - `termId`: mã học kỳ (`Long`)
  - `version`: phiên bản sổ điểm nhận được từ bước `preview` (`Long`)
  - `previewToken`: mã `previewToken` nhận được từ bước `preview` (`String`, bắt buộc; lệch tệp/thiếu token → `400 PREVIEW_MISMATCH`)
- **Quyền truy cập**: Chỉ GV bộ môn được phân công `(classId, subjectId, termId)` (`403` nếu sai phạm vi).
- **Mã phản hồi**:
  - `200 OK`: Nhập toàn bộ thành công, tính lại ĐTBmhk & tổng kết TT22, ghi audit `GRADEBOOK_EXCEL_IMPORTED`:
    ```json
    {
      "data": {
        "importedRows": 42,
        "updatedCells": 1,
        "gradebook": { "...": "Tt22GradebookDto mới nhất (version đã +1)" }
      }
    }
    ```
  - `409 Conflict`: `GRADEBOOK_LOCKED` (sổ đã khóa/công bố) hoặc `STALE_VERSION` (sổ điểm bị sửa giữa lúc xem trước và xác nhận).
  - `422 Unprocessable Entity`: `IMPORT_VALIDATION_FAILED` (tệp có lỗi dòng/lỗi metadata, không ghi bất kỳ ô nào).

### 2.5. Xuất bảng tổng kết lớp (HK1 / HK2 / Cả năm)
- **Endpoint**: `GET /api/v1/grading/classes/{classId}/results/export`
  - Query params:
    - `scope`: `HK1` | `HK2` | `YEAR` (nếu không truyền `scope` nhưng có `termId` thì tự suy ra học kỳ theo `termId`; nếu không truyền cả hai thì mặc định `YEAR`).
    - `termId` *(tùy chọn)*: mã học kỳ cụ thể khi xuất học kỳ.
- **Quyền truy cập** (y hệt `GET /api/v1/grading/classes/{classId}/results`):
  - GVCN của lớp `classId`, Giáo vụ (`giao_vu`), Ban Giám hiệu (`principal`, `hieu_truong`, `pho_hieu_truong`). Sai phạm vi → `403`.
- **Tên file tải về**:
  - Học kỳ: `tong-ket-lop-<lop>-hk<1|2>-<YYYYMMDD>.xlsx` (ví dụ: `tong-ket-lop-10a1-hk1-20261128.xlsx`)
  - Cả năm: `tong-ket-lop-<lop>-ca-nam-<YYYYMMDD>.xlsx` (ví dụ: `tong-ket-lop-10a1-ca-nam-20261128.xlsx`)
- **Cấu trúc cột**:
  `STT` | `Mã HS` | `Họ và tên` | *(1 cột cho từng môn học của lớp: ĐTBmhk hoặc ĐTBmcn; môn nhận xét hiển thị `Đạt` / `Chưa đạt`)* | `Mức học tập` | `Mức rèn luyện` | `Danh hiệu` | `Nghỉ có phép` | `Nghỉ không phép` | `Tổng buổi nghỉ` | *(riêng bản `YEAR` có thêm cột `Kết quả xét lên lớp` + `Nhận xét GVCN`, bản học kỳ có `Nhận xét GVCN`)* — toàn bộ giá trị hiển thị tiếng Việt có dấu chuẩn TT22 (`Tốt`, `Khá`, `Đạt`, `Chưa đạt`, `Học sinh Xuất sắc`, `Học sinh Giỏi`, `Được lên lớp`, `Rèn luyện trong hè`, `Kiểm tra, đánh giá lại trong hè`, `Không được lên lớp`).

---

## 3. Phần C — Xuất Thời khóa biểu (`/api/v1/timetable/...`)

### 3.1. Xuất Thời khóa biểu theo phiên bản
- **Endpoint**: `GET /api/v1/timetable/versions/{versionId}/export?mode={CLASS|TEACHER|SCHOOL}&classId={optional}&teacherId={optional}`
  - Hỗ trợ thêm đường dẫn tiện lợi theo học kỳ cho trang xem TKB đã công bố:
    `GET /api/v1/timetable/export?termId={termId}&mode={CLASS|TEACHER|SCHOOL}&classId={optional}&teacherId={optional}` (tự lấy phiên bản `PUBLISHED` hiện hành của `termId`; nếu chưa có bản công bố → `404 TIMETABLE_PUBLISHED_NOT_FOUND`).
- **Tham số `mode`** (mặc định `CLASS`):
  - `CLASS`: **Theo lớp** — mỗi lớp 1 sheet riêng (`10A1`, `10A2`..., hoặc chỉ 1 sheet nếu truyền `classId`), lưới **Thứ 2 → Thứ 7** × **Tiết 1–5 Sáng & Tiết 1–5 Chiều** (kèm khung giờ), mỗi ô ghi `Tên môn\nGV: Họ tên\nP: Mã phòng`.
  - `TEACHER`: **Theo giáo viên** — Sheet đầu `"Tong hop GV"` (tổng số tiết/tuần và phân bổ theo thứ của từng GV) + các sheet lịch dạy chi tiết theo GV (hoặc 1 GV nếu truyền `teacherId`), ô ghi `Lớp - Tên môn (Phòng)`.
  - `SCHOOL`: **Tổng hợp toàn trường** — 1 sheet duy nhất `"Toan truong"` (hàng = Thứ 2..7 × Buổi Sáng/Chiều × Tiết 1..5; cột = tất cả các lớp `10A1..12A4`; ô = `Tên môn - GV (Phòng)`) để in khổ lớn dán bảng tin.
- **Quyền truy cập**:
  - Phiên bản **chưa công bố** (`DRAFT`, `SUBMITTED`, `APPROVED`, `ARCHIVED`): **chỉ Giáo vụ (`giao_vu`) và Ban Giám hiệu (`principal`, `hieu_truong`, `pho_hieu_truong`)** được xuất (`403` với các vai trò khác).
  - Phiên bản **đã công bố (`PUBLISHED`)**:
    - Giáo vụ, Ban Giám hiệu: xuất được mọi `mode` (`CLASS`, `TEACHER`, `SCHOOL`).
    - Giáo viên (`teacher`, `gv_bomon`, `gv_chunhiem`, `to_truong`, `to_pho`): xuất được `TEACHER` (của chính mình khi không truyền hoặc truyền đúng `teacherId` của mình; truyền GV khác → `403`), `CLASS` (lớp mình chủ nhiệm hoặc có phân công giảng dạy; truyền lớp ngoài phạm vi → `403`), và `SCHOOL` (bản công bố toàn trường).
    - Học sinh / Phụ huynh / Nhân viên không chuyên môn → `403`.
- **Tên file tải về**:
  - `mode=CLASS`: `tkb-theo-lop-hk<1|2>-<YYYYMMDD>.xlsx`
  - `mode=TEACHER`: `tkb-theo-giao-vien-hk<1|2>-<YYYYMMDD>.xlsx`
  - `mode=SCHOOL`: `tkb-toan-truong-hk<1|2>-<YYYYMMDD>.xlsx`

---

## 4. Phần D — Nhập / Xuất Excel Thư viện (`/api/v1/library/excel/...`)

> **Quyền truy cập chung cho cả 5 API mục 4**: Chỉ **Thủ thư (`thu_thu`)** và **Ban Giám hiệu (`principal`, `hieu_truong`, `pho_hieu_truong`)**. Mọi vai trò khác → `403 LIBRARY_FORBIDDEN`.

### 4.1. Tải tệp mẫu nhập danh mục sách giấy
- **Endpoint**: `GET /api/v1/library/excel/books/template`
- **Tên file tải về**: `mau-nhap-sach-thu-vien-<YYYYMMDD>.xlsx`
- **Cấu trúc tệp mẫu**:
  - Sheet 1 `"Danh muc sach"` (dòng 1–4 tiêu đề trường & hướng dẫn ngắn, dòng 6 là tiêu đề cột, từ dòng 7 để trống sẵn sàng cho thủ thư nhập):
    `STT` | `Tên sách (*)` | `Tác giả` | `Nhà xuất bản` | `Năm XB` | `ISBN` | `Thể loại (*)` | `Mã môn` | `Khối` | `Vị trí kệ` | `Số bản (*)` | `Nguồn sách`
  - Sheet 2 `"Huong dan & Vi du"`: giải thích giá trị hợp lệ và 3 dòng ví dụ mẫu:
    - `Thể loại (*)`: nhận mã hoặc tiếng Việt (`SGK` / `Sách giáo khoa`, `THAM_KHAO` / `Tham khảo`, `VAN_HOC` / `Văn học`, `KHOA_HOC` / `Khoa học`, `KY_NANG` / `Kỹ năng`).
    - `Mã môn` *(tùy chọn)*: mã môn chuẩn như `TOAN`, `VAN`, `ANH`, `LY`, `HOA`, `SINH`, `SU`, `DIA`, `GDCD`, `TIN_HOC`, `CONG_NGHE`, `QPAN`, `THE_DUC` (hoặc tên tiếng Việt tương ứng).
    - `Khối` *(tùy chọn)*: `10`, `11` hoặc `12`.
    - `Số bản (*)`: số nguyên từ `1` đến `200`.
    - `Nguồn sách` *(tùy chọn, mặc định `MUA`)*: `MUA` (`Mua mới`), `TANG` (`Tặng biếu`), `KHAC` (`Khác`).

### 4.2. Xem trước nhập danh mục sách giấy từ Excel
- **Endpoint**: `POST /api/v1/library/excel/books/import/preview`
- **Content-Type**: `multipart/form-data` (`file`: tệp `.xlsx`)
- **Quy tắc xử lý trùng & kiểm tra lỗi**:
  - **Trùng trong cùng tệp Excel**: 2 dòng trong cùng tệp có cùng `ISBN` (khác rỗng) hoặc cùng `(Tên sách, Tác giả)` → báo lỗi dòng trùng lặp ngay trong `errors[]` (`valid = false`).
  - **Trùng với đầu sách hiện có trong CSDL** (`deleted_at IS NULL`, khớp theo `ISBN` khác rỗng hoặc khớp `lower(title) + lower(authors)` khi không có ISBN): hợp lệ, gán `action = "ADD_COPIES"` (`actionLabel = "Cộng thêm bản sách vào đầu sách đã có"`), hiển thị `existingTitleId` và số bản hiện có.
  - **Đầu sách mới**: gán `action = "CREATE_TITLE"` (`actionLabel = "Tạo đầu sách mới"`).
  - **Lỗi dòng**: thiếu `Tên sách`, `Số bản` không nguyên hoặc ngoài `1..200`, `Năm XB` ngoài `1900..2100`, `Thể loại` không hợp lệ, `Khối` ngoài `10..12`, `Mã môn` không tồn tại.
- **Response (`200 OK`)**:
```json
{
  "data": {
    "previewToken": "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08",
    "valid": true,
    "canImport": true,
    "totalRows": 3,
    "validRowCount": 3,
    "errorRowCount": 0,
    "newTitlesCount": 2,
    "matchedExistingTitlesCount": 1,
    "totalCopiesToCreate": 12,
    "fileErrors": [],
    "rows": [
      {
        "rowNumber": 7,
        "title": "Chuyên đề bồi dưỡng Toán 10",
        "authors": "Trần Nam Dũng",
        "publisher": "NXB Giáo dục Việt Nam",
        "publishYear": 2025,
        "isbn": "978-604-0-39101-8",
        "category": "THAM_KHAO",
        "categoryLabel": "Sách tham khảo",
        "subjectId": "TOAN",
        "grade": 10,
        "shelfLocation": "Kệ A1-T2",
        "copiesCount": 5,
        "source": "MUA",
        "action": "CREATE_TITLE",
        "actionLabel": "Tạo đầu sách mới",
        "existingTitleId": null,
        "valid": true,
        "errors": []
      }
    ]
  }
}
```

### 4.3. Xác nhận nhập danh mục sách giấy từ Excel
- **Endpoint**: `POST /api/v1/library/excel/books/import/confirm`
- **Content-Type**: `multipart/form-data`
  - `file`: tệp `.xlsx`
  - `previewToken`: mã `previewToken` nhận được từ bước `preview` (`String`, bắt buộc)
- **Hành vi**: `@Transactional` tất cả-hoặc-không-gì:
  - Thiếu hoặc sai `previewToken` so với nội dung `file` → `400 Bad Request` (`PREVIEW_MISMATCH`).
  - Gửi lại cùng `previewToken` đã xác nhận thành công trước đó (chống bấm đúp / gửi lại cùng tệp) → `409 Conflict` (`ALREADY_IMPORTED`), không tạo trùng bản sách.
  - Nếu có bất kỳ lỗi nào → trả `422 Unprocessable Entity` (`IMPORT_VALIDATION_FAILED`), không tạo đầu sách hay bản sách nào.
  - Tự động sinh mã vạch không trùng cho từng bản sách mới theo định dạng `TVB-<titleId pad 4>-<số thứ tự pad 3>` (kiểm tra đối chiếu `book_copies.barcode` đảm bảo duy nhất 100%).
  - Ghi audit `BOOK_EXCEL_IMPORTED`.
- **Response (`200 OK`)**:
```json
{
  "data": {
    "createdTitles": 2,
    "updatedTitles": 1,
    "createdCopies": 12,
    "titleIds": [301, 302, 15]
  }
}
```

### 4.4. Xuất danh sách mượn quá hạn ra Excel
- **Endpoint**: `GET /api/v1/library/excel/overdue/export`
- **Tên file tải về**: `danh-sach-muon-qua-han-<YYYYMMDD>.xlsx`
- **Cấu trúc cột (Sheet `"Sach qua han"`)**:
  `STT` | `Đối tượng` | `Lớp / Đơn vị` | `Mã thẻ` | `Mã HS / CB` | `Họ và tên` | `Tên sách` | `Mã vạch` | `Ngày mượn` | `Hạn trả` | `Số ngày trễ` | `Trạng thái`

### 4.5. Xuất báo cáo thống kê thư viện ra Excel
- **Endpoint**: `GET /api/v1/library/excel/statistics/export`
- **Tên file tải về**: `thong-ke-thu-vien-<YYYYMMDD>.xlsx`
- **Cấu trúc 3 sheet**:
  1. `"Tong quan"`: Tổng đầu sách giấy, số bản sách theo trạng thái lưu thông (`Sẵn sàng`, `Đang mượn`, `Đặt trước`, `Báo mất`, `Thanh lý`) & tình trạng vật lý (`Mới`, `Tốt`, `Cũ`, `Hư hỏng`), số thẻ thư viện theo trạng thái, tổng kho sách số & lượt mượn sách số.
  2. `"Muon theo thang va lop"`: Thống kê số lượt mượn theo từng tháng (`YYYY-MM`) và thống kê số lượt mượn theo từng lớp học.
  3. `"Sach muon nhieu nhat"`: Top 20 đầu sách giấy có lượt mượn cao nhất (`STT`, `ISBN`, `Tên sách`, `Tác giả`, `Thể loại`, `Tổng số bản`, `Số bản sẵn sàng`, `Tổng lượt mượn`).
