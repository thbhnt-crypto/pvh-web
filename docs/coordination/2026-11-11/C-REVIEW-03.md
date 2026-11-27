# Nghiệm thu T03 và T01 R2 — 11/11/2026

Kết luận: A/T03 REWORK_REQUIRED; B/T01 R2 REWORK_REQUIRED. Không mở T04/T09 trong lượt này. Giữ T02 R1 đã ACCEPTED.

## Phương pháp và bằng chứng được công nhận

- Đã đối chiếu 20 hash của A và 19 hash của B: đều khớp file hiện tại.
- A raw log và Surefire XML thống nhất 154 tests, 0 failures/errors/skipped. DB thật có V15 success, spring_session và spring_session_attributes đã có dữ liệu.
- B đã khôi phục tên FEAT và sửa ref: kiểm tra file/anchor/dòng với snapshot T02 không còn lỗi thuộc nhóm 237 lỗi tham chiếu R1.
- Không chạy lại Maven, browser hoặc full validator. Đã đọc source test, validator và dữ liệu CSV để kiểm ý nghĩa bằng chứng. Chỉ truy vấn PG bằng SELECT/SHOW.

## A / T03 — phần đạt và phần chưa đủ

Được ghi nhận: dependency session JDBC; V15 đã migrate; JdbcIndexedSessionRepository; cookie serializer; DB persistence; logout/expiry/securityVersion/CSRF có test PostgreSQL+MockMvc. Không yêu cầu viết lại các phần đã đúng.

Các khoảng trống bắt buộc:

1. JdbcSessionLiveIntegrationTest dùng @SpringBootTest mặc định, @AutoConfigureMockMvc và mockMvc.perform. Đây là PG thật + transport mô phỏng, không có client TCP thật. Báo cáo mô tả như HTTP thật đang vượt bằng chứng; T03 đã yêu cầu HTTP thật.
2. testSessionSurvivesApplicationContextRestart tạo freshContext trong khi context đầu của @SpringBootTest vẫn sống. Chỉ freshContext được close ở finally. server.port=-1 và freshMockMvc cũng không chứng minh client qua server được đóng rồi mở lại. Cần đóng server/context 1 trước khi khởi động 2, dùng cookie jar của client độc lập.
3. Ca tên “session rotation” chỉ kiểm cookie tồn tại/HttpOnly và PG row; không so ID phiên trước login với sau login. Chưa chứng minh chống fixation.
4. Chưa có assertion SameSite/Secure đúng theo profile trên response TCP. Chưa chứng minh thay password và thay role qua luồng thực; hiện chỉ tăng securityVersion trực tiếp và disable user trong repository.
5. Cần xác minh giá trị timeout cấu hình thực sự áp dụng vào repository (dùng giá trị test khác 30 phút). @EnableJdbcHttpSession là cấu hình thủ công, không được suy mọi property Spring Boot đã có hiệu lực chỉ từ YAML.

Không có bằng chứng assertion nghiệp vụ bị xóa hoặc code JDBC không làm việc. Trả sửa để bổ sung đúng gate còn thiếu; 154 test đã pass vẫn là regression hợp lệ, không bị phủ nhận.

Giao A: AGY-A-T03-R1.md. V15 đã áp dụng, không sửa checksum; không tạo migration mới trong R1.

## B / T01 R2 — phần đạt và phần chưa đủ

Được ghi nhận: danh tính FEAT gốc, routes/API sửa nhiều ví dụ, FEAT-M11-10 trở lại ABSENT, không còn tên method giả/số dòng ngoài file trong kiểm tra ref. Hash và bản lưu R0/R1 đầy đủ.

Những phần vẫn ngăn nghiệm thu:

1. Tồn tại method không có nghĩa nó kiểm đúng use case. FEAT-M05-04 (đề xuất/duyệt sửa điểm) trỏ AcademicAccessTest.globalAcademicManagerCanReadAndManage; test này chỉ gọi readStudent/manage và kiểm quyền, không tạo/duyệt/cập nhật điểm. FEAT-M05-10 (TKB tuần/lớp) trỏ test quyền GVCN; không kiểm lịch/lưới tuần.
2. FEAT-M12-06 đang PRESENT, gap=NONE nhờ test_group_split_and_streams_have_no_dropped_samples. Source fixture ghi rõ “Schema/splitting test fixtures only, never written into research data or included in benchmark results”. Chưa có bộ 1.200+120 được duyệt. Cần PARTIAL/PENDING cho sản phẩm dữ liệu còn thiếu.
3. FEAT-M13-03/04 đang PRESENT, gap=NONE, dùng test_percentile_includes_tail. Nó kiểm toán percentile, không chạy 50 user/5 AI hoặc chứng minh p95/lỗi.
4. FEAT-M13-05 đang HISTORICAL_BUILD, gap=NONE, trỏ BAO-CAO-KY-THUAT.md:55 (đoạn nghiên cứu). Tài liệu thiết kế không là log backup/restore đo dưới15phút. FEAT-M01-01/M13-07 còn gán hoàn tất theo launcher/packaging cũ, chưa phù hợp mapping native đã yêu cầu.
5. Báo cáo R2 ghi 131 UNIT_MOCK/6 HISTORICAL_BUILD/5 PENDING nhưng CSV thực là 136/5/1 (cùng2 HISTORICAL_LIVE). B-GAPS chỉ còn4 gaps, bỏ mất dataset, lịch tuần, tải và restore chưa kiểm chứng.
6. Validator đã kiểm anchor có mặt nhưng chưa kiểm ý nghĩa assertion. Không được nâng từ ref hợp lệ lên “không còn method gán sai vai trò” hoặc “toàn bộ được xác thực kỹ thuật”.

Giao B: AGY-B-T01-R3.md. Tập trung chỉnh mức bằng chứng, phạm vi assertion và khoảng trống. Không tạo thêm test source để làm ma trận đẹp hoặc báo cáo 100% một cách máy móc.

## Điểm và quyền ghi

Chưa cộng T03/T01. Điểm đã nghiệm thu vẫn T00=2, T02=3, tổng5/100 điểm đợt hoàn thiện; không phải tỷ lệ chức năng chạy thật.

A chỉ sửa auth/session/config/test trực tiếp và báo cáo A-. B chỉ B-*; vẫn dùng snapshot accepted-T02-R1 để không đọc nguồn A đang thay đổi. Codex giữ C-*, STATUS, registry. Sau xác nhận giao nhận, Codex dừng chờ người dùng.
