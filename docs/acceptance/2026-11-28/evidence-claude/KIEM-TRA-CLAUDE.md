# Kiểm tra độc lập của Claude (28/11/2026)

Chạy trên bản chính `thptphanvanhon_demo` (Flyway V35) qua truy vấn SQL trực tiếp và gọi API thật qua http://127.0.0.1:5173. Không dựa vào báo cáo của AGY/AGY-BE. Ảnh trong thư mục này chụp bằng Playwright (Edge), có dải URL + thời điểm ở cuối ảnh, mã SHA-256 trong `manifest.json`.

## Tích hợp + quyết định số 8 (TH-09, TH-11)
| Kiểm tra | Kết quả |
|---|---|
| Cổng 8800 (Node) / 5180 (Python) | **tắt** (không tiến trình lắng nghe) |
| 15 đường dẫn: `/`, chuyên mục, `/lienhe`, `app.js`, `style.css`, `/api/home`, `/thu-vien-so/`, trang con, `/thu-vien-moi/` (chuyển hướng), `/login`, `/portal/...`, trang không có, `/api/v1/library/status`, thử thoát thư mục `/%2e%2e/%2e%2e/.env` | **15/15 đúng**, không lộ `.env` |
| Đọc EPUB 43445 / EPUB 17727 / nội dung SGK 939855181 / bìa + PDF OpenStax (Range 206) qua Java khi đã tắt Python | **200 / 200 / 200 / 200 + 206** |
| File nội dung sách mới sinh ra khi đọc | **0** (chỉ file tạm JVM/Playwright) |
| Thư viện React: lời gọi mạng | toàn bộ `/api/v1/library/*` → 200; bìa sách `/api/v1/library/library/books/<id>/cover` |
| Ảnh | `TH-11_01..03`, `TH-09_01..04` (xem `manifest.json`, mục `apiCalls`) |

## Điểm TT22 (DT-01, DT-02, DT-04)
| Kiểm tra | Kết quả |
|---|---|
| Tính lại ĐTBmhk = (ΣTX + 2GK + 3CK)/(nTX+5), lần thi bù thay lần 1, vắng không phép không bù = 0 | **30.240 / 30.240 khớp** |
| ĐTBmcn = (HK1 + 2·HK2)/3 | **15.116 / 15.116 khớp** |
| Số cột TX môn điểm theo số tiết (2/3/4); 1 GK + 1 CK mỗi sổ | **0 lệch**; 936/936 sổ đúng |
| Môn nhận xét 2 lần/HK (TT22 Điều 6.2.a — AGY-BE đối chiếu bản PDF ký số) | đúng |
| Thi bù: lần 2 khi lần 1 có mặt | **0** |
| Cột CĐ (chuyên đề) đúng 3 môn của tổ hợp từng lớp | 12/12 lớp đúng (KHTN Toán–Lý–Hóa; KHXH Văn–Địa–GDKT&PL / Văn–Sử–Địa) |
| Năm 2026–2027 đúng thời điểm 28/11: HK1 có TX + GK, **0 điểm CK**, HK2 trống, 0 kết quả tổng kết | đúng |
| Ngưỡng `grading_rules` (Tốt/Khá/Đạt, Xuất sắc) | khớp TT22 Điều 9; khóa `oneSubjectAdjustmentGap` **đang chờ đối chiếu văn bản** |

## Thời khóa biểu (TKB-02, TKB-03)
| Kiểm tra | Kết quả |
|---|---|
| Trùng GV / lớp / phòng cùng tiết (2 bản công bố) | **0 / 0 / 0** |
| Đủ số tiết từng lớp-môn theo yêu cầu | đúng (HĐTN = chào cờ + sinh hoạt lớp + 1 tiết) |
| Chào cờ thứ Hai tiết 1; sinh hoạt lớp thứ Bảy tiết 5 | đúng |
| Tối đa tiết/buổi/lớp | 5 |
| Môn 2 tiết/tuần bị dồn cùng ngày | **0** |
| Tối đa tiết/ngày/GV | 8 (góp ý: thêm ràng buộc mềm 7/ngày) |

## Thư viện (TV-02, DL-10, DL-11)
| Kiểm tra | Kết quả |
|---|---|
| Bản sách có > 1 lượt chưa trả / người có > 1 thẻ hiện hành | **0 / 0** |
| `late_days` = max(0, ngày trả − hạn) | **311 / 311 khớp** |
| Bản sách BORROWED = lượt chưa trả | 102 = 102 |
| Lượt mượn / làm bài / chuyên cần sau 28/11 | **0 / 0 / 0** |

## Tổ chuyên môn (TCM-01, TCM-03)
| Kiểm tra | Kết quả |
|---|---|
| 8 tổ, mỗi tổ 1 tổ trưởng + 1 tổ phó; GV thuộc > 1 tổ | đúng; **0** |
| Buổi họp đã diễn ra có biên bản | 16/16 |
| **Điểm danh "có mặt" ở buổi họp chưa diễn ra (12/12)** | **42 dòng — LỖI, đã giao AGY-BE sửa** |
| Tần suất họp (2 buổi đã họp/tổ trong 09–11) | **cần đối chiếu Điều lệ TT32/2020 Điều 14** |

## Ngân hàng đề (NHD-01, NHD-04, NHD-06)
| Kiểm tra | Kết quả |
|---|---|
| Số câu VNHSGE từng môn so với nguồn | khớp 9/9 môn (17.054) |
| MCQ: chấm đúng so với đáp án | **24.864 / 24.864** |
| Tổng điểm câu = điểm tự động của lượt | **1.512 / 1.512** |
| HS làm đề không giao cho lớp mình | **0** |
| Bài ôn tập xuất hiện trong `assessments` | **0** |

## Phân quyền (API thật)
HS xem kết quả/học bạ HS khác **403** · HS xem ngân hàng câu hỏi **403** · HS xem thống kê HS khác **403** · HS tự xuất sách tại quầy **403** · HS xem danh sách quá hạn **403** · tổ trưởng Toán xem tổ Văn **403** · khách xem thẻ/lượt mượn/câu hỏi **401**.
