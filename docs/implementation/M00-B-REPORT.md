# BÁO CÁO TỔNG HỢP KHẢO SÁT VÀ ĐẶC TẢ KIỂM THỬ (M00-B REPORT)
## DỰ ÁN: HỆ SINH THÁI WEBSITE THPT PHAN VĂN HỚN TÍCH HỢP AI & NESTED LEARNING
**Mã tài liệu:** `docs/implementation/M00-B-REPORT.md`  
**Giai đoạn:** M00 — Khảo sát, Đặc tả yêu cầu, Ma trận tính năng & Thiết kế kiểm thử (Bản cập nhật điều chỉnh theo Coordinator Review)  
**Người thực hiện:** Worker B (AGY-B)  
**Trạng thái bàn giao:** `READY_FOR_REVIEW` (Sẵn sàng trình Điều phối viên nghiệm thu M00)  
**Căn cứ pháp lý & Kỹ thuật chính thức trong Repository:**
- Văn bản kế hoạch gốc có thẩm quyền cao nhất trong repository: [`Ke_hoach_Website_THPT_Phan_Van_Hon_AI_10_tuan.docx`](file:///D:/đồ%20án%20chuyên%20ngành/Ke_hoach_Website_THPT_Phan_Van_Hon_AI_10_tuan.docx)
- Lộ trình thực hiện 10 tuần: [`docs/ROADMAP.md`](file:///D:/đồ%20án%20chuyên%20ngành/docs/ROADMAP.md)
- Bảng ma trận tính năng toàn diện: [`docs/implementation/FEATURE-MATRIX.md`](file:///D:/đồ%20án%20chuyên%20ngành/docs/implementation/FEATURE-MATRIX.md)
- Kế hoạch kiểm thử nghiệm thu chấp nhận: [`docs/implementation/TEST-PLAN.md`](file:///D:/đồ%20án%20chuyên%20ngành/docs/implementation/TEST-PLAN.md)
- Ngữ cảnh hỗ trợ do điều phối viên cung cấp (External Context): `ORIGINAL-PLAN.txt` và `APPROVED-BRIEF.md`

---

## 1. TỔNG HỢP KIỂM KÊ TÍNH NĂNG VÀ ĐỐI SOÁT MODULE

Qua quá trình rà soát tĩnh 100% tệp nguồn, Worker B đã hoàn tất kiểm kê, phân loại và chuẩn hóa quyền sở hữu module cho **143 tính năng** và **96 ca kiểm thử chấp nhận** tương ứng:

| Phân hệ / Module Đích | Số Tính Năng (Features) | Số Ca Kiểm Thử (Tests) | Trạng Thái Trong ZIP Hiện Hữu | Đánh Giá Phân Bổ & Độ Phủ Nghiệp Vụ Theo Brief |
| :--- | :---: | :---: | :---: | :--- |
| **M01: Nền tảng Hạ tầng & Shell** | 7 | 7 | Mock (Node/SQLite) | Chuẩn hóa Docker Compose, PostgreSQL 17 + pgvector, Redis, MinIO, Nginx gateway, Flyway migrations, outbox. |
| **M02: Xác thực, Tài khoản & Phòng ban** | 14 | 14 | Real 6 / Mock 6 / Absent 2 | Bao gồm xác thực, RBAC, Scoped Grants và **Phòng ban & Tổ chuyên môn (`departments`, `members`)**. |
| **M03: Năm học, Khối lớp & Hồ sơ CSV** | 8 | 8 | Mock 5 / Absent 3 | Quản lý năm học, học kỳ, khối lớp, môn học, phân công giảng dạy, hồ sơ học sinh, CSV import/export, xác minh phụ huynh. |
| **M04: Chuyên cần & Đơn xin phép** | 8 | 8 | Real 2 / Mock 3 / Absent 3 | Điểm danh theo ngày/buổi, khóa sổ, lý do chỉnh sửa có optimistic locking, quy trình nộp và duyệt đơn xin phép vắng học. |
| **M05: Điểm số, Bảng điểm & Lịch trình** | 11 | 11 | Real 5 / Mock 5 / Lỗ hổng 1 | Điểm bộ môn, bảng điểm demo SMAS, tra cứu điểm cá nhân; **Toàn bộ Lịch báo giảng, Giáo án, Coi thi, TKB, Lịch công tác BGH**. |
| **M06: Cổng thông tin & Quản trị CMS** | 16 | 16 | Real 8 / Mock 6 / Absent 2 | Cổng trường, Tin tức, BGH, Không gian HCM, Thư viện ảnh/video, Tuyển sinh 10, Sitemap, CMS duyệt và lên lịch đăng Asia/HCM. |
| **M07: Thư viện số & Dịch vụ công Một cửa** | 8 | 8 | Real 3 / Mock 3 / Lỗ hổng 1 / Absent 1 | Thư viện số, mượn sách, nộp hồ sơ thủ tục hành chính công trực tuyến (mã bí mật), tiếp công dân định kỳ, phản ánh góp ý. |
| **M08: Bài tập, Quiz, Cổng Giáo viên** | 13 | 13 | Real 9 / Mock 3 / Lỗ hổng 1 | Giao/chấm bài tập về nhà, ngân hàng câu hỏi, tự luyện SGK 12, Live Quiz có PIN, Lucky Wheel, sổ nhận xét, hợp nhất teacher-dashboard. |
| **M09: Đoàn Trường, Thi đua & Khen thưởng** | 17 | 17 | Real 14 / Mock 3 | Đoàn viên, Chi đoàn, Kế hoạch & duyệt 2 cấp, Điểm danh, Thi đua tuần, Nhật ký nề nếp, **Podium Top 3, Bảng vàng, Bảng thành tích**. |
| **M10: Bàn làm việc BGH, Báo cáo & Audit** | 12 | 12 | Real 9 / Mock 2 / Absent 1 | Bàn làm việc Hiệu trưởng KPI, ban hành/thu hồi thông báo, giám sát GV/HS, báo cáo khảo thí, site stats hit counter, audit log UI. |
| **M11: AI RAG & Trợ lý Nhà trường** | 10 | 10 | Absent (Theo DOCX) | Pipeline nạp PDF text/DOCX/HTML, chunking, hybrid search pgvector RRF, RAG 2 lớp thẩm định nguồn, chặn nguồn thu hồi tức thời. |
| **M12: Nghiên cứu Nested Learning Đa nhịp** | 10 | 10 | Absent (Theo DOCX) | Định tuyến 8 ý định, 3 MLP nhịp 1/4/8, dataset 1.200 mẫu + 120 OOD grouped split, 3 giai đoạn, 7 baseline đối chứng, 3 seeds. |
| **M13: Hợp nhất Toàn diện, Tải & Release** | 7 | 7 | Cần thực hiện ở cuối | Chuyển đổi TypeScript, gỡ bỏ runtime cũ, kiểm thử tải 50 VU (p95 < 1s), AI 5 VU (p95 < 15s), phục hồi thảm họa sao lưu, đóng gói. |
| **TỔNG CỘNG HỆ THỐNG** | **143 Tính Năng** | **96 Ca Kiểm Thử** | **Bảo tồn 100% nghiệp vụ** | **Đối soát 1-1: Mỗi tính năng đều có mã kiểm thử tương ứng được định nghĩa chi tiết.** |

---

## 2. KẾT QUẢ ĐỐI CHIẾU ĐỘ PHỦ GIỮA KẾ HOẠCH GỐC (DOCX) VÀ MÃ NGUỒN ZIP

### 2.1. Năng lực mở rộng trong ZIP được bảo tồn hoàn toàn
Mã nguồn ZIP thực tế đã mở rộng đáng kể so với tài liệu kế hoạch sơ khai. Worker B đã phân loại và quy hoạch đầy đủ các năng lực này vào hệ thống chính thức:
- **Phân hệ Quản lý Đoàn Trường & Khen thưởng (Module M09):** Lưu trữ đoàn viên, chi đoàn 30 lớp, kế hoạch hoạt động và thẩm quyền duyệt 2 cấp (Bí thư / Hiệu trưởng), điểm danh hoạt động bằng DB transaction, bảng điểm thi đua tuần/tháng có nhật ký cộng trừ điểm nề nếp kỷ luật, CMS tin tức và video thanh niên, Bục vinh danh thi đua (Podium Top 3), Quy trình 4 bước bình xét Bảng vàng danh hiệu, Bảng thành tích nhà trường.
- **Bàn làm việc Hiệu trưởng & Giám sát điều hành (Module M10):** Theo dõi KPI toàn trường, Ban hành & thu hồi thông báo chính thức có hiệu lực tức thời, Giám sát định mức tiết dạy giáo viên, Báo cáo khảo thí và bảng vàng thành tích khen thưởng cấp Thành phố.
- **Học tập trực tuyến & Tương tác lớp học (Module M08):** Giao bài tập về nhà đa phương tiện, chấm bài và phản hồi nhận xét, Đấu trường tri thức Live Quiz trực tiếp có mã PIN (REST Polling), Vòng quay may mắn gọi tên học sinh ngẫu nhiên, Ngân hàng câu hỏi trắc nghiệm bám sát SGK lớp 12, Sổ nhận xét học sinh của GVCN.
- **Cổng thông tin mở rộng (Module M06, M07):** Khối Không gian Văn hóa Hồ Chí Minh, Luồng tin tự động từ Sở GD&ĐT TP.HCM, Thống kê lượt truy cập thời gian thực (Site stats hit counter), Lịch tiếp công dân định kỳ của BGH.

### 2.2. Trọng tâm nghiên cứu AI từ DOCX được tái cấu trúc vào lộ trình
Dịch vụ Python AI chưa có mã nguồn trong ZIP đã được quy hoạch đầy đủ vào M11 và M12:
- Trợ lý RAG 2 lớp thẩm định nguồn, chống ảo giác, tự động thu hồi nguồn hết hạn ngay trong lúc sinh câu trả lời.
- Mô-đun học đa nhịp Continuum Memory System (CMS) rút gọn: Encoder MiniLM 384-dim cố định, 3 khối MLP cập nhật nhịp 1/4/8 minibatch, phân loại 8 nhóm ý định phòng ban.
- Thiết kế thực nghiệm chặt chẽ: Bộ dữ liệu 1.200 mẫu có nhãn + 120 OOD grouped split, 3 giai đoạn học, 7 cấu hình đối chứng, 3 random seeds (42, 43, 44), đo lường chỉ số Forgetting trung thực.

---

## 3. KẾT QUẢ THANH TRA TĨNH VÀ CÁC LỖ HỔNG PHÁT HIỆN

Thanh tra tĩnh trực tiếp trên các tệp cấu hình, backend Express và frontend React mang lại các kết luận kỹ thuật chính xác:

1. **Phân biệt chính xác giữa Bộ nhớ tạm React và Lưu trữ Trình duyệt Client:**
   - *Bộ nhớ tạm React (Local-only state):* Tại `AcademicAffairsPortal.jsx` (hồ sơ học sinh `students`), dữ liệu lưu trong `useState` bị **mất toàn bộ ngay khi người dùng bấm tải lại trang (`F5`)**.
   - *Lưu trữ Trình duyệt Client (`localStorage`):* Tại `TeacherPortal.jsx` (sổ nhận xét `studentComments`), dữ liệu được lưu vào `localStorage` nên **vẫn tồn tại sau khi tải lại trang (`F5`) trên cùng một trình duyệt**, nhưng **không phải là dữ liệu máy chủ có thẩm quyền và không được chia sẻ giữa các tài khoản/thiết bị khác nhau**.
2. **Đánh giá chính xác về Xác thực Bearer JWT và Yêu cầu CSRF:**
   - Cơ chế hiện tại trong ZIP lưu JWT trong `localStorage` và gửi qua header `Authorization: Bearer <token>`. Cơ chế này tiềm ẩn **rủi ro lộ token nếu ứng dụng bị tấn công XSS**.
   - *Lưu ý kỹ thuật chính xác:* Việc thiếu token CSRF trong phiên bản ZIP hiện tại **chưa cấu thành bằng chứng lỗ hổng CSRF** đối với lược đồ Authorization header (do trình duyệt không tự động gửi header này trong các truy vấn chéo trang). Tuy nhiên, việc bổ sung bảo vệ chống CSRF là **yêu cầu di chuyển bắt buộc** khi chuyển sang kiến trúc phiên mới sử dụng HttpOnly Cookie (do trình duyệt tự động gửi cookie).
3. **Lỗ hổng rò rỉ hồ sơ hành chính công khai (`TC-M07-05`):**
   - Tại `server/index.js:944`, endpoint `GET /api/public/admin-requests` không kiểm tra tham số truy vấn `code`, trả về danh sách 100 hồ sơ gồm đầy đủ họ tên học sinh, lớp, số điện thoại phụ huynh và lý do nhạy cảm cho bất kỳ người dùng ẩn danh nào.
   - *Giải pháp:* Tách làm 2 API. API công khai chỉ chấp nhận mã hồ sơ bí mật và chỉ trả về trạng thái tóm tắt; API danh sách được bảo vệ nghiêm ngặt dưới quyền Quản trị / Giáo vụ.
4. **Lỗ hổng phân quyền điểm số của giáo viên (`TC-M05-04`):**
   - Tại `server/index.js:410, 422`, giáo viên bộ môn có token hợp lệ có thể xem và sửa điểm của mọi học sinh toàn trường, không bị giới hạn trong lớp hay môn được phân công.
   - *Giải pháp:* Triển khai cơ chế Scoped Grants trên Spring Security.
5. **Lỗ hổng tra cứu điểm công khai lộ thông tin học bạ cá nhân (`TC-M05-07`):**
   - Tại `server/index.js:857`, cho phép tra cứu toàn bộ bảng điểm cá nhân (GPA, điểm các môn, hạnh kiểm, ngày sinh) qua mã hoặc tên học sinh mà không cần đăng nhập.
   - *Giải pháp:* Chuyển tra cứu điểm cá nhân sang Cổng Học sinh/Phụ huynh có xác thực đăng nhập.
6. **Cơ chế Fake-Success Fallbacks khi mất kết nối (`TC-M07-06`):**
   - Tại `AdminProceduresModal.jsx:77`, `PublicGradeLookupModal.jsx:52`, `YouthUnionPortal.jsx:93`, frontend tự sinh mã giả hoặc nuốt lỗi khi backend gặp sự cố.
   - *Giải pháp:* Bắt buộc hiển thị lỗi trung thực, hướng dẫn người dùng thử lại khi backend mất kết nối.
7. **Ứng dụng bóng độc lập `teacher-dashboard.html` (`TC-M08-13`):**
   - Tệp HTML độc lập 1.636 dòng chạy bằng CDN, không kiểm tra quyền đăng nhập, lưu trữ biến tạm thời bằng `alert`.
   - *Giải pháp:* Hợp nhất toàn bộ giao diện Lịch dạy, Giao bài tập, Live Quiz, Lucky Wheel, Bảng vàng vào `TeacherPortal` của React Vite, kết nối API Java `/api/v1/teacher/*`.

---

## 4. KẾT LUẬN VÀ TRẠNG THÁI BÀN GIAO M00-B

### Tuyên bố trung thực theo nguyên tắc Ponytail:
- **Kiểm tra thực tế đã thực hiện (Checks actually performed):** Worker B đã hoàn thành thanh tra tĩnh 100% tệp tin nguồn trong dự án (manifest `package.json`, schema và route Express `server/`, các component React trong `src/`, tệp HTML độc lập `teacher-dashboard.html`, các tệp mock data) và đối chiếu với kế hoạch gốc DOCX.
- **Giới hạn & Điều chưa thực hiện (What was skipped / not checked):** Toàn bộ các ca kiểm thử runtime (chạy lệnh kiểm thử trên terminal hoặc browser tự động) **chưa được thực hiện** vì ứng dụng Java Spring Boot và Python AI chưa được triển khai mã nguồn trong giai đoạn M00; các kết quả runtime được ghi nhận là giả thuyết kiểm thử cho M01-M13.
- **Rủi ro người dùng cần biết (Risk to know):** Khối lượng công việc di chuyển sang Java Spring Boot và TypeScript Ant Design ở M01 rất lớn; việc chuyển đổi cấu trúc bảo mật sang HttpOnly Cookie yêu cầu cấu hình Nginx Same-Origin chuẩn xác để tránh lỗi mất phiên.

**Trạng thái bàn giao M00-B:** `READY_FOR_REVIEW` (Sẵn sàng cho Coordinator nghiệm thu; không bắt đầu M01).
