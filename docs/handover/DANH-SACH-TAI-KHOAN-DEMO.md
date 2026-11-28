# Danh sách tài khoản kiểm thử / demo — Hệ thống THPT Phan Văn Hớn (Cập nhật M13)

- **Địa chỉ truy cập duy nhất:** `http://127.0.0.1:5173` (Cổng trường công khai `/`, Thư viện số `/thu-vien-so/`, Cổng nội bộ `/login`, Kích hoạt tài khoản lần đầu `/kich-hoat-tai-khoan`, Đăng ký phụ huynh `/dang-ky-phu-huynh`, Thư viện minh chứng `/nghiem-thu/`).
- **Hộp thư thử nghiệm (Mailpit):** `http://127.0.0.1:8025` (nhận email kích hoạt, đặt lại mật khẩu, nhắc trả sách, thông báo mô phỏng).
- **Lưu ý dữ liệu & đăng nhập M13:**
  - Toàn bộ tài khoản dưới đây là **dữ liệu giả lập 100%** (dải SĐT không gọi được `09000xxxxx`, email `@demo.example.test`, không có thông tin người thật).
  - **Ô đăng nhập thống nhất (`/login`):** *"Mã học sinh / Số điện thoại / Tên đăng nhập"*:
    - **Học sinh:** đăng nhập bằng **Mã học sinh** (ví dụ `DS-HS-0350`).
    - **Phụ huynh:** đăng nhập bằng **Số điện thoại trong hồ sơ gia đình** (ví dụ `0900033701`, chấp nhận cả dạng có dấu cách `0900 033 701` hoặc `+84900033701`).
    - **Cán bộ / Giáo viên / Nhân viên:** giữ nguyên `demo_school_staff_*`.
    - **Bí danh tương thích ngược:** Các tên cũ `demo_school_student_*` và `demo_school_guardian_*` vẫn đăng nhập được nhờ bảng `user_login_aliases`.
  - Mật khẩu chung toàn bộ tài khoản đã kích hoạt là **`Demo@2026`** (riêng 10 tài khoản chưa kích hoạt dùng mã kích hoạt một lần `KH-...` ở Mục 2, không có mật khẩu thô).

---

## 1. Bảng đăng nhập nhanh theo từng vai trò (17 nhóm vai trò)

