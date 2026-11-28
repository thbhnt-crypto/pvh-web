# BÁO CÁO NGHIỆM THU CUỐI CÙNG — HỆ THỐNG QUẢN LÝ TRƯỜNG THPT PHAN VĂN HỚN (`BAO-CAO-CUOI.md`)

- **Ngày chốt bàn giao:** `28/11/2026`
- **Điều phối, Tích hợp & Đảm bảo chất lượng:** `AGY-BE` (Antigravity Backend + Integrator) · **Giao diện, E2E, Minh chứng & HDSD:** `AGY` · **Gói dữ liệu ZIP, Khôi phục, Gitleaks & Hướng dẫn cài đặt:** `Codex` · **Giám sát & Kiểm duyệt:** `Claude`
- **Commit `master` chốt dữ liệu & mã nguồn ứng dụng:** `154c879e07af7305d7d8a9aefd37a42b24fb3e76` (cộng commit khóa báo cáo cuối kế tiếp trên `master` — **0 thay đổi mã nguồn ứng dụng**)
- **Migration Flyway cuối cùng:** **`V50__m13_student_parent_accounts.sql`** (`49` tệp migration `V1–V45, V47–V50` · **`199` bảng** · **`438` khóa ngoại** trên V50; `0` lỗi, `0` mồ côi)
- **Mức độ hoàn thành toàn dự án (KH1–KH6 + NT-6 + M13 + Gói dữ liệu ZIP + Tài liệu PDF/MD):** **100% — ĐẠT NGHIỆM THU (`81 / 82` tiêu chí ĐẠT · `1` CẦN THẦY CÔ `DT-03`)**

---

## 1. Tổng hợp Chỉ số Kiểm thử, Dữ liệu & Hiệu năng (Số thực đo 100%)

| Hạng mục | Lệnh / Phạm vi đo | Kết quả thực đo | Bằng chứng lưu trữ |
|---|---|---|---|
| **Backend Unit + Live Integration** | `mvnw test -DliveIntegration=true` trên DB trống riêng (`V1–V50`) | **`383 / 383` ĐẠT** (`0` lỗi, `0` bỏ qua; gồm `5/5` ca tích hợp M13 đọc thật file `mau-nhap-hoc-sinh-gia-dinh.xlsx` 40 dòng) | `reports/M13-REPORT.md` |
| **Frontend Unit + Lint + Build** | `npx vitest run`, `npm run lint`, `npm run build` | **`182 / 182` ĐẠT** (`34/34` tệp, gồm `7` test M13); `oxlint` **`0` lỗi** (`0` cảnh báo trên tệp mới/M13; `13` cảnh báo nền có sẵn trên `421` tệp); `tsc -b && vite build` đạt **`3.784` modules** | `reports/M13-REPORT.md`, `BIEN-BAN-NGHIEM-THU.md` |
| **Playwright E2E trình duyệt** | KH1–KH4 (Edge `34/34` + Chrome `13/13`) + **KH5, KH6 & M13** (`15` kịch bản, `--workers=1`) | **`54 / 54` ca E2E KH5+KH6+M13 ĐẠT** (`50/50` KH5–KH6 + **`4/4` M13** `27,3s`; `0` lỗi, `0` tràn ngang `1440`/`390`, `0` rác DB) | `reports/NT-6-UI-EVIDENCE-REPORT.md`, `reports/M13-REPORT.md` |
| **Dữ liệu mô phỏng 2 vòng (`V50`)** | `seed_demo_school.py --reset` + `--verify` liên tiếp **2 vòng** trên `thptphanvanhon_demo` | **Vòng 1: `56/56` PASS · Vòng 2: `56/56` PASS** (`EXACT_FULL_JSON_EQUAL = True`, `77/77` bảng nền + `M10`/`M11`/`M12A`/`M12B`/`M13` trùng 100% SHA-256; `M13 = 5ed7caaff376fa2fe6f0acec615ec8373ed4bd6bff3df2d03731523932593a18`; `0` rác `KT-`) | `evidence/M13/m13-seed-two-round.json`, `evidence/NT-6/claude-qc-final-summary.md` |
| **Kiểm thử CSDL NT-6 Phần B** | Clean `V1→V49`, nâng cấp `V35→V49`, `435` FK (V49) → `438` FK (V50), `35` quy tắc nghiệp vụ, `39` `EXPLAIN (ANALYZE, BUFFERS)`, `pg_dump`/`pg_restore` | Clean `48/48` (`3,20 s`) + `V50` (`t`); nâng cấp bảo toàn `138/138` bảng V35 (`0` mất dòng); **`0/435` FK mồ côi**; **`35/35` quy tắc `0` vi phạm**; **`39/39` EXPLAIN max `4,942 ms`** (`< 200 ms`); backup/restore `196/196` bảng khớp 100% | `reports/NT-6-DB-REPORT.md`, `evidence/NT-6/db/` |
| **Thử tải 50 người × 5 phút & Log chậm** | `run_nt6_load_50users.py --duration 300 --concurrency 50` + `log_min_duration_statement=500ms` | **`35.211 / 35.211` HTTP `2xx` (`100,00%`, `0,00%` lỗi, `0` 4xx, `0` 5xx, `0` lỗi mạng, `117,18 req/s`)** · **`p50 = 7,78 ms` · `p95 = 21,26 ms`** (`< 2.000 ms`) · `p99 = 42,02 ms` · **`0` slow query `>= 500 ms`** · **`0` lỗi PG / `0` deadlock / `0` lỗi BE** (đã tắt lại `log_min_duration_statement = -1`) | `evidence/NT-6/db/load-50users.md`, `slow-query-log-audit.json` |
| **6 kịch bản QC độc lập (`claude-qc/`)** | Chạy chốt cả `6/6` script (`excel_roundtrip`, `excel_modify`, `ai_qc`, `m8m10_qc`, `m9m11_qc`, `m12_qc`) trên V50 live qua bí danh `demo_school_*` | **`6 / 6` mã thoát `0`, `0` lỗi nghiệp vụ** (`excel_roundtrip` hash giữ nguyên `4f241dce`, `excel_modify` + chống lặp `409`, `ai_qc` `36/36` câu, `m8m10_qc` `33` mục, `m9m11_qc` `28` mục, `m12_qc` `22` mục + xác minh `6/6` truy vấn tên cột thật UTF-8 = `0` vi phạm) | `evidence/NT-6/claude-qc-final-summary.md` |
| **Minh chứng ảnh & video `/nghiem-thu/`** | `http://127.0.0.1:5173/nghiem-thu/` (`gallery.html`, `ui-matrix.md`, `manifest.json`) | **`622` ảnh minh chứng** (`501` máy tính `1440×900` + `121` di động `390×844`, `19` thư mục phân hệ, `0` thiếu/mồ côi) + **`22` video demo WebM (`DEMO-01..22`, `524,6 giây`)**, phủ đủ 100% KH1–KH6, 16 quyền đăng nhập (`DEMO-18`) và trọn bộ M9/M11/M12/M13 (`DEMO-19..22`) · `393/393` liên kết hợp lệ (`0` gãy) | `docs/acceptance/2026-11-28/gallery.html`, `video/DEMO-18..22.webm`, `video/DEMO-18-roles-menus.json` |
| **Rà soát pháp lý hiện hành** | Đối chiếu toàn bộ văn bản đến mốc `28/11/2026` (BE + FE + Trợ lý AI + Báo cáo) | **100% chuẩn hóa** `TT15/2026` (thay `TT32/2020`), `TT22/2021` sửa đổi bởi `TT89/2026`, `NQ 217/2025/QH15` + `NĐ 238/2025/NĐ-CP` (học phí `0 đ`), `TT24/2024 + TT13/2026 + TT10/2026`, `TT30/2026`, `TT18/2025`, `TT03/25-2024` (`0` còn sót `TT32/2020` hay `NĐ 81/2021`) | `reports/NT-6-QUY-CHE-REPORT.md` |

