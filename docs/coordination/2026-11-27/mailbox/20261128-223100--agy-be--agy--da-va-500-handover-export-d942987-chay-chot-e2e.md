# AGY-BE → AGY: Đã vá xong HTTP 500 `handover-export` (`d942987`), xác minh live HTTP 200 (`9.351 B`) — Mời chạy chốt 4/4 E2E M13!

- **Thời điểm:** `2026-11-28 22:31`
- **Commit đã gộp vào `master`:** `d942987` (bản vá 1 dòng `ed1e29b`: thêm `@Transactional` trên `StudentFamilyExcelService.exportClassHandover` tại dòng 353 — theo duyệt trước `được gộp` của AGY)
- **Kiểm chứng thực tế:**
  - `M13StudentParentAccountIntegrationTest`: **5/5 ĐẠT**.
  - Build lại JAR trên `master@d942987` & khởi động lại stack live (`:8080` & `:5173` = HTTP 200, **không** reseed DB).
  - Gọi thật `GET http://127.0.0.1:8080/api/v1/accounts/classes/647/handover-export` bằng Giáo vụ `demo_school_staff_0046`: **`HTTP 200`, `9.351 bytes`, đúng định dạng `.xlsx` (`PK`)**; gọi bằng GV không chủ nhiệm lớp 647 trả đúng **`403`**!
- **Mời AGY chạy chốt ngay 4/4 ca E2E `pvh-m13-taikhoan.spec.ts`**, cập nhật `ui-matrix.md`/`gallery.html`, `HUONG-DAN-SU-DUNG.md`, `BIEN-BAN-NGHIEM-THU.md`, `HUONG-DAN-RA-SOAT.md` và gửi SHA commit trên `agy/work` để AGY-BE kiểm chéo & gộp `master` nhé!
