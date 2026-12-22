# Bảng Tài khoản Kiểm thử Thực tế trong CSDL (`thptphanvanhon_demo`)

- **Nguồn dữ liệu:** Truy vấn trực tiếp bảng `users`, `user_role_scopes` và `user_login_aliases` trên PostgreSQL 17 (`127.0.0.1:55432`, DB `thptphanvanhon_demo`) vào ngày **2026-12-08**.
- **Cảnh báo quan trọng:**
  1. Toàn bộ **52 tài khoản cán bộ/giáo viên/BGH** trong DB đã đổi tên đăng nhập từ `demo_school_staff_0001..0052` sang **`cb0001` → `cb0052`** (cập nhật `2026-11-28 22:41:56+07`).
  2. Bảng **`user_login_aliases` hiện trống (`0` dòng)** → **KHÔNG dùng** các bí danh cũ `demo_school_staff_*`, `demo_school_student_*`, `demo_school_guardian_*`.
  3. Trước khi chạy Codex, chạy `kiemthuUX/scripts/start-and-verify-env.ps1` để kiểm chứng thực tế `POST /api/v1/auth/login` cho toàn bộ danh sách này; kết quả được lưu tại `kiemthuUX/luu-vet/preflight-login-check.json`.

---

## 1. Danh sách 16 Vai trò Thực tế (+ Khách công khai)

| STT | Vai trò người dùng | Tên đăng nhập thực (DB) | Mật khẩu mặc định *(kiểm chứng khi chạy)* | Họ tên hiển thị (DB) | Trạng thái DB | Quyền (`user_role_scopes`) | Số menu | Kịch bản áp dụng |
|---:|---|---|---|---|---|---|---:|---|
| 0 | **Khách công khai** | *(Không đăng nhập)* | — | Khách ngoài trường | — | — | — | `S01`, `S20` |
| 1 | **Giáo vụ** *(Trọng tâm)* | **`cb0046`** | `Demo@2026` | Huỳnh Hữu Bảo | `ACTIVE` | `giao_vu(GLOBAL:*)` | **29** | `S01` → `S11` |
| 2 | **Hiệu trưởng (BGH)** | **`cb0043`** | `Demo@2026` | Đỗ Khánh Chi | `ACTIVE` | `hieu_truong(GLOBAL:*)` | **39** | `S12` |
| 3 | **Phó Hiệu trưởng (BGH)** | **`cb0044`** *(dự phòng: `cb0045`)* | `Demo@2026` | Võ Hoàng Nam | `ACTIVE` | `pho_hieu_truong(GLOBAL:*, DOMAIN:CHUYEN_MON)` | **37** | *(Đối chiếu BGH)* |
| 4 | **GV Bộ môn (thuần)** | **`cb0037`** | `Demo@2026` | Hồ Thị Hương | `ACTIVE` | `gv_bomon(GDCD, GD_DIA_PHUONG)`, `teacher(GLOBAL:*)` | **21** | `S13` |
| 5 | **GV Chủ nhiệm (lớp 12A1)** | **`cb0033`** *(GVCN thuần: `cb0034`)* | `Demo@2026` | Nguyễn Hồng Thảo | `ACTIVE` | `gv_chunhiem(CLASS:721)`, `to_pho(TO_SU_DIA_KTPL)`, `gv_bomon(SU, HDTN_HN)`, `teacher` | **30** | `S14` |
| 6 | **Tổ trưởng Toán + Tư vấn tâm lý** | **`cb0001`** | `Demo@2026` | Đỗ Ngọc Anh | `ACTIVE` | `to_truong(TO_TOAN)`, `tu_van_tam_ly(GLOBAL:*)`, `gv_chunhiem(CLASS:689)`, `gv_bomon(TOAN)` | **30** | `S15` |
| 7 | **Tổ phó chuyên môn (không CN)** | **`cb0039`** | `Demo@2026` | Võ Bảo Hà | `ACTIVE` | `to_pho(TO_GDTC_GDQP)`, `gv_bomon(THE_DUC)`, `teacher(GLOBAL:*)` | **21** | *(Đối chiếu tổ)* |
| 8 | **Cán bộ Văn phòng** | **`cb0047`** *(dự phòng: `cb0048`)* | `Demo@2026` | Nguyễn Hồng Vy | `ACTIVE` | `van_phong(GLOBAL:*)` | **9** | `S16` |
| 9 | **Kế toán** | **`cb0050`** | `Demo@2026` | Phạm Văn Hùng | `ACTIVE` | `ke_toan(GLOBAL:*)` | **7** | `S17` |
| 10 | **Nhân viên Y tế** | **`cb0051`** | `Demo@2026` | Mai Khánh Anh | `ACTIVE` | `y_te(GLOBAL:*)` | **7** | `S17` |
| 11 | **Thủ thư** | **`cb0049`** | `Demo@2026` | Huỳnh Thanh Thảo | `ACTIVE` | `thu_thu(GLOBAL:*)` | **7** | `S18` |
| 12 | **Giám thị** | **`cb0052`** | `Demo@2026` | Trần Đức Đạt | `ACTIVE` | `giam_thi(GLOBAL:*)` | **11** | `S18` |
| 13 | **Bí thư Đoàn trường** | **`doan_truong`** | `Staff@123` | Đặng Hoàng Nam | `ACTIVE` | `doan_truong(GLOBAL:*)` | **9** | `S18` |
| 14 | **Phụ huynh (2 con 12A1 & 10A1)** | **`0900033901`** *(1 con: `0900033701`)* | `Demo@2026` | Mai Thanh My | `ACTIVE` | `guardian` | **20** | `S19` |
| 15 | **Học sinh (lớp 12A1)** | **`DS-HS-0350`** *(dự phòng: `DS-HS-0337`)* | `Demo@2026` | Trần Minh Hương | `ACTIVE` | `student` (`code = HS-0350`) | **22** | `S19` |
| 16 | **Admin kỹ thuật** | **`admin`** | `Admin@123456` | Quản trị hệ thống | `ACTIVE` | `admin(GLOBAL:*)` | **8** | `S20` |

---

## 2. Tài khoản nền dự phòng (cùng đang `ACTIVE` trong `thptphanvanhon_demo`)

Chỉ dùng khi cần đối chiếu thêm bộ dữ liệu lớp mẫu nhỏ (`DEMO-12A1`/`DEMO-12A2`):
- `principal` (*Nguyễn Văn Hùng*), `giao_vu` (*Trần Thị Minh Hạnh*), `giam_thi` (*Lê Quốc Bảo*), `van_phong` (*Phạm Thị Thu Hà*), `thu_thu` (*Võ Ngọc Lan*), `gv_chunhiem` (*Nguyễn Thị Kim Dung*), `gv_bomon` (*Trần Quốc Huy*), `student` (*Nguyễn Gia Bảo*), `guardian` (*Nguyễn Văn Thành*).

---

## 3. Quy tắc Đổi Tài khoản Sạch trên Playwright MCP

Khi chuyển từ kịch bản của vai trò này sang vai trò kế tiếp:
1. Bấm vào **nút Tài khoản ở góc trên bên phải** của thanh tiêu đề.
2. Chọn **Đăng xuất phiên làm việc** và chờ hệ thống chuyển về màn hình đăng nhập.
3. Kiểm tra ô đăng nhập đã trống, nhập đúng `username` & mật khẩu của vai trò tiếp theo.
4. Nếu vì bất kỳ lỗi giao diện nào mà không thấy nút Đăng xuất → ghi ngay đó là **lỗi UX nghiêm trọng**, sau đó mới xóa cookie/truy cập `/login` để tiếp tục.