---

## 2. Hoàn thành M13 — Tài khoản Học sinh & Phụ huynh chuẩn trường THPT thực tế (`V50`)

- **Đăng nhập một ô thống nhất (`/login`):** Học sinh dùng **Mã học sinh** (`DS-HS-0337..0840`), Phụ huynh dùng **Số điện thoại** (`0900033701`, chuẩn hóa khoảng trắng/`+84`), Cán bộ dùng `username`, đồng thời giữ **100% tương thích ngược bí danh cũ `demo_school_*`** qua bảng `user_login_aliases`. Mọi lỗi sai/chưa kích hoạt/bị khóa đều trả đồng nhất `401 INVALID_CREDENTIALS`.
- **Kích hoạt lần đầu & Tự đăng ký OTP không lộ mật khẩu:**
  - `account_activation_tokens`: mã kích hoạt băm SHA-256 dùng 1 lần (`KH-M13S-*`/`KH-M13P-*`), không lưu/không xuất mật khẩu văn bản thường ở bất kỳ đâu (kể cả file Excel bàn giao GVCN).
  - Phụ huynh có SĐT mới chưa có trong hồ sơ gia đình tự đăng ký qua 2 bước OTP giả lập (`/dang-ky-phu-huynh`, tối đa 5 lần thử) dùng **Mã học sinh + Ngày sinh con** (đã bỏ hoàn toàn *"ID học sinh nội bộ"*), sinh liên kết `PENDING` chờ **GVCN đúng lớp** duyệt (`403` cho GVCN lớp khác).
- **Quản trị Giáo vụ + Nhập/Xuất Excel 17 cột & Bàn giao GVCN:** Xem trước bằng `previewToken` SHA-256, báo lỗi tiếng Việt từng dòng (gồm kiểm ngày lịch chặt `ResolverStyle.STRICT` chặn `31/02`), nhận diện anh/chị em cùng SĐT PH dùng chung **1 tài khoản**, nhập lại idempotent `0` trùng; bảng bàn giao 2 sheet (`Tai khoan Hoc sinh`, `Tai khoan Phu huynh`) `0` mật khẩu thường (đã vá triệt để lỗi `HTTP 500` read-only tx trên `exportClassHandover` tại `d942987` nhờ E2E phát hiện).
- **Cổng "Con tôi" (`/portal/con-toi`):** Bộ chọn **"Chọn con"** chuyển tức thì giữa 2 con anh/chị em (`0900033901` → `DS-HS-0339` 12A1 & `DS-HS-0674` 10A1), xem điểm/chuyên cần/TKB/lịch thi/khoản thu, gửi & hủy đơn xin nghỉ học, khóa chặt `403` trên toàn bộ API nếu truy vấn con người khác.
- **Dữ liệu mô phỏng sẵn (`56/56` DL):** `504` HS đang học, `479` tài khoản PH `VERIFIED` (`25` cặp anh/chị em), `10` tài khoản mẫu chưa kích hoạt (`6` HS `DS-HS-0835..0840` + `4` PH `0900083501..0900083801`), `6` yêu cầu `PENDING` chờ GVCN (`0900099101..06`), tệp Excel mẫu `40` HS tại `infra/scripts/seed-demo-school/mau-nhap-hoc-sinh-gia-dinh.xlsx`.

