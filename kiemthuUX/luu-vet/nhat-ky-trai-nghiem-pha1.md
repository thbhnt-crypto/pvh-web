# Nhật ký trải nghiệm Pha 1

Phiên ngày 08/12/2026 tại cổng Trường THPT Phan Văn Hớn. Trình duyệt Chrome qua Playwright MCP ở 1440 × 900. Luồng chính đi theo thứ tự S01–S20, sau đó đối chứng những kết quả còn thiếu. Các màn được tìm bằng giao diện công khai, menu, lối tắt và nút bấm. Hai đường dẫn nhập trực tiếp đều thuộc S11.

Đã thực hiện **20 kịch bản**, điểm trung bình **3,05/5**, **7** thành công dễ dàng, **12** thành công nhưng chật vật và **1** bế tắc ở phần nộp hồ sơ và tra cứu công khai của S20. Bộ ảnh gồm **65** PNG. Điểm do người kiểm thử nhập vai chấm theo thang của kế hoạch. Số cú bấm trong bảng là số thao tác chính của hành trình đã kết hợp, bỏ qua chuyển vai, nhập liệu, phím điều hướng, cuộn và lần lặp lại để đối chứng hoặc chụp ảnh. Ô bấm nhầm ghi những cú bấm dẫn sang chuyên mục khác với việc đang tìm. Các kịch bản gộp nhiều vai giữ một điểm cho toàn bộ tình huống.

Kết quả tiền kiểm đạt 16/16 tài khoản. Bản thử nghiệm dùng JAR và frontend đã build sẵn, cùng bản sao nguyên trạng của PostgreSQL demo lúc đã tắt. Bộ khởi động được chạy từ bản sao trong thư mục kiểm thử với thư mục dữ liệu, log, PID và tệp tạm đặt trong `kiemthuUX/`. Lượt Playwright MCP ban đầu tự tạo tệp snapshot và console tại `D:/LapTrinh/DACN/DuAn/.playwright-mcp/`. Đã đóng trình duyệt đó và dùng Playwright MCP 0.0.86 với thư mục kết quả bên trong `kiemthuUX/` cho toàn bộ ảnh và hoạt động kiểm thử có đăng nhập.

## S01

**5 giây đầu.** Thấy lối vào ở góc phải. Bàn làm việc cho biết số liệu, chưa gợi ý việc cần ưu tiên.

**Hành trình.** Trang chủ → Đăng nhập · Cổng nội bộ → Đăng nhập để trống → điền `cb0046` và đăng nhập. Dừng 5 giây ở bàn làm việc và cuộn hết thanh trái. Tổng **3** cú bấm chính, **0** bấm nhầm.

**Quan sát và phản hồi.** Hai lỗi trống đặt sát ô, tiêu điểm chuyển về ô tên đăng nhập. Có 29 mục menu, một số tên bị cắt. Sáu ô số liệu và ba lối tắt cho biết hệ thống có gì, còn “Phân hệ M03” và “Phân hệ M05” làm tôi khựng. Muốn xử lý 462 cột điểm chưa công bố thì ô số liệu chưa chỉ rõ tôi nên bấm gì.

**Điểm và kết quả.** **4/5** · **Thành công dễ dàng**. [Ảnh chính](../bang-chung-anh/pha1-giao-vu/S01_03_man-hinh-dau-sau-login.png)

## S02

**5 giây đầu.** Tìm thấy Thời khóa biểu ngay. Chưa rõ phải cấu hình hay xếp trước.

**Hành trình.** Thời khóa biểu → Cấu hình đầu vào & Ràng buộc → xem Buổi học của lớp → Xếp lịch, Chỉnh tay & Phê duyệt → Xếp tự động → Hủy → Cấu hình đầu vào & Ràng buộc → Giờ bận Giáo viên → Trọng số ràng buộc mềm → Phân bố tiết CT 2018 & Phòng học. Tổng **9** cú bấm chính, **0** bấm nhầm.

**Quan sát và phản hồi.** Màn xếp mở với nhiều bộ chọn và có lần hiển thị thông báo trống khi dữ liệu còn đang tải. Tab cấu hình chia thêm bốn tab. “Tối ưu (Mềm)”, “Trọng số ưu tiên”, “Hạt giống thuật toán (Seed cố định để tái lập kết quả)” cần giải thích. Modal có tên phiên bản, seed điền sẵn và tùy chọn giữ tiết đã khóa. Phạm vi 12 lớp ghi trên modal chưa nêu rõ vì sao bảng cấu hình liệt kê 14 lớp.

