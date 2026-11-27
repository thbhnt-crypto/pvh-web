# Bản web native — mốc chốt chức năng 11/11/2026

Theo lựa chọn của người dùng: chốt bản web trước; dữ liệu và thực nghiệm nghiên cứu chờ người duyệt. Đây là bản chạy để sử dụng/demo và tiếp nhận lỗi thực tế, chưa phải biên bản nghiệm thu toàn bộ40 ticket.

## Mở và chạy

- Web: http://127.0.0.1:5173 ; hộp thư demo: http://127.0.0.1:8025 .
- `CHAY-WEB-DEMO.bat` chạy frontend/backend/Mailpit native; PostgreSQL17 trên55432 và tệp local. Không cần Docker hoặc Redis.
- Khi đang chạy, mở URL trên. Xem/dừng bằng `infra/scripts/native-demo.ps1 -Action Status` / `-Action Stop`. PostgreSQL được giữ lại.
- AI tìm tài liệu dùng model local. Chạy `-Action Start -SkipBuild -WithAI` sau khi dừng phiên thường; bước chuẩn bị model trong SETUP.md. LLM trả phí vẫn tắt.

Tài khoản tổng hợp: `admin / Admin@123456`, `principal / Principal@123`, `gv_chunhiem` hoặc `gv_bomon / Teacher@123`, `giao_vu`, `giam_thi`, `van_phong`, `thu_thu`, `doan_truong / Staff@123`, `student / Student@123`, `guardian / Guardian@123`. Toàn bộ danh sách và tài khoản kiểm tra chéo nằm trong SETUP.md. Dữ liệu mang nhãn DEMO; không phải hồ sơ/quy định chính thức.

## Những phần đã chốt trong đợt này

| Nhóm | Hành vi dùng được / sửa mới |
| --- | --- |
| Quản trị | Tạo phòng ban gửi đúng ID; chọn cán bộ và đối tượng phân quyền bằng tên; bỏ HEAD cập nhật leader; kiểm dữ liệu PATCH và chặn tự vô hiệu hóa; bảng báo lỗi API thay vì giả rỗng; ẩn nút ghi khi chỉ được đọc |
| Học vụ | Ngừng theo dõi bằng trạng thái enrollment, giữ hồ sơ và audit trước/sau; sĩ số STUDYING; CSV không đổi tệp/lớp giữa request; PH vẫn cần VERIFIED |
| Chuyên cần/điểm/lịch | Giữ thay đổi trong lúc lưu, giữ lý do nháp; cảnh báo xóa trắng điểm đã lưu vì API chưa hỗ trợ xóa; lịch tuần/lớp desktop/mobile |
| CMS | Tách thêm/sửa danh mục, giữ mã khi sửa; ẩn/hiện làm mới nội dung/media; nháp/gửi/duyệt độc lập/công bố vẫn dùng workflow hiện có |
| Thư viện | Xem lịch sử phiên bản và ghi chú biên tập; sửa ngày hết hạn; duyệt/giao sách chỉ khi tài liệu còn hiệu lực; trả/hủy không mất hạn trả đã lưu |
| Hồ sơ một cửa | Gửi/tiếp nhận/hoàn thành/tra mã bí mật qua API thật; UI lưu/copy mã và xử lý xung đột phiên bản bằng tải lại danh sách |
| Học tập/Quiz | Đợi tải tệp trước giao/nộp; đáp án lựa chọn theo nội dung và index đúng sau khi bỏ lựa chọn; giữ phòng theo tài khoản sau F5 |
| Đoàn/thi đua | Lọc năm học, chuyển/ngừng đoàn viên sau chuyển lớp; wizard bình xét kiểm đủ field; chống gửi lại cộng/trừ điểm bằng UUID và khóa actor, payload đổi trả409 |
| Báo cáo | KPI bài tập/đề xuất sửa điểm theo năm; trung bình môn làm tròn thống nhất với sổ điểm; giữ trạng thái thiếu dữ liệu |
| AI | Nhập HTML/PDF/DOCX đã duyệt bằng encoder cố định/vector384; tìm trích đoạn bằng Java→Python có nonce SQL, quyền lớp và thu hồi; chọn nguồn đã công bố theo tên; tra điểm/chuyên cần/lịch cá nhân qua Java độc lập LLM |
| Phục hồi | Backup DB+tệp+SHA256, restore vào DB `_test` và root mới; đã so toàn bộ row count/metadata/tệp, đăng nhập/tải tệp/điểm PH trên bản khôi phục |

## Kiểm tra vừa đủ đã thực hiện

