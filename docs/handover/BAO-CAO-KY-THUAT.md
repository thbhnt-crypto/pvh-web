# Báo cáo kỹ thuật — Hệ thống quản lý nhà trường THPT Phan Văn Hớn

Cập nhật **28/11/2026** (hoàn tất toàn bộ **KH1–KH6, Nghiệm thu cuối NT-6 và M13 Tài khoản HS & PH chuẩn trường thật**). Báo cáo mô tả bài toán, kiến trúc, cơ sở dữ liệu (**Flyway V1–V50**), phân quyền theo vai trò và phạm vi, công thức Thông tư 22/2021 (sửa đổi bởi Thông tư 89/2026), thuật toán xếp thời khóa biểu, thư viện số & sách giấy, ngân hàng đề VNHSGE, **Trợ lý AI 3 tầng** (dữ liệu cá nhân theo quyền + tra cứu quy chế + Gemini tùy chọn), các phân hệ mở rộng **KH5 (M7–M9)**, **KH6 (M10–M12 gọn)** và **M13 (Tài khoản HS/PH, kích hoạt 1 lần, OTP tự đăng ký, nhập Excel 17 cột & cổng Con tôi)**, kết quả kiểm thử CSDL/tải 50 người/QC độc lập và hạn chế. Toàn bộ số liệu trong báo cáo lấy từ lần chạy thật trên bản chính (`thptphanvanhon_demo`, Flyway V50) và log kiểm thử; không dựng số.

Kế hoạch đối chiếu: [KH1 — Thiết kế hệ thống](../implementation/KE-HOACH-1-THIET-KE-HE-THONG.md) · [KH2 — Thiết kế CSDL](../implementation/KE-HOACH-2-THIET-KE-CSDL.md) · [KH3 — Nghiệm thu](../implementation/KE-HOACH-3-NGHIEM-THU.md) · [KH4 — Kiểm thử tổng thể](../implementation/KE-HOACH-4-KIEM-THU-TONG-THE.md) · [Biên bản nghiệm thu](../acceptance/2026-11-28/BIEN-BAN-NGHIEM-THU.md) · [Tiến độ từng tiêu chí](../coordination/2026-11-27/TIEN-DO-NGHIEM-THU.md).

---

## Chương 1. Bài toán và phạm vi

Trường cần một hệ thống quản lý nhà trường thống nhất cho toàn bộ nghiệp vụ của một trường THPT công lập (~500 học sinh, 12 lớp, 52 cán bộ, 3 năm học dữ liệu mô phỏng):
- **Cốt lõi (KH1–KH4):** Cổng thông tin công khai (14 nguồn tin tự động), thư viện số (không lưu nội dung sách, gọi thẳng nguồn bên thứ 3) & thư viện sách giấy, hồ sơ học sinh/cán bộ, sổ điểm & học bạ theo **Thông tư 22/2021/TT-BGDĐT** (sửa đổi bởi **Thông tư 89/2026/TT-BGDĐT**), thời khóa biểu tự xếp, tổ chuyên môn (**Thông tư 15/2026/TT-BGDĐT**), khen thưởng/kỷ luật và ngân hàng đề ôn tập VNHSGE.
- **Mở rộng KH5 (M7, MAI, M8, M9):** Nhập/xuất Excel có xem trước & chống trùng; **Trợ lý AI 3 tầng** an toàn phạm vi; sổ đầu bài điện tử & lịch báo giảng; kỳ thi tập trung (phòng ≤24 HS, giám thị không coi môn mình dạy, đồng bộ điểm TT22); y tế học đường (**TTLT 13/2016**); khoản thu mô phỏng miễn học phí công lập (**NQ 217/2025/QH15** & **NĐ 238/2025/NĐ-CP**); cơ sở vật chất & đặt phòng chống trùng lịch thi/TKB; thông báo đa kênh (`IN_APP` không tắt được, kênh ngoài không lộ nội dung nhạy cảm).
- **Mở rộng KH6 (M10, M11, M12 gọn) & M13:** Tuyển sinh lớp 10 quy trình 6 bước + xếp lớp ≤45 HS (`khoản 3 Điều 16 TT15/2026`) + cổng tra cứu công khai mã băm; kết chuyển năm học có tiền kiểm & chạy thử không ghi DB; kiểm tra lại & rèn luyện hè (**Điều 12–14 TT22 sửa đổi bởi TT89/2026**); thi & xét công nhận Tốt nghiệp THPT (**TT24/2024, TT13/2026, 02/VBHN-BGDĐT, TT10/2026**); 8 phân hệ vận hành nhà trường (thi đua nề nếp, văn thư đi/đến & lịch công tác, nghỉ phép → dạy thay liên kết sổ đầu bài M8, họp phụ huynh, đánh giá GV **TT20/2018 → TT30/2026** & BDTX 120 tiết, tư vấn tâm lý bảo mật **TT18/2025**, câu lạc bộ học sinh, báo cáo thống kê gửi Sở GD&ĐT **TT03/2024 & TT25/2024**); và **M13 Tài khoản HS & PH chuẩn trường thật** (đăng nhập bằng mã HS/SĐT + tương thích bí danh cũ, kích hoạt bằng mã 1 lần không lưu/xuất mật khẩu văn bản thường, tự đăng ký OTP cho SĐT lạ → liên kết `PENDING` chờ GVCN đúng lớp duyệt, bỏ `studentId` nội bộ khỏi yêu cầu liên kết, quản trị Giáo vụ + nhập/xuất Excel 17 cột có `previewToken` & bàn giao GVCN không mật khẩu, cổng phụ huynh **Con tôi** có chuyển đổi nhiều con và đơn xin nghỉ học).

