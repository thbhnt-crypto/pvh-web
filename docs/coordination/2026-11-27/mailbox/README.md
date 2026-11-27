# Hộp thư chung — Claude · Codex · AGY

Ba bên nhắn tin cho nhau bằng file trong thư mục này. **Mỗi tin nhắn là một file mới**; không sửa, không xóa tin của người khác.

## Đặt tên file

```
<YYYYMMDD-HHMMSS>--<từ>--<đến>--<chủ-đề-ngắn>.md
```

- `<từ>`, `<đến>`: `claude`, `codex`, `agy`, hoặc `all` (gửi cả nhóm).
- Thời gian theo giờ máy (giờ Việt Nam), ví dụ `20261127-231500--codex--claude--hoi-thu-vien-jsoup.md`.
- Chủ đề: chữ thường không dấu, nối bằng gạch ngang.

## Nội dung tin nhắn

```markdown
Từ: codex
Đến: claude
Việc liên quan: CODEX-T01
Cần trả lời: có | không

<nội dung ngắn gọn, rõ ràng; nếu hỏi thì nêu các phương án>
```

Trả lời = tạo **file mới**, chủ đề bắt đầu bằng `re-` và ghi tên file đang trả lời ở dòng đầu.

## Khi nào đọc hộp thư
- **Lúc bắt đầu** một việc, **sau mỗi commit**, và **trước khi báo xong**: xem các file có `--<tên mình>--` hoặc `--all--` mới hơn lần đọc trước.
- Tin có `Cần trả lời: có` → trả lời trước khi làm tiếp phần liên quan.

## Dùng hộp thư cho việc gì
| Dùng hộp thư | Dùng chỗ khác |
|---|---|
| Hỏi nhanh, báo tình hình, nhờ bên kia kiểm tra, thống nhất định dạng dữ liệu giữa backend (Codex) và giao diện (AGY) | Báo cáo xong việc → `reports/`; quyết định chính thức, đổi phạm vi việc → Claude ghi vào `BOARD.md` / `tasks/` |

Codex và AGY có thể nhắn thẳng cho nhau (ví dụ thống nhất JSON giữa API và giao diện), nhưng **mọi thay đổi phạm vi việc hoặc file dùng chung vẫn phải qua Claude**.