- Frontend TypeScript + bundle: `C-resume-web-final-build.log` đạt. Lint đợt tích hợp trước thay picker cuối: exit0, còn warning effect/purity có sẵn và tương tự; bundle còn warning kích thước chunk.
- Java:29 ca hẹp thư viện/tổ chức/user/thi đua và5 ca AI đạt; package cuối đạt. Không chạy lại full regression. Các thay đổi HTTP1.1/public-search sau unit được kiểm qua HTTP thật.
- Python:8 ca extraction/health đạt trước bổ sung preload/nhả model; encoder thật384 chiều chạy offline đạt; readiness startup và ingestion/search thật đạt sau thay đổi cuối. Không gọi provider trả phí.
- HTTP thật: quản trị, thi đua đồng thời/retry, hồ sơ một cửa, CMS duyệt độc lập, thư viện mượn→duyệt→giao→trả, nguồn theo quyền và thu hồi.
- Backup: `D:/pvh-native/backup-20261111-resume`; clone `pvh_restore_20261111_test`, tệp `D:/pvh-native/restore-20261111-uploads`. Dump/chép/so DB+tệp khoảng2,08giây; ứng dụng clone khởi động và các workflow đã đạt. Không ghi đè DB/root hiện hành. Snapshot được lấy trước khi thêm các nguồn AI DEMO mới.

Bằng chứng đầy đủ: `docs/coordination/2026-11-11/C-WEB-RC.md`. Các log lần lỗi wrapper và lỗi tích hợp được giữ; không ghép thành một full run xanh.

## Các mục để lại theo phạm vi đã chọn

- 1.200+120 câu ở `data/research-candidates-v1/` là bản nháp,0 câu được duyệt. Không huấn luyện/công bố F1 từ bộ này.
- RAG240, corpus nghiệp vụ thật, chấm chất lượng,21 lần nghiên cứu, checkpoint/release nghiên cứu và video/báo cáo thực nghiệm chưa nghiệm thu.
- LLM hỏi đáp/tóm tắt/soạn nháp cần provider được cấu hình và cho phép riêng. Tìm trích đoạn local và tra cứu học tập cá nhân đã dùng được.
- Theo yêu cầu kiểm tra ngắn: chưa chạy lại full regression, CSV500/Quiz40, tải50 người/5 AI, toàn bộ đa vai trò/mobile sau đợt cuối, CI remote và bản cài từ thư mục sạch. Giữ các gate này mở; không gọi bản web là100% nghiệm thu.
- Bộ chọn nguồn AI có **Tải thêm nguồn**,100 bản mỗi trang; có thể tìm theo tên trong các trang đã tải.

## Gói source và bổ sung cuối

Gói source native tại `D:/pvh-handoff-20261111/web-rc-20261111/pvh-web-source.zip`; manifest ở cùng thư mục. Gói không chứa cấu hình bí mật, DB/tệp upload, dependencies/cache hoặc trọng số model. Chạy `infra/scripts/package-web-source.py --output <thư-mục-mới-ngoài-project>` để tạo bản mới, có SHA256 từng tệp và kiểm khớp workspace.

Đã khóa thao tác ghi/đóng modal khi đang tải tệp hoặc lưu để phản hồi cũ không gắn tệp vào biểu mẫu mới; áp dụng CMS, thư viện, giáo án, đơn phép và bài tập. Build mới: `C-web-polish-build.log` đạt. Kiểm tra UI hẹp bằng Edge headless: `C-web-polish-ui.log` đạt ca thư viện rồi dừng do locator CMS; `C-web-polish-ui-R1.log` đạt CMS và phân trang nguồn. Upload được giữ rồi hủy có chủ đích; phân trang dùng fixture UI, không phải một lần full E2E hoặc chứng minh101 tài liệu nghiệp vụ thật. Không phát sinh bản ghi biên tập từ các ca này.

## Kịch bản demo ngắn

1. Khách mở trang chủ/tin/thư viện và Trợ lý AI → Tìm trong tài liệu.
2. Khách gửi góp ý, lưu mã bí mật; Văn phòng tiếp nhận/phản hồi; tra lại bằng mã.
3. Admin tạo đơn vị, chọn nhân sự và gán phạm vi theo tên.
4. Giáo vụ xem lớp/học sinh/liên kết PH; thao tác trạng thái và audit.
5. GVCN ghi chuyên cần, xử lý đơn; GV môn nhập/công bố điểm.
6. PH đã xác minh mở Tra cứu học tập cá nhân và xem điểm8,5 DEMO/lịch.
7. GV giao bài, HS nộp; mở Quiz và quay lại phòng sau F5.
8. Người biên tập gửi bài; BGH duyệt; kiểm tra công khai và ẩn danh mục.
9. Thủ thư quản lý tài liệu, mượn/giao/trả và hạn trả; BGH chọn nguồn đưa vào kho AI.
10. Đoàn trường xem thi đua/bảng vàng; mở báo cáo và nhật ký; giới thiệu cách backup/restore native.