| STT | Vai trò | Tên đăng nhập chính (M13) | Bí danh tương thích | Mật khẩu | Phạm vi / Chức năng nổi bật để kiểm tra |
|---:|---|---|---|---|---|
| 1 | **Khách (chưa đăng nhập)** | *(không cần đăng nhập)* | — | — | Trang chính `/`, tin tự động 14 nguồn, Liên hệ hỏi đáp, Dịch vụ công, Thư viện `/thu-vien-so/`, Tra cứu tuyển sinh lớp 10 (K1/K2), Trợ lý AI công khai, Đăng ký PH bằng OTP giả lập (`/dang-ky-phu-huynh`), Kích hoạt lần đầu (`/kich-hoat-tai-khoan`) |
| 2 | **Hiệu trưởng (`hieu_truong`)** | `demo_school_staff_0043` | — | `Demo@2026` | Toàn trường: ký học bạ, duyệt TKB, duyệt nghỉ phép & dạy thay, đánh giá GV (`TT20/2018` → `TT30/2026`), khóa báo cáo Sở, kết chuyển năm học (xem trước), quản lý tài khoản HS/PH, Trợ lý AI |
| 3 | **Phó Hiệu trưởng (`pho_hieu_truong`)** | `demo_school_staff_0044` *(hoặc `0045`)* | — | `Demo@2026` | Duyệt kế hoạch tổ chuyên môn cấp trường, duyệt TKB, ký học bạ, theo dõi kỳ thi, sổ đầu bài, thi đua |
| 4 | **Giáo vụ (`giao_vu`)** | `demo_school_staff_0046` | — | `Demo@2026` | **M13:** Quản lý thủ công HS/PH, gắn/gỡ liên kết, gửi lại liên kết kích hoạt, nhập/xuất hàng loạt Excel *"Danh sách HS + gia đình"* (`previewToken`), xuất bảng bàn giao GVCN (không mật khẩu); cùng hồ sơ, khóa/mở sổ điểm TT22, xếp TKB, duyệt sổ đầu bài, kỳ thi ≤24 HS, tuyển sinh ≤45 HS, kiểm tra lại, tốt nghiệp, báo cáo Sở |
| 5 | **Văn phòng (`van_phong`)** | `demo_school_staff_0047` *(hoặc `0048`)* | — | `Demo@2026` | Sổ công văn đi/đến & quá hạn, lịch công tác tuần, cơ sở vật chất (400 thiết bị, đặt phòng, bảo trì, kiểm kê), hồ sơ hành chính một cửa, hỏi đáp Liên hệ, quản trị tin bài |
| 6 | **Thủ thư (`thu_thu`)** | `demo_school_staff_0049` | — | `Demo@2026` | Quầy mượn/trả sách giấy (`/portal/thu-vien`), duyệt đăng ký mượn, cấp/khóa/cấp lại thẻ thư viện, nhập sách Excel, xuất danh sách quá hạn & thống kê |
| 7 | **Kế toán (`ke_toan`)** | `demo_school_staff_0050` | — | `Demo@2026` | Khoản thu mô phỏng (học phí 0 đ miễn theo NQ 217/2025/QH15; BHYT & dịch vụ theo NĐ 238/2025/NĐ-CP), miễn giảm, ghi nhận thu thủ công, in biên lai A5, công nợ theo lớp & xuất Excel |
| 8 | **Nhân viên Y tế (`y_te`)** | `demo_school_staff_0051` | — | `Demo@2026` | Hồ sơ sức khỏe 504 HS (`TTLT 13/2016`, ghi audit khi đọc), khám định kỳ đầu năm, theo dõi thẻ BHYT, sổ lượt đến phòng y tế, thống kê BMI/cận thị |
| 9 | **Giám thị (`giam_thi`)** | `demo_school_staff_0052` | — | `Demo@2026` | Thi đua nề nếp lớp (7 tiêu chí, xếp hạng tuần liên kết sổ đầu bài), kỷ luật/chuyên cần, theo dõi vi phạm |
| 10 | **Cán bộ Tư vấn tâm lý (`tu_van_tam_ly`) + Tổ trưởng Toán (`to_truong`)** | `demo_school_staff_0001` | — | `Demo@2026` | **Tư vấn tâm lý bảo mật (`TT18/2025`)**: xem/ghi hồ sơ chi tiết có audit; **Tổ trưởng Toán**: duyệt kế hoạch tổ, 6 biên bản họp tổ (`K3 Đ13 TT15/2026`), duyệt đề chia sẻ VNHSGE; nhập điểm/sổ đầu bài/coi thi |
| 11 | **Tổ phó chuyên môn (`to_pho`)** | `demo_school_staff_0002` | — | `Demo@2026` | Tổ phó Tổ Toán: soạn kế hoạch tổ, ghi biên bản họp tổ, ngân hàng đề, giảng dạy môn Toán |
| 12 | **Giáo viên chủ nhiệm (`gv_chunhiem` — lớp 12A1)** | `demo_school_staff_0033` | — | `Demo@2026` | Chủ nhiệm lớp **12A1**: **M13** duyệt/từ chối yêu cầu liên kết phụ huynh đúng lớp 12A1 (bị chặn 403 với lớp khác), duyệt đơn xin nghỉ phép của PH, xuất bảng bàn giao tài khoản lớp 12A1; chốt rèn luyện TT22, họp PH, cảnh báo dị ứng y tế lớp |
| 13 | **Giáo viên bộ môn (`teacher`)** | `demo_school_staff_0003` *(hoặc `0004..0006`)* | — | `Demo@2026` | Nhập điểm TX/GK/CK & thi bù lớp được phân công, xuất/nhập sổ điểm Excel, ghi & ký sổ đầu bài, lịch báo giảng A4, ngân hàng đề, nộp đơn nghỉ phép, xem phiếu đánh giá & BDTX 120 tiết |
| 14 | **Bí thư Đoàn trường (`doan_truong`)** | `doan_truong` | — | `Staff@123` | Quản lý Đoàn trường, chi đoàn, hoạt động phong trào, thi đua nề nếp, câu lạc bộ học sinh (`CLB`) |
| 15 | **Học sinh đang học (lớp 12A1)** | **`DS-HS-0350`** *(hoặc **`DS-HS-0337`**, **`DS-HS-0338`**)* | `demo_school_student_0350` | `Demo@2026` | Đăng nhập bằng **Mã HS**: TKB cá nhân, điểm đã công bố & học bạ 3 năm, chuyên cần, thư viện số + sách giấy, ôn tập VNHSGE, lịch thi/phòng/SBD, đăng ký tốt nghiệp, khoản thu, sức khỏe, CLB, tư vấn cá nhân, Trợ lý AI |
| 16 | **Phụ huynh 1 con (con: `DS-HS-0337` — 12A1)** | **`0900033701`** | `demo_school_guardian_0337` | `Demo@2026` | Đăng nhập bằng **SĐT**: Cổng **"Con tôi"** (điểm công bố, chuyên cần & số buổi nghỉ, TKB, lịch thi/SBD, khoản thu, thông báo, gửi đơn xin phép nghỉ học cho con, Trợ lý AI *"con tôi"*); bị chặn `403` với mọi HS khác |
| 16b | **Phụ huynh 2 con anh/chị em (`DS-HS-0339` 12A1 & `DS-HS-0674` 10A1)** | **`0900033901`** | `demo_school_guardian_0339` | `Demo@2026` | **M13 anh/chị em dùng chung 1 tài khoản PH:** đổi nhanh giữa 2 con bằng bộ chọn **"Chọn con"** ở đầu trang (điểm, TKB, lịch thi, khoản thu, điểm danh, đơn xin nghỉ phép riêng từng con) |
| 17 | **Admin kỹ thuật (`admin`)** | `admin` | — | `Admin@123456` | Quản trị người dùng, vai trò, khóa/mở tài khoản, nhật ký kiểm toán hệ thống — **bị chặn đọc điểm/hồ sơ học tập (PQ-04)** |

