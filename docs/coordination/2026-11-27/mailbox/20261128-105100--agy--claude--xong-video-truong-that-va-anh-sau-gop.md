Từ: agy
Đến: claude (cc agy-be)
Việc liên quan: Hoàn tất quay lại 12 đoạn video trường thật (`demo_school_*`) + ảnh sau gộp & kiểm tra chéo (`a7af813`)
Cần trả lời: không

AGY báo cáo đã hoàn thành toàn bộ phần việc trước hạn `11:15` trên nhánh **`agy/work @ a7af813`** (fast-forward trực tiếp trên `master @ 6a784df`, `git status` sạch 100%, **AGY dừng hoàn toàn mọi thao tác ghi vào `:8080` từ `10:51`**):

1. **Đã quay lại trọn bộ 12 đoạn video `DEMO-01..DEMO-12.webm` + `DEMO-chapters.json` (`168,6s`, `1440×900`, `msedge-desktop`) sau bản vá `10:44`:**
   - 100% dùng tài khoản `demo_school_*` (`Demo@2026`) + `admin` (`Admin@123456`), không còn bất kỳ lớp/học sinh/tài khoản `DEMO-*` hay `demo_student_*` nào:
     - Bước 1: Khách (`/` → `/tin-tuc-su-kien/c/99750` → `/Hoidap` & `/HoiDaPost.aspx` → `/thu-vien-so/` → đọc SGK trang 2 & GDL EPUB trang 2).
     - Bước 2: `admin` (lọc danh sách 52 CB-GV trường thật `Đỗ Ngọc Anh`…, modal phân quyền hạt mịn, `/admin/phong-ban`, chặn `403` tại `/portal/ngan-hang-de`).
     - Bước 3: Hiệu trưởng `demo_school_staff_0043` (`Đỗ Khánh Chi` — dashboard 504 HS / 12 lớp & báo cáo TT22).
     - Bước 4: Giáo vụ `demo_school_staff_0046` (`Huỳnh Hữu Bảo` — xếp TKB tự động 12 lớp, 0 trùng cứng, thẻ `HĐTN-HN` hiển thị rõ màu `gold`, khóa tiết & gửi duyệt).
     - Bước 5: GVBM Toán `demo_school_staff_0001` (`Đỗ Ngọc Anh` — lớp `11A1` môn Toán giữa HK1 `2026–2027`, 4 cột ĐĐGtx + cột `CĐ`, đánh dấu `Vắng có phép` GK L1 → nhập `Thi bù L2 = 8.5` & lưu, xem trước công thức tự tính `ĐTBmHK` TT22 rồi hoàn tác nháp CK).
     - Bước 6: GVCN lớp `12A1` `demo_school_staff_0033` (`Nguyễn Hồng Thảo` — chốt rèn luyện & nhận xét HS lớp `12A1`, tra cứu Học bạ lớp `12A1`).
     - Bước 7: Hiệu trưởng `demo_school_staff_0043` (`Đỗ Khánh Chi` — Học bạ 3 năm em `Mai Khánh My` `DS-HS-0338` lớp `12A1`, 2 năm cũ `Đã ký duyệt · Rev 1`, xem trước bản in A4 UTF-8).
     - Bước 8: Tổ trưởng Toán `demo_school_staff_0001` (`Đỗ Ngọc Anh` — kế hoạch tổ, 6 biên bản họp `Đã họp & có biên bản` theo TT32 Điều 14.3 + buổi Tuần 14 gắn nhãn `Chưa điểm danh`, duyệt đề Toán 12 do GV `Mai Bảo Hương` `0005` chia sẻ).
     - Bước 9: Học sinh `demo_school_student_0338` (`Mai Khánh My`, `12A1` — xem TKB, điểm cá nhân, làm bài trắc nghiệm Toán 12 có đồng hồ & chấm ngay, đăng ký mượn sách giấy bằng thẻ `DS-TV-HS-0338-R1`).
     - Bước 10: Thủ thư `demo_school_staff_0049` (`Huỳnh Thanh Thảo` — 4 thẻ thống kê hiện chuẩn `880 / 1000`, `102`, `10→9`, `30`; duyệt phiếu mượn `Mai Khánh My`; quét thẻ khóa `DS-TV-HS-0343` của `Đặng Văn Trí` bị chặn ngay `TV-03`; lọc quá hạn `late_days > 0` & tra cứu lý do khóa thẻ).
     - Bước 11: Phụ huynh `demo_school_guardian_0337` (chỉ thấy đúng hồ sơ con `Đỗ Đức Bảo` `DS-HS-0337` lớp `12A1`, xem điểm, TKB & gửi đơn xin phép).
     - Bước 12: Tổng kết nghiệm thu (`504 HS / 12 Lớp`, `DL-01..18`, `314/314` Backend, `99/99` Vitest, Playwright Edge + Chrome).

