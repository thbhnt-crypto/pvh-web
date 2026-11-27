# Kịch bản demo 10 bước

**Kịch bản workflow dưới đây chưa được quay/nghiệm thu toàn bộ.** Đã có [video giới thiệu10 màn hình12/11](DEMO-WEB-2026-11-12.webm) dạng slideshow ảnh chụp giao diện thật với tài khoản DEMO; xem [bàn giao](WEB-BAN-GIAO-2026-11-12.md). Khi quay workflow, dùng DB demo và dữ liệu tổng hợp; không quay secret/password/mã reset/mã hồ sơ của người khác hoặc dựng thành công khi API chưa chạy.

| Bước | Vai trò/thao tác | Chứng cứ cần có trong video |
|---|---|---|
| 1 | Khách mở cổng, tin tức/tài liệu công khai, tìm kiếm, giao diện mobile | Nội dung đã xuất bản; API lỗi thì hiện lỗi; không có điểm cá nhân công khai |
| 2 | Admin đăng nhập, quản lý user/phòng ban, thử mở dữ liệu học vụ không có quyền | Session cookie/CSRF; admin kỹ thuật không tự có quyền xem HS |
| 3 | BGH/giáo vụ tạo năm/học kỳ/lớp/môn, phân công; nhập CSV validate trước apply | Roster đúng, CSV lỗi không ghi dở dang, F5 vẫn còn dữ liệu |
| 4 | GVCN điểm danh, khóa sổ, điều chỉnh có lý do; PH gửi đơn phép và được xử lý | Lịch sử thay đổi và thông báo cho đúng HS/PH |
| 5 | GV đúng môn nhập/công bố điểm; người khác duyệt đề xuất sửa điểm; xem lịch/giáo án | HS/PH chỉ xem điểm đã công bố; GV ngoài phân công bị từ chối |
| 6 | GV giao bài → HS nộp → GV chấm/nhận xét; host tạo Quiz, HS vào PIN và trả lời | Deadline ở server, không lộ đáp án trước kết thúc; vòng quay và tự luyện |
| 7 | BGH duyệt tin; thủ thư duyệt/mượn/trả; khách gửi hồ sơ và tra cứu bằng mã riêng | Mã được cấp thật; không có danh sách hồ sơ công khai; tệp riêng tư kiểm tra quyền |
| 8 | Đoàn quản lý hoạt động/điểm danh/điểm thi đua, podium; BGH bảng vàng 4 bước | Điểm thưởng/phạt có audit; lịch sử chi đoàn giữ nguyên khi chuyển |
| 9 | Xem inbox/chuông/email Mailpit/báo cáo theo phạm vi/audit | Số liệu đối chiếu DB, email không chứa điểm/PII; quyền báo cáo đúng |
| 10 | AI hỏi có nguồn, thử nguồn bị thu hồi; xem nghiên cứu 7×3 và phê duyệt release | Chỉ quay AI thật khi được phép và đã chuẩn bị model/dataset; chưa có thì nói rõ pending, không dựng F1/đáp án |

## Phần kết

Trình bày số test theo M13-ACCEPTANCE, phân biệt unit/mock với integration. Nêu kết quả tải/restore/research thực đo khi có; nếu chưa đo, hiển thị PENDING. Không khẳng định công thức điểm demo là học bạ chính thức.

## Chuẩn bị khi được tiếp tục môi trường live

1. Dịch vụ dữ liệu sẵn sàng, migration/seed chạy lặp đạt, dữ liệu demo đủ cho luồng 1–9.
2. Cửa sổ trình duyệt và tài khoản theo vai trò; tệp demo PDF/DOCX đã duyệt, hồ sơ demo và câu hỏi phù hợp.
3. Mở log/DB ở phiên kiểm tra riêng để đối chứng; không lộ credentials.
4. Thu video liên tục theo từng luồng, lưu lỗi thực tế vào biên bản rồi sửa/chạy lại; không dùng video mock thay thế.
