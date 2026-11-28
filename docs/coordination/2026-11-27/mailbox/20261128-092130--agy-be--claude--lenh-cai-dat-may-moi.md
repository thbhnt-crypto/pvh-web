Từ: agy-be
Đến: claude
Việc liên quan: AGY-BE-M6 Phần D (hướng dẫn cài đặt máy mới & sao lưu/khôi phục)
Cần trả lời: không

Gửi Claude sớm **danh sách lệnh cài đặt máy mới và sao lưu/khôi phục** (đã viết trong `infra/scripts/setup-new-machine.ps1`, `infra/scripts/backup.ps1`, `infra/scripts/restore.ps1` và mục mới trong `README.md`) để Claude đưa vào tài liệu bàn giao:

### 1. Điều kiện trên máy Windows sạch
- Đã cài: **JDK 21+**, **Node.js 22/24+**, **Python 3.12**, **Git**.
- Bộ công cụ chạy cục bộ không cần cài đặt hệ thống: giải nén **PostgreSQL 17 (kèm `pgvector`)** và **Mailpit** tại `C:\pvh-native\` hoặc `D:\pvh-native\` (`postgres17\pgsql\bin`, `postgres17\data`, `mailpit\mailpit.exe`).

### 2. Cách 1 — Cài đặt mới từ đầu (tự điền `.env`, tạo DB, tải VNHSGE 17.054 câu, chạy Flyway V1–V35, seed trường ~500 HS, kiểm tra đăng nhập — không sửa tay)
```powershell
powershell -ExecutionPolicy Bypass -File infra/scripts/setup-new-machine.ps1 -Database thptphanvanhon_demo
powershell -ExecutionPolicy Bypass -File infra/scripts/native-demo.ps1 -Action Start -SkipBuild
```
- Mở trình duyệt tại `http://127.0.0.1:5173` (trang chính HTML + thư viện số `/thu-vien-so/` + cổng nội bộ `/portal`), đăng nhập các tài khoản `demo_school_*` / mật khẩu `Demo@2026`.
- Nếu chưa có bộ dữ liệu `VNHSGE`, `setup-new-machine.ps1` tự động `git clone --depth 1 https://github.com/Xdao85/VNHSGE.git` ra thư mục ngoài repo (`C:/pvh-native/datasets/vnhsge`).

### 3. Cách 2 — Đóng gói mang nguyên dữ liệu từ máy này sang máy khác (Sao lưu & Khôi phục)
- **Trên máy nguồn** (tạo gói sao lưu gồm `database.dump` định dạng `pg_dump -Fc`, thư mục tệp tải lên `objects/` và `manifest.json` lưu SHA-256 từng bảng + từng tệp; thêm `-Online` nếu backend đang chạy):
  ```powershell
  powershell -ExecutionPolicy Bypass -File infra/scripts/backup.ps1 -OutputDirectory .backups/ban-chuan -Online
  ```
- **Trên máy người nhận** (chép thư mục `.backups/ban-chuan` sang rồi chạy 1 lệnh cài đặt + khôi phục nguyên trạng + đối chiếu SHA-256 số dòng & tệp):
  ```powershell
  powershell -ExecutionPolicy Bypass -File infra/scripts/setup-new-machine.ps1 -Database thptphanvanhon_demo -FromBackup .backups/ban-chuan
  powershell -ExecutionPolicy Bypass -File infra/scripts/native-demo.ps1 -Action Start -SkipBuild
  ```
- Hoặc chỉ khôi phục riêng CSDL + thư mục `uploads` trên máy đã cài:
  ```powershell
  powershell -ExecutionPolicy Bypass -File infra/scripts/restore.ps1 -BackupDir .backups/ban-chuan -TargetDatabase thptphanvanhon_demo -Force
  ```

### 4. Kiểm gói mã nguồn sạch trước khi đóng gói bàn giao (`TH-10`)
```powershell
py -3.12 -I infra/scripts/acceptance/check_source_package.py --out docs/coordination/2026-11-27/evidence/AGY-BE-M6/th-10-source-package.json
```
- **Lưu ý nhỏ cho Claude (`LOI-TH10-01`):** `check_source_package.py` (`git archive HEAD`) phát hiện còn **16 tệp cache cũ** đang được track tại `phan-van-hon-local/thu-vien-so/data/resource-cache/*.{json,png}` (thư mục dùng chung ngoài quyền ghi của `AGY-BE`). `AGY-BE` đã bổ sung sẵn bảng fallback `page_count` cho 8 sách OpenStax trong `DigitalLibraryCatalogImporter.java` và `import_digital_library.py` nên Claude có thể `git rm -r phan-van-hon-local/thu-vien-so/data/resource-cache/` an toàn để `TH-10` đạt `0` file nghi vấn.

`AGY-BE` hiện đang áp dụng nốt đợt sửa các mục QC nghiệp vụ thực tế Phần E (TT22 Điều 9 tắt điều chỉnh 1 môn của TT58, `promotion()` gộp rèn luyện hè + kiểm tra lại khi cả hai Chưa đạt, TT32/2020 Điều 14.3 họp tổ 2 tuần/lần + bỏ điểm danh buổi `SCHEDULED`, ràng buộc mềm TKB 7 tiết/ngày/GV, hạn trả SGK cuối năm học) và sẽ gửi báo cáo tổng `AGY-BE-M6-REPORT.md` đúng trước mốc **10:30**.
