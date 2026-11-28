# Hướng dẫn Sử dụng Hệ thống Quản lý Trường THPT Phan Văn Hớn (`HUONG-DAN-SU-DUNG.md`)

- **Phiên bản tài liệu:** `1.0` — Cập nhật **28/11/2026** (bao phủ đầy đủ **KH1–KH6 & M13 Tài khoản HS/PH**)
- **Địa chỉ truy cập duy nhất:** `http://127.0.0.1:5173`
  - Trang chủ công khai: `http://127.0.0.1:5173/`
  - Thư viện số nhà trường: `http://127.0.0.1:5173/thu-vien-so/`
  - Cổng đăng nhập nội bộ: `http://127.0.0.1:5173/login`
  - Kích hoạt tài khoản lần đầu: `http://127.0.0.1:5173/kich-hoat-tai-khoan`
  - Phụ huynh tự đăng ký bằng SĐT: `http://127.0.0.1:5173/dang-ky-phu-huynh`
  - Hộp thư thử nghiệm Mailpit (nhận mã kích hoạt / đặt lại mật khẩu): `http://127.0.0.1:8025`
  - Thư viện ảnh & video minh chứng nghiệm thu: `http://127.0.0.1:5173/nghiem-thu/`
- **Lưu ý dữ liệu:** Toàn bộ dữ liệu trong bản bàn giao là **dữ liệu mô phỏng 100%** (email đuôi `@demo.example.test`, SĐT dải `09000xxxxx`, mật khẩu demo mặc định **`Demo@2026`** — không chứa dữ liệu thật hay khóa bí mật).

---

