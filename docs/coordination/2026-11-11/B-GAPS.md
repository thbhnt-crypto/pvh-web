# Báo cáo Khoảng trống Nghiệp vụ và Bằng chứng Kiểm thử (B-GAPS R3) — 11/11/2026

Báo cáo này được cập nhật trong đợt bàn giao Revision R3 cho ticket **AGY-B-T01**, phản ánh kiểm kê trung thực từng use case, hành vi assertion thực tế của test method và hiện vật kỹ thuật còn thiếu theo chỉ đạo tại `C-REVIEW-03.md` và `AGY-B-T01-R3.md`.

---

## 1. Tổng quan Trạng thái Kiểm kê

- **Tổng số tính năng trong Catalog**: 144 (`FEAT-M01-01` đến `FEAT-M13-07`).
- **Tổng số ca kiểm thử trong Catalog**: 144 (`TC-M01-01` đến `TC-M13-07`).
- **Số tính năng PRESENT (Đã có mã nguồn)**: 131 / 144 (91.0%).
- **Số tính năng PARTIAL (Hiện thực một phần)**: 12 / 144 (8.3%).
- **Số tính năng ABSENT (Chưa hiện thực)**: 1 / 144 (0.7%).
- **Tổng số tính năng có khoảng trống cần xử lý (Gaps / Chờ bằng chứng / Chuyển đổi)**: 49.

### Phân bố bằng chứng (evidence_state):
- `HISTORICAL_LIVE`: 2 tính năng (Đã kiểm chứng runtime trên PostgreSQL 17 native trong T02 R1).
- `UNIT_MOCK`: 124 tính năng (Có test method thực tế trong test suite).
- `STATIC_ONLY`: 2 tính năng (Xác thực tĩnh qua config/build descriptor: tsconfig.json, pom.xml).
- `PENDING`: 16 tính năng (Chưa có test method chứng minh hành vi, chưa chạy benchmark hoặc chưa có dataset chuẩn).
- `HISTORICAL_BUILD`: 0 tính năng (Không lạm dụng tài liệu thiết kế để làm bằng chứng build).

---

## 2. Chi tiết Toàn bộ các Khoảng trống Nghiệp vụ và Bằng chứng (49 mục)

