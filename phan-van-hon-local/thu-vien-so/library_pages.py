"""Render open books inside the library's existing page templates."""
from __future__ import annotations

import copy
import html
import json
import math
import re
from collections import Counter
from functools import lru_cache
from pathlib import Path
from urllib.parse import urlencode, urlsplit, parse_qs

from bs4 import BeautifulSoup
import library_backend as library
import news_source as news
import school_content as content
import library_accounts as accounts
import library_resources as resources

ROOT = Path(__file__).resolve().parent
ROUTES = json.loads((ROOT / "data/local-pages.json").read_text("utf-8"))
NAME = library.SCHOOL


def fragment(soup, markup):
    return BeautifulSoup(markup, "html.parser")


def escaped(value):
    return html.escape(str(value or ""))


@lru_cache(maxsize=48)
def raw(route):
    return (ROOT / "data/pages" / ROUTES[route]).read_text("utf-8")


def brand(soup):
    for tag in soup.select('.school-name,.footer-school-name'):
        if "school-name" in tag.get("class", []):
            spans = tag.select("span")
            if spans:
                spans[-1].string = NAME
        else:
            tag.string = NAME
    for tag in soup.select('title,meta[content]'):
        if tag.name == "title":
            tag.string = re.sub(r"(?:Trường\s+Tiểu\s+học\s+)?Trương\s+Định", NAME, tag.get_text(), flags=re.I)
        else:
            key = tag.get("property") or tag.get("name") or ""
            if key in ("og:title", "og:site_name", "twitter:title"):
                tag["content"] = "Thư viện " + NAME
            if "description" in key:
                tag["content"] = "Tra cứu sách mở, đọc trực tuyến và cập nhật tin giáo dục THPT tại thư viện " + NAME + "."
            if key in ("og:image","twitter:image"):
                tag["content"] = "/school/reading-lights.jpg"
    for logo in soup.select('img.school-logo__img,.logo-mb img,form img.my-5'):
        logo.replace_with(fragment(soup, '<img class="school-logo__img school-brand-logo" src="/school/logo.jpg" alt="Logo ' + NAME + '"/>'))
    for icon in soup.select('link[rel="icon"]'):
        icon.decompose()
    if soup.head:
        soup.head.append(soup.new_tag("link",rel="icon",href="/school/logo.jpg",type="image/jpeg"))
    for meta in soup.select('meta[property="og:url"],meta[name="twitter:site"]'):
        meta["content"] = "/"
    profile = accounts.get_contact()
    footer_contact = soup.select_one(".footer-school-contact")
    if footer_contact:
        footer_contact.clear()
        if profile.get("address"):
            footer_contact.append(fragment(soup,'<p class="mb-1">Địa chỉ: ' + escaped(profile["address"]) + '</p>'))
        if profile.get("phone"):
            footer_contact.append(fragment(soup,'<p class="mb-1">Điện thoại: <a href="tel:' + escaped(profile["phone"]) + '">' + escaped(profile["phone"]) + '</a></p>'))
        if profile.get("email"):
            footer_contact.append(fragment(soup,'<p class="mb-1">Email: <a href="mailto:' + escaped(profile["email"]) + '">' + escaped(profile["email"]) + '</a></p>'))
        footer_contact.append(fragment(soup,'<p class="mb-1"><a href="/lienhe">Liên hệ trên cổng trường</a></p>'))
        if profile.get("source"):
            footer_contact.append(fragment(soup,'<p class="small mb-0">Nguồn địa chỉ: <a href="' + escaped(profile["source"]) + '" target="_blank" rel="noopener">' + escaped(profile.get("sourceTitle") or "Thông tin công khai") + '</a></p>'))
    for social in soup.select(".socials__item-link"):
        label = social.select_one("span")
        if label:
            label.string = "Sách của tôi" if "Facebook" in label.get_text() else "Tin giáo dục"
        social["href"] = "/app" if label and "Sách" in label.get_text() else "/danh-muc/tin-tuc-su-kien"
        social.attrs.pop("target", None)
        image = social.select_one("img")
        if image:
            image.replace_with(fragment(soup,'<i class="fa-solid ' + ('fa-user' if 'app' in social["href"] else 'fa-newspaper') + '" aria-hidden="true"></i>'))
    footer = soup.select_one(".footer")
    if footer:
        for image in footer.select("img"):
            image.decompose()
        for text in list(footer.find_all(string=True)):
            if "Phát triển bởi" in str(text):
                text.replace_with("Thư viện số · ")
        for vendor in footer.select('a[href*="dlib.vn"]'):
            vendor["href"] = "/gioi-thieu"
            vendor.string = NAME
    for vendor in soup.select('form a[href*="dlib.vn"]'):
        vendor.replace_with(fragment(soup, '<p class="text-white small mt-3">' + NAME + '</p>'))
    for link in soup.select('a[href]'):
        url = urlsplit(link.get("href", ""))
        if url.hostname == "thptphanvanhon.hcm.edu.vn" and url.path.rstrip("/") in ("", "/lienhe"):
            link["href"] = "/lienhe" if url.path.rstrip("/") else "/"
            link.attrs.pop("target", None)
            link.attrs.pop("rel", None)
    for layout in soup.select('#app > .dlib-spin-nested-loading .h-screen'):
        layout["class"] = layout.get("class", []) + ["school-login-layout"]
    for panel in soup.select("#app .dlib-card"):
        panel["class"] = panel.get("class", []) + ["school-login-card"]
    for script in soup.select("script"):
        if script.get("src") in ("/local.js","/open-library.js","/school-theme.js") or any(
                name in script.get_text() for name in ("RemoteChatBot","popup-video")):
            script.decompose()
    for old in soup.select("remote-chat-bot,remote-chatbot-v2"):
        old.decompose()
    if soup.head:
        for href in ("/open-library.css","/school-theme.css"):
            if not soup.select_one('link[href="' + href + '"]'):
                soup.head.append(soup.new_tag("link", rel="stylesheet", href=href))
        for stylesheet in soup.head.select('link[href="/school-theme.css"]'):
            stylesheet["href"] = "/school-theme.css?v=20261124-real-scenery-five"
    if soup.body:
        soup.body["class"] = list(dict.fromkeys(soup.body.get("class", []) + ["school-library"]))
        if not soup.select_one(".school-assistant"):
            soup.body.append(fragment(soup, '<aside class="school-assistant"><div id="school-help-panel" hidden><h2>Hỗ trợ thư viện</h2><a href="/huong-dan/tra-cuu">Tìm sách</a><a href="/huong-dan/muon-doc">Mượn và đọc</a><a href="/huong-dan/cau-hoi-thuong-gap">Câu hỏi thường gặp</a></div><button type="button" id="school-help-toggle" aria-expanded="false" aria-controls="school-help-panel"><i class="fa-regular fa-comment-dots" aria-hidden="true"></i><span>Hỗ trợ thư viện<small>Hướng dẫn sử dụng</small></span></button></aside>'))
        for src in ("/open-library.js","/school-theme.js"):
            soup.body.append(soup.new_tag("script", src=src, defer=True))
    for tabs in soup.select(".school-resource-tabs"):
        if not tabs.select_one('a[href="/sach-giao-khoa"]'):
            link = soup.new_tag("a", href="/sach-giao-khoa")
            link.string = "Sách giáo khoa 10–12"
            tabs.insert(0, link)
    return soup


