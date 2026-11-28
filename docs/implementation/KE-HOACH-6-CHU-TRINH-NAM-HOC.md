# Kế hoạch 6 — Bổ sung đầy đủ theo chu trình năm học trường THPT (28/11/2026)

Người dùng: "lên 1 plan bổ sung đầy đủ để làm thêm, **tất cả phải có dữ liệu**". Đi sau [Kế hoạch 5](KE-HOACH-5-BO-SUNG.md) (Excel, trợ lý AI, sổ đầu bài, kỳ thi, y tế, khoản thu, CSVC, thông báo). Cùng quy tắc: dữ liệu mô phỏng như thật (không dữ liệu người thật), phân quyền vai trò + phạm vi, căn cứ văn bản ghi rõ (không có văn bản → "thông lệ, cần thầy cô xác nhận"), mỗi phân hệ có hợp đồng API, test, e2e, ảnh minh chứng, tiêu chí nghiệm thu, dữ liệu seed tái lập (checksum) + kiểm tra DL.

## 1. Danh sách phân hệ

### Mức 1 — Chu trình năm học (thiết yếu)
| # | Phân hệ | Chức năng | Dữ liệu mô phỏng | Tiêu chí |
|---|---|---|---|---|
| 1.1 | **Tiếp nhận HS lớp 10 trúng tuyển + xếp lớp đầu năm** | Xem mục 3 (thiết kế chi tiết) | Đợt tuyển sinh 2026–2027 **đã hoàn tất** (khớp 168 HS lớp 10 hiện có + HS không nhập học/rút hồ sơ) + **file mẫu đợt 2027–2028** để demo chạy lại toàn bộ quy trình trên "đợt mô phỏng" xóa được | TS-01..08 |
| 1.2 | **Kết chuyển năm học mới** | Mở năm học mới (năm + 2 HK), xét điều kiện (sổ điểm khóa, học bạ ký, tổng kết xong), **lên lớp** 10→11, 11→12 giữ tổ hợp, **ở lại lớp** chuyển xuống lớp cùng khối năm sau, **lớp 12 tốt nghiệp → ra trường** (trạng thái GRADUATED), chép phân công/GVCN có thể sửa, đóng năm cũ chỉ đọc; chạy thử (xem trước số HS mỗi lớp mới) rồi mới xác nhận; có hoàn tác trong ngày | Năm 2024–2025 → 2025–2026 → 2026–2027 đã kết chuyển (log lịch sử); năm 2027–2028 chạy thử được | KC-01..05 |
| 1.3 | **Kiểm tra lại + rèn luyện trong hè** (TT22 Điều 13–14) | Danh sách HS diện kiểm tra lại (môn chưa đạt) / rèn luyện hè; lịch kiểm tra lại; nhập điểm kiểm tra lại (thay ĐTBmcn môn đó để xét lại); GVCN/Đoàn đánh giá rèn luyện hè; **xét lại lên lớp / ở lại**; cập nhật học bạ có revision | Năm 2025–2026: 24 HS kiểm tra lại (có đạt/không đạt), vài HS rèn luyện hè | KTL-01..04 |
| 1.4 | **Xét tốt nghiệp + đăng ký dự thi TN THPT** | Danh sách HS lớp 12 đủ điều kiện dự thi (học bạ 3 năm, rèn luyện, nghỉ học), đăng ký môn thi (Toán, Văn + 2 môn tự chọn theo quy chế hiện hành — đối chiếu quy chế thi), xác nhận hồ sơ, xuất danh sách nộp Sở (Excel), nhập kết quả thi + xét công nhận tốt nghiệp (mô phỏng), cấp giấy chứng nhận tốt nghiệp tạm thời (mẫu in) | Khóa 2025–2026 (168 HS) đã thi + kết quả mô phỏng; khóa 2026–2027 đang đăng ký môn thi | TN-01..05 |