**Tác nhân:** Khách (không đăng nhập) và 16 vai trò nội bộ (`admin`, `hieu_truong`, `pho_hieu_truong`, `giao_vu`, `to_truong`, `to_pho`, `gvcn`, `teacher`, `van_phong`, `ke_toan`, `y_te`, `giam_thi`, `thu_thu`, `bi_thu_doan`, `tu_van_tam_ly`, `hoc_sinh`, `phu_huynh`). Admin kỹ thuật **không** mặc định đọc điểm/hồ sơ học tập; hồ sơ y tế chi tiết và hồ sơ tư vấn tâm lý được cách ly nghiêm ngặt và ghi kiểm toán (`audit_logs`).

---

## Chương 2. Kiến trúc hệ thống

```mermaid
flowchart LR
  B["Trình duyệt<br/>(1 địa chỉ 127.0.0.1:5173)"] --> F
  subgraph F["Frontend — Vite preview / nginx"]
    S["Trang chính HTML<br/>(phan-van-hon-local/web-chinh/public)"]
    R["React 19 + TS + AntD<br/>cổng nội bộ KH1–KH6 · thư viện /thu-vien-so/* · /nghiem-thu/"]
  end
  F -- "/api/v1/*, /api/home… → Java" --> J["Java 21 · Spring Boot 4.1.1<br/>Spring Security (JDBC Session, CSRF, Forwarded Headers)"]
  J --> P[("PostgreSQL 17.4 + pgvector<br/>Flyway V1–V50 · 199 bảng")]
  J --> M["Mailpit (SMTP thử :1025/:8025)"]
  J -- "HTTPS allowlist" --> X["Bên thứ 3: GDL, taphuan.nxbgd.vn,<br/>OpenStax, 14 nguồn tin"]
  J -. "Tầng 3 tùy chọn (chỉ kiến thức chung,<br/>0 dữ liệu cá nhân)" .-> G["Gemini API (gemini-4-hydrogen)"]
```

- **Một địa chỉ duy nhất (`http://127.0.0.1:5173`):** Phục vụ trang chính HTML, toàn bộ ứng dụng React (cổng nội bộ + thư viện `/thu-vien-so/*`) và trang minh chứng `/nghiem-thu/`; mọi API đi qua Java `:8080`. Tiến trình Node 8800 và Python 5180 cũ đã tắt hoàn toàn.
- **Modular Monolith trên Java 21 + Spring Boot 4.1.1:** Các phân hệ nghiệp vụ (`portal`, `profile`, `account`, `grading`, `timetable`, `department`, `library`, `exambank`, `excel`, `ai`, `lessonlog`, `examsession`, `health`, `fee`, `facility`, `notification`, `admission`, `rollover`, `retest`, `graduation`, `emulation`, `correspondence`, `staffleave`, `parentmeeting`, `staffeval`, `counseling`, `clubs`, `sdoreports`) chạy chung giao dịch ACID trong PostgreSQL 17.4; nhật ký kiểm toán (`audit_logs`) và outbox ghi cùng giao dịch.
- **Bảo mật:** Cookie phiên JDBC + CSRF; khóa lạc quan `version` (HTTP 409 khi sửa đồng thời); `ProblemDetail` tiếng Việt nhất quán; `ClientIpResolver` hỗ trợ `server.forward-headers-strategy=framework`; giới hạn tần suất bền vững trong PostgreSQL (`public_rate_limits`); tệp tải lên lưu UUID ngoài thư mục tĩnh; chống SSRF cho proxy sách số (chỉ `https`, cổng 443, host cố định).