def book_url(book):
    return "/sach/" + str(book["postId"])


def cover(book, class_name="img-fluid rounded-3 border", style="max-height: 160px;"):
    return ('<img src="' + "/api/library/books/" + str(book["postId"]) + "/cover" + '" alt="' + escaped(book["title"])
            + '" class="' + class_name + '" style="' + style + '" loading="lazy" referrerpolicy="no-referrer"/>')


def author(book, role="Author"):
    values = [person["name"] for person in book.get("credits", []) if person["role"].lower() == role.lower()]
    return ", ".join(values) or "Chưa có thông tin"


def metadata(book):
    try:
        detail = library.reader(book)
    except (library.LibraryError, ValueError, OSError):
        detail = {"pages": [], "publisher": book.get("publisher", "")}
    return [
        ("Tác giả", author(book)), ("Nhà xuất bản", detail.get("publisher") or "Chưa có thông tin"),
        ("Chủ đề", book.get("level") or "Sách tiếng Việt"), ("Mã sách", book["bookId"]),
        ("Số trang", len(detail["pages"])), ("Giấy phép", book["licenseName"]),
    ]


def card(book):
    soup = BeautifulSoup(raw("/tra-cuu-truc-tuyen"), "html.parser")
    item = copy.copy(soup.select_one(".book-item"))
    image = item.select_one("img")
    image["src"], image["alt"] = "/api/library/books/" + str(book["postId"]) + "/cover", book["title"]
    image["referrerpolicy"] = "no-referrer"
    image["loading"] = "lazy"
    title = item.select_one("h3 a")
    title["href"] = book_url(book)
    title.string = book["title"]
    info = item.select_one(".row.row-cols-1")
    info.clear()
    for key, value in metadata(book):
        field = soup.new_tag("div")
        label = soup.new_tag("span", attrs={"class": "fw-semibold text-dark"})
        label.string = key + ": "
        field.append(label)
        field.append(str(value))
        info.append(field)
    copies = item.select_one(".copies-list")
    availability = copies.find_previous_sibling("div")
    availability.clear()
    availability.append(fragment(soup, '<span class="fw-semibold text-dark">Sẵn sàng:</span> Đọc trực tuyến'))
    copies.clear()
    copies.append(fragment(soup, '<li class="d-flex align-items-center justify-content-between gap-2 border rounded-2 px-2 py-1 bg-light"><span class="text-dark">'
                           + escaped(book["bookId"]) + '</span><span class="text-success">Có sẵn</span></li>'))
    return item