### Mức 2 — Vận hành hằng tuần
| # | Phân hệ | Chức năng | Dữ liệu | Tiêu chí |
|---|---|---|---|---|
| 2.1 | **Thi đua nề nếp lớp** | Tiêu chí chấm (đi trễ, đồng phục, vệ sinh, trật tự, sổ đầu bài A/B/C/D…, điểm cộng phong trào); cờ đỏ/giám thị/Đoàn chấm theo ngày; tổng hợp tuần, xếp hạng, công bố chào cờ thứ Hai; nối điểm sổ đầu bài (KH5) | 12 tuần (05/09–28/11) × 12 lớp, mỗi ngày vài lượt chấm | TD-01..04 |
| 2.2 | **Văn thư + lịch công tác tuần** | Sổ công văn đến/đi (số, ký hiệu, cơ quan, trích yếu, tệp), giao xử lý (người chủ trì, hạn), theo dõi trễ hạn; lịch công tác tuần BGH/toàn trường (nội bộ) | ~200 công văn đến, ~80 đi, 12 tuần lịch công tác | VT-01..04 |
| 2.3 | **Nghỉ phép cán bộ → dạy thay** | GV xin nghỉ (loại, lý do, minh chứng) → tổ trưởng → PHT duyệt; hệ thống gợi ý GV dạy thay (cùng môn, không trùng TKB, ít tiết dạy thay nhất); ghi vào sổ đầu bài (KH5) + thống kê tiết dạy thay | ~60 đơn nghỉ, có dạy thay | NP-01..03 |
| 2.4 | **Họp phụ huynh** | Lịch họp theo lớp/khối (đầu năm, giữa kỳ, cuối kỳ), thư mời (thông báo đa kênh KH5), PH xác nhận tham dự, điểm danh, biên bản + ý kiến PH, theo dõi xử lý ý kiến | Họp đầu năm + giữa HK1 cho 12 lớp | HP-01..03 |

### Mức 3 — Đầy đủ hơn
| # | Phân hệ | Chức năng | Dữ liệu | Tiêu chí |
|---|---|---|---|---|
| 3.1 | **Đánh giá chuẩn nghề nghiệp GV + bồi dưỡng thường xuyên** | GV tự đánh giá theo tiêu chí chuẩn (TT20/2018), tổ trưởng/HT đánh giá, xếp mức; kế hoạch + giờ bồi dưỡng thường xuyên, chứng nhận | Năm 2025–2026 đã đánh giá đủ 42 GV; BDTX đang tích lũy | DG-01..03 |
| 3.2 | **Tư vấn tâm lý học đường** | Đặt lịch tư vấn (HS/PH/GVCN giới thiệu), hồ sơ tư vấn **bảo mật cao** (chỉ người tư vấn + HT; audit), chuyên đề tư vấn tập thể | ~40 lượt tư vấn (nội dung giả lập chung chung) | TV2-01..03 |
| 3.3 | **Câu lạc bộ, ngoại khóa** | CLB (người phụ trách, lịch sinh hoạt), HS đăng ký, điểm danh, hoạt động ngoại khóa/trải nghiệm theo khối, nối thi đua | ~10 CLB, ~300 lượt tham gia | CLB-01..03 |
| 3.4 | **Báo cáo thống kê gửi Sở** | Bộ báo cáo đầu năm/giữa kỳ/cuối năm (sĩ số theo khối/giới/dân tộc, học lực–rèn luyện, CB-GV theo trình độ, CSVC) xuất Excel theo mẫu biểu thường dùng; khóa số liệu kỳ báo cáo | Kỳ đầu năm 2026–2027 + cuối năm 2025–2026 | BC-01..03 |

## 2. Không làm
Kết nối **có tài khoản** vào hệ thống quản lý của Sở (CSDL ngành, SMAS, vnEdu, phân hệ tuyển sinh dành cho trường) — chưa có API/tài khoản: làm sẵn bộ kết nối (K2) + máy chủ giả lập, dùng nhập/xuất file; chữ ký số pháp lý; thi tốt nghiệp thật; trích xuất kết quả cá nhân từ trang tra cứu của Sở (ghi rõ trong báo cáo).

## 3. Thiết kế chi tiết: Tiếp nhận HS lớp 10 trúng tuyển (1.1)

**Bối cảnh thật (TP.HCM):** Sở GD&ĐT tổ chức thi tuyển lớp 10, công bố danh sách trúng tuyển theo trường; HS **xác nhận nhập học** trong thời hạn; trường tiếp nhận hồ sơ, cho HS **chọn tổ hợp môn** (CT 2018), **xếp lớp** và bắt đầu năm học. Hệ thống trường không nối thẳng hệ thống của Sở → **nhập file danh sách** Sở cung cấp.