---

## 3. Gói dữ liệu ZIP, Khôi phục DB trắng, Quét bí mật & Thư mục bàn giao `BAN-GIAO-20261128\`

### 3.1. Gói dữ liệu ZIP & Kiểm chứng khôi phục
- **Tệp ZIP chính thức (ngoài repo):** `D:\Đồ án chuyên ngành\BAN-GIAO-20261128\pvh-data-bundle-20261128-2250.zip` (**`2.923.915 bytes`** ≈ `2,79 MB`)
- **SHA-256:** `d0571d748469745a1c380d7d258ac3088f0c4f24eef7c489c813705527a5af5d` (đối chiếu khớp 100% với `SHA256SUMS.txt`)
- **Bản quyền VNHSGE & Bảo mật dữ liệu trong gói:** Nội dung câu hỏi/phương án VNHSGE (không xác nhận quyền phân phối lại) được tách sạch khỏi dump và dựng lại nguyên ID từ nguồn pin `04c845dccd5bf7b619e1e6b3ddae4d53c1264620` có kiểm SHA-256; phiên đăng nhập, log vận hành và OTP ngắn hạn bị loại trừ khỏi dump; chỉ giữ mã kích hoạt cố định của seed M13 để kiểm thử.
- **Kiểm thử khôi phục của Codex (`thptphanvanhon_bundletest_demo`, DB trắng):** Flyway `V50`, **`192 / 192` bảng khớp `fingerprint.json` (100%)**, **`56 / 56` DL ĐẠT**, PID dịch vụ live `:5173`/`:8080` không bị ảnh hưởng.
- **Kiểm chéo độc lập Mục 5 `HUONG-DAN-CAI-DAT.md` của AGY trên DB trắng (`thptphanvanhon_bundletest_demo`, `22,05s`):** **ĐẠT 100%** — SHA-256 trùng khớp `SHA256SUMS.txt`, cấu trúc ZIP đúng commit `154c879` + Flyway `V50` + VNHSGE pin, restore `EXIT=0` đạt **`192/192` bảng fingerprint (100%)**, **`56/56` DL**, truy vấn `psql` độc lập xác nhận `max_flyway=50`, `49` migration, `199` bảng, `1.319` bí danh đăng nhập, `10` token kích hoạt (`6` HS + `4` PH), PID dịch vụ live `5173/8080/8025` giữ nguyên. AGY bắt được 1 chi tiết cờ lệnh Mục 1 (`mailpit.exe --version` → `mailpit.exe version`) — đã sửa ngay trong `HUONG-DAN-CAI-DAT.md` & tái xuất `HUONG-DAN-CAI-DAT.pdf`.
- **Quét bí mật & `.gitignore` (`secret-scan-and-release-check.ps1`):**
  - `.gitignore` đạt **`11 / 11` probe** (chặn `*.zip`, `*.dump`, `.env*` trừ `.env.example`, `library-admin-access.txt`, `resource-cache/`, `*.db*`, `*.pem`, `*.key`).
  - Gitleaks `8.30+` (`--redact=100`): **`0` phát hiện cần xử lý** trên Working tree, Git index, lịch sử `HEAD`, nội dung ZIP, SQL giải nén từ dump và toàn bộ thư mục `BAN-GIAO-20261128\` (`3` mẫu demo cố định đã đối chiếu là 2 ví dụ hợp đồng API và 1 challenge hết hạn; chứng chỉ Sectigo PEM là CA công khai).

### 3.2. Danh sách đầy đủ tệp trong thư mục bàn giao riêng (`D:\Đồ án chuyên ngành\BAN-GIAO-20261128\`, local — không commit)
1. `pvh-data-bundle-20261128-2250.zip` + `SHA256SUMS.txt` (gói dữ liệu V50/M13 + mã kiểm toàn vẹn)
2. `HUONG-DAN-CAI-DAT.md` & **`HUONG-DAN-CAI-DAT.pdf`** (`1,68 MB`, đầy đủ 11 mục + ảnh)
3. `HUONG-DAN-SU-DUNG.md` & **`HUONG-DAN-SU-DUNG.pdf`** (`6,60 MB`, đầy đủ 16 vai trò, KH1–KH6 + M13 + AI 3 tầng + 20 ảnh minh chứng)
4. `TAI-KHOAN-DEMO.md` + **`DANH-SACH-TAI-KHOAN-DEMO.xlsx`** (`5` sheet đủ `1.386` tài khoản trường mô phỏng) + **`TAI-KHOAN-DEMO-TRONG-TAM-THEO-VAI-TRO.xlsx`** (`1` sheet gọn `23` dòng test đủ 100% mọi vai trò & ca biên; `0` khóa/mật khẩu thật)
5. `BAO-CAO-CUOI.md` (báo cáo này — kèm Bảng Hướng dẫn Sử dụng nhanh & bảng mốc thời gian video 16 quyền bên dưới)
6. `BIEN-BAN-NGHIEM-THU.md` & `BAO-CAO-KY-THUAT.md` (bản sao đầy đủ đã khóa số liệu V50/M13)
7. **Bộ video bổ sung theo yêu cầu:** `DEMO-18-dang-nhap-16-vai-tro.webm` (`107,7s`), `DEMO-18-roles-menus.json`, **`DEMO-19.webm`** (M9 · `38,4s`), **`DEMO-20.webm`** (M11 · `27,4s`), **`DEMO-21.webm`** (M12 8 phân hệ · `44,4s`), **`DEMO-22.webm`** (M13 Tài khoản HS/PH + Excel 17 cột · `41,1s`) — đều xem trực tuyến ngay tại `http://127.0.0.1:5173/nghiem-thu/` (`22` video)
8. **`DT-03-TINH-TAY-5-HS.xlsx`** — bảng tính tay 5 học sinh mẫu đối chiếu Thông tư 22/2021 sẵn gửi thầy cô ký xác nhận