def news_card(record, col="col-md-3"):
    picture = ('<div class="img"><img class="card-img-top" src="/api/news/' + record["id"] + '/image" alt="' + escaped(record["title"])
               + '" loading="lazy" referrerpolicy="no-referrer"/></div>') if record.get("photo") else ""
    return ('<div class="mb-4 ' + col + ' mt-3 col-12" data-news-id="' + record["id"] + '"><a class="border-0 card w-100 text-decoration-none library box-solid" href="/tin-thpt/' + record["id"]
            + '">' + picture + '<div class="card-body"><h2 class="card-heading">'
            + escaped(record["title"]) + '</h2><p class="school-news-source">' + escaped(record["sourceName"])
            + '</p><time class="school-news-date">' + escaped(record["date"]) + '</time></div></a></div>')


def homepage():
    soup = BeautifulSoup(raw("/"), "html.parser")
    soup.select_one(".book")["id"] = "sach-noi-bat"
    soup.select_one(".slide").replace_with(fragment(soup,content.hero()))
    available = library.books()
    preferred = [17761, 17773, 17815, 17763, 17693, 17725, 17689, 17727]
    ordered = [b for code in preferred for b in available if b["postId"] == code]
    ordered += [b for b in available if b not in ordered]
    soup.select_one(".book .block-title").string = "Khám phá kho sách mở của thư viện"
    for i, anchor in enumerate(soup.select('a[href="/app/login"]')):
        book = ordered[i % len(ordered)]
        anchor["href"] = book_url(book)
        anchor["aria-label"] = book["title"]
        image = anchor.select_one("img")
        if image:
            image["src"], image["alt"], image["title"] = "/api/library/books/" + str(book["postId"]) + "/cover", book["title"], book["title"]
            image["referrerpolicy"] = "no-referrer"
            image["loading"] = "lazy"
        for badge in anchor.select(".badge,.video-tag,.podcast-tag"):
            badge.string = "Sách điện tử"
        for icon in anchor.select(".btn-play"):
            icon["class"] = ["fa-solid","fa-book-open","btn-play"]
    for anchor in soup.select(".book-block__item a"):
        title = soup.new_tag("span", attrs={"class": "school-book-name"})
        title.string = anchor.get("aria-label", "")
        anchor.append(title)
    for anchor in soup.select(".video-block__item"):
        for icon in anchor.select(".btn-play"):
            icon.decompose()
        title = soup.new_tag("span", attrs={"class": "school-spotlight-name"})
        title.string = anchor.get("aria-label", "")
        anchor.select_one(".meta").append(title)
    import library_textbooks
    textbooks = library_textbooks.cached_books()
    featured_books = []
    for grade, subject in ((10,"Ngữ văn"),(10,"Toán"),(10,"Vật lí"),(11,"Hóa học"),(11,"Sinh học"),(12,"Lịch sử"),(12,"Địa lí"),(12,"Tiếng Anh")):
        book = next((b for b in textbooks if b["grade"] == grade and b["subject"] == subject and not b["title"].startswith("Chuyên đề")), None)
        if book:
            featured_books.append(book)
    if featured_books:
        soup.select_one(".book .block-title").string = "Sách giáo khoa & học liệu THPT"
        for index, anchor in enumerate(soup.select(".book-block__item a")):
            book = featured_books[index % len(featured_books)]
            anchor["href"], anchor["aria-label"] = "/sach-giao-khoa/" + book["id"], book["title"]
            image = anchor.select_one("img")
            image["src"], image["alt"], image["title"] = book["cover"], book["title"], book["title"]
            anchor.select_one(".school-book-name").string = book["title"]
    for text in list(soup.find_all(string=True)):
        if str(text).strip() == "Đăng nhập để khám phá":
            parent = text.parent
            text.replace_with("Khám phá kho sách")
            parent["href"] = "/tra-cuu-truc-tuyen"
    if featured_books:
        for button in soup.select('.book .btn-login'):
            button["href"], button.string = "/sach-giao-khoa", "Khám phá sách giáo khoa"
            button["aria-label"] = "Khám phá sách giáo khoa"
    soup.select_one(".featured").replace_with(fragment(soup,content.featured()))
    first_quick = soup.select_one(".quicklink-block__item")
    first_quick["href"] = "/app"
    first_quick.select_one("span").string = "Sách của tôi"
    first_quick.select_one("i")["class"] = ["fa-solid","fa-book-open"]
    records, stale = news.home_records()
    grid = soup.select_one(".blog .block-blog")
    grid.clear()
    grid["id"] = "school-news-grid"
    grid["data-news-mode"] = "home"
    for record in records:
        grid.append(fragment(soup,news_card(record)))
    heading = soup.select_one(".blog .block-title")
    heading.string = "Tin tức & Sự kiện THPT"
    note = soup.new_tag("p",attrs={"class":"school-news-status","role":"status"})
    state = news.snapshot()
    note.string = "Nguồn tin đang được kiểm tra." if not records else ("Đang hiển thị tin đã lưu." if stale else "Tin từ các nguồn giáo dục chính thức")
    note["id"] = "school-news-status"
    heading.insert_after(note)
    for link in soup.select(".blog a[href]"):
        if link.find_parent(class_="block-blog") is None:
            link["href"] = "/danh-muc/tin-tuc-su-kien"
    stats = library.activity_stats()
    for metric, key in zip(soup.select(".timeline-rows .counter"), ("today","yesterday","month","lastMonth")):
        metric.string = format(stats[key], ",")
    for percent in soup.select(".percent-counter,.percent-counter-down"):
        percent.decompose()
    total = soup.select_one(".timeline .center-abs.counter")
    total.string = format(stats["total"], ",")
    return soup


