# Phân công 4 thành viên — chức năng thực tế

Ngày cập nhật: 12/11/2026. Đây là phân công phụ trách, đọc hiểu, demo và bảo trì mã nguồn hiện có; không phải xác nhận lịch sử ai đã viết phần nào.

Mỗi người phụ trách một nhóm chức năng xuyên suốt giao diện → API → database. Website chạy bằng React, Java, Python và PostgreSQL native; không cần Docker hoặc Redis.

| Thành viên | Nhóm chức năng chính | Sản phẩm có thể trình bày trực tiếp |
|---|---|---|
| **Trí** | **Trợ lý nhà trường và tra cứu thông minh** | Chatbot có dẫn nguồn, tìm tài liệu, quản lý kho kiến thức, tra cứu học tập cá nhân đúng quyền; cắm API để tổng hợp câu trả lời |
| **Khánh** | **Học vụ và học tập** | Lớp/học sinh, liên kết phụ huynh, điểm danh/xin phép, sổ điểm/lịch, bài tập và Quiz |
| **Việt** | **Cổng thông tin và dịch vụ trường học** | Tin tức/CMS, thư viện/mượn sách, nộp và xử lý hồ sơ hành chính, tra cứu tiến độ |
| **Kiệt** | **Quản trị và điều hành** | Tài khoản/phân quyền/phòng ban, Đoàn trường/thi đua, báo cáo/thông báo, vận hành/sao lưu |

## Đọc theo thứ tự

0. Người mới nhận source: làm theo [cài đặt cho nhóm trên Windows](CAI-DAT-CHO-NHOM.md).
1. Đọc tài liệu riêng: [Trí](TRI-CHATBOT.md), [Khánh](KHANH-HOC-VU.md), [Việt](VIET-CONG-THONG-TIN.md), [Kiệt](KIET-QUAN-TRI.md).
2. Mở màn hình tương ứng và làm kịch bản demo trong tài liệu.
3. Theo đường dẫn code, đọc component giao diện, controller, service rồi migration tạo bảng.
4. Với chatbot/database/API, đọc thêm [hướng dẫn cấu hình](CHATBOT-DATABASE-VA-API.md).

## Ranh giới để không sửa chồng nhau

- Trí sở hữu `modules/ai`, trang `AiPage`, công cụ tra cứu cá nhân và phần Python chatbot. Trí dùng API học vụ của Khánh; không tự viết lại cách tính điểm hay mở quyền xem học sinh.
- Khánh sở hữu `academic`, `attendance`, `grading`, `learning` và các trang nghiệp vụ tương ứng. Khi đổi dữ liệu trả về cho công cụ cá nhân, báo Trí cùng cập nhật.
- Việt sở hữu `content`, `library`, `administration` và cổng công khai. Việt tạo/công bố tài liệu gốc; Trí phụ trách việc đưa nguồn đã duyệt vào kho chatbot. Hai bước này có quyền riêng.
- Kiệt sở hữu `auth`, `user`, `organization`, `youth`, `reporting`, `notification` và script vận hành. Quyền quản trị kỹ thuật không mặc nhiên được đọc điểm/hồ sơ học sinh.
- File dùng chung như `App.tsx`, menu, security, cấu hình và migration mới: người phụ trách báo Kiệt trước khi sửa; Kiệt phối hợp tích hợp. Migration đã áp dụng phải giữ nguyên, thay đổi schema dùng số migration mới.
- Không chia theo kiểu một người chỉ giao diện, một người chỉ backend: mỗi người phải giải thích được một luồng hoàn chỉnh của nhóm mình.

## Cách nghiệm thu gọn

Mỗi nhóm demo một luồng thành công và một trường hợp bị từ chối/lỗi có ý nghĩa. Dữ liệu ghi phải còn sau F5; không dùng thông báo thành công giả. Chỉ kiểm tra thêm phần vừa thay đổi hoặc phụ thuộc trực tiếp, dùng lại bằng chứng đã có cho phần không đổi.

Trí tập trung sản phẩm dùng được: hỏi cách dùng web, tìm đúng tài liệu, mở nguồn và tra cứu cá nhân. Phần huấn luyện mô hình/nghiên cứu đang chờ duyệt dữ liệu, không nằm trong phần triển khai thực tế giao cho Trí ở tài liệu này.
