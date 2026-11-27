"""Build a reviewable local evidence gallery without account secrets."""
import json
from html import escape
from pathlib import Path

root = Path(__file__).resolve().parents[1]
folder = root / "evidence/completion-2026-11-24"
def read(name):
    return json.loads((folder / name).read_text("utf-8"))
checks = read("browser-checks.json")
accounts = read("accounts-api.json")
epubs = read("epub-all.json")
resources = read("resources-checks.json")
audio = read("audio-checks.json")
assert all(item["passed"] for item in checks["results"]) and not checks["errors"]
assert all(accounts.values())
assert epubs["checked"] == 190 and all(item["valid"] for item in epubs["results"])
assert len(resources) == 8 and all(item["valid"] for item in resources)
assert audio["passed"] == 89 and audio["sourceUnavailable"] == 6 and audio["fallbackMessageVerified"]
titles = ["Đọc sách chữ và hình", "Bảo mật tài khoản", "Khôi phục mật khẩu", "Tổng quan quản trị", "Quản lý tài khoản", "Phiếu mượn", "Thông tin trường", "Học liệu THPT", "Chi tiết học liệu", "Đọc PDF ngay trên website", "Học liệu trên điện thoại", "PDF trên điện thoại", "Quản trị trên điện thoại", "Bảo mật trên điện thoại", "Trình phát âm thanh"]
images = []
for index, title in enumerate(titles, 1):
    path = next(folder.glob(f"{index:02}-*.jpg"))
    images.append(f'<details><summary>{escape(title)}</summary><a href="{path.name}"><img loading="lazy" src="{path.name}" alt="{escape(title)}"></a></details>')
result = {
    "integrationStatus": "standalone-awaiting-user-approval",
    "browserGroupsPassed": len(checks["results"]), "javascriptErrors": len(checks["errors"]),
    "books": 190, "validatedEpubs": 190, "subjectPdfs": 8,
    "decodedAudio": 89, "unavailableAudioAtSource": 6,
    "physicalSpeakerAudition": False, "accountChecks": accounts,
}
(folder / "summary.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), "utf-8")
test_list = ''.join('<li>' + escape(item["name"]) + '</li>' for item in checks["results"])
report = f'''<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Bản thư viện riêng để duyệt · THPT Phan Văn Hớn</title>
<style>body{{font:16px/1.65 system-ui,sans-serif;background:#edf5fc;color:#183b58;margin:0}}main{{max-width:1120px;margin:auto;padding:32px 18px}}h1{{font-size:30px;line-height:1.25}}h2{{font-size:23px}}section,details{{background:white;border:1px solid #cbdfea;border-radius:12px;padding:22px;margin:18px 0}}a{{color:#075fad}}.links{{display:flex;flex-wrap:wrap;gap:12px}}.links a{{padding:9px 15px;background:#0b5da4;border-radius:7px;color:white;text-decoration:none}}.badge{{background:#fff1d1;border-radius:7px;padding:12px 16px}}summary{{font-weight:650;cursor:pointer}}img{{max-width:100%;height:auto;display:block;margin-top:18px;border:1px solid #dae5ef}}li{{margin:8px 0}}.muted{{color:#526f84}}code{{font-size:14px}}</style>
<main><p class="muted">Bản duyệt độc lập · 24/11/2026</p><h1>Thư viện Trường THPT Phan Văn Hớn</h1>
<p class="badge">Chờ bạn duyệt. Bản thư viện này chưa được gộp vào trang chính.</p>
<nav class="links"><a href="http://127.0.0.1:5180/">Mở thư viện</a><a href="http://127.0.0.1:5180/tra-cuu-truc-tuyen">190 sách tiếng Việt</a><a href="http://127.0.0.1:5180/tai-lieu-thpt">Học liệu THPT</a><a href="../final-comparison-2026-11-24/">14 cặp ảnh đối chiếu bố cục gốc</a></nav>
<section><h2>Phần đã bổ sung và kiểm tra</h2><ul>{test_list}</ul><p>Quản trị có tìm tài khoản, phân trang, xem phiếu mượn, ghi nhận trả, cấp mã khôi phục, sửa thông tin liên hệ và yêu cầu đồng bộ. API kiểm tra quyền quản trị ở máy chủ; tài khoản bạn đọc không truy cập được dữ liệu quản trị.</p><p>Mật khẩu được đổi bằng mật khẩu hiện tại; khôi phục dùng mã dự phòng một lần. Đổi/khôi phục mật khẩu kết thúc các phiên cũ. Đây là luồng mã dự phòng, không gửi email hoặc SMS.</p></section>
<section><h2>Sách, học liệu và nguồn</h2><p>190 sách GDL đã kiểm archive EPUB, CRC, mimetype và package. Tám tài liệu OpenStax đã tải PDF, mở cấu trúc và dựng bìa từ trang đầu thật; gồm Toán, Vật lý, Hóa học, Sinh học và lập trình Python. Các tài liệu này là bản tiếng Anh, có nguồn và giấy phép trên trang chi tiết.</p><p>89 tệp âm thanh có tín hiệu PCM sau giải mã; trình phát chạy tiến thời gian. Sáu tệp âm thanh trong “McLeod nếm vị của mây” bị thiếu ở nguồn. Khi mở, thư viện hiển thị thông báo và vẫn giữ chữ/hình. Chưa nghe kiểm tra đầu ra qua loa vật lý.</p><p>Tin kiểm tra nguồn mỗi 10 phút khi máy chủ chạy; trang kiểm tra lại sau 3 phút và khi quay về thẻ. Danh mục GDL kiểm tra mỗi 20 phút, nội dung sách cập nhật khi mở nếu nguồn đổi phiên bản. Giữ dữ liệu đã lưu khi nguồn gián đoạn.</p><p>Địa chỉ theo cổng Sở GD&amp;ĐT; liên hệ dẫn đến website chính. Không thêm điện thoại/email chưa công bố. Ảnh trang trí banner là minh họa được tạo cho thiết kế, không phải ảnh chụp hoạt động thực tế của trường.</p></section>
<section><h2>Ảnh minh chứng các phần mới</h2><p>Nhấp một mục rồi nhấp ảnh để xem đủ kích thước. Ảnh không chứa mật khẩu hay mã khôi phục.</p>{''.join(images)}</section>
<section><h2>Dữ liệu kiểm tra</h2><p><a href="summary.json">Tổng hợp</a> · <a href="browser-checks.json">Trình duyệt</a> · <a href="accounts-api.json">Tài khoản và quyền</a> · <a href="epub-all.json">190 EPUB</a> · <a href="resources-checks.json">8 PDF</a> · <a href="audio-checks.json">Âm thanh</a></p><p class="muted">Các đường 127.0.0.1 chỉ dùng trên máy đang chạy dự án. Việc gộp và đưa bản thư viện mới lên Site sẽ thực hiện sau khi bạn duyệt.</p></section></main></html>'''
(folder / "index.html").write_text(report, "utf-8")
(root / "evidence/index.html").write_text('<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=completion-2026-11-24/"><a href="completion-2026-11-24/">Mở báo cáo thư viện</a>', "utf-8")
print(json.dumps(result, ensure_ascii=False))
