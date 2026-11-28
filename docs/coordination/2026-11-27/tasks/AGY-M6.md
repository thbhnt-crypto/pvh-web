# AGY-M6 — MỐC LỚN (đợt 6, phía giao diện): chạy nghiệm thu theo Kế hoạch 4 + ảnh minh chứng đầy đủ + kiểm tra chéo

Bên làm: **Antigravity giao diện (AGY)** · `D:\Đồ án chuyên ngành\agents\agy` · nhánh `agy/work` · **`git merge master` trước** (master đã có AGY-M5 + **CLAUDE-M5**: thư viện React tại `/thu-vien-so/*`, trang chính HTML do frontend phục vụ, **không còn Node 8800 / Python 5180**).
Kế hoạch: **KH4** toàn bộ (mục 4 CRUD phía giao diện, 5, 5.1, 6, 9, 10, 10.1, 11) · KH3 TH-04, TH-09, TH-11, PQ-01, PQ-05, NF-07.
**Làm trọn A → F, commit từng phần; chỉ nhắn hộp thư khi bị chặn; báo cáo một lần.** Mốc này **kiểm thử + chụp minh chứng**, chỉ sửa giao diện khi phát hiện lỗi (ghi `LOI.md`).

## Môi trường
- Chạy trên **bản chính 5173 → 8080** (dữ liệu V35, DL-01..18). Ca ghi dữ liệu dùng bản ghi `kt_`/`KT-` (KH4 cô lập dữ liệu). Claude sẽ nạp lại dữ liệu sạch sau đợt này.
- AGY-BE đang làm AGY-BE-M6 (API/phi chức năng) trên 8180 — phần API P2/C2/C3/U2/D2 do AGY-BE làm; AGY làm **phía giao diện** (P1, C1, R1, R2, U1, D1 bằng thao tác thật + ảnh).

## Phần A — Bộ CRUD phía giao diện (KH4 mục 4, 32 đối tượng)
Với mỗi đối tượng ở KH4 mục 4.2: chạy các ca **có trong cột "Ca áp dụng"** bằng thao tác giao diện thật (Playwright, `evidence()`): `C1` (biểu mẫu đã điền · thông báo thành công · danh sách sau khi thêm, F5 vẫn còn), `C2` (báo lỗi đúng trường), `R1` (lọc/tìm/phân trang), `R2` (chi tiết), `U1` (trước · sau), `U2` (2 tab cùng sửa → tab sau báo xung đột), `D1` (hộp xác nhận · danh sách sau xóa), `P1` (vai trò không có quyền: không thấy nút/menu). Ca `KAD` ghi lý do. Ảnh theo tên KH4 mục 9.1 (`<ĐT>-<ca>_<bước>_<vai-trò>_<cỡ>_<mô-tả>.png`).

## Phần B — Kiểm thử giao diện mọi trang (KH4 mục 6) + NF-07
- **Mọi trang** (trang chính HTML: trang chủ + các chuyên mục chính; thư viện React `/thu-vien-so/*` đủ 24 trang; cổng nội bộ theo từng vai trò) ở **1440 và 390**: checklist mục 6 (không tràn ngang, chữ không vỡ, nút bấm được bằng chạm, trạng thái trống/lỗi/đang tải, tiêu đề trang, tiếng Việt đúng).
- **NF-07:** chạy bộ e2e chính trên **Edge và Chrome** (thêm project Chrome vào `playwright.pvh.config.ts`).
- **TH-04:** so ảnh thư viện React `/thu-vien-so/*` với ảnh chuẩn `docs/baseline/2026-11-27/` (bản Python cũ) từng trang — lệch thì ghi lý do (thay đổi có chủ đích như thêm sách giấy/đăng nhập trường) hoặc sửa.
- **TH-11:** ảnh + kết quả chứng minh trang chính và thư viện chạy đủ khi **Node/Python đã tắt** (đọc EPUB, trang SGK, PDF OpenStax, hỏi đáp Liên hệ, tin tức).

## Phần C — 8 chuỗi nghiệp vụ thật (KH4 mục 5.1) chạy lại toàn bộ trên bản chính
Dùng `pvh-full.spec.ts` (đã có), cập nhật đường dẫn `/thu-vien-so/*`, chạy lại NV-01..NV-08 + 14 vai trò, mỗi bước có ảnh. Bổ sung bước kiểm số liệu hiển thị khớp backend (TBm, late_days, phổ điểm…) như các mốc trước.

## Phần D — Thư viện ảnh & tổng hợp (KH4 mục 9.4)
- `docs/acceptance/2026-11-28/evidence/<21 thư mục phân hệ>/` + `manifest.json` (gộp ảnh của AGY-M3..M6 cần cho nghiệm thu, không trùng lặp).
- `docs/acceptance/2026-11-28/gallery.html`: trang xem ảnh theo phân hệ / ca / vai trò (file tĩnh, mở bằng trình duyệt, không cần máy chủ).
- Bảng `docs/acceptance/2026-11-28/ui-matrix.md`: đối tượng × ca × vai trò → đạt/lỗi/KAD + đường dẫn ảnh.

## Phần E — Kiểm tra chéo Claude ↔ AGY (KH4 mục 10.1)
Đọc kết quả kiểm tra dữ liệu + API của AGY-BE-M6 khi có (`evidence/AGY-BE-M6/`) và các QC Claude đã ghi trong `TIEN-DO-NGHIEM-THU.md`; ghi nhận xét chéo vào `docs/acceptance/2026-11-28/KIEM-TRA-CHEO-AGY.md` (chỗ nào ảnh/kết quả chưa đủ chứng minh tiêu chí KH3).

## Phần F — Kiểm tra + báo cáo
`npm run build`, `npm run lint` (0 lỗi), `npx vitest run` ×2, Playwright toàn bộ trên 5173 (Edge + Chrome, ghi số thật); `LOI.md` (lỗi tìm thấy + đã sửa); `reports/AGY-M6-REPORT.md`; nhắn `--agy--claude--xong-agy-m6`.

## Quyền sửa file dùng chung
`App.tsx`, `DashboardLayout.tsx` (chỉ sửa lỗi), `frontend/e2e/**`, `frontend/playwright*.config.ts`, thư mục mới `docs/acceptance/2026-11-28/**`. Không sửa backend, `vite.config.ts`, `nginx.conf`, `api/client.ts`, `context/*`, `package.json`, `phan-van-hon-local/**`.
