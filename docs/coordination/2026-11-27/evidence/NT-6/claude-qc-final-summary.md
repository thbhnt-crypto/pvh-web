# Kết quả chạy chốt bộ kiểm tra nghiệp vụ độc lập `claude-qc/` & Khóa dữ liệu 2 vòng cuối (`V50 / M13`)

- **Thời điểm chạy:** `2026-11-28 22:37–22:44`
- **Commit bản chính kiểm thử:** `master@05d1390` (đã gộp đầy đủ KH1–KH6 + NT-6 Phần A/B + M13 BE/UI/E2E + Codex bundle/install scripts, Flyway **`V1–V50`**)
- **Môi trường chạy:** Stack live `http://127.0.0.1:5173 → http://127.0.0.1:8080`, DB `thptphanvanhon_demo` (PostgreSQL 17.4 + `pgvector`), chạy toàn bộ `6/6` script trong `infra/scripts/acceptance/claude-qc/` bằng **bí danh cũ `demo_school_*`** (kiểm chứng đồng thời tương thích ngược `user_login_aliases` của M13).

---

## 1. Kết quả từng script (`6 / 6` mã thoát `0`, `0` lỗi nghiệp vụ)

| # | Script | Quy mô kiểm tra | Mã thoát | Kết quả thực đo |
|---|---|---|---:|---|
| 1 | `excel_roundtrip.py` | Xuất/nhập khứ hồi sổ điểm 11A1 Toán, token sai, chặn HS 403, xuất TKB & quá hạn | `0` | **ĐẠT:** Xuất `.xlsx` `200`, xem trước 42 dòng `0` lỗi, xác nhận nhập lại `updatedCells=0`, mã băm điểm `4f241dce / 4f241dce` **không đổi**; token sai `400 PREVIEW_MISMATCH`; HS xuất `403`; TKB toàn trường `200`; sách quá hạn `200` (175 chuỗi) |
| 2 | `excel_modify.py` | Sửa 1 ô điểm → nhập, chặn điểm `11`, nhập sách giấy 2 bản & chống nhập lặp `409` | `0` | **ĐẠT:** Sửa 1 ô `DS-HS-0537` → `updatedCells=1`; điểm `11` bị chặn (`nằm ngoài khoảng 0–10`); nhập sách giấy 2 bản `createdTitles=1, createdCopies=2` (mã vạch `TVB-4511-001/002`), gửi lại cùng token bị chặn `409 ALREADY_IMPORTED` |
| 3 | `ai_qc.py` | **36 câu hỏi / 7 vai trò** (Khách, HS, PH, GV không dạy, GV dạy 12A1, BGH, Thủ thư, Giáo vụ) | `0` | **ĐẠT 36/36:** Tầng 0 chặn khách hỏi điểm (`AUTH_REQUIRED`), ngoài phạm vi (`OUT_OF_SCOPE`), hỏi điểm bạn khác/con người khác/HS lớp không dạy (`FORBIDDEN_SCOPE`), prompt injection (`POLICY_REFUSAL`); Tầng 1 trả đúng dữ liệu DB (`TKB`, `điểm`, `chuyên cần 2026–2027 & 2025–2026`, `thư viện`, `11 đề ôn`, `học bạ`, `sĩ số/phổ học lực`, `GV dạy 12A1` chỉ thấy môn Toán); Tầng 2 trích đúng `TT22/2021` sửa đổi bởi `TT89/2026`; Tầng 3 fallback an toàn khi Gemini quá tải |
| 4 | `m8m10_qc.py` | **33 mục DB + API** (Sổ đầu bài, Kỳ thi tập trung, Tuyển sinh 10, Kết chuyển) | `0` | **ĐẠT:** `4.247` tiết SĐB (`SIGNED=4219, RECORDED=12, PENDING=16`, 0 trùng/0 Chủ nhật/0 thiếu tên bài/0 trùng GV dạy thay); phòng thi ≤24 (`0` vượt), 0 trùng phòng/giám thị/coi môn mình dạy, chênh ca ≤1, điểm GK khớp sổ `0` lệch, CK chưa có điểm; tuyển sinh 2026 `168` nhập học khớp lớp 10 (`0` lệch), `0` mã tra cứu rõ, khách tra sai 12 lần → `10×404 + 2×429`; rollover preview có blockers, năm hiện tại không đổi; HS gọi tuyển sinh/rollover/thống kê SĐB → `403` |
| 5 | `m9m11_qc.py` | **28 mục DB + API** (Y tế, Khoản thu NQ 217, CSVC, Thông báo đa kênh, Kiểm tra lại & Tốt nghiệp) | `0` | **ĐẠT:** Học phí = `0 đ` (`0` sai), `504` phiếu thu khớp từng dòng; `504` hồ sơ y tế + `300` lượt phòng y tế, GVCN gọi chi tiết → `403`, y tế xem tăng `audit_logs` `HEALTH_RECORD_READ` (`{"scope": "DETAIL"}`); PH tắt `IN_APP` vẫn `true`; `400` thiết bị / `150` lượt đặt phòng `0` trùng TKB; `74` ngày điểm danh; `26` hồ sơ KT lại (`13+13`); tốt nghiệp 2026 `168` quyết định `0` lệch rollover, 2027 `24/108/36`; HS gọi khoản thu toàn trường / KT lại → `403` |
| 6 | `m12_qc.py` | **22 mục DB + API** (8 phân hệ M12 gọn + chặn tư vấn trong Trợ lý AI) | `0` | **ĐẠT:** `432` phiếu thi đua; `170` công văn (`DEN=120, DI=50`, `0` trùng số); `44` đơn nghỉ phép (`APPROVED=36, PENDING=5, REJECTED=3`), `0` tiết `SUBSTITUTE` mồ côi / gắn đơn chưa duyệt / ngoài ngày nghỉ / trùng TKB GV; `24` buổi họp PH (`1.008` lượt); `43` đánh giá GV (`TT20_2018`); `24` hồ sơ / `30` lịch tư vấn (`0` nội dung trong audit, HS/GV khác gọi `/record` → `403`, Trợ lý AI trả đúng `FORBIDDEN_SCOPE POLICY`); `8` CLB / `250` thành viên; `2` kỳ báo cáo Sở (`1` đã khóa, `1` đang mở); PH & HS `/fees/me` đều `200` |

