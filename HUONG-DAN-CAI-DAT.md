> **Tài liệu prototype cũ, được giữ để tham chiếu.** Các lệnh Express/SQLite và `init:db` bên dưới không thuộc runtime hiện tại. Dùng [HUONG-DAN-TRIEN-KHAI.md](HUONG-DAN-TRIEN-KHAI.md) cho Java/React/Python; không cần XAMPP.

# HƯỚNG DẪN KHỞI CHẠY DỰ ÁN WEBSITE TRƯỜNG THPT PHAN VĂN HẾN

Dự án gồm Cổng Thông Tin Điện Tử, Hệ thống Quản Lý Giáo Viên (Sổ Chủ Nhiệm) và Cổng Học Sinh (6 Tab chức năng).

---

## 1. Yêu Cầu Trước Khi Cài Đặt
- Máy tính đã cài đặt **Node.js** (Khuyên dùng bản LTS từ 18.x hoặc 20.x trở lên).
  - Tải Node.js chính thức tại: https://nodejs.org/

---

## 2. Các Bước Khởi Chạy (Dành Cho Người Nhận File)

### Bước 1: Giải nén file ZIP
- Giải nén file `.zip` vào một thư mục trên máy tính (ví dụ: `D:\thptphanvanhen`).

### Bước 2: Mở Terminal trong thư mục dự án
- Mở thư mục dự án bằng **Visual Studio Code** (VS Code).
- Trên thanh menu của VS Code, chọn **Terminal** -> **New Terminal** (hoặc mở `cmd`/`PowerShell` tại thư mục này).

### Bước 3: Cài đặt các thư viện phụ thuộc (Dependencies)
Chạy lệnh sau và đợi khoảng 1 - 2 phút:
```bash
npm install
```

### Bước 4: Khởi tạo cơ sở dữ liệu mẫu (Chỉ cần chạy 1 lần)
Chạy lệnh sau để tạo sẵn tài khoản Admin, Giáo viên, Học sinh và dữ liệu bài tập mẫu:
```bash
npm run init:db
```

### Bước 5: Khởi động Backend & Frontend

Dự án cần chạy cả máy chủ dữ liệu (Backend) và giao diện (Frontend):

1. **Khởi động Máy chủ Dữ liệu (Backend API - Cổng 5000):**
   - Tại cửa sổ Terminal hiện tại, chạy:
     ```bash
     npm run server
     ```
   - Khi thấy dòng: `[BACKEND SERVER] THPT Phan Văn Hến API running on http://localhost:5000` là thành công.

2. **Khởi động Giao diện Web (Frontend Vite - Cổng 5173):**
   - Trong VS Code, bấm dấu **`+`** ở góc trên bên phải khung Terminal để **mở thêm một Terminal thứ 2**, sau đó chạy:
     ```bash
     npm run dev
     ```
   - Nhấn giữ phím `Ctrl` và click vào link: `http://localhost:5173/` để mở trên trình duyệt.

---

## 3. Các Đường Dẫn Xem Trực Tiếp Trên Trình Duyệt

- **Cổng thông tin chính thức & Đăng nhập phân quyền:**
  👉 `http://localhost:5173/`
- **Trang Quản Lý Giáo Viên & Sổ Chủ Nhiệm (Độc lập):**
  👉 `http://localhost:5173/teacher-dashboard.html`

---

## 4. Danh Sách Tài Khoản Phân Quyền Thử Nghiệm

| STT | Vai Trò Hệ Thống | Tên Đăng Nhập (Username) | Mật Khẩu | Quyền Hạn Chi Tiết |
| :---: | :--- | :--- | :--- | :--- |
| **1** | **Hiệu Trưởng (PRINCIPAL)** | `hieutruong_pvh` | `Hieutruong@2026Pvh` | **Bàn làm việc Hiệu trưởng:** Tổng quan chỉ đạo KPI, phê duyệt tin tức giáo viên gửi lên (duyệt/từ chối/yêu cầu sửa), quản lý & ban hành thông báo chính thức, theo dõi giáo viên & học sinh, báo cáo khảo thí & bảng vàng thành tích, quản lý lịch công tác BGH, cập nhật hồ sơ cá nhân. |
| **2** | **Quản Trị Hệ Thống (ADMIN)** | `admin_pvh` | `Admin@2026Pvh` | Quản trị kỹ thuật, quản lý tài khoản người dùng, phân quyền vai trò (RBAC), đặt lại mật khẩu và cấu hình hệ thống. |
| **3** | **Phòng Giáo Vụ** | `giaovu_pvh` | `Giaovu@2026Pvh` | Quản lý kế hoạch đào tạo, thời khóa biểu toàn trường, hồ sơ học sinh - giáo viên, thanh tra điểm số. |
| **4** | **Giáo Viên Chủ Nhiệm (12A1)** | `gv_chunhiem` | `Gvcn@2026Pvh` | Quản lý lớp 12A1, Sổ nhận xét học sinh (hạnh kiểm/chuyên cần), Bảng vàng danh hiệu, lịch dạy, giao bài tập và chấm bài. |
| **5** | **Giáo Viên Bộ Môn (Ngữ Văn)** | `gv_bomon` | `Gvbm@2026Pvh` | Lịch báo giảng bộ môn, nhập điểm kiểm tra bộ môn, giao bài tập và chấm bài tập, mở phòng Quiz trắc nghiệm. |
| **6** | **Cán Bộ Đoàn Trường** | `doan_truong` | `Doan@2026Pvh` | Đăng tin tức chuyên mục Đoàn thể, tổ chức hoạt động phong trào thanh niên, gửi thông báo Đoàn đến học sinh. |
| **7** | **Học Sinh** | `hs_tranthib` | `Hs@2026Pvh` | Tra cứu bảng điểm cá nhân, xem thời khóa biểu, làm và nộp bài tập về nhà, tham gia Quiz, gửi góp ý. |
