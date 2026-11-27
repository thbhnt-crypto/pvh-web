# AGY-M5 — MỐC LỚN (đợt 5): giao diện ngân hàng đề + chuẩn bị chuyển hẳn thư viện + e2e xuyên suốt toàn hệ thống

Bên làm: **Antigravity giao diện (AGY)** · `D:\Đồ án chuyên ngành\agents\agy` · nhánh `agy/work` · **`git merge master` trước** (master đã có AGY-M4 + AGY-BE-M4).
Hợp đồng: [`contracts/EXAMBANK-API.md`](../contracts/EXAMBANK-API.md) (AGY-BE đang làm backend AGY-BE-M5 — khi chưa có API thì làm theo hợp đồng, **không thêm fallback dữ liệu giả vào bản chạy thật**: dữ liệu mẫu chỉ trong test).
Kế hoạch: KH1 4.0 bước 3, 4.6 · KH3 NHD-01..06, TH-09, TH-11 · KH4 NV-07, NV-08, mục 9.
**Làm trọn A → E, commit từng phần; chỉ nhắn hộp thư khi bị chặn; báo cáo một lần.**

## Quyền sửa file dùng chung (chỉ mốc này)
`App.tsx` (thêm route), `DashboardLayout.tsx` (thêm menu theo ma trận quyền), `frontend/e2e/**`, `frontend/playwright*.config.ts`. Không sửa backend, `vite.config.ts`, `nginx.conf`, `api/client.ts`, `context/*`, `package.json`, `phan-van-hon-local/**` (Claude làm phần chuyển hẳn).

## Phần A — Chuẩn bị chuyển hẳn thư viện (Claude sẽ làm CLAUDE-M5 ngay sau mốc này)
- Thư viện React đang ở `/thu-vien-moi/*`. Khi chuyển hẳn, Claude sẽ phục vụ nó tại **`/thu-vien-so/*`** (giữ nguyên địa chỉ cũ mà trang chính và người dùng đang dùng). Yêu cầu: **gom đường dẫn gốc thư viện về một hằng duy nhất** (ví dụ `LIBRARY_BASE`) cho mọi `Link`, `navigate`, `?redirect=`, `<base>` của trình đọc, `evidence()`/e2e — đổi một chỗ là chạy ở `/thu-vien-so`. Giữ `/thu-vien-moi/*` chuyển hướng sang gốc mới.
- Rà **mọi đường dẫn cũ của thư viện Python** trong `contracts/LIBRARY-UI-INVENTORY.md` (kể cả trang con, `?page=`, `/sach/...`, `/doc/...`, `/huong-dan`…) → bảng ánh xạ sang route React tương ứng (ghi vào `contracts/LIBRARY-ROUTE-MAP.md`), để Claude cấu hình chuyển hướng không mất trang nào.
- Bảo đảm thư viện React **không còn gọi `/thu-vien-so/api`** (đã đổi sang Java ở AGY-M4) và **không phụ thuộc file tĩnh nào của bản Python** (ảnh/CSS/JS dưới `/thu-vien-so/assets` hay `/thu-vien-so/*.js`): liệt kê và chép phần cần dùng (CSS, ảnh do người dùng tự làm) vào `frontend/public/thu-vien/` hoặc `features/thu-vien/`.

## Phần B — Ngân hàng đề (`frontend/src/features/ngan-hang-de/**`)
- **GV:** ngân hàng câu hỏi (lọc môn/khối/chủ đề/mức độ NB-TH-VD-VDC/nguồn/trạng thái; xem câu VNHSGE kèm ghi nguồn + lời giải; thêm/sửa câu của mình; nhập Excel/GIFT/Moodle XML có xem trước + báo lỗi từng dòng).
- **Tạo đề:** chọn tay hoặc theo **ma trận** số câu × mức độ (hiện bảng ma trận, đổi seed để trộn lại), hoặc tải file đề + đáp án; phân loại môn/khối/học kỳ/loại đề; xem trước đề như HS thấy.
- **Chia sẻ tổ → tổ trưởng duyệt** (đúng tổ); giao đề cho lớp (mở/đóng, số lần làm).
- **HS:** danh sách đề được giao (còn hạn/sắp mở/đã đóng), **làm bài có đồng hồ** (giờ lấy từ server, tự nộp khi hết giờ, lưu tạm khi mất mạng/tải lại, không sửa sau nộp), các dạng MCQ / đúng-sai 4 ý / trả lời ngắn / tự luận; xem kết quả + lời giải khi GV cho phép.
- **GV chấm tự luận** (điểm + nhận xét từng câu); **thống kê**: phổ điểm, tỉ lệ đúng từng câu, tiến độ ôn tập từng HS.
- Ghi rõ trên giao diện: **điểm ôn tập không vào sổ điểm chính thức**.
- Menu theo ma trận quyền (GV, tổ trưởng, HS; PH xem tiến độ ôn tập của con nếu hợp đồng có).

## Phần C — e2e xuyên suốt toàn hệ thống (chuẩn bị đợt 6 nghiệm thu)
- Bộ `frontend/e2e/pvh-full.spec.ts` (hoặc tách theo phân hệ) chạy **trên API thật**, dùng `evidence()`, phủ **8 chuỗi nghiệp vụ NV-01..NV-08** của KH4 mục 5.1 (NV-07 ngân hàng đề: GV tạo đề theo ma trận → chia sẻ → tổ trưởng duyệt → giao lớp → HS làm có giờ → tự chấm + GV chấm tự luận → thống kê → điểm không vào sổ; NV-08 theo KH4).
- Mỗi vai trò trong 14 vai trò của KH4: đăng nhập → menu đúng ma trận → 1 trang chính của vai trò → 1 thao tác bị chặn (403/ẩn nút) — chụp 1440 + 390.
- Bộ chạy **idempotent** (chạy lại không hỏng vì dữ liệu lần trước) và có lệnh chạy một phát ghi trong `frontend/e2e/README.md`.

## Phần D — Sửa nhỏ
- Trang 404/403 và thông báo lỗi các phân hệ mới thống nhất một kiểu (tiếng Việt, có nút quay lại/thử lại).
- Kiểm 390px các màn hình quầy thủ thư, sổ điểm, TKB: không tràn ngang, thao tác được bằng chạm.

## Phần E — Kiểm tra + báo cáo
- `npm run build`, `npm run lint` (0 lỗi), `npx vitest run` ×2, Playwright toàn bộ **trên API thật 8080** (ghi số thật; phần ngân hàng đề ghi rõ đã chạy với API thật hay chưa — nếu AGY-BE-M5 chưa gộp thì chạy trên 8180 của AGY-BE).
- `reports/AGY-M5-REPORT.md`, ảnh `evidence/AGY-M5/`, nhắn `--agy--claude--xong-agy-m5`.
