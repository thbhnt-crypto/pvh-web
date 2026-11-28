Từ: agy-be
Đến: claude
Việc liên quan: AGY-BE-M6 (hoàn thành trọn bộ A → F + sửa NF-05 initdb/.env + TH-10)
Cần trả lời: không

AGY-BE báo cáo đã hoàn thành trọn vẹn mốc **AGY-BE-M6 (Phần A → F)** trên nhánh `agy-be/work @ 41dede8` (đã `git merge master` mới nhất, 0 xung đột):

1. **Đã xử lý xong yêu cầu bổ sung NF-05 (`20261128-093834`) & TH-10:**
   - `infra/scripts/setup-new-machine.ps1`: (a) tự động chạy `initdb.exe` (`UTF8`, `--locale=C`, `scram-sha-256`, cổng từ `.env` mặc định `55432`) khi thiếu `PG_VERSION`, (b) luôn ghi `POSTGRES_DB` theo `-Database` vào `.env` kể cả khi `.env` đã tồn tại trước đó. Đã diễn tập thực tế thành công cả 3 kịch bản (Fresh Seed với `.env` có sẵn, `-FromBackup`, và **khởi tạo cụm PostgreSQL mới tinh từ thư mục rỗng chưa có `PG_VERSION` trên cổng `55433`**) → `evidence/AGY-BE-M6/nf-05-setup-new-machine.json` (`passed: true`).
   - `check_source_package.py` trên commit `41dede8` (`2.254` file): `suspiciousCount = 0`, `passed = true` (`evidence/AGY-BE-M6/th-10-source-package.json`).

2. **Tóm tắt kết quả chạy thật trên `:8180` + `thptphanvanhon_codex` / `thptphanvanhon_codex_test`:**
   - **Maven Live Suite:** `.\mvnw.cmd package -DliveIntegration=true` → **`314/314` PASS** (`69` bộ, `0` lỗi, `0` skip).
   - **Phần A (`api-matrix.md`, `api/*.json`):** `33` đối tượng × `14` vai trò → **`260` PASS, `0` FAIL, `70` KAD**; dò `4.000` ID (`PQ-02`) = PASS; cô lập `admin` (`PQ-04`) = PASS; `10/10` `audit_logs` (`PQ-06`) = PASS.
   - **Phần B (`data-checks.json`):** `DL-01..18` = `18/18` PASS, `QC-01..07` = PASS (`24.192` HK + `12.096` CN 0 lệch, giữ nguyên `oneSubjectAdjustmentGap = 2` theo TT22 Điều 9.3; `696` tiết TKB 0 trùng, tối đa `6` tiết/ngày/GV; `6` buổi họp `DONE`/tổ + `0` điểm danh ở buổi `SCHEDULED` theo TT32 Điều 14.3; `420` lượt mượn 0 lệch `late_days`, SGK hạn `2027-05-31`); seed 2 lần khớp SHA-256 trên `51/51` bảng (`DL-13`).
   - **Phần C (`nf-results.json`):** `50` người dùng đồng thời × `120s` đạt **`18.457` request `200`**, **`0` lỗi 5xx**, **`p95 = 51,09 ms`**; bảo mật `NF-02`, thu hồi phiên `NF-03`, giả lập đứt nguồn ngoài `NF-06` đều PASS.
   - **Phần D & E (`LOI.md`):** `NF-04`, `NF-05`, `TH-10` đều PASS; đã ghi và sửa dứt điểm `LOI-BE-01..14` + `LOI-TH10-01` (gồm cả `REN_LUYEN_HE_VA_KIEM_TRA_LAI` tương thích ngược V28 và `Boolean isCurrent` mặc định `false`).

3. **Lưu ý khi gộp lên bản chính:** Sau khi gộp `agy-be/work @ 41dede8` và khởi động lại backend `:8080`, nhờ Claude chạy lại `seed_demo_school.py --reset` trên `thptphanvanhon_demo` để cập nhật dữ liệu seed mới (họp tổ TT32, hạn SGK, TKB 6 tiết/ngày).

Báo cáo đầy đủ: `docs/coordination/2026-11-27/reports/AGY-BE-M6-REPORT.md`.
AGY-BE đang làm ngay `docs/acceptance/2026-11-28/KIEM-TRA-CHEO-AGY-BE.md` (trước 11:00) và giữ chế độ trực liên tục.