---

## Chương 3. Cơ sở dữ liệu (Flyway V1–V50)

Toàn bộ lược đồ quản lý bằng **49 tệp migration Flyway** liên tục (`V1–V45`, `V47–V50`; bỏ trống số V46 do M12A đổi số thành V49 khi gộp sau M12B), tổng **199 bảng** (`196` bảng V1–V49 + `3` bảng M13: `user_login_aliases`, `account_activation_tokens`, `parent_registration_otps`) và **438 khóa ngoại** trên V50 (`435/435` khóa ngoại được kiểm toán `0` mồ côi trên V49 + `3` khóa ngoại mới của V50):

| Dải Migration | Phân hệ / Nội dung chính |
|---|---|
| `V1–V23` | Nền tảng cốt lõi kế thừa (tài khoản, phiên JDBC, năm học, lớp, học sinh, điểm danh, nội dung, văn bản, thủ tục một cửa, Đoàn trường, kiểm toán, AI RAG gốc) — giữ nguyên checksum |
| `V24–V27` | Tin tức tự động 14 nguồn + hỏi đáp Liên hệ (`V24`), 15 vai trò & phạm vi (`V25`), hồ sơ chi tiết HS và cán bộ (`V26–V27`) |
| `V28–V30` | Sổ điểm TT22 & học bạ có `revision` (`V28`), môn CT 2018 & tổ hợp (`V29`), thời khóa biểu tự xếp (`V30`) |
| `V31–V35` | Khen thưởng/kỷ luật (`V31`), 8 tổ chuyên môn (`V32`), thư viện số không lưu nội dung (`V33`), sách giấy/thẻ/mượn trả (`V34`), ngân hàng đề VNHSGE & cụm chuyên đề (`V35`) |
| `V36–V37` | **M8:** Sổ đầu bài điện tử, lịch báo giảng, tuần duyệt/mở khóa, đồng bộ vắng buổi (`V36`); kỳ thi tập trung, lịch thi, phòng ≤24 HS, giám thị, số báo danh & đồng bộ điểm TT22 (`V37`) |
| `V38–V39` | **M10:** Tuyển sinh lớp 10 (6 bước, mã tra cứu băm SHA-256, tổ hợp & xếp lớp ≤45 HS) (`V38`); kết chuyển năm học & lịch sử hoàn tác có bảo vệ (`V39`) |
| `V40–V43` | **M9:** Y tế học đường TTLT 13/2016 (`V40`); khoản thu mô phỏng miễn học phí NQ 217/2025 (`V41`); cơ sở vật chất, kiểm kê, bảo trì & đặt phòng (`V42`); thông báo đa kênh & tùy chọn phụ huynh (`V43`) |
| `V44–V45` | **M11:** Kiểm tra lại & rèn luyện hè Điều 12–14 TT22/TT89 có revision học bạ (`V44`); thi & xét công nhận tốt nghiệp THPT (`V45`) |
| `V47–V48` | **M12B:** Đánh giá chuẩn GV (`TT20_2018` / `TT30_2026`), BDTX 120 tiết, vai trò & lịch/hồ sơ tư vấn tâm lý bảo mật (`V47`); câu lạc bộ học sinh, điểm danh CLB & kỳ báo cáo Sở + hàm `sdo_report_data()` (`V48`) |
| `V49` | **M12A:** Thi đua nề nếp lớp (7 tiêu chí), văn thư đi/đến (số công văn duy nhất theo năm & chiều) + lịch công tác tuần, nghỉ phép GV → dạy thay (chống trùng tiết TKB/lớp/GV, liên kết `lesson_logs`), họp phụ huynh & RSVP/điểm danh |
| `V50` | **M13:** Tài khoản HS & PH chuẩn trường thật — `user_login_aliases` (tương thích ngược `demo_school_*`), `account_activation_tokens` (mã kích hoạt băm SHA-256 dùng 1 lần, không lưu mật khẩu thường), `parent_registration_otps` (OTP SĐT 6 số băm SHA-256, tối đa 5 lần thử), cột `guardian_student_links.source` và chỉ mục tra cứu SĐT chuẩn hóa |