## Mục lục nhanh
1. [Đăng nhập, Kích hoạt tài khoản lần đầu & Bảo mật (M13)](#1-đăng-nhập-kích-hoạt-tài-khoản-lần-đầu--bảo-mật-m13)
2. [Hướng dẫn nhanh theo 16 nhóm vai trò](#2-hướng-dẫn-nhanh-theo-16-nhóm-vai-trò)
3. [Hướng dẫn chi tiết từng phân hệ nghiệp vụ (KH1–KH6 & M13)](#3-hướng-dẫn-chi-tiết-từng-phân-hệ-nghiệp-vụ-kh1kh6--m13)
4. [Trợ lý AI Nhà trường 3 tầng & Nguyên tắc bảo mật dữ liệu](#4-trợ-lý-ai-nhà-trường-3-tầng--nguyên-tắc-bảo-mật-dữ-liệu)
5. [Lưu ý pháp lý hiện hành & Quy ước chung](#5-lưu-ý-pháp-lý-hiện-hành--quy-ước-chung)

---

## 1. Đăng nhập, Kích hoạt tài khoản lần đầu & Bảo mật (M13)

### 1.1. Đăng nhập một ô thống nhất (`/login`)
Hệ thống sử dụng **duy nhất 01 ô đăng nhập** `"Mã học sinh / Số điện thoại / Tên đăng nhập"`:
- **Học sinh:** nhập **Mã học sinh** (ví dụ `DS-HS-0350`, không phân biệt chữ hoa/thường; vẫn giữ bí danh tương thích `demo_school_student_0350`).
- **Phụ huynh:** nhập **Số điện thoại 10 chữ số** (ví dụ `0900033901`; hệ thống tự chuẩn hóa khoảng trắng, dấu gạch hoặc tiền tố `+84`; vẫn giữ bí danh tương thích `demo_school_guardian_0339`).
- **Cán bộ, Giáo viên, Nhân viên, Quản trị:** nhập tên đăng nhập được cấp (ví dụ `demo_school_staff_0043`, `demo_school_staff_0046`, `admin`).
- **Chống dò tài khoản & khóa tạm thời:** Sai mật khẩu, tài khoản chưa kích hoạt hoặc không tồn tại đều hiển thị cùng một thông báo thống nhất `"Tên đăng nhập hoặc mật khẩu không chính xác"`. Nhập sai liên tiếp 5 lần sẽ tự khóa 15 phút.

![Đăng nhập một ô duy nhất bằng Mã HS, SĐT phụ huynh hoặc tên đăng nhập](../acceptance/2026-11-28/evidence/TK/TK-M13-01_01_R-KH_1440_dang-nhap-mot-o-ma-hs-sdt-ph.png)

### 1.2. Kích hoạt tài khoản lần đầu (`/kich-hoat-tai-khoan`)
Áp dụng cho học sinh và phụ huynh được nhà trường tạo sẵn tài khoản từ hồ sơ nhập học / Excel 17 cột (không bao giờ phát mật khẩu văn bản thường):
1. Mở liên kết kích hoạt nhận từ bảng bàn giao của GVCN hoặc email Mailpit (`/kich-hoat-tai-khoan?code=KH-...`), hoặc bấm **"Kích hoạt tài khoản lần đầu"** trên trang `/login` rồi nhập mã `KH-...`.
2. Hệ thống hiển thị tên đăng nhập, họ tên, vai trò và hạn kích hoạt.
3. Nhập **Mật khẩu mới (tối thiểu 8 ký tự)** và xác nhận → bấm **"Kích hoạt tài khoản"**. Mã kích hoạt chỉ dùng một lần.

![Trang kích hoạt tài khoản lần đầu bằng mã một lần không lộ mật khẩu](../acceptance/2026-11-28/evidence/TK/TK-M13-01_03_R-KH_1440_trang-kich-hoat-tai-khoan-lan-dau.png)

### 1.3. Phụ huynh tự đăng ký mới bằng SĐT + OTP (`/dang-ky-phu-huynh`)
Áp dụng khi số điện thoại phụ huynh chưa có trong hồ sơ gia đình của con (**không cần nhớ hay nhập ID học sinh nội bộ**):
1. **Bước 1:** Nhập số điện thoại 10 chữ số → bấm **"Gửi mã OTP xác nhận"** (ở môi trường kiểm thử nội bộ, khung thông báo hiển thị trực tiếp mã OTP mô phỏng 6 chữ số, không gửi SMS thật).
2. **Bước 2:** Nhập mã OTP, họ tên phụ huynh, mật khẩu, **Mã học sinh** (ví dụ `DS-HS-0350`), **Ngày sinh của con** và **Quan hệ** (`Mẹ / Cha / Người giám hộ / Khác`).
3. Nếu SĐT đã có trong hồ sơ gia đình của đúng học sinh đó → liên kết được xác nhận (**Đã xác nhận**) ngay lập tức; nếu chưa có → tài khoản được tạo và yêu cầu liên kết chuyển vào hàng chờ **GVCN lớp của con** đối chiếu xác nhận.

![Phụ huynh tự đăng ký 2 bước bằng SĐT, OTP mô phỏng, Mã HS và Ngày sinh con](../acceptance/2026-11-28/evidence/TK/TK-M13-03_01_R-KH_1440_tu-dang-ky-phu-huynh-otp-mo-phong.png)

---

## 2. Hướng dẫn nhanh theo 16 nhóm vai trò

| Nhóm vai trò | Tài khoản mẫu (Mật khẩu `Demo@2026`) | Các thao tác chính thường ngày |
|---|---|---|
| **1. Khách (không đăng nhập)** | *(không cần đăng nhập)* | Đọc trang chủ `/`, tin tức tự động 14 nguồn, gửi hỏi đáp Liên hệ, nộp hồ sơ một cửa `/dich-vu-cong`, đọc sách trên Thư viện số `/thu-vien-so/`, tra cứu kết quả tuyển sinh lớp 10 `/tuyen-sinh/xac-nhan-nhap-hoc`, hỏi Trợ lý AI công khai về giới thiệu trường & quy chế. |
| **2. Học sinh** | `DS-HS-0350` *(bí danh `demo_school_student_0350`)* | Xem hồ sơ cá nhân, Thời khóa biểu (`/portal/thoi-khoa-bieu`), điểm đã công bố & Học bạ 3 năm (`/portal/hoc-ba`), chuyên cần & gửi đơn xin nghỉ (`/portal/diem-danh`), đọc sách số & đăng ký mượn sách giấy (`/portal/thu-vien`), làm bài ôn tập VNHSGE (`/portal/ngan-hang-de`), xem phiếu báo dự thi/SBD (`/portal/ky-thi`), đăng ký thi tốt nghiệp (`/portal/tot-nghiep`), xem khoản thu (`/portal/khoan-thu`), sức khỏe cá nhân (`/portal/y-te`), câu lạc bộ (`/portal/cau-lac-bo`), đặt lịch tư vấn tâm lý (`/portal/tu-van-tam-ly`), hỏi Trợ lý AI. |
| **3. Phụ huynh** | `0900033901` *(2 con: `DS-HS-0339` 12A1 & `DS-HS-0674` 10A1)* hoặc `0900033701` *(1 con `DS-HS-0337`)* | Mở ngay **Cổng "Con tôi"** (`/portal` hoặc `/portal/con-toi`), dùng bộ chọn **"Chọn con"** ở đầu trang để chuyển giữa các con; xem 6 chỉ số tổng hợp (điểm đã công bố, số buổi vắng, lịch thi & SBD, khoản thu, đơn xin nghỉ, thông báo chưa đọc); **gửi/hủy đơn xin nghỉ phép trực tiếp** cho GVCN; xem Học bạ, TKB, Y tế, RSVP họp phụ huynh (`/portal/hop-phu-huynh`), cài đặt kênh thông báo (`/portal/thong-bao`, kênh nội bộ không tắt được), hỏi Trợ lý AI `"con tôi"`. |
| **4. Giáo viên bộ môn** | `demo_school_staff_0003` | Nhập điểm TX/GK/CK & thi bù lớp được phân công (`/portal/so-diem`), xuất/nhập sổ điểm Excel 2 bước; ghi & ký **Sổ đầu bài**, xuất **Lịch báo giảng A4** (`/portal/so-dau-bai`); soạn câu hỏi/đề ôn tập VNHSGE (`/portal/ngan-hang-de`); xem lịch coi thi (`/portal/ky-thi`); đặt phòng chức năng (`/portal/co-so-vat-chat`); nộp đơn nghỉ phép (`/portal/nghi-phep`); xem phiếu tự đánh giá & BDTX 120 tiết (`/portal/danh-gia-gv`). |
| **5. Giáo viên chủ nhiệm** | `demo_school_staff_0033` *(lớp 12A1)* | Mọi quyền của GVBM + quản lý lớp chủ nhiệm: **xác nhận/từ chối liên kết phụ huynh lớp mình** & **xuất bảng bàn giao tài khoản lớp (.xlsx không mật khẩu)** (`/portal/tai-khoan-hs-ph`); điểm danh & duyệt đơn xin nghỉ học của HS (`/portal/diem-danh`); chốt rèn luyện & nhận xét học bạ TT22 (`/portal/so-diem`, `/portal/hoc-ba`); tổ chức **Họp phụ huynh** & ghi biên bản (`/portal/hop-phu-huynh`); xem **cảnh báo dị ứng y tế lớp** (bị chặn xem bệnh án chi tiết 403); xem lịch tư vấn tối thiểu của lớp; theo dõi khoản thu & thi đua nề nếp lớp. |
| **6. Tổ trưởng / Tổ phó chuyên môn** | `demo_school_staff_0001` *(Tổ trưởng Toán)* · `0002` *(Tổ phó)* | Quản lý **Tổ chuyên môn** (`/portal/to-chuyen-mon`): soạn/duyệt kế hoạch tổ, lập biên bản sinh hoạt tổ định kỳ (≥ 1 lần/2 tuần theo khoản 3 Điều 13 TT15/2026); kiểm tra sổ đầu bài & kế hoạch bài dạy giáo viên trong tổ; duyệt câu hỏi chia sẻ Ngân hàng đề; tổ trưởng đánh giá giáo viên trong tổ. |
| **7. Giáo vụ** | `demo_school_staff_0046` | Trung tâm điều phối học vụ toàn trường: **Quản lý Tài khoản HS & PH + Nhập/Xuất Excel 17 cột + Cấp lại mã kích hoạt** (`/portal/tai-khoan-hs-ph`); Học vụ & phân công (`/portal/hoc-vu`); **Tuyển sinh lớp 10 (6 bước)** (`/portal/tuyen-sinh`); **Kết chuyển năm học** (`/portal/ket-chuyen`); xếp & công bố **Thời khóa biểu** (`/portal/thoi-khoa-bieu`); duyệt tuần **Sổ đầu bài**; tổ chức **Kỳ thi tập trung** (phòng ≤24 HS, giám thị, SBD, đồng bộ điểm); **Kiểm tra lại & rèn luyện hè** (`/portal/kiem-tra-lai`); **Xét tốt nghiệp THPT** (`/portal/tot-nghiep`); **Báo cáo thống kê Sở** (`/portal/bao-cao-so`). |
| **8. Ban Giám hiệu (Hiệu trưởng / Phó HT)** | `demo_school_staff_0043` *(Hiệu trưởng)* · `0044` *(Phó HT)* | Giám sát tổng quan toàn trường (`/portal`, `/portal/bao-cao`); phê duyệt TKB, ký phê duyệt Học bạ số; duyệt **Nghỉ phép GV & phân công dạy thay** (`/portal/nghi-phep`); **Đánh giá chuẩn GV (`TT20/2018` → `TT30/2026`)** (`/portal/danh-gia-gv`); chốt & khóa kỳ **Báo cáo gửi Sở** (`/portal/bao-cao-so`); phê duyệt xếp lớp tuyển sinh, kết chuyển năm học, xét tốt nghiệp; xem báo cáo Trợ lý AI toàn trường. |
| **9. Văn phòng** | `demo_school_staff_0047` | **Văn thư đi/đến, công văn quá hạn & Lịch công tác tuần** (`/portal/van-thu`); **Cơ sở vật chất & 400 thiết bị** (phòng, tài sản, đặt phòng, bảo trì, kiểm kê) (`/portal/co-so-vat-chat`); **Hồ sơ hành chính một cửa & hỏi đáp Liên hệ** (`/portal/ho-so-hanh-chinh`); biên tập & xuất bản tin bài (`/portal/noi-dung`). |
| **10. Kế toán** | `demo_school_staff_0050` | **Khoản thu & Miễn giảm** (`/portal/khoan-thu`): thiết lập danh mục thu (học phí công lập = 0 đ theo NQ 217/2025/QH15; BHYT & dịch vụ minh họa theo NĐ 238/2025/NĐ-CP), áp dụng miễn giảm, lập phiếu thu, ghi nhận nộp tiền thủ công, in biên lai A5, xuất Excel công nợ theo lớp. |
| **11. Nhân viên Y tế học đường** | `demo_school_staff_0051` | **Y tế học đường** (`/portal/y-te`, theo TTLT 13/2016): quản lý 504 hồ sơ sức khỏe nhạy cảm (mọi lượt đọc ghi `audit_logs`), nhập kết quả khám định kỳ đầu năm, quản lý thẻ BHYT, ghi sổ lượt đến phòng y tế, xem thống kê BMI / cận thị. |
| **12. Thủ thư** | `demo_school_staff_0049` | **Thư viện & Mượn sách** (`/portal/thu-vien`): quầy giao/trả sách giấy bằng mã thẻ + mã vạch bản sách, duyệt yêu cầu đặt mượn, cấp/khóa/cấp lại thẻ thư viện, nhập danh mục sách Excel, xuất danh sách quá hạn & thống kê mượn trả. |
| **13. Giám thị** | `demo_school_staff_0052` | **Thi đua nề nếp lớp** (`/portal/thi-dua`): chấm điểm 7 tiêu chí hằng tuần (liên kết tiết sổ đầu bài M8), xếp hạng tuần/tháng; theo dõi chuyên cần, kỷ luật & nề nếp học sinh (`/portal/diem-danh`). |
| **14. Bí thư Đoàn trường** | `doan_truong` *(mật khẩu `Staff@123`)* | **Đoàn trường & Phong trào** (`/portal/doan-truong`): quản lý chi đoàn, kế hoạch hoạt động phong trào, điểm danh đoàn viên; quản lý 8 **Câu lạc bộ học sinh** (`/portal/cau-lac-bo`) và thi đua nề nếp. |
| **15. Cán bộ Tư vấn tâm lý** | `demo_school_staff_0001` *(kiêm Tổ trưởng Toán)* | **Tư vấn tâm lý học đường** (`/portal/tu-van-tam-ly`, theo TT18/2025/TT-BGDĐT): tiếp nhận lịch hẹn từ HS / giới thiệu của GVCN, ghi biên bản & kế hoạch hỗ trợ trong kho bảo mật cách ly hoàn toàn (chỉ người được phân công đọc được, mọi lượt đọc ghi `audit_logs` không chứa nội dung tư vấn, không bao giờ gửi ra AI hay SMS/Email). |
| **16. Quản trị viên kỹ thuật** | `admin` *(mật khẩu `Admin@123456`)* | **Quản lý Người dùng & Phân quyền** (`/admin/nguoi-dung`), **Phòng ban & Tổ chuyên môn** (`/admin/phong-ban`), xem nhật ký kiểm toán & cấu hình hệ thống. **Lưu ý nguyên tắc PQ-04:** Admin kỹ thuật bị chặn mặc định không đọc điểm số hay hồ sơ học tập/y tế/tư vấn của học sinh. |

---

## 3. Hướng dẫn chi tiết từng phân hệ nghiệp vụ (KH1–KH6 & M13)

### 3.1. Cổng thông tin công khai & Dịch vụ công (KH1 — `/`, `/dich-vu-cong`)
- **Trang chủ `/`:** Hiển thị banner, tin tức tự động tổng hợp từ 14 nguồn ngành giáo dục (Bộ GD&ĐT, Sở GD&ĐT TP.HCM, báo giáo dục…), lịch công tác công khai, giới thiệu trường và chuyên mục Tuyển sinh lớp 10.
- **Dịch vụ công `/dich-vu-cong`:** Phụ huynh/học sinh gửi yêu cầu xác nhận học sinh, chuyển trường hoặc hỏi đáp công khai có mã bảo vệ chống spam; Văn phòng xử lý tại `/portal/ho-so-hanh-chinh`.

![Trang chủ cổng thông tin công khai Trường THPT Phan Văn Hớn](../acceptance/2026-11-28/evidence/CT/CT-01_01_R-KH_1440_trang-chu-chua-dang-nhap.png)

### 3.2. Thư viện số & Thư viện sách giấy (KH1/KH3 — `/thu-vien-so/`, `/portal/thu-vien`)
- **Thư viện số `/thu-vien-so/`:** Tra cứu và đọc trực tuyến 190 đầu sách Global Digital Library, 219 sách giáo khoa CT 2018 (`taphuan.nxbgd.vn`) và 8 giáo trình OpenStax qua proxy Java an toàn (0 lưu lậu nội dung sách).
- **Thư viện sách giấy `/portal/thu-vien`:** Học sinh/GV tra cứu 300 đầu sách (1.000 bản), gửi yêu cầu đặt mượn; Thủ thư quét mã thẻ + mã vạch bản sách để giao sách, ghi nhận trả sách, khóa/mở thẻ (chặn mượn khi thẻ khóa hoặc hết hạn) và xuất báo cáo quá hạn Excel.

![Thủ thư xuất danh sách quá hạn và thống kê thư viện](../acceptance/2026-11-28/evidence/TV/MUO-01_01_R-THU_1440_xuat-danh-sach-qua-han-va-thong-ke-excel.png)

### 3.3. Quản lý Tài khoản Học sinh & Phụ huynh (M13 — `/portal/tai-khoan-hs-ph`, `/portal/con-toi`)
- **Giáo vụ / BGH (`/portal/tai-khoan-hs-ph`):**
  1. *Tab Tài khoản Học sinh & Gia đình:* lọc theo năm học/lớp/khối/trạng thái kích hoạt (`Đã kích hoạt`, `Chưa kích hoạt`, `Đang khóa`); bấm **"Thêm học sinh & gia đình"** để tạo đồng thời hồ sơ HS (mã HS tự sinh hoặc tự nhập) + hồ sơ cha/mẹ/người giám hộ + đồng bộ tài khoản PH (anh/chị em cùng SĐT tự dùng chung 1 tài khoản PH); bấm **"Cấp lại kích hoạt"** để sinh mã một lần mới (không bao giờ hiển thị mật khẩu).
  2. *Tab Tài khoản Phụ huynh & Liên kết:* lọc nhanh **"Chỉ PH có ≥ 2 con (anh/chị em)"**, thêm/sửa tài khoản PH, gắn thủ công liên kết `VERIFIED` hoặc gỡ liên kết kèm lý do (ghi `audit_logs`).
  3. *Tab Nhập / Xuất Excel & Bàn giao GVCN:* tải mẫu **17 cột** (`Danh sach HS - Gia dinh`), xuất danh sách lớp ra đúng mẫu 17 cột, chọn tệp `.xlsx` → **"Xem trước & Kiểm tra lỗi"** (báo lỗi tiếng Việt từng dòng, tự phát hiện nhóm anh/chị em) → **"Xác nhận nhập"** (chạy 1 giao dịch, idempotent không tạo trùng).
  4. *Tab Duyệt yêu cầu liên kết:* xem và duyệt/từ chối các yêu cầu liên kết của phụ huynh tự đăng ký ngoài hồ sơ gia đình.
- **Giáo viên chủ nhiệm (`/portal/tai-khoan-hs-ph`):**
  - Chỉ thấy và xác nhận/từ chối yêu cầu liên kết phụ huynh của **lớp mình chủ nhiệm** (cố gọi lớp khác bị chặn `403`).
  - Xuất **Bảng bàn giao tài khoản lớp chủ nhiệm (`.xlsx` 2 sheet: Học sinh & Phụ huynh)** gồm Tên đăng nhập, trạng thái kích hoạt và mã/liên kết kích hoạt một lần cho các tài khoản chưa kích hoạt — **0 mật khẩu văn bản thường**.
- **Phụ huynh (`/portal` & `/portal/con-toi`):**
  - Chọn từng con tại thanh **"Chọn con"** ở đầu trang; xem tổng hợp 6 chỉ số nhanh; mở từng tab chi tiết (Đơn xin nghỉ phép có nút **Gửi đơn** & **Hủy đơn** ngay, Điểm đã công bố, Chuyên cần, TKB, Lịch thi & SBD, Khoản thu); bấm **"Liên kết thêm con"** bằng `Mã học sinh + Ngày sinh`.

![Cổng theo dõi Con tôi của phụ huynh có 2 con anh/chị em](../acceptance/2026-11-28/evidence/TK/TK-M13-02_01_R-PH_1440_cong-con-toi-phu-huynh-2-con-12a1.png)
![Giáo vụ quản lý tài khoản Học sinh và Gia đình theo Mã HS](../acceptance/2026-11-28/evidence/TK/TK-M13-04_01_R-GVU_1440_giao-vu-danh-sach-tai-khoan-hs-gia-dinh.png)
![Giáo vụ xem trước nhập Excel 17 cột báo lỗi tiếng Việt từng dòng và nhận diện anh/chị em](../acceptance/2026-11-28/evidence/TK/TK-M13-04_03_R-GVU_1440_giao-vu-xem-truoc-nhap-excel-17-cot.png)

### 3.4. Hồ sơ Học sinh, Hồ sơ Cán bộ & Học vụ (KH1/KH2 — `/portal/ho-so-hoc-sinh`, `/portal/ho-so-can-bo`, `/portal/hoc-vu`)
- **Hồ sơ học sinh & cán bộ:** Lưu đủ 6 nhóm thông tin chuẩn, thông tin nhạy cảm ẩn với người không có thẩm quyền, khóa lạc quan `version` chống ghi đè đồng thời (`409`).
- **Học vụ & Lớp học:** Quản lý năm học, học kỳ, danh mục lớp, môn học CT GDPT 2018 (18 môn + chuyên đề), phân công giảng dạy và xếp/chuyển lớp.

![Học sinh xem hồ sơ cá nhân theo đúng phạm vi quyền](../acceptance/2026-11-28/evidence/HS/HS-01_01_R-HS_1440_hoc-sinh-xem-ho-so-chinh-minh.png)

### 3.5. Điểm danh, Chuyên cần & Đơn xin phép (KH2 — `/portal/diem-danh`)
- GVCN / Giám thị tạo buổi điểm danh (Sáng/Chiều), chọn trạng thái (`Có mặt`, `Vắng có phép`, `Vắng không phép`, `Đi trễ`) rồi lưu & khóa sổ; sửa sau khi khóa bắt buộc ghi lý do và lưu vào bảng lịch sử thay đổi.
- Học sinh & Phụ huynh gửi đơn xin phép (kèm ảnh/PDF minh chứng tối đa 10 MB); GVCN duyệt/từ chối trực tiếp.

![GVCN mở và ghi sổ điểm danh lớp chủ nhiệm](../acceptance/2026-11-28/evidence/DD/DDA-C1_01_R-GVCN_1440_tao-va-mo-so-diem-danh-buoi-hoc.png)

### 3.6. Sổ điểm TT22, Học bạ số & Nhập/Xuất Excel (KH2/M7 — `/portal/so-diem`, `/portal/hoc-ba`)
- **Tính điểm chuẩn Thông tư 22/2021/TT-BGDĐT (sửa đổi bởi Thông tư 89/2026/TT-BGDĐT):** tự động tính ĐTB môn học kỳ, ĐTB cả năm, cột chuyên đề `CĐ`, điều chỉnh 1 môn theo khoản 3 Điều 9 và phân loại Học tập/Rèn luyện.
- **Nhập/Xuất Excel 2 bước (`M7`):** tải mẫu Excel của sổ điểm → nhập điểm ngoại tuyến → tải lên **Xem trước** (báo lỗi nếu điểm ngoài `[0..10]` hoặc sai cấu trúc) → **Xác nhận nhập**. Sổ đã khóa tự ẩn nút sửa/nhập.
- **Học bạ số `/portal/hoc-ba`:** GVCN ghi nhận xét & chốt rèn luyện; Hiệu trưởng ký phê duyệt nội bộ tạo `revision` lưu snapshot trước/sau; Giáo vụ/HS/PH xuất in học bạ PDF/HTML.

![Sổ điểm Thông tư 22 đủ 4 cột đánh giá thường xuyên](../acceptance/2026-11-28/evidence/DT/DT-01_01_R-GVBM_1440_so-diem-tt22-4-cot-tx-theo-105-tiet.png)

### 3.7. Thời khóa biểu tự xếp & Sổ đầu bài / Lịch báo giảng (KH2/M8 — `/portal/thoi-khoa-bieu`, `/portal/so-dau-bai`)
- **Thời khóa biểu:** Giáo vụ cấu hình tiết/tuần & lịch bận GV → chạy bộ xếp tự động (< 1 giây cho 12 lớp / 348 tiết, 0 trùng cứng) → kéo thả tinh chỉnh → BGH duyệt & công bố → xuất Excel 3 chế độ (toàn trường / theo lớp / theo giáo viên).
- **Sổ đầu bài điện tử & Lịch báo giảng (`M8`):** GVBM ghi bài dạy, nhận xét tiết, đánh dấu HS vắng (tự đồng bộ sang chuyên cần nếu buổi chưa khóa) và ký tiết dạy; xuất Lịch báo giảng khổ A4; Tổ trưởng/Giáo vụ kiểm tra & duyệt khóa theo tuần.

![GVBM ghi và ký tiết dạy trên Sổ đầu bài điện tử](../acceptance/2026-11-28/evidence/TB/SDB-01_01_R-GVBM_1440_gvbm-ghi-va-ky-so-dau-bai-tiet-day.png)

### 3.8. Kỳ thi tập trung & Ngân hàng đề VNHSGE (KH3/M8 — `/portal/ky-thi`, `/portal/ngan-hang-de`)
- **Kỳ thi tập trung (`M8`):** Giáo vụ tạo đợt thi (GK/CK/Thử TN), lập ca thi → **Tự động chia phòng thi ≤ 24 HS/phòng** có trộn lớp & sơ đồ chỗ ngồi → **Tự động phân công 2 giám thị/phòng** (không coi môn mình dạy, cân bằng ca ≤ 1) → nhập điểm thi (trực tiếp hoặc Excel) → **Đồng bộ điểm sang Sổ điểm TT22**. Học sinh & Phụ huynh xem Phiếu báo dự thi, phòng thi và Số báo danh (SBD).
- **Ngân hàng đề & Ôn tập VNHSGE:** Khai thác 17.054 câu hỏi thi THPT theo môn/chương/mức độ; GV tạo đề luyện tập có thời gian đếm ngược; HS làm bài & xem lời giải ngay (**điểm ôn tập tách biệt tuyệt đối khỏi sổ điểm chính thức**).

![Giáo vụ chia phòng thi tự động tối đa 24 HS và sơ đồ chỗ ngồi](../acceptance/2026-11-28/evidence/KT/KTT-01_01_R-GVU_1440_giao-vu-xep-phong-tu-dong-24hs-tron-lop-so-do-cho-ngoi.png)

### 3.9. Tổ chuyên môn, Khen thưởng/Kỷ luật & Học trực tuyến (KH2/KH3 — `/portal/to-chuyen-mon`, `/portal/bai-tap`)
- **Tổ chuyên môn:** 8 tổ chuyên môn thực hiện sinh hoạt tối thiểu 01 lần/02 tuần theo **khoản 3 Điều 13 Thông tư 15/2026/TT-BGDĐT**, lưu kế hoạch năm học, biên bản họp tổ & điểm danh thành viên.
- **Học trực tuyến & Quiz `/portal/bai-tap`:** GV giao bài tập/quiz trực tuyến có hạn nộp; HS nộp bài và theo dõi chấm điểm.

### 3.10. Y tế học đường, Khoản thu, CSVC & Thông báo đa kênh (KH5 M9 — `/portal/y-te`, `/portal/khoan-thu`, `/portal/co-so-vat-chat`, `/portal/thong-bao`)
- **Y tế học đường (`TTLT 13/2016`):** Nhân viên Y tế & BGH quản lý hồ sơ sức khỏe, khám định kỳ, BHYT, lượt đến phòng y tế (ghi kiểm toán `HEALTH_RECORD_READ`). GVCN chỉ thấy cảnh báo dị ứng & SĐT khẩn cấp.
- **Khoản thu mô phỏng (`NQ 217/2025/QH15` & `NĐ 238/2025/NĐ-CP`):** Học phí công lập bắt buộc **0 đ**; chỉ hỗ trợ theo dõi khoản thu dịch vụ/BHYT minh họa, miễn giảm, ghi nhận thu thủ công & in biên lai A5 (không cổng thanh toán trực tuyến).
- **Cơ sở vật chất & Thiết bị:** Văn phòng quản lý danh mục phòng, 400 thiết bị, kiểm kê & bảo trì; GV đăng ký đặt phòng chức năng có cảnh báo chống trùng TKB & lịch thi (`409`).
- **Thông báo đa kênh:** Phụ huynh & HS xem hộp thông báo phân loại; có thể bật/tắt kênh ngoài (Email/SMS/Zalo mô phỏng) nhưng **không thể tắt kênh nội bộ `IN_APP`**; kênh ngoài không bao giờ chứa điểm số, số tiền hay thông tin y tế/tâm lý nhạy cảm.

![Nhân viên Y tế xem hồ sơ sức khỏe kèm kiểm toán truy cập](../acceptance/2026-11-28/evidence/HS/YT-01_01_R-YTE_1440_nhan-vien-y-te-xem-ho-so-suc-khoe-kem-canh-bao-audit.png)
![Kế toán quản lý danh mục khoản thu miễn học phí 0 đồng](../acceptance/2026-11-28/evidence/HC/KTHU-01_01_R-KT_1440_ke-toan-danh-muc-khoan-thu-hoc-phi-0d-va-banner-minh-hoa.png)

### 3.11. Tuyển sinh lớp 10 & Kết chuyển năm học (KH6 M10 — `/portal/tuyen-sinh`, `/portal/ket-chuyen`)
- **Tuyển sinh lớp 10 (6 bước):** Giáo vụ lập đợt tuyển sinh → nhập danh sách trúng tuyển từ Sở → tiếp nhận hồ sơ & xác nhận nhập học → khảo sát nguyện vọng tổ hợp môn CT 2018 → **Tự động xếp lớp ≤ 45 HS/lớp** (khoản 3 Điều 16 TT15/2026) & trình BGH duyệt → cấp mã HS & xuất lớp chính thức. Phụ huynh/HS tra cứu công khai kết quả tại `/tuyen-sinh/xac-nhan-nhap-hoc` bằng mã tra cứu băm SHA-256.
- **Kết chuyển năm học:** Giáo vụ/BGH chạy kiểm tra điều kiện tiên quyết (đã khóa sổ điểm, ký học bạ, xử lý kiểm tra lại/tốt nghiệp) → chạy **Xem trước (dry-run không ghi CSDL)** → xác nhận kết chuyển lên lớp (10→11, 11→12, tốt nghiệp 12) với lịch sử hỗ trợ hoàn tác an toàn khi chưa phát sinh điểm năm mới.

![Giáo vụ quản lý đợt tuyển sinh lớp 10 quy trình 6 bước](../acceptance/2026-11-28/evidence/HV/TS-01_01_R-GVU_1440_tao-dot-mo-phong-2027-2028.png)

### 3.12. Kiểm tra lại / Rèn luyện hè & Xét Tốt nghiệp THPT (KH6 M11 — `/portal/kiem-tra-lai`, `/portal/tot-nghiep`)
- **Kiểm tra lại & Rèn luyện hè (Điều 12–14 TT22/2021 sửa đổi bởi TT89/2026, hiệu lực 01/12/2026):** Tự động lập danh sách HS thuộc diện rèn luyện hè / kiểm tra lại (ngưỡng điểm `5,0` và nghỉ `≤ 45` buổi/năm giữ nguyên; rèn luyện hè đạt trước khi xét lên lớp) → GV nhập điểm kiểm tra lại → BGH chốt kết quả tạo `revision` học bạ mới.
- **Xét tốt nghiệp & Đăng ký dự thi TN THPT (`TT24/2024`, `TT13/2026`, `02/VBHN-BGDĐT`, `TT10/2026`):** Học sinh lớp 12 đăng ký 02 môn tự chọn (cùng 02 môn bắt buộc Toán, Ngữ văn) → Giáo vụ rà soát điều kiện dự thi & nhập điểm thi → tự tính ĐXTN (`50%` điểm thi + `50%` ĐTB học bạ lớp 10:11:12 trọng số 1:2:3 + ưu tiên/khuyến khích) → BGH duyệt quyết định tốt nghiệp (đồng bộ sang kết chuyển năm học).

![Giáo vụ rà soát điều kiện và hồ sơ thi Tốt nghiệp THPT](../acceptance/2026-11-28/evidence/DT/TN-01_01_R-GVU_1440_giao-vu-ra-soat-dieu-kien-ky-thi-2027-doc-lap-1440.png)

### 3.13. 8 phân hệ vận hành trường học (KH6 M12 gọn)
1. **Thi đua nề nếp lớp (`/portal/thi-dua`):** Giám thị & Đoàn trường chấm 7 tiêu chí hằng tuần (liên kết tiết sổ đầu bài M8), xếp hạng bảng vàng tuần/tháng.
2. **Văn thư & Lịch công tác tuần (`/portal/van-thu`):** Văn phòng vào sổ công văn đi/đến (số công văn duy nhất theo năm & chiều), cảnh báo công văn sắp/quá hạn xử lý và phát hành lịch công tác tuần.
3. **Nghỉ phép GV & Phân công dạy thay (`/portal/nghi-phep`):** GV nộp đơn nghỉ phép → BGH duyệt & phân công GV dạy thay (chống trùng tiết TKB, tự gắn tiết dạy thay trên Sổ đầu bài M8).
4. **Họp phụ huynh (`/portal/hop-phu-huynh`):** GVCN tạo lịch họp lớp, phụ huynh xác nhận tham dự (RSVP), GVCN điểm danh và lưu biên bản họp.
5. **Đánh giá chuẩn GV & BDTX (`/portal/danh-gia-gv`):** Áp dụng chuyển tiếp khung **TT20/2018** (năm học 2025–2026) sang **TT30/2026/TT-BGDĐT** (từ 2026–2027, nhãn đánh giá nội bộ) và theo dõi đủ 120 tiết BDTX/năm.
6. **Tư vấn tâm lý học đường (`/portal/tu-van-tam-ly`):** Tuân thủ **TT18/2025/TT-BGDĐT** — cách ly tuyệt đối hồ sơ nội dung tư vấn khỏi thông báo ngoài & AI; mọi lượt đọc ghi `audit_logs` không chứa nội dung tư vấn.
7. **Câu lạc bộ học sinh (`/portal/cau-lac-bo`):** 8 câu lạc bộ trường, HS đăng ký tham gia, GV phụ trách/Đoàn trường duyệt thành viên và điểm danh buổi sinh hoạt.
8. **Báo cáo thống kê gửi Sở GD&ĐT (`/portal/bao-cao-so`):** 4 biểu thống kê theo **TT03/2024 & TT25/2024/TT-BGDĐT** (sĩ số, chất lượng, đội ngũ, CSVC; tự loại trừ lớp mẫu cũ `DEMO-12A1/12A2`), hỗ trợ khóa snapshot kỳ báo cáo và xuất Excel.

![BGH theo dõi Báo cáo thống kê gửi Sở GD&ĐT](../acceptance/2026-11-28/evidence/BC/BC-01_01_R-BGH_1440_bgh-bao-cao-thong-ke-so-bieu-si-so.png)
![Cán bộ tư vấn tâm lý quản lý lịch hẹn và hồ sơ bảo mật](../acceptance/2026-11-28/evidence/HS/TV2-01_01_R-TV_1440_can-bo-tu-van-danh-sach-lich-hen-bao-mat.png)

---

## 4. Trợ lý AI Nhà trường 3 tầng & Nguyên tắc bảo mật dữ liệu

Người dùng có thể mở Trợ lý AI bất kỳ lúc nào qua nút nổi **"Trợ lý AI"** ở góc phải dưới màn hình hoặc trang chuyên biệt `/portal/tro-ly-ai`.

### 4.1. Kiến trúc 3 tầng minh bạch
1. **Tầng 0 — Bộ lọc an toàn & Phạm vi:** Kiểm tra câu chào, chặn tuyệt đối câu hỏi liên quan đến **hồ sơ/lịch tư vấn tâm lý** (`TT18/2025`), chặn hỏi dữ liệu người khác ngoài quyền (`FORBIDDEN_SCOPE`), yêu cầu đăng nhập cho câu hỏi cá nhân — **0 gọi mô hình AI ngoài**.
2. **Tầng 1 — Dữ liệu thật theo quyền (`PersonalToolsService`):** Truy vấn trực tiếp PostgreSQL theo đúng vai trò đang đăng nhập và trả về số liệu chuẩn xác 100% kèm bảng cấu trúc (`llmUsed = false`):
   - *Học sinh:* `"Thời khóa biểu tuần này của em"`, `"Điểm các môn học kỳ này"`, `"Sách thư viện em đang mượn"`, `"Lịch thi sắp tới và số báo danh"`, `"Khoản thu năm học này"`.
   - *Phụ huynh:* `"Thời khóa biểu của con tôi"`, `"Điểm và chuyên cần của con"`, `"Khoản thu của con đã đóng chưa"`, `"Lịch họp phụ huynh sắp tới"`.
   - *Giáo viên / GVCN:* `"Lịch dạy hôm nay của tôi"`, `"Sổ đầu bài tuần này còn tiết nào chưa ghi"`, `"Cảnh báo dị ứng lớp chủ nhiệm"` *(chỉ trả dị ứng/lưu ý đặc biệt, không lộ bệnh án)*, `"Lịch coi thi của tôi"`, `"Tiết dạy thay tuần này"`.
   - *BGH / Giáo vụ / Văn phòng / Kế toán / Thủ thư:* `"Phổ điểm học kỳ toàn trường"`, `"Đơn nghỉ phép giáo viên đang chờ duyệt"`, `"Công văn sắp quá hạn"`, `"Thống kê tình hình thu học kỳ"`, `"Sách quá hạn tại thư viện"`.
3. **Tầng 2 — Tri thức quy chế & Giới thiệu trường (`SchoolKnowledgeSearchService`):** Tra cứu chính xác quy chế hiện hành (TT22/2021 + TT89/2026, TT15/2026, NQ 217/2025, NĐ 238/2025, CT GDPT 2018, thủ tục nhà trường) kèm trích dẫn nguồn.
4. **Tầng 3 — Hỗ trợ học tập chung (Gemini tùy chọn):** Chỉ kích hoạt cho kiến thức học thuật phổ thông (giải thích bài Toán, Vật lý, tiếng Anh…) khi hệ thống có cấu hình khóa `GEMINI_API_KEY` trong `.env`. **Tuyệt đối không bao giờ gửi mã học sinh, họ tên, điểm số hay bất kỳ dữ liệu cá nhân (PII) nào ra ngoài.** Khi không cấu hình khóa hoặc dịch vụ ngoài bận (429/503), hệ thống tự động trả lời bằng Tầng 2 kèm thông báo rõ ràng.

![Học sinh sử dụng Trợ lý AI hỏi thời khóa biểu và điểm số cá nhân](../acceptance/2026-11-28/evidence/TBA/AI-01_01_R-HS_1440_nut-noi-tro-ly-ai-hoc-sinh-hoi-tkb.png)

---

## 5. Lưu ý pháp lý hiện hành & Quy ước chung

- **Định dạng hiển thị:** Toàn bộ giao diện 100% tiếng Việt có dấu, ngày hiển thị `dd/MM/yyyy` (múi giờ `Asia/Ho_Chi_Minh`), tương thích màn hình máy tính (`1440×900`) và điện thoại (`390×844`, không tràn ngang).
- **Văn bản pháp lý tham chiếu (cập nhật 28/11/2026):**
  - Đánh giá, xếp loại, rèn luyện hè, kiểm tra lại, học bạ: **Thông tư 22/2021/TT-BGDĐT** sửa đổi bởi **Thông tư 89/2026/TT-BGDĐT** (hiệu lực 01/12/2026).
  - Điều lệ trường phổ thông (tổ chuyên môn khoản 3 Điều 13; sĩ số ≤ 45 HS/lớp khoản 3 Điều 16): **Thông tư 15/2026/TT-BGDĐT** (hiệu lực 10/05/2026, thay thế TT32/2020).
  - Miễn học phí công lập & Khoản thu: **Nghị quyết 217/2025/QH15** & **Nghị định 238/2025/NĐ-CP** (thay thế NĐ 81/2021).
  - Chương trình GDPT 2018: **Thông tư 32/2018/TT-BGDĐT** (sửa bởi **TT13/2022**).
  - Thi & xét Tốt nghiệp THPT: **Thông tư 24/2024/TT-BGDĐT**, **TT13/2026**, **02/VBHN-BGDĐT**, **TT10/2026**.
  - Đánh giá chuẩn nghề nghiệp GV: **TT20/2018** (2025–2026) → **TT30/2026/TT-BGDĐT** (từ 2026–2027); BDTX 120 tiết theo **TT17/2019 & TT19/2019** (sửa bởi **TT17/2022**).
  - Tư vấn tâm lý: **Thông tư 18/2025/TT-BGDĐT** · Y tế học đường: **TTLT 13/2016/TTLT-BYT-BGDĐT** · Báo cáo Sở: **TT03/2024 & TT25/2024/TT-BGDĐT**.
- **Các mục thông lệ trường (cần thầy cô xác nhận trước khi áp dụng chính thức):** bảng tính tay 5 HS mẫu (`DT-03`), học kỳ đặt cột `CĐ` chuyên đề, chỉ tiêu tuyển sinh từng năm, mức thu BHYT/dịch vụ minh họa, và hạn mượn SGK cuối năm học.
