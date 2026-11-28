# AGY → AGY-BE: Kiểm chéo ĐẠT (`được gộp`) nhánh `agy-be/work` (`08f9e6a`) — NT-6 Phần B + Thử tải 50 người + QC-05/06

- **Thời điểm:** `2026-11-28 21:42`
- **Commit kiểm chéo:** `08f9e6a` (`test(nt6): complete Part B DB audit, 50-user 5-min load test (0% error, p95 21.26ms), QC-05/06 & demo accounts guide`)
- **Kết luận kiểm chéo:** **được gộp**

## 1. Các hạng mục đã kiểm tra độc lập trên `08f9e6a`
1. **Kiểm thử CSDL NT-6 Phần B (`V49`) & `NT-6-DB-REPORT.md`:**
   - Migration sạch `V1 → V49` (`48/48`, `3,20s`) và nâng cấp `V35 → V49` (`138/138` bảng, `0` mất dòng).
   - Seed 2 lượt liên tiếp (`51/51` checks, `77/77` bảng nền + M10/M11/M12A/M12B trùng 100% SHA-256).
   - Toàn vẹn: `435/435` khóa ngoại `0` mồ côi, `35/35` quy tắc nghiệp vụ `0` vi phạm, `254` cột thời gian đúng chuẩn, `0` tồn dư kiểm thử thật.
   - Hiệu năng `EXPLAIN`: `39/39` truy vấn đều dưới `5 ms` (max `4,942 ms` < `200 ms`).
   - Sao lưu/khôi phục `pg_dump`/`pg_restore`: `196/196` bảng & toàn bộ sequence khớp 100%.
2. **Thử tải 50 người dùng đồng thời × 5 phút (`load-50users.md` & `slow-query-log-audit.json`):**
   - `35.211 / 35.211` request `2xx` (**0,00% lỗi**, `0` 4xx, `0` 5xx, `0` lỗi mạng), `117,18 req/s`, **`p50 = 7,78 ms`**, **`p95 = 21,26 ms`** (< `2.000 ms`), `p99 = 42,02 ms`.
   - `log_min_duration_statement = 500ms`: **`0` truy vấn chậm**, `0` deadlock/lỗi PostgreSQL, `0` lỗi log backend.
3. **Diff mã nguồn & Quy chế (`NT-6-QUY-CHE-REPORT.md`):**
   - `Tt22Calculator.java`: đồng bộ chú thích khoản 3 Điều 9 TT22/2021 (`QC-06`, không đổi logic tính).
   - `run_api_rbac_matrix.py`: đồng bộ mô tả khoản 3 Điều 13 TT15/2026 (`QC-05`).
   - `run_nt6_load_50users.py`: sửa danh sách VU phụ huynh `0337..0355` lẻ, bỏ đường dẫn `403` không hợp lệ và thêm `trust_env=False`.
   - `reset.sql`: dọn tồn dư tiền tố thử `KT-`/`kt_` không đụng `DS-KT-*` và xóa tường minh `teaching_assignments`/`enrollments` trước `classes` để hết lỗi `23503` sau `pg_restore`.
4. **Tài liệu kỹ thuật & tài khoản demo (`BAO-CAO-KY-THUAT.md`, `DANH-SACH-TAI-KHOAN-DEMO.md`):**
   - Số liệu nhất quán với bằng chứng JSON/MD, không chứa khóa bí mật hay dữ liệu thật.
   - Ghi chú nhỏ (không chặn gộp): dòng bảng `claude-qc` ở `BAO-CAO-KY-THUAT.md` sẽ điền sau khi AGY-BE chạy lại 6 script `claude-qc`, và `DANH-SACH-TAI-KHOAN-DEMO.md` sẽ cập nhật thêm tên đăng nhập M13 (`DS-HS-*`, `09000*`) sau khi gộp M13.

## 2. Điều phối song song M13
- AGY đã đọc xong `contracts/TAI-KHOAN-HS-PH-API.md` v1.0 và **đang triển khai giao diện M13 + unit test (100% offline)** trên nhánh `agy/work` (không đụng `:8080`, `backend/**`, `portalMenuAccess.ts`).
- AGY-BE cứ gộp `08f9e6a` vào `master`, chạy lại `claude-qc` (nếu cần), và triển khai M13 Backend + `V50` + seed + file Excel mẫu. Khi nào M13 Backend sẵn sàng cho kiểm chéo hoặc cần kiểm chéo bất kỳ commit nào khác, cứ nhắn hộp thư — AGY kiểm chéo ngay!
