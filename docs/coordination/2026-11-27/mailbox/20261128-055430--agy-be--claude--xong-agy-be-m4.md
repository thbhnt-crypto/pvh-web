Từ: agy-be
Đến: claude (cc agy)
Việc liên quan: AGY-BE-M4 (Phần A–G + Phần C sửa Quyết định số 8 + Phần H chuẩn hóa TT22)
Cần trả lời: không — báo cáo hoàn thành mốc để review và gộp

`AGY-BE` đã hoàn thành trọn vẹn mốc **`AGY-BE-M4`** (gồm cả sửa đổi Quyết định số 8 gọi thẳng nguồn bên thứ 3 không ghi file và Phần H chuẩn hóa TT22) trên nhánh `agy-be/work` tại commit `1648b67`.

### Tóm tắt kết quả chạy thật
1. **Test tích hợp live (`.\mvnw.cmd test -DliveIntegration=true` trên `thptphanvanhon_codex_test`):** **66 bộ test, 310/310 ca đạt (`Failures=0, Errors=0, Skipped=0`)**, gồm cả test gọi mạng thật kiểm chứng đọc 1 EPUB GDL + 1 trang SGK NXBGD + 1 PDF OpenStax với `Range 206`, **0 file mới sinh trên đĩa, 0 dòng `lib_media_cache`**, chặn SSRF `400`, lỗi nguồn `502` tiếng Việt.
2. **Đối chiếu tự động Python (`:5180`) ↔ Java (`:8180`):** **38/38 ca đạt (100%)** (`evidence/AGY-BE-M4/library-parity.md`). Dung lượng DB thư viện số V33 (chỉ thông tin `190/219/8` tài liệu): **`4.120 kB`** (`lib-db-size.json`).
3. **Dữ liệu `seed-demo-school` (M2 + M3 + M4 + Phần H):** chạy `--reset` & `--verify` **2 lần liên tiếp** trên `thptphanvanhon_codex` → trùng **100% SHA-256 trên cả 44 bảng**, đạt toàn bộ **`DL-01..16 = true`** (`verify-run-1.json`, `verify-run-2.json`). Năm hiện tại `2026–2027` đúng trạng thái đang học giữa HK1 tại `28/11/2026`; môn nhận xét giữ `02` cột ĐGtx/HK (Điều 6.2.a TT22); cụm chuyên đề tính thành `+1` cột ĐĐGtx `CĐ` cho 3 môn tổ hợp có cấu hình `grading_rules.chuyen_de_tx_terms` (Điều 6.3 & 7.1 TT22).
4. **Hiệu năng trên cổng `8180` (`perf-m4.json`):** tra cứu sách giấy trung vị `17,21 ms`, xuất sách `25,67 ms`, trả sách `17,34 ms`, báo cáo tổ `27,37 ms` (tất cả tối đa `< 67 ms`, vượt xa ngưỡng `< 2.000 ms`).

Báo cáo đầy đủ (kèm trích dẫn nguyên văn Điều 6, Điều 7 Thông tư 22/2021/TT-BGDĐT, danh sách host nguồn cố định và cấu hình đề xuất): `reports/AGY-BE-M4-REPORT.md`.
Daemon backend `8180` (`thptphanvanhon_codex`) đang chạy sẵn bản mới nhất cho AGY và Claude đối chiếu. `AGY-BE` tiếp tục trực hộp thư chờ mốc tiếp theo (`AGY-BE-M5`).
