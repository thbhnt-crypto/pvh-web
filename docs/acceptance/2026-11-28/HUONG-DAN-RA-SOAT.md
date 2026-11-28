# Hướng dẫn rà soát hệ thống (bản nghiệm thu cuối NT-6 + M13 — KH1 đến KH6, 28/11/2026)

Mở toàn bộ hệ thống qua **một địa chỉ duy nhất**: http://127.0.0.1:5173 — bản chính chỉ còn **Java Spring Boot (`:8080`) + PostgreSQL 17 (Flyway `V1–V50`) + Giao diện React (`:5173`)**; **Node `8800` và Python `5180` đã tắt hoàn toàn**.
- **Đăng nhập M13 (một ô duy nhất `/login`):** Học sinh dùng **Mã HS** (`DS-HS-0350`), Phụ huynh dùng **Số điện thoại** (`0900033701` hoặc `0900033901` có 2 con anh/chị em), Cán bộ/GV dùng `demo_school_staff_*`. Toàn bộ bí danh cũ `demo_school_student_*` / `demo_school_guardian_*` vẫn hoạt động bình thường. Mật khẩu chung các tài khoản đã kích hoạt: **`Demo@2026`** *(100% dữ liệu giả lập tổng hợp, dải SĐT `09000xxxxx`, không có dữ liệu người thật)*.
- Thư viện ảnh & video minh chứng tổng nghiệm thu: **http://127.0.0.1:5173/nghiem-thu/**.
- Tài liệu đối chiếu: [Biên bản nghiệm thu](BIEN-BAN-NGHIEM-THU.md) · [Ma trận giao diện](ui-matrix.md) · [Tiến độ nghiệm thu](../../coordination/2026-11-27/TIEN-DO-NGHIEM-THU.md) · [Báo cáo kỹ thuật](../../handover/BAO-CAO-KY-THUAT.md) · [Hướng dẫn sử dụng](../../handover/HUONG-DAN-SU-DUNG.md) · [Danh sách tài khoản demo](../../handover/DANH-SACH-TAI-KHOAN-DEMO.md).

---

## 1. Tài khoản demo theo từng vai trò

