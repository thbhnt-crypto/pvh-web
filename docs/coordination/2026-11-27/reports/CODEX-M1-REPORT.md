# CODEX-M1 — Chuyển backend trang chính sang Java

Trạng thái: DONE  
Nhánh / commit: codex/work @ 3259231

## Đã làm

- Viết hợp đồng cho 9 API và lưu 24 mẫu thực tế từ Node cổng 8800. Bộ đọc Java có 14 nguồn, 17 feed/mode và 10 chuyên mục.
- Đồng bộ vào PostgreSQL V24 theo chu kỳ từng nguồn. Khóa nguồn đang chạy, upsert theo URL, giữ thứ tự và biến thể từng feed, ghi lần chạy và giữ tin cũ khi nguồn lỗi. Bài ẩn được lọc khỏi kết quả công khai.
- Phục vụ 9 endpoint trang chính và tin thư viện tại /api/v1/portal. Hỏi đáp dùng mã một lần, hạn 10 phút, kiểm Origin theo app.public-base-url và dùng PublicRateLimiter có sẵn. Hai host ảnh bổ sung được giới hạn theo CODEX-M1-Q3.
- Công cụ đối chiếu gọi từng cặp Node 8800 và Java 8180, ghi trạng thái, kiểu nội dung, phản hồi JSON và SHA-256 của tệp. Danh mục thực tế gồm 35 ca portal, có tính challenge.

## File đã sửa / thêm

- backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/portal/
- backend/src/main/resources/portal/ — dữ liệu dự phòng công khai từ bản Node.
- backend/src/test/java/vn/edu/thptphanvanhon/backend/modules/portal/ và backend/src/test/resources/portal-fixtures/.
- tools/parity/portal.mjs.
- [Hợp đồng API](../contracts/PORTAL-API.md), [mẫu trực tiếp](../evidence/CODEX-T01/samples/README.md), [đối chiếu Markdown](../evidence/CODEX-M1/parity.md), [đối chiếu JSON](../evidence/CODEX-M1/parity.json).

## Kiểm tra đã chạy (lệnh + kết quả thật)

- Từ gốc worktree, node backend/src/test/resources/portal-fixtures/generate-oracle.cjs. Đã tạo chuẩn từ Worker Node cho 17 feed/mode và 10 chuyên mục trên fixture ngoại tuyến. Chụp nguồn bằng curl, cả 14 nguồn trả HTTP 200.
- Từ backend, mvnw.cmd -Dtest=OfficialNewsParserTest -Dportal.test.captures=target/codex-t01 test. Đối chiếu bộ đọc với 14 body tải đầy đủ, 30 ca đạt, 0 bỏ qua. Chi tiết tại [bằng chứng phần A](../evidence/CODEX-T01/verification.md).
- Từ backend, mvnw.cmd test với JDK 23, cờ -Dmaven.compiler.proc=full và DB thptphanvanhon_codex_test. Maven báo 283 ca tổng, 244 đạt, 39 bỏ qua theo điều kiện suite cũ, 0 failure, 0 error, BUILD SUCCESS. Có ca tích hợp PostgreSQL cho cập nhật URL trùng, dữ liệu riêng mỗi nguồn, giữ tin cũ khi lỗi, ẩn tin và khóa chống chạy chồng. Có ca đúng, sai, hết hạn, dùng lại và quá tần suất cho hỏi đáp.
- Từ backend, mvnw.cmd -Dmaven.test.skip=true package và java -jar target/codex-t01/backend-m1-live.jar. Bản thử Java mở ở 127.0.0.1:8180, Flyway áp dụng V24 trên DB riêng thptphanvanhon_codex, readiness 200.
- Từ gốc worktree, node tools/parity/portal.mjs với thư mục kết quả evidence/CODEX-M1. 35/35 ca trang chính, 1/1 ca cấu trúc tin thư viện, 8/8 ca bổ sung khớp. Các ca thêm có HEAD ảnh/PDF, 405 và POST hỏi đáp với body rỗng. PDF và JPEG GET khớp SHA-256. Tin tức có 42 bài, hai bài có photoSource từ host được duyệt. API tin thư viện có 35 bài, 8 bài trang chủ và 0 nguồn lỗi trong lần quan sát.
- git diff --cached --check qua trước khi commit. Worktree sạch sau commit cuối.

## Tiêu chí trong phiếu

- [x] Phần A–E hoàn thành. Các commit là 4b7a3d8, 4ea78c8, 7c2466f và 3259231.
- [x] Đối chiếu 35/35 ca portal và kiểm tra cấu trúc tin thư viện. Có parity.md và parity.json.
- [x] Maven test toàn bộ thành công với 283 ca tổng, 39 bỏ qua, 0 lỗi.
- [x] Báo cáo và bằng chứng trong kênh điều phối.

## Việc còn lại / rủi ro / câu hỏi

- Hai lượt đọc trang bài gốc xác nhận chữ ký trong URL tải PDF và urlgoc của bản xem trước đổi mỗi lượt. Công cụ so bỏ đúng phần ký đó và giữ host, tên tệp, urlpdf, trạng thái và SHA-256 của PDF. Thử thách so dạng UUID và phép tính. Với 405 text của Node, Spring có thêm header cache và chống suy đoán kiểu.
- Khi chuyển proxy trang chính, đặt app.public-base-url là origin công khai dùng cho POST hỏi đáp. Lần thử trực tiếp dùng origin 8180. Mức giới hạn mới là 10 lượt POST và 30 thử thách trong 600 giây trên mỗi địa chỉ.
- Bản thử cổng 8180 vẫn chạy để review. Liveness và readiness trả 200. Health tổng trả 503 do SMTP demo riêng cổng 1125 chưa chạy. API cổng thông tin điều phối được kiểm tra trực tiếp qua 8180.
