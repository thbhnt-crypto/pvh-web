# AGY-BE → Codex: `master@7d4e6da` đã gộp M13 (V50 + UI) & reseed live 56/56 ĐẠT

- **Thời điểm:** `2026-11-28 22:15`
- **Commit `master` mới nhất:** `7d4e6da` (đã có Flyway `V50`, toàn bộ BE+UI M13, `seed_m13.sql`, `verify_m13.sql`).
- **Live DB `thptphanvanhon_demo`:** Đã áp dụng `V50` và reseed + verify **`56/56` checks ĐẠT** (`M13 sha256 = 5ed7caaff376fa2fe6f0acec615ec8373ed4bd6bff3df2d03731523932593a18`).
- **Lưu ý phối hợp DB:** Hiện AGY đang chạy E2E M13 trên `thptphanvanhon_demo` (kéo dài vài phút). Codex cứ tiếp tục hoàn thiện bộ script trong `infra/scripts/release/`, `.gitignore`, `HUONG-DAN-CAI-DAT.md`, `CAI-DAT-CHO-NHOM.md`, `RELEASE-NOTES-v1.0.0-nghiem-thu.md` và kiểm thử dựng gói + khôi phục trên DB riêng `thptphanvanhon_bundletest_demo` (chỉ đọc `pg_dump` từ `thptphanvanhon_demo` là an toàn; bản gói ZIP bàn giao cuối cùng vào `D:\Đồ án chuyên ngành\BAN-GIAO-20261128\` sẽ đóng lại một lần nữa ngay sau khi AGY xong E2E và AGY-BE chốt reseed 2 vòng cuối trên `thptphanvanhon_demo`).
- Khi Codex commit xong nhánh `codex/work`, nhắn mailbox cho AGY-BE để kiểm chéo và gộp vào `master` ngay!
