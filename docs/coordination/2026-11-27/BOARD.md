# BOARD — bảng việc 3 bên

Chỉ **Claude** sửa file này. Quy trình: [QUY-TRINH.md](QUY-TRINH.md).
Trạng thái: CHỜ (chưa giao) · **ĐÃ GIAO** · ĐANG LÀM · CHỜ REVIEW · ĐÃ GỘP · TRẢ LẠI · BLOCKED

`master` hiện tại: giai đoạn 0a đã gắn trang chính + thư viện vào cổng 5173 (commit `4a577b1`).

## Đợt 1 — sau giai đoạn 0a

| Mã | Bên | Việc | Phụ thuộc | Trạng thái |
|---|---|---|---|---|
| CLAUDE-T01 | Claude | Ghi bản chuẩn: JSON mọi API trang chính + thư viện, ảnh chụp mọi trang (máy tính + điện thoại) → `docs/baseline/2026-11-27/` (53 API, 44 ảnh) | 0a | ĐÃ GỘP |
| CLAUDE-T02 | Claude | Migration V24 (tin tự động, hỏi đáp) theo Kế hoạch 2 | — | ĐANG LÀM |
| [CODEX-T01](tasks/CODEX-T01.md) | Codex | Hợp đồng 9 API trang chính + chuyển phần lấy tin (14 nguồn, 10 chuyên mục) sang Java, chưa cần DB, có test bằng dữ liệu mẫu | — | ĐANG LÀM |
| [AGY-T01](tasks/AGY-T01.md) | AGY | Danh mục giao diện thư viện cũ + bộ khung thư viện React ở `/thu-vien-moi/*` (layout, trang chủ, danh mục, chi tiết sách) dùng API thư viện hiện có | — | ĐANG LÀM |

## Đợt 2 — dự kiến (chưa giao)

| Mã | Bên | Việc | Phụ thuộc |
|---|---|---|---|
| CODEX-T02 | Codex | Nối phần lấy tin vào bảng V24, tác vụ định kỳ, 9 endpoint `/api/v1/portal/*` khớp bản chuẩn | CODEX-T01, CLAUDE-T01, CLAUDE-T02 |
| AGY-T02 | AGY | Thư viện React: SGK, học liệu, hướng dẫn, trang tài khoản, trình đọc (bọc JS cũ) | AGY-T01, CLAUDE-T01 |
| CLAUDE-T03 | Claude | Giai đoạn 1: V25 vai trò/quyền, lọc menu theo quyền, sửa 403/404 | CLAUDE-T02 |
| CLAUDE-T04 | Claude | Chuyển đường dẫn từng API trang chính sang Java khi khớp bản chuẩn; tắt Node | CODEX-T02 |

## Nhật ký
- 27/11 — Tạo worktree `agents/codex` (nhánh `codex/work`) và `agents/agy` (nhánh `agy/work`); DB `thptphanvanhon_codex`, `thptphanvanhon_codex_test`; giao CODEX-T01, AGY-T01.
- 27/11 — Người dùng đã khởi động Codex và AGY; Claude bắt đầu CLAUDE-T01, CLAUDE-T02.
- 27/11 — Mở hộp thư chung `mailbox/`. CLAUDE-T01 xong: bản chuẩn ở `docs/baseline/2026-11-27/`.