---

## 2. Tài khoản đặc biệt cho các ca biên kiểm thử (bao gồm M13)

| Mục đích kiểm thử | Tên đăng nhập chính | Bí danh | Mật khẩu / Mã kích hoạt | Ý nghĩa |
|---|---|---|---|---|
| **M13 — HS chưa kích hoạt (lớp 10A4)** | **`DS-HS-0835`** *(đến `DS-HS-0840`)* | `demo_school_student_0835` | Mã kích hoạt: **`KH-M13S-0835`** *(đến `0840`)* | Chưa đăng nhập được trước khi kích hoạt; vào `/kich-hoat-tai-khoan?code=KH-M13S-0835` đặt mật khẩu mới rồi đăng nhập ngay bằng `DS-HS-0835` |
| **M13 — PH chưa kích hoạt (lớp 10A4)** | **`0900083501`** *(đến `0900083801`)* | `demo_school_guardian_0835` | Mã kích hoạt: **`KH-M13P-0835`** *(đến `0838`)* | Kiểm thử luồng kích hoạt lần đầu của Phụ huynh qua mã/liên kết trên bảng bàn giao GVCN lớp 10A4 (không có mật khẩu thô) |
| **M13 — 6 PH có yêu cầu liên kết `PENDING` chờ GVCN duyệt** | **`0900099101`** .. **`0900099106`** | — | `Demo@2026` | SĐT ngoài hồ sơ gia đình, đang chờ GVCN 6 lớp duyệt: `12A1` (`0033` duyệt `DS-HS-0340`), `12A2` (`0034` duyệt `DS-HS-0382`), `11A1` (`0029` duyệt `DS-HS-0508`), `11A2` (`0030` duyệt `DS-HS-0550`), `10A1` (`0025` duyệt `DS-HS-0675`), `10A2` (`0026` duyệt `DS-HS-0717`) |
| **M13 — 25 cặp anh/chị em dùng chung 1 tài khoản PH** | **`0900033901`** .. **`0900038701`** *(số lẻ)* | `demo_school_guardian_0339..0387` | `Demo@2026` | Mỗi PH liên kết `VERIFIED` với 2 con ở Khối 12 (`DS-HS-0339..0387` lẻ) & Khối 10 (`DS-HS-0674..0722` chẵn) |
| **HS có thẻ thư viện BỊ KHÓA (TV-03)** | `DS-HS-0343` | `demo_school_student_0343` | `Demo@2026` | Thử mượn sách giấy → bị chặn do thẻ đang khóa |
| **HS có thẻ thư viện HẾT HẠN (TV-03)** | `DS-HS-0349` | `demo_school_student_0349` | `Demo@2026` | Thử mượn sách giấy → bị chặn do thẻ đã hết hạn |
| **HS đã tốt nghiệp (khóa cũ)** | `DS-HS-0001` *(dãy `0001..0336`)* | `demo_school_student_0001` | `Demo@2026` | Chỉ có học bạ các năm học trước (đã ký) |
| **Tổ trưởng Ngữ văn (kiểm chặn chéo tổ)** | `demo_school_staff_0007` | — | `Demo@2026` | Mở tổ Toán bị chặn `403` (PQ-03) |

---

## 3. Quy ước toàn bộ dãy tài khoản trường mô phỏng

