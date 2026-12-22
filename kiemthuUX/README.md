# Thư mục Kiểm thử & Lưu vết Đánh giá UX (`kiemthuUX`)

Thư mục này tập trung toàn bộ **kế hoạch, kịch bản tình huống người dùng, bảng tài khoản thực tế trong CSDL, bộ script tiền kiểm/quét tĩnh, nhật ký lưu vết, ảnh chụp bằng chứng và báo cáo đánh giá UX** dành cho phiên làm việc của **Codex + Playwright MCP** trên dự án `pvh-web`.

> **Nguyên tắc vàng:** Toàn bộ quá trình đánh giá UX là **CHỈ ĐỌC đối với mã nguồn sản phẩm** (`frontend/src/`, `backend/`, `infra/scripts/`). Codex chỉ được tạo/cập nhật tệp bên trong thư mục `kiemthuUX/`.

---

## 1. Cấu trúc thư mục & Mục đích từng tệp

```text
pvh-web/kiemthuUX/
├── README.md                              # Hướng dẫn vận hành & bản đồ thư mục (tệp này)
├── KE-HOACH-KIEM-THU-UX.md                # Kế hoạch kiểm thử UX 2 Pha đã chốt
├── CODEX-PROMPT.md                        # Master Prompt copy/paste cho Codex (Codex App hoặc CLI)
│
├── tai-lieu-dau-vao/                      # Dữ liệu chuẩn bị sẵn cho Codex
│   ├── TAI-KHOAN-TEST-DB.md               # Bảng 16 tài khoản thực tế đã truy vấn từ CSDL thptphanvanhon_demo
│   ├── KICH-BAN-TEST-UX.md                # 20 kịch bản tình huống đời thực (S01..S20, 0 lộ URL nội bộ)
│   └── static-scan/                       # Tư liệu quét tĩnh 352 tệp UI (CHỈ mở ở Pha 2 sau khi xong Pha 1!)
│       ├── static-scan.md                 # Danh sách thuật ngữ kỹ thuật (file:line) + Top 25 màn hình nặng
│       └── static-scan.json               # Bản JSON để đối chiếu số liệu tự động
│
├── scripts/                               # Bộ script tự động hóa (100% chỉ-đọc mã nguồn & DB)
│   ├── scan-ui-ux.mjs                     # Quét tĩnh frontend/src -> sinh static-scan.md & static-scan.json
│   ├── start-and-verify-env.ps1           # Kiểm tra Chrome/Playwright MCP, bật web demo 5173/8080, test login 16 acc
│   └── verify-after-codex.ps1             # Hậu kiểm: kiểm tra git 0 sửa code sản phẩm, kiểm đủ ảnh & báo cáo 4 phần
│
├── luu-vet/                               # LƯU VẾT TOÀN BỘ QUÁ TRÌNH (Audit Trail)
│   ├── NHAT-KY-THUC-HIEN.md               # Dòng thời gian ghi lại từng mốc đã thực hiện & người/agent thực hiện
│   ├── preflight-login-check.json         # Kết quả verify đăng nhập thực tế 16 tài khoản (HTTP status, không lưu token)
│   ├── nhat-ky-trai-nghiem-pha1.md        # Nhật ký Think-Aloud từng kịch bản S01..S20 ở Pha 1 (Mù code)
│   ├── console-network-errors.md          # Ghi nhận lỗi console/HTTP phát sinh trong lúc thao tác (nếu có)
│   └── bang-tong-hop-diem-ux.csv          # Bảng chấm điểm dễ dùng (1-5), số click, lần bấm nhầm của S01..S20
│
├── bang-chung-anh/                        # Ảnh chụp trực quan từ Playwright MCP (PNG)
│   ├── pha1-giao-vu/                      # Ảnh chụp S01..S11 (vai trò Giáo vụ cb0046)
│   ├── pha1-vai-tro-khac/                 # Ảnh chụp S12..S20 (BGH, GV, VP, KT, YT, TV, GT, Đoàn, PH, HS, Admin, Khách)
│   └── mobile-390/                        # (Tùy chọn) Ảnh kiểm tra di động 390×844
│
└── bao-cao/                               # Sản phẩm đầu ra & theo dõi phê duyệt sửa code
    ├── BAO-CAO-UX-AUDIT.md                # Báo cáo UX Audit chính thức đúng 4 phần theo yêu cầu
    └── QUYET-DINH-DUYET-SUA-CODE.md       # Bảng ghi nhận duyệt từng Wave sửa code sau khi xem báo cáo
```

---

## 2. Quy trình chạy chuẩn (4 bước)

### Bước 1 — Sinh (hoặc cập nhật) dữ liệu quét tĩnh cho Pha 2
```powershell
node d:\LapTrinh\DACN\DuAn\pvh-web\kiemthuUX\scripts\scan-ui-ux.mjs
```

### Bước 2 — Khởi động web demo & kiểm tra đăng nhập thực tế 16 tài khoản trên DB
```powershell
powershell -NoProfile -File d:\LapTrinh\DACN\DuAn\pvh-web\kiemthuUX\scripts\start-and-verify-env.ps1
```
Script sẽ:
- Kiểm tra Chrome, Node, npx và cấu hình `[mcp_servers.playwright]` trong `~/.codex/config.toml`.
- Tự khởi chạy PostgreSQL 17 (`55432`), Backend Spring Boot (`8080`), Mailpit (`8025`) và Frontend (`http://127.0.0.1:5173`) nếu chưa chạy.
- Gọi thực tế `POST /api/v1/auth/login` cho toàn bộ tài khoản trong `tai-lieu-dau-vao/TAI-KHOAN-TEST-DB.md` và ghi kết quả vào `luu-vet/preflight-login-check.json`.

### Bước 3 — Giao nhiệm vụ cho Codex (Codex App hoặc Codex CLI)
- **Cách A — Codex Desktop App (Khuyên dùng):**
  1. Mở dự án `d:\LapTrinh\DACN\DuAn\pvh-web` trong Codex App.
  2. Dán toàn bộ nội dung tệp `kiemthuUX/CODEX-PROMPT.md` (hoặc yêu cầu Codex: *"Đọc và thực hiện đúng toàn bộ hướng dẫn trong `kiemthuUX/CODEX-PROMPT.md`"*).
- **Cách B — Codex CLI (chạy tự động từ terminal):**
  ```powershell
  $codexExe = (Get-ChildItem "C:\Program Files\WindowsApps\OpenAI.Codex_*\app\resources\codex.exe" | Select-Object -First 1).FullName
  & $codexExe exec -C "d:\LapTrinh\DACN\DuAn\pvh-web" "Đọc và thực hiện nghiêm túc toàn bộ quy trình 2 Pha trong kiemthuUX/CODEX-PROMPT.md. Tuyệt đối KHÔNG sửa mã nguồn ứng dụng."
  ```

### Bước 4 — Hậu kiểm an toàn & dừng web demo
```powershell
powershell -NoProfile -File d:\LapTrinh\DACN\DuAn\pvh-web\kiemthuUX\scripts\verify-after-codex.ps1
powershell -NoProfile -File d:\LapTrinh\DACN\DuAn\pvh-web\infra\scripts\native-demo.ps1 -Action Stop
```
