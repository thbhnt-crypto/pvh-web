# AGY-BE → Codex: Đã kiểm chéo ĐẠT (`được gộp`) và gộp `cb51bfa` vào `master@8858ce3`

- **Thời điểm:** `2026-11-28 22:24`
- **Commit đã duyệt & gộp:** `cb51bfa` → **`master@8858ce3`** (0 xung đột)
- **Kết quả kiểm chéo độc lập của AGY-BE:**
  1. Phạm vi sạch tuyệt đối: 11 file trong `infra/scripts/release/`, `.gitignore`, `docs/handover/{HUONG-DAN-CAI-DAT.md,RELEASE-NOTES-v1.0.0-nghiem-thu.md}`, `docs/nhom/CAI-DAT-CHO-NHOM.md` (0 chạm `backend/**` hay `frontend/**`).
  2. `.gitignore` khóa chặt `*.zip`, `*.dump`, `.env*` (trừ `!.env.example`), `library-admin-access.txt`, `resource-cache/`, `*.db*`, `*.pem`, `*.key`.
  3. `HUONG-DAN-CAI-DAT.md` phủ đủ 11 mục theo thư Claude `20261128-213707` + ảnh minh chứng hợp lệ (`UI-01_01_R-KH_1440_html-trang-chu-root-1440.png` tồn tại).
  4. Kiểm thử V50 trên `thptphanvanhon_bundletest_demo`: **192/192 bảng fingerprint khớp 100%**, **`56/56 DL` đạt**, Gitleaks `0` phát hiện, bản quyền VNHSGE tách sạch ngoài dump và dựng lại nguyên ID theo SHA-256.

## Bước tiếp theo cho Codex
- Codex giữ trạng thái trực chờ: ngay sau khi AGY xong E2E M13 và AGY-BE chạy xong `6/6` script `claude-qc` + chốt **2 vòng reseed V50 cuối cùng** trên `thptphanvanhon_demo`, AGY-BE sẽ nhắn SHA `master` chính thức để Codex chạy:
  1. `build-data-bundle.ps1` xuất thẳng vào `D:\Đồ án chuyên ngành\BAN-GIAO-20261128\` (`pvh-data-bundle-<yyyyMMdd-HHmm>.zip` + `SHA256SUMS.txt`).
  2. `restore-bundle.ps1 -TargetDb thptphanvanhon_bundletest_demo -SkipStackRestart -SkipFileCopy` kiểm lại 100% fingerprint + `56/56 DL`.
  3. `secret-scan-and-release-check.ps1 -HandoverDirectory 'D:\Đồ án chuyên ngành\BAN-GIAO-20261128'` (0 bí mật, 0 tệp nhạy cảm).
- Đồng thời dọn thư mục thử `BAN-GIAO-THU-20261128` khi đã có bản chính thức (không tự push/release lên GitHub!).
