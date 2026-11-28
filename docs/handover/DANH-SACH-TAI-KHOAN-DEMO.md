# Danh sách tài khoản kiểm thử / demo — Hệ thống THPT Phan Văn Hớn

- **Địa chỉ truy cập duy nhất:** `http://127.0.0.1:5173` (Cổng trường công khai `/`, Thư viện số `/thu-vien-so/`, Cổng nội bộ `/login`, Thư viện minh chứng `/nghiem-thu/`).
- **Hộp thư thử nghiệm (Mailpit):** `http://127.0.0.1:8025` (nhận email kích hoạt, đặt lại mật khẩu, nhắc trả sách, thông báo mô phỏng).
- **Lưu ý dữ liệu:** Toàn bộ tài khoản dưới đây là **dữ liệu giả lập 100%** (email `@demo.example.test`, không có thông tin người thật). Mật khẩu chung toàn bộ dãy `demo_school_*` là **`Demo@2026`**.

---

## 1. Bảng đăng nhập nhanh theo từng vai trò (17 nhóm vai trò)

| STT | Vai trò | Tên đăng nhập | Mật khẩu | Phạm vi / Chức năng nổi bật để kiểm tra |
|---:|---|---|---|---|
| 1 | **Khách (chưa đăng nhập)** | *(không cần đăng nhập)* | — | Trang chính `/`, tin tự động 14 nguồn, Liên hệ hỏi đáp, Dịch vụ công, Thư viện `/thu-vien-so/`, Tra cứu tuyển sinh lớp 10 (K1/K2), Trợ lý AI công khai |
| 2 | **Hiệu trưởng (`hieu_truong`)** | `demo_school_staff_0043` | `Demo@2026` | Toàn trường: ký học bạ, duyệt TKB, duyệt nghỉ phép & dạy thay, đánh giá GV (`TT20/2018` → `TT30/2026`), khóa báo cáo Sở, kết chuyển năm học (xem trước), Trợ lý AI (phổ điểm, đơn chờ duyệt, công văn quá hạn) |
| 3 | **Phó Hiệu trưởng (`pho_hieu_truong`)** | `demo_school_staff_0044` *(hoặc `0045`)* | `Demo@2026` | Duyệt kế hoạch tổ chuyên môn cấp trường, duyệt TKB, ký học bạ, theo dõi kỳ thi, sổ đầu bài, thi đua |
| 4 | **Giáo vụ (`giao_vu`)** | `demo_school_staff_0046` | `Demo@2026` | Hồ sơ HS/cán bộ, khóa/mở sổ điểm TT22, xếp TKB tự động & kéo thả, duyệt tuần sổ đầu bài, xếp phòng thi tập trung (≤24 HS) & coi thi, tuyển sinh 6 bước & xếp lớp (≤45 HS), kiểm tra lại/rèn luyện hè, đăng ký & xét tốt nghiệp, báo cáo Sở |
| 5 | **Văn phòng (`van_phong`)** | `demo_school_staff_0047` *(hoặc `0048`)* | `Demo@2026` | Sổ công văn đi/đến & quá hạn, lịch công tác tuần, cơ sở vật chất (phòng, 400 thiết bị, đặt phòng, bảo trì, kiểm kê), hồ sơ hành chính một cửa, hỏi đáp Liên hệ, quản trị tin bài |
| 6 | **Thủ thư (`thu_thu`)** | `demo_school_staff_0049` | `Demo@2026` | Quầy mượn/trả sách giấy (`/portal/thu-vien`), duyệt đăng ký mượn, cấp/khóa/cấp lại thẻ thư viện, nhập sách Excel, xuất danh sách quá hạn & thống kê |
| 7 | **Kế toán (`ke_toan`)** | `demo_school_staff_0050` | `Demo@2026` | Khoản thu mô phỏng (học phí 0 đ miễn theo NQ 217/2025/QH15; BHYT & dịch vụ theo NĐ 238/2025/NĐ-CP), miễn giảm, ghi nhận thu thủ công, in biên lai A5, công nợ theo lớp & xuất Excel |
| 8 | **Nhân viên Y tế (`y_te`)** | `demo_school_staff_0051` | `Demo@2026` | Hồ sơ sức khỏe 504 HS (`TTLT 13/2016`, ghi audit khi đọc), khám định kỳ đầu năm, theo dõi thẻ BHYT, sổ lượt đến phòng y tế, thống kê BMI/cận thị |
| 9 | **Giám thị (`giam_thi`)** | `demo_school_staff_0052` | `Demo@2026` | Thi đua nề nếp lớp (7 tiêu chí, xếp hạng tuần liên kết sổ đầu bài), kỷ luật/chuyên cần, theo dõi vi phạm |
| 10 | **Cán bộ Tư vấn tâm lý (`tu_van_tam_ly`) + Tổ trưởng Toán (`to_truong`)** | `demo_school_staff_0001` | `Demo@2026` | **Tư vấn tâm lý bảo mật (`TT18/2025`)**: xem/ghi hồ sơ chi tiết có audit; **Tổ trưởng Toán**: duyệt kế hoạch tổ, 6 biên bản họp tổ (`K3 Đ13 TT15/2026`), duyệt đề chia sẻ VNHSGE; nhập điểm/sổ đầu bài/lịch coi thi/dạy thay |
| 11 | **Tổ phó chuyên môn (`to_pho`)** | `demo_school_staff_0002` | `Demo@2026` | Tổ phó Tổ Toán: soạn kế hoạch tổ, ghi biên bản họp tổ, ngân hàng đề, giảng dạy môn Toán |
| 12 | **Giáo viên chủ nhiệm (`gv_chunhiem` — lớp 12A1)** | `demo_school_staff_0033` | `Demo@2026` | Chủ nhiệm lớp **12A1** (năm học 2026–2027): chốt rèn luyện TT22, họp phụ huynh & biên bản, cảnh báo dị ứng y tế lớp (bị chặn xem bệnh án chi tiết 403), xem lịch tư vấn tối thiểu của lớp, tình hình khoản thu & thông báo lớp |
| 13 | **Giáo viên bộ môn (`teacher`)** | `demo_school_staff_0003` *(hoặc `0004..0006`)* | `Demo@2026` | Nhập điểm TX/GK/CK & thi bù lớp được phân công, xuất/nhập sổ điểm Excel, ghi & ký sổ đầu bài, lịch báo giảng A4, ngân hàng đề, nộp đơn nghỉ phép, xem phiếu đánh giá & BDTX 120 tiết của bản thân |
| 14 | **Bí thư Đoàn trường (`doan_truong`)** | `doan_truong` | `Staff@123` | Quản lý Đoàn trường, chi đoàn, hoạt động phong trào, thi đua nề nếp, câu lạc bộ học sinh (`CLB`) |
| 15 | **Học sinh đang học (lớp 12A1)** | `demo_school_student_0337` *(hoặc `0350`)* | `Demo@2026` | TKB cá nhân, điểm đã công bố & học bạ 3 năm, chuyên cần, thư viện số + mượn sách giấy, làm bài ôn tập VNHSGE, phiếu báo dự thi/SBD, đăng ký thi tốt nghiệp, khoản thu, sức khỏe cá nhân, lịch họp PH, CLB, lịch tư vấn cá nhân, Trợ lý AI |
| 16 | **Phụ huynh đã xác minh (con là HS `0337` — 12A1)** | `demo_school_guardian_0337` | `Demo@2026` | Chỉ xem dữ liệu con đã xác minh (`0337`): điểm, chuyên cần, TKB, khoản thu & biên lai, hồ sơ sức khỏe, RSVP họp phụ huynh, cài đặt kênh thông báo (`IN_APP` không tắt được), Trợ lý AI |
| 17 | **Admin kỹ thuật (`admin`)** | `admin` | `Admin@123456` | Quản trị người dùng, vai trò, khóa/mở tài khoản, nhật ký kiểm toán hệ thống — **bị chặn đọc điểm/hồ sơ học tập (PQ-04)** |

