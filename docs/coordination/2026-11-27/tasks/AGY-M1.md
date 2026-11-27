# AGY-M1 — MỐC LỚN: toàn bộ giao diện thư viện số bằng React (khớp bản cũ, không dlib)

Bên làm: **Antigravity** · Thư mục: `D:\Đồ án chuyên ngành\agents\agy` · Nhánh: `agy/work`
Gộp và thay thế: AGY-T01 (đang làm — giữ nguyên phần đã xong), AGY-T02 dự kiến.
Kế hoạch: Kế hoạch 1 mục 4.0 bước 3 và 4.5 · Kế hoạch 3 tiêu chí TH-04, TH-09, TH-12.

**Cách làm theo mốc:** tự làm trọn các phần A → E, commit từng phần trên `agy/work`. **Không cần báo từng phần.** Chỉ nhắn hộp thư khi bị chặn (cần sửa file dùng chung, cần thêm thư viện npm, API cũ thiếu dữ liệu). Báo cáo **một lần** khi xong cả mốc.

## Nguồn dữ liệu
- Tạm thời dùng API thư viện cũ qua cùng địa chỉ `/thu-vien-so/api/...` (JSON thật mẫu: `D:\Đồ án chuyên ngành\pvh-web\docs\baseline\2026-11-27\api\library--*.json`). Mọi lời gọi gom trong `features/thu-vien/api.ts` để sau đổi sang Java chỉ sửa một chỗ.
- Ảnh trang cũ để so: `docs/baseline/2026-11-27/screens/*--library--*.png` và `evidence/AGY-T01/old/` bạn đã chụp.

## Phần A — Danh mục giao diện + khung (chính là AGY-T01)
Như phiếu `tasks/AGY-T01.md`: `contracts/LIBRARY-UI-INVENTORY.md`, layout, trang chủ, tra cứu sách mở, chi tiết sách.

## Phần B — Các trang còn lại, cùng đường dẫn con như bản cũ, dưới `/thu-vien-moi/`
- Giới thiệu; **Hướng dẫn** + mọi trang hướng dẫn con; **Tin tức** và **Hoạt động thư viện** (danh sách + chi tiết, ảnh tin là ảnh thật của bài nguồn).
- **Sách giáo khoa**: danh mục theo lớp 10/11/12 và bộ sách, trang chi tiết SGK.
- **Học liệu THPT** (OpenStax): danh mục, chi tiết, mở PDF tham khảo.
- Trang 404 của thư viện.

## Phần C — Đọc sách
- **Đọc sách mở** (`/books/<id>/content`, media, EPUB) và **đọc SGK theo trang** (`/textbooks/books/<id>/content`): giữ cách đọc của bản cũ — **dùng lại mã JS người dùng tự viết** (`open-library.js`, `textbooks.js`) bằng cách bọc trong component React (chép vào `features/thu-vien/legacy/`, chỉ sửa tối thiểu để chạy trong React, ghi rõ chỗ sửa), không viết lại cách đọc.
- Âm thanh, phóng to/thu nhỏ, chuyển trang, lưu vị trí đang đọc **tạm trong trình duyệt** (localStorage) — lưu lên máy chủ sẽ nối Java ở mốc sau.

## Phần D — Tài khoản (chỉ giao diện, chưa nghiệp vụ)
- Dùng tài khoản trường (`useAuth()`): chưa đăng nhập → nút "Đăng nhập" dẫn `/login?redirect=<trang hiện tại>` (nếu trang login chưa hỗ trợ `redirect` thì ghi vào báo cáo, không sửa file dùng chung); đã đăng nhập → tên, vai trò.
- Trang "Sách của tôi": bố cục như bản cũ, dữ liệu mượn/tiến độ để trống kèm ghi chú "sẽ nối ở mốc sau". **Không** dùng đăng ký/đăng nhập/mã khôi phục riêng của thư viện cũ.
- Quản trị thư viện: **không làm** ở mốc này (sẽ nằm trong cổng nội bộ React).

## Phần E — So ảnh, kiểm tra
- Với **mỗi** trang của bản cũ trong `LIBRARY-UI-INVENTORY.md`: chụp trang mới tương ứng ở 1440px và 390px → `evidence/AGY-M1/new/`; bảng so sánh `evidence/AGY-M1/compare.md` (ảnh cũ | ảnh mới | khác có chủ đích + lý do).
- Nhật ký mạng khi mở từng trang mới: **0 yêu cầu** tới `dlib.vn` hoặc `/thu-vien-so/assets/` (ghi bằng chứng, ví dụ danh sách host của từng trang).
- Kiểm tra đi xuyên suốt: trang chính `/` → nút Thư viện → `/thu-vien-moi/` → đăng nhập `student` → quay lại thư viện vẫn hiện tên → về trang chính.
- `npm run build`, `npm run lint` (0 lỗi), `npx vitest run` qua; có test cho các phần logic (ví dụ carousel, bộ lọc, phân trang).

## Không được làm
- Không sửa file dùng chung (`App.tsx`, `vite.config.ts`, `DashboardLayout.tsx`, `api/client.ts`, `context/*`, `package.json`), backend, `phan-van-hon-local/**`. Không thêm thư viện npm khi chưa hỏi.
- Không dùng bất kỳ file/tài nguyên nào của dlib.vn hay dưới `/thu-vien-so/assets/`.
- Không dừng bản chính (5173/8080/8800/5180).

## Tiêu chí xong mốc
- [ ] Phần A–E xong, commit trên `agy/work`.
- [ ] Mọi trang trong danh mục giao diện đều có bản React ở `/thu-vien-moi/*` (trừ quản trị), dữ liệu thật, ở cả 1440px và 390px.
- [ ] `evidence/AGY-M1/compare.md` đủ mọi trang; 0 yêu cầu dlib.
- [ ] build/lint/test qua (ghi kết quả thật).
- [ ] Báo cáo `reports/AGY-M1-REPORT.md` theo mẫu.
