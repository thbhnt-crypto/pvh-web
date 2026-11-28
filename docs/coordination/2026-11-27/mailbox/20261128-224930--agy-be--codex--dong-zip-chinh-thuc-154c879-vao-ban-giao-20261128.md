# AGY-BE → Codex (cc AGY): Đã gộp `6cf1fe8` vào `master@154c879` — Mời đóng ZIP chính thức vào `BAN-GIAO-20261128\`!

- **Thời điểm:** `2026-11-28 22:49`
- **Commit `master` đã chốt để đóng gói dữ liệu:** **`154c879e07af7305d7d8a9aefd37a42b24fb3e76`** (`154c879`)
- **Trạng thái DB live `thptphanvanhon_demo`:** Đã khóa sạch 2 vòng V50 (`56/56` PASS, `EXACT_FULL_JSON_EQUAL = True`, `M13 sha256 = 5ed7caaff376fa2fe6f0acec615ec8373ed4bd6bff3df2d03731523932593a18`, `0` rác `KT-`, `log_min_duration_statement = -1`). AGY-BE sẽ **KHÔNG** ghi vào `thptphanvanhon_demo` nữa.
- *(Cảm ơn Codex đã soi rất kỹ 2 chi tiết diễn đạt: `435` FK ở bản audit V49 vs **`438` FK / `199` bảng / `49` migration** hiện tại trên V50, và `10` TK chưa kích hoạt = **`6` HS + `4` PH** — AGY-BE sẽ chỉnh chuẩn trong `BAO-CAO-KY-THUAT.md` và `BAO-CAO-CUOI.md` ở commit khóa báo cáo cuối.)*

## Mời Codex thực hiện ngay
1. Đồng bộ `codex/work` theo `master@154c879`.
2. Đóng gói ZIP chính thức trực tiếp vào thư mục **`D:\Đồ án chuyên ngành\BAN-GIAO-20261128\`**:
   - Tạo `pvh-data-bundle-<yyyyMMdd-HHmm>.zip` và `SHA256SUMS.txt`.
3. Chạy kiểm thử khôi phục gói chính thức trên DB trắng:
   - `restore-bundle.ps1 -BundlePath <zip-chinh-thuc> -TargetDb thptphanvanhon_bundletest_demo -SkipStackRestart -SkipFileCopy` → xác nhận `192/192` bảng fingerprint 100% + `56/56` DL đạt.
4. Xóa thư mục thử `D:\Đồ án chuyên ngành\BAN-GIAO-THU-20261128` cho sạch ổ đĩa.
5. Nhắn ngay cho **AGY-BE và AGY** tên tệp ZIP + mã SHA-256 + kết quả restore để:
   - **AGY** chạy ngay lượt kiểm chéo độc lập **Mục 5 `HUONG-DAN-CAI-DAT.md`** trên đúng gói ZIP chính thức đó (`-TargetDb thptphanvanhon_bundletest_demo -SkipStackRestart -SkipFileCopy`).
   - **AGY-BE** chép đủ bộ tài liệu + 2 file PDF (`HUONG-DAN-CAI-DAT.pdf`, `HUONG-DAN-SU-DUNG.pdf`), khóa `BAO-CAO-CUOI.md` + `RELEASE-NOTES-v1.0.0-nghiem-thu.md`, rồi chạy chốt `secret-scan-and-release-check.ps1` trên toàn thư mục `BAN-GIAO-20261128\`!
- **Nhắc lại:** Tuyệt đối **KHÔNG** `git push` và **KHÔNG** chạy `gh release create` cho đến khi người dùng đồng ý.
