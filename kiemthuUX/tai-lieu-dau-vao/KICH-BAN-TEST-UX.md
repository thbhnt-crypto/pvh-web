# Bộ 20 Kịch bản Kiểm thử Khả năng Sử dụng (Think-Aloud Usability Test Scenarios)

> **DÀNH CHO CODEX Ở PHA 1 (MÙ CODE & MÙ ĐƯỜNG DẪN):**
> - Bạn đang đóng vai **người dùng trường học không biết gì về lập trình**, lần đầu tiếp xúc với hệ thống web.
> - **KHÔNG gõ thẳng địa chỉ nội bộ** (chỉ bắt đầu từ `http://127.0.0.1:5173/`). Hãy tự tìm đường hoàn toàn bằng mắt nhìn, menu, thẻ lối tắt và nút bấm trên màn hình.
> - **KHÔNG đọc mã nguồn** trước khi hoàn tất tất cả kịch bản bạn thực hiện ở Pha 1.
> - Ghi lại cảm nhận thật từng bước vào `kiemthuUX/luu-vet/nhat-ky-trai-nghiem-pha1.md` và điền điểm vào `kiemthuUX/luu-vet/bang-tong-hop-diem-ux.csv`.

---

## Thang chấm điểm Dễ dùng (Usability Score 1–5)

| Điểm | Mức đánh giá | Tiêu chí quan sát thực tế |
|---:|---|---|
| **5/5** | Rất dễ dùng | Hiểu ngay trong 5 giây đầu, tìm đúng chức năng trong 1–2 click, ngôn ngữ tự nhiên như sổ sách nhà trường |
| **4/5** | Dễ dùng, hơi khựng nhẹ | Hoàn thành tốt nhưng có 1 chi tiết nhỏ gây lưỡng lự (nhãn hơi dài hoặc nút hơi khuất) |
| **3/5** | Trung bình — Cần cải thiện | Phải đọc kỹ, thử bấm nhầm 1–2 lần hoặc gặp vài từ chuyên ngành/tiếng Anh chưa giải thích |
| **2/5** | Khó dùng — Gây lúng túng nặng | Bấm nhầm nhiều lần, màn hình quá nhiều nút/tab lồng nhau, lộ nhiều thuật ngữ lập trình |
| **1/5** | Bế tắc — Khiến người dùng bỏ cuộc | Không biết bấm đâu, gặp ngôn ngữ khó hiểu hoàn toàn hoặc không dám bấm vì sợ làm hỏng dữ liệu |

---

## PHẦN A — 11 Kịch bản Vai trò Giáo vụ mới nhận việc (`cb0046`)

*Ảnh chụp Phần A lưu vào `kiemthuUX/bang-chung-anh/pha1-giao-vu/S<xx>_<mo-ta>.png`.*

### `S01` — Lần đầu mở web trường & Ấn tượng 5 giây đầu sau đăng nhập
- **Bối cảnh:** Bạn là nhân viên Giáo vụ mới, được trường gửi link `http://127.0.0.1:5173/` cùng tài khoản `cb0046`.
- **Nhiệm vụ:**
  1. Mở `http://127.0.0.1:5173/`, tự tìm bằng mắt xem nút **Đăng nhập** vào hệ thống quản lý nằm ở đâu.
  2. Trên trang Đăng nhập, quan sát toàn bộ các nút/chữ xung quanh; thử bấm nút *Đăng nhập* khi để trống để xem thông báo báo lỗi.
  3. Đăng nhập bằng `cb0046`. Ngay khi vào được trang đầu tiên, dừng lại **5 giây** và trả lời: *Mình có biết việc đầu tiên cần làm là gì không? Thanh menu bên trái có giúp mình tìm việc nhanh không?*
- **Ảnh cần chụp:** `S01_01_trang-chu.png`, `S01_02_dang-nhap-trong.png`, `S01_03_man-hinh-dau-sau-login.png`, `S01_04_menu-trai-cuon-het.png`.

