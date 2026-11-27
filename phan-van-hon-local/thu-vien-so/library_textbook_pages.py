"""School textbook catalogue and reader shells; their content comes through JSON."""
from library_pages import shell


def _page(markup, title):
    soup = shell(markup, title)
    soup.head.append(soup.new_tag("link", rel="stylesheet", href="/textbooks.css"))
    soup.body.append(soup.new_tag("script", src="/textbooks.js", defer=True))
    return soup


def catalog():
    return _page('''<div class="textbook-catalog" id="textbook-catalog">
<header class="textbook-heading"><p class="textbook-kicker">HỌC LIỆU TIẾNG VIỆT · LỚP 10–12</p><h1>Sách giáo khoa THPT</h1><p>Tìm sách theo lớp và môn học. Bìa và nội dung từ nguồn Nhà xuất bản Giáo dục Việt Nam.</p></header>
<nav class="school-resource-tabs mb-4" aria-label="Kho tài nguyên"><a href="/sach-giao-khoa" aria-current="page">Sách giáo khoa 10–12</a><a href="/tai-lieu-thpt">Tài liệu tham khảo</a><a href="/tra-cuu-truc-tuyen">Sách đọc mở rộng</a></nav>
<form id="textbook-filter" class="textbook-filter"><label>Lớp học<select name="grade"><option value="10">Lớp 10</option><option value="11">Lớp 11</option><option value="12">Lớp 12</option></select></label><label>Bộ sách<select name="collection"><option value="thong-nhat">SGK thống nhất</option><option value="khac">Bộ SGK khác</option></select></label><label>Môn học<select name="subject"><option value="">Tất cả môn học</option></select></label><label class="textbook-keyword">Tìm sách<input name="keyword" type="search" placeholder="Nhập tên sách hoặc môn học"></label><button class="btn btn-primary" type="submit">Tìm kiếm</button></form>
<p id="textbook-status" class="textbook-status" role="status" aria-live="polite">Đang lấy danh mục từ nguồn sách…</p><div id="textbook-grid" class="textbook-grid" aria-busy="true"></div><nav id="textbook-pagination" class="textbook-pagination" aria-label="Trang sách giáo khoa"></nav>
<p class="textbook-source-note">Nguồn: <a href="https://taphuan.nxbgd.vn/tap-huan" target="_blank" rel="noopener">Nhà xuất bản Giáo dục Việt Nam</a>. Sử dụng miễn phí cho giảng dạy, học tập; không sử dụng cho mục đích kinh doanh.</p></div>''', "Sách giáo khoa THPT")


def detail(book_id):
    return _page('''<div id="textbook-detail" data-book="''' + str(book_id) + '''"><nav class="school-breadcrumb"><a href="/sach-giao-khoa">Sách giáo khoa THPT</a><span>›</span><span>Thông tin sách</span></nav><p class="textbook-status" role="status">Đang mở thông tin sách…</p></div>''', "Thông tin sách giáo khoa")


def reader(book_id):
    return _page('''<div class="textbook-reader" id="textbook-reader" data-book="''' + str(book_id) + '''"><nav class="school-breadcrumb"><a href="/sach-giao-khoa">Sách giáo khoa THPT</a><span>›</span><a href="/sach-giao-khoa/''' + str(book_id) + '''">Thông tin sách</a></nav><h1 id="textbook-reader-title">Đọc sách giáo khoa</h1>
<p id="textbook-reader-status" class="textbook-status" role="status">Đang lấy thông tin các trang sách…</p><div class="textbook-reader-tools"><button id="textbook-prev" class="btn btn-outline-primary" type="button" disabled>Trang trước</button><label>Trang <input id="textbook-page" type="number" min="1" value="1" disabled><span id="textbook-total"></span></label><div class="textbook-zoom"><button id="textbook-zoom-out" type="button" aria-label="Thu nhỏ">−</button><span id="textbook-zoom-value">100%</span><button id="textbook-zoom-in" type="button" aria-label="Phóng to">+</button></div><button id="textbook-next" class="btn btn-primary" type="button" disabled>Trang sau</button></div>
<div class="textbook-page-stage" id="textbook-page-stage"><img id="textbook-page-image" alt="Trang sách" hidden><p id="textbook-page-error" hidden>Trang này chưa tải được từ nguồn. <button class="btn btn-link" id="textbook-retry" type="button">Tải lại trang sách</button></p></div>
<p class="textbook-position-note">Vị trí đọc sách giáo khoa được nhớ trên trình duyệt này. Chỉ trang đang xem được tải từ nguồn.</p><p class="textbook-source-note" id="textbook-reader-source"></p></div>''', "Đọc sách giáo khoa")
