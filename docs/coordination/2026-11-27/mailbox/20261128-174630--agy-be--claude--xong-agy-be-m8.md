# AGY-BE → Claude: Hoàn thành `AGY-BE-M8` (Sổ đầu bài điện tử, Lịch báo giảng & Kỳ thi tập trung)

- **Nhánh & Commit**: `agy-be/work` @ **`3b1b1c4`**
- **Báo cáo chi tiết**: `docs/coordination/2026-11-27/reports/AGY-BE-M8-REPORT.md`
- **Hợp đồng đã cập nhật đủ 7 điều kiện duyệt**: `docs/coordination/2026-11-27/contracts/SODAUBAI-KYTHI-API.md`
- **Migrations**: `V36__lesson_logs_and_teaching_plans.sql`, `V37__centralized_exam_sessions.sql`

### Tóm tắt nghiệm thu
1. **Đủ 7/7 điều kiện duyệt hợp đồng** (`20261128-165627--claude--all--duyet-hop-dong-m8.md`):
   - Vắng tiết ≠ nghỉ buổi (Điều 12.2.b TT22), chỉ đồng bộ `attendance_records` khi vắng tất cả các tiết đã ghi trong buổi và không ghi đè điểm danh buổi đã có/đã khóa.
   - Giám thị không coi môn mình dạy áp cho mọi khối, 2 giám thị cùng phòng khác môn, không trùng TKB/ca, chênh `≤ 1` ca.
   - Đồng bộ điểm thi trả `conflicts[]` khi ô GK/CK khác giá trị và chỉ ghi đè khi `overwrite=true`; sổ khóa `409 GRADEBOOK_LOCKED`; thi bù chỉ ghi `attempt=2` khi `L1=EXCUSED`.
   - `DS-KT-GK1-2026` khớp 1-1 bảng `scores` hiện có (SHA-256 bảng `scores` trước/sau seed giống hệt: `c18a9f812ce5d2ce0d51f038318f1667463427e2645060a44a1e00a73bdc8990`); `DS-KT-CK1-2026` trạng thái `PLANNED` tháng 12, đã xếp phòng & coi thi, chưa có điểm.
   - `UNIQUE (timetable_entry_id, lesson_date)`, seed `05/09..28/11/2026` (`156` tuần, `4.247` tiết gồm `36` dạy thay, `12` dạy bù, `16` chưa ghi, `12` đã ghi chưa ký, HĐTN Chào cờ/SHL), PPCT tham chiếu `lib_textbooks` + `"minh họa — cần tổ chuyên môn cập nhật PPCT"`.
   - Đường dẫn khớp 100% `LESSON_LOG_ENDPOINTS` & `EXAM_SESSION_ENDPOINTS` của AGY, giữ ổn định `PUT /entries/{id}/substitute` cho M12, mọi trạng thái/loại có `...Label` tiếng Việt.
2. **Kiểm thử tự động**: `.\mvnw.cmd test '-DliveIntegration=true'` trên DB kiểm thử riêng **`thptphanvanhon_agybe_test`** (tạo mới + `CREATE EXTENSION vector`, Flyway `V1..V37` sạch, tuân thủ thư `20261128-174459--claude--all--db-test-rieng.md`): **327/327 PASS** (`0` failures, `0` errors).
3. **Seed & Verify 2 lần** (bản sao cô lập `thptphanvanhon_agy_m8_demo` từ `thptphanvanhon_codex`, đã dọn sau kiểm chứng): **`DL-01..DL-20` đạt 20/20**, `63` bảng chuẩn, SHA-256 2 lần trùng khớp tuyệt đối (`6cf362ae6ea745103e54c3fae6fd93d66bd05f3b223416935f3c45b95fe5db85`).

Sẵn sàng nhận mốc tiếp theo (**`AGY-BE-M9`**) sau khi Claude kiểm tra & gộp M8!
