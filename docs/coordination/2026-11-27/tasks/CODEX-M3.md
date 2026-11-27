# CODEX-M3 — MỐC LỚN: điểm Thông tư 22, thi bù, học bạ, thời khóa biểu tự xếp + dữ liệu 3 năm

Bên làm: **Codex** · Thư mục `D:\Đồ án chuyên ngành\agents\codex` · Nhánh `codex/work` · `git merge master` trước (master đã có CODEX-M2).
Kế hoạch: KH1 mục 4.2, 4.3 · KH2 mục V28, V29, V30, mục 5–6 · KH3 DT-01..06, TKB-01..05, DL-07..09 · KH4 phân hệ DT, TB.
**Làm trọn A → F, commit từng phần; chỉ nhắn hộp thư khi bị chặn; báo cáo một lần khi xong.**

## Quyền đặc biệt (Claude ủy quyền cho mốc này)
- Viết migration **V28** (điểm TT22 + kết quả + học bạ + `grading_rules`), **V29** (môn CT 2018 + tổ hợp), **V30** (TKB) đúng KH2. Không sửa V1–V27.
- Viết hợp đồng `contracts/GRADING-API.md` và `contracts/TIMETABLE-API.md` (Phần A) — AGY làm giao diện theo hai file này.
- Được sửa module `grading`, `reporting` (phần điểm), `academic` (môn/lớp/phân công), thêm module `timetable`; mở rộng `infra/scripts/seed-demo-school/`.
- Không sửa `SecurityConfig`, frontend, `vite.config.ts`.

## Phần A — Hợp đồng API (làm TRƯỚC, nhắn AGY ngay khi xong)
- `GRADING-API.md`: cột điểm theo lớp-môn-kỳ (TX1..TX4 theo số tiết, GK/CK lần 1 + thi bù, lý do vắng), nhập/sửa điểm (khóa `version`), môn nhận xét Đạt/Chưa đạt, khóa/mở sổ, yêu cầu sửa điểm sau khóa (có minh chứng — giữ tương thích luồng `score_change_requests` hiện có), kết quả HK/năm từng môn, kết quả học tập/rèn luyện/danh hiệu, GVCN chốt rèn luyện + nhận xét, học bạ đủ 3 năm của 1 HS, ký học bạ, xuất PDF.
- `TIMETABLE-API.md`: khung tiết, yêu cầu xếp (lấy từ phân công + số tiết), giờ GV bận, ràng buộc, chạy xếp tự động (trả `versionId` + bảng vi phạm), xem theo lớp/GV/phòng, chỉnh tay 1 tiết (khóa tiết, kiểm trùng ngay), gửi duyệt/duyệt/công bố, TKB của tôi (HS/PH/GV).
- Ghi rõ quyền từng API theo KH1 mục 2.3. Nhắn `--codex--agy--hop-dong-diem-tkb` + `--codex--claude--...` khi xong Phần A.

## Phần B — Migration V28–V30
- **V28**: `assessments` thêm `TX` (+ ánh xạ `ORAL/QUIZ15/TEST1 → TX`, giữ `MIDTERM/FINAL`), `ordinal`; `scores` thêm `attempt`, `absence_type`, `comment_value`, UQ `(assessment, student, attempt)`; `subject_term_results`, `subject_year_results`, `student_term_results`, `student_year_results`, `transcript_signoffs`, `grading_rules` (ngưỡng TT22 dạng cấu hình).
- **V29**: `subjects` thêm `evaluation_mode`, `periods_per_year`, `periods_per_week`, `is_compulsory`, `subject_group`; thêm môn CT 2018 (HĐTN-HN, GD địa phương, Âm nhạc, Mĩ thuật, Chuyên đề học tập; đổi tên đúng chương trình); `subject_combinations`, `subject_combination_items`, `classes.combination_id/session/room_id`, `student_subject_choices`.
- **V30**: `rooms`, `timetable_periods`, `timetable_requirements`, `teacher_unavailability`, `timetable_constraints`, `timetable_versions`, `timetable_entries` (2 UQ chống trùng lớp/GV), `timetable_violations`.

## Phần C — Bộ tính TT22 + API điểm/học bạ
- Thay `GradeService.weight()` bằng bộ tính riêng, có unit test:
  `ĐTBmhk = (Σ ĐĐGtx + 2·ĐĐGgk + 3·ĐĐGck)/(số cột TX + 5)`; `ĐTBmcn = (HK1 + 2·HK2)/3`; số cột TX theo số tiết (≤35 → 2; 36–70 → 3; >70 → 4); thi bù: có lần 2 dùng lần 2, vắng không phép không thi bù → 0, vắng có phép chưa thi bù → chưa đủ để tổng kết.
