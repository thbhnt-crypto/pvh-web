# Trí — Trợ lý nhà trường và tra cứu thông minh

## Chức năng dùng để làm gì?

Giúp học sinh/phụ huynh hỏi cách dùng website, tìm hướng dẫn và mở tài liệu gốc. Cán bộ được quyền có thể quản lý nguồn kiến thức. Người đã đăng nhập dùng công cụ riêng để tra cứu học tập trong phạm vi được phép.

Phần của Trí có điểm nhấn nhưng thực tế: chatbot + tìm tài liệu + quản lý nguồn + tra cứu cá nhân. Không cần tự huấn luyện mô hình.

| Chức năng | Người dùng làm gì? | Trạng thái/phụ thuộc |
|---|---|---|
| Hỏi đáp có nguồn | Hỏi cách đăng nhập, xem điểm, mượn sách, nộp hồ sơ; bấm nguồn để đối chiếu | 12 hướng dẫn DEMO đã có trong database |
| Tìm trích đoạn tài liệu | Nhập câu hỏi để lấy đoạn tài liệu liên quan | Tìm bằng bộ mã hóa local, không cần API trả phí |
| Quản lý kho kiến thức | Chọn bài/tài liệu đã công bố, xác nhận không chứa hồ sơ cá nhân, đưa vào kho và xem trạng thái | BGH/thủ thư theo quyền; bài CMS do BGH xác nhận |
| Vô hiệu hóa nguồn | Loại nguồn hết hiệu lực khỏi câu trả lời | Có kiểm lại quyền và phiên bản nguồn trước khi trả lời |
| Tra cứu cá nhân | Chọn công cụ học tập sau khi đăng nhập | Backend kiểm quyền; không gửi bảng điểm vào kho tài liệu |
| Tổng hợp bằng API | Viết câu trả lời dựa trên các đoạn đã được phép | Adapter đã có; cần key/model hợp lệ, chưa gọi API thật |
| Tóm tắt/soạn nháp | Hỗ trợ cán bộ được phân quyền | Cần API; kết quả soạn nháp cần người dùng xem lại |

## Màn hình và luồng xử lý

- Khách mở nút trợ lý trên cổng công khai; người đăng nhập mở `/portal/tro-ly-ai`.
- Chat giữ tối đa 10 lượt trong phiên giao diện, có nút xóa. Danh sách chat này không phải kho lịch sử hội thoại bền vững và không được gửi làm bộ nhớ hội thoại cho API ở các lượt sau.
- Tab quản lý nguồn chỉ hiện với người có quyền. Công cụ cá nhân yêu cầu đăng nhập.

Một câu hỏi đi qua các bước:

1. React gửi câu hỏi tới Java.
2. Java kiểm phạm vi câu hỏi: chào hỏi, ngoài trường học, thiếu dữ liệu, yêu cầu hồ sơ cá nhân hoặc cố bỏ qua policy.
3. Python tìm các đoạn liên quan trong PostgreSQL. Java lọc lại nguồn theo quyền, trạng thái công bố và phiên bản.
4. Khi API tắt, nguồn DEMO phù hợp được trả dưới dạng trích hướng dẫn. Khi API bật đủ cấu hình, máy chủ gửi các đoạn đã lọc tới API để tổng hợp.
5. Java kiểm dẫn nguồn, kiểm lại quyền/phiên bản rồi mới trả câu trả lời. Nguồn không hợp lệ hoặc API lỗi thì không phát hành câu trả lời giả.

**API không kết nối trực tiếp toàn bộ database.** Máy chủ đọc dữ liệu được phép rồi gửi một số đoạn liên quan. Điểm/chuyên cần/hồ sơ cá nhân đi qua công cụ nghiệp vụ riêng.

## Các bảng cần hiểu