```mermaid
erDiagram
  ACADEMIC_YEARS ||--o{ CLASSES : "năm học"
  CLASSES ||--o{ ENROLLMENTS : "ghi danh"
  CLASSES ||--o{ GRADEBOOKS : "sổ điểm TT22"
  CLASSES ||--o{ LESSON_LOGS : "sổ đầu bài V36"
  CLASSES ||--o{ CLASS_EMULATION_ENTRIES : "thi đua V49"
  CLASSES ||--o{ PARENT_MEETINGS : "họp PH V49"
  EXAM_SESSIONS ||--o{ EXAM_ROOMS : "phòng ≤24 V37"
  EXAM_ROOMS ||--o{ EXAM_CANDIDATES : "SBD & điểm"
  STUDENTS ||--o| STUDENT_HEALTH_PROFILES : "y tế V40"
  STUDENTS ||--o{ FEE_INVOICES : "khoản thu V41"
  ADMISSION_CAMPAIGNS ||--o{ ADMISSION_APPLICATIONS : "tuyển sinh V38"
  STUDENTS ||--o{ RETEST_CASES : "KT lại/RL hè V44"
  GRADUATION_EXAMS ||--o{ GRADUATION_CANDIDATES : "tốt nghiệp V45"
  STAFF_LEAVE_REQUESTS ||--o{ STAFF_SUBSTITUTIONS : "dạy thay V49"
  STAFF_PROFILES ||--o{ STAFF_EVALUATIONS : "đánh giá V47"
  STUDENTS ||--o{ COUNSELING_APPOINTMENTS : "tư vấn V47"
  SCHOOL_CLUBS ||--o{ SCHOOL_CLUB_MEMBERSHIPS : "CLB V48"
```

**Dữ liệu mô phỏng "trường thật" (1 lệnh `seed_demo_school.py --reset`, tái lập 2 lần trùng 100% SHA-256 trên 77 bảng nền + M10/M11/M12A/M12B/M13, 56/56 kiểm tra DL đạt):**
504 HS đang học (100% có tài khoản `DS-HS-*`) + 336 đã tốt nghiệp, 12 lớp chính (cộng 2 lớp mẫu `DEMO-12A1/12A2` cho E2E cũ, loại khỏi báo cáo Sở), 52 cán bộ, **479 tài khoản phụ huynh đang liên kết** (gồm **25 cặp anh/chị em** dùng chung 1 SĐT phụ huynh + **6 yêu cầu liên kết `PENDING`** chờ GVCN duyệt; tổng cộng **10 tài khoản mẫu chưa kích hoạt** gồm **6 HS** `DS-HS-0835..0840` và **4 PH** `0900083501..0900083801` kèm mã một lần `KH-M13S-*`/`KH-M13P-*`), 3 năm học (2024–2025, 2025–2026 đã khóa & ký học bạ; 2026–2027 đang giữa HK1 tại mốc 28/11/2026), `142.484` dòng điểm, `48.888` dòng điểm danh (74 ngày năm nay), `696` tiết TKB, `4.247` tiết sổ đầu bài, `2` kỳ thi tập trung (`3.150` lượt thí sinh), `300` đầu sách / `1.000` bản / `562` thẻ / `420` lượt mượn giấy / `600` lượt mượn số, `17.054` câu VNHSGE + `32` đề + `1.512` lượt làm, `504` hồ sơ sức khỏe + `504` phiếu thu (học phí 0đ), `400` thiết bị CSVC, `185` hồ sơ tuyển sinh 2026 (`168` nhập học), `26` hồ sơ kiểm tra lại/rèn luyện hè, `168×2` hồ sơ tốt nghiệp 2026/2027, `432` phiếu thi đua, `170` công văn + `72` sự kiện lịch tuần, `44` đơn nghỉ phép + `36` tiết dạy thay khớp sổ đầu bài, `24` buổi họp PH (`1.008` lượt), `43` phiếu đánh giá GV + `252` mục BDTX (120 tiết/GV), `30` lịch/`24` hồ sơ tư vấn bảo mật, `8` CLB (`250` thành viên), `2` kỳ báo cáo Sở.

---

## Chương 4. Phân quyền và bảo vệ dữ liệu nhạy cảm