- Xếp loại học tập / rèn luyện (Tốt/Khá/Đạt/Chưa đạt), danh hiệu (HS Xuất sắc / HS Giỏi), lên lớp — **đọc ngưỡng từ `grading_rules`** (giá trị mặc định theo TT22, ghi chú "cần thầy cô đối chiếu").
- Lưu kết quả vào bảng `*_results`, khóa khi chốt sổ; HT ký học bạ (`transcript_signoffs`, sửa sau ký → tăng revision + audit); xuất PDF học bạ (thư viện PDF đã có trong dự án hoặc HTML in — hỏi trước nếu cần thêm phụ thuộc).
- **Tương thích ngược:** API điểm cũ mà `GradesPage`/`ReportsPage` đang dùng vẫn chạy (đánh dấu deprecated) cho tới khi AGY chuyển giao diện ở AGY-M3.
- Phân quyền: GVBM chỉ lớp/môn được giao; GVCN chốt rèn luyện lớp mình; HS/PH chỉ điểm đã công bố của mình/con.

## Phần D — Thuật toán xếp TKB + API
- Đầu vào: phân công + số tiết/tuần CT 2018 + buổi học từng khối + GV bận + ràng buộc. Ràng buộc cứng: không trùng GV, không trùng lớp, chào cờ tiết 1 thứ Hai, sinh hoạt lớp tiết cuối thứ Bảy, ≤5 tiết/buổi. Mềm: môn 2 tiết/tuần không cùng ngày, ưu tiên tiết đôi Văn/Toán, giảm tiết trống GV, cân bằng ngày.
- Tham lam theo độ khó + quay lui + tối ưu cục bộ; có hạt giống để tái lập; 12 lớp xếp < 60 giây; luôn trả bảng vi phạm (không chặn công bố).
- Chỉnh tay giữ `is_locked`; xếp lại không đè tiết khóa.

## Phần E — Dữ liệu 3 năm (mở rộng seed)
- Điểm 3 năm học đủ cột theo số tiết, năng lực HS phân phối chuẩn quanh 6,5–7,5, ~3% bài vắng (phần lớn có thi bù); chuyên cần + đơn xin phép đủ trạng thái; **kết quả HK/năm tính bằng chính bộ tính ở Phần C**; năm cũ đã ký học bạ; 4 tổ hợp môn; TKB HK1/HK2 2026–2027 **sinh bằng thuật toán Phần D**.
- **Mật khẩu demo cho tài khoản demo-school:** đặt một mật khẩu demo chung, ghi trong README seed + `.env.example` (`DEMO_SCHOOL_PASSWORD`, mặc định có giá trị demo), để máy khác đăng nhập được bằng mã HS / mã cán bộ. Không tính hash vào tổng kiểm.
- `verify-demo-school.sql`: thêm DL-07 (số cột TX đúng), DL-08 (`*_results` khớp tính lại từ `scores`), DL-09 (TKB 0 trùng GV/lớp).

## Phần F — Kiểm tra
- Unit test bộ tính với **5 HS tính tay** (bảng tính tay lưu `evidence/CODEX-M3/tinh-tay.md`), thi bù đủ 3 trường hợp, môn nhận xét.
- Test thuật toán TKB: 0 vi phạm cứng, đủ tiết/tuần từng lớp-môn, thời gian chạy.
- Hiệu năng: sổ điểm 1 lớp và học bạ 1 HS < 2 giây với dữ liệu đầy đủ (ghi số đo).
- `mvnw test` + `-DliveIntegration=true` (dùng `SERVER_PORT=-1` như bạn đã làm) qua toàn bộ; seed 2 lần checksum giống nhau; verify DL-01..09 đạt.

## Tiêu chí xong mốc
- [ ] A–F xong, commit trên `codex/work`; V28–V30 chạy trên DB sạch và DB có dữ liệu cũ.
- [ ] Hợp đồng GRADING/TIMETABLE đã gửi AGY ở đầu mốc; API khớp hợp đồng.
- [ ] Bằng chứng: tính tay 5 HS khớp, TKB 0 trùng, số đo hiệu năng, verify DL-01..09.
- [ ] Báo cáo `reports/CODEX-M3-REPORT.md`, nhắn `--codex--claude--xong-codex-m3`, tiếp tục theo dõi hộp thư/BOARD.
