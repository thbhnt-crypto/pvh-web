# Quy trình điều phối 3 bên — Claude Code · Codex · Antigravity

Cập nhật 27/11/2026. Áp dụng cho dự án `pvh-web` (trường THPT Phan Văn Hớn).
Kế hoạch gốc: [Kế hoạch 1](../../implementation/KE-HOACH-1-THIET-KE-HE-THONG.md) · [Kế hoạch 2](../../implementation/KE-HOACH-2-THIET-KE-CSDL.md) · [Kế hoạch 3](../../implementation/KE-HOACH-3-NGHIEM-THU.md).

## 1. Vai trò

| Bên | Vai trò | Được sửa |
|---|---|---|
| **Claude Code** (điều phối) | Kiến trúc, giao việc, giữ migration và file dùng chung, review, gộp code, nghiệm thu | Mọi file; **duy nhất** được sửa `BOARD.md`, file dùng chung (mục 4) và tạo migration |
| **Codex** | Backend Java, thuật toán, script dữ liệu — luôn kèm test | Chỉ các file ghi trong phiếu giao việc của mình |
| **Antigravity (AGY)** | Giao diện React, kiểm tra trên trình duyệt, so ảnh | Chỉ các file ghi trong phiếu giao việc của mình |

Người dùng là cầu nối: dán nội dung khởi động một lần, sau đó chỉ cần nhắn ngắn (mục 6).

## 2. Kênh liên lạc (qua file, không cần nhắn trực tiếp)