---

## 4. Bảng Hướng dẫn Sử dụng nhanh theo Vai trò & Phân hệ (theo yêu cầu bàn giao)

> **Địa chỉ truy cập duy nhất sau khi khởi động (`native-demo.ps1 -Action Start -SkipBuild`):**
> - **Cổng trường công khai:** `http://127.0.0.1:5173/` · **Thư viện số:** `http://127.0.0.1:5173/thu-vien-so/` · **Đăng nhập nội bộ:** `http://127.0.0.1:5173/login`
> - **Kích hoạt tài khoản lần đầu:** `http://127.0.0.1:5173/kich-hoat-tai-khoan` · **Phụ huynh tự đăng ký OTP:** `http://127.0.0.1:5173/dang-ky-phu-huynh`
> - **Thư viện ảnh & 22 video minh chứng nghiệm thu (gồm `DEMO-18` 16 quyền + `DEMO-19..22` M9/M11/M12/M13):** `http://127.0.0.1:5173/nghiem-thu/` · **Hộp thư mô phỏng Mailpit:** `http://127.0.0.1:8025/`
> - **Mật khẩu demo chung:** `Demo@2026` (riêng `admin` kỹ thuật dùng `Admin@123456`). Xem đủ 16 vai trò và cặp anh/chị em tại `TAI-KHOAN-DEMO.md` và chi tiết từng bước + 20 ảnh minh họa tại `HUONG-DAN-SU-DUNG.pdf`.

