# Kế hoạch 3 — Đầu ra và nghiệm thu "trường thật"

Cập nhật 27/11/2026. Mô tả **khi hoàn thiện, dự án phải có gì** và **kiểm tra bằng cách nào** để duyệt và báo cáo giảng viên.
Cách chạy kiểm thử và gom ảnh minh chứng cho các tiêu chí dưới đây: [Kế hoạch 4 — Kiểm thử tổng thể](KE-HOACH-4-KIEM-THU-TONG-THE.md).
Đi kèm [Kế hoạch 1 — Thiết kế hệ thống](KE-HOACH-1-THIET-KE-HE-THONG.md) và [Kế hoạch 2 — Thiết kế CSDL](KE-HOACH-2-THIET-KE-CSDL.md).

> Mọi mục bên dưới hiện ở trạng thái **CHƯA LÀM**. Một mục chỉ được đánh **ĐẠT** khi có bằng chứng thật (log, ảnh chụp, kết quả truy vấn, video). Không dựng số liệu hoặc màn hình giả.

---

## 1. Sản phẩm bàn giao cuối cùng

| # | Sản phẩm | Nội dung | Dùng để |
|---|---|---|---|
| 1 | **Website chạy được** | Trang chính + thư viện số (giao diện của bạn) + cổng nội bộ cho 15+ vai trò, một lệnh khởi động, chạy trên máy mới theo hướng dẫn | Demo trực tiếp |
| 2 | **Database "trường thật"** | Schema V1–V35 + dữ liệu mô phỏng ~500 HS, 3 năm học, sinh lại được bằng một lệnh | Chứng minh hệ thống chạy với quy mô thật |
| 3 | **Mã nguồn** | Frontend, backend, script seed, script xếp TKB, script nhập VNHSGE | Chấm code |
| 4 | **Bộ kiểm thử + kết quả** | Unit test, integration test, e2e trình duyệt, kiểm tra phân quyền, kiểm tra dữ liệu | Chứng minh đúng |
| 5 | **Báo cáo kỹ thuật** | Cập nhật `docs/handover/BAO-CAO-KY-THUAT.md`: bài toán, kiến trúc, CSDL, phân quyền, thuật toán TKB, công thức TT22, kết quả kiểm thử, hạn chế | Nộp thầy |
| 6 | **Sơ đồ** | ERD, sơ đồ kiến trúc, sơ đồ luồng (mượn sách, nhập điểm → học bạ, xếp TKB, ra đề → làm bài → chấm) | Đưa vào báo cáo và slide |
| 7 | **Slide thuyết trình** | 15–20 trang | Bảo vệ |
| 8 | **Video demo** | Quay liên tục theo kịch bản mục 4, mỗi vai trò một đoạn | Nộp kèm, phòng khi demo trực tiếp lỗi |
| 9 | **Biên bản nghiệm thu** | Bảng mục 6 đã điền ĐẠT/CHƯA ĐẠT + bằng chứng | Duyệt trước khi báo cáo |
| 10 | **Hướng dẫn cài đặt + tài khoản demo** | Cài trên máy mới, danh sách tài khoản theo vai trò | Thầy tự chạy thử |

---

## 2. Tiêu chí nghiệm thu chức năng

Mỗi tiêu chí phải kiểm được, có câu trả lời ĐẠT hoặc CHƯA ĐẠT.

### 2.0 Tích hợp trang chính và thư viện số
| Mã | Tiêu chí |
|---|---|
| TH-01 | `http://127.0.0.1:5173/` và `/thu-vien-so/` hiện đúng giao diện của bạn; một lệnh `native-demo.ps1 -Action Start` khởi động đủ mọi phần |
| TH-02 | Đã lưu bản chuẩn trong `docs/baseline/`: danh sách chức năng, JSON mọi API, ảnh mọi trang (máy tính + điện thoại) |
| TH-03 | Mỗi API đã chuyển sang Java trả JSON **khớp bản chuẩn** (trừ trường thời gian); có báo cáo so sánh từng API |
| TH-04 | Ảnh chụp lại các trang sau khi chuyển **không lệch** so với ảnh chuẩn (hoặc liệt kê chỗ lệch có chủ đích) |
| TH-05 | Tin tự động: 10 chuyên mục đều có tin lấy mới trong 10 phút gần nhất; tắt mạng thì vẫn hiện tin cũ kèm dấu bản lưu; bật lại thì tự lấy mới |
| TH-06 | Một tài khoản trường dùng cho cả thư viện; HS mượn sách số, đọc, tải lại trang vẫn giữ tiến độ, trả sách |
| TH-07 | Thủ thư quản trị thư viện bằng vai trò `thu_thu`; không còn tài khoản quản trị riêng của thư viện |
| TH-08 | Hỏi đáp ở trang Liên hệ: gửi được khi đúng mã chống spam, bị chặn khi sai hoặc gửi quá nhiều; văn phòng xem và trả lời được |
| TH-09 | Thư viện đã chạy bằng React: đủ các trang (trang chủ, danh mục, chi tiết, đọc sách, SGK, học liệu, hướng dẫn, tài khoản, quản trị); dùng CSS và trình đọc của bạn; **không còn tải file nào từ dlib.vn** (kiểm bằng nhật ký mạng của trình duyệt); danh sách "khác có chủ đích" đã được duyệt |
| TH-12 | Trang chính HTML hiện đúng trạng thái đăng nhập ("Xin chào…"); menu trang chính và thư viện giống nhau; test Playwright đi xuyên suốt trang chính → thư viện → đăng nhập → mượn, đọc → quay lại trang chính vẫn đăng nhập → cổng nội bộ đều qua |
| TH-10 | Gói source không chứa `library.sqlite`, `library-admin-access.txt`, cache, `.env` |
| TH-11 | Khi đã chuyển xong: **tắt Node và Python** mà trang chính + thư viện vẫn chạy đủ (đọc EPUB, trang SGK, PDF OpenStax); hệ thống **không lưu file nội dung sách** (kiểm thư mục dữ liệu và DB: chỉ có thông tin sách) |