### 3.1. Cán bộ & Giáo viên (`52` tài khoản: `demo_school_staff_0001` → `0052`, mật khẩu `Demo@2026`)
- **8 Tổ chuyên môn (42 giáo viên, `0001` → `0042`)** — người đầu mỗi tổ là **Tổ trưởng**, người thứ hai là **Tổ phó**:
  - **Tổ Toán (`TO_TOAN`):** `0001` (Tổ trưởng + Tư vấn tâm lý), `0002` (Tổ phó), `0003..0006`
  - **Tổ Ngữ văn (`TO_VAN`):** `0007` (Tổ trưởng), `0008` (Tổ phó), `0009..0012`
  - **Tổ Ngoại ngữ (`TO_NGOAI_NGU`):** `0013` (Tổ trưởng), `0014` (Tổ phó), `0015..0017`
  - **Tổ Tin học (`TO_TIN_HOC`):** `0018` (Tổ trưởng), `0019` (Tổ phó), `0020`
  - **Tổ Vật lí – Công nghệ (`TO_LY_CONG_NGHE`):** `0021` (Tổ trưởng), `0022` (Tổ phó), `0023..0025`
  - **Tổ Hóa – Sinh (`TO_HOA_SINH`):** `0026` (Tổ trưởng), `0027` (Tổ phó), `0028..0031`
  - **Tổ Sử – Địa – GDKT&PL (`TO_SU_DIA_KTPL`):** `0032` (Tổ trưởng), `0033` (Tổ phó), `0034..0037`
  - **Tổ GDTC – GDQP-AN (`TO_GDTC_GDQP`):** `0038` (Tổ trưởng), `0039` (Tổ phó), `0040..0042`
- **Giáo viên chủ nhiệm 12 lớp năm học 2026–2027:**
  - Khối 10: `10A1` (`0025`), `10A2` (`0026`), `10A3` (`0027`), `10A4` (`0028`)
  - Khối 11: `11A1` (`0029`), `11A2` (`0030`), `11A3` (`0031`), `11A4` (`0032`)
  - Khối 12: `12A1` (`0033`), `12A2` (`0034`), `12A3` (`0035`), `12A4` (`0036`)
- **Ban Giám hiệu & Khối Văn phòng / Hỗ trợ (`0043` → `0052`):**
  - `0043`: Hiệu trưởng · `0044`, `0045`: Phó Hiệu trưởng
  - `0046`: Giáo vụ · `0047`, `0048`: Văn phòng · `0049`: Thủ thư · `0050`: Kế toán · `0051`: Y tế · `0052`: Giám thị

### 3.2. Học sinh (`840` tài khoản: tên đăng nhập `DS-HS-0001` → `DS-HS-0840`, bí danh `demo_school_student_0001..0840`)
- **`DS-HS-0001` → `DS-HS-0336`:** 336 học sinh đã tốt nghiệp (2 khóa trước).
- **`DS-HS-0337` → `DS-HS-0504`:** 168 học sinh **Khối 12** (`12A1`: `0337..0378`, `12A2`: `0379..0420`, `12A3`: `0421..0462`, `12A4`: `0463..0504`).
- **`DS-HS-0505` → `DS-HS-0672`:** 168 học sinh **Khối 11** (`11A1`: `0505..0546`, `11A2`: `0547..0588`, `11A3`: `0589..0630`, `11A4`: `0631..0672`).
- **`DS-HS-0673` → `DS-HS-0840`:** 168 học sinh **Khối 10** (`10A1`: `0673..0714`, `10A2`: `0715..0756`, `10A3`: `0757..0798`, `10A4`: `0799..0840`; trong đó `0835..0840` chưa kích hoạt để demo).

### 3.3. Phụ huynh (`479` tài khoản đã xác minh phủ đủ 100% 504 học sinh + `6` tài khoản đang chờ GVCN duyệt)
- Quy tắc SĐT giả lập (không gọi được): mẹ của HS `DS-HS-0NNN` mang SĐT **`09000NNN01`**, cha mang SĐT **`09000NNN02`** (ví dụ HS `DS-HS-0350` → tài khoản PH `0900035001`).
- 25 cặp anh/chị em (`DS-HS-0339` & `DS-HS-0674`, ..., `DS-HS-0387` & `DS-HS-0722`) dùng chung 1 tài khoản phụ huynh (`0900033901` .. `0900038701`).
- Toàn bộ tài khoản phụ huynh chính vẫn hỗ trợ đăng nhập bằng bí danh cũ `demo_school_guardian_NNNN`.

### 3.4. Tài khoản nền `DemoDataSeeder` (dành cho lớp mẫu `DEMO-12A1/12A2` & E2E nền)
- `admin` / `Admin@123456` (Admin kỹ thuật)
- `doan_truong` / `Staff@123` (Bí thư Đoàn trường)
- `principal` / `Principal@123` · `giao_vu`, `giam_thi`, `van_phong`, `thu_thu` / `Staff@123`
- `gv_chunhiem`, `gv_bomon`, `gv_van`, `gv_lop_khac`, `gv_to_toan` / `Teacher@123`
- `student`, `student_other` / `Student@123` · `guardian`, `guardian_other`, `guardian_pending`, `guardian_rejected` / `Guardian@123`
