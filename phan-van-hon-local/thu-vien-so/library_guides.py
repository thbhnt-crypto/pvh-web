"""Guide hub and detailed instructions for the functions that are available."""
from html import escape
from school_content import GUIDES, FAQ, RULES

TOPICS = [
    ("tra-cuu", "Tìm sách & sách giáo khoa", "Chọn sách giáo khoa theo lớp, môn học; tra cứu sách theo tên và tác giả.", "magnifying-glass", "blue", "/sach-giao-khoa", "Tra cứu sách giáo khoa", "search"),
    ("muon-doc", "Mượn, đọc và trả sách", "Mở sách, chuyển trang, lưu vị trí và quản lý hành trình đọc.", "book-open", "violet", "/sach/17727", "Thử mở một cuốn sách", "reader"),
    ("tai-tai-lieu", "EPUB và học liệu PDF", "Đọc học liệu theo môn học hoặc tải tệp để đọc ngoại tuyến.", "file-arrow-down", "teal", "/tai-lieu-thpt", "Khám phá học liệu", "pdf"),
    ("tai-khoan", "Tài khoản và mật khẩu", "Đăng ký, giữ mã dự phòng, đổi hoặc khôi phục mật khẩu.", "shield-halved", "amber", "/tai-khoan/bao-mat", "Bảo mật tài khoản", "recovery"),
    ("nguon-trich-dan", "Nguồn và trích dẫn", "Kiểm chứng tài liệu, ghi công tác giả và xem giấy phép sử dụng.", "quote-left", "rose", "/tra-cuu-truc-tuyen", "Xem nguồn của sách", ""),
    ("noi-quy", "Nội quy thư viện số", "Cùng giữ không gian đọc an toàn và sử dụng tài nguyên có trách nhiệm.", "clipboard-check", "navy", "/app", "Sách của tôi", ""),
]
STEPS = [
    ("Tìm sách", "Chọn cuốn sách bạn muốn đọc", "Vào Tra cứu trực tuyến, nhập tên sách hoặc tác giả rồi chọn kết quả phù hợp.", ["Tìm theo nhiều trường thông tin", "Lọc theo danh mục nguồn", "Xem tác giả, giấy phép và số trang"], "search", "/tra-cuu-truc-tuyen", "Bắt đầu tìm sách", "tra-cuu"),
    ("Mượn và mở", "Bắt đầu hành trình đọc", "Mở trang chi tiết và bấm Mượn và đọc. Đăng nhập để lượt mượn gắn với tài khoản của bạn.", ["Chưa có tài khoản? Chọn Tạo tài khoản", "Lưu mã khôi phục sau khi đăng ký", "Sách mở được đọc ngay trên website"], "borrow", "/sach/17727", "Xem sách minh họa", "muon-doc"),
    ("Đọc và lưu", "Quay lại đúng trang đang đọc", "Dùng Trang trước, Trang sau hoặc chọn số trang. Với phiếu mượn đang hoạt động, vị trí được lưu vào tài khoản.", ["Đọc chữ và xem hình minh họa", "Phát âm thanh nếu trang sách có hỗ trợ", "Chọn Đọc tiếp trong Sách của tôi"], "reader", "/doc-sach/17727", "Mở trình đọc", "muon-doc"),
    ("Trả và xem lại", "Quản lý sách của riêng bạn", "Vào Sách của tôi để xem hạn phiếu và trả sách đã đọc xong. Lượt mượn đã kết thúc nằm trong Lịch sử mượn.", ["Phiếu mượn có thời hạn 14 ngày", "Có thể trả sớm bất cứ lúc nào", "Việc trả phiếu không thay đổi giấy phép sách mở"], "account", "/app", "Mở Sách của tôi", "muon-doc"),
]


def icon(name):
    return '<i class="fa-solid fa-' + name + '" aria-hidden="true"></i>'


def faq_markup(items):
    return ''.join('<details class="school-faq guide-faq"><summary>' + escape(q) + '</summary><p>' + escape(a) + '</p></details>' for q, a in items)


