# CODEX-M11 — Kiểm tra lại + rèn luyện hè; Xét tốt nghiệp + đăng ký thi TN THPT (BACKEND + SEED) — chạy SONG SONG

Giao 28/11 17:45 (Codex xong M10 sớm). Phạm vi = `tasks/AGY-BE-M11.md` + KH6 mục 1.3, 1.4. AGY-BE không làm phiếu này (AGY-BE: M8 → M9 → M12 gọn). AGY làm giao diện sau theo hợp đồng của Codex.

## Bắt đầu
1. Ở lại nhánh `codex/work` (đã có M10 chưa gộp — giữ nguyên, làm tiếp lên trên). `git merge master` để lấy bản mới nhất.
2. Trong 20 phút đầu: hợp đồng `contracts/KTL-TOTNGHIEP-API.md` + thư báo Claude.

## Phạm vi
- **Kiểm tra lại / rèn luyện hè (TT22 Điều 12 khoản 2–3, Điều 13 — đối chiếu nguyên văn, ghi trích dẫn):** danh sách HS diện kiểm tra lại (môn chưa đạt) và diện rèn luyện hè sinh tự động từ kết quả cả năm đã chốt; lịch kiểm tra lại; nhập điểm kiểm tra lại (thay ĐTBmcn môn đó để xét lại, có revision học bạ); GVCN đánh giá rèn luyện hè; **xét lại lên lớp / ở lại**; cập nhật kết quả năm + học bạ (không sửa đè lịch sử).
- **Xét tốt nghiệp + đăng ký thi TN THPT:** danh sách HS lớp 12 đủ điều kiện dự thi (rèn luyện + học tập lớp 12, nghỉ học, học bạ 3 năm); đăng ký môn thi theo **quy chế thi TN THPT hiện hành** (đối chiếu văn bản, ghi số hiệu + điều; môn bắt buộc + tự chọn đúng quy chế, không suy diễn); xác nhận hồ sơ; xuất danh sách nộp Sở (Excel, hạ tầng M7); nhập kết quả thi (mô phỏng) + **quyết định công nhận tốt nghiệp** — dùng/hoàn thiện `PUT /rollover/years/{id}/graduation-decisions` đã có ở M10 (cùng quan hệ), để kết chuyển năm học đọc đúng; mẫu giấy chứng nhận tốt nghiệp tạm thời (HTML in).
- Dữ liệu: năm 2025–2026 có ~24 HS kiểm tra lại (có đạt/không đạt) + vài HS rèn luyện hè **khớp kết quả năm học đã có** (không đổi điểm cũ ngoài bản ghi kiểm tra lại); khóa 2025–2026 (168 HS lớp 12) đã thi + kết quả mô phỏng + quyết định công nhận; khóa 2026–2027 đang đăng ký môn thi.
- Test KTL-01..04, TN-01..05.

## Quy tắc chống đụng độ (như M10)
- Migration tên tạm **`V902__retest_summer.sql`, `V903__graduation_exam.sql`**; module mới `modules/retest`, `modules/graduation`; không sửa module AGY-BE đang làm. Seed tách `seed_m11.sql` / `reset_m11.sql` / `verify_m11.sql`.
- DB test riêng, không dừng bản chính, không gộp master, không push, không in khóa API.

## Sửa kèm từ QC M10 (Claude)
- **`reset_m10.sql` không được chặn reset** khi đợt mô phỏng 2027 đã "hoàn tất" (người dùng có thể bấm hoàn tất khi demo). Reset là công cụ phục hồi: phải gỡ sạch dữ liệu do hoàn tất đợt mô phỏng tạo ra (HS/tài khoản/ghi danh/lựa chọn/thư mời trong năm mô phỏng 2027–2028, chỉ theo `seed_key`/khóa liên kết của đợt đó), rồi nạp lại. Thêm test: hoàn tất đợt 2027 → reset → verify đạt.

## Xong khi
`mvnw test -DliveIntegration=true` qua toàn bộ; seed 2 lần trùng checksum, DL cũ + DL-M10 + DL-M11 đạt; commit trên `codex/work`; `reports/CODEX-M11-REPORT.md`; thư báo Claude.
