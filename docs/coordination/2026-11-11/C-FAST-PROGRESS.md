# Triển khai ưu tiên chức năng — 11/11/2026

Theo yêu cầu mới: dùng lại bằng chứng đã có, kiểm tra ngắn phần vừa sửa và build; không chạy lại full suite.

- T09:57 tài khoản tổng hợp,40 HS lớp DEMO-12A1 +1 HS lớp khác,2 chi đoàn; đủ nhân viên, GV khác môn/lớp/tổ và PH VERIFIED/PENDING/REJECTED. Seed chỉ chạy với profile demo + flag. Không đặt lại password/status/grants hoặc khôi phục link đã thu hồi. Tài khoản demo cũ được đổi email `.invalid` sang `.example.test`; có danh tính thật trùng tên nền thì bỏ seed. Có CSV500 riêng. Test seed R1 trước yêu cầu giảm test:8 pass; bản native đã seed thực tế.
- T10: email kích hoạt/reset có liên kết tới UI. Trang xác thực chờ người dùng bấm nút, bootstrap CSRF trước POST; tránh tự tiêu thụ token bởi effect/StrictMode. Luồng đăng ký→SMTP Mailpit thật→xác thực→login→reset→thu hồi phiên cũ→login mật khẩu mới đã đi qua HTTP thật.
- T16: lịch tuần/lọc lớp theo dữ liệu được cấp quyền, điều hướng tuần, bảng tiết desktop và thẻ ngày mobile; giữ danh sách/thêm/sửa/tệp của cả4 loại lịch. Đã mở qua Edge headless desktop/mobile. Lịch theo sự kiện có ngày cụ thể, không giả lập lịch lặp khi API chưa có.
- T30: thêm POST `/api/v1/ai/personal-tools`, allowlist GRADES/ATTENDANCE/SCHEDULE, tái sử dụng dịch vụ và quyền hiện tại; lịch suy ra lớp từ enrollment, không nhận lớp tùy ý. UI chọn học sinh theo danh sách server cho phép, học kỳ/ngày, có phân trang/lỗi/trống. Dữ liệu cá nhân ở Java, không gửi Python/RAG/LLM. Unit mới6 pass; HTTP thật cho cả3 công cụ và các trường hợp PH pending/con khác/admin kỹ thuật bị chặn. Chat nguồn/draft có sẵn vẫn phụ thuộc encoder/provider và nguồn được duyệt.
- Đã chuẩn bị dữ liệu demo qua API nghiệp vụ: cột Toán15 phút đã nhập đủ40 HS rồi công bố, cùng một lịch học tuần hiện tại. Đây là dữ liệu tổng hợp có nhãn DEMO.

Bằng chứng: `C-fast-backend-build.log` (package +6 test), `C-fast-frontend-build-final.log` (TypeScript + bundle), `C-fast-functional-smoke-R1.log`, `C-fast-browser-smoke-R1.log`, `C-fast-demo-data-final.log`. Full regression trước đợt thay đổi là174 Java/48 frontend/29 Python; không gán số này thành full run của source mới. Các log lần đầu thất bại vẫn giữ nguyên; đã sửa va chạm tên file Windows và wrapper kiểm tra, không che lỗi thành pass.

Demo đang chạy tại http://127.0.0.1:5173, Mailpit8025, PostgreSQL55432. Không mở AGY hoặc dùng CUA. AI trả phí vẫn tắt; nghiên cứu/corpus/benchmark chưa nghiệm thu. Toàn bộ mục tiêu40 ticket vẫn tiếp tục, chưa đánh dấu dự án hoàn tất.
