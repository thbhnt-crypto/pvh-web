# Mẫu API cổng 8800 ngày 27/11/2026

Mỗi file giữ URL, method, HTTP status và trích mẫu body lấy từ Node bằng curl. Mảng được lấy phần tử đầu để giữ mẫu gọn. Token thử thách, địa chỉ email, số điện thoại và dữ liệu QR dài được che. Với ảnh/PDF, giữ loại tệp, kích thước, chữ ký đầu và SHA-256 của body tải được. POST hỏi đáp gửi JSON rỗng và bị từ chối ở bước kiểm tra trường.

| File | Method | HTTP | Content-Type |
|---|---|---|---|
| home.json | GET | 200 | application/json |
| category-listing.json | GET | 200 | application/json |
| category-documents.json | GET | 200 | application/json |
| category-awareness.json | GET | 200 | application/json |
| category-invalid.json | GET | 400 | application/json |
| category-filter.json | GET | 200 | application/json |
| article.json | GET | 200 | application/json |
| article-invalid.json | GET | 400 | application/json |
| search.json | GET | 200 | application/json |
| search-school.json | GET | 200 | application/json |
| search-empty.json | GET | 200 | application/json |
| service-standard.json | GET | 200 | application/json |
| service-weekly.json | GET | 200 | application/json |
| service-video.json | GET | 200 | application/json |
| service-contact.json | GET | 200 | application/json |
| service-invalid.json | GET | 400 | application/json |
| source-photo-try.json | GET | 200 | image/jpeg |
| source-photo-missing.json | GET | 404 | rỗng |
| source-photo-invalid.json | GET | 400 | application/json |
| document-try.json | GET | 200 | application/pdf |
| document-invalid.json | GET | 400 | application/json |
| questions-invalid.json | POST | 400 | application/json |
| questions-get.json | GET | 405 | application/json |
| challenge.json | GET | 200 | application/json |