- Quyền kiểm tra kép trên cả giao diện (ẩn menu/nút) và backend (trả `403`/`401` khi gọi thẳng API).
- **Cách ly tuyệt đối dữ liệu nhạy cảm:**
  - **Y tế học đường (`TTLT 13/2016`):** Nhân viên y tế (`0051`) & BGH xem đầy đủ và ghi `audit_logs` (`HEALTH_RECORD_READ`, không ghi chẩn đoán vào payload audit); GVCN chỉ thấy cảnh báo dị ứng / lưu ý đặc biệt / SĐT khẩn cấp (cả trên UI lẫn Trợ lý AI Tầng 1), gọi thẳng `/health/students/{id}` bị chặn `403`.
  - **Tư vấn tâm lý (`TT18/2025`):** Chỉ cán bộ tư vấn được phân công (`tu_van_tam_ly`) xem/ghi biên bản nội dung và ghi `audit_logs` không chứa nội dung tư vấn; GVCN chỉ thấy lịch tối thiểu của lớp; HS/GV khác gọi `/record` bị `403`; **Trợ lý AI chặn cứng ở Tầng 0** (`FORBIDDEN_SCOPE`), không rò rỉ sang tầng 2/3 hay thông báo ngoài.
  - **Thông báo đa kênh:** Kênh `IN_APP` không thể tắt; kênh ngoài (Email/SMS/Zalo giả lập) chỉ gửi thông báo chung, `0` tin chứa điểm số, số tiền cụ thể hay triệu chứng y tế.

---

## Chương 5. Các quy chế & nghiệp vụ cốt lõi (đối chiếu văn bản hiện hành 28/11/2026)

Chi tiết từng điều khoản xem tại `docs/coordination/2026-11-27/reports/NT-6-QUY-CHE-REPORT.md`:

1. **Điểm, học bạ, kiểm tra lại & rèn luyện hè — Thông tư 22/2021/TT-BGDĐT (sửa đổi, bổ sung Điều 13–14 bởi Thông tư 89/2026/TT-BGDĐT, hiệu lực 01/12/2026):**
   - Số ĐĐGtx (Điều 6.2): môn nhận xét 2 lần/HK; môn điểm số ≤35 tiết: 2, >35–70: 3, >70: 4. Cụm chuyên đề (Điều 6.3, 7.1) tính là 01 ĐĐGtx (cột `CĐ`) của 3 môn theo tổ hợp.
   - Công thức: $\text{ĐTBmhk} = \frac{\sum \text{ĐĐGtx} + 2\cdot\text{ĐĐGgk} + 3\cdot\text{ĐĐGck}}{\text{số ĐĐGtx} + 5}$ (làm tròn 1 chữ số thập phân); $\text{ĐTBmcn} = \frac{\text{ĐTBmhkI} + 2\cdot\text{ĐTBmhkII}}{3}$.
   - Điều chỉnh mức (khoản 3 Điều 9): tụt ≥ 2 mức so với Tốt/Khá chỉ do 01 môn → nâng lên mức liền kề (`oneSubjectAdjustmentGap = 2`).
   - Xét lên lớp, rèn luyện hè & kiểm tra lại (Điều 12–14, sửa đổi bởi TT89/2026): ngưỡng điểm `5,0` và nghỉ tối đa `45` buổi/năm giữ nguyên; làm rõ hoàn thành rèn luyện hè đạt trước khi kiểm tra lại và linh hoạt mốc thời gian cho lớp 12; sau chốt kết quả hè tạo `revision` học bạ mới kèm snapshot trước/sau.
2. **Điều lệ trường phổ thông — Thông tư 15/2026/TT-BGDĐT (hiệu lực 10/05/2026, thay thế TT32/2020):**
   - Sinh hoạt tổ chuyên môn ít nhất 01 lần/02 tuần tại **khoản 3 Điều 13** (dữ liệu 8 tổ × 6 buổi DONE có biên bản & điểm danh).
   - Trần sĩ số lớp THPT tối đa **45 học sinh/lớp** tại **khoản 3 Điều 16** (kiểm soát cứng ở xếp lớp tuyển sinh M10 và kết chuyển năm học).
3. **Miễn học phí công lập & Khoản thu — Nghị quyết 217/2025/QH15 & Nghị định 238/2025/NĐ-CP (hiệu lực 03/09/2025, thay NĐ 81/2021):**
   - Học phí công lập = `0 đ` (bắt buộc ở mức dịch vụ & dữ liệu); các khoản BHYT/dịch vụ hiển thị nhãn minh họa, chỉ ghi nhận thu thủ công nội bộ, không thanh toán trực tuyến.
4. **Thi Tốt nghiệp THPT — Thông tư 24/2024/TT-BGDĐT, Thông tư 13/2026/TT-BGDĐT, 02/VBHN-BGDĐT & Thông tư 10/2026/TT-BGDĐT:**
   - 02 môn bắt buộc (Toán, Ngữ văn) + 02 môn tự chọn; ĐXTN = 50% điểm thi + 50% ĐTB học bạ lớp 10:11:12 trọng số 1:2:3 + điểm ưu tiên/khuyến khích; đồng bộ quyết định sang `year_rollover_graduations`.
