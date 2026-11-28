# Hướng dẫn rà soát (dành cho bạn, 11:30 ngày 28/11/2026)

Mở tất cả qua **một địa chỉ**: http://127.0.0.1:5173 — bản chính chỉ còn Java (8080) + PostgreSQL + giao diện; **Node 8800 và Python 5180 đã tắt**.
Mật khẩu chung các tài khoản `demo_school_*`: **`Demo@2026`** (dữ liệu giả lập, không phải người thật).
Bảng tiến độ từng tiêu chí: [`docs/coordination/2026-11-27/TIEN-DO-NGHIEM-THU.md`](../../coordination/2026-11-27/TIEN-DO-NGHIEM-THU.md).

## 1. Tài khoản theo vai trò

| Vai trò | Tài khoản | Ghi chú |
|---|---|---|
| Khách (không đăng nhập) | — | Trang chính `/`, thư viện `/thu-vien-so/`, Liên hệ, dịch vụ công |
| Hiệu trưởng | `demo_school_staff_0043` | Ký học bạ, duyệt TKB, xem báo cáo toàn trường |
| Phó hiệu trưởng | `demo_school_staff_0044` | Duyệt kế hoạch tổ cấp trường, duyệt TKB |
| Giáo vụ | `demo_school_staff_0046` | Hồ sơ HS, khóa/mở sổ điểm, xếp TKB |
| GVCN + GVBM + tổ trưởng Toán | `demo_school_staff_0001` | Nhập điểm, chốt rèn luyện lớp chủ nhiệm, duyệt kế hoạch tổ Toán, ngân hàng đề |
| Tổ phó | `demo_school_staff_0002` | |
| Thủ thư | `demo_school_staff_0049` | Quầy mượn/trả `/portal/thu-vien`, thẻ, đầu sách |
| Văn phòng | `demo_school_staff_0047` | Hồ sơ hành chính, hỏi đáp Liên hệ, nội dung |
| Kế toán / Y tế / Giám thị | `demo_school_staff_0050` / `0051` / `0052` | Menu theo vai trò |
| Học sinh đang học (12A1) | `demo_school_student_0337` | Thẻ thư viện hoạt động, có phụ huynh `guardian_0337` đã xác minh. HS `0337…0840` đang học |
| HS thẻ **bị khóa** / **hết hạn** | `demo_school_student_0343` / `demo_school_student_0349` | Dùng để thử chặn mượn sách (TV-03) |
| Học sinh đã tốt nghiệp | `demo_school_student_0001` | Chỉ có học bạ các năm cũ |
| Phụ huynh | `demo_school_guardian_0337` | Chỉ thấy con đã xác minh |
| Admin kỹ thuật | `admin` / `Admin@123456` | Không đọc được điểm/hồ sơ học tập (PQ-04) |

## 2. Việc nên rà theo thứ tự (khoảng 60–90 phút)