| Vai trò | Tài khoản demo mẫu (M13 / bí danh cũ) | Đường dẫn chính | Các thao tác nghiệp vụ chính | Giới hạn quyền & Lưu ý bảo mật |
|---|---|---|---|---|
| **Khách (chưa đăng nhập)** | Không cần đăng nhập | `/`, `/thu-vien-so/`, `/tuyen-sinh`, `/dich-vu-cong`, `/kich-hoat-tai-khoan`, `/dang-ky-phu-huynh` | Xem tin tức 14 nguồn, đọc sách mở GDL/SGK/OpenStax, tra cứu kết quả tuyển sinh lớp 10 bằng mã hồ sơ, gửi hỏi đáp Liên hệ, kích hoạt tài khoản mới bằng mã 1 lần hoặc tự đăng ký phụ huynh bằng SĐT + OTP giả lập | Trợ lý AI chỉ trả lời Tầng 2 (quy chế/tuyển sinh/liên hệ); chặn hỏi điểm cá nhân (`AUTH_REQUIRED`), giới hạn tần suất tra cứu (10 lần sai → `429`) |
| **Học sinh** | `DS-HS-0337` hoặc `DS-HS-0350` *(bí danh `demo_school_student_0337`)* · Chưa kích hoạt: `DS-HS-0835` (`KH-M13S-0835`) | `/portal/tong-quan`, `/portal/so-diem`, `/portal/hoc-ba`, `/portal/thoi-khoa-bieu`, `/portal/diem-danh`, `/portal/ngan-hang-de`, `/portal/ky-thi`, `/portal/khoan-thu`, `/portal/clb`, `/portal/tu-van-tam-ly` | Xem điểm đã công bố, học bạ 3 năm, TKB lớp, chuyên cần, làm đề ôn tập VNHSGE có giờ, xem lịch thi/SBD, tra khoản thu (học phí `0 đ`), mượn sách giấy/số, đăng ký CLB, xem lịch tư vấn cá nhân & hỏi Trợ lý AI Tầng 1–3 | Chỉ xem dữ liệu của chính mình (`403` khi gọi API HS khác); không đọc được biên bản tư vấn tâm lý chi tiết; điểm ôn tập tách biệt sổ điểm chính thức |
| **Phụ huynh** | 1 con: `0900033701` *(bí danh `demo_school_guardian_0337`)* · **2 con anh/chị em:** `0900033901` (12A1 + 10A1) | `/portal/con-toi`, `/portal/thong-bao`, `/portal/hop-phu-huynh`, `/portal/khoan-thu` | Mở Cổng **"Con tôi"**, dùng bộ chọn **"Chọn con"** để đổi nhanh giữa các con; xem tổng hợp điểm/chuyên cần/TKB/lịch thi/khoản thu; gửi/hủy đơn xin nghỉ phép cho con; xác nhận tham dự họp PH (RSVP); cài đặt kênh thông báo | Chỉ xem con đã `VERIFIED` (`403` trên mọi API con người khác); kênh `IN_APP` không thể tắt; kênh ngoài không chứa điểm/số tiền/triệu chứng y tế |
| **Giáo viên bộ môn (GVBM)** | `demo_school_staff_0005` (Toán 12A1) | `/portal/so-diem`, `/portal/so-dau-bai`, `/portal/thoi-khoa-bieu`, `/portal/ngan-hang-de`, `/portal/co-so-vat-chat`, `/portal/nghi-phep` | Nhập điểm TX/GK/CK/thi bù, nhập/xuất Excel sổ điểm có `previewToken`, ghi & ký sổ đầu bài + in A4 lịch báo giảng, soạn/giao đề VNHSGE & chấm tự luận, đặt phòng bộ môn (tự chống trùng TKB/lịch thi `409`), nộp đơn nghỉ phép & xem dạy thay | Chỉ thao tác đúng lớp/môn được phân công; sổ đã khóa phải gửi yêu cầu sửa kèm minh chứng; bị `403` với bệnh án y tế & hồ sơ tư vấn |
| **Giáo viên chủ nhiệm (GVCN)** | `demo_school_staff_0033` (12A1) · `demo_school_staff_0001` (12A3) | `/portal/tai-khoan-hs-ph`, `/portal/hoc-vu`, `/portal/diem-danh`, `/portal/so-diem`, `/portal/y-te`, `/portal/hop-phu-huynh`, `/portal/thi-dua` | Duyệt/từ chối yêu cầu liên kết phụ huynh `PENDING` đúng lớp mình chủ nhiệm; xuất **Bảng bàn giao tài khoản lớp `.xlsx`** (chỉ mã kích hoạt, `0` mật khẩu); điểm danh & duyệt đơn xin nghỉ; chốt rèn luyện TT22; tổ chức họp PH; xem cảnh báo dị ứng lớp | Chỉ duyệt liên kết & xuất bàn giao đúng lớp mình chủ nhiệm (`403` lớp khác); ở Y tế chỉ thấy cảnh báo dị ứng/SĐT khẩn cấp (`403` bệnh án chi tiết); ở Tư vấn chỉ thấy lịch tối thiểu |
| **Tổ trưởng / Tổ phó CM** | `demo_school_staff_0001` (Tổ trưởng Toán) · `…0002` (Tổ phó) | `/portal/to-chuyen-mon`, `/portal/ngan-hang-de`, `/portal/nghi-phep`, `/portal/danh-gia-gv` | Duyệt kế hoạch giảng dạy của tổ (nháp → tổ trưởng → PHT), lập lịch họp tổ (≥1 lần/2 tuần theo `TT15/2026`), ghi biên bản/điểm danh, duyệt đề chia sẻ tổ, xem nghỉ phép/dạy thay trong tổ | Chỉ duyệt trong phạm vi tổ chuyên môn mình quản lý (`403` với tổ khác) |
| **Giáo vụ** | `demo_school_staff_0046` | `/portal/tai-khoan-hs-ph`, `/portal/ho-so-hoc-sinh`, `/portal/thoi-khoa-bieu`, `/portal/ky-thi`, `/portal/tuyen-sinh`, `/portal/ket-chuyen`, `/portal/kiem-tra-lai`, `/portal/tot-nghiep` | Tạo/sửa tài khoản HS & PH, nhập/xuất **Excel 17 cột** HS + gia đình, gửi lại mã kích hoạt, xuất bàn giao mọi lớp; xếp TKB tự động 12 lớp (`<1s`); xếp phòng thi ≤24 HS & phân công 2 giám thị; vận hành Tuyển sinh lớp 10 6 bước (≤45 HS/lớp); chạy thử Kết chuyển; quản lý Kiểm tra lại & Tốt nghiệp THPT | Quyền học vụ toàn trường; bị chặn đọc bệnh án y tế chi tiết và biên bản tư vấn tâm lý |
| **Ban Giám hiệu (Hiệu trưởng / PHT)** | `demo_school_staff_0043` (HT) · `…0044` (PHT) | `/portal/hoc-ba`, `/portal/bao-cao-so`, `/portal/danh-gia-gv`, `/portal/nghi-phep`, `/portal/thong-bao`, `/portal/tuyen-sinh`, `/portal/tot-nghiep` | Phê duyệt & ký học bạ (có `revision`), duyệt kế hoạch tổ, duyệt nghỉ phép & bố trí dạy thay, đánh giá chuẩn GV (`TT20/2018 → TT30/2026`) & BDTX 120 tiết, khóa & xuất Excel 4 biểu Báo cáo Sở GD&ĐT, xem thống kê toàn trường & hỏi Trợ lý AI điều hành | Mọi phê duyệt/ký/khóa đều ghi `audit_logs`; không tự đọc biên bản tư vấn tâm lý chi tiết |
| **Văn phòng** | `demo_school_staff_0047` | `/portal/van-thu`, `/portal/co-so-vat-chat`, `/portal/dich-vu-cong`, `/portal/noi-dung` | Quản lý sổ công văn đi/đến (tự chặn trùng số & cờ quá hạn), lập lịch công tác tuần, quản lý 400 thiết bị CSVC/kiểm kê/bảo trì, tiếp nhận & trả lời thủ tục một cửa / hỏi đáp Liên hệ | Không có quyền sửa điểm số hoặc đọc bệnh án/tư vấn |
| **Kế toán** | `demo_school_staff_0050` | `/portal/khoan-thu` | Quản lý danh mục khoản thu (học phí công lập khóa `0 đ` theo `NQ 217/2025/QH15`), lập phiếu thu dịch vụ/BHYT minh họa, ghi nhận thu thủ công & in biên lai A5, xuất Excel công nợ | Chỉ ghi nhận thu nội bộ (không tích hợp thanh toán trực tuyến) |
| **Nhân viên Y tế** | `demo_school_staff_0051` | `/portal/y-te` | Xem/cập nhật 504 hồ sơ sức khỏe & BHYT (`TTLT 13/2016`), ghi nhận lượt khám phòng y tế, cảnh báo dị ứng (chia sẻ tối thiểu sang GVCN), thống kê BMI toàn trường | Mọi lượt mở hồ sơ chi tiết tự động ghi `audit_logs` (`HEALTH_RECORD_READ`, không lưu chẩn đoán trong payload audit) |
| **Thủ thư** | `demo_school_staff_0049` | `/portal/thu-vien`, `/thu-vien-so/` | Quản lý 300 đầu sách / 1.000 bản sách giấy, cấp/gia hạn/khóa/cấp lại thẻ thư viện, duyệt mượn & ghi nhận trả sách (tự tính `late_days`), nhập sách bằng Excel chống lặp `409`, xuất danh sách quá hạn | Quản trị trực tiếp bằng vai trò `thu_thu` (không còn tài khoản admin thư viện cũ) |
| **Giám thị & Bí thư Đoàn** | `demo_school_staff_0052` (Giám thị) · `doan_truong` / `Staff@123` (Đoàn) | `/portal/thi-dua`, `/portal/doan-truong`, `/portal/clb` | Chấm điểm thi đua nề nếp 7 tiêu chí liên kết số tiết tốt sổ đầu bài, lập bảng xếp hạng tuần; quản lý hoạt động Đoàn & 8 Câu lạc bộ học sinh | Không xem điểm sổ điểm hay hồ sơ nhạy cảm |
| **Cán bộ Tư vấn tâm lý** | `demo_school_staff_0001` *(kiêm Tổ trưởng Toán)* | `/portal/tu-van-tam-ly` | Quản lý lịch hẹn và ghi chép hồ sơ tư vấn bảo mật theo `TT18/2025/TT-BGDĐT` | Cách ly tuyệt đối: chỉ cán bộ được phân công đọc `/record` (ghi `audit_logs` không chứa nội dung); chặn cứng ở Trợ lý AI Tầng 0 & mọi thông báo ngoài |
| **Admin kỹ thuật** | `admin` / `Admin@123456` | `/portal/quan-tri/tai-khoan`, `/portal/quan-tri/phong-ban`, `/portal/nhat-ky` | Quản trị tài khoản hệ thống, phân quyền vai trò/phạm vi, cấu hình phòng ban, tra cứu nhật ký kiểm toán kỹ thuật | **Không mặc định đọc được** điểm số, hồ sơ học tập, thống kê ngân hàng đề, bệnh án hay tư vấn tâm lý (`PQ-04`) |