**Điểm và kết quả.** **2/5** · **Thành công nhưng chật vật**. [Ảnh chính](../bang-chung-anh/pha1-giao-vu/S02_03_tkb-hop-thoai-tao-tu-dong.png)

## S03

**5 giây đầu.** Tên Học vụ & Lớp học gần nhiệm vụ hơn Hồ sơ học sinh. Tab đầu lại là Học sinh.

**Hành trình.** Học vụ & Lớp học → Năm học & học kỳ → Lớp học → Môn học → Phân công → Phụ huynh → Học sinh → Nhập CSV → đóng bằng nút X. Tổng **9** cú bấm chính, **0** bấm nhầm.

**Quan sát và phản hồi.** Tìm thấy năm 2026–2027 hiện hành và phân công theo học kỳ. Tab Lớp học có “Thêm lớp”, chưa tìm được nhập danh sách lớp tại đó. Nhập CSV nằm ở tab Học sinh và có ô chọn lớp nhận học sinh. “CSV UTF-8”, dòng `studentCode,fullName,dateOfBirth,gender,email,identityNumber` và “Choose File” đòi hỏi kiến thức định dạng. Kiểm tra/Nhập bị vô hiệu khi chưa chọn tệp. Không chọn tệp.

**Điểm và kết quả.** **2/5** · **Thành công nhưng chật vật**. [Ảnh chính](../bang-chung-anh/pha1-giao-vu/S03_02_hoc-vu-nhap-file.png)

## S04

**5 giây đầu.** Tên menu đúng mục tiêu. Phải đọc kỹ để phân biệt trang tài khoản học sinh với tài khoản phụ huynh.

**Hành trình.** Tài khoản HS & Phụ huynh → Tài khoản Phụ huynh & Liên kết → Duyệt yêu cầu liên kết → Nhập / Xuất Excel & Bàn giao GVCN. Tổng **4** cú bấm chính, **0** bấm nhầm.

**Quan sát và phản hồi.** Bảng gộp nhân thân, liên kết, chờ duyệt và kích hoạt. Khu nhập là tab tại chỗ, có mẫu 17 cột, tên sheet, xem trước và xuất bàn giao. Trợ giúp tốt nhưng chữ “sheet”, `.xlsx` và nhiều nút xuất cạnh nhau gây dừng đọc. Nút xem trước/nhập bị khóa khi chưa chọn tệp. Không mở hộp chọn tệp hệ điều hành.

**Điểm và kết quả.** **3/5** · **Thành công nhưng chật vật**. [Ảnh chính](../bang-chung-anh/pha1-giao-vu/S04_02_hop-thoai-nhap-excel.png)

## S05

**5 giây đầu.** Ô tìm kiếm đứng đầu danh sách. “Xem hồ sơ” rõ ràng.

**Hành trình.** Hồ sơ học sinh → tìm Trần Minh Hương bằng Enter → Xem hồ sơ → Liên lạc → Gia đình → Quá trình học → Chuyên cần → Khen thưởng/Kỷ luật → Thư viện → Danh sách học sinh → tìm Nguyễn Không Tồn Tại bằng Enter. Tổng **9** cú bấm chính, **0** bấm nhầm.

**Quan sát và phản hồi.** Tìm đúng một hàng DS-HS-0350, mở được lý lịch và các tab. Tìm tên giả cho “No data” giữa bảng, chưa nói có thể thử mã học sinh hoặc bỏ bộ lọc. Ô tìm vẫn giữ từ khóa để sửa.

**Điểm và kết quả.** **4/5** · **Thành công dễ dàng**. [Ảnh chính](../bang-chung-anh/pha1-giao-vu/S05_03_empty-state-hs.png)

## S06

**5 giây đầu.** Tên mục dễ nhận ra. Kỳ Cuối kỳ I 2026–2027 có sẵn ngay khi mở.

**Hành trình.** Kỳ thi tập trung → dùng kỳ đã chọn sẵn → Phòng thi & Sơ đồ chỗ ngồi → Phân công coi thi → Nhập điểm về Sổ điểm. Tổng **4** cú bấm chính, **0** bấm nhầm.

