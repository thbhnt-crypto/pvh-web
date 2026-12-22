# Quy ước Lưu trữ Ảnh chụp Bằng chứng (`bang-chung-anh/`)

Toàn bộ ảnh chụp trực quan bằng Playwright MCP (`browser_take_screenshot`, định dạng `.png`) được sắp xếp vào 3 thư mục con:

- `pha1-giao-vu/`: Ảnh của **Phần A (`S01` → `S11`)**, vai trò Giáo vụ `cb0046` ở khổ Desktop `1440×900`.
  - Quy ước đặt tên: `S<xx>_<so-thu-tu>_<mo-ta-khong-dau>.png` (ví dụ: `S02_03_tkb-hop-thoai-tao-tu-dong.png`).
- `pha1-vai-tro-khac/`: Ảnh của **Phần B (`S12` → `S20`)**, các vai trò chuyên trách khác ở khổ Desktop `1440×900`.
- `mobile-390/`: *(Tùy chọn)* Ảnh kiểm tra trên khổ di động `390×844` nếu chạy thêm vòng kiểm tra di động.

Tiêu chuẩn ảnh hợp lệ khi hậu kiểm (`scripts/verify-after-codex.ps1`):
- Tệp `.png` thật, dung lượng `> 10 KB` (không bị ảnh trắng/lỗi tải trang).
- Chụp đúng khoảnh khắc màn hình đã tải xong dữ liệu (không chụp khi vẫn còn spinner `Đang tải trang...`).