| Bảng | Vai trò |
|---|---|
| `content_posts`, `documents` | Bản gốc của bài viết/tài liệu do Việt phụ trách |
| `knowledge_sources` | Nguồn được duyệt, phiên bản, bật/tắt, trạng thái nhập |
| `knowledge_chunks` | Các đoạn văn bản và vector 384 chiều dùng tìm kiếm; hiểu đơn giản là số biểu diễn nội dung |
| `ai_ingestion_jobs` | Hàng đợi xử lý tài liệu lưu trong PostgreSQL, thay cho Redis |
| `ai_answer_receipts` | Biên nhận câu trả lời sinh bằng API cho người đăng nhập; không lưu toàn bộ nội dung chat |
| `ai_feedback` | Phản hồi gắn với biên nhận; không tự động biến thành dữ liệu huấn luyện |

Schema: `backend/src/main/resources/db/migration/V13__knowledge_and_ai_feedback.sql`, `V18__ai_ingestion_jobs.sql`. Câu SQL kiểm tra chỉ đọc: [chatbot-inspect.sql](chatbot-inspect.sql).

## Đọc code ở đâu?

- Giao diện: `frontend/src/pages/portal/AiPage.tsx`; công cụ cá nhân: `PersonalRecords.tsx`.
- API hỏi đáp/tìm/nguồn: `backend/src/main/java/vn/edu/thptphanvanhon/backend/modules/ai/AiController.java`.
- Chọn chế độ, kiểm nguồn: `AiService.java`, `KnowledgeGuard.java`, `KnowledgeService.java` cùng thư mục.
- Quy tắc trả lời: `ChatbotPolicy.java` và `backend/src/main/resources/chatbot-policy.json`.
- Tra cứu cá nhân: `PersonalToolsController.java`, `PersonalToolsService.java` cùng module AI; tái sử dụng quyền học vụ.
- Python: `ai-service/app/knowledge.py` tìm kiếm; `worker.py` nhập tài liệu; `ai_api.py` gọi API; `chatbot_policy.py` hướng dẫn sinh câu trả lời.
- Dữ liệu dễ đọc: `data/chatbot-demo-v1/corpus.json` và `documents/`.

API chính: `POST /api/v1/public/ai/ask`, `/public/ai/search`; phiên đăng nhập có `/ai/ask`, `/ai/search`, `/ai/personal-tools`. Quản lý nguồn dùng `/api/v1/ai/knowledge`. Các POST qua cơ chế CSRF của ứng dụng.

## Kịch bản demo khoảng 4 phút

1. Hỏi “Làm sao đăng nhập vào website?” → hướng dẫn DEMO và nguồn; bấm nguồn mở được.
2. Chuyển “Tìm trích đoạn tài liệu”, hỏi về mượn sách → đoạn liên quan và dẫn nguồn.
3. Hỏi “Cách nấu phở?” → từ chối ngoài phạm vi. Hỏi điểm cá nhân khi chưa đăng nhập → yêu cầu đăng nhập/công cụ phù hợp.
4. Đăng nhập BGH, mở quản lý nguồn → chỉ ra tên, phiên bản, trạng thái `READY` và thao tác vô hiệu hóa. Chỉ thao tác tắt nguồn trên nguồn thử riêng nếu cần demo thay đổi.
5. Đăng nhập học sinh/phụ huynh, mở công cụ cá nhân → chọn đúng đối tượng được quyền xem.

Nghiệm thu phần vừa sửa: câu hỏi có căn cứ trả đúng nguồn; câu ngoài phạm vi bị từ chối; thiếu key không giả vờ đã dùng AI; người sai quyền không quản lý được kho nguồn. Bộ kiểm hiện có nằm ở `AiServiceTest.java`, `ai-service/tests/test_chatbot_policy.py`, `test_generation_adapter.py`.

## Cách nói khi thuyết minh

“Em phụ trách trợ lý hỏi đáp và tra cứu. Tài liệu được duyệt trước khi nhập vào database. Khi có câu hỏi, hệ thống tìm nội dung liên quan, kiểm quyền rồi trả lời kèm nguồn. Có thể cắm API để diễn đạt câu trả lời; dữ liệu cá nhân được tra cứu qua API nghiệp vụ có phân quyền.”

Giới hạn phải nói đúng: dữ liệu hiện là DEMO, chưa phải quy định chính thức; bộ lọc và tìm kiếm cần hiệu chỉnh với dữ liệu thật. Chưa có bằng chứng API thật hoạt động khi chưa cung cấp key/model hợp lệ.