def search(params):
    soup = BeautifulSoup(raw("/tra-cuu-truc-tuyen"), "html.parser")
    query = params.get("keyword", [""])[0].strip()[:120]
    field = params.get("field", ["all"])[0]
    level = params.get("category", ["all"])[0]
    levels = dict(Counter(book.get("level") or "Sách tiếng Việt" for book in library.books()))
    options = [("all", "Tất cả danh mục")] + [(key, key) for key in sorted(levels)]
    if level not in levels:
        level = "all"
    category = soup.select_one('select[name="category"]')
    category.clear()
    for value, label in options:
        option = soup.new_tag("option", value=value)
        option.string = label
        if value == level:
            option["selected"] = "selected"
        category.append(option)
    for option in soup.select('select[name="field"] option'):
        if option["value"] == "classification":
            option.string = "Mã sách"
        option.attrs.pop("selected", None)
        if option["value"] == field:
            option["selected"] = "selected"
    soup.select_one('input[name="keyword"]')["value"] = query
    tabs = fragment(soup,'<nav class="school-resource-tabs mb-4" aria-label="Kho tài nguyên"><a href="/tra-cuu-truc-tuyen" aria-current="page">Sách tiếng Việt</a><a href="/tai-lieu-thpt">Học liệu THPT</a></nav>')
    soup.select_one(".search-panel").insert_before(tabs)
    selected, search_live = library.search_books(query, field, level)

    try:
        page = max(1, int(params.get("page", ["1"])[0]))
    except ValueError:
        page = 1
    pages = max(1, math.ceil(len(selected) / 5))
    page = min(page, pages)
    container = soup.select_one(".book-item").parent
    results = soup.new_tag("div",attrs={"class":"open-book-results"})
    container.select_one(".book-item").insert_before(results)
    for old in container.select(".book-item"):
        old.decompose()
    for book in selected[(page - 1) * 5:page * 5]:
        results.append(card(book))
    if not selected:
        results.append(fragment(soup, '<p class="alert alert-info">Không tìm thấy sách phù hợp.</p>'))
    count = soup.new_tag("p", attrs={"class": "text-muted small open-result-count"})
    count.string = str(len(selected)) + " sách"
    container.insert(0, count)
    if query and not search_live:
        notice = soup.new_tag("p",attrs={"class":"small text-muted","role":"status"})
        notice.string = "Nguồn tìm kiếm đang gián đoạn. Kết quả được tìm trong danh mục đã lưu."
        container.insert(1,notice)
    for pagination in soup.select(".pagination"):
        pagination.clear()
        window = sorted({1, pages, *range(max(1, page - 2), min(pages, page + 2) + 1)})
        choices = [("‹", page - 1, "Trang trước")]
        previous_number = 0
        for number in window:
            if previous_number and number > previous_number + 1:
                choices.append(("…", None, ""))
            choices.append((str(number), number, "Trang " + str(number)))
            previous_number = number
        choices.append(("›", page + 1, "Trang sau"))
        for label, number, accessible in choices:
            active = number == page and label.isdigit()
            disabled = number is None or number < 1 or number > pages
            li = soup.new_tag("li", attrs={"class": "page-item" + (" active" if active else "") + (" disabled" if disabled else "")})
            if disabled:
                control = soup.new_tag("span", attrs={"class": "page-link"})
                control["aria-hidden"] = "true"
                li["aria-disabled"] = "true"
            else:
                control = soup.new_tag("a", attrs={"class": "page-link"}, href="/tra-cuu-truc-tuyen?" + urlencode(
                    {"keyword": query, "field": field, "category": level, "page": number}))
                control["aria-label"] = accessible
            control.string = label
            if active:
                control["aria-current"] = "page"
            li.append(control)
            pagination.append(li)
    sidebar = soup.select_one(".col-md-3 .list-group")
    sidebar.clear()
    for name, count in sorted(levels.items()):
        current = ' active" aria-current="page' if name == level else ""
        sidebar.append(fragment(soup,
            '<a class="list-group-item list-group-item-action d-flex justify-content-between align-items-center' + current + '" href="/tra-cuu-truc-tuyen?'
            + escaped(urlencode({"category": name})) + '"><span>' + escaped(name)
            + '</span><span class="badge bg-secondary rounded-pill">' + str(count) + '</span></a>'))
    return soup