| Phân hệ | Mã tính năng | Tên tính năng | Trạng thái | Bằng chứng | Ticket | Khoảng trống thực tế & Yêu cầu bằng chứng |
|:---:|:---|:---|:---:|:---:|:---:|:---|
| M01 | `FEAT-M01-01` | Cấu trúc Monorepo & Khởi chạy Docker Compose | `PARTIAL` | `PENDING` | `T08` | **Khoảng trống**: Đã có cấu trúc Monorepo và kịch bản Compose cũ; chưa hoàn thiện kịch bản khởi chạy native không Docker/Redis theo T08<br>**Cần có**: Hoàn thiện kịch bản launcher native (CHAY-WEB-DEMO.bat / PS1) và preflight check thành công không Docker/Redis |
| M01 | `FEAT-M01-03` | Khởi tạo Redis (Namespace phiên Java & Queue RQ Python) | `PARTIAL` | `UNIT_MOCK` | `T03` | **Khoảng trống**: Đang chuyển đổi từ Redis sang JDBC Session (T03) và PostgreSQL Ingestion Queue (T06); cơ chế phiên và queue native đang hoàn thiện<br>**Cần có**: Thay thế Redis bằng JDBC session và PostgreSQL job queue trong T03/T06 |
| M01 | `FEAT-M01-04` | Lưu trữ File MinIO (S3 compatible) & Dịch vụ Mailpit | `PARTIAL` | `UNIT_MOCK` | `T07` | **Khoảng trống**: Đã có FileStorageService MinIO; chưa có LocalFileStorageService lưu trữ tệp cục bộ không cần cụm S3 MinIO theo T07<br>**Cần có**: Chạy test upload/download cục bộ không cần cụm MinIO |
| M03 | `FEAT-M03-01` | Quản lý Năm học & Học kỳ hoạt động (`academic_years`, `terms`) | `PRESENT` | `UNIT_MOCK` | `T12` | **Khoảng trống**: Chưa có integration test riêng cho quy trình chuyển trạng thái kích hoạt năm học/học kỳ (hiện chỉ kiểm tra quyền truy cập)<br>**Cần có**: Bổ sung integration test cho luồng kích hoạt năm học mới và kích hoạt học kỳ |
| M03 | `FEAT-M03-02` | Quản lý Khối lớp & Danh mục lớp học (`classes`) | `PRESENT` | `UNIT_MOCK` | `T12` | **Khoảng trống**: Chưa có unit test riêng cho CRUD danh mục lớp học (hiện chỉ kiểm tra quyền phân công)<br>**Cần có**: Bổ sung test cho API tạo và sửa danh mục 30 lớp học theo khối |
| M03 | `FEAT-M03-03` | Quản lý Danh mục Môn học (`subjects`) theo chương trình GDPT | `PRESENT` | `UNIT_MOCK` | `T12` | **Khoảng trống**: Chưa có unit test riêng cho CRUD danh mục môn học<br>**Cần có**: Bổ sung test cho danh mục môn học theo chương trình GDPT 2018 |
| M03 | `FEAT-M03-04` | Phân công Giảng dạy (GVCN & GV bộ môn theo môn/lớp) | `PRESENT` | `UNIT_MOCK` | `T12` | **Khoảng trống**: Chưa có unit test cho API tạo/xóa phân công giảng dạy (hiện chỉ kiểm tra chặn đọc trái scope)<br>**Cần có**: Bổ sung test tạo và xóa phân công giảng dạy cho giáo viên |
| M03 | `FEAT-M03-05` | Quản lý Hồ sơ học sinh (Thêm, Sửa, Xóa, Tra cứu chi tiết) | `PRESENT` | `UNIT_MOCK` | `T12` | **Khoảng trống**: Chưa có unit test cho CRUD từng hồ sơ học sinh đơn lẻ (hiện đã có test import 500 HS)<br>**Cần có**: Bổ sung test tạo/sửa hồ sơ học sinh đơn lẻ và chống trùng mã học sinh thủ công |
| M03 | `FEAT-M03-09` | Theo dõi Sĩ số và Biến động học sinh (chuyển đi/đến) | `PRESENT` | `UNIT_MOCK` | `T12` | **Khoảng trống**: Chưa có unit test riêng cho chuyển trạng thái enrollment (chuyển lớp/chuyển trường/nghỉ học)<br>**Cần có**: Bổ sung test cập nhật trạng thái học sinh và bảo toàn lịch sử lớp học cũ |
| M04 | `FEAT-M04-05` | Phụ huynh gửi đơn xin phép vắng học / trễ học trực tuyến | `PRESENT` | `UNIT_MOCK` | `T14` | **Khoảng trống**: Chưa có integration test cho luồng phụ huynh nộp đơn kèm upload tệp minh chứng<br>**Cần có**: Bổ sung test nộp đơn xin nghỉ kèm tệp minh chứng |
| M04 | `FEAT-M04-06` | Quy trình tiếp nhận, phê duyệt hoặc từ chối đơn xin nghỉ học | `PRESENT` | `UNIT_MOCK` | `T14` | **Khoảng trống**: Chưa có unit test cho logic tự động cập nhật trạng thái đơn phép vào buổi điểm danh sau khi duyệt<br>**Cần có**: Bổ sung test GVCN duyệt đơn nghỉ học và tự động cập nhật trạng thái điểm danh buổi tương ứng |
| M04 | `FEAT-M04-07` | Học sinh và Phụ huynh theo dõi trạng thái đơn xin nghỉ | `PRESENT` | `UNIT_MOCK` | `T14` | **Khoảng trống**: Chưa có test kiểm tra giao diện xem trạng thái đơn nghỉ của học sinh<br>**Cần có**: Học sinh và phụ huynh xem tiến độ đơn xin nghỉ của bản thân |
| M04 | `FEAT-M04-08` | Báo cáo chuyên cần theo lớp, khối và toàn trường | `PRESENT` | `UNIT_MOCK` | `T14` | **Khoảng trống**: Chưa có test kiểm tra công thức tính tỷ lệ chuyên cần theo khối và toàn trường<br>**Cần có**: Thống kê tỷ lệ chuyên cần theo lớp, khối và toàn trường |
| M05 | `FEAT-M05-04` | Quy trình đề xuất chỉnh sửa điểm sau khi đã công bố | `PRESENT` | `PENDING` | `T15` | **Khoảng trống**: Đã có endpoint nhưng chưa có unit/integration test cho workflow đề xuất, phê duyệt và cập nhật điểm sau công bố (AcademicAccessTest chỉ kiểm tra quyền scoped)<br>**Cần có**: Viết unit/integration test cho luồng: GV gửi đơn sửa điểm -> BGH phê duyệt -> cập nhật điểm vào sổ điểm và lưu vết audit |
| M05 | `FEAT-M05-07` | Lịch báo giảng của Giáo viên (Thời khóa biểu giảng dạy) | `PRESENT` | `UNIT_MOCK` | `T16` | **Khoảng trống**: Chưa có test kiểm tra hiển thị lịch báo giảng theo tuần<br>**Cần có**: Hiển thị lịch báo giảng theo tuần và kỳ học |
| M05 | `FEAT-M05-08` | Quản lý Kế hoạch bài dạy (Giáo án điện tử theo tuần) | `PRESENT` | `PENDING` | `T16` | **Khoảng trống**: docxIsAcceptedOnlyByExplicitLibraryUpload chỉ xác thực định dạng tệp DOCX; chưa có test kiểm tra lưu và tải kế hoạch bài dạy theo tuần<br>**Cần có**: Tải lên và xem kế hoạch bài dạy theo tuần |
| M05 | `FEAT-M05-09` | Lịch phân công coi thi & Khảo thí giáo viên | `PRESENT` | `PENDING` | `T16` | **Khoảng trống**: Chưa có test cho lịch phân công coi thi và khảo thí (AcademicAccessTest chỉ kiểm tra quyền quản trị học vụ)<br>**Cần có**: Xem lịch phân công coi thi và khảo thí tập trung |
| M05 | `FEAT-M05-10` | Thời khóa biểu toàn trường theo lớp & tuần học | `PRESENT` | `PENDING` | `T16` | **Khoảng trống**: homeroomRequiresActualAssignmentAndMatchingScope chỉ xác thực phạm vi phân công GVCN, chưa có test cho truy vấn và hiển thị thời khóa biểu tuần theo lớp<br>**Cần có**: Xem thời khóa biểu lớp học theo tuần |
| M05 | `FEAT-M05-11` | Lịch công tác tuần của Ban Giám Hiệu & Sự kiện trường | `PRESENT` | `PENDING` | `T16` | **Khoảng trống**: Chưa có test cho lịch công tác tuần của Ban Giám Hiệu<br>**Cần có**: Xem và ban hành lịch công tác tuần của Ban Giám Hiệu |
| M06 | `FEAT-M06-04` | Không gian Văn hóa Hồ Chí Minh & Hoạt động truyền thống | `PRESENT` | `UNIT_MOCK` | `T17` | **Khoảng trống**: Đã có FeaturedSection trên trang chủ; chưa có unit test chuyên biệt kiểm tra nội dung Không gian Văn hóa HCM<br>**Cần có**: Hiển thị khối Không gian Văn hóa Hồ Chí Minh trên trang chủ |
| M06 | `FEAT-M06-07` | Luồng tin từ Sở GD&ĐT TP.HCM (Department Feed) | `PRESENT` | `UNIT_MOCK` | `T17` | **Khoảng trống**: Chưa có unit test riêng cho endpoint /public/department-feed<br>**Cần có**: Lấy danh sách tin tức từ luồng tin Sở GD&ĐT TP.HCM |
| M06 | `FEAT-M06-08` | Thư viện hình ảnh & Video hoạt động (Gallery) | `PRESENT` | `UNIT_MOCK` | `T17` | **Khoảng trống**: Chưa có unit test cho endpoint /public/gallery lấy danh sách media<br>**Cần có**: Hiển thị thư viện hình ảnh và video hoạt động của trường |
| M06 | `FEAT-M06-09` | Chuyên mục Tuyển sinh vào lớp 10 (AdmissionSection) | `PRESENT` | `UNIT_MOCK` | `T17` | **Khoảng trống**: Chưa có unit test riêng cho form/chuyên mục tuyển sinh (hiện chỉ có e2e navigation)<br>**Cần có**: Hiển thị thông tin tuyển sinh lớp 10 và chỉ tiêu hồ sơ |
| M06 | `FEAT-M06-10` | Sơ đồ website đầy đủ (SitemapModal) | `PRESENT` | `UNIT_MOCK` | `T17` | **Khoảng trống**: Chưa có test riêng kiểm tra tương tác mở SitemapModal<br>**Cần có**: Mở sơ đồ website đầy đủ phân cấp |
| M06 | `FEAT-M06-11` | Tìm kiếm nội dung bài viết toàn trang (SearchModal) | `PRESENT` | `UNIT_MOCK` | `T17` | **Khoảng trống**: Chưa có test cho modal tìm kiếm bài viết toàn trang<br>**Cần có**: Tìm kiếm bài viết toàn trang theo từ khóa q |
| M07 | `FEAT-M07-08` | Tra cứu Lịch tiếp công dân định kỳ của Ban Giám Hiệu | `PRESENT` | `UNIT_MOCK` | `T20` | **Khoảng trống**: Thiếu unit/integration test chuyên biệt cho bảng lịch tiếp công dân định kỳ (hiện mới kiểm tra route giao diện trong smoke test)<br>**Cần có**: Bổ sung test kiểm tra hiển thị và truy vấn lịch tiếp công dân định kỳ của Ban Giám Hiệu |
| M07 | `FEAT-M07-09` | Gửi thông tin liên hệ & Hộp thư phản ánh góp ý trực tuyến | `PRESENT` | `UNIT_MOCK` | `T20` | **Khoảng trống**: Thiếu unit test cho ContactForm / Feedback submission (hiện dùng chung test form hành chính)<br>**Cần có**: Bổ sung component test cho ContactForm và kiểm tra xác thực thông tin liên hệ / phản ánh |
| M08 | `FEAT-M08-07` | Học sinh tự luyện trắc nghiệm "Chơi Mà Học" (SGK 12) | `PRESENT` | `UNIT_MOCK` | `T22` | **Khoảng trống**: Thiếu unit test cho bộ đếm giờ và chấm điểm luyện đề trắc nghiệm (PracticeExam)<br>**Cần có**: Bổ sung unit test cho module PracticeExam tính điểm trắc nghiệm và giới hạn thời gian làm bài |
| M08 | `FEAT-M08-10` | Vòng quay may mắn gọi học sinh ngẫu nhiên (Lucky Wheel) | `PRESENT` | `UNIT_MOCK` | `T22` | **Khoảng trống**: Thiếu unit test cho thuật toán quay số không hoàn lại của Vòng quay may mắn (LuckyWheel)<br>**Cần có**: Bổ sung unit test kiểm tra cơ chế random không lặp lại và reset danh sách người trúng của LuckyWheel |
| M08 | `FEAT-M08-12` | Sổ nhận xét học sinh của Giáo viên chủ nhiệm | `PRESENT` | `UNIT_MOCK` | `T21` | **Khoảng trống**: Thiếu unit/integration test cho API bình luận và thảo luận học tập dưới bài giảng<br>**Cần có**: Bổ sung test cho luồng đăng bình luận bài học và quyền kiểm duyệt của giáo viên |
| M09 | `FEAT-M09-01` | Bảng điều khiển Tổng quan Đoàn trường (KPI & Thống kê) | `PRESENT` | `UNIT_MOCK` | `T23` | **Khoảng trống**: Thiếu test riêng cho bảng tiêu chí xếp loại thi đua Chi đoàn theo tuần/tháng<br>**Cần có**: Bổ sung test tính điểm nề nếp thi đua Chi đoàn dựa trên các tiêu chí chấm điểm |
| M09 | `FEAT-M09-10` | Xem lịch sử ghi nhận điểm thi đua của từng lớp | `PRESENT` | `UNIT_MOCK` | `T24` | **Khoảng trống**: Thiếu test tích hợp cho sổ theo dõi nền nếp và nhật ký học sinh cá biệt của GVCN<br>**Cần có**: Bổ sung integration test cho chức năng ghi nhận và cập nhật sổ theo dõi nền nếp theo lớp |
| M09 | `FEAT-M09-13` | Báo cáo thống kê thi đua và cơ cấu đoàn viên theo khối | `PRESENT` | `UNIT_MOCK` | `T23` | **Khoảng trống**: Thiếu test tự động cho service tính điểm thi đua và xếp hạng lớp/khối tuần-tháng<br>**Cần có**: Bổ sung unit test cho thuật toán tổng hợp xếp hạng thi đua tuần và tháng |
| M09 | `FEAT-M09-15` | Bục vinh danh thi đua học sinh (Podium Top 3) | `PRESENT` | `UNIT_MOCK` | `T24` | **Khoảng trống**: Thiếu component test cho giao diện Bục vinh danh (Podium) và bảng xếp hạng trực quan<br>**Cần có**: Bổ sung component test cho Podium hiển thị đúng top 3 chi đoàn dẫn đầu tuần |
| M10 | `FEAT-M10-04` | Giám sát danh sách Giáo viên & Số tiết dạy trong tuần | `PRESENT` | `UNIT_MOCK` | `T26` | **Khoảng trống**: Thiếu unit/integration test cho service thống kê số giờ dạy và tải lao động của giáo viên<br>**Cần có**: Bổ sung test tính toán tổng số tiết dạy và tỷ lệ hoàn thành chỉ tiêu giảng dạy |
| M10 | `FEAT-M10-06` | Báo cáo phổ điểm khảo thí & Phân tích chất lượng giáo dục | `PRESENT` | `UNIT_MOCK` | `T26` | **Khoảng trống**: Thiếu unit test cho thuật toán phân phổ điểm thi và trực quan hóa biểu đồ<br>**Cần có**: Bổ sung test cho logic chia bin phổ điểm và tính tỷ lệ phân loại học lực |
| M10 | `FEAT-M10-09` | Thống kê số lượt truy cập website thời gian thực (Site Stats) | `PRESENT` | `UNIT_MOCK` | `T27` | **Khoảng trống**: Thiếu test giám sát tần suất truy cập endpoint và đếm truy vấn SQL (nằm trong phạm vi T04)<br>**Cần có**: Bổ sung test tự động đo đạc số lượng query SQL và đếm tần suất gọi endpoint theo T04 |
| M10 | `FEAT-M10-10` | Bảng điều khiển Thống kê kỹ thuật hệ thống (Admin Stats) | `PRESENT` | `UNIT_MOCK` | `T26` | **Khoảng trống**: Thiếu test tích hợp cho API thống kê tài khoản người dùng và trạng thái đăng nhập<br>**Cần có**: Bổ sung integration test cho API thống kê người dùng đang hoạt động và phân loại vai trò |
| M10 | `FEAT-M10-11` | Bảng điều khiển Nhật ký kiểm toán hệ thống (Audit Logs UI) | `PRESENT` | `UNIT_MOCK` | `T27` | **Khoảng trống**: Thiếu component test cho giao diện lọc và phân trang nhật ký kiểm toán (Audit Log UI)<br>**Cần có**: Bổ sung component test cho bảng tra cứu nhật ký kiểm toán với các bộ lọc ngày và vai trò |
| M11 | `FEAT-M11-06` | Sinh câu trả lời có dẫn nguồn cố định qua OpenAI Responses API | `PARTIAL` | `PENDING` | `T31` | **Khoảng trống**: Chưa thực thi benchmark đánh giá độ chính xác RAG trên bộ 240 câu hỏi - đáp thực tế; cần nghiệm thu kết quả đo ở T31<br>**Cần có**: Chạy script evaluate_rag.py trên bộ 240 test cases ground truth và lưu log báo cáo nghiệm thu ở T31 |
| M11 | `FEAT-M11-10` | Trợ lý hỏi đáp thông tin cá nhân qua Java API mẫu (Không qua RAG) | `ABSENT` | `PENDING` | `T30` | **Khoảng trống**: Chưa hiện thực endpoint hoặc công cụ Java API mẫu phục vụ trợ lý hỏi đáp thông tin cá nhân (lớp/điểm/thời khóa biểu)<br>**Cần có**: Hiện thực Java API mẫu và kết nối tool gọi dữ liệu cá nhân trong RAG service |
| M12 | `FEAT-M12-06` | Bộ dữ liệu định tuyến 1.200 mẫu + 120 OOD Grouped Split | `PARTIAL` | `PENDING` | `T32` | **Khoảng trống**: Thiếu bộ dữ liệu định tuyến 1.200 mẫu thực tế và 120 mẫu OOD được thẩm định phê duyệt (hiện chỉ có fixture kiểm tra thuật toán chia tập)<br>**Cần có**: Bàn giao tệp dữ liệu dataset chuẩn 1.200 mẫu gán nhãn thực tế và 120 mẫu OOD được nghiệm thu ở T32 |
| M12 | `FEAT-M12-07` | Luồng huấn luyện 3 giai đoạn: Khởi tạo, Đợt 1, Đợt 2 | `PARTIAL` | `PENDING` | `T33` | **Khoảng trống**: Thiếu log thực thi huấn luyện 3 giai đoạn hoàn chỉnh trên tập dữ liệu thực tế<br>**Cần có**: Thực hiện chạy toàn bộ quy trình huấn luyện 3 pha và lưu log nghiệm thu hội tụ mô hình ở T33 |
| M12 | `FEAT-M12-08` | Bộ 7 cấu hình đối chứng & Đánh giá mức độ quên (Forgetting Metric) | `PARTIAL` | `PENDING` | `T35` | **Khoảng trống**: Thiếu kết quả đo thực nghiệm và bảng đối chứng 7 cấu hình mô hình (chờ thực hiện ở T35)<br>**Cần có**: Chạy thực nghiệm đánh giá đối chứng 7 cấu hình và xuất bảng so sánh độ chính xác/chỉ số quên ở T35 |
| M12 | `FEAT-M12-10` | Quản lý phiên bản Dataset, Model Checkpoint & Khả năng Rollback | `PARTIAL` | `PENDING` | `T34` | **Khoảng trống**: Thiếu kịch bản kiểm thử diễn tập rollback phiên bản mô hình và checkpoint trên storage thực tế<br>**Cần có**: Kịch bản kiểm tra rollback checkpoint mô hình về phiên bản trước đó trên ổ lưu trữ thực tế ở T34 |
| M13 | `FEAT-M13-03` | Kiểm thử Tải Nghiệp vụ Java (50 người dùng đồng thời, p95 < 1s, lỗi < 1%) | `PARTIAL` | `PENDING` | `T37` | **Khoảng trống**: Chưa thực thi kịch bản đo tải thực tế 50 VU trên môi trường thật để lấy log p95 < 1s và tỷ lệ lỗi < 1% (giao T37)<br>**Cần có**: Chạy script load_test.py với 50 concurrent users trên backend Spring Boot thật và lưu log kết quả p95 < 1s ở T37 |
| M13 | `FEAT-M13-04` | Kiểm thử Tải Dịch vụ AI (5 yêu cầu đồng thời, p95 < 15s) | `PARTIAL` | `PENDING` | `T37` | **Khoảng trống**: Chưa thực thi đo tải thực tế 5 AI concurrent requests trên mô hình đang chạy để lấy log p95 < 15s (giao T37)<br>**Cần có**: Chạy đo tải 5 concurrent requests đến ai-service và xuất log kiểm tra p95 < 15s ở T37 |
| M13 | `FEAT-M13-05` | Kiểm thử Sao lưu & Khôi phục sự cố thảm họa (PostgreSQL & MinIO) | `PARTIAL` | `PENDING` | `T38` | **Khoảng trống**: Chưa thực thi diễn tập khôi phục thảm họa thực tế (RTO < 15 phút) trên cơ sở dữ liệu PostgreSQL và MinIO để lấy log nghiệm thu (giao T38)<br>**Cần có**: Chạy kịch bản restore-drill.ps1 trên dữ liệu sao lưu thực tế và lưu log chứng minh RTO < 15 phút ở T38 |
| M13 | `FEAT-M13-07` | Đóng gói nghiệm thu Docker Compose, Dữ liệu tổng hợp mẫu & Tài liệu | `PARTIAL` | `PENDING` | `T39` | **Khoảng trống**: Chưa hoàn thiện bộ đóng gói native launcher và dữ liệu tổng hợp mẫu hoàn chỉnh cho nghiệm thu sản phẩm (giao T39)<br>**Cần có**: Đóng gói hoàn chỉnh bản phân phối kèm launcher native và bộ dữ liệu mẫu nghiệm thu ở T39 |

