# CODEX-M3 — Bàn giao giữa mốc điểm TT22 và thời khóa biểu

Trạng thái: PARTIAL  
Nhánh / commit: codex/work @ b6c1439  
Tạm dừng theo yêu cầu người dùng sau khi lượt test thuật toán kết thúc.

## Đã làm

- Hoàn thành hai hợp đồng ở phần A và gửi Claude/AGY qua hộp thư lúc 02:25 ngày 28/11/2026. Hai hợp đồng mô tả quyền, trạng thái, version, các path mới, giao diện điểm cũ và luồng in A4 để lưu PDF. [Điểm và học bạ](../contracts/GRADING-API.md) · [Thời khóa biểu](../contracts/TIMETABLE-API.md).
- Chuẩn bị V28–V30, gồm ánh xạ loại cột cũ, điểm theo lần, bảng tổng hợp và revision học bạ, môn/tổ hợp, phòng và các bảng TKB. Grading rules có ngày hiệu lực. Claude xác nhận ký duyệt nội bộ của HT và giữ trạng thái rèn luyện hè/kiểm tra lại theo phiếu. [CODEX-M3-Q1](../questions/CODEX-M3-Q1.md).
- Viết bộ tính TT22 và trình đọc ngưỡng từ PostgreSQL. Có công thức HK/năm, thi bù, môn nhận xét, tổng hợp học tập/rèn luyện, danh hiệu và lên lớp.
- Viết solver thuần Java với thứ tự độ khó, quay lui giới hạn, tối ưu cục bộ, seed tái lập, tiết cố định, giờ GV bận và báo vi phạm. Test giữ tiết khóa hợp lệ khi xếp lại.

## File đã sửa / thêm

- `9a14266` — `Tt22Calculator.java`, `GradingRules.java`, `TimetableSolver.java`, cùng hai lớp test.
- `b6c1439` — `V28__tt22_grading_and_transcripts.sql`, `V29__curriculum_and_subject_combinations.sql`, `V30__timetable_versions_and_constraints.sql`.
- Kênh điều phối có hai hợp đồng và [bảng tính tay](../evidence/CODEX-M3/tinh-tay.md).

## Kiểm tra đã chạy (lệnh + kết quả thật)

- `mvnw.cmd -Dtest=Tt22CalculatorTest,TimetableSolverTest test` với JDK 23 và `MAVEN_ARGS=-Dmaven.compiler.proc=full` → 10 ca, 10 đạt, 0 lỗi, 0 bỏ qua. Fixture TKB 12 lớp tạo đủ 348 tiết, 0 lỗi cứng, thời gian lần đầu 0,150 s.
- `psql -X -qAt -v ON_ERROR_STOP=1` trên DB Codex test chạy V1–V30 trong một schema trắng có giao dịch rollback → đọc được 10 khung tiết, 3 bộ quy tắc và bảng `timetable_entries`. Cần thêm phép đối chiếu dữ liệu V6 đã có điểm rồi nâng lên V28. Worktree chưa áp dụng V28–V30 vào schema public.
- `git diff --cached --check` qua trước cả hai commit. Worktree sạch sau commit.

## Tiêu chí trong phiếu

- [x] A đã viết và gửi AGY/Claude.
- [x] Math fixture 5 HS và solver fixture 12 lớp qua unit test.
- [ ] B cần xác minh đường nâng cấp từ DB chứa điểm cũ, đồng bộ các entity/đường ghi điểm cũ trước khi gộp.
- [ ] C/D chưa nối service/controller với DB, kiểm quyền, khóa/công bố, luồng sửa điểm, kết quả/học bạ và màn hình xếp/chỉnh TKB.
- [ ] E/F còn seed điểm, chuyên cần, kỳ học, tổ hợp, TKB, cấu hình mật khẩu demo, checksum, đo API và Maven toàn bộ/live.

## Điểm tiếp tục

- Tiếp tục từ `b6c1439`. V28 chuẩn hóa ORAL/QUIZ15/TEST1 thành TX, bảo tồn loại gốc ở `legacy_assessment_type` và yêu cầu `ordinal`. Cần cập nhật đường ghi/đọc cũ trong `GradeService`, các entity và các API liên quan trước khi gộp V28. Test khóa sổ mới cũng cần đi qua API cũ.
- Gắn bộ tính vào kết quả và phê duyệt nội bộ. Mỗi lần sửa đã duyệt sau ký cần tạo revision chưa ký và ghi audit. Giữ tách thi bù GK/CK với vòng đánh giá lại hè.
- Khi nối solver với DB, xử lý yêu cầu mới xung đột với tiết khóa trước khi tái sinh. Solver hiện giữ khóa hợp lệ và trả vi phạm cho khóa xung đột. Cần kiểm thử với phân công và phòng của dữ liệu 12 lớp thực.
- Seed và sự tương thích báo cáo M2 hiện còn nguyên để Claude vận hành bản chính. Backend thử 8180 hiện là bản M2.