### 2.1 Phân quyền
| Mã | Tiêu chí |
|---|---|
| PQ-01 | Mỗi vai trò đăng nhập chỉ thấy menu và tab của mình (đối chiếu ma trận ở Kế hoạch 1, mục 2.3) |
| PQ-02 | HS gọi thẳng API hồ sơ/điểm của HS khác → 403; dò 500 mã → chỉ đọc được của mình |
| PQ-03 | PH chỉ thấy con đã xác minh; GV chỉ thấy lớp/môn được phân công; tổ trưởng chỉ duyệt trong tổ |
| PQ-04 | Admin kỹ thuật không đọc được điểm/hồ sơ học tập |
| PQ-05 | Thông báo 403 đúng ngữ cảnh; đường dẫn không tồn tại trả 404 |
| PQ-06 | Xem dữ liệu nhạy cảm (CCCD, chính sách) có ghi `audit_logs` |

### 2.2 Hồ sơ
| Mã | Tiêu chí |
|---|---|
| HS-01 | Hồ sơ HS hiển thị đủ các nhóm: lý lịch, gia đình, quá trình học, điểm, chuyên cần, khen thưởng/kỷ luật, thư viện |
| HS-02 | Hồ sơ BGH/GV đủ: lý lịch, trình độ, hạng chức danh, chức vụ, quá trình công tác, phân công, TKB cá nhân |
| HS-03 | Chuyển lớp một HS → lịch sử ghi lại, điểm cũ giữ nguyên |

### 2.3 Điểm TT22 và học bạ
| Mã | Tiêu chí |
|---|---|
| DT-01 | Sổ điểm có cột TX theo đúng số tiết (2/3/4 cột), GK và CK có cột thi bù |
| DT-02 | Vắng có phép + thi bù → dùng điểm thi bù; vắng không phép không thi bù → 0 |
| DT-03 | **Tính tay 5 HS mẫu** (Excel) khớp hệ thống: ĐTB môn HK, ĐTB cả năm, xếp loại học tập, danh hiệu |
| DT-04 | Môn đánh giá bằng nhận xét chỉ có Đạt/Chưa đạt, không có điểm số |
| DT-05 | GVCN chốt rèn luyện; khóa sổ xong GV không sửa được điểm nếu không qua yêu cầu sửa điểm |
| DT-06 | Học bạ HS lớp 12 hiển thị đủ 3 năm, HT ký duyệt, xuất PDF đúng mẫu |

### 2.4 Thời khóa biểu
| Mã | Tiêu chí |
|---|---|
| TKB-01 | Bấm "Xếp tự động" ra TKB cho 12 lớp trong vòng 1 phút |
| TKB-02 | **0 vi phạm ràng buộc cứng**: không GV nào dạy 2 lớp cùng tiết, không lớp nào trùng tiết (kiểm bằng truy vấn ở mục 3) |
| TKB-03 | Mỗi lớp-môn đủ số tiết/tuần theo CT 2018 |
| TKB-04 | Có bảng vi phạm ràng buộc mềm; chỉnh tay một tiết rồi xếp lại không bị đè |
| TKB-05 | HS/PH thấy TKB lớp mình; GV thấy TKB cá nhân |

### 2.5 Tổ chuyên môn
| Mã | Tiêu chí |
|---|---|
| TCM-01 | 8 tổ có tổ trưởng, tổ phó, thành viên |
| TCM-02 | Kế hoạch đi đủ luồng: nháp → tổ trưởng duyệt → PHT duyệt; bị từ chối thì quay về nháp kèm ghi chú |
| TCM-03 | Tạo lịch họp, ghi biên bản, điểm danh người dự |
| TCM-04 | Báo cáo chuyên môn tổng hợp đúng số kế hoạch, số buổi họp, số đề đã chia sẻ |

