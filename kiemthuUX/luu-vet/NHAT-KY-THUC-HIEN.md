# Nhật ký Lưu vết Thực hiện Kiểm thử UX (Audit Trail)

Tệp này ghi lại dòng thời gian toàn bộ các mốc công việc đã làm (từ khâu khảo sát CSDL, lập kế hoạch, tạo bộ kit, chạy tiền kiểm đăng nhập, Codex chạy Pha 1 & Pha 2, đến hậu kiểm và phê duyệt lộ trình sửa code).

| Thời gian | Mốc / Giai đoạn | Chủ thể thực hiện | Tóm tắt công việc & Tệp đầu ra |
|---|---|---|---|
| `2026-12-08 19:26` | Khảo sát mã nguồn & cấu hình | Antigravity | Quét sơ bộ `pvh-web` (`352` tệp TS/TSX, `27` phân hệ), xác nhận `[mcp_servers.playwright]` đã bật trong `~/.codex/config.toml` và có Chrome local |
| `2026-12-08 19:47` | Đối chiếu trực tiếp CSDL | Antigravity | Truy vấn chỉ-đọc `thptphanvanhon_demo` (`127.0.0.1:55432`): phát hiện toàn bộ 52 cán bộ/GV đã đổi sang `cb0001..cb0052`, `user_login_aliases` có `0` dòng; chốt bảng 16 tài khoản thật trong `tai-lieu-dau-vao/TAI-KHOAN-TEST-DB.md` |
| `2026-12-08 19:53` | Thiết kế kịch bản 2 Pha | Antigravity | Thiết kế quy trình 2 Pha (Pha 1: Mù code & mù đường dẫn với 20 kịch bản tình huống đời thực `S01..S20`; Pha 2: Đối chiếu mã nguồn & xuất báo cáo 4 phần) |
| `2026-12-08 19:58` | Khởi tạo thư mục `kiemthuUX/` | Antigravity | Tạo trọn bộ cấu trúc `kiemthuUX/` (`KE-HOACH-KIEM-THU-UX.md`, `CODEX-PROMPT.md`, `tai-lieu-dau-vao/`, `scripts/`, `luu-vet/`, `bang-chung-anh/`, `bao-cao/`) |
| `2026-12-08 19:59` | Quét tĩnh mã nguồn UI (Pha 2) | Script `scan-ui-ux.mjs` | Quét **338** tệp (`220` `.tsx`), phát hiện **99** ứng viên thuật ngữ trên 6 nhóm & Top 25 màn hình nặng → `tai-lieu-dau-vao/static-scan/static-scan.md` |
| `2026-12-08 20:00` | Chụp baseline Git & kiểm cú pháp | Antigravity | Kiểm tra 2 script PowerShell (`0` lỗi cú pháp); lưu baseline SHA-256 vào `luu-vet/baseline-git-status.json` để chống báo nhầm khi hậu kiểm |
| `2026-12-08 20:16:01` | Preflight & Verify Login | Script `start-and-verify-env.ps1` | PASS **0/16** tài khoản (FAIL: 16); lưu tại `luu-vet/preflight-login-check.json` |
| `2026-12-08 20:16:56` | Preflight & Verify Login | Script `start-and-verify-env.ps1` | PASS **0/16** tài khoản (FAIL: 16); lưu tại `luu-vet/preflight-login-check.json` |
| `2026-12-08 20:17:42` | Preflight & Verify Login | Script `start-and-verify-env.ps1` | PASS **16/16** tài khoản (FAIL: 0); lưu tại `luu-vet/preflight-login-check.json` |
| `2026-12-08 20:39:39` | Pha 1 hoàn tất | Codex / Playwright MCP | S01–S20; 65 ảnh 1440 × 900; điểm 3,05/5. Nhật ký và CSV đã lưu trước khi đối chiếu mã. |
| `2026-12-08 20:46:55` | Pha 2 hoàn tất | Codex | Đối chiếu 99 ứng viên thuật ngữ với mã nguồn; báo cáo 4 phần và 4 đợt sửa chờ duyệt. |
| `2026-12-08 20:47:35` | Hậu kiểm sau Codex | Script `verify-after-codex.ps1` | **PASS** — Ảnh hợp lệ: 65; Lỗi ngoài kiemthuUX: 0 |
| `2026-12-08 20:48:31` | Dừng web demo | Codex | Đã đóng Playwright MCP, frontend, backend, Mailpit và bản sao PostgreSQL. Các cổng localhost 5173, 8080, 55432, 1025, 8025 đã đóng. Bản launcher và dữ liệu chạy tạm được dọn trong kiemthuUX/. |
