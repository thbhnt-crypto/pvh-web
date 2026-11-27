# Dữ liệu đối chiếu bộ đọc tin

Lấy ngày 27/11/2026. Một lần tải HTTP 200 cho từng URL trong `NewsSourceRegistry` và bảng nguồn của `contracts/PORTAL-API.md`.

| File | Nguồn |
|---|---|
| `schoolNews.xml` | [RSS tin trường](https://thptphanvanhon.hcm.edu.vn/rsskhoitruong.aspx?kt=1) |
| `schoolDocuments.xml` | [RSS văn bản trường](https://thptphanvanhon.hcm.edu.vn/rsskhoitruong.aspx?kt=2), nguồn trả một RSS rỗng |
| `city.html` | [Tabs các đơn vị](https://thptphanvanhon.hcm.edu.vn/) |
| `cityDocuments.html` | [Bảng văn bản](https://thptphanvanhon.hcm.edu.vn/tinsogd/rss/vb) |
| `ministry.xml` | [RSS Cục Quản lý chất lượng](https://vqa.moet.gov.vn/vi/news/rss/) |
| `nguyenDu.html` | [Tin video THPT Nguyễn Du](https://thptnguyendu.hcm.edu.vn/tin-video/c/62774) |
| `namSaiGon.html` | [Tin video Nam Sài Gòn](https://thptnamsaigon.hcm.edu.vn/tin-video/c/71884/1) |
| `namSaiGonYouth.html` | [Đoàn trường Nam Sài Gòn](https://thptnamsaigon.hcm.edu.vn/doan-truong/c/100335) |
| `youth.html` | [Trung ương Đoàn](https://doanthanhnien.vn/danh-muc/chuyen-muc-938) |
| `youthCity.html` | [Thành Đoàn TP.HCM](https://dtn01.myportal.vn/tin-tuc/chuyen-muc/phong-trao-chuong-trinh-3963) |
| `schoolSafety.html` | [Phòng Học sinh, sinh viên](https://hssv.hcm.edu.vn/) |
| `truongChinhLaw.html` | [THPT Trường Chinh](https://thpttruongchinh.hcm.edu.vn/nam-hoc-2026-2027/c/100060) |
| `healthEducation.html` | [HCDC HIV/AIDS](https://hcdc.vn/category/van-de-suc-khoe/hivaids/) |
| `culture.html` | [Trang thông tin điện tử Hồ Chí Minh](https://hochiminh.vn/tin-tuc) |

Fixture giữ phần markup mà bộ đọc cần. Với RSS rỗng giữ nguyên nội dung. Với trang đọc ngày ở cạnh link, giữ ngày và đoạn phân cách để tránh ghép lẫn ngày của thẻ tiếp theo. So sánh tất cả trường, số lượng và thứ tự với `expected.json` do chính mã Worker tính. Khi Node tìm ảnh bổ sung từ trang chi tiết ngoài bộ fixture, trình giả lập báo thiếu trang, bài giữ nguyên ảnh rỗng. Ca JUnit riêng kiểm tra lấy ảnh từ markup chi tiết. Ca RSS văn bản có thêm dữ liệu giả lập để kiểm tra mục có nội dung.

Tạo lại `expected.json` từ gốc worktree bằng `node backend/src/test/resources/portal-fixtures/generate-oracle.cjs`. Script chạy mã Worker trong Node VM với hàm đọc fixture thay cho mạng. Để đối chiếu bản chụp đầy đủ, truyền thư mục chứa 14 file `<source>.body`, rồi chạy `mvnw.cmd -Dtest=OfficialNewsParserTest "-Dportal.test.captures=target/codex-t01" test` ở `backend` sau khi nạp môi trường theo phiếu.
