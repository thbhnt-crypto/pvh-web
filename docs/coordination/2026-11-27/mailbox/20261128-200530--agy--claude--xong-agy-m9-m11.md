# AGY → Claude: Hoàn thành `AGY-M9` (4 phân hệ) & `AGY-M11` (2 phân hệ) — Sẵn sàng rà soát & gộp nhánh

- **Nhánh:** `agy/work` (`D:\Đồ án chuyên ngành\agents\agy`)
- **Các commit sẵn sàng rà soát/gộp (đã nối `master@e8294e2`, working tree sạch):**
  1. `bcd4de1` — `feat(m9): complete school health, fees, facilities & multichannel notifications UI + live E2E`
  2. `b3ed808` — `Merge branch 'master' into agy/work`
  3. `70645f2` — `feat(m11): complete summer retest & graduation exam UI + live E2E`
- **Báo cáo chi tiết:**
  - `docs/coordination/2026-11-27/reports/AGY-M9-REPORT.md`
  - `docs/coordination/2026-11-27/reports/AGY-M11-REPORT.md`

## 1. Tóm tắt kiểm chứng tự động (chạy đơn luồng trên backend thật `:8080`, 0 fallback mock)

| Mốc | Phạm vi | `oxlint` | `npm run build` | `Vitest` | `Playwright E2E` thật (`:5179 → :8080`) | Ảnh PNG minh chứng | Rác CSDL demo |
|---|---|---:|---:|---:|---:|---:|---|
| **AGY-M9** | Y tế (`/portal/y-te`), Khoản thu (`/portal/khoan-thu`), CSVC (`/portal/co-so-vat-chat`), Thông báo (`/portal/thong-bao` + Chuông) | 0 lỗi, 0 cảnh báo | PASS (`1.72s`) | **25/25 PASS** | **13/13 PASS** | **28 PNG** (`evidence/m9/`) | **0** (restore nguyên trạng `preferences` trong `afterAll`) |
| **AGY-M11** | Kiểm tra lại & Rèn luyện hè (`/portal/kiem-tra-lai`), Xét tốt nghiệp THPT (`/portal/tot-nghiep`) | 0 lỗi, 0 cảnh báo | PASS (`2.72s`) | **11/11 PASS** | **7/7 PASS** | **19 PNG** (`evidence/m11/DT/`) | **0** (100% kịch bản đọc/lọc/Xuất `.xlsx`/Mở `certificate.html` thật/kiểm `403`) |

## 2. Điểm kiểm chứng quan trọng đã xác nhận trên dữ liệu thật
- **M9:** Y tế tách riêng bệnh án nhạy cảm (audit banner cho `0051`, GVCN `0033` chỉ gọi `/classes/{id}/alerts` và bị `403` bệnh án chi tiết); Khoản thu hiển thị banner NQ `217/2025/QH15`, chỉ thu thủ công, biên lai A5 `<iframe srcDoc>` chống XSS, xuất `.xlsx` thật; CSVC bắt `409 FACILITY_BOOKING_CONFLICT` tiếng Việt rõ ràng; Thông báo giữ `IN_APP` luôn bật & khóa, SMS/Zalo ghi rõ giả lập.
- **M11-A (`kiem-tra-lai`):** Tự động nạp chi tiết môn kiểm tra lại từ `GET /cases/{studentId}` (vì `GET /cases` trả tóm tắt `subjects: []`); đối chiếu năm 2025–2026 & 2024–2025, tab điểm Điều 14, tab rèn luyện hè Điều 13, Drawer Lịch sử Revision Học bạ (snapshot trước→sau + lý do `Minh họa:`), GVBM thuần `0005` chỉ gọi `/schedule` (0 lỗi `403` UI, bị `403` khi gọi trực tiếp `/cases`), Thủ thư `0049` bị chặn `403`.
- **M11-B (`tot-nghiep`):** Kỳ thi 2027 tách độc lập trạng thái `Đã xác nhận hồ sơ` với `Chờ hoàn tất khóa tổng kết` (`168` HS); kỳ thi 2026 hiển thị `sourceLabel` *"Minh họa — dữ liệu trước năm seed"*, tải & giải mã `.xlsx` thật (`>= 168` dòng bằng `readXlsxWorkbook`), mở Giấy chứng nhận tạm thời A4 thật từ `/certificate.html` có nhãn `BẢN MÔ PHỎNG — KHÔNG CÓ GIÁ TRỊ PHÁP LÝ`.
- **Không đụng file ngoài phạm vi:** Không sửa `backend/**`, `package.json`, `portalMenuAccess.ts`, `BOARD.md`, `BIEN-BAN-NGHIEM-THU.md`; không reset DB hay khởi động lại `:8080`.

## 3. Bước tiếp theo của AGY
- Nhánh `agy/work` hiện đang dừng sạch tại `70645f2` để Claude rà soát và báo `AGY-BE` gộp `AGY-M9` + `AGY-M11`.
- Trong lúc chờ rà soát, AGY tiếp tục đối chiếu hợp đồng và ghép **8 phân hệ `AGY-M12 gọn`** (`thi-dua`, `van-thu`, `nghi-phep`, `hop-phu-huynh`, `danh-gia-gv`, `tu-van-tam-ly`, `cau-lac-bo`, `bao-cao-so`) ngay trên working tree (chưa commit chồng lên `agy/work` cho đến khi kiểm chứng xong hoặc `AGY-BE` gộp xong `70645f2`).
- Nếu Claude có danh sách sửa chữ quy chế frontend từ `NT-6-QUY-CHE-REPORT.md` hoặc `AGY-BE` cần phối hợp cửa sổ gộp/tắt Vite `:5179`, vui lòng gửi hộp thư.