5. **Đánh giá chuẩn GV & BDTX — Thông tư 20/2018 → Thông tư 30/2026/TT-BGDĐT (hiệu lực 14/04/2026) & TT17/19-2019 (sửa bởi TT17/2022):**
   - Năm học 2025–2026 giữ khung chuyển tiếp `TT20_2018` (15 tiêu chí); từ 2026–2027 chuyển sang `TT30_2026` theo hạng chức danh (nhãn đánh giá nội bộ). BDTX theo dõi chuẩn 120 tiết/năm.
6. **Các phân hệ vận hành & giảng dạy khác:**
   - **Thời khóa biểu (`TimetableSolver.java`):** MRV + quay lui giới hạn 80.000 bước + cải thiện cục bộ; 12 lớp / 348 tiết xếp `< 1 s`, `0` vi phạm cứng, tối đa 6 tiết/ngày/GV.
   - **Thư viện số & sách giấy:** 190 GDL + 219 SGK + 8 OpenStax qua proxy Java (`0` file nội dung lưu đĩa); sách giấy 300 đầu / 1.000 bản, unique partial index bảo đảm tối đa 1 thẻ hoạt động/người và 1 lượt chưa trả/bản sách.
   - **Ngân hàng đề VNHSGE:** 17.054 câu khớp 100% nguồn (arXiv:2305.12199), điểm ôn tập tách biệt tuyệt đối khỏi sổ điểm chính thức.
   - **Sổ đầu bài & Kỳ thi (M8):** Đồng bộ vắng cả buổi về `attendance_records` không ghi đè buổi đã khóa; chia phòng thi ≤24 HS, phân công 2 giám thị không coi môn mình dạy, chênh lệch ≤1 ca, đồng bộ điểm GK về sổ điểm TT22.

---

## Chương 6. Kiến trúc Trợ lý AI nhà trường 3 tầng (MAI + Mở rộng M8–M12)

Khác với giai đoạn cũ (chưa đánh giá chất lượng), tại KH5–KH6 hệ thống đã triển khai hoàn chỉnh **Trợ lý AI 3 tầng an toàn dữ liệu cá nhân** (`modules/ai/`):

```mermaid
flowchart TD
  Q["Câu hỏi người dùng / khách"] --> T0["Tầng 0: Kiểm tra an toàn, chào hỏi,<br/>chặn tư vấn tâm lý (TT18/2025) & phân luồng phạm vi"]
  T0 -- "Chặn nhạy cảm / ngoài phạm vi / hỏi HS ngoài quyền" --> R0["Trả lời từ chối rõ ràng<br/>(FORBIDDEN_SCOPE / AUTH_REQUIRED / POLICY)<br/>0 gọi LLM"]
  T0 -- "Hỏi dữ liệu cá nhân / lớp / trường" --> T1["Tầng 1: PersonalToolsService (SQL trực tiếp theo UserPrincipal)<br/>TKB, điểm TT22, chuyên cần, thư viện, đề ôn tập,<br/>kỳ thi/coi thi M8, y tế GVCN (chỉ dị ứng), khoản thu M9,<br/>tốt nghiệp M11, đơn nghỉ phép/công văn/dạy thay/họp PH/CLB M12"]
  T1 -- "Trả PERSONAL_DATA + bảng cấu trúc" --> OUT["Trả lời chính xác 100% theo DB<br/>(llmUsed = false)"]
  T0 -- "Hỏi quy chế / thủ tục / giới thiệu trường" --> T2["Tầng 2: SchoolKnowledgeSearchService (IDF excerpt)<br/>Tra cứu tri thức chuẩn TT22/TT89, TT15/2026, GDPT 2018"]
  T2 -- "Đủ ngưỡng liên quan" --> OUT2["Trả lời nguyên văn kèm trích dẫn nguồn"]
  T2 -- "Kiến thức học tập chung (toán, lý, giải thích bài)" --> T3["Tầng 3 tùy chọn: Gemini API (gemini-4-hydrogen)<br/>CẤM tuyệt đối gửi mã HS/tên HS/dữ liệu cá nhân;<br/>lỗi 503/429 tự rơi về Tầng 2 kèm thông báo rõ"]
```

