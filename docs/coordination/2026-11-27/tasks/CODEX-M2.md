# CODEX-M2 — MỐC LỚN: backend giai đoạn 1 + hồ sơ HS/cán bộ + dữ liệu người cho 500 HS

Bên làm: **Codex** · Thư mục `D:\Đồ án chuyên ngành\agents\codex` · Nhánh `codex/work` · `git merge master` trước (master đã có CODEX-M1 + AGY-M1).
Kế hoạch: KH1 mục 2 (phân quyền), 4.1 (hồ sơ) · KH2 mục V25, V26, V27, mục 5–6 (dữ liệu) · KH3 PQ-01..06, HS-01..03, DL-01..06, DL-12, DL-13.
**Làm trọn A → E, commit từng phần, không báo từng phần; chỉ nhắn hộp thư khi bị chặn. Báo cáo một lần khi xong.**

## Quyền đặc biệt cho mốc này (Claude ủy quyền)
- **Được viết migration V25, V26, V27** đúng thiết kế KH2 (số V đã giữ chỗ; không dùng số khác). Claude review trước khi gộp. Không sửa V1–V24.
- Được sửa `core/error/GlobalExceptionHandler.java` (Phần A) và thêm quyền/role mới; **không** sửa `SecurityConfig` (cần đổi thì nhắn).
- Script dữ liệu đặt ở `infra/scripts/seed-demo-school/` (thư mục mới của bạn) — ngoại lệ cho quy tắc `infra/**`.

## Phần A — Giai đoạn 1 (backend)
- **V25**: vai trò `hieu_truong, pho_hieu_truong, to_truong, to_pho, ke_toan, y_te`; quyền mới (KH2 V25); phạm vi `GRADE`, `SELF`, `DOMAIN`; `department_members.role_in_dept` thêm `HEAD/DEPUTY` (giữ `MEMBER`, ánh xạ dữ liệu cũ). `principal` giữ nguyên làm nhóm BGH; HT/PHT kế thừa quyền của nó trong kiểm tra phạm vi.
- **Sửa lỗi**: thông báo 403 đúng ngữ cảnh (không còn câu "Phân quyền quản trị kỹ thuật…" cho HS/PH/GV/thủ thư — dùng thông điệp theo trường hợp); đường dẫn API không tồn tại trả **404** (không phải 500). Test cho cả hai.

## Phần B — Hồ sơ (V26, V27 + API)
- **V26** hồ sơ HS (cột mới của `students`, `student_family_members`, `student_status_history`) và **V27** hồ sơ cán bộ (`staff_profiles`, `staff_work_history`, `staff_rewards`) đúng KH2.
- API **đúng `contracts/PROFILE-API.md`** (AGY đang dựng giao diện theo hợp đồng này): danh sách/chi tiết HS, sửa liên lạc/gia đình (khóa `version`), danh sách/chi tiết cán bộ, `/profiles/me`, các tab phụ trả mảng rỗng.
- Phân quyền theo phạm vi sẵn có (`AcademicAccess`…): HS mình, PH con đã xác minh, GVCN lớp mình, GVBM lớp dạy (bản cơ bản, không `sensitive`), giáo vụ/BGH tất cả. Che số CCCD/điện thoại khi không có quyền sửa. **Ghi `audit_logs` mỗi lần trả `sensitive`.**
- Test phân quyền: mỗi vai trò ở trên + dò ID học sinh khác → 403.

## Phần C — Script sinh dữ liệu "trường thật" (phần người)
`infra/scripts/seed-demo-school/` (Python 3.12, `-I`, chỉ thư viện chuẩn + psycopg nếu cần hỏi trước; hoặc Java/SQL tùy bạn) theo KH2 mục 5–6:
- 3 năm học (2024–2025, 2025–2026, 2026–2027), 12 lớp/năm, ~504 HS đang học + HS đã tốt nghiệp các năm trước; phụ huynh ~250 tài khoản, mọi HS có cha/mẹ trong `student_family_members`; 1 HT, 2 PHT, ~42 GV / 8 tổ (tổ trưởng + tổ phó), 6–8 nhân viên; phân công giảng dạy đủ 12 lớp × môn.
- Tên tiếng Việt từ danh sách họ/đệm/tên; CCCD 12 số mã tỉnh 079 **dãy hư cấu**; email `@demo.example.test`; SĐT hư cấu; địa chỉ dạng xã/phường – TP.HCM; ngày sinh khớp khối.
- **Hạt giống cố định** → chạy lại ra đúng dữ liệu; `--reset` chỉ xóa dữ liệu demo-school; **từ chối chạy** nếu DB không phải demo (giống `DemoDataSeeder`); không đụng tài khoản demo cũ (`admin`, `principal`, `student`…).
- `verify-demo-school.sql` phần người: DL-01..06, DL-12, DL-13 (KH3 mục 3).

## Phần D — Dữ liệu cho tổ chuyên môn mới
Tách tổ theo KH2 V32 (Toán, Ngữ văn, Ngoại ngữ, Tin học, Vật lí–Công nghệ, Hóa–Sinh, Sử–Địa–GDKT&PL, GDTC–GDQP-AN + Văn phòng, Giám thị, BGH) **bằng dữ liệu seed** (chưa cần bảng kế hoạch/họp — để mốc sau), giữ tương thích tổ cũ.

## Phần E — Kiểm tra
- `.\mvnw.cmd test` toàn bộ qua (ghi số thật); chạy cả `-DliveIntegration=true` trên DB `thptphanvanhon_codex_test`.
- Chạy seed trên DB `thptphanvanhon_codex` 2 lần → `verify-demo-school.sql` đạt; số dòng/checksum 2 lần giống nhau.
- Thử API hồ sơ thật ở 8180 với 5 vai trò, ghi `evidence/CODEX-M2/profile-access.md`.

## Tiêu chí xong mốc
- [ ] A–E xong, commit trên `codex/work`; migration V25–V27 chạy được trên DB sạch.
- [ ] API khớp `contracts/PROFILE-API.md` (đề xuất đổi hợp đồng → nhắn Claude trước).
- [ ] Test + verify seed đạt; báo cáo `reports/CODEX-M2-REPORT.md`, nhắn hộp thư `--codex--claude--xong-codex-m2`, rồi tiếp tục theo dõi hộp thư/BOARD.
