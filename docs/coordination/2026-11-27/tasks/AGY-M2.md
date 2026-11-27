# AGY-M2 — MỐC LỚN: hồ sơ HS/cán bộ, menu theo vai trò, đăng nhập liền mạch, test xuyên suốt

Bên làm: **Antigravity** · Thư mục `D:\Đồ án chuyên ngành\agents\agy` · Nhánh `agy/work` · `git merge master` trước khi làm (master đã có AGY-M1 + CODEX-M1).
Kế hoạch: KH1 mục 2.1 (lỗi menu), 2.3 (ma trận quyền), 4.1 (hồ sơ), 4.0 (trang chính hiện "Xin chào") · KH3 tiêu chí PQ-01, HS-01, HS-02, TH-12.
**Làm trọn A → F, commit từng phần, không báo từng phần; chỉ nhắn hộp thư khi bị chặn. Báo cáo một lần khi xong cả mốc.**

## Quyền sửa file dùng chung (chỉ cho mốc này, chỉ đúng phạm vi ghi)
- `frontend/src/components/layout/DashboardLayout.tsx` — lọc menu theo quyền (Phần B).
- `frontend/src/components/auth/LoginForm.tsx` — đọc `?redirect=` (Phần C).
- `frontend/src/App.tsx` — **chỉ** thêm route hồ sơ mới dưới `/portal/ho-so-hoc-sinh/*`, `/portal/ho-so-can-bo/*` (Phần A).
- Các trang `frontend/src/pages/portal/*.tsx` — **chỉ** ẩn tab/khối không thuộc vai trò (Phần B), không đổi nghiệp vụ.
- `phan-van-hon-local/web-chinh/public/app.js`, `index.html`, `style.css` — **chỉ** phần hiện trạng thái đăng nhập (Phần D).
- `frontend/e2e/**`, `frontend/playwright*.config.ts` — Phần F.
Không sửa backend, `vite.config.ts`, `api/client.ts`, `context/*`, `package.json` (cần thì hỏi).

## Phần A — Giao diện hồ sơ (theo `contracts/PROFILE-API.md`)
- Thư mục mới `frontend/src/features/ho-so/**`: `api.ts` (gọi đúng hợp đồng) + **lớp dữ liệu mẫu** (fixtures) bật khi API trả 404/chưa có, để chạy được trước khi Codex xong CODEX-M2; khi API thật có thì tự dùng API thật.
- **Hồ sơ học sinh**: danh sách (lọc lớp/khối/trạng thái/tìm), trang chi tiết dạng tab: Lý lịch · Liên lạc · Gia đình · Quá trình học · Chuyên cần · Khen thưởng/Kỷ luật · Thư viện. Khối `sensitive` chỉ hiện khi API trả về (không tự suy). Nút sửa liên lạc/gia đình theo `permissions`, có khóa `version`.
- **Hồ sơ cán bộ**: danh sách (lọc tổ/chức vụ/tìm), chi tiết tab: Lý lịch · Công việc · Trình độ · Quá trình công tác · Khen thưởng · Phân công giảng dạy.
- Trang `/ho-so` hiện có: thêm khối "Hồ sơ của tôi" đọc `/profiles/me`.
- Nhãn tiếng Việt theo mục 3 của hợp đồng.

## Phần B — Menu và tab theo vai trò (sửa lỗi PQ-01)
- Lọc menu `DashboardLayout` theo đúng ma trận KH1 mục 2.3 (dựa vào `user.grants`/`permissions` sẵn có). Ví dụ: HS/PH **không** thấy "Báo cáo & Thống kê BGH", tab Báo giảng/Giáo án/Coi thi trong Sổ điểm, tab Lớp học/Phân công trong Học vụ; thủ thư không thấy Học vụ/Điểm danh/Sổ điểm.
- Viết bảng `docs/coordination/2026-11-27/evidence/AGY-M2/menu-matrix.md`: mỗi tài khoản demo (admin, principal, giao_vu, van_phong, thu_thu, doan_truong, giam_thi, gv_chunhiem, gv_bomon, student, guardian) thấy những mục/tab nào — kiểm bằng trình duyệt thật.
- Chỉ ẩn ở giao diện; backend đã chặn dữ liệu (đã kiểm 27/11).

## Phần C — Đăng nhập liền mạch
- `LoginForm`: nhận `?redirect=` (chỉ đường dẫn nội bộ bắt đầu bằng `/`, không `//`, không có scheme) và cả `state.from`; đăng nhập xong quay đúng trang. Test chặn redirect ra ngoài.

## Phần D — Trang chính HTML hiện trạng thái đăng nhập (TH-12)
- `web-chinh/public/app.js`: gọi `GET /api/v1/auth/me` (cùng origin, `credentials: 'same-origin'`); đã đăng nhập → nút header đổi thành "Xin chào, <tên> · Cổng nội bộ" trỏ `/portal`; chưa → giữ "Đăng nhập · Cổng nội bộ". Lỗi mạng/401 → giữ nút cũ, không hiện lỗi.
- Không đổi phần khác của trang chính. Kiểm ở `http://127.0.0.1:5173/` (Claude sẽ khởi động lại bản chính sau khi gộp; trên 5373 của bạn đã có proxy tương tự).

## Phần E — Ổn định test
- `src/test/newsSection.test.tsx` thỉnh thoảng hỏng khi chạy cả bộ (không tìm thấy nút "Tin API đã duyệt" — chờ quá ngắn). Sửa cho ổn định (dùng `findBy…` với thời gian chờ hợp lý / chờ query xong). Chạy `npx vitest run` **3 lần liên tiếp** đều qua.

## Phần F — Test Playwright xuyên suốt (`frontend/e2e/`)
Dùng Edge đã cài (`channel: 'msedge'`), chạy trên `http://127.0.0.1:5373`:
1. Trang chính `/` tải được, có nút Đăng nhập; chuyên mục Tin tức mở được.
2. `/thu-vien-moi/` → tra cứu → chi tiết sách → đọc sách (trang 2) → SGK đọc trang 2.
3. Đăng nhập `student` từ nút trong thư viện → quay lại đúng trang thư viện, hiện tên → về `/` thấy "Xin chào" → vào `/portal`.
4. Mỗi vai trò chính (principal, gv_chunhiem, student, guardian, thu_thu) đăng nhập và kiểm menu đúng ma trận (Phần B).
5. Hồ sơ: HS chỉ mở được hồ sơ của mình; GVCN mở được HS lớp mình (dùng dữ liệu mẫu nếu API chưa có).
Script `npm run test:e2e:pvh` (đề xuất thêm vào package.json qua hộp thư nếu cần; trong lúc chờ chạy bằng `npx playwright test -c playwright.pvh.config.ts`).

## Tiêu chí xong mốc
- [ ] A–F xong, commit trên `agy/work`.
- [ ] Ảnh hồ sơ HS/cán bộ ở 1440 & 390 → `evidence/AGY-M2/`; `menu-matrix.md` đủ 11 tài khoản.
- [ ] `npm run build`, `npm run lint` (0 lỗi), `npx vitest run` ×3 qua; Playwright e2e qua (ghi kết quả thật).
- [ ] Báo cáo `reports/AGY-M2-REPORT.md`, nhắn hộp thư `--agy--claude--xong-agy-m2`, rồi tiếp tục theo dõi hộp thư/BOARD.
