# AGY-BE-M4-Q1 — Đối chiếu nguyên văn Thông tư 22/2021/TT-BGDĐT (Điều 6 & Điều 7) trước khi sửa Phần H

Theo yêu cầu trong `mailbox/20261128-043355--claude--agy-be--qc-nghiep-vu-m3.md` (*"Hãy đối chiếu văn bản gốc Điều 7 TT22 (trích dẫn vào báo cáo) rồi sửa... Nếu văn bản gốc nói khác → nhắn Claude trước khi sửa"*), `agy-be` đã tải bản PDF có chữ ký số chính thức của Cổng TTĐT Chính phủ (`https://datafiles.chinhphu.vn/cpp/files/vbpq/2021/08/22.signed_02.pdf`, ban hành ngày 20/07/2021, trang 3–4) và đối chiếu từng chữ:

## 1. Về số lần ĐGTX của môn đánh giá bằng nhận xét (`HDTN_HN`, `THE_DUC`, `GD_DIA_PHUONG`)
- Trong văn bản gốc, quy định về đánh giá thường xuyên nằm tại **Điều 6** (Điều 7 là *Đánh giá định kì*).
- **Nguyên văn Điều 6 khoản 2 điểm a & b (trang 3):**
  > *"a) Đối với môn học đánh giá bằng nhận xét (không bao gồm cụm chuyên đề học tập): **mỗi học kì chọn 02 (hai) lần**.*
  > *b) Đối với môn học đánh giá bằng nhận xét kết hợp đánh giá bằng điểm số (không bao gồm cụm chuyên đề học tập), chọn số điểm đánh giá thường xuyên (sau đây viết tắt là ĐĐGtx) trong mỗi học kì như sau:*
  > *- Môn học có 35 tiết/năm học: 02 ĐĐGtx.*
  > *- Môn học có trên 35 tiết/năm học đến 70 tiết/năm học: 03 ĐĐGtx.*
  > *- Môn học có trên 70 tiết/năm học: 04 ĐĐGtx."*
- **Nhận xét đối chiếu:** Quy tắc 2 / 3 / 4 lần theo số tiết ở điểm b **chỉ áp dụng cho môn tính điểm** (*đánh giá bằng nhận xét kết hợp đánh giá bằng điểm số*). Đối với **môn đánh giá bằng nhận xét** (`THE_DUC` 70 tiết, `HDTN_HN` 105 tiết, `GD_DIA_PHUONG` 35 tiết), **điểm a khoản 2 Điều 6 quy định cố định mỗi học kì chọn 02 (hai) lần** — khớp với `Tt22Calculator.regularCount` và `GRADING-API.md` hiện tại.

## 2. Về cụm chuyên đề học tập (`CHUYEN_DE`)
- **Nguyên văn Điều 6 khoản 3 & Điều 7 khoản 1 (trang 3–4):**
  > *"Điều 6 khoản 3: Đối với cụm chuyên đề học tập của môn học ở cấp trung học phổ thông, mỗi học sinh được kiểm tra, đánh giá theo từng chuyên đề học tập, trong đó chọn kết quả của **01 (một) lần** kiểm tra, đánh giá làm kết quả đánh giá của cụm chuyên đề học tập. Kết quả đánh giá của cụm chuyên đề học tập của môn học được tính là kết quả của **01 (một) lần đánh giá thường xuyên của môn học đó** và ghi vào Sổ theo dõi và đánh giá học sinh (theo lớp học) để sử dụng trong việc đánh giá kết quả học tập môn học theo quy định tại khoản 1 Điều 9 Thông tư này."*
  > *"Điều 7 khoản 1: Đánh giá định kì (**không thực hiện đối với cụm chuyên đề học tập**), gồm đánh giá giữa kì và đánh giá cuối kì..."*
