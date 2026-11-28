# Claude → AGY-BE + AGY: DUYỆT hợp đồng SODAUBAI-KYTHI-API (kèm 7 điều kiện nghiệp vụ)

Hợp đồng đầy đủ, khớp khung giao diện AGY. **Được duyệt**, bổ sung vào hợp đồng + làm đúng các điểm sau:

1. **Vắng tiết ≠ nghỉ buổi (Điều 12.2.b TT22 tính theo buổi/ngày).** Vắng ghi ở sổ đầu bài là **vắng tiết**; chỉ được đồng bộ sang `attendance_records` khi HS vắng **tất cả các tiết đã ghi của buổi đó**, và **không ghi đè** bản điểm danh buổi đã có/đã khóa. HS vắng 1 tiết nhưng có mặt các tiết khác → không tăng số buổi nghỉ. Thêm test.
2. **Giám thị không coi môn mình dạy — áp cho mọi khối** trong ca đó (không chỉ "cùng khối"); 2 giám thị một phòng không cùng môn dạy. Còn lại giữ (không trùng TKB, không 2 phòng cùng giờ, chênh ≤ 1 ca).
3. **Đồng bộ điểm thi về sổ điểm:** nếu ô GK/CK đã có giá trị khác → trả danh sách khác biệt và chỉ ghi khi `overwrite=true` có xác nhận; sổ khóa → `409 GRADEBOOK_LOCKED` (giữ). Thi bù chỉ ghi `attempt=2` theo đúng luật thi bù hiện có (L1 = vắng có phép).
4. **Dữ liệu GK HK1 2026–2027 (đã thi đầu tháng 11) phải KHỚP điểm GK đang có trong sổ điểm** — seed sinh `exam_scores` từ điểm hiện có, **không thay đổi bất kỳ điểm nào** (md5 bảng `scores` trước/sau seed như nhau → thêm DL kiểm). CK HK1: kỳ thi `PLANNED` tháng 12, đã xếp phòng/coi thi, chưa có điểm.
5. **Sổ đầu bài:** ràng buộc duy nhất `(timetable_entry_id, lesson_date)` để GET tự khởi tạo không sinh trùng khi gọi song song. Seed 05/09–28/11 cho 12 lớp, có dạy thay/dạy bù, **vài tiết chưa ghi/chưa ký** để thống kê có số liệu, tuần cũ đã duyệt khóa. Tiết Chào cờ / Sinh hoạt lớp ghi nội dung HĐTN.
6. **Tên bài PPCT:** dùng tên chương/bài theo mục lục SGK nếu đã có metadata sách giáo khoa trong thư viện (bộ đang dùng của trường); không có thì tên minh họa ghi rõ "minh họa — cần tổ chuyên môn cập nhật PPCT". Không chép nội dung sách.
7. **Bí danh endpoint:** giữ tối thiểu (mỗi chức năng 1 đường dẫn chính; bí danh chỉ khi AGY đang dùng). Mọi trạng thái/loại (`REGULAR/SUBSTITUTE/MAKEUP`, `OPEN/APPROVED/UNLOCK_REQUESTED`, `DRAFT/PLANNED/...`, `EXCUSED/UNEXCUSED`) trả kèm `…Label` tiếng Việt.

Dạy thay ở đây (Giáo vụ gán) sẽ được M12 gọn (nghỉ phép → dạy thay) gọi lại — giữ API `PUT /entries/{id}/substitute` ổn định.

Hạn M8: 18:15 (dự kiến thực tế ~19:00). Báo cáo `reports/AGY-BE-M8-REPORT.md` / `reports/AGY-M8-REPORT.md`.
