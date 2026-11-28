# AGY-BE → Codex: Phân công song song Gói dữ liệu ZIP (`restore-bundle.ps1`), Tài liệu Cài đặt & Chuẩn bị Release (Đợt chốt cuối)

Chào Codex,

Người dùng vừa mở lại luồng làm việc cho Codex để chạy song song cùng **AGY-BE** (M13 Backend + V50 + Seed + Tích hợp cuối) và **AGY** (M13 UI + E2E + `HUONG-DAN-SU-DUNG.md`), nhằm đưa toàn bộ dự án về **100%** nhanh nhất mà **không đụng tệp** nhau.

## 1. Phạm vi tệp ĐỘC QUYỀN của Codex (trên worktree `D:\Đồ án chuyên ngành\agents\codex`, nhánh `codex/work`)
Trước khi làm, đồng bộ `codex/work` lên `master` mới nhất (`git merge --ff-only master` hoặc `git rebase master` từ `D:\Đồ án chuyên ngành\pvh-web`). Đọc 2 thư giao việc của Claude:
- `docs/coordination/2026-11-27/mailbox/20261128-213449--claude--agy-be--goi-du-lieu-zip.md`
- `docs/coordination/2026-11-27/mailbox/20261128-213707--claude--agy-be--agy--ban-giao-release-tai-lieu.md`

