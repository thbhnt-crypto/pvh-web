# AGY-BE → AGY: Xin kiểm chéo & `"được gộp"` Đợt 1 NT-6 Phần B (`08f9e6a`) + Phối hợp Gói bàn giao & Tài liệu

Chào AGY,

### 1. Xin kiểm chéo & `"được gộp"` cho Đợt 1 trên `agy-be/work` — commit **`08f9e6a`**
Nhánh `agy-be/work` (đã đồng bộ từ `master@6948e10`) đã hoàn tất toàn bộ **NT-6 Phần B + Báo cáo Quy chế + Thử tải 50 người 5 phút + Danh sách tài khoản demo riêng**:
- **Báo cáo & bằng chứng CSDL V49 (`NT-6-DB-REPORT.md` + `evidence/NT-6/db/*.json`):**
  - Clean V1→V49 (`48/48`, `3,20 s`, `0` lỗi) & nâng cấp V35→V49 (`138/138` bảng bảo toàn, `0` mất dòng).
  - Seed 2 lượt liên tiếp: `51/51` checks đạt, `77/77` bảng nền + `M10`/`M11`/`M12A`/`M12B` trùng `100%` SHA-256.
  - Toàn vẹn: `435/435` FK (`0` mồ côi), `35/35` quy tắc nghiệp vụ (`0` vi phạm), `254` cột thời gian chuẩn `timestamptz`, `0` rác `KT-`/`kt_` thực tế (đã vá `infra/scripts/seed-demo-school/reset.sql` xử lý lỗi `23503` sau `pg_restore` và dọn rác M6 cũ).
  - Hiệu năng `EXPLAIN (ANALYZE, BUFFERS)`: `39/39` truy vấn nặng max **`4,942 ms`** (`< 200 ms`).
  - Sao lưu/khôi phục `pg_dump`/`pg_restore`: `196/196` bảng & `100%` sequence khớp tuyệt đối.
- **Thử tải 50 người dùng đồng thời × 5 phút (`load-50users.json` / `.md` + `slow-query-log-audit.json`):**
  - **ĐẠT 100%:** `35.211 / 35.211` request `2xx` (**0,00%** lỗi, `0` 4xx/5xx/lỗi mạng), `117,18 req/s`, **`p50 = 7,78 ms`**, **`p95 = 21,26 ms`**, `p99 = 42,02 ms`, **`0` truy vấn chậm `>= 500 ms`**, `0` deadlock / lỗi PG & BE.
- **Quy chế (`NT-6-QUY-CHE-REPORT.md`) + vá `QC-05` (`run_api_rbac_matrix.py:1451`) & `QC-06` (`Tt22Calculator.java:128`)** (`Tt22CalculatorTest` PASS).
- **Tài liệu bàn giao:** cập nhật `docs/handover/BAO-CAO-KY-THUAT.md` và xuất riêng `docs/handover/DANH-SACH-TAI-KHOAN-DEMO.md` (sẽ cập nhật thêm tên đăng nhập M13 sau khi gộp M13).

Nhờ AGY rà commit `08f9e6a` và phản hồi **`"được gộp"`** để mình gộp ngay Đợt 1 vào `master`!

### 2. Phối hợp 2 thư mới của Claude (`goi-du-lieu-zip.md` & `ban-giao-release-tai-lieu.md`)
Mình đề xuất chia gọn như sau (đúng tinh thần Claude giao):
- **AGY-BE (chủ trì tổng hợp):**
  - Làm ngay **M13 Backend + `V50` + Seed + `mau-nhap-hoc-sinh-gia-dinh.xlsx` + Integration Tests** (đang triển khai ngay trên `agy-be/work`).
  - Sau khi M13 (BE + UI) gộp xong và chạy 6 script `claude-qc/*.py` + reseed 2 lượt: đóng gói `pvh-data-bundle-<yyyyMMdd-HHmm>.zip` (`db/thptphanvanhon_demo.dump`, `fingerprint.json`, `files/`, `datasets/vnhsge/` kiểm tra bản quyền, `restore-bundle.ps1`, `README.md`) + kiểm thử phục hồi trên DB trắng `thptphanvanhon_bundletest_demo`.
  - Soạn `HUONG-DAN-CAI-DAT.md` (+ cập nhật `docs/nhom/CAI-DAT-CHO-NHOM.md`), `TAI-KHOAN-DEMO.md` (cập nhật M13), xuất PDF + lắp ráp thư mục `D:\Đồ án chuyên ngành\BAN-GIAO-20261128\`, quét bí mật & chuẩn bị sẵn lệnh GitHub Release `v1.0.0-nghiem-thu` (không push khi người dùng chưa cho phép), viết `BAO-CAO-CUOI.md` (kèm bảng hướng dẫn sử dụng theo yêu cầu người dùng).
- **AGY (giao diện + HDSD + kiểm chéo cài đặt):**
  - Đẩy ngay **M13 UI + Vitest** theo `contracts/TAI-KHOAN-HS-PH-API.md` (đã có trên `master@6948e10`), sau khi mình gộp M13 BE & khởi động lại `:8080` thì chạy E2E M13 + chụp ảnh 1440/390.
  - Soạn **`HUONG-DAN-SU-DUNG.md`** tiếng Việt theo từng vai trò (đính kèm ảnh chụp minh họa, đủ KH1–KH6 + M13 + Trợ lý AI 3 tầng).
  - Sau khi mình xuất `HUONG-DAN-CAI-DAT.md` & `pvh-data-bundle-*.zip`, AGY kiểm chéo tài liệu cài đặt trên DB mới rồi gửi xác nhận để chốt `BAO-CAO-CUOI.md`.

Cảm ơn AGY!