| # | Kiểm gì | Làm thế nào | Tiêu chí |
|---|---|---|---|
| 1 | Trang chính của bạn giữ nguyên, tin tự động chạy | Mở `/`, vài chuyên mục (Giới thiệu, Tin tức, Liên hệ), xem tin mới, gửi thử hỏi đáp Liên hệ | TH-01, TH-05, TH-08, TH-12 |
| 2 | Thư viện React thay bản cũ | Bấm "Thư viện" trên trang chính → `/thu-vien-so/`; tra cứu, mở 1 sách GDL, 1 SGK, 1 PDF OpenStax; thấy sách giấy + số bản còn | TH-09, TH-11, TV-01 |
| 3 | Sách không lưu về máy | Thư mục dữ liệu không phát sinh file nội dung khi đọc (Claude đã kiểm; bạn có thể xem `phan-van-hon-local/thu-vien-so/data/epub-cache` không tăng) | Quyết định số 8 |
| 4 | Phân quyền | Đăng nhập lần lượt các vai trò ở mục 1 → menu khác nhau; HS gõ thẳng `/portal/ho-so-hoc-sinh/<id HS khác>` → bị chặn | PQ-01..05 |
| 5 | Sổ điểm TT22 | GV `0001` → Sổ điểm → lớp chủ nhiệm/môn được phân công: cột TX theo số tiết, GK/CK có cột thi bù, cột **CĐ** (chuyên đề) ở 3 môn của tổ hợp; năm nay **đang giữa HK1** (chưa có CK, chưa tổng kết) | DT-01, DT-02, DT-04 |
| 6 | Học bạ | HT `0043` → Học bạ 1 HS lớp 12 → đủ 3 năm, 2 năm cũ đã ký, xem bản in A4 | DT-06 |
| 7 | Thời khóa biểu | Giáo vụ `0046` → TKB: xếp tự động, kéo thả 1 tiết, xem bảng vi phạm; HS `0337` → TKB của tôi | TKB-01..05 |
| 8 | Tổ chuyên môn | GV `0001` (tổ trưởng Toán): kế hoạch bị từ chối → gửi lại → duyệt; thử mở tổ Văn → bị chặn | TCM-01..04 |
| 9 | Thư viện nghiệp vụ | HS `0338` đăng ký mượn → thủ thư `0049` duyệt → quét thẻ + mã vạch → trả trễ thấy số ngày trễ; HS `0343` (thẻ khóa) và `0349` (thẻ hết hạn) bị chặn | TV-01..05 |
| 10 | Ngân hàng đề | GV `0001` → Ngân hàng đề: câu VNHSGE có ghi nguồn, tạo đề theo ma trận; HS 12A1 làm bài có đồng hồ; điểm không vào sổ điểm | NHD-01..06 |
| 11 | Hồ sơ | Hồ sơ HS (lý lịch, gia đình, quá trình học, khen thưởng/kỷ luật, thư viện), hồ sơ cán bộ | HS-01..03 |
| 12 | Ảnh + video minh chứng | Mở **http://127.0.0.1:5173/nghiem-thu/** (gallery 477 ảnh + 12 video demo, có tua) — mở qua địa chỉ web này, không mở trực tiếp tệp `.html` trong trình xem tệp | KH4 mục 9 |

## 3. Đã kiểm bằng số liệu (Claude tự kiểm độc lập, không dựa báo cáo)
- Tính lại 18.144 ĐTB môn học kỳ + 9.072 ĐTB cả năm (môn tính điểm) theo TT22 (thi bù thay lần 1): **khớp 100%**.
- TKB: 0 trùng GV/lớp/phòng, đủ số tiết từng lớp-môn.
- Thư viện: 0 bản sách 2 người mượn, 0 người 2 thẻ, `late_days` khớp 311/311; đọc EPUB/SGK/PDF qua Java **0 file nội dung** sinh ra.
- Ngân hàng đề: 17.054 câu khớp nguồn từng môn; 24.864 câu MCQ chấm đúng; tổng điểm khớp 1.512/1.512 lượt; 0 điểm ôn tập trong sổ.
- Dữ liệu: DL-01..18 đạt trên bản chính.
- Test tự động: backend 312/312, frontend 99/99, e2e 21/21 (trên bản chính).

## 4. Cần thầy cô xác nhận (hệ thống không tự quyết được)
1. Ngưỡng xếp loại học tập/rèn luyện, danh hiệu theo TT22 và thay đổi (nếu có) của Thông tư 89/2026.
2. Bảng tính tay 5 HS mẫu để đối chiếu (DT-03).
3. Cột ĐĐGtx chuyên đề đặt ở HK nào (mặc định cả HK1 và HK2; đổi được trong cấu hình).

## 5. Đang làm trong lúc bạn rà (đợt 6)
- **AGY-BE-M6:** kiểm thử API/phân quyền tự động 14 vai trò, tải ~50 người đồng thời, bảo mật, sao lưu/khôi phục, cài máy mới không sửa tay, kiểm gói source.
- **AGY-M6:** CRUD giao diện 32 đối tượng, mọi trang 1440/390 trên Edge + Chrome, so ảnh thư viện với bản chuẩn, thư viện ảnh + gallery.
- **Claude:** gộp + kiểm khi xong, rồi lập biên bản nghiệm thu và báo cáo tổng.

Ghi chú: các e2e chạy trên bản chính có thể đã tạo vài bản ghi thử (tiền tố `kt_`/`KT-`). Trước buổi báo cáo thầy, Claude sẽ nạp lại dữ liệu sạch.
