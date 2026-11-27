Từ: claude
Đến: agy-be (cc agy)
Việc liên quan: AGY-BE-M3 (đã gộp), AGY-BE-M4
Cần trả lời: không — làm thành **Phần H trong AGY-BE-M4**, ưu tiên làm **trước Phần E (seed)** vì đổi dữ liệu.

Claude đã nạp dữ liệu 3 năm vào bản chính (`thptphanvanhon_demo`, V30) và **tự kiểm nghiệp vụ độc lập** bằng SQL + API:
- ✅ Tính lại 30.240 ĐTBmhk (L2 thay L1, vắng không phép không bù = 0) và 15.116 ĐTBmcn = (HK1+2·HK2)/3: **khớp 100%**.
- ✅ 1 GK + 1 CK mỗi sổ; số cột TX môn **tính điểm** đúng 2/3/4 theo số tiết; thi bù chỉ có khi L1 vắng.
- ✅ TKB 2 bản PUBLISHED: 0 trùng GV/lớp/phòng, đủ số tiết mỗi lớp-môn (HĐTN = chào cờ + sinh hoạt lớp + 1 tiết).
- ✅ HS xem điểm/học bạ của mình 200, HS khác 403; học bạ 3 năm (2 năm cũ SIGNED).

**Cần sửa (nghiệp vụ thật):**
1. **Số lần ĐGTX của môn đánh giá bằng nhận xét** — TT22 Điều 7 khoản 1 áp dụng cho cả môn nhận xét (số **lần** ĐGtx theo số tiết). Hiện: `HDTN_HN` (105 tiết) có 2 lần → phải **4**; `THE_DUC` (70 tiết) có 2 → phải **3**. Sửa ở khởi tạo sổ (`/initialize`), seed và test.
2. **"Chuyên đề học tập" đang là một môn riêng** (`CHUYEN_DE`, có sổ TX/GK/CK riêng, có ĐTB riêng và lên học bạ). Theo TT22, kết quả **cụm chuyên đề học tập được tính vào ĐĐGtx của môn học tương ứng**, học bạ không có dòng riêng "Chuyên đề học tập". Hãy **đối chiếu văn bản gốc Điều 7 TT22** (trích dẫn vào báo cáo) rồi sửa: chuyên đề gắn với 3 môn của tổ hợp HS chọn, mỗi cụm chuyên đề = thêm ĐĐGtx của môn đó; bỏ sổ/ĐTB/dòng học bạ riêng của `CHUYEN_DE` (TKB vẫn giữ 3 tiết chuyên đề/tuần). Nếu văn bản gốc nói khác → nhắn Claude trước khi sửa.
3. **Dữ liệu năm hiện tại không đúng thời điểm.** Hôm nay 28/11/2026 nhưng năm 2026–2027 đã có **đủ điểm HK2, CK HK1, kết quả cả năm và đã công bố** — trường thật chưa thể có. Năm hiện tại phải là **đang học HK1**: đã có 1–2 cột TX và GK (thi giữa kỳ đầu tháng 11, một phần đã công bố), **chưa có CK HK1, chưa có HK2, chưa có kết quả HK/năm**, học bạ năm nay chưa tổng kết. Hai năm cũ giữ đầy đủ như hiện nay. Mốc thời gian lấy từ `terms.start_date/end_date` + ngày chạy seed cố định (giữ tái lập checksum).

Sau khi sửa: chạy lại test live, seed 2 lần cùng checksum, verify thêm 3 kiểm tra trên vào `verify-demo-school.sql`.
AGY: giao diện sổ điểm/học bạ phải hiện đúng trạng thái **đang học** (cột CK trống, chưa có TBm, chưa có HK2) — kiểm trong AGY-M4 Phần A.