**Quan sát và phản hồi.** Sơ đồ bàn, giới hạn 24 và hai giám thị mỗi phòng-ca giải thích được trình tự. “SBD”, “Ràng buộc”, “Trần phòng” cần ngắn gọn và rõ hơn. Sơ đồ hiện mã bàn kiểu D1-B1. Nút xếp phòng, công bố và xóa xuất hiện khá gần tác vụ xem. Chỉ xem.

**Điểm và kết quả.** **4/5** · **Thành công dễ dàng**. [Ảnh chính](../bang-chung-anh/pha1-giao-vu/S06_02_so-do-phong-thi.png)

## S07

**5 giây đầu.** Sổ điểm và Học bạ có tên riêng, nhưng trong Sổ điểm lại có lối sang “Học bạ 3 năm & Ký duyệt”.

**Hành trình.** Sổ điểm & Kế hoạch → xem bảng điểm lớp đang chọn → Học bạ & Tổng kết → xem hồ sơ đang nạp sẵn → thử tìm Trần Minh Hương và mã DS-HS-0350 bằng bàn phím. Tổng **2** cú bấm chính, **0** bấm nhầm.

**Quan sát và phản hồi.** Thấy TX1–TX4, CĐ, ĐTBmHK (TT22), ĐĐGtx, “Chưa đủ” và phiên bản “Rev 1”. Mở được học bạ cụ thể đang chọn mặc định, nhưng tìm lại mã của học sinh đã thấy ở S05 cho “No data”. Không in hoặc ký.

**Điểm và kết quả.** **3/5** · **Thành công nhưng chật vật**. [Ảnh chính](../bang-chung-anh/pha1-giao-vu/S07_03_hoc-ba-khong-tim-thay-hs.png)

## S08

**5 giây đầu.** Số bước khiến tôi biết mình ở đâu và sẽ làm gì sau đó.

**Hành trình.** Tuyển sinh lớp 10 → bước 3 Hồ sơ nhập học → bước 4 Khảo sát tổ hợp → Kết chuyển năm học → Chạy thử (Không ghi dữ liệu thật). Tổng **5** cú bấm chính, **0** bấm nhầm.

**Quan sát và phản hồi.** Tuyển sinh có 6 bước và các trạng thái rỗng ghi nguyên nhân. Kết chuyển có 4 bước và chỉ rõ 6 hạng mục đang chặn. Chạy thử trả về 0 lớp dự kiến và thông báo hoàn tất. “K1”, “K2”, “đồng bộ API”, “Xác nhận 2 lớp” dễ hiểu sai. Ô ngày hiện dạng tháng/ngày trong Chromium phiên này, còn bản xem trước hiện ngày/tháng.

**Điểm và kết quả.** **4/5** · **Thành công dễ dàng**. [Ảnh chính](../bang-chung-anh/pha1-giao-vu/S08_02_ket-chuyen-xem-truoc.png)

## S09

**5 giây đầu.** Nhận ra năm học và kỳ thi là hai bộ chọn riêng, nhưng hai trang mở với các niên khóa khác nhau.

**Hành trình.** Kiểm tra lại & Rèn luyện hè → xem năm mặc định 2025–2026 → đổi sang 2026–2027 bằng bộ chọn → Xét tốt nghiệp THPT → đổi Kỳ thi 2027 sang Kỳ thi 2026 bằng bộ chọn. Tổng **2** cú bấm chính, **0** bấm nhầm.

**Quan sát và phản hồi.** Danh sách hè năm hiện hành nói rõ không có hồ sơ trong năm này. Năm cũ có dữ liệu sau khi tải. Xét tốt nghiệp ghi lý do chờ khóa tổng kết/ký học bạ. Đoạn căn cứ dài đẩy bảng xuống và có “snapshot”, “Revision Học bạ”, “HT/RL/HB”.

**Điểm và kết quả.** **3/5** · **Thành công nhưng chật vật**. [Ảnh chính](../bang-chung-anh/pha1-giao-vu/S09_03_kiem-tra-lai-doi-nam.png)

## S10

**5 giây đầu.** Hai mục Báo cáo cùng hiện trong nhóm phẳng. Phải mở cả hai để biết cái nào dùng nộp Sở.

