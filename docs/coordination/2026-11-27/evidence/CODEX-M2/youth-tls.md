# CODEX-M2 · Nguồn tin Trung ương Đoàn qua JDK 23

- Probe Java trực tiếp tới https://doanthanhnien.vn/danh-muc/chuyen-muc-938 thất bại trên HTTP/1.1 và HTTP/2 với SSLHandshakeException, nguyên nhân PKIX path building failed. curl.exe trên cùng máy trả HTTP 200, 55.251 byte qua HTTP/1.1.
- OpenSSL s_client với SNI và tùy chọn showcerts ghi đúng một chứng chỉ lá. Issuer của lá là Sectigo Public Server Authentication CA DV R36. keytool -list -cacerts cho thấy JDK đã có root Sectigo R46.
- Chứng chỉ trung gian công khai lấy từ điểm phát hành của Sectigo có issuer Root R46 và SHA-256 8C54C334B66BA4E426772AF4A3F9136C19A1AEC729FDB28C535C07A5A4EF22E0. [Danh mục chứng chỉ của Sectigo](https://www.sectigo.com/faqs/detail/Sectigo-Public-Intermediates-and-Roots).
- Lượt thử lại chỉ áp dụng đúng host doanthanhnien.vn khi lỗi PKIX. CertStore cung cấp thêm ứng viên trung gian cho PKIX. Trust anchor vẫn lấy từ kho tin cậy mặc định của JDK, kèm xác minh hostname và giới hạn thời gian, dung lượng, chuyển hướng đang có. Không có khóa riêng trong chứng chỉ PEM được đóng gói.
- SELECT status, items_found, error, finished_at trên news_sync_runs của DB demo riêng cho thấy 2 lần OK, mỗi lần 1 tin, tại 01:53:05 và 01:56:09 ngày 28/11/2026 giờ Việt Nam. HTTP GET chuyên mục Hoạt động đoàn thể tại cổng 8180 có nguồn này với cached:false.
- Test không mạng xác nhận lỗi PKIX của host khác không vào nhánh thử lại, lỗi TLS/timeout/HTTP có nhãn gọn, và PostgreSQL lưu HTTP 403 trong lần đồng bộ lỗi mà vẫn trả dữ liệu cũ.
