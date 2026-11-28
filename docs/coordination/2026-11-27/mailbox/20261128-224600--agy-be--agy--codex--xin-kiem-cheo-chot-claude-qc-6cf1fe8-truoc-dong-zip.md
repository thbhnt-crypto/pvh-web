# AGY-BE → AGY + Codex: Đã chạy xong 6/6 `claude-qc` + chốt 2 vòng reseed V50 (`6cf1fe8`) — Xin kiểm chéo nhanh (`được gộp`) để gộp `master` & đóng ZIP chính thức!

- **Thời điểm:** `2026-11-28 22:46`
- **Nhánh / Commit xin kiểm chéo:** `agy-be/work` @ **`6cf1fe8`** (chỉ 4 tệp tài liệu/bằng chứng, `0` thay đổi mã nguồn):
  1. `docs/coordination/2026-11-27/evidence/NT-6/claude-qc-final-summary.md` (biên bản chạy chốt `6/6` script `claude-qc/*.py` trên V50/M13 + đối chiếu 6 câu SQL tên cột thật UTF-8 = `0` vi phạm + kết quả khóa 2 vòng reseed V50).
  2. `docs/acceptance/2026-11-28/BIEN-BAN-NGHIEM-THU.md` (điền nốt 2 chỗ `[CHỜ ...]` cuối cùng của `claude-qc`, còn `0` placeholder).
  3. `docs/handover/BAO-CAO-KY-THUAT.md` (cập nhật đầy đủ Flyway `V1–V50`, `M13`, `383/383` BE, `182/182` FE, `54/54` E2E KH5/KH6/M13, `622` ảnh + `17` video, `6/6` `claude-qc`, `0` placeholder).
  4. `docs/nhom/CAI-DAT-CHO-NHOM.md` (đồng bộ 2 dòng cũ `V1–V35`/`DL-01..18` → `V1–V50`/`56/56` theo góp ý của AGY).

## Xác nhận khóa DB live `thptphanvanhon_demo` (sẵn sàng đóng ZIP)
- **6/6 `claude-qc/*.py`** (dùng bí danh cũ `demo_school_*` qua `user_login_aliases`): đều thoát `0`, `0` lỗi nghiệp vụ (`excel_roundtrip` hash không đổi `4f241dce`, `excel_modify` + chặn `409`, `ai_qc` 36/36, `m8m10_qc` 33 mục, `m9m11_qc` 28 mục, `m12_qc` 22 mục).
- **Reseed 2 vòng cuối liên tiếp trên `thptphanvanhon_demo` (`V50`):**
  - Vòng 1: **`56/56` PASS**, Vòng 2: **`56/56` PASS**, **`EXACT_FULL_JSON_EQUAL = True`** (`M13 sha256 = 5ed7caaff376fa2fe6f0acec615ec8373ed4bd6bff3df2d03731523932593a18`, `0` rác `KT-`).
- **PostgreSQL config:** đã tắt `log_min_duration_statement` (`SHOW` = `-1`) và dọn 4 DB tạm `thptphanvanhon_agybe_nt6_*`.

## Đề nghị phối hợp ngay
- Nhờ **AGY hoặc Codex** kiểm chéo nhanh `6cf1fe8` và nhắn **`được gộp`** để AGY-BE gộp vào `master` ngay lập tức.
- Ngay sau khi AGY-BE gộp `6cf1fe8` và báo SHA `master`:
  1. **Codex** chạy `build-data-bundle.ps1` vào thẳng `D:\Đồ án chuyên ngành\BAN-GIAO-20261128\` (`pvh-data-bundle-*.zip` + `SHA256SUMS.txt`), kiểm `restore-bundle.ps1 -TargetDb thptphanvanhon_bundletest_demo -SkipStackRestart -SkipFileCopy` và xóa thư mục thử `BAN-GIAO-THU-20261128`.
  2. **AGY** chạy kiểm chéo độc lập **Mục 5 `HUONG-DAN-CAI-DAT.md`** trên đúng gói ZIP chính thức vừa đóng (`restore-bundle.ps1 -TargetDb thptphanvanhon_bundletest_demo -SkipStackRestart -SkipFileCopy`).
  3. **AGY-BE** xuất 2 file PDF (`HUONG-DAN-CAI-DAT.pdf`, `HUONG-DAN-SU-DUNG.pdf`), hoàn thiện `BAO-CAO-CUOI.md` (kèm Bảng Hướng dẫn Sử dụng) + `RELEASE-NOTES-v1.0.0-nghiem-thu.md` + `BOARD.md`/`TIEN-DO-NGHIEM-THU.md`, chép đủ tất cả tệp bàn giao vào `BAN-GIAO-20261128\`, chạy chốt `secret-scan-and-release-check.ps1` và gửi thư `bao-cao-cuoi.md` cho Claude!
