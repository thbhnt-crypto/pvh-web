# Nhập dữ liệu Thư viện số vào PostgreSQL (`V33`)

Script `import_digital_library.py` đọc trực tiếp bộ dữ liệu đã xác minh trong `phan-van-hon-local/thu-vien-so/data/` (chỉ đọc, không sửa nguồn) và nạp idempotent vào các bảng `V33`:
- `lib_books`: **190** sách mở Global Digital Library (giữ nguyên `postId`, `h5pId`, `bookId`, thứ tự `ordinal`, giấy phép, tác giả/minh họa và toàn bộ trang đọc `pages_json`).
- `lib_textbooks`: **219** sách giáo khoa lớp 10–12 (**139** bộ thống nhất + **80** bộ khác, kèm các manifest trang đọc đã cache).
- `lib_resources`: **8** học liệu tham khảo OpenStax.
- `lib_categories`: **8** danh mục cấp độ đọc.

## Cách chạy

```powershell
. .\infra\scripts\native-env.ps1
Import-NativeEnv (Resolve-Path .\.env).Path
py -3.12 -I infra/scripts/import-library/import_digital_library.py
```
