"""Current local integration evidence, separate from the existing public publication."""
import json
from pathlib import Path
from html import escape

root = Path(__file__).resolve().parents[1]
folder = root / "evidence/integrated-2026-11-24"
checks = json.loads((folder / "checks.json").read_text("utf-8"))
assert checks.get("passed") and len(checks["checks"]) >= 8 and not checks["errors"] and not checks["badAssets"]
covers = json.loads((root / "evidence/textbooks-2026-11-24/covers-219.json").read_text("utf-8"))
visual = json.loads((folder / "visual-checks.json").read_text("utf-8"))
assert covers["checked"] == covers["valid"] == 219 and visual["passed"]
textbooks = []
for path in (root / "data/textbook-metadata").glob("1[012]-*.json"):
    textbooks.extend(json.loads(path.read_text("utf-8"))["books"])
count = len({book["id"] for book in textbooks})
assert count == 219
names = {"00-trang-chinh": "Trang chính và menu thư viện", "01-thu-vien-trong-cong-truong": "Thư viện cùng địa chỉ cổng trường", "02-doc-sgk": "Đọc sách giáo khoa thật", "03-tai-khoan-va-phieu": "Tài khoản và phiếu mượn", "04-huong-dan": "Hướng dẫn đầy đủ", "05-mobile-home": "Thư viện trên điện thoại", "06-mobile-guide": "Hướng dẫn trên điện thoại", "07-mobile-sgk": "Sách giáo khoa trên điện thoại", "08-quan-tri": "Quản trị và thống kê"}
gallery = ''.join('<details><summary>' + escape(title) + '</summary><a href="' + name + '.jpg"><img src="' + name + '.jpg" alt="' + escape(title) + '" loading="lazy"></a></details>' for name, title in names.items() if (folder / (name + '.jpg')).is_file())
tests = ''.join('<li>' + escape(item) + '</li>' for item in checks["checks"])
report = f'''<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Cổng trường và thư viện · Kết quả tự kiểm tra</title>
<style>body{{margin:0;font:16px/1.7 system-ui,sans-serif;color:#244861;background:#f0f6fb}}main{{max-width:1120px;margin:auto;padding:30px 18px}}h1{{font-size:31px;line-height:1.3}}h2{{font-size:23px}}a{{color:#086bb3}}section,details{{padding:22px;background:white;border:1px solid #d5e4ee;border-radius:11px;margin:17px 0}}summary{{cursor:pointer;font-weight:650}}img{{display:block;width:100%;height:auto;margin-top:17px}}.links{{display:flex;gap:10px;flex-wrap:wrap}}.links a{{background:#0b61a9;color:white;padding:10px 17px;border-radius:7px;text-decoration:none}}.notice{{padding:14px 18px;background:#fff5d9;border-radius:8px}}li{{margin-bottom:9px}}</style>
<main><p>24/11/2026 · Bản gộp cục bộ</p><h1>Cổng trường và Thư viện THPT Phan Văn Hớn</h1><p class="notice">Đã gộp vào bản chạy trên máy. Link công khai giữ nguyên bản trước; bước triển khai sẽ tiếp tục sau khi người dùng đăng nhập lại Sites.</p>
<nav class="links"><a href="http://127.0.0.1:8800/">Mở trang chính</a><a href="http://127.0.0.1:8800/thu-vien-so/">Mở thư viện</a><a href="http://127.0.0.1:8800/thu-vien-so/sach-giao-khoa">Sách giáo khoa 10–12</a><a href="http://127.0.0.1:8800/thu-vien-so/huong-dan">Hướng dẫn</a></nav>
<section><h2>Nội dung hiện có</h2><p><strong>219</strong> sách giáo khoa/chuyên đề lớp 10–12 từ nguồn NXB Giáo dục Việt Nam, <strong>190</strong> sách đọc GDL và <strong>8</strong> tài liệu tham khảo OpenStax tiếng Anh. Sách giáo khoa có bìa thật, lọc lớp/môn/bộ sách, tìm kiếm và đọc từng trang. Vị trí SGK được nhớ trên trình duyệt; phiếu mượn GDL và vị trí đọc được lưu theo tài khoản.</p><p>Danh mục SGK lấy qua API trung gian của dự án, nguồn gốc là trang công khai của NXB. Chỉ nạp ảnh trang đang xem. Metadata SGK kiểm tra lại mỗi 6 giờ, metadata OpenStax mỗi ngày khi máy chủ đang chạy. PDF truyền trực tiếp theo yêu cầu; cache PDF đã được bỏ, không tải sẵn cả kho.</p><p>Trang Hướng dẫn có bốn bước tương tác, sáu chủ đề tìm nhanh, bảy trang chi tiết, hỏi đáp mở/đóng và ảnh thao tác từ giao diện thật.</p></section>
<section><h2>Các kiểm tra đã qua</h2><ul>{tests}</ul><p>Không phát hiện lỗi JavaScript hay đường dẫn tài nguyên lỗi trong lượt kiểm tra này. Đã kiểm đủ 219 ảnh bìa tải/giải mã được; ba đường dẫn storage sai đã được đối chiếu đúng ảnh trên CDN của nhà xuất bản và sửa bộ chuyển đổi. Năm màn hình được kiểm thêm về hình ảnh lỗi, nội dung bị mờ và tràn ngang: đều không gặp. Khi cố ý chặn ảnh bìa, giao diện hiển thị thông báo thay cho biểu tượng ảnh hỏng.</p><p>Các mẫu SGK thuộc ba lớp đã mở ảnh, chuyển trang và tải lại giữ vị trí; các bộ sách khác và sách Tiếng Anh đã được kiểm thêm metadata trình đọc. Đây không phải xác nhận đã đọc từng trang của toàn bộ 219 đầu sách.</p><p>190 EPUB GDL đã được kiểm cấu trúc ở lượt trước. 89 tệp âm thanh giải mã được; sáu tệp trong “McLeod nếm vị của mây” còn thiếu ở nguồn và có thông báo khi mở. Chưa nghe xác nhận đầu ra qua loa vật lý.</p></section>
<section><h2>Ảnh minh chứng trên máy tính và điện thoại</h2>{gallery}</section>
<section><h2>Đối chiếu và dữ liệu kiểm tra</h2><p><a href="checks.json">Kiểm tra bản gộp</a> · <a href="visual-checks.json">Kiểm tra phần nhìn</a> · <a href="../textbooks-2026-11-24/covers-219.json">219 ảnh bìa</a> · <a href="../textbooks-2026-11-24/checks.json">SGK và PDF</a> · <a href="../guide-review-2026-11-24/guide-checks.json">Trang Hướng dẫn</a> · <a href="../guide-review-2026-11-24/before.jpg">Hướng dẫn trước khi chỉnh</a> · <a href="../final-comparison-2026-11-24/">Lượt đối chiếu bố cục gốc</a></p><p>Ảnh trang trí là hình minh họa. Bìa SGK và nội dung sách đến từ nguồn đã ghi, không được đổi tên tác giả hay nhận là nội dung do trường biên soạn. <a href="https://www.nxbgd.vn/bai-viet/huong-dan-truy-cap-sach-giao-khoa-dien-tu-tren-trang-taphuannxbgdvn">Hướng dẫn truy cập của NXB Giáo dục Việt Nam</a>.</p></section></main></html>'''
(folder / "index.html").write_text(report, "utf-8")
(root / "evidence/index.html").write_text('<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=integrated-2026-11-24/"><a href="integrated-2026-11-24/">Mở báo cáo mới nhất</a>', "utf-8")
print(json.dumps({"textbooks": count, "checks": len(checks["checks"]), "screenshots": len(names), "javascriptErrors": len(checks["errors"]), "publicUpdated": False}))
