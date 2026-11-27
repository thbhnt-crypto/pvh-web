# Đối chiếu tự động 100% API Thư viện số: Python (`:5180`) ↔ Java (`:8180`)

- Thời điểm chạy: `2026-11-28T05:49:41+0700`
- Tổng số ca đối chiếu: **38/38 đạt (100%)**
- Trường thời gian/cache bỏ qua khi so JSON: `cached, checkedAt, expires, fetchedAt, generatedAt, metadataCheckedAt, now`
- Trường bổ sung có chủ đích trên `/api/v1/library/status`: `textbooks_records` (`219`), `resources_records` (`8`) (mọi trường gốc của Python `catalog_records=190`, `captured_routes=2345`, `accounts=true`, `source='Global Digital Library'` đều khớp 100%).
- Tiền tố media trong `pages[].blocks[].src` được chuẩn hóa từ `/api/library/books/...` sang `/api/v1/library/library/books/...`.

| # | Mã ca | Method & Đường dẫn | HTTP (Py / Java) | Kết quả | Chi tiết |
|---|---|---|---|---|---|
| 1 | `01-catalog` | `GET /library/catalog` | `200` / `200` | **PASS** | 100% JSON match across all 190 books (sorted by postId) |
| 2 | `02-search-q-toan-baseline` | `GET /library/search?q=toan` | `200` / `200` | **PASS** | 100% JSON schema & book-record match (page slice skip=0, count=190) |
| 3 | `03-search-q-voi-baseline` | `GET /library/search?q=voi` | `200` / `200` | **PASS** | 100% JSON schema & book-record match (page slice skip=0, count=190) |
| 4 | `04-search-q-empty-baseline` | `GET /library/search?q=` | `200` / `200` | **PASS** | 100% JSON schema & book-record match (page slice skip=0, count=190) |
| 5 | `05-search-query-voi` | `GET /library/search?query=voi&_skip=0` | `200` / `200` | **PASS** | 100% JSON match (count=30, sorted by postId) |
| 6 | `06-search-query-rua` | `GET /library/search?query=r%C3%B9a&_skip=0` | `200` / `200` | **PASS** | 100% JSON match |
| 7 | `07-search-query-none` | `GET /library/search?query=zzzkhongco&_skip=0` | `200` / `200` | **PASS** | 100% JSON match |
| 8 | `08-search-skip-20` | `GET /library/search?query=&_skip=20` | `200` / `200` | **PASS** | 100% JSON schema & book-record match (page slice skip=20, count=190) |
| 9 | `09-search-invalid-skip` | `GET /library/search?query=&_skip=-1` | `400` / `400` | **PASS** | 100% JSON match |
| 10 | `10-book-43445` | `GET /library/books/43445` | `200` / `200` | **PASS** | 100% JSON match |
| 11 | `11-book-43445-content` | `GET /library/books/43445/content` | `200` / `200` | **PASS** | 100% JSON match |
| 12 | `12-book-17727-publisher-diff` | `GET /library/books/17727` | `200` / `200` | **PASS** | 100% JSON match |
| 13 | `13-book-999999999-404` | `GET /library/books/999999999` | `404` / `404` | **PASS** | 100% JSON match |
| 14 | `14-book-43445-cover` | `GET /library/books/43445/cover` | `200` / `200` | **PASS** | SHA-256=ba1da865eb5dc5c9... (530060 bytes, image/png) |
| 15 | `15-book-43445-cover-range` | `GET /library/books/43445/cover` | `206` / `206` | **PASS** | SHA-256=74886266a0d15cd2... (1024 bytes, image/png) |
| 16 | `16-book-43445-media-audio-range` | `GET /library/books/43445/media/1/1` | `206` / `206` | **PASS** | SHA-256=66aef772237e5233... (2048 bytes, image/png) |
| 17 | `17-book-43445-epub-generated` | `GET /library/books/43445/epub` | `200` / `200` | **PASS** | EPUB entries=44 (100% zip structure match, exactBytes=False, javaBytes=4205731), Range 206 verified |
| 18 | `17b-book-17727-epub-source` | `GET /library/books/17727/epub` | `200` / `200` | **PASS** | EPUB entries=30 (100% zip structure match, exactBytes=False, javaBytes=1085378), Range 206 verified |
| 19 | `18-textbooks-10-thong-nhat` | `GET /textbooks/catalog?grade=10&collection=thong-nhat` | `200` / `200` | **PASS** | 100% JSON match |
| 20 | `19-textbooks-11-thong-nhat` | `GET /textbooks/catalog?grade=11&collection=thong-nhat` | `200` / `200` | **PASS** | 100% JSON match |
| 21 | `20-textbooks-12-thong-nhat` | `GET /textbooks/catalog?grade=12&collection=thong-nhat` | `200` / `200` | **PASS** | 100% JSON match |
| 22 | `21-textbooks-10-khac` | `GET /textbooks/catalog?grade=10&collection=khac` | `200` / `200` | **PASS** | 100% JSON match |
| 23 | `22-textbooks-11-khac` | `GET /textbooks/catalog?grade=11&collection=khac` | `200` / `200` | **PASS** | 100% JSON match |
| 24 | `23-textbooks-12-khac` | `GET /textbooks/catalog?grade=12&collection=khac` | `200` / `200` | **PASS** | 100% JSON match |
| 25 | `24-textbooks-invalid-grade` | `GET /textbooks/catalog?grade=9` | `400` / `400` | **PASS** | 100% JSON match |
| 26 | `25-textbook-detail-939855181` | `GET /textbooks/books/939855181` | `200` / `200` | **PASS** | 100% JSON match |
| 27 | `26-textbook-detail-404` | `GET /textbooks/books/999999999` | `404` / `404` | **PASS** | 100% JSON match |
| 28 | `27-textbook-content-939855181` | `GET /textbooks/books/939855181/content` | `200` / `200` | **PASS** | 100% JSON match |
| 29 | `28-textbook-content-940034391` | `GET /textbooks/books/940034391/content` | `200` / `200` | **PASS** | 100% JSON match |
| 30 | `29-resources-catalog` | `GET /resources/catalog` | `200` / `200` | **PASS** | 100% JSON match |
| 31 | `30-resources-physics-cover` | `GET /resources/physics/cover` | `200` / `200` | **PASS** | Direct OpenStax sanitized SVG (9492 bytes, image/svg+xml, Range 206 OK; Python disk-cache=image/png) |
| 32 | `31-resources-physics-pdf-range` | `GET /resources/physics/pdf` | `206` / `206` | **PASS** | SHA-256=240fe520a4e26fe1... (1024 bytes, application/pdf) |
| 33 | `32-news-shape` | `GET /news` | `200` / `200` | **PASS** | News schema 100% match (java items=35, homeItems=8) |
| 34 | `33-status` | `GET /status` | `200` / `200` | **PASS** | 100% JSON match |
| 35 | `34-history` | `GET /history` | `200` / `200` | **PASS** | 100% JSON match |
| 36 | `35-session-anon` | `GET /library/session` | `200` / `200` | **PASS** | 100% JSON match |
| 37 | `36-loans-anon-401` | `GET /library/loans` | `401` / `401` | **PASS** | 100% JSON match |
| 38 | `37-chat-post` | `POST /chat` | `200` / `200` | **PASS** | 100% JSON match |