def index():
    tabs, panels = [], []
    for i, (label, title, description, bullets, image, path, action, article_key) in enumerate(STEPS):
        tabs.append(f'<button type="button" role="tab" id="guide-tab-{i}" aria-controls="guide-panel-{i}" aria-selected="{"true" if i == 0 else "false"}" tabindex="{0 if i == 0 else -1}" data-guide-step="{i}"><span class="guide-step-number">0{i + 1}</span><span>{escape(label)}</span><span class="guide-step-arrow" aria-hidden="true"></span></button>')
        panels.append(f'<section role="tabpanel" id="guide-panel-{i}" aria-labelledby="guide-tab-{i}"{(" hidden" if i else "")}><div class="guide-step-copy"><p class="guide-eyebrow">BƯỚC 0{i + 1}</p><h3>{escape(title)}</h3><p>{escape(description)}</p><ul>'
                      + ''.join('<li>' + icon('check') + escape(text) + '</li>' for text in bullets)
                      + f'</ul><a class="btn btn-primary" href="{path}">{escape(action)} <span aria-hidden="true"></span></a><a class="guide-text-link" href="/huong-dan/{article_key}">Xem hướng dẫn chi tiết</a></div>'
                      + f'<figure class="guide-step-screen"><img src="/school/guides/{image}.jpg" alt="Giao diện thật: {escape(label)}" loading="lazy"><figcaption>Giao diện minh họa trên thư viện</figcaption></figure></section>')
    cards = []
    for key, title, description, glyph, tone, _, _, _ in TOPICS:
        cards.append(f'<a class="guide-topic" href="/huong-dan/{key}" data-guide-topic data-search="{escape(title + " " + description)}"><span class="guide-topic-icon tone-{tone}">{icon(glyph)}</span><div><h3>{escape(title)}</h3><p>{escape(description)}</p><span class="guide-card-action">Xem hướng dẫn <span aria-hidden="true">↗</span></span></div></a>')
    return (
        '<div class="library-guide-hub container"><header class="guide-hero"><div class="guide-hero-copy"><p class="guide-eyebrow">THƯ VIỆN SỐ · HƯỚNG DẪN SỬ DỤNG</p>'
        '<h1>Hướng dẫn sử dụng<br>thư viện số</h1><p>Tra cứu, mượn sách, lưu vị trí đọc và tải tài liệu. Chọn chủ đề bạn cần hoặc bắt đầu với bốn bước bên dưới.</p>'
        '<a class="btn btn-primary" href="#bat-dau-doc">Bắt đầu với 4 bước ' + '</a><a class="guide-hero-secondary" href="/huong-dan/cau-hoi-thuong-gap">Xem câu hỏi thường gặp</a></div>'
        '<div class="guide-hero-art"><img src="/school/reading-lights.jpg" alt="Ảnh cảnh kệ sách và không gian đọc"><div class="guide-hero-note">' + icon('book-open') + '<span>Chọn sách. Mở trang mới.<small>Học theo nhịp của bạn.</small></span></div></div></header>'
        '<section class="guide-start" id="bat-dau-doc"><div class="guide-section-heading"><div><p class="guide-eyebrow">LẦN ĐẦU SỬ DỤNG?</p><h2>Hành trình đọc trong 4 bước</h2></div><p>Bấm từng bước để xem cách thao tác.</p></div>'
        '<div class="guide-walkthrough"><div class="guide-step-tabs" role="tablist" aria-label="Các bước đọc sách">' + ''.join(tabs) + '</div><div class="guide-step-panels">' + ''.join(panels) + '</div></div></section>'
        '<section class="guide-topics-section" id="chu-de"><div class="guide-section-heading"><div><p class="guide-eyebrow">TRA CỨU NHANH</p><h2>Bạn cần hỗ trợ việc gì?</h2></div><label class="guide-topic-search">' + icon('magnifying-glass') + '<input type="search" id="guide-search" placeholder="Tìm mượn sách, mật khẩu, PDF…" aria-label="Tìm hướng dẫn"></label></div>'
        '<p class="visually-hidden" id="guide-search-status" role="status" aria-live="polite">6 chủ đề hướng dẫn</p><div class="guide-topic-grid">' + ''.join(cards) + '</div><p class="guide-empty" id="guide-empty" hidden>Chưa có chủ đề phù hợp. Thử từ khóa “mật khẩu”, “đọc” hoặc “PDF”.</p></section>'
        '<section class="guide-common"><div class="guide-section-heading"><div><p class="guide-eyebrow">GIẢI ĐÁP NHANH</p><h2>Những điều bạn thường hỏi</h2></div><a class="guide-text-link" href="/huong-dan/cau-hoi-thuong-gap">Xem tất cả câu hỏi</a></div>' + faq_markup([FAQ[i] for i in (0, 2, 3, 6)]) + '</section>'
        '<aside class="guide-help-strip"><span class="guide-topic-icon tone-blue">' + icon('life-ring') + '</span><div><h2>Cần hỗ trợ thêm?</h2><p>Đọc phần hỏi đáp hoặc sử dụng các kênh liên hệ trên cổng trường.</p></div><a class="btn btn-outline-primary" href="/lienhe">Liên hệ cổng trường</a></aside></div>'
    )