**Hành trình.** Báo cáo & Thống kê BGH → Báo cáo thống kê Sở → Trợ lý AI Nhà trường → Gửi câu hỏi đã định → quay lại màn báo cáo Sở và Xuất trọn bộ 4 biểu ở lượt đối chứng. Tổng **5** cú bấm chính, **0** bấm nhầm.

**Quan sát và phản hồi.** Báo cáo BGH hiện `PRESENT + LATE`. Báo cáo Sở có “khóa snapshot” và giải thích nguồn số liệu. Tải được `bao-cao-thong-ke-so-20261208.xlsx` trong phiên trình duyệt. Trợ lý trả HTTP 200 và trích tài liệu có nguồn nhưng phần trả lời không có các bước xếp TKB, lại liệt kê `/login` và `/portal`.

**Điểm và kết quả.** **3/5** · **Thành công nhưng chật vật**. [Ảnh chính](../bang-chung-anh/pha1-giao-vu/S10_02_tro-ly-ai.png)

## S11

**5 giây đầu.** Nhìn tên menu nhận ra được cả bốn nhóm công việc.

**Hành trình.** Hồ sơ một cửa & Góp ý → Sổ đầu bài & Báo giảng → Điểm danh & Chuyên cần → Hồ sơ cá nhân & Bảo mật. Nhập hai URL ngoại lệ theo kịch bản và chờ hết trạng thái tải. Tổng **4** cú bấm chính, **0** bấm nhầm.

**Quan sát và phản hồi.** Điểm danh nhắc chọn lớp. Trang 403 lộ `USER_READ` và chỉ có hướng quay lại ở vùng nội dung. Trang 404 dùng lời xin lỗi và có “Quay lại trang trước”, “Về Trang chủ”. Hai ca cố tình tạo lỗi được ghi riêng.

**Điểm và kết quả.** **3/5** · **Thành công nhưng chật vật**. [Ảnh chính](../bang-chung-anh/pha1-giao-vu/S11_02_loi-403-404.png)

## S12

**5 giây đầu.** Sau đăng nhập vào Quản trị Người dùng & Phân quyền do giữ đường dẫn của Giáo vụ. Phải tự mở lại bàn làm việc.

**Hành trình.** Bàn làm việc tổng quan → Học bạ & Tổng kết → Đánh giá GV & BDTX. Tổng **3** cú bấm chính, **0** bấm nhầm.

**Quan sát và phản hồi.** Có 39 mục menu. Tổng quan cho chọn năm/học kỳ nhưng ít tín hiệu chọn việc đầu tuần. Học bạ mặc định cho thấy chữ “Đã ký duyệt (Rev 1)” và người ký. Trang đánh giá mở rộng cụm BDTX ở tiêu đề, lặp viết tắt trong số liệu. Không ký hoặc chốt đánh giá.

**Điểm và kết quả.** **3/5** · **Thành công nhưng chật vật**. [Ảnh chính](../bang-chung-anh/pha1-vai-tro-khac/S12_01_ht-tong-quan-39-menu.png)

## S13

**5 giây đầu.** Sổ điểm và Sổ đầu bài dễ tìm. Hai nơi có “Báo giảng”, còn đề ôn tập và Quiz nằm ở hai mục khác nhau.

**Hành trình.** Sổ điểm & Kế hoạch → Sổ đầu bài & Báo giảng → Lịch báo giảng tuần → Ngân hàng đề & Ôn tập → Đề ôn tập, Ma trận & Chấm bài → Sinh đề theo Ma trận → Hủy → Học trực tuyến & Quiz → Quiz trực tiếp & Ngân hàng. Tổng **9** cú bấm chính, **0** bấm nhầm.

**Quan sát và phản hồi.** Bảng đề nhiều bộ lọc/cột và hành động từng hàng. Thấy MCQ, NB/TH/VDC, VNHSGE, GIFT, Moodle XML, Seed, PIN. Modal ma trận cho chọn đồng thời môn, khối, kỳ, loại đề và trộn đề. Quiz giải thích phải chọn lớp, học kỳ và môn trước khi tạo phòng. Không tạo đề hoặc giao bài.

**Điểm và kết quả.** **2/5** · **Thành công nhưng chật vật**. [Ảnh chính](../bang-chung-anh/pha1-vai-tro-khac/S13_04_ma-tran.png)