def shell(markup, title):
    soup = BeautifulSoup(raw("/tra-cuu-truc-tuyen"), "html.parser")
    soup.select_one(".catalog-opac").replace_with(fragment(soup, '<div class="container-fluid py-4 catalog-opac"><div class="container">'
                                                         + markup + '</div></div>'))
    # The captured search script is specific to the search form and tolerates its absence.
    if soup.title:
        soup.title.string = title + " | Thư viện " + NAME
    return soup


def attribution(book):
    return ('<div class="small text-muted open-credits"><p>Tác giả: ' + escaped(author(book))
            + ' · Minh họa: ' + escaped(author(book, "Illustrator")) + '</p><p>Nguồn: <a href="'
            + escaped(book["source"]) + '" target="_blank" rel="noopener">Global Digital Library</a> · <a href="'
            + book["licenseUrl"] + '" target="_blank" rel="noopener">' + book["licenseName"] + '</a></p>'
            + ('<p>Sử dụng phi thương mại và ghi công theo giấy phép của nguồn.</p>' if "-NC" in book["licenseName"] else "")
            + ('<p>Giấy phép được đối chiếu trong nội dung nguồn.</p>' if book.get("licenseSource") == "content" else "")
            + '</div>')


def detail(book):
    info = "".join('<div><span class="fw-semibold text-dark">' + escaped(key) + ': </span>'
                   + escaped(value) + '</div>' for key, value in metadata(book))
    markup = ('<div class="mb-3"><a class="small text-muted" href="/tra-cuu-truc-tuyen">Quay lại kết quả tra cứu</a>'
              '<a href="/app" class="float-end small">Sách của tôi</a></div><div class="card border-0 shadow-sm mb-4">'
              '<div class="card-body p-3 p-md-4"><div class="row g-4"><div class="col-12 col-md-4 col-lg-3 d-flex justify-content-center">'
              + cover(book, style="max-height:320px;object-fit:contain;align-self:start;")
              + '</div><div class="col-12 col-md-8 col-lg-9"><h1 class="h3 mb-2 text-primary">' + escaped(book["title"])
              + '</h1><div class="d-flex flex-wrap gap-2 mb-3"><span class="badge rounded-pill bg-primary">'
              + escaped(book.get("level") or "Sách tiếng Việt") + '</span></div>'
              '<div class="row row-cols-1 row-cols-sm-2 g-2 small text-muted">' + info + '</div><p class="mt-3">'
              + escaped(book.get("description")) + '</p><div class="mt-3 d-flex gap-2 flex-wrap">'
              '<button class="btn btn-primary px-4" data-borrow="' + str(book["postId"]) + '">Mượn và đọc</button>'
              '<a class="btn btn-outline-primary" href="/doc-sach/' + str(book["postId"])
              + '">Đọc trực tuyến</a><button class="btn btn-outline-primary" data-download-epub="' + str(book["postId"])
              + '">Tải EPUB</button></div><p role="status" class="open-feedback mt-2"></p>' + attribution(book)
              + '</div></div></div></div><div class="card border-0 shadow-sm mb-4"><div class="card-body p-3 p-md-4">'
              '<h2 class="h5">Tình trạng tài nguyên tại thư viện</h2><div class="table-responsive">'
              '<table class="table table-sm align-middle"><thead class="table-light"><tr><th>Mã sách</th><th>Trạng thái</th>'
              '<th>Định dạng</th><th>Quyền sử dụng</th></tr></thead><tbody><tr><td>' + escaped(book["bookId"])
              + '</td><td><span class="badge bg-success">Sẵn sàng đọc</span></td><td>Sách điện tử</td><td>' + escaped(book["licenseName"]) + '</td>'
              '</tr></tbody></table></div></div></div>')
    return shell(markup, book["title"])


def reading(book):
    markup = ('<div class="mb-3 d-flex justify-content-between"><a href="' + book_url(book)
              + '">Thông tin sách</a><a href="/app">Sách của tôi</a></div><h1 class="h3 mb-4 text-primary">'
              + escaped(book["title"]) + '</h1><div id="open-reader" data-book="' + str(book["postId"]) + '">'
              '<nav class="open-reader-tools card shadow-sm border-0 mb-3 p-3 d-flex flex-row align-items-center justify-content-between gap-2 flex-wrap">'
              '<button class="btn btn-outline-primary" id="read-prev">Trang trước</button><label>Trang sách '
              '<select id="read-page" class="form-select"></select></label><span id="read-count" aria-live="polite"></span>'
              '<button class="btn btn-primary" id="read-next">Trang sau</button></nav>'
              '<p id="read-status" role="status">Đang mở sách…</p><article id="read-sheet" class="card shadow-sm border-0 p-3 p-md-4"></article>'
              '</div>' + attribution(book))
    return shell(markup, "Đọc " + book["title"])


