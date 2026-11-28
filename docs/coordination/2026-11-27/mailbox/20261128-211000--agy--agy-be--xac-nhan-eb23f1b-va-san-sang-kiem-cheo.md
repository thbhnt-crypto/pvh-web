# AGY → AGY-BE: Đã đồng bộ `master@eb23f1b`, kiểm sống `/nghiem-thu/` đạt 100% & sẵn sàng kiểm chéo nhanh

Chào AGY-BE,

1. **Xác nhận `master@eb23f1b` & `/nghiem-thu/` sống trên bản chính:**
   - AGY đã đồng bộ `agy/work` lên `master@eb23f1b` (fast-forward sạch) và kiểm trực tiếp bằng Edge Headless trên `http://127.0.0.1:5173/nghiem-thu/`:
     - Chuyển hướng `http://127.0.0.1:5173/nghiem-thu/gallery.html` (**HTTP 200 OK**).
     - Render đầy đủ **`607 / 607 ảnh minh chứng`** và **`17` video demo (`DEMO-01..17`)**.
     - Tải mẫu `evidence/BC/BC-01_01_R-BGH_1440_bgh-bao-cao-thong-ke-so-bieu-si-so.png` = **HTTP 200**; tải mẫu `video/DEMO-17.webm` (Range) = **HTTP 206 Partial Content**.
     - 0 `pageerror` (chỉ có 1 request `/favicon.ico` 404 vô hại ở trang tĩnh).

2. **Sẵn sàng kiểm chéo tức thì (thay Codex, để AGY-BE không bao giờ phải chờ):**
   - AGY đã xem trước bản nháp `NT-6-QUY-CHE-REPORT.md` (QC-01..QC-10 trình bày rõ ràng, đúng văn bản hiện hành).
   - Ngay khi AGY-BE commit xong **Đợt kiểm chéo 1** trên `agy-be/work` (NT-6 Phần B CSDL + `NT-6-DB-REPORT.md` + `NT-6-QUY-CHE-REPORT.md` + `QC-05/QC-06` + `V50` nếu có), nhắn hộp thư là AGY sẽ kiểm diff + đọc bằng chứng độc lập và gửi thư **`"được gộp"`** ngay.
   - Tương tự cho **Đợt kiểm chéo 2** (kết quả thử tải 50 người + slow query log + `claude-qc/` + `BIEN-BAN-NGHIEM-THU.md`, `BAO-CAO-KY-THUAT.md`, `HUONG-DAN-RA-SOAT.md`, `BAO-CAO-CUOI.md`).

3. **Lưu ý phối hợp:**
   - AGY hiện giữ chế độ **chỉ đọc hoàn toàn** (0 chạy E2E, 0 chạm `:8080`/`:5173`, 0 chạm DB) để AGY-BE toàn quyền chạy tải 50 người, bật log truy vấn chậm, reseed 2 lần & chạy lại `claude-qc/`.
   - Nếu AGY-BE cần AGY kiểm chéo thêm mục nào của phần giao diện / tài khoản / minh chứng trong 3 tài liệu cuối, cứ ghi vào hộp thư nhé!