> **Trợ lý AI Nhà trường 3 tầng** (nút nổi góc phải mọi trang): **Tầng 0** kiểm soát quyền & chặn tư vấn tâm lý/prompt injection (`0` gọi LLM); **Tầng 1** truy vấn SQL trực tiếp đúng phạm vi vai trò đang đăng nhập (`100%` số liệu thật từ DB); **Tầng 2** tra cứu quy chế `TT22/TT89`, `TT15/2026`, tuyển sinh kèm trích nguồn; **Tầng 3 (Gemini tùy chọn)** chỉ hỗ trợ giải thích kiến thức chung (tuyệt đối không gửi mã/tên HS, tự rơi về Tầng 2 khi quá tải).

### 4.1. Video quay tất cả màn hình đăng nhập theo từng quyền (`DEMO-18.webm` — `107,7 giây`, `1440×900`)

- **Xem trực tiếp trong trình duyệt:** `http://127.0.0.1:5173/nghiem-thu/` (chọn bước **`DEMO-18`**) hoặc mở trực tiếp tệp video [`DEMO-18.webm`](../../../acceptance/2026-11-28/video/DEMO-18.webm) (và bản sao trong thư mục bàn giao `D:\Đồ án chuyên ngành\BAN-GIAO-20261128\DEMO-18-dang-nhap-16-vai-tro.webm`, dung lượng `27,6 MB`).
- **Dữ liệu đối chiếu menu tự trích xuất từ Playwright:** [`DEMO-18-roles-menus.json`](../../../acceptance/2026-11-28/video/DEMO-18-roles-menus.json) (`0` thay đổi CSDL trong quá trình quay).
- **Mở đầu (`00:00–00:05`):** Màn hình `/login` chưa đăng nhập với ô định danh thống nhất (*"Mã học sinh / Số điện thoại / Tên đăng nhập"*) cùng nút *Kích hoạt tài khoản lần đầu* và *Phụ huynh tự đăng ký OTP*.