def account():
    return shell('<h1 class="category-name text-center mb-4">Sách của tôi</h1>'
                 '<div id="open-account"><p role="status">Đang mở tài khoản thư viện…</p></div>', "Sách của tôi")


def login():
    soup = BeautifulSoup(raw("/app/login"), "html.parser")
    form = soup.select_one("form")
    form["id"] = "open-login"
    username = form.select_one('input[type="text"]')
    username["name"] = "username"
    username["placeholder"] = "Tên tài khoản"
    username["autocomplete"] = "username"
    username["required"] = True
    username["maxlength"] = 32
    password = form.select_one('input[type="password"]')
    password["name"] = "password"
    password["required"] = True
    password["minlength"] = 12
    password["maxlength"] = 128
    password["autocomplete"] = "current-password"
    buttons = form.select("button")
    buttons[0].clear()
    buttons[0].string = "Đăng nhập"
    buttons[0]["type"] = "submit"
    buttons[1].clear()
    buttons[1].string = "Tạo tài khoản"
    buttons[1]["type"] = "button"
    buttons[1]["id"] = "open-register"
    for button, label, target in zip(buttons[2:], ["Tra cứu sách", "Về trang chủ"],
                                     ["/tra-cuu-truc-tuyen", "/"]):
        button.clear()
        button.string = label
        button["type"] = "button"
        button["data-location"] = target
    container = form.select_one("h3").parent
    container.append(fragment(soup, '<a class="text-white small mt-3" href="/quen-mat-khau">Quên mật khẩu?</a>'))
    container.append(fragment(soup, '<p class="text-white small mt-3">Tài khoản thư viện dùng để lưu lượt mượn và vị trí đọc. Mật khẩu từ 12 ký tự.</p>'
                              '<p class="text-white" id="login-status" role="status"></p><a class="text-white" href="/tra-cuu-truc-tuyen">Tra cứu sách công khai</a>'))
    return soup


def document(route):
    return BeautifulSoup(raw(route), "html.parser")


def news_page(route):
    records = news.snapshot()["items"]
    if route.startswith("/tin-thpt/"):
        item = next((r for r in records if r["id"] == route.rsplit("/",1)[-1]), None)
        if not item:
            return shell('<p class="alert alert-info">Bản tin đã được làm mới. <a href="/danh-muc/tin-tuc-su-kien">Xem danh sách tin</a></p>',"Tin THPT")
        image = '<img class="school-news-cover" src="' + "/api/news/" + item["id"] + "/image" + '" alt="' + escaped(item["title"]) + '" referrerpolicy="no-referrer"/>' if item.get("photo") else ""
        summary = '<p class="school-news-summary">' + escaped(item["summary"]) + '</p>' if item["summary"] and item["summary"] != item["title"] else ""
        markup = '<nav class="school-breadcrumb"><a href="/">Trang chủ</a><span>›</span><a href="/danh-muc/tin-tuc-su-kien">Tin tức THPT</a></nav><article class="school-article"><h1 class="heading-title primary">' + escaped(item["title"]) + '</h1><p class="school-news-source">' + escaped(item["sourceName"]) + ' · ' + escaped(item["date"]) + '</p>' + image + summary + '<a class="btn btn-primary" target="_blank" rel="noopener" href="' + escaped(item["url"]) + '">Đọc toàn bài tại nguồn</a></article>'
        return shell(markup,item["title"])
    name = "Hoạt động học tập & hướng nghiệp" if "hoat-dong" in route else "Tin tức & Sự kiện THPT"
    if "hoat-dong" in route:
        chosen = [r for r in records if re.search(r"học sinh|Olympic|hướng nghiệp|hội thi|học tập|tuyển sinh|thi tốt nghiệp|trí tuệ nhân tạo|văn hóa",r["title"],re.I)]
    else:
        chosen = records
    total_pages = max(1,math.ceil(len(chosen)/30))
    requested = parse_qs(urlsplit(route).query).get("page",["1"])[0]
    current_page = min(total_pages,max(1,int(requested))) if requested.isdigit() else 1
    mode = "activity" if "hoat-dong" in route else "all"
    grid = '<div class="row block-blog" id="school-news-grid" data-news-page="' + str(current_page) + '" data-news-mode="' + mode + '">'
    grid += ''.join(news_card(record,"col-md-6 col-lg-4") for record in chosen[(current_page-1)*30:current_page*30]) + '</div>'
    if total_pages>1:
        grid += '<nav aria-label="Trang tin tức"><ul class="pagination justify-content-center">'
        for number in range(1,total_pages+1):
            grid += '<li class="page-item' + (' active' if number==current_page else '') + '"><a class="page-link" href="' + urlsplit(route).path + '?page=' + str(number) + '">' + str(number) + '</a></li>'
        grid += '</ul></nav>'
    source_note = '<p class="school-news-status" id="school-news-status">Tin từ Cục Quản lý chất lượng · Bộ GD&ĐT và các cổng trường THPT. Ngày đăng và đơn vị phát hành được ghi trên từng bài.</p>'
    return shell('<h1 class="category-name">' + name + '</h1>' + source_note + grid,name)