## S14

**5 giây đầu.** Header ghi “Tổ phó chuyên môn” và cắt tên. Tôi đang làm việc của giáo viên chủ nhiệm 12A1.

**Hành trình.** Điểm danh & Chuyên cần → chọn 12A1 bằng bàn phím → Đơn xin phép → Họp phụ huynh. Tổng **3** cú bấm chính, **0** bấm nhầm.

**Quan sát và phản hồi.** Bộ chọn có nhiều nhãn lớp trùng nhau, không kèm năm. Tìm 12A1 cần đi qua 24 lựa chọn bằng phím mũi tên. Khi chọn lớp hiện “Chọn buổi điểm danh hoặc tạo buổi mới”. Có danh sách đơn và hai buổi họp. “RSVP” nằm ngay tiêu đề. Không tạo buổi, duyệt đơn hoặc gửi giấy mời.

**Điểm và kết quả.** **2/5** · **Thành công nhưng chật vật**. [Ảnh chính](../bang-chung-anh/pha1-vai-tro-khac/S14_01_gvcn-header-va-diem-danh.png)

## S15

**5 giây đầu.** Tên Tổ chuyên môn và Tư vấn tâm lý phân biệt rõ. Tổ Toán được chọn sẵn.

**Hành trình.** Tổ chuyên môn & Sinh hoạt → Tư vấn tâm lý học đường → trở lại Tổ chuyên môn, xem Kế hoạch dạy học & Sinh hoạt và Lịch họp, Biên bản & Điểm danh → đối chứng Xem hồ sơ bảo mật rồi đóng. Tổng **6** cú bấm chính, **0** bấm nhầm.

**Quan sát và phản hồi.** Cảnh báo bảo mật nói rõ ai được xem, nhật ký truy cập và kênh không gửi dữ liệu. Có thể diễn đạt đơn giản hơn “COUNSELING_RECORD_READ” và “Xem hồ sơ (Audit)”. Đã xác nhận hộp xem hồ sơ mở, ảnh chỉ dùng màn danh sách và cảnh báo.

**Điểm và kết quả.** **4/5** · **Thành công dễ dàng**. [Ảnh chính](../bang-chung-anh/pha1-vai-tro-khac/S15_02_tu-van-tam-ly.png)

## S16

**5 giây đầu.** Menu 9 mục giúp tìm đúng Văn thư, thiết bị và biên tập.

**Hành trình.** Văn thư & Lịch công tác → Lịch công tác tuần → Cơ sở vật chất & Thiết bị → Biên tập & xuất bản → Soạn bài mới → đóng bằng X. Đối chứng các tab Đặt phòng, Báo hỏng, Kiểm kê. Tổng **9** cú bấm chính, **0** bấm nhầm.

**Quan sát và phản hồi.** Bốn tab thiết bị phân theo việc khá rõ, có hành động chính nổi bật. Biên tập đã dịch “Đường dẫn ngắn” và “Lưu nháp”, nhưng còn “Nguồn HTTPS” và ký hiệu soạn `##`, `**`, `>` ở nhãn. Cảnh báo duyệt trước khi đăng rõ. Không lưu nháp.

**Điểm và kết quả.** **4/5** · **Thành công dễ dàng**. [Ảnh chính](../bang-chung-anh/pha1-vai-tro-khac/S16_02_bien-tap-tin-bai.png)

## S17

**5 giây đầu.** Cả hai vai trò có 7 mục, thấy đúng nghiệp vụ ngay.

**Hành trình.** Kế toán → Khoản thu & Miễn giảm → Danh mục khoản thu & Miễn giảm → Phiếu báo thu học sinh → In biên lai để xem mẫu, đóng. Y tế → Y tế học đường → Chi tiết một hồ sơ và đóng → Sổ lượt đến phòng y tế. Tổng **9** cú bấm chính, **0** bấm nhầm.

**Quan sát và phản hồi.** Học phí 0 ₫ được giải thích, có khoản BHYT riêng. Cột chính sách của dòng miễn phí lại hiện “Thu đủ định mức”. Nút “In biên lai” mở bản xem trước A5/A4. Y tế có cảnh báo kiểm toán và các tab riêng, “BMI”, “T/P” chưa giải thích tại vị trí số liệu. Không in hay ghi thu/khám.

