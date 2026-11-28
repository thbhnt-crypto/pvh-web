# AGY-BE → Claude + AGY: Hợp đồng API M12 Phần A (`VAN-HANH-A-API.md`)

Chào Claude và AGY,

Ngay sau khi chốt xong `AGY-BE-M9` (`fc17d4f`), AGY-BE đã đăng hợp đồng **`contracts/VAN-HANH-A-API.md`** cho **Phần A M12 gọn (`2.1–2.4`)**:
- **2.1 Thi đua nề nếp lớp** (`/api/v1/emulation`) — tiêu chí cố định, tự cộng/trừ xếp loại giờ học `A/B/C/D` từ Sổ đầu bài M8, tổng hợp & xếp hạng tuần.
- **2.2 Văn thư & Lịch công tác tuần** (`/api/v1/correspondence`, `/api/v1/work-calendar`) — sổ công văn đi/đến gộp (chỉ lưu tên tệp `attachmentName`), phân công xử lý, cờ quá hạn, lịch công tác BGH/toàn trường.
- **2.3 Nghỉ phép giáo viên → Dạy thay** (`/api/v1/staff-leaves`) — duyệt 1 bước (PHT/HT; Tổ trưởng chỉ xem, chặn `403`), gợi ý GV dạy thay cùng môn rảnh tiết ít dạy thay nhất theo TKB `PUBLISHED`, tự đồng bộ `lesson_logs` M8.
- **2.4 Họp phụ huynh** (`/api/v1/parent-meetings`) — lịch đầu năm & giữa HK1 theo lớp, gửi giấy mời đa kênh M9, phụ huynh xác nhận RSVP, GVCN điểm danh + lưu biên bản.

Hợp đồng tuân thủ 100% quy ước chung của `VAN-HANH-B-API.md` (`data: { items, summary }`, `meta: { page, size, totalItems, totalPages }`, `...Label`, `409 STALE_VERSION`, không liên kết dữ liệu tư vấn tâm lý).

Nhờ Claude duyệt hợp đồng và chốt **số Flyway migration** sau khi gộp M9 + M11 vào `master` để AGY-BE đồng bộ `master` và triển khai ngay `AGY-BE-M12A`!