### `S02` — Xếp Thời khóa biểu học kỳ mới
- **Bối cảnh:** Hiệu trưởng bảo bạn vào kiểm tra lại buổi học (sáng/chiều) của các lớp, xem chỗ đánh dấu giờ bận của giáo viên, xem các tùy chỉnh ưu tiên xếp lịch, và mở hộp thoại **tạo thời khóa biểu tự động** xem cần nhập gì.
- **Nhiệm vụ:**
  1. Từ màn hình hiện tại, tự tìm mục Thời khóa biểu trên menu.
  2. Lướt qua các khu vực chính và các mục cấu hình bên trong.
  3. Mở hộp thoại tạo thời khóa biểu tự động, đọc hết các ô yêu cầu nhập rồi bấm **Hủy** *(tuyệt đối không lưu/công bố thật)*.
- **Câu hỏi tự vấn:** *Giáo vụ mới vào có biết phải làm bước nào trước, bước nào sau không? Có chữ nào đọc lên không hiểu nghĩa gì không?*
- **Ảnh cần chụp:** `S02_01_tkb-tong-quan.png`, `S02_02_tkb-cau-hinh.png`, `S02_03_tkb-hop-thoai-tao-tu-dong.png`.

### `S03` — Thiết lập đầu năm học (Năm học, Lớp học, Môn học, Phân công)
- **Bối cảnh:** Đầu năm học mới, bạn cần kiểm tra trường đang mở năm học/học kỳ nào, xem danh sách lớp học, xem phân công giáo viên giảng dạy và tìm chỗ nhập danh sách lớp từ file trên máy tính.
- **Nhiệm vụ:**
  1. Nhìn menu bên trái, tự chọn mục bạn nghĩ là dùng để quản lý năm học, lớp học và phân công. Ghi lại nếu bạn bị phân vân giữa nhiều mục tên na ná nhau.
  2. Đi qua các tab bên trong và mở thử hộp thoại nhập tệp danh sách, đọc hướng dẫn rồi bấm **Hủy**.
- **Ảnh cần chụp:** `S03_01_hoc-vu-chinh.png`, `S03_02_hoc-vu-nhap-file.png`.

### `S04` — Cấp tài khoản cho Học sinh & Phụ huynh đầu năm
- **Bối cảnh:** Giáo viên chủ nhiệm hỏi bạn cách nhập danh sách học sinh + phụ huynh từ Excel để tạo tài khoản hàng loạt và xuất bảng bàn giao về lớp.
- **Nhiệm vụ:**
  1. Tự tìm đúng màn hình quản lý tài khoản học sinh & phụ huynh trên menu.
  2. Đọc các tab, bộ lọc, trạng thái đang hiển thị; mở thử hộp thoại nhập Excel để xem có file mẫu và hướng dẫn dễ hiểu cho người yếu tin học không, sau đó bấm **Hủy**.
- **Ảnh cần chụp:** `S04_01_tai-khoan-hs-ph.png`, `S04_02_hop-thoai-nhap-excel.png`.

### `S05` — Tra cứu nhanh 1 học sinh & Trạng thái tìm không thấy (Empty state)
- **Bối cảnh:** Phụ huynh gọi điện hỏi thông tin của học sinh tên **"Trần Minh Hương"**.
- **Nhiệm vụ:**
  1. Tự tìm mục quản lý hồ sơ học sinh trên menu.
  2. Tìm em *"Trần Minh Hương"* và mở xem trang chi tiết hồ sơ (lướt thử các tab thông tin).
  3. Quay lại danh sách, thử gõ một cái tên không có thật (*"Nguyễn Không Tồn Tại"*) xem màn hình trống phản hồi như thế nào.
- **Ảnh cần chụp:** `S05_01_tim-kiem-hs.png`, `S05_02_chi-tiet-ho-so-hs.png`, `S05_03_empty-state-hs.png`.

### `S06` — Tổ chức Kỳ thi tập trung (Phòng thi, Sơ đồ ghế, Giám thị)
- **Bối cảnh:** Trường sắp thi giữa kỳ tập trung. Bạn cần kiểm tra danh sách phòng thi (tối đa 24 HS/phòng), sơ đồ chỗ ngồi và bảng phân công giám thị.
- **Nhiệm vụ:**
  1. Tự tìm mục quản lý kỳ thi trên menu.
  2. Chọn một kỳ thi có sẵn, đi lần lượt qua các tab bên trong để xem trình tự tổ chức thi có trực quan không *(chỉ xem, không tạo/xóa)*.
- **Ảnh cần chụp:** `S06_01_ky-thi-tong-quan.png`, `S06_02_so-do-phong-thi.png`.