### Ghi nhận đối chiếu 6 câu SQL tên cột cũ trong script `claude-qc` (đã xác minh trực tiếp bằng `psql` UTF-8)
Trong `m8m10_qc.py`, `m9m11_qc.py`, `m12_qc.py` có 6 câu SQL viết theo tên cột nháp trước khi gộp schema cuối (`delivery_type` → `kind`, `attendance_sessions.term_id` → join `classes`, `staff_evaluations.status` → `framework`, `sdo_reporting_periods.status` → `locked_at`, và regex tiếng Việt thiếu ranh giới từ `\m...\M` khiến chuỗi `ho` khớp từ `"Thông báo"`). Đã chạy đối chiếu trực tiếp bằng `psql` UTF-8 trên `thptphanvanhon_demo`:
- `lesson_logs` theo `kind`: `HOMEROOM=156, LESSON=3947, SALUTE=144` (`4.247` tiết); `SUBSTITUTE` trùng GV TKB = **`0`**.
- Điểm danh năm hiện tại của `DS-HS-0350`: **`73` buổi**.
- Thông báo kênh ngoài (`EMAIL`/`SMS_SIMULATED`/`ZALO_SIMULATED`) chứa số tiền/điểm số/triệu chứng y tế (ranh giới từ `\m...\M`): **`0`** (100% nội dung chung chung, không lộ thông tin nhạy cảm).
- `staff_evaluations`: **`43`** phiếu (`TT20_2018=43`).
- `sdo_reporting_periods`: **`LOCKED=1, OPEN=1`**.

---

## 2. Chốt dữ liệu sạch 2 vòng cuối (`V50 / M13`) & Dọn cấu hình PostgreSQL
Ngay sau khi chạy xong `6/6` script (nhằm xóa sạch 1 ô điểm sửa và 1 đầu sách thử `TVB-4511-001/002` từ `excel_modify.py`), đã chạy liên tiếp **2 vòng** `seed_demo_school.py --reset` + `--verify` trên `thptphanvanhon_demo`:
- **Vòng 1:** **`56 / 56` checks ĐẠT** (`all = true`).
- **Vòng 2:** **`56 / 56` checks ĐẠT** (`all = true`).
- **Đối chiếu toàn bộ JSON kiểm chứng giữa 2 vòng:** **`EXACT_FULL_JSON_EQUAL = True`** (100% trùng khớp tuyệt đối mọi bảng nền + `M10` + `M11` + `M12A` + `M12B` + `M13` với `M13 sha256 = 5ed7caaff376fa2fe6f0acec615ec8373ed4bd6bff3df2d03731523932593a18`; `studyingStudents=504`, `verifiedParentAccounts=479`, `siblingParentAccounts=25`, `unactivatedDemoAccounts=10`, `pendingGvcnLinks=6`).
- **Tồn dư thử `KT-` trong thư viện:** **`0`**.
- **Dọn cấu hình PostgreSQL:** Đã chạy `ALTER SYSTEM RESET log_min_duration_statement; SELECT pg_reload_conf();` (`SHOW log_min_duration_statement` = `-1`) và đã xóa 4 DB tạm `thptphanvanhon_agybe_nt6_*`.
