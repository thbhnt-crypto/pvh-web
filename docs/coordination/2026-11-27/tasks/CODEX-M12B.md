# CODEX-M12B — M12 gọn, PHẦN B (Mức 3): Đánh giá GV + BDTX; Tư vấn tâm lý; CLB; Báo cáo thống kê Sở (BACKEND + SEED) — song song

Giao 28/11 18:25 (Codex xong M11 sớm). M12 gọn được **chia đôi**: AGY-BE làm Phần A (2.1–2.4: thi đua, văn thư + lịch công tác, nghỉ phép → dạy thay, họp PH) sau M9; **Codex làm Phần B (3.1–3.4)** ngay. Phạm vi + quy tắc bản gọn: đọc `tasks/AGY-BE-M12.md` (các dòng 3.1–3.4 và mục "Quy tắc bản gọn") + KH6 mục 1 (Mức 3) và mục 6.

## Bắt đầu
- Làm tiếp trên `codex/work` (M11 chưa gộp — giữ nguyên). `git merge master` trước.
- Hợp đồng `contracts/VAN-HANH-B-API.md` trong 20 phút đầu (AGY làm UI theo đó; AGY-BE sẽ viết `VAN-HANH-A-API.md` cho Phần A — thống nhất quy ước chung: `summary` 3–5 số cho dải thẻ, `...Label` tiếng Việt, phân trang giống nhau).

## Phạm vi (đủ chức năng chính, có dữ liệu, ít màn hình phụ)
- **3.1 Đánh giá chuẩn nghề nghiệp GV + BDTX:** đối chiếu nguyên văn văn bản hiện hành về chuẩn nghề nghiệp GV phổ thông (TT20/2018 hoặc văn bản thay thế nếu có) và BDTX (TT19/2019 hoặc thay thế) — ghi số hiệu + điều; không chắc → "thông lệ — cần thầy cô xác nhận". GV tự đánh giá theo tiêu chí, HT đánh giá → xếp mức; ghi giờ BDTX, tổng giờ/năm so mức yêu cầu. Seed: 2025–2026 đánh giá đủ GV; 2026–2027 BDTX đang tích lũy.
- **3.2 Tư vấn tâm lý:** đặt lịch (HS hoặc GVCN giới thiệu), hồ sơ tư vấn **chỉ người tư vấn + HT xem** (audit mọi lượt đọc, không lưu nội dung vào audit), trạng thái đã đặt → đã tư vấn. HS chỉ thấy lịch của mình, **không** thấy hồ sơ. Seed ~30 lượt nội dung giả lập chung chung.
- **3.3 CLB:** danh sách CLB (người phụ trách, lịch sinh hoạt), HS đăng ký/rời, người phụ trách điểm danh buổi. Seed 8 CLB, ~250 lượt, vài buổi.
- **3.4 Báo cáo thống kê Sở:** 4 biểu tính trực tiếp từ dữ liệu (sĩ số khối/giới/dân tộc; học lực–rèn luyện; CB-GV theo trình độ; CSVC — dùng bảng M9 nếu đã gộp, chưa có thì phòng học + điểm nối), xem + xuất Excel (`ExcelStyleKit`), khóa kỳ = lưu snapshot. Seed: kỳ đầu năm 2026–2027 (mở) + cuối năm 2025–2026 (đã khóa). Lớp `DEMO-12A1/12A2` (dữ liệu demo gốc) **loại khỏi** số liệu báo cáo Sở, ghi chú lý do.

## Quy tắc
- Migration tên tạm **`V904__teacher_eval_counseling.sql`, `V905__clubs_reports.sql`**; module mới `modules/staffeval`, `modules/counseling`, `modules/clubs`, `modules/sdoreports`; không sửa module AGY-BE đang làm; seed tách `seed_m12b.sql`/`reset_m12b.sql`/`verify_m12b.sql`.
- Tài khoản: dùng `demo_school_staff_*` có sẵn; nếu cần vai trò "tư vấn tâm lý" mà chưa có thì thêm trong migration, ghi tên tài khoản vào báo cáo.
- ≥ 3 test tích hợp mỗi phân hệ (đúng quyền + sai quyền + 1 quy tắc nghiệp vụ); `POSTGRES_TEST_DB=thptphanvanhon_codex_test`; seed 2 lần trùng checksum; không dừng bản chính, không gộp master, không push.
- Xong: commit, `reports/CODEX-M12B-REPORT.md`, thư báo Claude.