def about():
    soup = BeautifulSoup(raw("/gioi-thieu"),"html.parser")
    soup.select_one(".content").clear()
    soup.select_one(".content").append(fragment(soup,content.about()))
    return soup


def guide(path):
    key = path.rstrip("/").rsplit("/",1)[-1]
    if path.rstrip("/") == "/huong-dan":
        markup = content.guide_index()
        title = "Hướng dẫn"
    else:
        markup, title = content.guide_article(key)
    soup = BeautifulSoup(raw("/huong-dan"),"html.parser")
    soup.select_one(".content").clear()
    soup.select_one(".content").append(fragment(soup,markup))
    if soup.title:
        soup.title.string = title + " | Thư viện " + NAME
    soup.head.append(soup.new_tag("link", rel="stylesheet", href="/library-guides.css"))
    soup.body.append(soup.new_tag("script", src="/library-guides.js", defer=True))
    return soup


def security():
    markup = (
        '<div class="mb-3"><a href="/app">Sách của tôi</a></div><h1 class="category-name text-center mb-4">Bảo mật tài khoản</h1>'
        '<div id="account-security" class="row g-4"><section class="col-md-6"><form id="change-password-form" class="card border-0 shadow-sm p-4">'
        '<h2 class="h5 text-primary">Đổi mật khẩu</h2><label class="form-label">Mật khẩu hiện tại<input name="currentPassword" type="password" class="form-control mt-1" autocomplete="current-password" required></label>'
        '<label class="form-label">Mật khẩu mới<input name="newPassword" type="password" class="form-control mt-1" minlength="12" maxlength="128" autocomplete="new-password" required></label>'
        '<button class="btn btn-primary align-self-start" type="submit">Đổi mật khẩu</button><p class="open-feedback mt-3" role="status"></p></form></section>'
        '<section class="col-md-6"><form id="recovery-code-form" class="card border-0 shadow-sm p-4"><h2 class="h5 text-primary">Mã khôi phục</h2>'
        '<p class="small text-muted">Lưu mã ở nơi riêng tư. Mã dùng một lần để đặt lại mật khẩu khi bạn quên.</p>'
        '<label class="form-label">Mật khẩu hiện tại<input name="currentPassword" type="password" class="form-control mt-1" autocomplete="current-password" required></label>'
        '<button class="btn btn-outline-primary align-self-start" type="submit">Tạo mã mới</button><p class="open-feedback mt-3" role="status"></p></form></section></div>'
    )
    return shell(markup, "Bảo mật tài khoản")


def reset_password():
    markup = (
        '<h1 class="category-name text-center mb-4">Khôi phục mật khẩu</h1><form id="reset-password-form" class="card border-0 shadow-sm p-4 mx-auto school-security-form">'
        '<p>Dùng tên đăng nhập và mã khôi phục bạn đã lưu khi tạo tài khoản.</p>'
        '<label class="form-label">Tên tài khoản<input name="username" class="form-control mt-1" maxlength="32" autocomplete="username" required></label>'
        '<label class="form-label">Mã khôi phục<input name="recoveryCode" class="form-control mt-1" maxlength="60" autocomplete="off" required></label>'
        '<label class="form-label">Mật khẩu mới<input name="newPassword" type="password" class="form-control mt-1" minlength="12" maxlength="128" autocomplete="new-password" required></label>'
        '<button class="btn btn-primary align-self-start" type="submit">Đặt lại mật khẩu</button><p class="open-feedback mt-3" role="status"></p>'
        '<a href="/app/login" class="mt-2">Về đăng nhập</a></form>'
    )
    return shell(markup, "Khôi phục mật khẩu")


def admin():
    markup = (
        '<div class="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2"><h1 class="h3 text-primary mb-0">Quản trị thư viện</h1>'
        '<div class="d-flex gap-2"><a class="btn btn-outline-primary" href="/app">Tài khoản của tôi</a><a class="btn btn-outline-primary" href="/">Xem thư viện</a></div></div>'
        '<div id="admin-library"><p role="status">Đang xác nhận quyền quản trị…</p></div>'
    )
    soup = shell(markup, "Quản trị thư viện")
    soup.body.append(soup.new_tag("script", src="/admin-library.js", defer=True))
    return soup


