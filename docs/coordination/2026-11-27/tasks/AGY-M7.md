# AGY-M7 — MỐC LỚN: giao diện nhập/xuất Excel

Bên làm: **AGY** · `agents/agy` · nhánh `agy/work` · **`git merge master` trước**.
Hợp đồng: `contracts/IMPORT-EXPORT-API.md` (AGY-BE gửi trước 13:25; trong lúc chờ làm khung giao diện). **Hạn báo cáo: 14:30.**

## Quyền sửa
`features/diem/**`, `features/tkb/**`, `features/thu-vien/**` (phần thủ thư), `pages/portal/GradesPage.tsx`, `ReportsPage.tsx`, `LibraryPage.tsx`, `frontend/e2e/**`. Không sửa backend, `vite.config.ts`, `package.json` (không thêm thư viện; tải file bằng `fetch` + `Blob`, gửi file bằng `FormData`).

## Việc
1. **Sổ điểm:** nút **"Xuất Excel"** (sổ đang xem), **"Tải file mẫu"**, **"Nhập từ Excel"** → hộp thoại chọn file → **bảng xem trước** (dòng hợp lệ / dòng lỗi tô đỏ + lý do) → **"Xác nhận nhập"** chỉ bật khi không có lỗi; báo kết quả, tải lại sổ; sổ đã khóa thì ẩn nút nhập và ghi rõ lý do. Nút chỉ hiện theo quyền.
2. **Tổng kết lớp** (GVCN/giáo vụ/BGH): nút **"Xuất bảng tổng kết"** (HK1 / HK2 / cả năm).
3. **Thời khóa biểu:** nút **"Xuất Excel"** với lựa chọn theo lớp / theo giáo viên / tổng hợp toàn trường; bản nháp chỉ giáo vụ/BGH thấy.
4. **Thủ thư:** **"Tải file mẫu"** + **"Nhập danh mục sách từ Excel"** (xem trước + xác nhận như sổ điểm), **"Xuất danh sách quá hạn"**, **"Xuất thống kê thư viện"**.
5. Tên file tải về đúng hợp đồng; lỗi tải/nhập hiện thông báo tiếng Việt; không nhãn/mã thô; 390px dùng được.
6. **e2e + ảnh** (`evidence()`, tài khoản `demo_school_*`): GVBM xuất sổ điểm → sửa 1 điểm trong file → nhập lại (xem trước → xác nhận) → điểm trên sổ đổi đúng; file lỗi (điểm 11, sai lớp) → xem trước báo đúng dòng, không cho xác nhận; giáo vụ xuất TKB 3 kiểu; thủ thư nhập 3 đầu sách từ file mẫu → số bản tăng đúng, xuất danh sách quá hạn. **Kiểm nội dung file tải về** (đọc lại bằng code trong test, không chỉ kiểm có tải).
7. **Dọn dữ liệu thử** sau e2e (teardown) — bản chính phải sạch khi Claude nạp lại.

## Kiểm tra + báo cáo
build, lint 0 lỗi, vitest ×2, e2e trên 5173 → `reports/AGY-M7-REPORT.md`, nhắn `--agy--claude--xong-agy-m7`.
