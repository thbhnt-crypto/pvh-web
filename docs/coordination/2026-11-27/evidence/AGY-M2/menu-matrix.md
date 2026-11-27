# Ma trận Menu & Tab theo 11 tài khoản demo — AGY-M2 (Phần B · Tiêu chí PQ-01, PQ-04)

- **Ngày kiểm chứng:** `2026-11-28`
- **Trình duyệt kiểm thật:** Microsoft Edge (`channel: 'msedge'`, cỡ `1440×900`) trên `http://127.0.0.1:5373` nối backend Java `8080`.
- **Dữ liệu thô trích xuất tự động từ DOM thật:** [`menu-matrix-raw.json`](menu-matrix-raw.json).

---

## 1. Bảng ma trận Menu thanh bên (`DashboardLayout`) cho 11 tài khoản demo

Ký hiệu: `✓` hiển thị · `—` ẩn trên giao diện theo đúng phạm vi vai trò (Kế hoạch 1 mục 2.3 & PQ-01, PQ-04).

| Mục menu (`DashboardLayout`) | `admin` | `principal` | `giao_vu` | `van_phong` | `thu_thu` | `doan_truong` | `giam_thi` | `gv_chunhiem` | `gv_bomon` | `student` | `guardian` |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| **Bàn làm việc tổng quan** (`/portal`) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| **Quản lý Người dùng & Quyền** (`/admin/nguoi-dung`) | ✓ | ✓ | — | — | — | — | — | — | — | — | — |
| **Phòng ban & Tổ chuyên môn** (`/admin/phong-ban`) | ✓ | ✓ | — | — | — | — | — | — | — | — | — |
| **Hồ sơ học sinh** (`/portal/ho-so-hoc-sinh`) | — | ✓ | ✓ | — | — | — | — | ✓ | ✓ | ✓ | ✓ |
| **Hồ sơ cán bộ** (`/portal/ho-so-can-bo`) | — | ✓ | ✓ | — | — | — | — | ✓ | ✓ | — | — |
| **Biên tập & xuất bản** (`/portal/noi-dung`) | ✓ | ✓ | ✓ | ✓ | — | ✓ | — | — | — | — | — |
| **Thư viện & Mượn sách** (`/portal/thu-vien`) | ✓ | ✓ | — | — | ✓ | — | — | ✓ | ✓ | ✓ | ✓ |
| **Hồ sơ một cửa & Góp ý** (`/portal/ho-so-hanh-chinh`) | — | ✓ | ✓ | ✓ | — | — | — | — | — | — | — |
| **Học vụ & Lớp học** (`/portal/hoc-vu`) | — | ✓ | ✓ | — | — | — | — | ✓ | ✓ | ✓ | ✓ |
| **Điểm danh & Chuyên cần** (`/portal/diem-danh`) | — | ✓ | ✓ | — | — | — | ✓ | ✓ | — | ✓ | ✓ |
| **Sổ điểm & Kế hoạch** (`/portal/so-diem`) | — | ✓ | ✓ | — | — | — | ✓ | ✓ | ✓ | ✓ | ✓ |
| **Học trực tuyến & Quiz** (`/portal/bai-tap`) | — | ✓ | ✓ | — | — | — | — | ✓ | ✓ | ✓ | ✓ |
| **Đoàn trường & Thi đua** (`/portal/doan-truong`) | — | ✓ | — | — | — | ✓ | ✓ | ✓ | — | ✓ | ✓ |
| **Báo cáo & Thống kê BGH** (`/portal/bao-cao`) | ✓ | ✓ | ✓ | — | — | — | ✓ | — | — | — | — |
| **Trợ lý AI Nhà trường** (`/portal/tro-ly-ai`) | — | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| **Nghiên cứu & Phiên bản AI** (`/portal/nghien-cuu-ai`) | ✓ | ✓ | — | — | — | — | — | — | — | — | — |
| **Hồ sơ cá nhân & Bảo mật** (`/ho-so`) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| **Tổng số mục hiển thị** | **8** | **17** | **12** | **5** | **4** | **5** | **7** | **11** | **9** | **10** | **10** |

> **Ghi chú tương thích V25:** Bộ lọc quyền `portalMenuAccess.ts` đã hỗ trợ sẵn các vai trò mới của V25 (`hieu_truong`, `pho_hieu_truong`, `to_truong`, `to_pho`, `ke_toan`, `y_te`) cùng các quyền hạt mịn (`STUDENT_RECORD_READ`, `STAFF_PROFILE_READ`, `ATTENDANCE_READ`, `TRANSCRIPT_READ`, `LIBRARY_CIRCULATION`, `LIBRARY_CARD_MANAGE`, `EXAM_BANK_WRITE/APPROVE`).