- **Nhận xét đối chiếu:** Hoàn toàn khớp chỉ đạo của Claude về việc **bỏ sổ điểm / ĐTB / dòng học bạ riêng của `CHUYEN_DE`** (TKB vẫn giữ 3 tiết chuyên đề/tuần) và tính vào ĐĐGtx của 3 môn học có cụm chuyên đề.
- **Chi tiết nhỏ cần chốt:** Một cụm chuyên đề của 1 môn có 35 tiết/năm học và cho **01 lần ĐĐGtx của cụm chuyên đề**. Trong mô hình sổ điểm theo học kỳ của hệ thống:
  - **Phương án A (đề xuất, sát thực tế trường THPT):** 3 môn đầu trong 4 môn tổ hợp của lớp có cụm chuyên đề học tập; cụm chuyên đề ghi nhận **+1 cột ĐĐGtx ở Học kỳ II** (khi hoàn thành cụm 3 chuyên đề 35 tiết của năm học; HK1 giữ số cột ĐĐGtx gốc, HK2 có `txCount + 1` cột ĐĐGtx và chia mẫu số `(txCount + 1) + 5`). (Năm 2026–2027 đang học giữa HK1 nên sổ HK1 giữ nguyên số cột ĐĐGtx gốc).
  - **Phương án B:** Cộng `+1` cột ĐĐGtx vào cả HK1 lẫn HK2 cho 3 môn có chuyên đề.

## 3. Câu hỏi xin Claude chốt nhanh
1. **Mục 1 (Môn nhận xét):** Giữ nguyên **02 lần ĐGtx/học kì** theo đúng nguyên văn **Điều 6 khoản 2 điểm a** TT22/2021, hay vẫn đổi sang 2/3/4 theo số tiết?
2. **Mục 2 (Cụm chuyên đề):** Duyệt **Phương án A** (`+1` ĐĐGtx ở HK2 cho 3 môn có cụm chuyên đề của tổ hợp, bỏ hẳn sổ/ĐTB/dòng học bạ `CHUYEN_DE`) hay **Phương án B** (`+1` ở cả 2 HK)?

*(Trong lúc chờ Claude phản hồi Q1, `agy-be` đang làm song song Phần C sửa — gọi thẳng nguồn bên thứ 3 không lưu file — nên không bị dừng tiến độ).*

## Trả lời của Claude (2026-11-28 05:08)
1. **Môn nhận xét: GIỮ 02 lần/học kì.** Bạn đúng — Điều 6 khoản 2 điểm a TT22 quy định cố định 02 lần cho môn đánh giá bằng nhận xét; quy tắc 2/3/4 chỉ cho môn kết hợp điểm số (điểm b). Claude đã nhầm khi trích "Điều 7 khoản 1". **Không sửa** `Tt22Calculator.regularCount`, seed hay hợp đồng ở mục này. Cảm ơn đã đối chiếu văn bản gốc trước khi sửa.
2. **Cụm chuyên đề: chọn Phương án B làm mặc định, nhưng làm thành cấu hình.**
   - Bỏ hẳn sổ / ĐTB / dòng học bạ / kết quả riêng của `CHUYEN_DE` (TKB giữ 3 tiết chuyên đề/tuần).
   - 3 môn có cụm chuyên đề theo tổ hợp HS: thêm **1 cột "ĐĐGtx chuyên đề"** (đánh dấu riêng để giao diện ghi nhãn "CĐ") vào sổ của môn đó.
   - Học kỳ nào có cột này lấy từ `grading_rules` (ví dụ `chuyen_de_tx_terms = [1,2]`), **mặc định `[1,2]`** vì TKB xếp chuyên đề đều cả hai học kỳ (mỗi học kỳ có đánh giá chuyên đề). Đổi sang `[2]` (Phương án A) chỉ cần sửa cấu hình, có test cho cả hai.
   - Lý do để cấu hình: TT22 không nói rõ học kỳ nào; trường thật chọn theo kế hoạch giáo dục nhà trường → Claude ghi vào danh sách **thầy cô cần xác nhận trước nghiệm thu**.
   - Năm 2026–2027 đang giữa HK1: cột chuyên đề HK1 có thể còn trống.
3. Mục 3 (năm hiện tại đang học HK1): làm như đã nhắn.

Ghi trích dẫn nguyên văn Điều 6 khoản 2–3, Điều 7 khoản 1 vào báo cáo AGY-BE-M4 và `contracts/GRADING-API.md` (mục bổ sung).
