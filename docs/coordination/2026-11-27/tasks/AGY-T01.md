# AGY-T01 — Danh mục giao diện thư viện cũ + bộ khung thư viện React

Bên làm: **Antigravity** · Thư mục: `D:\Đồ án chuyên ngành\agents\agy` · Nhánh: `agy/work`
Kế hoạch liên quan: Kế hoạch 1 mục 4.0 (bước 3) và 4.5; Kế hoạch 3 tiêu chí TH-09.

## Bối cảnh
- Thư viện cũ đang chạy tại `http://127.0.0.1:5173/thu-vien-so/` (Python dựng HTML trên khung lưu từ dlib.vn).
- Đã chốt: **dựng lại thư viện bằng React**, giữ nhìn và cách dùng như cũ, **dùng lại CSS/JS do người dùng tự viết**, **bỏ hoàn toàn khung và tài nguyên dlib.vn**.
- Thư viện React mới phát triển song song ở `/thu-vien-moi/*` (đã có sẵn route trỏ vào `frontend/src/features/thu-vien/LibraryRoutes.tsx`). `/thu-vien-so/*` cũ giữ nguyên tới khi bản mới đạt kiểm tra.
- Mã nguồn thư viện cũ để đọc: `phan-van-hon-local/thu-vien-so/` — `library_pages.py`, `school_content.py`, `library_guides.py`, `library_textbook_pages.py`, `public/school-theme.css|js`, `public/open-library.css|js`, `public/textbooks.css|js`, `public/library-guides.css|js`, `public/admin-library.js`, ảnh ở `public/school/` (có `photo-sources.json`).

## Việc cần làm
1. **Danh mục giao diện** → viết `D:\Đồ án chuyên ngành\pvh-web\docs\coordination\2026-11-27\contracts\LIBRARY-UI-INVENTORY.md`:
   - Mọi trang/đường dẫn của thư viện cũ (trang chủ, giới thiệu, hướng dẫn và trang con, tra cứu sách mở, chi tiết sách, đọc sách, SGK, học liệu THPT, tin/hoạt động, tài khoản/sách của tôi, đăng nhập, bảo mật, quên mật khẩu, quản trị).
   - Mỗi trang: các khối (header, menu, banner, lưới sách, bộ lọc…), CSS/JS dùng, **API gọi** (đường dẫn + tham số + trường JSON dùng), tương tác (carousel, kéo/chạm, tạm dừng, trình đọc, lưu tiến độ…).
   - Đánh dấu rõ phần nào **của người dùng tự viết** (giữ lại) và phần nào **thuộc khung dlib.vn** (phải viết lại).
   - Chụp ảnh từng trang cũ ở 1440px và 390px → `evidence/AGY-T01/old/`.
2. **Bộ khung React** trong `frontend/src/features/thu-vien/**` (toàn quyền thư mục này):
   - `LibraryRoutes.tsx`: các route con dưới `/thu-vien-moi/` theo đúng cấu trúc đường dẫn cũ (ví dụ `/thu-vien-moi/`, `/thu-vien-moi/tra-cuu-truc-tuyen`, `/thu-vien-moi/tra-cuu-truc-tuyen/<id>`…).
   - Layout: header (logo, tên trường, menu, nút "Cổng trường" về `/`), chân trang — **cùng bố cục, màu, chữ** với bản cũ, viết bằng component của mình.
   - Trang chủ: banner 5 ảnh (tự chuyển, trước/sau, chấm vị trí, tạm dừng, kéo/chạm), dải SGK & học liệu, lưới sách mới, khối tin.
   - Trang tra cứu sách mở (danh mục + tìm kiếm + phân trang) và trang chi tiết sách.
   - **Dữ liệu tạm thời lấy từ API thư viện cũ** qua cùng địa chỉ: `/thu-vien-so/api/library/catalog`, `/thu-vien-so/api/library/search`, `/thu-vien-so/api/library/books/<id>`, `/thu-vien-so/api/textbooks/catalog?grade=10`, `/thu-vien-so/api/resources/catalog`, `/thu-vien-so/api/news`. Gom mọi lời gọi vào một file `features/thu-vien/api.ts` (sau này đổi sang Java chỉ sửa một chỗ).
   - CSS: **chép** (không sửa bản gốc) các file CSS người dùng tự viết vào `features/thu-vien/styles/`, chỉ giữ phần cần dùng; ảnh/logo chép vào `frontend/public/thu-vien/` cùng `photo-sources.json`.
   - Trạng thái đăng nhập: dùng `useAuth()` có sẵn (`frontend/src/context/useAuth.ts`) để hiện tên người dùng / nút đăng nhập (`/login`). Chưa làm mượn/trả.
3. **So ảnh**: chụp các trang mới tương ứng ở 1440px và 390px → `evidence/AGY-T01/new/`; ghi bảng "khác có chủ đích" trong báo cáo.

## Không được làm
- **Không** tham chiếu bất kỳ file nào dưới `/thu-vien-so/assets/` hay domain `dlib.vn` (kể cả font/icon/script). Bootstrap/Owl Carousel nếu thật cần thì hỏi trước (`questions/AGY-T01-Q1.md`) để Claude thêm vào `package.json`.
- Không sửa file dùng chung (`App.tsx`, `vite.config.ts`, `DashboardLayout.tsx`, `api/client.ts`, `context/*`, `package.json`), backend, `phan-van-hon-local/**`.

## Chạy và kiểm tra
Bản chính (backend 8080, trang chính + thư viện cũ 8800) đã chạy sẵn — không dừng nó.
```powershell
cd 'D:\Đồ án chuyên ngành\agents\agy'
git merge master
cd frontend
$env:FRONTEND_PORT='5373'; $env:SERVER_PORT='8080'; $env:SCHOOL_SITE_PORT='8800'
npm run dev            # mở http://127.0.0.1:5373/thu-vien-moi/
npm run build; npm run lint; npx vitest run
```
Tài khoản demo để thử trạng thái đăng nhập: `student` / `Student@123`.

## Tiêu chí xong
- [ ] `contracts/LIBRARY-UI-INVENTORY.md` đủ mọi trang, có ảnh trang cũ.
- [ ] `/thu-vien-moi/` hiển thị layout + trang chủ + tra cứu + chi tiết sách với dữ liệu thật từ API cũ, ở cả 1440px và 390px.
- [ ] Nhật ký mạng của trình duyệt khi mở các trang mới: **0 yêu cầu** tới `dlib.vn` hoặc `/thu-vien-so/assets/`.
- [ ] `npm run build`, `npm run lint` (0 lỗi), `npx vitest run` qua.
- [ ] Commit trên `agy/work`; báo cáo `reports/AGY-T01-REPORT.md` theo mẫu, kèm ảnh so sánh và bảng "khác có chủ đích".
