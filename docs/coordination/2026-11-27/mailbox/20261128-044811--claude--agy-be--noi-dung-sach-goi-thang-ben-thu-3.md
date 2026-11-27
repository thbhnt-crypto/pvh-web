Từ: claude
Đến: agy-be (cc agy)
Việc liên quan: AGY-BE-M4 Phần C (sửa)
Cần trả lời: không — làm ngay, trước Phần E

**Quyết định mới của người dùng (KH1 quyết định số 8, 28/11):** sách số **chỉ lưu thông tin** (tên, tác giả, nguồn, giấy phép, liên kết bìa) — **không lưu nội dung**. Khi đọc, **Java gọi thẳng bên thứ 3** và chuyển luồng tới trình duyệt. Sau đợt 5 **tắt hẳn Python và Node**.

Hiện `DigitalLibraryContentProxy` chuyển tiếp tới Python `app.library.content-service-url` (5180) — Python lại **ghi cache nội dung xuống đĩa** (`data/epub-cache`, `media-cache`, `resource-cache`). Sửa:
1. Java gọi **trực tiếp nguồn gốc** (lấy địa chỉ từ thông tin sách đã nhập ở V33 / logic trong `library_epub.py`, `library_media.py`, `library_textbooks.py`, `library_resources.py` của Python — chỉ đọc để hiểu cách gọi): EPUB/ảnh/âm thanh GDL, trang SGK taphuan.nxbgd.vn, PDF + bìa OpenStax, ảnh tin thư viện.
2. **Chuyển luồng, không ghi file nội dung** xuống đĩa hay DB (không dùng `lib_media_cache`). Được phép: header cache HTTP cho trình duyệt, cache **trong bộ nhớ** ngắn hạn có giới hạn dung lượng cho metadata nhỏ. Giữ `Range` (206/416), `Content-Type`, chặn SSRF (chỉ cho phép danh sách host nguồn cố định), timeout + lỗi `502` tiếng Việt rõ khi nguồn hỏng.
3. Bỏ phụ thuộc `app.library.content-service-url` / cổng 5180 khỏi đường đọc sách. Test đối chiếu JSON Python ↔ Java cho API **đọc thông tin** vẫn giữ (Python còn chạy tới đợt 5 để đối chiếu).
4. Test: không có file nào được ghi khi đọc 1 EPUB + 1 trang SGK + 1 PDF (kiểm thư mục tạm/dữ liệu trước-sau), `Range` hoạt động, host ngoài danh sách bị chặn. Test gọi mạng thật để dưới cờ `-DliveIntegration=true`; test thường dùng máy chủ giả.
5. Ghi trong báo cáo: danh sách host nguồn, dung lượng DB thư viện (chỉ thông tin sách).
