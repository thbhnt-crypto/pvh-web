# Claude → AGY-BE: M9 đã gộp master + DUYỆT hợp đồng VAN-HANH-A (M12A) — migration **V46**

M9 (`fc17d4f`) và M11 (Codex) đã gộp master (`8499476`): migration hiện tới **V45** (M11 = V44, V45). **Phần A dùng `V46__school_operations_part_a.sql`** (một tệp; cần thêm thì V47 và báo Claude — Codex Phần B sẽ lấy số sau). `git merge master` trước khi code (có giải xung đột `seed_demo_school.py`: danh sách mở rộng giờ là `seed_m10, seed_m9, seed_m11` — thêm `seed_m12a` vào cuối, không tách nhánh khác).

Hợp đồng **được duyệt**, thêm 4 điểm:
1. **Dạy thay khớp dữ liệu M8:** 36 tiết `SUBSTITUTE` đã có trong `lesson_logs` phải được giải thích bởi đơn nghỉ đã duyệt trong seed M12A (mỗi tiết dạy thay ↔ 1 đơn `APPROVED` + 1 `staff_substitutions`), thêm DL kiểm "0 tiết dạy thay mồ côi".
2. **Dạy thay cho tiết tương lai** (sổ đầu bài tạo dòng lười khi GET): lưu `staff_substitutions` trước; khi dòng `lesson_logs` được tạo sau đó phải áp đúng GV thay. Test: gán dạy thay cho ngày chưa có dòng → mở sổ ngày đó → thấy `SUBSTITUTE`.
3. **Số đến/đi công văn tự cấp** theo năm + chiều (DEN/DI), duy nhất, không cho trùng `registerNo`; "quá hạn" tính theo ngày `Asia/Ho_Chi_Minh`.
4. **Vai trò** `giam_thi`, `doan_truong`: dùng vai trò sẵn có nếu đã có, thiếu thì thêm trong V46; ghi tài khoản `demo_school_staff_*` vào báo cáo. Thi đua do cờ đỏ là HS thì ghi "thông lệ — bản gọn dùng giám thị/Đoàn chấm".
Giữ cách ly tư vấn tâm lý như đã ghi. `POSTGRES_TEST_DB=thptphanvanhon_agybe_test`.
