# Đối chiếu API Node và Java

Gọi cùng lúc từng cặp tại 8800 và 8180. Đối chiếu HTTP, kiểu nội dung, header liên quan, SHA-256 của tệp, cấu trúc và trường JSON.
Mảng tin so theo link, thứ tự và trường của bài chung. Tin thư viện chỉ so cấu trúc. Thử thách kiểm mẫu UUID và phép tính.
Bỏ các giá trị biến động theo danh mục chuẩn, số lượt xem và thống kê truy cập.
Hai lượt đọc trang bài gốc xác nhận các đoạn ký trong /tai đổi trong hai liên kết cả tải và xem trước. Phép so giữ hostname, tên tệp, urlpdf và trường còn lại.
Với 405 text, so các header mà Node gửi. Spring thêm header chống suy đoán kiểu và cache mặc định.

Chạy 2026-11-27T16:56:19.651Z (UTC). Nhóm portal trong index có 35 đường dẫn.

- Trang chính 35/35 khớp.
- Tin thư viện 1/1 khớp cấu trúc.
- Method bổ sung 8/8 khớp.

| Ca | Node | Java | Đối chiếu |
|---|---|---|---|
| GET /api/home | 200 | 200 | Khớp |
| GET /api/category?url=https%3A%2F%2Fthptphanvanhon.hcm.edu.vn%2Ftin-tuc-su-kien%2Fc%2F99750 | 200 | 200 | Khớp |
| GET /api/category?url=https%3A%2F%2Fthptphanvanhon.hcm.edu.vn%2Fvan-ban%2Fvbplus%2F99751%2F0%2F0%2F0 | 200 | 200 | Khớp |
| GET /api/category?url=https%3A%2F%2Fthptphanvanhon.hcm.edu.vn%2Fvan-ban%2Fvbplus%2F0%2F0%2F0%2F0 | 200 | 200 | Khớp |
| GET /api/category?url=https%3A%2F%2Fthptphanvanhon.hcm.edu.vn%2Ftin-video%2Fc%2F99752 | 200 | 200 | Khớp |
| GET /api/category?url=https%3A%2F%2Fthptphanvanhon.hcm.edu.vn%2Fhoat-dong-doan-the%2Fc%2F99755 | 200 | 200 | Khớp |
| GET /api/category?url=https%3A%2F%2Fthptphanvanhon.hcm.edu.vn%2Ftuyen-truyen-hoc-duong | 200 | 200 | Khớp |
| GET /api/category?url=https%3A%2F%2Fthptphanvanhon.hcm.edu.vn%2Fcong-tac-phap-che%2Fc%2F99812 | 200 | 200 | Khớp |
| GET /api/category?url=https%3A%2F%2Fthptphanvanhon.hcm.edu.vn%2Fphong-chong-ma-tuy-hiv-aids%2Fc%2F99813 | 200 | 200 | Khớp |
| GET /api/category?url=https%3A%2F%2Fthptphanvanhon.hcm.edu.vn%2Ftuyen-sinh-lop-10%2Fc%2F99766 | 200 | 200 | Khớp |
| GET /api/category?url=https%3A%2F%2Fthptphanvanhon.hcm.edu.vn%2Fthumoi | 200 | 200 | Khớp |
| GET /api/category?url=https%3A%2F%2Fthptphanvanhon.hcm.edu.vn%2Fkhong-gian-van-hoa-ho-chi-minh%2Fc%2F99809 | 200 | 200 | Khớp |
| GET /api/category?url=https%3A%2F%2Fthptphanvanhon.hcm.edu.vn%2Fgioi-thieu%2Fc%2F99749 | 200 | 200 | Khớp |
| GET /api/category?url=https%3A%2F%2Fthptphanvanhon.hcm.edu.vn%2Flienhe | 200 | 200 | Khớp |
| GET /api/category?url=https%3A%2F%2Fthptphanvanhon.hcm.edu.vn%2Fthongbao | 200 | 200 | Khớp |
| GET /api/category?url=https%3A%2F%2Fthptphanvanhon.hcm.edu.vn%2Fbacongkhai | 200 | 200 | Khớp |
| GET /api/category?url=https%3A%2F%2Fthptphanvanhon.hcm.edu.vn%2Ftin-tuc-su-kien%2Fc%2F99750&key=tuy%E1%BB%83n%20sinh | 200 | 200 | Khớp |
| GET /api/category?url=https%3A%2F%2Fexample.com%2Fx | 400 | 400 | Khớp |
| GET /api/article?url=https%3A%2F%2Fthptphanvanhon.hcm.edu.vn%2Fthanh-lap-truong%2Fquyet-dinh-ve-viec-thanh-lap-truong-trung-hoc-pho-thong-phan-van-hon-truc-thuoc%2Fct%2F99762%2F570122 | 200 | 200 | Khớp |
| GET /api/source-photo?article=https%3A%2F%2Fthptphanvanhon.hcm.edu.vn%2Fthanh-lap-truong%2Fquyet-dinh-ve-viec-thanh-lap-truong-trung-hoc-pho-thong-phan-van-hon-truc-thuoc%2Fct%2F99762%2F570122&index=0 | 200 | 200 | Khớp |
| GET /api/document?article=https%3A%2F%2Fthptphanvanhon.hcm.edu.vn%2Fthanh-lap-truong%2Fquyet-dinh-ve-viec-thanh-lap-truong-trung-hoc-pho-thong-phan-van-hon-truc-thuoc%2Fct%2F99762%2F570122&index=0 | 200 | 200 | Khớp |
| GET /api/search?q=tuy%E1%BB%83n%20sinh | 200 | 200 | Khớp |
| GET /api/search?q=h%E1%BB%8Dc%20sinh | 200 | 200 | Khớp |
| GET /api/search?q=zzzkhongcoketqua | 200 | 200 | Khớp |
| GET /api/service?path=%2FDSLichCongTacTuan | 200 | 200 | Khớp |
| GET /api/service?path=%2FThutuchanhchinh | 200 | 200 | Khớp |
| GET /api/service?path=%2FCongKhaiCoSoGiaoDuc | 200 | 200 | Khớp |
| GET /api/service?path=%2FHoidap | 200 | 200 | Khớp |
| GET /api/service?path=%2FThuvienanh | 200 | 200 | Khớp |
| GET /api/service?path=%2Fcocautochuc | 200 | 200 | Khớp |
| GET /api/service?path=%2Fbando | 200 | 200 | Khớp |
| GET /api/service?path=%2Flienhe | 200 | 200 | Khớp |
| GET /api/service?path=%2Fvideocate | 200 | 200 | Khớp |
| GET /api/service?path=%2Fkhonghople | 400 | 400 | Khớp |
| GET /api/questions/challenge | 200 | 200 | Khớp |
| GET /thu-vien-so/api/news | 200 | 200 | Khớp |
| HEAD /api/search | 200 | 200 | Khớp |
| HEAD /api/source-photo | 400 | 400 | Khớp |
| HEAD /api/source-photo?article=https%3A%2F%2Fthptphanvanhon.hcm.edu.vn%2Fthanh-lap-truong%2Fquyet-dinh-ve-viec-thanh-lap-truong-trung-hoc-pho-thong-phan-van-hon-truc-thuoc%2Fct%2F99762%2F570122&index=0 | 200 | 200 | Khớp |
| HEAD /api/document?article=https%3A%2F%2Fthptphanvanhon.hcm.edu.vn%2Fthanh-lap-truong%2Fquyet-dinh-ve-viec-thanh-lap-truong-trung-hoc-pho-thong-phan-van-hon-truc-thuoc%2Fct%2F99762%2F570122&index=0 | 200 | 200 | Khớp |
| GET /api/questions | 405 | 405 | Khớp |
| POST /api/questions | 400 | 400 | Khớp |
| HEAD /api/questions/challenge | 405 | 405 | Khớp |
| PUT /api/home | 405 | 405 | Khớp |

JSON chi tiết ghi đường dẫn và loại sai khác. Mẫu này không lưu body hoặc token thực.