---

## 2. Tài khoản đặc biệt cho các ca biên kiểm thử

| Mục đích kiểm thử | Tên đăng nhập | Mật khẩu | Ý nghĩa |
|---|---|---|---|
| **HS có thẻ thư viện BỊ KHÓA (TV-03)** | `demo_school_student_0343` | `Demo@2026` | Thử mượn sách giấy → bị chặn do thẻ đang khóa |
| **HS có thẻ thư viện HẾT HẠN (TV-03)** | `demo_school_student_0349` | `Demo@2026` | Thử mượn sách giấy → bị chặn do thẻ đã hết hạn |
| **HS đã tốt nghiệp (khóa cũ)** | `demo_school_student_0001` *(dãy `0001..0336`)* | `Demo@2026` | Chỉ có học bạ các năm học trước (đã ký) |
| **HS có lịch sử vắng có phép năm trước** | `demo_school_student_0350` | `Demo@2026` | Dùng kiểm tra chuyên cần & AI hỏi chuyên cần năm học trước |
| **Tổ trưởng Ngữ văn (kiểm chặn chéo tổ)** | `demo_school_staff_0007` | `Demo@2026` | Mở tổ Toán bị chặn `403` (PQ-03) |

---

## 3. Quy ước toàn bộ dãy tài khoản trường mô phỏng (`demo_school_*` / `Demo@2026`)

### 3.1. Cán bộ & Giáo viên (`52` tài khoản: `demo_school_staff_0001` → `0052`)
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

### 3.2. Học sinh (`840` tài khoản: `demo_school_student_0001` → `0840`)
- **`0001` → `0336`:** 336 học sinh đã tốt nghiệp (2 khóa trước).
- **`0337` → `0504`:** 168 học sinh **Khối 12** (`12A1`: `0337..0378`, `12A2`: `0379..0420`, `12A3`: `0421..0462`, `12A4`: `0463..0504`).
- **`0505` → `0672`:** 168 học sinh **Khối 11** (`11A1`: `0505..0546`, `11A2`: `0547..0588`, `11A3`: `0589..0630`, `11A4`: `0631..0672`).
- **`0673` → `0840`:** 168 học sinh **Khối 10** (`10A1`: `0673..0714`, `10A2`: `0715..0756`, `10A3`: `0757..0798`, `10A4`: `0799..0840`).

### 3.3. Phụ huynh (`252` tài khoản đã xác minh)
- `demo_school_guardian_NNNN` với `NNNN` là các số lẻ trong dãy học sinh đang học (`0337, 0339, 0341, ..., 0839`), liên kết `VERIFIED` với đúng học sinh `demo_school_student_NNNN`.

### 3.4. Tài khoản nền `DemoDataSeeder` (dành cho lớp mẫu `DEMO-12A1/12A2` & E2E nền)
- `admin` / `Admin@123456` (Admin kỹ thuật)
- `doan_truong` / `Staff@123` (Bí thư Đoàn trường)
- `principal` / `Principal@123` · `giao_vu`, `giam_thi`, `van_phong`, `thu_thu` / `Staff@123`
- `gv_chunhiem`, `gv_bomon`, `gv_van`, `gv_lop_khac`, `gv_to_toan` / `Teacher@123`
- `student`, `student_other` / `Student@123` · `guardian`, `guardian_other`, `guardian_pending`, `guardian_rejected` / `Guardian@123`