**Quy trình trong hệ thống (6 bước, vai trò giáo vụ + BGH):**
1. **Tạo đợt tuyển sinh** (năm học, chỉ tiêu, số lớp dự kiến, các tổ hợp mở + chỉ tiêu mỗi tổ hợp, hạn xác nhận nhập học, hạn chọn tổ hợp).
2. **Nhập danh sách trúng tuyển từ Excel** (dùng hạ tầng nhập có xem trước của M7): mã hồ sơ, SBD, họ tên, ngày sinh, giới tính, dân tộc, trường THCS, điểm 3 môn + tổng, nguyện vọng trúng tuyển, SĐT/email PH (giả lập). Xem trước báo lỗi từng dòng (trùng SBD/mã hồ sơ, ngày sinh sai khối, thiếu trường), xác nhận → tạo **hồ sơ tuyển sinh** trạng thái `TRUNG_TUYEN`.
3. **Xác nhận nhập học + nộp hồ sơ:** PH/HS dùng **mã tra cứu** (gửi qua thông báo) để xác nhận nhập học trên trang công khai (không cần tài khoản), hoặc giáo vụ ghi nhận tại trường; **checklist hồ sơ giấy** (học bạ THCS, giấy khai sinh, bằng/giấy chứng nhận TN THCS, ảnh) → `DA_NHAP_HOC` / `KHONG_NHAP_HOC` (quá hạn hoặc rút hồ sơ, có lý do).
4. **Khảo sát chọn tổ hợp:** HS chọn tổ hợp ưu tiên 1–2 (+ cụm chuyên đề nếu trường cho chọn); hệ thống hiện chỉ tiêu còn lại; quá chỉ tiêu → xét theo điểm tuyển sinh rồi chuyển nguyện vọng 2 (quy tắc cấu hình được, ghi rõ để thầy cô xác nhận).
5. **Xếp lớp tự động** (xem trước, chỉnh tay kéo thả, rồi xác nhận): mỗi lớp **cùng một tổ hợp**, sĩ số cân bằng (chênh ≤ 2), cân bằng nam/nữ và điểm đầu vào, không xếp HS cùng trường THCS quá tập trung (tùy chọn), giữ yêu cầu đặc biệt (anh chị em, khuyết tật). Kết quả: lớp 10A1..10An + GVCN gán từ phân công.
6. **Hoàn tất tiếp nhận:** tạo **mã HS**, gắn mã định danh, tạo **hồ sơ học sinh** (dùng phân hệ hồ sơ hiện có, lý lịch lấy từ hồ sơ tuyển sinh), **tài khoản HS** + **mời PH đăng ký liên kết** (luồng phụ huynh hiện có), ghi `enrollments`, `student_subject_choices`; in danh sách lớp, thẻ HS, xuất Excel; thông báo PH lớp + GVCN.

**Kết nối thông tin tuyển sinh bên ngoài (người dùng chốt 28/11):**
- **(K1) Tự động lấy thông tin tuyển sinh công khai của Sở:** thêm nguồn vào bộ đọc tin tự động hiện có (cùng cơ chế 14 nguồn, chạy định kỳ, mất mạng hiện bản đã lưu): thông báo + lịch tuyển sinh lớp 10, chỉ tiêu các trường, **điểm chuẩn** khi Sở công bố (trang công khai của Sở GD&ĐT TP.HCM và ts10.hcm.edu.vn — chỉ phần công bố chung). Hiển thị mục **"Tuyển sinh lớp 10"** trên trang chính (dẫn nguồn, thời điểm lấy) + bảng điểm chuẩn các năm; trợ lý AI dùng được làm nguồn công khai. Không có dữ liệu cá nhân.
- **(K2) Bộ kết nối danh sách trúng tuyển:** giao diện nguồn dữ liệu `AdmissionSource` với 2 cách: **nhập file Excel** (mặc định, đang dùng thật) và **API** (cấu hình địa chỉ + khóa do Sở cấp trong `.env`, để trống thì tắt). Kèm **máy chủ "Sở giả lập"** (chạy trong test và bật được khi demo) trả danh sách trúng tuyển đợt mô phỏng 2027–2028 → demo bước 2 bằng cả file lẫn API; dữ liệu hai cách cho kết quả giống nhau (có test). Ghi nhật ký mỗi lần đồng bộ, chống nhập trùng (mã hồ sơ/SBD).
- **(Không làm) Trích xuất tự động kết quả cá nhân** từ trang tra cứu điểm thi của Sở (nhập SBD lấy điểm): dữ liệu cá nhân, trang dành cho thí sinh, vi phạm điều khoản sử dụng + quy định bảo vệ dữ liệu cá nhân → ghi rõ lý do trong báo cáo.
- Tiêu chí bổ sung **TS-09** (thông tin tuyển sinh công khai tự cập nhật, có nguồn + thời điểm, mất mạng vẫn hiện bản lưu) và **TS-10** (kết nối API qua máy chủ Sở giả lập: đồng bộ được, chống trùng, kết quả khớp nhập file).

