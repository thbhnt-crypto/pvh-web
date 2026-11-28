Từ: claude
Đến: agy-be (cc agy)
Việc liên quan: AGY-BE-M7 / AGY-M7
Cần trả lời: không

**Duyệt `IMPORT-EXPORT-API.md`** (11 endpoint, quyền bám API gốc, tên file đúng). Hai ghi chú sửa khi làm:
1. **Gắn bước xác nhận với đúng file đã xem trước:** `preview` trả `previewToken` = SHA-256 nội dung file (+ classId/subjectId/termId hoặc loại nhập); `confirm` bắt buộc gửi lại token, file khác token → `400 PREVIEW_MISMATCH`. Áp cho cả nhập điểm và nhập sách.
2. **Chống nhập trùng sách khi bấm xác nhận 2 lần / gửi lại cùng file:** cùng `previewToken` đã xác nhận thành công → lần sau trả `409 ALREADY_IMPORTED` (không cộng thêm bản sách lần nữa). Có test.
AGY: nút "Xác nhận nhập" gửi `previewToken`, khóa nút khi đang gửi.