### 2.6 Thư viện và thẻ
| Mã | Tiêu chí |
|---|---|
| TV-01 | Tra cứu sách thấy số bản còn; đăng ký mượn → thủ thư duyệt → giao sách ghi ngày mượn và hạn trả |
| TV-02 | Trả sách cập nhật trạng thái bản sách; trả quá hạn ghi đúng số ngày trễ |
| TV-03 | Vượt số sách tối đa hoặc thẻ bị khóa/hết hạn → không cho mượn |
| TV-04 | Cấp, gia hạn, khóa, cấp lại thẻ; thẻ cũ bị vô hiệu khi cấp lại |
| TV-05 | Tra cứu thẻ theo mã, họ tên, lớp; xem lịch sử mượn của một HS |
| TV-06 | Danh mục sách đồng bộ được từ API thư viện của bạn |

### 2.7 Ngân hàng đề
| Mã | Tiêu chí |
|---|---|
| NHD-01 | Đã nhập dữ liệu VNHSGE: số câu từng môn khớp file nguồn; có ghi nguồn |
| NHD-02 | GV tạo đề từ ngân hàng câu hỏi và tải lên file đề; phân loại môn/khối/HK/loại đề |
| NHD-03 | Chia sẻ trong tổ, tổ trưởng duyệt |
| NHD-04 | HS làm bài có giờ; trắc nghiệm tự chấm đúng; GV chấm tự luận |
| NHD-05 | Thống kê phổ điểm, tỉ lệ đúng từng câu khớp dữ liệu |
| NHD-06 | Điểm ôn tập **không** xuất hiện trong sổ điểm chính thức |

---

## 3. Kiểm tra dữ liệu "trường thật"

Chạy bằng truy vấn SQL; kết quả chụp lại đưa vào biên bản.

| Mã | Kiểm tra | Kỳ vọng |
|---|---|---|
| DL-01 | Số HS đang học, số lớp, sĩ số từng lớp | ~504 HS, 12 lớp, 38–45 HS/lớp |
| DL-02 | HS thiếu trường bắt buộc (họ tên, ngày sinh, mã HS, mã định danh, địa chỉ, cha/mẹ) | **0** |
| DL-03 | Ngày sinh khớp khối (lớp 10 sinh năm 2011, lớp 11 năm 2010, lớp 12 năm 2009) | 100% (trừ vài trường hợp lưu ban có chủ đích) |
| DL-04 | Mã HS, mã định danh, CCCD, email trùng nhau | **0** |
| DL-05 | Cán bộ: đủ HT, 2 PHT, 8 tổ trưởng, 8 tổ phó; mỗi GV thuộc một tổ | Đúng |
| DL-06 | Lớp-môn chưa có GV phân công | **0** |
| DL-07 | Số cột TX của mỗi HS-môn-HK đúng quy định | 100% |
| DL-08 | Kết quả lưu trong bảng `*_results` khớp tính lại từ `scores` | 100% khớp |
| DL-09 | TKB trùng GV / trùng lớp (truy vấn GROUP BY) | **0** |
| DL-10 | Bản sách có hơn 1 lượt mượn chưa trả; người có hơn 1 thẻ đang hoạt động | **0** |
| DL-11 | Lượt mượn quá hạn có `late_days` đúng | 100% |
| DL-12 | Dữ liệu demo không chứa dữ liệu người thật (email ngoài `@demo.example.test`, CCCD ngoài dãy giả lập) | **0** |
| DL-13 | Chạy seed hai lần trên 2 máy → số dòng và tổng kiểm (checksum) từng bảng giống nhau | Giống nhau |

Các truy vấn này đặt thành script `infra/scripts/verify-demo-school.sql` để chạy lại bất kỳ lúc nào.

---

## 4. Kịch bản demo cho thầy (khoảng 20 phút)