| STT | Mốc video | Vai trò đăng nhập | Tài khoản | Tên hiển thị | Số mục menu | Những mục menu nổi bật / Phân tách quyền thực tế hiện trên màn hình |
|---:|---|---|---|---|---:|---|
| 1 | `00:05` | **Học sinh (12A1)** | `DS-HS-0350` | Trần Minh Hương | `22` | Học tập cá nhân: TKB, Điểm danh, Sổ điểm, Học bạ, Kiểm tra lại, Tốt nghiệp, Kỳ thi, Ngân hàng đề, Quiz, Thư viện, Y tế, Khoản thu, Thi đua, Họp PH, Tư vấn, CLB, Trợ lý AI *(ẩn toàn bộ mục quản trị/nhân sự)* |
| 2 | `00:11` | **Phụ huynh (2 con 12A1 & 10A1)** | `0900033901` | Mai Thanh My | `20` | Nổi bật mục **"Con tôi"** ngay đầu menu (chuyển nhanh 2 con anh/chị em), Hồ sơ, Thư viện, TKB, Điểm danh, Sổ điểm, Học bạ, Kỳ thi, Y tế, Khoản thu, Họp PH, Trợ lý AI *(ẩn Tư vấn tâm lý & CLB)* |
| 3 | `00:17` | **Giáo viên bộ môn (thuần)** | `demo_school_staff_0037` | Hồ Thị Hương | `21` | Giảng dạy thuần: Tổ chuyên môn, TKB, Sổ đầu bài & Báo giảng, Sổ điểm TT22, Ngân hàng đề, Học trực tuyến, CSVC, Văn thư/Lịch tuần, Nghỉ phép & Dạy thay, Đánh giá GV & BDTX *(ẩn nhóm chủ nhiệm & quản trị trường)* |
| 4 | `00:23` | **Giáo viên chủ nhiệm (12A1)** | `demo_school_staff_0033` | Nguyễn Hồng Thảo | `30` | Đủ nhóm giảng dạy + chủ nhiệm lớp 12A1: **Tài khoản HS & PH** (duyệt liên kết & xuất bàn giao lớp 12A1), Điểm danh, Học bạ, Họp PH, cảnh báo dị ứng Y tế lớp, Khoản thu lớp |
| 5 | `00:30` | **Tổ trưởng Toán + Tư vấn tâm lý** | `demo_school_staff_0001` | Đỗ Ngọc Anh | `30` | Quản lý Tổ chuyên môn (`TT15/2026`), duyệt kế hoạch & đề tổ Toán, kiêm truy cập hồ sơ chi tiết **Tư vấn tâm lý học đường** (`TT18/2025`, có ghi audit) |
| 6 | `00:35` | **Tổ phó chuyên môn** | `demo_school_staff_0039` | Võ Bảo Hà | `21` | Tổ chuyên môn & Sinh hoạt (soạn kế hoạch, biên bản họp tổ), Ngân hàng đề, Sổ điểm, Sổ đầu bài, Nghỉ phép, Đánh giá GV & BDTX |
| 7 | `00:41` | **Giáo vụ** | `demo_school_staff_0046` | Huỳnh Hữu Bảo | `29` | Đủ cụm Học vụ toàn trường: **Tài khoản HS & PH (Excel 17 cột)**, Tuyển sinh lớp 10, **Kết chuyển năm học**, TKB, Sổ đầu bài, Sổ điểm, Học bạ, Kiểm tra lại, Tốt nghiệp, Kỳ thi, **Báo cáo Sở** *(ẩn Y tế, Khoản thu, Tư vấn)* |
| 8 | `00:47` | **Hiệu trưởng** | `demo_school_staff_0043` | Đỗ Khánh Chi | `39` | Điều hành toàn trường (bảng tổng quan Chuyên cần/BGH): đủ mọi phân hệ quản lý, phê duyệt/ký học bạ, đánh giá GV, Báo cáo Sở, Nghiên cứu AI |
| 9 | `00:54` | **Phó Hiệu trưởng** | `demo_school_staff_0044` | Võ Hoàng Nam | `37` | Điều hành chuyên môn toàn trường (bảng tổng quan BGH), duyệt kế hoạch tổ, TKB, học bạ, kỳ thi, Báo cáo Sở *(không gồm Đánh giá GV & Tư vấn riêng)* |
| 10 | `01:00` | **Văn phòng** | `demo_school_staff_0047` | Nguyễn Hồng Vy | `9` | Thu gọn đúng nghiệp vụ hành chính: **Biên tập & xuất bản, Một cửa & Góp ý, CSVC & Thiết bị (400 TB), Văn thư & Lịch công tác**, Thi đua, Nghỉ phép, AI *(ẩn toàn bộ Sổ điểm/Hồ sơ HS)* |
| 11 | `01:05` | **Kế toán** | `demo_school_staff_0050` | Phạm Văn Hùng | `7` | Trọng tâm **Khoản thu & Miễn giảm** (học phí 0 đ `NQ 217/2025`, BHYT/dịch vụ, biên lai A5), Thi đua, Văn thư, Nghỉ phép, AI |
| 12 | `01:11` | **Nhân viên Y tế** | `demo_school_staff_0051` | Mai Khánh Anh | `7` | Trọng tâm **Y tế học đường** (504 hồ sơ sức khỏe `TTLT 13/2016`, ghi audit), Thi đua, Văn thư, Nghỉ phép, AI |
| 13 | `01:16` | **Thủ thư** | `demo_school_staff_0049` | Huỳnh Thanh Thảo | `7` | Trọng tâm **Thư viện & Mượn sách** (quầy thủ thư, thẻ, nhập Excel, quá hạn), Thi đua, Văn thư, Nghỉ phép, AI |
| 14 | `01:22` | **Giám thị** | `demo_school_staff_0052` | Trần Đức Đạt | `11` | Trọng tâm **Điểm danh & Chuyên cần, Thi đua nề nếp lớp, Kỳ thi tập trung, Đoàn trường**, Báo cáo BGH, Văn thư, Nghỉ phép, AI |
| 15 | `01:27` | **Bí thư Đoàn trường** | `doan_truong` | DEMO — doan_truong | `9` | Trọng tâm **Đoàn trường & Thi đua, Thi đua nề nếp lớp, Câu lạc bộ học sinh (8 CLB)**, Biên tập & xuất bản, Văn thư, Nghỉ phép, AI |
| 16 | `01:33` | **Admin kỹ thuật** | `admin` | DEMO — admin | `8` | Chỉ quản trị kỹ thuật (**Quản lý Người dùng & Quyền, Phòng ban & Tổ CM, Biên tập, Thư viện, Báo cáo, Nghiên cứu AI**) — **ẩn hoàn toàn Điểm số, Học bạ, Hồ sơ HS, Y tế & Tư vấn tâm lý (`PQ-04`)** |