def article(key):
    if key == "cau-hoi-thuong-gap":
        title, description, glyph = "Câu hỏi thường gặp", "Giải đáp về tài khoản, lượt mượn, nguồn sách và tài liệu học tập.", "comments"
        body = faq_markup(FAQ)
        toc = '<a href="#noi-dung-huong-dan">Các câu hỏi và câu trả lời</a>'
        actions = '<a class="btn btn-primary" href="/tra-cuu-truc-tuyen">Tra cứu sách</a><a class="btn btn-outline-primary" href="/quen-mat-khau">Khôi phục mật khẩu</a>'
        image = ""
    else:
        topic = next((item for item in TOPICS if item[0] == key), TOPICS[0])
        key, short_title, description, glyph, _, path, action, image = topic
        title, sections = ("Nội quy sử dụng thư viện số", RULES) if key == "noi-quy" else GUIDES[key]
        toc = ''.join(f'<a href="#muc-{i}"><span>0{i}</span>{escape(heading)}</a>' for i, (heading, _) in enumerate(sections, 1))
        body = ''.join(f'<section class="guide-article-section" id="muc-{i}"><span class="guide-section-number">0{i}</span><div><h2>{escape(heading)}</h2><p>{escape(text)}</p></div></section>' for i, (heading, text) in enumerate(sections, 1))
        actions = f'<a class="btn btn-primary" href="{path}">{escape(action)}</a><a class="btn btn-outline-primary" href="/huong-dan">Tất cả hướng dẫn</a>'
    related = ''.join(f'<a href="/huong-dan/{item[0]}"' + (' aria-current="page"' if item[0] == key else '') + '>' + icon(item[3]) + escape(item[1]) + '</a>' for item in TOPICS)
    artwork = ('<figure class="guide-article-image"><img src="/school/guides/' + image + '.jpg" alt="Minh họa giao diện: ' + escape(title) + '"><figcaption>Ảnh giao diện thật trên thư viện; bạn có thể thực hiện bằng nút bên dưới.</figcaption></figure>') if image else ''
    markup = (
        '<div class="container library-guide-article"><nav class="school-breadcrumb"><a href="/">Trang chủ</a><span>›</span><a href="/huong-dan">Hướng dẫn</a><span>›</span><span>' + escape(title) + '</span></nav>'
        '<div class="guide-article-layout"><aside class="guide-article-sidebar"><a class="guide-back" href="/huong-dan">Tất cả hướng dẫn</a><p class="guide-sidebar-label">TRONG BÀI NÀY</p><nav aria-label="Mục lục hướng dẫn">' + toc + '</nav><p class="guide-sidebar-label">CHỦ ĐỀ KHÁC</p><nav aria-label="Chủ đề hướng dẫn">' + related + '<a href="/huong-dan/cau-hoi-thuong-gap">' + icon('comments') + 'Câu hỏi thường gặp</a></nav></aside>'
        '<article class="guide-article-main" id="noi-dung-huong-dan"><header><span class="guide-topic-icon tone-blue">' + icon(glyph) + '</span><p class="guide-eyebrow">HƯỚNG DẪN THƯ VIỆN SỐ</p><h1>' + escape(title) + '</h1><p class="guide-article-intro">' + escape(description) + '</p></header>' + artwork + body + '<div class="guide-article-actions">' + actions + '</div></article></div></div>'
    )
    return markup, title
