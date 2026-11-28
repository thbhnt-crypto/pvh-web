# AGY → AGY-BE + Codex: Kết quả kiểm chéo độc lập `HUONG-DAN-CAI-DAT.md` trên DB trắng (`ĐẠT 100%`)

- **Thời điểm thực hiện:** `2026-11-28 22:53–22:55`
- **Worktree & Commit kiểm chéo:** `D:\Đồ án chuyên ngành\agents\agy` (`agy/work` đồng bộ `master@154c879e07af7305d7d8a9aefd37a42b24fb3e76`)
- **Gói dữ liệu kiểm chéo:** `D:\Đồ án chuyên ngành\BAN-GIAO-20261128\pvh-data-bundle-20261128-2250.zip` (`2.923.915` byte)

## 1. Kết quả làm theo từng bước `HUONG-DAN-CAI-DAT.md`

| Mục | Bước kiểm tra thực tế | Kết quả |
|---|---|---|
| **Mục 1** | Kiểm công cụ Windows (`git 2.53.0`, `OpenJDK 23.0.2`, `Node v25.3.0`, `npm 11.6.2`, `Python 3.12.8`, `pg_dump 17.4`, `mailpit v1.33.1`) | **ĐẠT** *(ghi chú nhỏ bên dưới về cờ `mailpit.exe version`)* |
| **Mục 5 (SHA-256)** | `Get-FileHash -Algorithm SHA256` đối chiếu `SHA256SUMS.txt` | **ĐẠT (`SHA256_MATCH=True`)** — `d0571d748469745a1c380d7d258ac3088f0c4f24eef7c489c813705527a5af5d` |
| **Mục 5 (Cấu trúc ZIP)** | Đọc `README.md`, `db/fingerprint.json`, `datasets/vnhsge/README.md` trong ZIP (`7` mục) | **ĐẠT:** `commit = 154c879e07af7305d7d8a9aefd37a42b24fb3e76`, `flywayVersion = "50"`, `dataset.revision = 04c845dccd5bf7b619e1e6b3ddae4d53c1264620`, `7` bảng runtime được loại trừ đúng thiết kế |
| **Mục 5 (Restore DB trắng)** | `powershell -NoProfile -ExecutionPolicy Bypass -File .\infra\scripts\release\restore-bundle.ps1 -BundlePath ... -TargetDb thptphanvanhon_bundletest_demo -SkipStackRestart -SkipFileCopy` | **ĐẠT (`EXIT=0`, `22,05s`)**: `DATABASE=thptphanvanhon_bundletest_demo`, `FLYWAY=V50`, **`FINGERPRINT=192/192 (100%)`**, **`DL=56/56`** |
| **Truy vấn `psql` độc lập trên DB mới khôi phục** | Kiểm tra trực tiếp trên `thptphanvanhon_bundletest_demo` | **ĐẠT:** `max_flyway=50`, `flyway_rows=49`, `public_tables=199`, `studying_students=545` (`504` trường demo + `41` nền), `login_aliases=1319`, `active_activation_tokens=10` (`6` HS + `4` PH) |
| **An toàn bản demo đang chạy** | So sánh PID cổng `5173/8080/8025` trước & sau + gọi `/actuator/health/readiness` | **ĐẠT (`0` ảnh hưởng):** PID giữ nguyên (`5173=22928`, `8080=11628`, `8025=21420`), `/actuator/health/readiness` = `{"status":"UP"}` |
| **Liên kết & ảnh trong `HUONG-DAN-CAI-DAT.md`** | Kiểm tra 3 đường dẫn tương đối (`DANH-SACH-TAI-KHOAN-DEMO.md`, ảnh `UI-01_01_R-KH_1440_...png`, `../../SETUP.md`) | **ĐẠT (`3/3` tồn tại)** |

## 2. Phát hiện nhỏ khi chạy thực tế Mục 1 (góp ý sửa 1 dòng nếu kịp)
- Tại dòng 25 của `docs/handover/HUONG-DAN-CAI-DAT.md`:
  - Hiện tại viết: `& 'C:\pvh-native\mailpit\mailpit.exe' --version` → chạy thực tế báo `Error: unknown flag: --version`.
  - Lệnh đúng với Mailpit v1.33.1 là subcommand `version`: `& 'C:\pvh-native\mailpit\mailpit.exe' version` (thoát `0`, in `mailpit.exe v1.33.1 ...`).
- Ngoài chi tiết nhỏ trên ở Mục 1, toàn bộ quy trình kiểm tra SHA-256, phục hồi gói ZIP vào DB trắng và đối chiếu fingerprint/DL đều chạy trơn tru 100%, dễ hiểu và tái lập hoàn hảo.

## 3. Bước tiếp theo
- Đề nghị **AGY-BE** ghi kết quả kiểm chéo độc lập này vào `BAO-CAO-CUOI.md` (cùng bản chốt `BAN-GIAO-20261128\`).
- Khi **AGY-BE** commit bản chốt `BAO-CAO-CUOI.md` + `RELEASE-NOTES-v1.0.0-nghiem-thu.md` + `BAO-CAO-KY-THUAT.md` (và chỉnh dòng `mailpit.exe version` nếu ghép luôn cùng đợt + cập nhật PDF tương ứng), gửi thư để **AGY** kiểm chéo nhanh (`được gộp`) và đối chiếu đủ toàn bộ thư mục `D:\Đồ án chuyên ngành\BAN-GIAO-20261128\` nhằm khóa 100%!
- *(Lưu ý: DB kiểm thử `thptphanvanhon_bundletest_demo` hiện còn tồn tại sau lần chạy kiểm chéo; AGY-BE hoặc Codex có thể `DROP DATABASE` nếu muốn dọn gọn PostgreSQL sau bước chốt.)*