Tất cả nằm trong thư mục này của **bản chính** (`D:\Đồ án chuyên ngành\pvh-web\docs\coordination\2026-11-27\`):

| File | Ai ghi | Nội dung |
|---|---|---|
| `BOARD.md` | Claude | Bảng việc: mã việc, bên làm, trạng thái, phụ thuộc |
| `tasks/<MÃ>.md` | Claude | Phiếu giao việc chi tiết |
| `reports/<MÃ>-REPORT.md` | Bên làm việc đó | Báo cáo khi xong hoặc bị chặn |
| `questions/<MÃ>-Q<n>.md` | Codex/AGY | Câu hỏi cần Claude trả lời; Claude trả lời ngay trong file |
| `contracts/*.md` | Bên được giao | Hợp đồng API, danh mục giao diện |
| `evidence/<MÃ>/` | Bên làm việc đó | Ảnh chụp, log test, JSON so sánh |
| `mailbox/` | Cả 3 bên | **Hộp thư chung**: mỗi tin nhắn một file `<thời gian>--<từ>--<đến>--<chủ đề>.md`. Cách dùng: [mailbox/README.md](mailbox/README.md). Đọc hộp thư lúc bắt đầu việc, sau mỗi commit, trước khi báo xong |

Codex và AGY **chỉ ghi** vào `reports/`, `questions/`, `contracts/`, `evidence/`, `mailbox/` của bản chính (đúng mã việc của mình). Không sửa file nào khác trong bản chính.

## 3. Git, thư mục làm việc, cổng

| Bên | Thư mục làm việc | Nhánh | Cổng |
|---|---|---|---|
| Claude | `D:\Đồ án chuyên ngành\pvh-web` | `master` | frontend 5173 · backend 8080 · trang chính 8800 · thư viện 5180 · mail 8025/1025 |
| Codex | `D:\Đồ án chuyên ngành\agents\codex` | `codex/work` | backend 8180 · frontend 5273 · DB `thptphanvanhon_codex` (test: `thptphanvanhon_codex_test`) · dùng chung trang chính 8800 |
| AGY | `D:\Đồ án chuyên ngành\agents\agy` | `agy/work` | frontend 5373 · dùng chung backend 8080 và trang chính 8800 |

- PostgreSQL chung một máy chủ (`127.0.0.1:55432`, user/pass demo `postgres`/`postgres`), mỗi bên một database.
- Bản chính (5173/8080/8800/5180) do Claude giữ chạy. Codex/AGY **không dừng, không khởi động lại** bản chính, không chạy `native-demo.ps1`.
- Đầu mỗi việc: `git merge master` để lấy bản mới nhất. Commit nhỏ, rõ nghĩa, tiếng Việt, trên nhánh của mình. **Không** merge vào `master`, **không** push, **không** rebase lịch sử đã có.
- Cuối mỗi commit thêm dòng: `Co-Authored-By: <tên công cụ>` theo quy ước của công cụ đó (nếu có).
- Máy dùng JDK 23: trước khi build backend luôn đặt `$env:MAVEN_ARGS='-Dmaven.compiler.proc=full'`.

## 4. File dùng chung — chỉ Claude sửa

`frontend/src/App.tsx`, `frontend/vite.config.ts`, `frontend/src/components/layout/DashboardLayout.tsx`, `frontend/src/api/client.ts`, `frontend/src/context/*`, `frontend/package.json` (thêm thư viện thì hỏi trước qua `questions/`), `backend/pom.xml`, `backend/src/main/java/**/core/security/**`, `backend/src/main/resources/application*.yml`, `backend/src/main/resources/db/migration/**`, `infra/**`, `.env.example`, `docs/implementation/**`, `phan-van-hon-local/**` (trừ khi phiếu giao việc cho phép).

Cần đổi file dùng chung → viết `questions/<MÃ>-Q<n>.md` mô tả chính xác thay đổi; Claude làm.

## 5. Vòng đời một việc

1. Claude viết `tasks/<MÃ>.md` và đặt trạng thái **ĐÃ GIAO** trong `BOARD.md`.
2. Bên nhận đọc phiếu, `git merge master`, làm trong thư mục của mình.
3. Bị chặn → ghi `questions/` hoặc báo cáo trạng thái `BLOCKED`, rồi dừng.
4. Việc được giao theo **mốc lớn** (`tasks/<BÊN>-M<n>.md`): tự làm trọn các phần, commit từng phần, **không báo từng phần**. Xong cả mốc → chạy đủ test, ghi `reports/<MÃ>-REPORT.md` (mẫu bên dưới), nhắn hộp thư `--<bạn>--claude--xong-<mã>`, báo người dùng một câu: "Xong <MÃ>, đã ghi báo cáo." Sau đó **không tắt**: cứ khoảng 2–3 phút đọc `mailbox/` và `BOARD.md`; khi Claude giao mốc mới (tin `--claude--<bạn>--giao-...`) thì làm tiếp ngay.
5. Claude review diff nhánh, chạy test, gộp vào `master`, cập nhật `BOARD.md` (**ĐÃ GỘP** hoặc **TRẢ LẠI** kèm lý do), giao việc tiếp.

**Không tự nhận việc ngoài phiếu.** Không tự sửa lỗi ở phần của bên khác — ghi vào báo cáo.

### Mẫu báo cáo `reports/<MÃ>-REPORT.md`

```markdown
# <MÃ> — <tên việc>
Trạng thái: DONE | BLOCKED | PARTIAL
Nhánh / commit: codex/work @ <sha> (hoặc agy/work)

## Đã làm
- ...
## File đã sửa / thêm
- ...
## Kiểm tra đã chạy (lệnh + kết quả thật)
- `...` → ...
## Tiêu chí trong phiếu
- [x] ... (bằng chứng: evidence/<MÃ>/...)
- [ ] ... (chưa đạt vì ...)
## Việc còn lại / rủi ro / câu hỏi
- ...
```

Chỉ ghi kết quả đã chạy thật. Không ghi "đã kiểm tra" nếu chưa chạy.

## 6. Người dùng nhắn gì

| Khi | Nhắn cho | Nội dung |
|---|---|---|
| Lần đầu | Codex / AGY | Dán file `KHOI-DONG-CODEX.md` / `KHOI-DONG-AGY.md` |
| Codex/AGY báo xong | Claude | "Codex xong <MÃ>" / "AGY xong <MÃ>" |
| Claude đã giao việc mới | Codex / AGY | "Đọc BOARD.md, làm việc đang giao cho bạn." |

## 7. An toàn dữ liệu
- Không đưa `.env`, SQLite, `library-admin-access.txt`, khóa API vào git, log, báo cáo.
- Dữ liệu demo là giả lập; không dùng dữ liệu người thật.
- Không tải/chép tài nguyên của dlib.vn vào mã mới.