| Bước | Vai trò | Thao tác | Thầy nhìn thấy gì |
|---|---|---|---|
| 1 | Khách | Mở trang chính (giao diện của bạn), tin cập nhật tự động, chuyên mục, gửi câu hỏi; sang thư viện số, xem SGK, đọc thử một sách | Cổng công khai như trường thật, tin mới lấy từ nguồn |
| 2 | Admin | Quản lý tài khoản, gán vai trò; thử mở điểm HS | Bị từ chối → tách quyền đúng |
| 3 | Hiệu trưởng | Bảng điều khiển: sĩ số, tỉ lệ chuyên cần, phổ điểm, tiến độ kế hoạch tổ | Số liệu của 500 HS |
| 4 | Giáo vụ | **Xếp TKB tự động** cho 12 lớp → xem vi phạm → chỉnh 1 tiết → gửi duyệt | Thuật toán chạy thật, 0 trùng |
| 5 | GV bộ môn | Nhập điểm, một HS vắng GK có phép → nhập thi bù | ĐTB tự tính lại theo TT22 |
| 6 | GVCN | Chốt rèn luyện, nhận xét; xem học bạ lớp | Xếp loại Tốt/Khá/Đạt, danh hiệu |
| 7 | Hiệu trưởng | Ký học bạ, xuất PDF một HS lớp 12 | Học bạ đủ 3 năm |
| 8 | Tổ trưởng | Duyệt kế hoạch tổ, xem biên bản họp, duyệt đề GV chia sẻ | Luồng duyệt tổ chuyên môn |
| 9 | HS | Xem TKB, điểm, làm một đề ôn tập, đăng ký mượn sách | Trắc nghiệm chấm ngay |
| 10 | Thủ thư | Duyệt mượn, giao sách, nhận trả quá hạn, khóa một thẻ | Ghi nhận trễ hạn, thẻ khóa không mượn được |
| 11 | Phụ huynh | Xem điểm, chuyên cần, TKB của con, gửi đơn xin phép | Chỉ thấy con mình |
| 12 | (Kết) | Chạy `verify-demo-school.sql` và bộ test | Bằng chứng số liệu và kiểm thử |

---

## 5. Bằng chứng kiểm thử

| Loại | Phạm vi | Kỳ vọng |
|---|---|---|
| Unit test backend | Bộ tính TT22 (có bộ ca mẫu tính tay), thuật toán TKB, quy tắc mượn trả/thẻ, chấm đề | Tất cả qua |
| Integration test | API theo vai trò (các ca PQ-xx), migration V24–V35 trên DB trống và DB có dữ liệu cũ | Tất cả qua |
| E2E trình duyệt | Kịch bản mục 4 chạy tự động bằng Playwright | Tất cả qua |
| Kiểm tra dữ liệu | `verify-demo-school.sql` (mục 3) | Tất cả đúng kỳ vọng |
| Hiệu năng | Mở học bạ, sổ điểm lớp, báo cáo BGH với 500 HS / 200.000 dòng điểm | < 2 giây mỗi trang |
| Cài đặt máy mới | Giải nén → cài → Start → seed → đăng nhập | Làm được theo hướng dẫn, không sửa tay |
| Sao lưu, khôi phục | `backup.ps1` → khôi phục vào DB khác → đăng nhập, xem học bạ | Dữ liệu khớp |

Báo cáo số test theo từng loại; không cộng gộp unit và e2e thành một con số.

---

## 6. Biên bản nghiệm thu (mẫu điền)

| Nhóm | Mã tiêu chí | Kết quả | Bằng chứng (log / ảnh / truy vấn / phút video) | Người kiểm | Ngày |
|---|---|---|---|---|---|
| Tích hợp | TH-01 … TH-12 | CHƯA LÀM | | | |
| Phân quyền | PQ-01 … PQ-06 | CHƯA LÀM | | | |
| Hồ sơ | HS-01 … HS-03 | CHƯA LÀM | | | |
| Điểm, học bạ | DT-01 … DT-06 | CHƯA LÀM | | | |
| TKB | TKB-01 … TKB-05 | CHƯA LÀM | | | |
| Tổ chuyên môn | TCM-01 … TCM-04 | CHƯA LÀM | | | |
| Thư viện | TV-01 … TV-06 | CHƯA LÀM | | | |
| Ngân hàng đề | NHD-01 … NHD-06 | CHƯA LÀM | | | |
| Dữ liệu | DL-01 … DL-13 | CHƯA LÀM | | | |
| Kiểm thử | Mục 5 | CHƯA LÀM | | | |

**Điều kiện để báo cáo thầy:** toàn bộ tiêu chí P1 (tích hợp trang chính/thư viện số, phân quyền, hồ sơ, điểm/học bạ, TKB, dữ liệu) ĐẠT; tiêu chí P2 nào chưa đạt thì ghi rõ trong mục "Hạn chế" của báo cáo, kèm lý do và hướng làm tiếp.

---

## 7. Những điều phải nói rõ khi báo cáo
- Dữ liệu là **mô phỏng**, không phải dữ liệu thật của trường.
- Công thức và ngưỡng xếp loại làm theo TT22 và **đã/chưa được thầy cô đối chiếu** (ghi đúng thực tế).
- Ngân hàng đề dùng dữ liệu VNHSGE, ghi nguồn bài báo (Dao và cộng sự, arXiv:2305.12199).
- Các phần chưa làm (P3: kỳ thi tập trung, y tế, khoản thu, cơ sở vật chất; chất lượng AI) ghi là **chưa làm**, không trình bày như đã xong.
