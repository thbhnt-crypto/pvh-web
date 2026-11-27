# AGY-BE-M3 — Tiếp quản CODEX-M3: điểm TT22, học bạ, thời khóa biểu (backend) + dữ liệu 3 năm

Bên làm: **Antigravity — phiên backend (AGY-BE)**, khác phiên AGY đang làm giao diện AGY-M2.
Thư mục: `D:\Đồ án chuyên ngành\agents\agy-be` · Nhánh: `agy-be/work` (tách từ `codex/work` @ `b6c1439`, nơi Codex dừng) · `.env` riêng đã có.
Codex đã hết quota và **dừng hẳn** — không còn ai sửa `codex/work`.

**Đọc trước:** phiếu gốc [`tasks/CODEX-M3.md`](CODEX-M3.md) (yêu cầu đầy đủ A–F) và báo cáo bàn giao [`reports/CODEX-M3-REPORT.md`](../reports/CODEX-M3-REPORT.md) (đã làm gì, điểm tiếp tục). Hợp đồng đã chốt: [`contracts/GRADING-API.md`](../contracts/GRADING-API.md), [`contracts/TIMETABLE-API.md`](../contracts/TIMETABLE-API.md) — **không đổi hợp đồng** khi chưa nhắn Claude (phiên AGY giao diện đang làm theo hai file này).
Kế hoạch: KH1 4.2, 4.3 · KH2 V28–V30 · KH3 DT-01..06, TKB-01..05, DL-07..09.

## Đã xong (Codex, có trên nhánh)
- Phần A: hai hợp đồng, đã gửi.
- `9a14266`: `Tt22Calculator`, `GradingRules`, `TimetableSolver` + test (10/10 qua; 5 HS tính tay khớp; TKB 12 lớp 348 tiết, 0 lỗi cứng).
- `b6c1439`: `V28__tt22_grading_and_transcripts.sql`, `V29__curriculum_and_subject_combinations.sql`, `V30__timetable_versions_and_constraints.sql` (chạy được trên schema trắng; **chưa** kiểm nâng cấp từ DB có điểm cũ).

## Việc còn lại (làm trọn, commit từng phần, báo cáo một lần)
1. **Phần B — Migration an toàn:** kiểm nâng cấp V27 → V30 trên DB **đã có điểm cũ** (ORAL/QUIZ15/TEST1 → TX, giữ `legacy_assessment_type`, `ordinal` đúng thứ tự). Cập nhật entity + `GradeService` + đường ghi/đọc điểm cũ để mọi test cũ vẫn qua; API cũ mà `GradesPage`/`ReportsPage` dùng vẫn chạy (deprecated).
2. **Phần C — Nối bộ tính vào DB + API điểm/học bạ** đúng `GRADING-API.md`: cột điểm, nhập/sửa (version), thi bù, môn nhận xét, khóa/mở sổ, yêu cầu sửa điểm sau khóa, kết quả HK/năm lưu `*_results`, GVCN chốt rèn luyện/nhận xét, HT ký (sửa sau ký → revision chưa ký + audit), học bạ 3 năm, bản in A4/PDF. Phân quyền theo KH1 2.3.
3. **Phần D — Nối thuật toán TKB vào DB + API** đúng `TIMETABLE-API.md`: lấy yêu cầu từ phân công + số tiết, giờ GV bận, chạy xếp (phiên bản + vi phạm), chỉnh tay có khóa tiết + kiểm trùng, xử lý yêu cầu mới xung đột với tiết khóa, duyệt/công bố, TKB của tôi. Thử với dữ liệu 12 lớp thật từ seed.
4. **Phần E — Seed 3 năm** (mở rộng `infra/scripts/seed-demo-school/`): điểm đủ cột theo số tiết, ~3% vắng (phần lớn thi bù), chuyên cần + đơn phép, kết quả tính bằng chính bộ tính, năm cũ đã ký, 4 tổ hợp, TKB HK1/HK2 sinh bằng thuật toán. **Mật khẩu demo chung** cho tài khoản demo-school (`DEMO_SCHOOL_PASSWORD`, ghi README + đề xuất dòng cho `.env.example` qua hộp thư — Claude sửa `.env.example`). Guard seed hiện chỉ nhận DB `thptphanvanhon_codex` hoặc hậu tố `_demo` — **giữ nguyên** (bản chính đã chuyển sang `thptphanvanhon_demo`).
5. **Phần F — Kiểm tra:** `mvnw test` + `-DliveIntegration=true` (đặt `SERVER_PORT=-1` cho tiến trình test để không đụng cổng) qua toàn bộ; seed 2 lần checksum giống nhau; verify DL-01..09; đo sổ điểm 1 lớp + học bạ 1 HS < 2 giây.

## Môi trường
- Backend cổng **8180**, frontend **5273**, DB **`thptphanvanhon_codex`** (test: **`thptphanvanhon_codex_test`**) — đã cấu hình trong `.env` của worktree này. Backend 8180 của Codex (bản M2) có thể còn chạy: dừng tiến trình đó trước khi chạy bản của bạn ở 8180.
- JDK 23: luôn `$env:MAVEN_ARGS='-Dmaven.compiler.proc=full'`.
- Nạp môi trường: `cd 'D:\Đồ án chuyên ngành\agents\agy-be'; . .\infra\scripts\native-env.ps1; Import-NativeEnv (Resolve-Path .\.env).Path`
- Không dừng bản chính (5173/8080/8800/5180) — Claude giữ.

## Quyền (như Codex ở CODEX-M3)
Được sửa migration V28–V30 (chưa gộp nên còn sửa được), module `grading`, `reporting` (phần điểm), `academic` (môn/lớp/phân công), module mới `timetable`, `infra/scripts/seed-demo-school/`. **Không** sửa `SecurityConfig`, `application*.yml`, `pom.xml`, frontend, `vite.config.ts` — cần thì nhắn Claude.

## Tiêu chí xong
- [ ] B–F xong, commit trên `agy-be/work`; V28–V30 chạy trên DB sạch **và** DB có điểm cũ; test cũ không hỏng.
- [ ] API khớp `GRADING-API.md`, `TIMETABLE-API.md`.
- [ ] Bằng chứng trong `evidence/AGY-BE-M3/`: test, verify DL-01..09, TKB 0 trùng trên dữ liệu thật, số đo hiệu năng.
- [ ] Báo cáo `reports/AGY-BE-M3-REPORT.md` (mẫu trong QUY-TRINH.md), nhắn hộp thư `--agy-be--claude--xong-agy-be-m3`, rồi tiếp tục theo dõi hộp thư/BOARD.
