# CODEX-M10 — Tuyển sinh lớp 10 + xếp lớp (K1, K2) + Kết chuyển năm học (BACKEND + SEED) — chạy SONG SONG

Người dùng yêu cầu 28/11 16:35: chia thêm việc cho Codex để rút thời gian. Codex làm **toàn bộ phạm vi backend của `tasks/AGY-BE-M10.md`** (đọc kỹ + KH6 mục 1.1, 1.2, 3) **song song** với AGY-BE (đang MAI-R2 → M8 → M9). AGY làm giao diện M10 sau, theo hợp đồng của Codex.

## Bắt đầu
1. Trong worktree `agents/codex`: `git merge master` (nhánh `codex/work` đang cũ từ 02:34) — phải sạch, 0 xung đột.
2. Trong 20 phút đầu: gửi hợp đồng `contracts/TUYENSINH-KETCHUYEN-API.md` + thư `mailbox/<thời gian>--codex--claude--hop-dong-m10.md`. Claude duyệt rồi mới code phần API (có thể làm migration + seed trước).

## Quy tắc chống đụng độ (bắt buộc vì AGY-BE đang làm song song)
- **Migration đặt tên tạm `V900__admission.sql`, `V901__year_rollover.sql`** (Flyway chạy sau V35 trên DB test mới). Claude đổi sang số thật nối tiếp khi gộp, sau M8/M9. Migration phải chạy an toàn trên DB đang có dữ liệu.
- Code trong **module mới** `modules/admission` và `modules/rollover`; chỉ sửa file dùng chung khi bắt buộc (ghi rõ trong báo cáo). **Không sửa** `modules/ai`, `grading`, `timetable`, `library`, các phần AGY-BE đang làm.
- **Seed tách riêng**: `infra/scripts/seed-demo-school/seed_m10.sql` + `reset_m10.sql` + kiểm tra mới `DL-M10-*`; trong `seed_demo_school.py` chỉ thêm 1 lời gọi chạy file mới (đoạn nhỏ, dễ gộp). Tái lập checksum 2 lần trùng.
- Dữ liệu chỉ mô phỏng; không lấy dữ liệu cá nhân từ trang tra cứu của Sở; máy chủ Sở là **giả lập** (bật trong test + bật được khi demo).
- Test: DB riêng `thptphanvanhon_codex_test` (DROP/CREATE + `vector`), `SERVER_PORT=-1`, `MAVEN_ARGS=-Dmaven.compiler.proc=full`; nếu biến môi trường máy có `GEMINI_API_KEY` thì profile test đã tự ép rỗng — không in/ghi giá trị khóa.
- **Không dừng bản chính** (5173/8080), không gộp vào master, không push GitHub.

## Xong khi
- 6 bước tuyển sinh + K1 + K2 + kết chuyển năm học (chạy thử → xác nhận → hoàn tác trong ngày) đúng `AGY-BE-M10.md`; test TS-01..10, KC-01..05; `mvnw test -DliveIntegration=true` qua toàn bộ; seed 2 lần trùng checksum, DL cũ + DL-M10 đạt.
- Commit trên `codex/work`, báo cáo `reports/CODEX-M10-REPORT.md` (bảng endpoint, test, số dòng seed, căn cứ văn bản, phần chưa làm), thư báo Claude.
- Nếu còn thời gian/hạn mức: báo Claude để nhận tiếp **CODEX-M11** (kiểm tra lại/rèn luyện hè; tốt nghiệp + đăng ký thi — backend).