**Phân quyền:** giáo vụ thao tác, BGH duyệt kết quả xếp lớp, GVCN xem lớp mới khi đã công bố; trang xác nhận nhập học công khai chỉ trả trạng thái của đúng mã tra cứu (không lộ danh sách).
**Dữ liệu:** đợt 2026–2027 đã hoàn tất: ~185 trúng tuyển → 168 nhập học (khớp đúng 168 HS lớp 10 hiện có, 4 lớp × 42, 4 tổ hợp), ~17 không nhập học (có lý do); điểm tuyển sinh phân bố hợp lý. Đợt **mô phỏng 2027–2028** có file mẫu ~180 HS để demo chạy lại 6 bước (xóa được, không ảnh hưởng dữ liệu năm hiện tại).
**Tiêu chí TS-01..10** (TS-09, TS-10 ở trên): nhập file đúng/sai dòng; xác nhận nhập học bằng mã tra cứu (đúng/sai mã, quá hạn); chỉ tiêu tổ hợp; xếp lớp cùng tổ hợp, sĩ số chênh ≤ 2; hồ sơ HS + tài khoản tạo đúng, không trùng mã; PH liên kết được; số liệu khớp `enrollments`; phân quyền.

## 4. CSDL
V43 tuyển sinh · V44 kết chuyển năm học (nhật ký, ảnh chụp trước kết chuyển) · V45 kiểm tra lại/rèn luyện hè · V46 tốt nghiệp · V47 thi đua nề nếp · V48 văn thư + lịch công tác · V49 nghỉ phép CB · V50 họp PH · V51 đánh giá GV + BDTX · V52 tư vấn tâm lý · V53 CLB/ngoại khóa · V54 kỳ báo cáo thống kê. (Số thực tế nối tiếp V36–V42 của KH5; chạy an toàn trên DB đang có dữ liệu.)

## 5. Lộ trình (sau KH5)
| Mốc | Nội dung | Ước lượng |
|---|---|---|
| M10 | Mức 1: tuyển sinh + xếp lớp (kèm K1 thông tin tuyển sinh công khai, K2 bộ kết nối + máy chủ Sở giả lập); kết chuyển năm học | ~2,5 giờ |
| M11 | Mức 1: kiểm tra lại/rèn luyện hè; tốt nghiệp + đăng ký thi | ~1,5 giờ |
| M12 (gộp M13, bản gọn) | Mức 2 + Mức 3: thi đua nề nếp; văn thư + lịch công tác; nghỉ phép CB → dạy thay; họp PH; đánh giá GV + BDTX; tư vấn tâm lý; CLB; báo cáo thống kê Sở — **bản gọn** (mục 6) | ~2,5 giờ |
| NT-6 | Nghiệm thu bổ sung: test, e2e, ảnh, quét vai trò, kiểm tra chéo, nạp lại sạch, cập nhật biên bản + báo cáo kỹ thuật + hướng dẫn rà soát | ~1 giờ |
Mỗi mốc: hợp đồng API trong 15 phút đầu → Claude duyệt; kiểm tra chéo AGY ↔ AGY-BE; Claude kiểm nghiệp vụ độc lập bằng số liệu trước khi gộp.

## 6. Điều chỉnh 28/11 16:30 — gộp M12 + M13 thành bản gọn
Người dùng duyệt gộp để rút ~1,5–2 giờ. 8 phân hệ Mức 2 + Mức 3 làm trong **một mốc M12 (~2,5 giờ)**. Mỗi phân hệ **đủ chức năng chính, có dữ liệu, đúng phân quyền**, nhưng **ít màn hình phụ**: 1 trang chính (dải thẻ số + bảng + ngăn kéo chi tiết + hộp thoại tạo/sửa); migration gộp 1–2 tệp; dữ liệu giảm nhưng không trống; mỗi phân hệ 2–3 tiêu chí (bỏ tiêu chí màn hình phụ).
Bỏ trong bản gọn (ghi vào báo cáo): cấu hình tiêu chí thi đua qua giao diện; duyệt nhiều bước (nghỉ phép chỉ PHT duyệt, tổ trưởng xem); tệp đính kèm thật (chỉ lưu tên tệp); tư vấn tập thể; hoạt động ngoại khóa theo khối; trang thống kê riêng. Phạm vi chi tiết: `coordination/2026-11-27/tasks/AGY-BE-M12.md`.