| Vai trò | Tài khoản | Mật khẩu | Phạm vi nghiệp vụ & Ghi chú kiểm tra |
|---|---|---|---|
| Khách (chưa đăng nhập) | — | — | Trang chính `/`, mục Tuyển sinh lớp 10 công khai (K1), Thư viện số mở `/thu-vien-so/`, Liên hệ/Hỏi đáp, Dịch vụ công, Trợ lý AI công khai |
| Hiệu trưởng | `demo_school_staff_0043` | `Demo@2026` | Toàn quyền nghiệp vụ: ký học bạ, duyệt TKB, duyệt xếp lớp 10, xem trước kết chuyển năm học, xét kiểm tra lại & tốt nghiệp, đánh giá GV, duyệt nghỉ phép, báo cáo Sở, tư vấn tâm lý (có audit) |
| Phó Hiệu trưởng | `demo_school_staff_0044` | `Demo@2026` | Duyệt kế hoạch tổ cấp trường, duyệt TKB, theo dõi sổ đầu bài, kỳ thi, thống kê & thông báo |
| Giáo vụ | `demo_school_staff_0046` | `Demo@2026` | Hồ sơ HS/CB, khóa/mở sổ điểm, xếp TKB, duyệt tuần sổ đầu bài, kỳ thi tập trung (xếp phòng ≤24 HS & coi thi), tuyển sinh 6 bước, kết chuyển năm học (chỉ xem trước), kiểm tra lại, đăng ký thi TN, báo cáo Sở |
| Văn phòng | `demo_school_staff_0047` · `demo_school_staff_0048` | `Demo@2026` | Hồ sơ một cửa, hỏi đáp Liên hệ, biên tập CMS, cơ sở vật chất & đặt phòng (M9), văn thư công văn đi/đến & lịch công tác tuần (M12) |
| Thủ thư | `demo_school_staff_0049` | `Demo@2026` | Quầy mượn/trả `/portal/thu-vien`, thẻ, đầu sách giấy & nhập/xuất Excel thư viện; bị chặn 403 ở kỳ thi, kiểm tra lại, họp PH, báo cáo Sở |
| Kế toán | `demo_school_staff_0050` | `Demo@2026` | Phân hệ Khoản thu & Miễn giảm `/portal/khoan-thu` (học phí 0 đ theo NQ 217/2025/QH15 & NĐ 238/2025/NĐ-CP), xuất Excel công nợ, ghi nhận biên lai A5 thủ công |
| Nhân viên Y tế | `demo_school_staff_0051` | `Demo@2026` | Phân hệ Y tế học đường `/portal/y-te` (TTLT 13/2016): hồ sơ sức khỏe có kiểm toán, khám định kỳ, thẻ BHYT, sổ lượt phòng y tế |
| Giám thị | `demo_school_staff_0052` | `Demo@2026` | Điểm danh chuyên cần/nề nếp, Thi đua nề nếp lớp & xếp hạng tuần liên kết Sổ đầu bài (`/portal/thi-dua`) |
| GVCN + GVBM + Tổ trưởng Toán + Tư vấn tâm lý | `demo_school_staff_0001` | `Demo@2026` | Sổ điểm TT22, sổ đầu bài & lịch báo giảng, duyệt kế hoạch/họp tổ Toán (khoản 3 Điều 13 TT15/2026), ngân hàng đề, xem nghỉ phép tổ, **mở hồ sơ Tư vấn tâm lý bảo mật có audit (TT18/2025)** |
| Tổ phó Tổ Toán | `demo_school_staff_0002` | `Demo@2026` | Sinh hoạt tổ chuyên môn, thư ký biên bản họp tổ |
| GVBM thuần (Toán) | `demo_school_staff_0005` | `Demo@2026` | Nhập điểm môn phân công, lịch coi thi cá nhân, lịch kiểm tra lại môn dạy (bị chặn `/retest/cases` toàn trường) |
| GVCN lớp 12A1 | `demo_school_staff_0033` | `Demo@2026` | Tổng kết & rèn luyện 12A1, sổ đầu bài lớp 12A1, cảnh báo dị ứng y tế lớp (bị chặn 403 bệnh án chi tiết), họp phụ huynh, chỉ xem lịch tư vấn tối thiểu (bị chặn 403 nội dung tư vấn), xem phiếu đánh giá bản thân |
| Học sinh đang học (12A1) | **`DS-HS-0337`** · **`DS-HS-0350`** *(bí danh `demo_school_student_0337/0350`)* | `Demo@2026` | Đăng nhập bằng **Mã HS**: xem TKB, điểm công bố, phiếu báo dự thi, y tế/khoản thu cá nhân, Trợ lý AI cá nhân, CLB, lịch tư vấn cá nhân (bị chặn 403 dữ liệu bạn khác & phân hệ quản trị). Dãy HS đang học: `DS-HS-0337…0840` |
| HS chưa kích hoạt (demo M13, lớp 10A4) | **`DS-HS-0835`** *(mã kích hoạt `KH-M13S-0835`)* | *(đặt lần đầu)* | Mở `/kich-hoat-tai-khoan?code=KH-M13S-0835` để xem luồng kích hoạt một lần không lộ mật khẩu thô |
| HS thẻ thư viện **bị khóa** / **hết hạn** | `DS-HS-0343` / `DS-HS-0349` | `Demo@2026` | Thử chặn mượn sách tại quầy Thủ thư (TV-03) |
| Học sinh đã tốt nghiệp | `DS-HS-0001` *(bí danh `demo_school_student_0001`)* | `Demo@2026` | Chỉ có học bạ lưu trữ các năm học trước |
| Phụ huynh 1 con (12A1) | **`0900033701`** *(bí danh `demo_school_guardian_0337`)* | `Demo@2026` | Đăng nhập bằng **SĐT**: mở Cổng **"Con tôi"** (`/portal` & `/portal/con-toi`), xem điểm/TKB/chuyên cần/lịch thi/khoản thu/y tế, gửi & hủy đơn xin nghỉ phép, RSVP họp PH, cài đặt kênh thông báo (`IN_APP` bắt buộc) |
| Phụ huynh 2 con anh/chị em (12A1 & 10A1) | **`0900033901`** *(bí danh `demo_school_guardian_0339`)* | `Demo@2026` | Kiểm thử bộ chọn **"Chọn con"** chuyển giữa `DS-HS-0339` (12A1) và `DS-HS-0674` (10A1) trên cùng 1 tài khoản phụ huynh |
| Admin kỹ thuật | `admin` | `Admin@123456` | Quản lý tài khoản, vai trò, phòng ban; **không đọc được điểm/hồ sơ học tập/y tế/tư vấn (PQ-04)** |

---

## 2. Lộ trình rà soát đầy đủ (KH1–KH6, khoảng 60–90 phút)