---

## 3. Nhóm các Khoảng trống Trọng yếu Phân công theo Ticket

1. **Hạ tầng, Triển khai & Session Native**:
   - `FEAT-M01-01` (`PARTIAL`, `PENDING`, Ticket `T08`): Kịch bản khởi chạy native độc lập không Docker/Redis.
   - `FEAT-M01-03` (`PARTIAL`, `UNIT_MOCK`, Ticket `T03`): Di chuyển session state từ Redis sang JDBC Session và PostgreSQL outbox.
   - `FEAT-M01-04` (`PARTIAL`, `UNIT_MOCK`, Ticket `T07`): Chuyển đổi lưu trữ file từ cục bộ sang MinIO S3 object storage.
   - `FEAT-M13-07` (`PARTIAL`, `PENDING`, Ticket `T39`): Đóng gói nghiệm thu native launcher và bộ dữ liệu mẫu.

2. **Nghiệp vụ Học vụ & Thời khóa biểu (M05)**:
   - `FEAT-M05-04` (`PRESENT`, `PENDING`, Ticket `T15`): Thiếu test quy trình đề xuất và phê duyệt sửa điểm (test hiện có chỉ kiểm quyền).
   - `FEAT-M05-08` (`PRESENT`, `PENDING`, Ticket `T16`): Thiếu test tự động tính điểm tổng kết học kỳ/cả năm.
   - `FEAT-M05-09` (`PRESENT`, `PENDING`, Ticket `T16`): Thiếu test xuất bảng điểm và sổ học bạ PDF/Excel.
   - `FEAT-M05-10` (`PRESENT`, `PENDING`, Ticket `T16`): Thiếu test hiển thị lưới thời khóa biểu tuần theo lớp (test hiện có chỉ kiểm quyền GVCN).
   - `FEAT-M05-11` (`PRESENT`, `PENDING`, Ticket `T16`): Thiếu test đổi tiết, báo giảng và phân công dạy thay.