**Điểm và kết quả.** **4/5** · **Thành công dễ dàng**. [Ảnh chính](../bang-chung-anh/pha1-vai-tro-khac/S17_03_bien-lai-xem-truoc.png)

## S18

**5 giây đầu.** Thủ thư và Giám thị vào nhanh. Đoàn trường có nhiều tab hơn và tên gần Thi đua nề nếp lớp.

**Hành trình.** Thủ thư → Thư viện & Mượn sách → Quản lý Thẻ & Lịch sử bạn đọc. Giám thị → Thi đua nề nếp lớp. Bí thư → Đoàn trường & Thi đua → Hoạt động & Điểm danh → Câu lạc bộ học sinh. Tổng **6** cú bấm chính, **0** bấm nhầm.

**Quan sát và phản hồi.** Quầy có form mượn, form trả, hàng chờ và thao tác chạy tác vụ trên một màn. Giám thị thấy bảng tuần 12, có nhãn “Sổ đầu bài (M8)”. Đoàn có bảy tab, CLB là trang riêng. Không xác nhận mượn/trả hay chạy kiểm tra quá hạn.

**Điểm và kết quả.** **3/5** · **Thành công nhưng chật vật**. [Ảnh chính](../bang-chung-anh/pha1-vai-tro-khac/S18_02_thi-dua-doan-clb.png)

## S19

**5 giây đầu.** Phụ huynh vào trang CLB của phiên trước rồi gặp 403. Lối Con tôi nhìn thấy ở đầu menu và giúp tự thoát.

**Hành trình.** Con tôi → Điểm đã công bố → Lịch thi & Phòng thi → đổi con bằng Chọn con sang 10A1 → Gửi đơn xin nghỉ học → đóng X → Thông báo → Cài đặt kênh nhận thông báo. Học sinh → Thời khóa biểu → Học trực tuyến & Quiz → xem tab bài tập đã mở. Tổng **10** cú bấm chính, **0** bấm nhầm.

**Quan sát và phản hồi.** Menu đo 20/22 mục. Bộ chọn con có tên/lớp, form đơn ghi tên con đang chọn và có ví dụ lý do. Có lịch thi, còn điểm kỳ đang chọn là 0 môn công bố. Cài đặt nhiều công tắc, “Mailpit”, “SMS/Zalo OA giả lập”, “HT/RL/CP/KP” cần dịch. Không gửi đơn hoặc lưu cài đặt.

**Điểm và kết quả.** **2/5** · **Thành công nhưng chật vật**. [Ảnh chính](../bang-chung-anh/pha1-vai-tro-khac/S19_04_phu-huynh_403-sau-doi-vai.png)

## S20

**5 giây đầu.** Admin dễ tìm người dùng. Trên cổng công khai, tiện ích có tên gần đúng nhưng dẫn sang bản tin.

**Hành trình.** Quản lý Người dùng & Quyền → Thêm tài khoản mới → đóng X → Nghiên cứu & Phiên bản AI. Sau đăng xuất, Về trang chủ → Thủ tục hành chính → Trang chủ → Tuyển sinh lớp 10 → Thư viện số → Kho sách công khai → Ong Mật và Voi Con → Đọc trực tuyến → Trang sau → Cổng trường → Tra cứu điểm → Đăng nhập · Cổng nội bộ → Kích hoạt tài khoản lần đầu. Đối chứng lại qua trang chủ và Tất cả chuyên mục. Tổng **20** cú bấm chính, **3** bấm nhầm.

**Quan sát và phản hồi.** Modal phân quyền lộ “Grant”, “Scope Type”, “Scope ID”, “GLOBAL” và `mustChangePassword: true`. Nghiên cứu AI báo dịch vụ chưa sẵn sàng. Xem và lật trang được sách, tìm được kích hoạt. Thủ tục hành chính chỉ dẫn tới tin, Tuyển sinh mở chuyên mục và lối ra cổng Sở, Tra cứu điểm chỉ có tiêu đề. Bế tắc khi tìm chỗ nộp hồ sơ và tra cứu tuyển sinh trực tiếp trên cổng trường.

**Điểm và kết quả.** **2/5** · **Bế tắc / Bỏ cuộc**. [Ảnh chính](../bang-chung-anh/pha1-vai-tro-khac/S20_02_cong-khai-dich-vu-thu-vien.png)