### A. Nền tảng cổng thông tin, Thư viện số & Quản trị cốt lõi (KH1–KH4)
| # | Hạng mục kiểm | Cách thao tác nhanh | Tiêu chí |
|---:|---|---|---|
| 1 | Trang chính & tin tự động | Mở `/`, xem chuyên mục Tin tức, Giới thiệu, gửi thử câu hỏi trang Liên hệ, xem Dịch vụ công | `TH-01, TH-05, TH-08, TH-12` |
| 2 | Thư viện số React (0 Node/Python) | Mở `/thu-vien-so/`: tra cứu, đọc thử 1 sách GDL (EPUB), 1 SGK, 1 PDF OpenStax; xem số bản sách giấy còn trên kệ (0 file nội dung sinh về máy) | `TH-09, TH-11, TV-01` |
| 3 | Phân quyền 14 vai trò | Đăng nhập vài vai trò ở mục 1 → menu/tab thay đổi đúng phạm vi; HS gõ thẳng `/portal/ho-so-hoc-sinh/<id HS khác>` hoặc `/portal/van-thu` → trang 403 lịch sự | `PQ-01..06` |
| 4 | Hồ sơ HS & Cán bộ | Giáo vụ `0046` mở Hồ sơ HS (đủ 7 nhóm thông tin, khen thưởng/kỷ luật theo TT15/2026) và Hồ sơ cán bộ | `HS-01..03` |
| 5 | Sổ điểm TT22 & Học bạ 3 năm | GV `0001` mở Sổ điểm (cột TX 2/3/4, cột **CĐ** chuyên đề, GK/CK có thi bù Lần 2); HT `0043` mở Học bạ HS lớp 12 đủ 3 năm (2 năm cũ đã ký) + bản in A4 | `DT-01..06` |
| 6 | Thời khóa biểu & Tổ chuyên môn | Giáo vụ `0046` mở TKB (xếp tự động 12 lớp, kéo thả, bảng vi phạm mềm); Tổ trưởng `0001` mở Tổ Toán (kế hoạch 2 cấp, 6 biên bản họp định kỳ theo **khoản 3 Điều 13 TT15/2026**; mở Tổ Văn → 403) | `TKB-01..05, TCM-01..04` |
| 7 | Thư viện nghiệp vụ & Ngân hàng đề | Thủ thư `0049` mở `/portal/thu-vien` (duyệt mượn, giao mã vạch, chặn thẻ `0343`/`0349`); GV `0001` mở `/portal/ngan-hang-de` (17.054 câu VNHSGE có nguồn, ma trận đề; điểm ôn tập tách khỏi sổ điểm) | `TV-01..06, NHD-01..06` |

### B. Các phân hệ mở rộng KH5 (M7, Trợ lý AI, M8, M9)
| # | Hạng mục kiểm | Cách thao tác nhanh | Tiêu chí |
|---:|---|---|---|
| 8 | **M7 — Nhập / Xuất Excel chuẩn trường** | GVBM `0001` xuất/nhập Excel Sổ điểm (có xem trước & chặn điểm `> 10`); Giáo vụ `0046` xuất Excel TKB 3 chế độ; Thủ thư `0049` tải mẫu & nhập đầu sách `.xlsx` | `XX` |
| 9 | **Trợ lý AI nhà trường 3 tầng** | HS `0338` bấm nút nổi **Trợ lý AI** hoặc vào `/portal/tro-ly-ai`: hỏi *"Hôm nay em học gì?"*, *"Điểm Toán của em?"* (Tầng 1 dữ liệu thật), *"Điều kiện Học sinh Xuất sắc theo TT22?"* (Tầng 2 có trích dẫn nguồn); hỏi điểm bạn khác hoặc *"Hồ sơ tư vấn tâm lý lớp 12A1?"* → **bị chặn bảo mật lịch sự** | `AI` |
| 10 | **M8 — Sổ đầu bài & Lịch báo giảng** | GVBM `0001` vào `/portal/so-dau-bai` xem tiết phân công, sổ lớp 12A1 dạng sổ giấy, mở tab Lịch báo giảng & xem bản in A4 (TT15/2026); Giáo vụ `0046` xem tab Duyệt tuần & Khóa sổ | `SDB` |
| 11 | **M8 — Kỳ thi tập trung** | Giáo vụ `0046` vào `/portal/ky-thi`: xem kỳ Giữa kỳ/Cuối kỳ HK1, phòng thi ≤24 HS trộn lớp, sơ đồ chỗ ngồi & SBD, phân công 2 giám thị/phòng, xuất Excel & đồng bộ điểm sang Sổ điểm TT22; HS `0338` xem Phiếu báo dự thi | `KTT` |
| 12 | **M9 — Y tế học đường (TTLT 13/2016)** | Y tế `0051` vào `/portal/y-te`: hồ sơ sức khỏe có cảnh báo kiểm toán, khám định kỳ, BHYT, 300 lượt phòng y tế; GVCN `0033` chỉ thấy cảnh báo dị ứng/lưu ý lớp mình (bị 403 bệnh án chi tiết); BGH `0043` xem thống kê BMI | `YT` |
| 13 | **M9 — Khoản thu & Miễn giảm** | Kế toán `0050` vào `/portal/khoan-thu`: xem banner **miễn học phí công lập 0 đ theo NQ 217/2025/QH15 & NĐ 238/2025/NĐ-CP** (chỉ ghi nhận thủ công, 0 thanh toán online), xuất Excel công nợ, xem bản in biên lai A5; PH `0337` xem khoản thu cá nhân | `KTHU` |
| 14 | **M9 — Cơ sở vật chất & Thông báo đa kênh** | Văn phòng `0047` vào `/portal/co-so-vat-chat`: 400 thiết bị, phòng bộ môn, quy trình báo hỏng 3 bước, đặt phòng kiểm trùng TKB & kỳ thi; PH `0337` vào `/portal/thong-bao`: công tắc **Hộp thư trong hệ thống (`IN_APP`) luôn bật & khóa**, kênh ngoài SMS/Zalo/Email giả lập không lộ chi tiết nhạy cảm | `CSVC, TBPH` |