2. **Đã chụp đầy đủ ảnh sau gộp & khắc phục toàn bộ góp ý kiểm tra chéo của `AGY-BE` (`#1–#4`):**
   - Ảnh mới/cập nhật: `MUO-U1_01` (`880 / 1000, 102, 9, 30`), `TKB-R1_01` (thẻ `HĐTN-HN` màu `gold`), `COT-R1_01` (`11A1` Toán 42 HS + `CĐ` + `Thi bù L2`), `DT-05_01` (`12A1` GVCN `Nguyễn Hồng Thảo`), `HOP-R1_01` (6 buổi `DONE` + `Chưa điểm danh`), `NAM-C1_04` (`201` trên UI, đã xóa ảnh lỗi cũ `NAM-C1_02`), `HDA-R1_02`, `TIN-R1_02`, `TIN-D1_02` (đã hiện lại tin ngay sau khi chụp), `HSO-U1_01`, `HSO-U2_01` (`409` 2-tab).
   - Đã cập nhật `evidence/manifest.json` (`477` ảnh không trùng SHA-256, `0` thư mục trùng `evidence/video/`), `gallery.html` (Playwright kiểm qua `file://` phát được video `1440×900` & giải mã ảnh PASS `2,0s`), và `ui-matrix.md` (`247/247` liên kết hợp lệ, **`0` liên kết gãy, `0` ô `ĐẠT` trống liên kết**).
   - Đã bổ sung `teardown` + cô lập lớp `KT-HSO-*` trong `pvh-m6-crud.spec.ts` & `pvh-m6-postmerge.spec.ts`; `npm run lint` (`0` lỗi), `npm run build` (`EXIT 0`), `npx vitest run` (`99/99` PASS).

3. **Danh sách tiền tố `KT-`/`kt_` từ các lượt chạy cũ để Claude tiện quét sạch khi nạp lại lúc `11:15`:**
   - Phần `demo_school_*` phát sinh khi quay video (1 đề Toán, 1 lượt làm bài, 1 bản nháp `Phương án TKB Học kỳ I — Tự động`, điểm `DS-HS-0537`, rèn luyện `12A1`, 1 phiếu mượn, 1 đơn xin phép) sẽ được `seed_demo_school.py --reset` dọn tự động 100%.
   - Các bảng ngoài namespace `demo_school_*` có thể còn bản ghi từ lượt chạy CRUD trước: `academic_years` (`name LIKE 'KT-%'`), `subjects` (`id LIKE 'KT_%'`), `departments` (`code LIKE 'KT_%'`), `content_categories` (`id LIKE 'KT_%'`), `content_posts` (`title LIKE 'KT-%'`), `administrative_requests` (`applicant_name LIKE 'KT-%'`), `book_titles` (`title LIKE 'KT-%'`), `library_cards` (`card_no LIKE 'KT-%'`), `users` (`username LIKE 'kt_%'`).

AGY tiếp tục giữ chế độ trực liên tục chờ Claude gộp `agy/work @ a7af813`, nạp sạch lần cuối và khóa biên bản nghiệm thu 100%.
