# Bộ dữ liệu chatbot DEMO v1

12 tài liệu hướng dẫn dùng website,36 cách hỏi và12 tình huống ranh giới. Đây là dữ liệu giả lập theo yêu cầu người dùng, không phải policy/văn bản chính thức của nhà trường và không phải dataset nghiên cứu1.200+120.

- `corpus.json`: nguồn, câu hỏi, cách diễn đạt và nội dung hướng dẫn.
- `documents/`:12 bản dễ đọc, đều gắn nhãn DEMO.
- `acceptance-cases.json`:48 tình huống hành vi; không dùng để công bố chất lượng chatbot thực tế.
- `manifest.json`: số lượng/hash, `official:false`.
- Policy hành vi: `backend/src/main/resources/chatbot-policy.json`.

Chạy `infra/scripts/seed-chatbot-demo.py` với Python env của dự án khi demo native/AI worker đang mở. Script chỉ dùng loopback và tài khoản mang tên DEMO; tạo bài qua CMS, người khác duyệt rồi đưa vào knowledge queue. Không ghi đè bài đã sửa, không tự công bố lại nguồn bị thu hồi.

Trong profile demo khi API tắt, chế độ ASK trích nội dung của nguồn DEMO đã được phép và kiểm lại quyền/phiên bản; đây không phải LLM sinh câu trả lời. Khi bật API với key/model đầy đủ, ASK tự chuyển sang adapter sinh câu trả lời từ các nguồn đã kiểm quyền. Bật API nhưng thiếu key/model sẽ báo lỗi cấu hình; không âm thầm giả lập thành công. Tóm tắt/soạn nháp vẫn cần provider. Xem [database và API](../../docs/nhom/CHATBOT-DATABASE-VA-API.md). Không đặt học phí/chỉ tiêu/ngày tuyển sinh giả; bot nói rõ chưa có thông tin. Khi có dữ liệu thật, cần policy/corpus được trường duyệt và hiệu chỉnh bộ lọc trước khi dùng chính thức.