### `S07` — Rà soát Sổ điểm & Chuẩn bị in Học bạ
- **Bối cảnh:** Cuối kỳ, bạn cần kiểm tra sổ điểm của một lớp và mở học bạ của một học sinh để chuẩn bị in.
- **Nhiệm vụ:**
  1. Tự tìm 2 mục này trên menu (ghi lại cảm nhận xem tên menu có dễ phân biệt nhau không).
  2. Mở bảng điểm 1 lớp và mở 1 học bạ cụ thể; ghi lại mọi ký hiệu viết tắt hoặc cột thông tin gây khó hiểu *(chỉ xem, không sửa/khóa)*.
- **Ảnh cần chụp:** `S07_01_so-diem.png`, `S07_02_hoc-ba.png`.

### `S08` — Tuyển sinh lớp 10 & Chạy thử Kết chuyển cuối năm (Đối chứng kiểu Stepper)
- **Bối cảnh:** Bạn muốn xem quy trình tuyển sinh lớp 10 đang ở bước nào, và kiểm tra trước xem cuối năm học này trường có vướng điều kiện gì khi kết chuyển lên lớp không.
- **Nhiệm vụ:**
  1. Tự tìm mục Tuyển sinh lớp 10 trên menu và bấm xem qua vài bước trong quy trình.
  2. Tự tìm mục Kết chuyển năm học, đọc danh sách điều kiện và bấm thử nút **Chạy thử xem trước** *(CHỈ xem trước, tuyệt đối KHÔNG bấm nút xác nhận kết chuyển thật)*.
  3. So sánh trải nghiệm ở 2 màn hình chia bước này với màn hình Thời khóa biểu (`S02`).
- **Ảnh cần chụp:** `S08_01_tuyen-sinh-buoc.png`, `S08_02_ket-chuyen-xem-truoc.png`.

### `S09` — Kiểm tra lại hè & Xét tốt nghiệp lớp 12 (Trải nghiệm đổi năm học)
- **Bối cảnh:** Bạn cần xem danh sách học sinh thi lại hè và danh sách xét tốt nghiệp lớp 12.
- **Nhiệm vụ:**
  1. Tự tìm lần lượt 2 mục này trên menu.
  2. Nếu năm học hiện tại chưa đến cuối năm nên danh sách đang trống, hãy xem màn hình có chỉ rõ cách chuyển sang năm học trước để xem hay làm người dùng hoang mang tưởng hệ thống lỗi.
- **Ảnh cần chụp:** `S09_01_kiem-tra-lai.png`, `S09_02_tot-nghiep.png`.

### `S10` — Xuất Báo cáo gửi Sở GD&ĐT & Hỏi Trợ lý AI
- **Bối cảnh:** Hiệu trưởng bảo bạn vào xuất báo cáo thống kê gửi Sở GD&ĐT; ngoài ra bạn muốn hỏi Trợ lý AI cách dùng hệ thống.
- **Nhiệm vụ:**
  1. Nhìn menu bên trái xem có mấy mục mang chữ "Báo cáo" — ghi rõ cảm giác khi phải chọn giữa chúng; mở lần lượt để so sánh sự khác nhau.
  2. Tìm nút hoặc mục **Trợ lý AI**, thử gõ hỏi bằng câu tự nhiên: *"Tôi mới làm giáo vụ, hướng dẫn giúp tôi cách xếp thời khóa biểu"*, đánh giá mức độ hữu ích & dễ dùng.
- **Ảnh cần chụp:** `S10_01_bao-cao-so-va-bgh.png`, `S10_02_tro-ly-ai.png`.

### `S11` — Các màn hình theo dõi thường xuyên & Tình huống "đi lạc" (403 / 404)
- **Bối cảnh:** Bạn lướt kiểm tra nhanh Hồ sơ một cửa, Sổ đầu bài, Điểm danh, trang Hồ sơ cá nhân; sau đó giả lập tình huống bấm nhầm vào một trang không đủ quyền hoặc đường dẫn bị sai.
- **Nhiệm vụ:**
  1. Tự mở nhanh Hồ sơ một cửa, Sổ đầu bài, Điểm danh và Hồ sơ cá nhân từ giao diện.
  2. *(Ngoại lệ duy nhất được gõ URL)* Thử điều hướng tới `http://127.0.0.1:5173/admin/nguoi-dung` (kiểm tra màn hình không có quyền) và `http://127.0.0.1:5173/trang-khong-ton-tai` (kiểm tra trang 404) để xem hệ thống báo lỗi có thân thiện và dễ bấm quay về không.