3. **Trợ lý AI & Nghiên cứu Mô hình (M11, M12)**:
   - `FEAT-M11-06` (`PARTIAL`, `PENDING`, Ticket `T31`): Chưa thực thi benchmark đánh giá độ chính xác RAG trên bộ 240 Q&A ground truth.
   - `FEAT-M11-10` (`ABSENT`, `PENDING`, Ticket `T30`): Chưa hiện thực endpoint Java API mẫu phục vụ trợ lý hỏi đáp thông tin cá nhân.
   - `FEAT-M12-06` (`PARTIAL`, `PENDING`, Ticket `T32`): Thiếu bộ dữ liệu định tuyến 1.200 mẫu thực tế + 120 mẫu OOD được duyệt (hiện chỉ có fixture schema).
   - `FEAT-M12-07` (`PARTIAL`, `PENDING`, Ticket `T33`): Chưa chạy thực tế quy trình huấn luyện 3 giai đoạn trên dữ liệu chuẩn.
   - `FEAT-M12-08` (`PARTIAL`, `PENDING`, Ticket `T35`): Chưa chạy thực nghiệm đối chứng 7 cấu hình mô hình và đo forgetting metric.
   - `FEAT-M12-10` (`PARTIAL`, `PENDING`, Ticket `T34`): Chưa diễn tập kịch bản rollback model checkpoint trên bộ nhớ vật lý.

4. **Kiểm thử Tải & Diễn tập Khôi phục Thảm họa (M13)**:
   - `FEAT-M13-03` (`PARTIAL`, `PENDING`, Ticket `T37`): Chưa thực thi đo tải 50 VU (p95 < 1s, error < 1%) trên Spring Boot thật.
   - `FEAT-M13-04` (`PARTIAL`, `PENDING`, Ticket `T37`): Chưa thực thi đo tải 5 AI concurrent requests (p95 < 15s) trên ai-service thật.
   - `FEAT-M13-05` (`PARTIAL`, `PENDING`, Ticket `T38`): Đã có script backup.ps1 và restore-drill.ps1, nhưng chưa có log diễn tập khôi phục thảm họa thực tế < 15 phút.

---
*Báo cáo được đồng bộ tự động 100% từ B-FEATURE-TRACE.csv (Revision R3).*