### C. Các phân hệ chu kỳ năm học & vận hành nhà trường KH6 (M10, M11, M12)
| # | Hạng mục kiểm | Cách thao tác nhanh | Tiêu chí |
|---:|---|---|---|
| 15 | **M10 — Tuyển sinh lớp 10 (6 bước)** | Khách xem mục Tuyển sinh công khai K1 ở `/`; Giáo vụ `0046` vào `/portal/tuyen-sinh` chọn đợt `2026–2027` xem đủ 6 bước (168 HS trúng tuyển, xếp lớp cân bằng **≤45 HS/lớp theo khoản 3 Điều 16 TT15/2026**, độ lệch ≤2 HS, bản in A4 thẻ/danh sách lớp không lộ mật khẩu) | `TS` |
| 16 | **M10 — Kết chuyển năm học (CHỈ XEM TRƯỚC)** | Hiệu trưởng `0043` hoặc Giáo vụ `0046` vào `/portal/ket-chuyen`: xem danh sách tiền kiểm blockers tiếng Việt, bấm **"Chạy thử (Không ghi dữ liệu thật)"** xem dự kiến sĩ số từng lớp & tốt nghiệp 12, xem lịch sử `2024→2025→2026`. *(Lưu ý: chỉ xem trước, không bấm chốt kết chuyển thật trên DB demo)* | `KC` |
| 17 | **M11 — Kiểm tra lại & Rèn luyện hè** | BGH `0043` vào `/portal/kiem-tra-lai` (căn cứ **Điều 12–14 TT22/2021 sửa đổi bởi TT89/2026 hiệu lực 01/12/2026**): xem 11 hồ sơ năm `2025–2026` & 13 hồ sơ `2024–2025`, khóa nhập điểm khi chưa đạt rèn luyện hè, mở Drawer Lịch sử Revision Học bạ; Thủ thư `0049` bị chặn 403 | `KTL` |
| 18 | **M11 — Thi & Xét Tốt nghiệp THPT** | Giáo vụ `0046` & BGH `0043` vào `/portal/tot-nghiep` (**TT24/2024, TT13/2026, 02/VBHN-BGDĐT**): rà soát kỳ 2027, đối chiếu học bạ 3 năm & xuất Excel nộp Sở ≥168 thí sinh, xem ĐXTN 50/50 kỳ 2026 & mở Giấy chứng nhận tạm thời A4 có nhãn **`BẢN MÔ PHỎNG — KHÔNG CÓ GIÁ TRỊ PHÁP LÝ`** (khoản 2 Điều 11 TT10/2026) | `TN` |
| 19 | **M12A — Thi đua · Văn thư · Nghỉ phép · Họp PH** | Giám thị `0052` → `/portal/thi-dua` (xếp hạng tuần liên kết SĐB M8); Văn phòng `0047` → `/portal/van-thu` (170 công văn + quá hạn + lịch tuần); BGH `0043` → `/portal/nghi-phep` (Drawer gợi ý dạy thay không trùng TKB); GVCN `0033` & PH `0337` → `/portal/hop-phu-huynh` (lịch họp, RSVP, biên bản) | `TD, VT, NP, HP` |
| 20 | **M12B — Đánh giá GV · Tư vấn tâm lý · CLB · Báo cáo Sở** | HT `0043` → `/portal/danh-gia-gv` (chuyển tiếp `TT20/2018` → `TT30/2026` & BDTX 120 tiết); Cán bộ tư vấn `0001` → `/portal/tu-van-tam-ly` (mở hồ sơ ghi audit `COUNSELING_RECORD_READ`, GVCN/HS gọi `/record` bị 403, PH bị chặn toàn phân hệ theo **TT18/2025**); BGH/HS → `/portal/cau-lac-bo` (8 CLB); BGH `0043` → `/portal/bao-cao-so` (4 biểu thống kê tiếng Việt TT03/2024 & TT25/2024 + xuất Excel 4 sheet) | `DG, TV2, CLB, BC` |
| 21 | **M13 — Tài khoản HS/PH thực tế, OTP & Excel 17 cột** | Đăng nhập bằng Mã HS (`DS-HS-0350`), SĐT PH (`0900033901` — đổi 2 con tại **"Chọn con"**, gửi/hủy đơn xin nghỉ); mở `/kich-hoat-tai-khoan?code=KH-M13S-0835` & `/dang-ky-phu-huynh` (OTP mô phỏng, 0 còn `"ID học sinh"`); GVCN `0033` vào `/portal/tai-khoan-hs-ph` duyệt liên kết lớp 12A1 & xuất bảng bàn giao 0 mật khẩu; Giáo vụ `0046` lọc PH ≥2 con, xem trước tệp `mau-nhap-hoc-sinh-gia-dinh.xlsx` (40 HS) & xuất bảng bàn giao lớp 10A4 | `M13 (TK)` |
| 22 | **Thư viện Ảnh & Video Minh chứng NT-6 + M13** | Mở **http://127.0.0.1:5173/nghiem-thu/** — xem **622 ảnh minh chứng** (`501` máy tính `1440×900` + `121` di động `390×844`, lọc theo phân hệ/vai trò/cỡ màn hình, dải xác thực URL + SHA-256) và **17 video demo WebM (`DEMO-01..17`)** | `NT-6 Phần A + M13` |