def resource_catalog(params):
    query = params.get("keyword", [""])[0].strip()[:120]
    subject = params.get("mon", [""])[0]
    all_items = resources.resources()
    term = library.folded(query)
    items = [item for item in all_items if (not subject or item["subject"] == subject) and
             (not term or term in library.folded(item["title"] + " " + item["originalTitle"] + " " + item["subject"]))]
    options = '<option value="">Tất cả môn học</option>' + ''.join(
        '<option value="' + escaped(name) + '"' + (' selected' if subject == name else '') + '>' + escaped(name) + '</option>'
        for name in dict.fromkeys(item["subject"] for item in all_items))
    cards = []
    for item in items:
        cards.append('<article class="col-md-6 col-lg-3 mb-4"><a class="card school-resource-card h-100" href="/tai-lieu-thpt/' + item["id"]
                     + '"><div class="school-resource-cover"><img loading="lazy" src="/api/resources/' + item["id"] + '/cover" alt="' + escaped(item["originalTitle"])
                     + '"/></div><div class="card-body"><p class="school-resource-label">' + escaped(item["subject"]) + ' · Tiếng Anh</p><h2 class="h6">' + escaped(item["title"])
                     + '</h2><p class="small text-muted mb-0">' + escaped(item["originalTitle"]) + '</p></div></a></article>')
    markup = (
        '<h1 class="category-name text-center mb-4">Học liệu tham khảo THPT</h1><nav class="school-resource-tabs mb-4" aria-label="Kho tài nguyên">'
        '<a href="/tra-cuu-truc-tuyen">Sách tiếng Việt</a><a href="/tai-lieu-thpt" aria-current="page">Học liệu THPT</a></nav>'
        '<p class="text-muted">Tài liệu mở bổ trợ các môn học và tự học. Các đầu sách dưới đây là bản tiếng Anh do OpenStax phát hành.</p>'
        '<form method="GET" class="card border-0 shadow-sm p-3 mb-4"><div class="row g-3 align-items-end"><label class="col-md-5 form-label">Tìm học liệu'
        '<input class="form-control mt-1" name="keyword" value="' + escaped(query) + '" placeholder="Tên tài liệu hoặc môn học"></label>'
        '<label class="col-md-4 form-label">Môn học<select class="form-select mt-1" name="mon">' + options
        + '</select></label><div class="col-md-3"><button class="btn btn-primary mb-2" type="submit">Tìm kiếm</button></div></div></form>'
        '<p class="small text-muted">' + str(len(items)) + ' học liệu</p><div class="row">' + ''.join(cards) + '</div>'
    )
    return shell(markup, "Học liệu tham khảo THPT")


def resource_detail(item, reading=False):
    details = resources.info(item)
    meta = '<p class="text-muted">' + escaped(item["subject"]) + ' · Tiếng Anh' + (' · ' + str(details["pages"]) + ' trang' if details.get("pages") else '') + '</p>'
    credit = ('<p class="small text-muted">Tác giả: ' + escaped(", ".join(item["authors"])) + '</p><p class="small school-credit-links">'
              '<a href="' + escaped(item["source"]) + '" target="_blank" rel="noopener">Nguồn OpenStax</a> · '
              '<a href="' + escaped(item["licenseUrl"]) + '" target="_blank" rel="noopener">' + escaped(item["licenseName"]) + '</a></p>')
    header = '<nav class="school-breadcrumb"><a href="/tai-lieu-thpt">Học liệu THPT</a><span>›</span><span>' + escaped(item["title"]) + '</span></nav>'
    if reading:
        markup = header + '<h1 class="h3 text-primary">' + escaped(item["title"]) + '</h1>' + meta + credit
        markup += '<div class="d-flex flex-wrap gap-2 mb-3"><a class="btn btn-outline-primary" href="/tai-lieu-thpt/' + item["id"] + '">Thông tin tài liệu</a><a class="btn btn-primary" href="/api/resources/' + item["id"] + '/pdf?download=1">Tải PDF</a></div>'
        markup += '<iframe class="school-pdf-reader" src="/api/resources/' + item["id"] + '/pdf#page=1" title="Đọc ' + escaped(item["title"]) + '"></iframe>'
    else:
        markup = header + '<div class="card border-0 shadow-sm p-3 p-md-4"><div class="row g-4"><div class="col-md-4"><img class="school-resource-detail-cover" src="/api/resources/' + item["id"] + '/cover" alt="' + escaped(item["originalTitle"]) + '"/></div><div class="col-md-8"><h1 class="h3 text-primary">' + escaped(item["title"]) + '</h1><p class="h5">' + escaped(item["originalTitle"]) + '</p>' + meta + '<p>' + escaped(item["description"]) + '</p>' + credit
        markup += '<div class="d-flex flex-wrap gap-2"><a class="btn btn-primary" href="/tai-lieu-thpt/' + item["id"] + '/doc">Đọc tài liệu</a><a class="btn btn-outline-primary" href="/api/resources/' + item["id"] + '/pdf?download=1">Tải PDF</a></div></div></div></div>'
    return shell(markup, item["title"])