- **Ảnh cần chụp:** `S11_01_hanh-chinh-va-sdb.png`, `S11_02_loi-403-404.png`.

---

## PHẦN B — 9 Kịch bản Vai trò Thực tế Ngoài Giáo vụ (Phủ kín 100% Web)

*Ảnh chụp Phần B lưu vào `kiemthuUX/bang-chung-anh/pha1-vai-tro-khac/S<xx>_<mo-ta>.png`. Giữa mỗi vai trò phải tự bấm Đăng xuất ở menu tài khoản.*

### `S12` — Hiệu trưởng (`cb0043`) — Điều hành đầu tuần, Ký học bạ & Đánh giá GV
- **Tình huống:** Sáng thứ Hai, Hiệu trưởng đăng nhập muốn xem nhanh tổng quan toàn trường, sau đó tự tìm chỗ **ký học bạ** và chỗ **đánh giá giáo viên** *(chỉ xem, KHÔNG bấm ký thật)*.
- **Trọng tâm:** Cảm giác trước **39 mục menu phẳng**, độ dễ hiểu của màn hình tổng quan BGH và các từ viết tắt (`BDTX`, `TT22`).
- **Ảnh:** `S12_01_ht-tong-quan-39-menu.png`, `S12_02_ht-danh-gia-gv.png`.

### `S13` — Giáo viên bộ môn (`cb0037`) — Nhập điểm, Sổ đầu bài & Tạo đề ôn tập
- **Tình huống:** Sau tiết dạy, giáo viên bộ môn muốn tự tìm 3 chỗ: (1) Sổ điểm để nhập điểm cho lớp mình dạy, (2) Sổ đầu bài & Lịch báo giảng tuần, (3) Ngân hàng đề & Bài tập/Quiz để xem cách tạo 1 đề ôn tập *(chỉ mở xem/mở modal rồi Hủy)*.
- **Trọng tâm:** Đánh giá độ choáng ở Ngân hàng đề & Học trực tuyến/Quiz, các thuật ngữ `MCQ`, `NB/TH/VD/VDC`, `PIN`, `Quiz`.
- **Ảnh:** `S13_01_gvbm-ngan-hang-de.png`, `S13_02_gvbm-bai-tap-quiz.png`, `S13_03_gvbm-so-diem-sdb.png`.

### `S14` — Giáo viên chủ nhiệm 12A1 (`cb0033`) — Điểm danh sáng, Đơn phép & Họp phụ huynh
- **Tình huống:** Đầu giờ sáng, GVCN lớp 12A1 muốn vào điểm danh lớp, kiểm tra đơn xin phép nghỉ học và xem lịch họp phụ huynh *(chỉ xem, không khóa sổ/duyệt thật)*.
- **Trọng tâm:** Góc tài khoản có ghi đúng vai trò "GV Chủ nhiệm" không? Thao tác điểm danh có nhanh gọn không? 30 mục menu có làm GVCN bị rối không?
- **Ảnh:** `S14_01_gvcn-header-va-diem-danh.png`, `S14_02_gvcn-hop-phu-huynh.png`.

### `S15` — Tổ trưởng chuyên môn kiêm Tư vấn tâm lý (`cb0001`) — Sinh hoạt tổ & Hồ sơ tâm lý
- **Tình huống:** Tổ trưởng Toán muốn tìm chỗ xem kế hoạch & lịch họp Tổ Toán, đồng thời mở mục Tư vấn tâm lý học đường để xem hồ sơ bảo mật.
- **Trọng tâm:** Dễ tìm đúng mục hay không, cảnh báo bảo mật tâm lý có rõ ràng không.
- **Ảnh:** `S15_01_to-chuyen-mon.png`, `S15_02_tu-van-tam-ly.png`.