---

## 2. Chi tiết các Tab con bên trong từng phân hệ theo 11 tài khoản demo

| Tài khoản | Vai trò | Các phân hệ có Tab và danh sách Tab thực tế hiển thị trên trình duyệt |
|---|---|---|
| `admin` | Quản trị kỹ thuật | • **Thư viện & Mượn sách**: `Danh mục tài liệu` · `Yêu cầu mượn sách` · `Biên tập / Duyệt`<br>• **Báo cáo & Thống kê BGH**: `Hệ thống` · `Nhật ký` *(ẩn Báo cáo học vụ — đúng PQ-04)* |
| `principal` | Ban Giám hiệu | • **Thư viện & Mượn sách**: `Danh mục tài liệu` · `Yêu cầu mượn sách` · `Biên tập / Duyệt`<br>• **Học vụ & Lớp học**: `Học sinh` · `Lớp học` · `Năm học & học kỳ` · `Môn học` · `Phân công` · `Phụ huynh`<br>• **Điểm danh & Chuyên cần**: `Sổ điểm danh` · `Đơn xin phép` · `Theo dõi chuyên cần`<br>• **Sổ điểm & Kế hoạch**: `Bảng điểm lớp` · `Phê duyệt sửa điểm` · `Báo giảng` · `Giáo án` · `Coi thi` · `Công tác`<br>• **Học trực tuyến & Quiz**: `Bài tập & Bài nộp` · `Sổ nhận xét` · `Quiz trực tiếp & Ngân hàng` · `Chơi mà học` · `Vòng quay may mắn`<br>• **Đoàn trường & Thi đua**: `Tổng quan & Báo cáo` · `Chi đoàn & Đoàn viên` · `Hoạt động & Điểm danh` · `Thi đua` · `Bảng vàng` · `Thành tích` · `Tin & Video Đoàn`<br>• **Báo cáo & Thống kê BGH**: `Báo cáo học vụ` · `Nhật ký` |
| `giao_vu` | Giáo vụ | • **Học vụ & Lớp học**: `Học sinh` · `Lớp học` · `Năm học & học kỳ` · `Môn học` · `Phân công` · `Phụ huynh`<br>• **Điểm danh & Chuyên cần**: `Sổ điểm danh` · `Đơn xin phép` · `Theo dõi chuyên cần`<br>• **Sổ điểm & Kế hoạch**: `Bảng điểm lớp` · `Phê duyệt sửa điểm` · `Báo giảng` · `Giáo án` · `Coi thi` · `Công tác`<br>• **Học trực tuyến & Quiz**: `Bài tập & Bài nộp` · `Sổ nhận xét` · `Quiz trực tiếp & Ngân hàng` · `Chơi mà học` · `Vòng quay may mắn`<br>• **Báo cáo & Thống kê BGH**: `Báo cáo học vụ` |
| `van_phong` | Văn phòng | • Chỉ mở các phân hệ hành chính/nội dung (`Biên tập & xuất bản`, `Hồ sơ một cửa & Góp ý`, `Trợ lý AI Nhà trường`, `Hồ sơ cá nhân`); ẩn toàn bộ Học vụ, Điểm danh, Sổ điểm, Hồ sơ HS/cán bộ. |
| `thu_thu` | Thủ thư | • **Thư viện & Mượn sách**: `Danh mục tài liệu` · `Yêu cầu mượn sách` · `Biên tập / Duyệt`<br>• **Đã ẩn hoàn toàn**: `Học vụ & Lớp học`, `Điểm danh & Chuyên cần`, `Sổ điểm & Kế hoạch`, `Học trực tuyến & Quiz`, `Đoàn trường`, `Báo cáo BGH`, `Hồ sơ HS/cán bộ`. |
| `doan_truong` | Bí thư Đoàn trường | • **Đoàn trường & Thi đua**: `Tổng quan & Báo cáo` · `Chi đoàn & Đoàn viên` · `Hoạt động & Điểm danh` · `Thi đua` · `Bảng vàng` · `Thành tích` · `Tin & Video Đoàn` |
| `giam_thi` | Giám thị | • **Điểm danh & Chuyên cần**: `Sổ điểm danh` · `Đơn xin phép` · `Theo dõi chuyên cần`<br>• **Sổ điểm & Kế hoạch**: `Coi thi` · `Công tác` *(ẩn Bảng điểm lớp, Phê duyệt sửa điểm, Báo giảng, Giáo án)*<br>• **Đoàn trường & Thi đua**: `Thi đua` · `Bảng vàng` · `Thành tích`<br>• **Báo cáo & Thống kê BGH**: `Báo cáo học vụ` *(phần chuyên cần)* |
| `gv_chunhiem` | GV Chủ nhiệm | • **Thư viện & Mượn sách**: `Danh mục tài liệu` · `Yêu cầu mượn sách`<br>• **Học vụ & Lớp học**: `Học sinh` · `Lớp học` · `Năm học & học kỳ` · `Môn học` · `Phân công` *(ẩn xác minh Phụ huynh)*<br>• **Điểm danh & Chuyên cần**: `Sổ điểm danh` · `Đơn xin phép` · `Theo dõi chuyên cần`<br>• **Sổ điểm & Kế hoạch**: `Bảng điểm lớp` · `Phê duyệt sửa điểm` · `Báo giảng` · `Giáo án` · `Coi thi` · `Công tác`<br>• **Học trực tuyến & Quiz**: `Bài tập & Bài nộp` · `Sổ nhận xét` · `Quiz trực tiếp & Ngân hàng` · `Chơi mà học` · `Vòng quay may mắn`<br>• **Đoàn trường & Thi đua**: `Chi đoàn & Đoàn viên` · `Hoạt động & Điểm danh` · `Thi đua` · `Bảng vàng` · `Thành tích` |
| `gv_bomon` | GV Bộ môn | • **Thư viện & Mượn sách**: `Danh mục tài liệu` · `Yêu cầu mượn sách`<br>• **Học vụ & Lớp học**: `Học sinh` · `Lớp học` · `Năm học & học kỳ` · `Môn học` · `Phân công`<br>• **Sổ điểm & Kế hoạch**: `Bảng điểm lớp` · `Phê duyệt sửa điểm` · `Báo giảng` · `Giáo án` · `Coi thi` · `Công tác`<br>• **Học trực tuyến & Quiz**: `Bài tập & Bài nộp` · `Quiz trực tiếp & Ngân hàng` · `Chơi mà học` · `Vòng quay may mắn` *(ẩn Sổ nhận xét GVCN và ẩn Điểm danh)* |
| `student` | Học sinh | • **Thư viện & Mượn sách**: `Danh mục tài liệu` · `Yêu cầu mượn sách`<br>• **Học vụ & Lớp học**: chỉ còn `Học sinh` *(đã ẩn Lớp học, Năm học & học kỳ, Môn học, Phân công, Phụ huynh)*<br>• **Điểm danh & Chuyên cần**: `Đơn xin phép` · `Theo dõi chuyên cần` *(đã ẩn Sổ điểm danh)*<br>• **Sổ điểm & Kế hoạch**: chỉ còn `Điểm của bạn / con` *(đã ẩn Báo giảng, Giáo án, Coi thi, Công tác)*<br>• **Học trực tuyến & Quiz**: `Bài tập & Bài nộp` · `Sổ nhận xét` · `Quiz trực tiếp & Ngân hàng` · `Chơi mà học`<br>• **Đoàn trường & Thi đua**: `Thi đua` · `Bảng vàng` · `Thành tích`<br>• **Đã ẩn hoàn toàn**: `Báo cáo & Thống kê BGH`, `Hồ sơ cán bộ`, `Quản trị & Hệ thống`. |
| `guardian` | Phụ huynh | • **Thư viện & Mượn sách**: `Danh mục tài liệu` · `Yêu cầu mượn sách`<br>• **Học vụ & Lớp học**: `Học sinh` · `Phụ huynh` *(đã ẩn Lớp học, Năm học & học kỳ, Môn học, Phân công)*<br>• **Điểm danh & Chuyên cần**: `Đơn xin phép` · `Theo dõi chuyên cần` *(đã ẩn Sổ điểm danh)*<br>• **Sổ điểm & Kế hoạch**: chỉ còn `Điểm của bạn / con` *(đã ẩn Báo giảng, Giáo án, Coi thi, Công tác)*<br>• **Học trực tuyến & Quiz**: `Bài tập & Bài nộp` · `Sổ nhận xét`<br>• **Đoàn trường & Thi đua**: `Thi đua` · `Bảng vàng` · `Thành tích`<br>• **Đã ẩn hoàn toàn**: `Báo cáo & Thống kê BGH`, `Hồ sơ cán bộ`, `Quản trị & Hệ thống`. |