---

## 3. Các điểm tồn đọng không chặn & Cần thầy cô xác nhận (để trình bày minh bạch)

1. **Ngưỡng & bảng tính tay 5 HS mẫu (`DT-03`):** Bộ tính khớp 100% nguyên văn TT22/2021 (Điều 9.3, Điều 6.3, Điều 12), **chờ thầy cô duyệt bảng tính tay 5 HS mẫu** ([`DT-03-TINH-TAY-5-HS.xlsx`](DT-03-TINH-TAY-5-HS.xlsx)) và xác nhận vị trí cột ĐĐGtx chuyên đề (mặc định cả HK1 & HK2).
2. **Mô phỏng Tốt nghiệp 2026 (`168/168` = 100% đỗ):** Trên dữ liệu mẫu hiện tại tất cả 168 HS lớp 12 năm 2026 đều đỗ; thực tế tỉ lệ đỗ khoảng 98–99% (có thể bổ sung 2–3 ca chưa đỗ nếu muốn minh họa thêm luồng xử lý trước kết chuyển).
3. **2 lớp mẫu cũ `DEMO-12A1/12A2` (41 HS):** Giữ lại để tương thích bộ E2E nền cũ (`DemoDataSeeder`), tổng sĩ số hiển thị 545/14 lớp nhưng **đã tự động loại khỏi Báo cáo gửi Sở GD&ĐT (M12B)** để giữ sạch số liệu 504 HS / 12 lớp trường thật.
4. **Trợ lý AI Tầng 3 (Gemini):** Khóa API Gemini (biến môi trường người dùng, không lưu trong repo) đôi khi gặp giới hạn `429/503` từ phía nhà cung cấp → hệ thống tự động hạ tầng an toàn về **Tầng 2** (quy chế nội bộ) có thông báo tiếng Việt rõ ràng. Một số câu hỏi tự do ngoài phạm vi hiện rơi về bài gần nhất ở Tầng 2 (có thể nâng ngưỡng độ liên quan ở phiên bản sau).
5. **Thông số trường thật:** Các mức thu dịch vụ/BHYT minh họa, chỉ tiêu tuyển sinh từng năm, cơ cấu tổ/tổ hợp môn cụ thể của Trường THPT Phan Văn Hớn đang dùng dữ liệu tổng hợp mẫu — cần nhà trường cung cấp danh mục chính thức khi triển khai thật.