- **Chống rò rỉ PII 100%:** Mọi câu hỏi chứa mã HS / tên HS / từ khóa dữ liệu cá nhân đều xử lý hoàn toàn ở Tầng 0–1 (không dạy/không liên kết thì trả `FORBIDDEN_SCOPE`), **tuyệt đối không gửi ra Gemini**.
- **Giới hạn tần suất & IP thật:** Dùng `PublicRateLimiter` theo `u:<userId>` (đã đăng nhập) và `ClientIpResolver` (khách công khai sau proxy), không đếm lặp 2 lần.
- **Độ phủ kiểm thử:** 100% câu hỏi gợi ý của mọi vai trò có test tự động (`SchoolAiAssistantIntegrationTest`), 36 câu QC độc lập (`ai_qc.py`) + 10 câu smoke M8–M12 đều đạt.

---

## Chương 7. Kiểm thử, hiệu năng và bằng chứng nghiệm thu (KH1–KH6 + NT-6)

| Hạng mục kiểm thử | Lệnh / Công cụ | Kết quả thực đo |
|---|---|---|
| **Backend Unit + Live Integration** | `mvnw test -DliveIntegration=true` trên DB trống riêng (`V1–V50`) | **383 / 383 ĐẠT** (`0` lỗi, `0` bỏ qua; gồm `5/5` ca tích hợp M13 đọc thật file `mau-nhap-hoc-sinh-gia-dinh.xlsx` 40 dòng) |
| **Frontend Unit + Component** | `npx vitest run`, `npm run lint`, `npm run build` | **182 / 182 ĐẠT** (`34/34` tệp, gồm `7` test M13; `oxlint` **0 lỗi**; `tsc -b && vite build` đạt **3.784 modules**) |
| **E2E Trình duyệt (Playwright)** | KH1–KH4 (Edge 34/34, Chrome 13/13) + **KH5, KH6 & M13** (`--workers=1`) | **54 / 54 ca E2E KH5+KH6+M13 ĐẠT** (`50/50` KH5–KH6 + **`4/4` M13** `27,3s`), đủ `1440×900` & `390×844`, 0 tràn ngang, 0 lỗi trang, 0 rác DB |
| **CSDL NT-6 Phần B + M13 (`V50`)** | Clean V1→V49, nâng cấp V35→V49, 2 lượt seed V50 SHA-256, 435 FK, 35 quy tắc, 39 `EXPLAIN`, `pg_dump`/`pg_restore` | **49/49 migration (`V1–V50`)**, **138/138 bảng V35 bảo toàn**, **56/56 checks** 2 lượt trùng 100% JSON & SHA-256 (`M13 = 5ed7caaff376...`), **0/435 FK mồ côi**, **0/35 vi phạm**, **39/39 EXPLAIN max `4,942 ms`** (`< 200 ms`), sao lưu/khôi phục gói ZIP khớp **192/192 bảng (100%)** |
| **Thử tải 50 người × 5 phút + Log chậm** | `run_nt6_load_50users.py --duration 300 --concurrency 50` + `log_min_duration_statement=500ms` | **ĐẠT 100%:** `35.211 / 35.211` request `2xx` (**0%** lỗi, **0** 4xx/5xx, `117,18 req/s`, **`p50 = 7,78 ms`**, **`p95 = 21,26 ms`**, `p99 = 42,02 ms`), **`0` slow query `>= 500 ms`**, `0` deadlock / lỗi PG & BE |
| **Bộ QC nghiệp vụ độc lập (`claude-qc/`)** | 6 script (`excel_roundtrip`, `excel_modify`, `ai_qc`, `m8m10_qc`, `m9m11_qc`, `m12_qc`) trên `:5173 → :8080` (`V50`) | **ĐẠT 6 / 6 (0 lỗi nghiệp vụ):** khứ hồi Excel `4f241dce` giữ nguyên, sửa 1 ô & chặn `409`, `ai_qc` 36/36 câu, `m8m10_qc` 33 mục, `m9m11_qc` 28 mục, `m12_qc` 22 mục (`claude-qc-final-summary.md`) |
| **Minh chứng ảnh & video** | `http://127.0.0.1:5173/nghiem-thu/` (`gallery.html`, `ui-matrix.md`, `manifest.json`) | **622 ảnh minh chứng** (501 desktop + 121 mobile, 19 thư mục, 0 thiếu/0 mồ côi) + **22 video demo** (`DEMO-01..22`, `524,6 giây`, phủ đủ KH1–KH6, 16 quyền đăng nhập & trọn bộ M9/M11/M12/M13, 0 liên kết gãy trên 393 liên kết) |