### `S16` — Cán bộ Văn phòng (`cb0047`) — Văn thư, Cơ sở vật chất & Biên tập tin bài
- **Tình huống:** Nhân viên Văn phòng muốn mở sổ công văn đi/đến & lịch tuần, kiểm tra danh sách thiết bị/đặt phòng/báo hỏng, và mở mục đăng tin bài lên trang web trường *(chỉ xem/mở modal rồi Hủy)*.
- **Trọng tâm:** So sánh trải nghiệm menu gọn (9 mục) với menu 29–39 mục; kiểm tra thuật ngữ CMS (`slug`, `draft`, `publish`) và 4 tab CSVC.
- **Ảnh:** `S16_01_van-thu-va-csvc.png`, `S16_02_bien-tap-tin-bai.png`.

### `S17` — Kế toán (`cb0050`) & Nhân viên Y tế (`cb0051`) — Khoản thu & Sức khỏe học đường
- **Tình huống:**
  - Kế toán đăng nhập, tự tìm mục Khoản thu để xem danh mục học phí 0₫, BHYT, công nợ lớp và mở xem mẫu biên lai *(không ghi thu mới)*.
  - Đăng xuất → Y tế đăng nhập, tự tìm mục Y tế học đường để tra hồ sơ sức khỏe 1 học sinh và sổ lượt đến phòng y tế.
- **Trọng tâm:** Ngôn ngữ giải thích miễn học phí 0₫, thuật ngữ y tế/kiểm toán (`BMI`, `audit`, `TTLT`).
- **Ảnh:** `S17_01_ke-toan-khoan-thu.png`, `S17_02_y-te-hoc-duong.png`.

### `S18` — Thủ thư (`cb0049`), Giám thị (`cb0052`) & Bí thư Đoàn (`doan_truong`)
- **Tình huống:**
  - Thủ thư tự mở quầy mượn/trả sách và danh mục thẻ thư viện.
  - Đăng xuất → Giám thị tự mở bảng thi đua nề nếp lớp tuần này.
  - Đăng xuất → Bí thư Đoàn tự mở trang hoạt động Đoàn và Câu lạc bộ học sinh.
- **Trọng tâm:** Độ rối của trang Đoàn trường và Quầy Thủ thư; sự nhập nhằng giữa *"Đoàn trường & Thi đua"* và *"Thi đua nề nếp lớp"*.
- **Ảnh:** `S18_01_thu-vien-quay-muon.png`, `S18_02_thi-dua-doan-clb.png`.

### `S19` — Phụ huynh 2 con (`0900033901`) & Học sinh 12A1 (`DS-HS-0350`)
- **Tình huống:**
  - Phụ huynh không rành công nghệ lần đầu đăng nhập bằng SĐT, muốn xem điểm & lịch thi của con lớp 12A1, sau đó đổi sang xem con lớp 10A1, tìm chỗ gửi đơn xin phép nghỉ ốm *(mở form rồi Hủy)* và xem mục cài đặt thông báo.
  - Đăng xuất → Học sinh đăng nhập bằng Mã HS, tự tìm Thời khóa biểu tuần này và Bài tập cần làm.
- **Trọng tâm:** Phụ huynh/HS có bị ngợp vì 20–22 mục menu không? Bộ chọn đổi giữa 2 con có dễ thấy không? Từ `IN_APP`, `SMS/Zalo giả lập` có dễ hiểu không?
- **Ảnh:** `S19_01_phu-huynh-con-toi.png`, `S19_02_phu-huynh-thong-bao.png`, `S19_03_hoc-sinh-portal.png`.

### `S20` — Admin kỹ thuật (`admin`) & Khách công khai (chưa đăng nhập)
- **Tình huống:**
  - Admin đăng nhập, tự tìm chỗ tạo tài khoản giáo viên mới và gán quyền *(mở modal rồi Hủy)*, lướt qua trang Nghiên cứu AI.
  - Đăng xuất về trang chủ công khai (`/`): nhập vai phụ huynh ngoài trường tự tìm chỗ nộp hồ sơ dịch vụ công, tra cứu tuyển sinh lớp 10, vào Thư viện số đọc thử 1 cuốn sách, và tìm chỗ kích hoạt tài khoản lần đầu *(tuyệt đối KHÔNG tự giải mã chống bot nếu gặp)*.
- **Trọng tâm:** Form phân quyền Admin có dễ gây hiểu nhầm không? Trang công khai dẫn lối cho người dân/phụ huynh mới có rõ ràng không?
- **Ảnh:** `S20_01_admin-nguoi-dung-va-ai.png`, `S20_02_cong-khai-dich-vu-thu-vien.png`.