---

## 5. Danh sách tài liệu đã khóa & Hạng mục tồn đọng không chặn

### 5.1. Tài liệu nghiệm thu & bàn giao đã cập nhật đồng bộ 100%
- Biên bản nghiệm thu (`81/82` ĐẠT · `1` `DT-03`): `docs/acceptance/2026-11-28/BIEN-BAN-NGHIEM-THU.md`
- Hướng dẫn rà soát 22 bước (gồm M13): `docs/acceptance/2026-11-28/HUONG-DAN-RA-SOAT.md`
- Báo cáo kỹ thuật (`V1–V50` + M13 + AI 3 tầng): `docs/handover/BAO-CAO-KY-THUAT.md`
- Hướng dẫn cài đặt (`11` mục + `restore-bundle.ps1`): `docs/handover/HUONG-DAN-CAI-DAT.md` & `.pdf`
- Hướng dẫn sử dụng (`16` vai trò + KH1–KH6 + M13 + `20` ảnh): `docs/handover/HUONG-DAN-SU-DUNG.md` & `.pdf`
- Danh sách tài khoản demo riêng: `docs/handover/DANH-SACH-TAI-KHOAN-DEMO.md` (`TAI-KHOAN-DEMO.md`)
- Hướng dẫn nhóm cập nhật V50: `docs/nhom/CAI-DAT-CHO-NHOM.md`
- Release notes sẵn sàng phát hành: `docs/handover/RELEASE-NOTES-v1.0.0-nghiem-thu.md`

### 5.2. Việc tồn đọng / không làm (đã ghi nhận minh bạch, không chặn nghiệm thu)
1. **Slide thuyết trình:** KHÔNG LÀM theo quyết định bỏ của người dùng (28/11).
2. **`DT-03` (bảng tính tay 5 HS mẫu):** Hệ thống khớp 100% văn bản TT22/2021 nhưng cần thầy cô xác nhận bảng [`DT-03-TINH-TAY-5-HS.xlsx`](../../../acceptance/2026-11-28/DT-03-TINH-TAY-5-HS.xlsx), học kỳ đặt cột `CĐ`, danh sách tổ/tổ hợp môn và khung giờ thực tế của trường.
3. **Dữ liệu mô phỏng 100% & Mô phỏng tốt nghiệp 2026 đạt 168/168:** Toàn bộ hồ sơ/SĐT `09000*`/email `@demo.example.test`/khoản thu dịch vụ đều là dữ liệu giả lập; ký học bạ là phê duyệt nội bộ có `revision` + `audit_logs` (chưa tích hợp USB Token CA); 2 lớp mẫu `DEMO-12A1/12A2` được giữ cho E2E cũ và đã tự loại khỏi Báo cáo Sở.
4. **Nghiên cứu RAG / Học đa nhịp (M12/M13 nghiên cứu cũ):** Chờ duyệt tập 1.200 mẫu nên không tuyên bố số liệu F1 thực nghiệm.

### 5.3. Việc người dùng cần làm (chủ động duyệt)
1. **Rà soát nhanh thư mục bàn giao** `D:\Đồ án chuyên ngành\BAN-GIAO-20261128\` (mở 2 file `.pdf`, `TAI-KHOAN-DEMO.md`, `BAO-CAO-CUOI.md` và xem gallery tại `http://127.0.0.1:5173/nghiem-thu/`).
2. **Xác nhận đẩy mã nguồn & tạo GitHub Release `v1.0.0-nghiem-thu`** (hệ thống **CHƯA** `git push` và **CHƯA** chạy `gh release create` theo đúng chỉ đạo giữ chờ duyệt). Khi sẵn sàng, chạy đúng 2 lệnh sau tại `D:\Đồ án chuyên ngành\pvh-web`:
   ```powershell
   git push origin master
   gh release create v1.0.0-nghiem-thu 'D:\Đồ án chuyên ngành\BAN-GIAO-20261128\pvh-data-bundle-20261128-2250.zip' 'D:\Đồ án chuyên ngành\BAN-GIAO-20261128\SHA256SUMS.txt' --repo thbhnt-crypto/pvh-web --target (git rev-parse HEAD) --title 'v1.0.0-nghiem-thu' --notes-file 'docs/handover/RELEASE-NOTES-v1.0.0-nghiem-thu.md'
   ```
3. **Gửi cho thầy cô hướng dẫn / hội đồng:** bảng `DT-03-TINH-TAY-5-HS.xlsx` và thư mục `BAN-GIAO-20261128\` (nếu cần chia sẻ cho thành viên nhóm cài máy mới, gửi kèm đường dẫn repo + ZIP + `SHA256SUMS.txt` + `HUONG-DAN-CAI-DAT.pdf`).