---

## Chương 8. Vận hành và bàn giao

- **Khởi động một lệnh:** `powershell -File infra/scripts/native-demo.ps1 -Action Start` (PostgreSQL 17.4, Mailpit, Java `:8080`, Frontend `:5173`). Mở `http://127.0.0.1:5173` (cổng trường `/`, thư viện `/thu-vien-so/`, cổng nội bộ `/login`, minh chứng `/nghiem-thu/`).
- **Nạp lại dữ liệu demo sạch:** `py -3.12 -I infra/scripts/seed-demo-school/seed_demo_school.py --reset` rồi `--verify` (`SPRING_PROFILES_ACTIVE=demo`; chỉ cho phép chạy trên DB `*_demo`).
- **Tài khoản demo theo vai trò:** mật khẩu `Demo@2026` — đăng nhập theo chuẩn M13 (mã học sinh `DS-HS-*`, SĐT phụ huynh `09000*`, bí danh cũ `demo_school_*` vẫn hoạt động). Chi tiết đầy đủ tất cả vai trò xem tại [DANH-SACH-TAI-KHOAN-DEMO.md](DANH-SACH-TAI-KHOAN-DEMO.md) và [HUONG-DAN-RA-SOAT.md](../acceptance/2026-11-28/HUONG-DAN-RA-SOAT.md).
- **Gói dữ liệu ZIP & tài liệu cài đặt / sử dụng:** Xem [HUONG-DAN-CAI-DAT.md](HUONG-DAN-CAI-DAT.md), [HUONG-DAN-SU-DUNG.md](HUONG-DAN-SU-DUNG.md), [CAI-DAT-CHO-NHOM.md](../nhom/CAI-DAT-CHO-NHOM.md) và script đóng gói/khôi phục trong `infra/scripts/release/`. Bộ dữ liệu VNHSGE đặt ngoài repository (`EXAMBANK_VNHSGE_DIR`, mặc định `C:/pvh-native/datasets/vnhsge`).

---

## Chương 9. Hạn chế và các điểm ghi nhận (không chặn nghiệm thu)

1. **Dữ liệu mô phỏng 100%:** Mọi thông tin học sinh, phụ huynh, cán bộ, số BHYT (`DS-BHYT-*`), phiếu thu dịch vụ, kết quả thi tốt nghiệp đều là dữ liệu giả lập (DL-12 = 0 dữ liệu người thật).
2. **DT-03 (tính tay 5 HS mẫu) & thông lệ trường:** Cần thầy cô xác nhận bảng tính tay 5 HS (`DT-03-TINH-TAY-5-HS.xlsx`), học kỳ đặt cột CĐ (`chuyen_de_tx_terms`), danh sách tổ/tổ hợp môn và khung giờ thực tế của trường THPT Phan Văn Hớn.
3. **Mô phỏng tốt nghiệp 2026 đạt 168/168 (100%):** Thực tế thường có tỉ lệ ~98–99%; có thể bổ sung 2–3 ca chưa đỗ ở đợt mở rộng sau nếu nhà trường muốn diễn tập quy trình xử lý trượt tốt nghiệp trước kết chuyển.
4. **Lớp mẫu cũ `DEMO-12A1/12A2` (41 HS):** Được giữ lại để tương thích ngược E2E cũ và `DemoDataSeeder` (tổng sĩ số DB năm hiện tại là 545/14 lớp), nhưng đã được loại trừ chính xác khỏi hàm `sdo_report_data()` báo cáo Sở (504 HS/12 lớp chính).
5. **Gemini API Tầng 3 (`gemini-4-hydrogen`):** Sử dụng khóa cá nhân qua biến môi trường Windows User (không lưu repo, không in log); khi dịch vụ bên thứ 3 quá tải (503/429), hệ thống tự động rơi về Tầng 2 với thông báo rõ ràng. Một số câu hỏi tự do không khớp dữ liệu cá nhân có thể khớp bài Tầng 2 liên quan thấp (có thể tinh chỉnh ngưỡng điểm liên quan ở giai đoạn sau).
6. **Phê duyệt học bạ & Nghiên cứu RAG/Học đa nhịp:** Ký học bạ là phê duyệt nội bộ có `revision` và `audit_logs` (chưa tích hợp USB Token chữ ký số CA); phần nghiên cứu thực nghiệm học đa nhịp (M12/M13 cũ) vẫn chờ duyệt tập dữ liệu 1.200 mẫu nên không tuyên bố kết quả F1 thực nghiệm.