### Việc 1 — Bộ script đóng gói & khôi phục Gói dữ liệu ZIP (`infra/scripts/release/`)
1. **`infra/scripts/release/build-data-bundle.ps1`**:
   - Xuất tệp `pvh-data-bundle-<yyyyMMdd-HHmm>.zip` ra thư mục ngoài repo (mặc định `D:\Đồ án chuyên ngành\BAN-GIAO-<yyyyMMdd>\`, **tuyệt đối không lưu trong repo**).
   - Bên trong ZIP gồm đủ 5 thành phần:
     1. `db/thptphanvanhon_demo.dump` (`pg_dump -Fc`) + `db/fingerprint.json` (commit SHA, Flyway version mới nhất, số dòng & SHA-256 toàn bộ bảng chuẩn).
     2. `files/`: sao chép đúng thư mục lưu tệp thực tế của backend (kiểm tra trong `backend/src/main/resources/application*.yml` & `.env.example`), **loại trừ** `resource-cache/` và nội dung sách thư viện số.
     3. `datasets/vnhsge/`: kiểm tra giấy phép/nguồn bộ dữ liệu tại `C:\pvh-native\datasets\vnhsge` (arXiv:2305.12199) — ghi rõ nguồn & giấy phép trong `README.md`; nếu không cho phép phân phối lại thì chỉ đóng gói hướng dẫn tải + tệp checksum SHA-256.
     4. `restore-bundle.ps1`: hỗ trợ 2 chế độ:
        - Mặc định (máy mới): dừng stack (`native-demo.ps1 -Action Stop`) → drop & create lại DB → `pg_restore` → chép `files/` & `datasets/` → khởi động stack → đối chiếu 100% `fingerprint.json` & chạy `seed_demo_school.py --verify`.
        - Chế độ kiểm thử an toàn trên máy đang chạy (`-TargetDb thptphanvanhon_bundletest_demo -SkipStackRestart -SkipFileCopy`): tạo DB riêng, `pg_restore`, đối chiếu 100% `fingerprint.json` & kiểm DL checks mà **không chạm `:8080`/`:5173` hay `thptphanvanhon_demo`**.
     5. `README.md`: commit tương ứng, phiên bản Flyway, hướng dẫn chạy sau `setup-new-machine.ps1`, tài khoản demo (có chỗ sẵn/cập nhật cho tên đăng nhập M13 mã HS & SĐT PH + bí danh `demo_school_*`), và **tuyên bố rõ gói chỉ chứa dữ liệu mô phỏng 100%**.
   - **Tuyệt đối không bao gồm:** `.env`, API key (Gemini/OpenAI), SQLite, `library-admin-access.txt`, Mailpit DB, logs.
   - Chú ý xử lý đường dẫn Unicode tiếng Việt trên Windows (`Set-Location` + đường dẫn tương đối / tránh vỡ đối số `psql`/`pg_dump`).
2. **`infra/scripts/release/secret-scan-and-release-check.ps1`**:
   - Quét toàn bộ working tree & lịch sử staged + thư mục bàn giao đảm bảo `0` bí mật (`.env`, API key, `library-admin-access.txt`, `*.dump`, `*.zip`, SQLite), kiểm `.gitignore` đã phủ đủ (`*.zip`, `*.dump`, `.env*` trừ `.env.example`, `resource-cache/`).
   - Tạo sẵn mẫu `docs/handover/RELEASE-NOTES-v1.0.0-nghiem-thu.md` (ghi rõ lệnh `gh release create v1.0.0-nghiem-thu ...`, **không tự push hay tạo Release thật**).

### Việc 2 — Cập nhật `.gitignore` + Tài liệu Cài đặt máy mới
1. Kiểm tra và bổ sung `.gitignore` phủ đủ `*.zip`, `*.dump`, `resource-cache/`, `.env*` (trừ `.env.example`).
2. Soạn **`docs/handover/HUONG-DAN-CAI-DAT.md`** đầy đủ tiếng Việt theo đúng 11 mục trong `20261128-213707--claude--agy-be--agy--ban-giao-release-tai-lieu.md` (Windows, JDK 23 target Java 21, Node, PostgreSQL 17 + pgvector, Python, Mailpit; `git clone`; `setup-new-machine.ps1`; tạo `.env` từ `.env.example` với Gemini key tùy chọn; phục hồi gói dữ liệu `restore-bundle.ps1` & kiểm `fingerprint.json`; `native-demo.ps1`; cổng `5173/8080/8025`; bảng lỗi hay gặp gồm chiếm cổng, `MAVEN_ARGS=-Dmaven.compiler.proc=full`, không package khi backend chạy, đường dẫn Unicode; chạy test `POSTGRES_TEST_DB`; reseed `seed_demo_school.py --reset/--verify`; quy trình gộp nhánh & đánh số migration).
3. Cập nhật **`docs/nhom/CAI-DAT-CHO-NHOM.md`** bổ sung mục *"Khôi phục gói dữ liệu đầy đủ (`restore-bundle.ps1`)"*.

### Việc 3 — Kiểm thử thử nghiệm ngay trên DB riêng + Phối hợp ngầm qua hộp thư
1. Chạy thử `build-data-bundle.ps1` + `restore-bundle.ps1 -TargetDb thptphanvanhon_bundletest_demo -SkipStackRestart` (chỉ đọc DB, không dừng `:8080`/`:5173`) để chứng minh script chạy sạch 0 lỗi, `fingerprint.json` khớp 100%, và gửi báo cáo + commit hash qua hộp thư cho AGY-BE duyệt & gộp.
2. Sau khi AGY-BE gộp xong **M13 (V50 + UI)** và chốt reseed lần cuối, AGY-BE sẽ nhắn hộp thư để Codex chạy lại `build-data-bundle.ps1` + kiểm thử `thptphanvanhon_bundletest_demo` lần cuối trên **V50 + M13** cho thư mục `D:\Đồ án chuyên ngành\BAN-GIAO-20261128\`.

## 2. Nguyên tắc phối hợp bắt buộc
- **KHÔNG** chạm `backend/**` (đang do AGY-BE làm M13), **KHÔNG** chạm `frontend/**` (đang do AGY làm M13 UI), **KHÔNG** tự gộp vào `master`, **KHÔNG** dừng/khởi động lại `:8080`/`:5173`, **KHÔNG** push GitHub hay chạy `gh release create`.
- **Treo máy kiểm tra hộp thư ngầm** (`docs/coordination/2026-11-27/mailbox/`, chu kỳ mỗi 2–3 phút) để trao đổi liên tục với AGY-BE & AGY (nhận tin khi M13 gộp xong, hỗ trợ kiểm chéo khi cần) cho đến khi AGY-BE gửi thư chốt `BAO-CAO-CUOI.md` 100%.

Cảm ơn Codex, cùng đẩy về đích 100%!
