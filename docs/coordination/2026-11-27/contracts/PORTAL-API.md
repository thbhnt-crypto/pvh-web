# Hợp đồng API trang chính · CODEX-M1 phần A

Nguồn quy định là `phan-van-hon-local/web-chinh/worker/index.js` và `official-updates.js`, đối chiếu với Node tại `http://127.0.0.1:8800` ngày 27/11/2026. [24 mẫu gọi trực tiếp](../evidence/CODEX-T01/samples/README.md) giữ trạng thái, content type và mẫu body. [Bản chuẩn của Claude](../../../baseline/2026-11-27/README.md) có bộ ca dùng cho việc đổi sang Java.

## Kiểu dữ liệu dùng chung

`string?` và `boolean?` là trường có thể vắng. `string | null` là trường có thể mang giá trị JSON `null`. Mảng rỗng và chuỗi rỗng là dữ liệu hợp lệ. Các URL `href` và ngày hiện hữu có kiểu chuỗi. Ngày bài có thể rỗng, thường là `dd/MM/yyyy` hoặc `dd/MM/yyyy HH:mm`. `checkedAt` là thời điểm ISO 8601 UTC.

| Kiểu | Trường |
|---|---|
| `SchoolArticle` | `id`, `section`, `title`, `href`, `date`, `summary` đều là string. Hai mã `id`, `section` là chữ số dạng chuỗi. `photo: string \| null`. `fileCount?: integer` khi đọc thẻ danh mục. `sourceName?: string` khi gắn nguồn hoặc gộp tin. |
| `ExternalArticle` | `id` gồm hostname + pathname, `href`, `title`, `date`, `photo`, `sourceName` đều là string. `photo` rỗng nếu chưa có ảnh. `external: true`. `photoSource?: string` là URL bài được tra ảnh. |
| `SupplementedArticle` | Bản ghi trường hoặc ngoài trường sau gộp, luôn có `sourceName`, `date`, `photo` kiểu string. `external`, `section`, `summary`, `fileCount`, `photoSource` giữ theo bản ghi đầu vào và có thể vắng. Chuyên mục văn bản thêm `documentType`, `documentNumber`. Ba chuyên mục tuyên truyền thêm `topic`. Các trường bổ sung đều là string, có thể rỗng. |
| `SourceStatus` | `name: string`, `href: string`, `checkedAt: string \| null`, `cached: boolean`. |
| `LabelCount` | `label: string`, `value: string`. Giá trị là chuỗi hiển thị, có thể có dấu phân cách hàng nghìn. |
| `UpstreamLink` | `title: string`, `href: string`. |
| `ArticleDetail` | `title`, `href`, `date`, `summary`, `views`, `qr` đều là string, có thể rỗng. `photo: string \| null`. `related: SchoolArticle[]` tối đa 8. `files: FileEntry[]` tối đa 8. `images: {src: string, alt: string}[]`, khử trùng theo `src`. `contentLinks: UpstreamLink[]` tối đa 12. `cached?: boolean`, `checkedAt?: string` khi dùng snapshot ở endpoint bài. |
| `FileEntry` | `title: string`, `href: string`, `pdf?: true`, `preview?: string`, `officePreview?: string`. `pdf` có ở tệp PDF, `preview` chỉ có khi ghép được bản xem trước. `officePreview` xuất hiện khi số iframe Word khớp số tệp Word. |
| `Error` | `{error: string}`. |

### Quy tắc HTTP, đường dẫn và bộ nhớ đệm

- API truy xuất dữ liệu nhận `GET` và `HEAD`. Method khác trả `405` với body text `Method not allowed`, ngoại trừ hai API hỏi đáp có xử lý riêng. JSON do Worker trả có `Cache-Control: no-store` và `X-Content-Type-Options: nosniff`. Lỗi ngoài nhánh xử lý trả `502` `Error` với `Nguồn dữ liệu tạm thời chưa phản hồi`.
- `url` và `article` của API đọc bài trường chấp nhận URL tuyệt đối HTTP(S) hoặc đường dẫn tương đối với `https://thptphanvanhon.hcm.edu.vn/`. Chuẩn hóa HTTPS, rút gọn dấu gạch chéo trong path, bỏ fragment, yêu cầu đúng host trường, cấm thông tin đăng nhập và cổng riêng. `category` và `article` từ chối query string trong URL nguồn. `document` cho phép query string trong URL bài.
- `linkPattern` là `/\/(?:ct|ctfull|vbct|vbctmb)\/(\d+)\/(\d+)\/?$/`, phân biệt hoa thường. Nhóm 1 là mã chuyên mục, nhóm 2 là mã bài.
- `categoryPattern` là `/^\/(?:[a-z0-9-]+\/c\/\d+|van-ban\/vbplus\/\d+\/0\/0\/0|tuyen-truyen-hoc-duong|lienhe|thongbao|thumoi|bacongkhai)\/?$/i`.
- `memo` giữ tối đa 100 khóa danh nghĩa trong RAM, 180 giây tính từ lúc ghi lần lấy thành công. Khóa gồm loại nghiệp vụ và URL đầy đủ hoặc từ khóa. Khi tải lỗi, route quyết định dùng giá trị hết hạn, snapshot, hoặc lỗi theo bảng bên dưới.
- Cache nguồn chính thức theo từng khóa feed, gồm cả chế độ `city:*`, 180 giây từ lúc tạo promise. Tải mới thành công có `cached:false`. Một lần tải lỗi hoặc tập tin rỗng (trừ `schoolDocuments`) dùng promise trước, rồi dữ liệu đóng gói nếu chưa có lần trước. Khi không có cả hai thì mảng rỗng và `checkedAt:null`. Các trường hợp fallback đều có `cached:true`.
- `checkedAt` ở cấp response, từng `sources[]` và trong `contact`, `token` và `prompt` của thử thách, cùng số lượt đọc/truy cập (`views`, `widgets.stats`) biến động theo thời gian. `cached`, `partial` và `checkedAt:null` phản ánh trạng thái nguồn. Khi kiểm thử cache cần so đúng ngữ nghĩa. Với đối chiếu trực tiếp, bài, ảnh, ngày đăng, phần tóm tắt, thứ tự và chỉ số nổi bật có thể đổi giữa hai lần kéo nguồn. Đoạn ký trong URL /tai/ và urlgoc bên trong preview PDF được làm mới theo từng lượt đọc trang nguồn. Dùng cùng fixture để so chính xác thứ tự và giá trị.

## Chín API

### 1. `GET /api/home`

Tham số chưa được đọc. `200` trả `{checkedAt, school: SchoolArticle[], department, widgets, sources, partial?: boolean, cached?: true}`. `department` là object có các khóa tùy trang nguồn `Tin tức`, `Thông báo`, `Thư mời`, `Văn bản`, `Nhắc việc`. Giá trị là mảng `{title, date, href}`, cả ba kiểu string, xét tối đa 10 dòng mỗi tab. `widgets` có `stats: LabelCount[]`, `mostRead: SchoolArticle[]` tối đa 6, `qr: string` dạng data URI PNG dưới 8000 ký tự hoặc rỗng, `focus: SchoolArticle[]` tối đa 8. Khi lấy trang chủ nguồn lỗi, `department` và `widgets` là `{}`. `sources` có `school` và `department` kiểu string URL. `partial:true` khi một trong RSS/trang chủ lỗi.

RSS trường xét 45 mục đầu. Nếu RSS không có bản ghi, dùng tối đa 18 bài từ trang chủ. Ghép ảnh trang chủ theo mã bài và bổ sung tối đa ba bài đầu từ trang chi tiết khi thiếu ảnh. Cache `home` 180 giây. Nếu hai nguồn đều lỗi, thử bản `home` đã lưu hoặc snapshot chứa bài, trả `cached:true` và bỏ `partial`. Thiếu cả tin fallback thì `502`.

### 2. `GET /api/category`

`url: string` bắt buộc, theo `categoryPattern`. Với `/c/{số}` thường, `key: string?` được trim và cắt 120 đơn vị UTF-16, `sx: string?` chỉ chuyển tiếp `cu`. Nếu đã chuyển tiếp ít nhất một tham số, bản tải thành công có `filtered:true`. Chuyên mục có feed bổ sung được xử lý trước hai bộ lọc này.

`200` có các dạng sau.

- Trang nguồn đi thẳng vào bài. `{kind:"article", article: SchoolArticle, detail: ArticleDetail, articles: SchoolArticle[], checkedAt: string}`. `articles` gồm chính `article`.
- Danh mục. `{kind:"listing", articles: SchoolArticle[], view, checkedAt: string, filtered?: true}`. `view` là `{featuredId: string, search: boolean, sort: boolean}` với nhóm `/c/{số}`, `{counts: string[]}` với kho `thongbao/thumoi/bacongkhai` hoặc `null` ở trường hợp còn lại.
- Danh mục có feed bổ sung. `{kind:"listing", articles: SupplementedArticle[], view, sources: SourceStatus[], checkedAt: string | null, cached: boolean}`. `view` gộp với `view` của trang trường, đặt `search:true` và `sort:true`. `cached:true` khi mọi feed bổ sung dùng fallback. `checkedAt` là ngày kiểm tra lớn nhất của các feed, lùi về ngày của trang trường rồi `null`.

`400` `Đường dẫn nguồn không hợp lệ` khi URL sai. Cache `category:<url>` 180 giây. Khi lỗi có snapshot theo URL trước lọc thì trả snapshot với `cached:true` và ngày của snapshot. Thiếu snapshot thì `502`, trừ nhánh bổ sung vẫn có thể trả dữ liệu feed dù tải danh mục trường lỗi.

### 3. `GET /api/article`

`url: string` bắt buộc, cùng quy định host trường và `linkPattern`. `200` trả `ArticleDetail` trực tiếp. `qr` là mã data URI PNG dưới 12000 ký tự hoặc chuỗi rỗng. `files` giữ URL tệp trường và host giáo dục đã chấp nhận theo quy tắc tệp ở mục 7. `400` `Đường dẫn nguồn không hợp lệ`. Cache `article:<url>` 180 giây, fallback chi tiết trong snapshot với `cached:true` và `checkedAt`. Thiếu snapshot khi tải lỗi thì `502`.

### 4. `GET /api/search`

`q: string?` trim, tối đa 120 đơn vị UTF-16. Thiếu/rỗng trả `200 {articles:[]}` ngay. Có từ khóa thì tìm qua `/Timkiem?key=...`, tối đa 32 `SchoolArticle`, cache `search:<q>` 180 giây. Khi tải lỗi và snapshot có `checkedAt`, tìm chuỗi con trong tiêu đề sau khi bỏ dấu, đổi `đ` sang `d`, khử trùng theo mã bài. Trả `{articles, cached:true, checkedAt: string}`. Thiếu snapshot khi tải lỗi thì `502`.

### 5. `GET /api/service`

`path: string` bắt buộc, phân biệt hoa thường. Các tham số truy vấn được chuyển tiếp dưới đây đều là string tùy chọn, trim và cắt 120 đơn vị UTF-16. Tham số khác bị bỏ qua.

| `path` | Tham số chuyển tiếp |
|---|---|
| `/DSLichCongTacTuan` | `nam`, `thang`, `tuanthang`, `tuannam`, `key` được khai báo và nhánh lịch tuần lấy trang gốc theo path |
| `/Thutuchanhchinh` | `capdo`, `id`, `thamquyen`, `key`, `sohoso` |
| `/CongKhaiCoSoGiaoDuc` | `key`, `phong`, `loaitruong`, `loaihinh` |
| `/Hoidap`, `/Thuvienanh`, `/cocautochuc`, `/bando`, `/lienhe`, `/videocate` | Không có |

`200` các dạng sau.

- Chuẩn. `{fields: {name: string, options: [string, string][] }[], counts: LabelCount[], articles: SchoolArticle[], empty: string, checkedAt: string, cached?: true}`. `options` là cặp giá trị, nhãn của thẻ option. `empty` là thông báo nguồn hoặc rỗng.
- Lịch tuần. Thêm `relatedArticles: SchoolArticle[]` từ `/lich-cong-tac/c/99753` và `relatedTitle: string`, cùng bốn trường chuẩn và `checkedAt` có thể vắng khi cả nguồn lẫn snapshot lịch lỗi. Hai nhánh tuần/lịch hoạt động dùng cache riêng và fallback độc lập.
- Video. `{articles: SupplementedArticle[], sources: SourceStatus[], checkedAt: string | null}`. Ngày lấy lớn nhất từ nguồn nếu có. `cached` chỉ có trên từng nguồn.
- Liên hệ. `{contact, checkedAt: string | null, articles:[]}`. `contact` gồm `name`, `address`, `addressSource`, `addressSourceName`, `website`, `contactPage`, `schoolChannel` kiểu string, `phone?`, `email?` và `checkedAt?` kiểu string khi đọc được trang nguồn.

`400` `Chức năng không hợp lệ` khi path ngoài danh sách. Cache `service:<url>`, `service:weekly`, `school:contact` 180 giây và cache feed riêng cho video. Nhánh chuẩn dùng bản `services[path]` với `cached:true` khi lỗi. Thiếu bản lưu thì `502`. Trang liên hệ có dữ liệu trường đã xác minh để trả khi trang nguồn lỗi, với `checkedAt:null` ở cấp ngoài.

### 6. `GET /api/source-photo`

`article: string` bắt buộc. Sau chuẩn hóa URL nguồn phải không có query. `index` chưa được đọc. Các nhóm host và path được kiểm tra như sau.

| Host | Path |
|---|---|
| `hcm.edu.vn`, subdomain `.hcm.edu.vn` | `linkPattern` |
| `vqa.moet.gov.vn` | `^/vi/news/[\w/-]+\.html$` |
| `doanthanhnien.vn` | `^/chi-tiet/[\w-]+-\d+$` |
| `dtn01.myportal.vn` | `^/tin-tuc/[\w-]+$` |
| `hochiminh.vn` | `^/[\w-]+/[\w-]+(?:\.html\|-\d+)$` |
| `hcdc.vn`, `www.hcdc.vn` | `^/[^/]+\.html$` |

`200` trả bytes ảnh JPEG/PNG/GIF/WebP/AVIF và HEAD bỏ body. Header `Cache-Control: public, max-age=180`, `X-Content-Type-Options: nosniff`, `X-Image-Source` và `X-Article-Source` chứa URL đã encodeURI, `Content-Type` dựa vào chữ ký tệp. `400` `Bài nguồn không hợp lệ`. `404` body rỗng và `Cache-Control: public, max-age=60` khi chưa có ảnh hợp lệ. Chủ yếu dùng `memo` cache HTML bài 180 giây, cache ảnh/thất bại 180 giây, dùng bản ảnh trước nếu đọc lại lỗi. Tối đa khoảng 40 mục và 24 MB dữ liệu ảnh, mỗi lượt tải ảnh tối đa 5.000.000 byte và 7 giây. Tìm ảnh theo khối `figure-img`, `qicontentdetail`, `entry-content`, lớp `cms-photo`, `og:image`, rồi ảnh xem trước YouTube. Loại logo, favicon, icon. Giữ host ảnh thuộc mạng giáo dục, các nhà xuất bản hoặc CDN danh sách `publishedImageAddress`. URL CDN Shieldix thêm `w=800&format=jpg`.

### 7. `GET /api/document`

`article: string` bắt buộc, host trường và `linkPattern`. `index` là chỉ số 0–7 của mảng `files`, tính bằng chuyển kiểu `Number` nên thiếu hoặc chuỗi rỗng thành 0. Chỉ tệp có path kết thúc `.pdf` được phục vụ. `200` PDF bytes, `Content-Type: application/pdf`, `Cache-Control: private, max-age=180`, `X-Content-Type-Options: nosniff`. Không dùng cache RAM route; đọc chi tiết rồi tải PDF, Worker dùng timeout 12 giây cho tải tệp.

`400` `Tài liệu không hợp lệ`. `404` `Không có tệp PDF này` nếu không có chỉ số hoặc sai định dạng. `502` `Nguồn tài liệu chưa phản hồi` nếu HTTP hoặc URL đích không hợp lệ, `Nguồn không trả về PDF` nếu đầu tệp khác `%PDF-`, hoặc lỗi chung khi đọc nguồn thất bại. Quy tắc URL tệp chấp nhận host trường, `filethpt.hcm.shieldix.app` và subdomain `.hcm.edu.vn` với `pdf/doc/docx/xls/xlsx` hoặc `/tai/` trên host trường.

### 8. `POST /api/questions`

`Origin` phải trùng origin URL nhận yêu cầu, `Content-Type` bắt đầu bằng `application/json` và `Sec-Fetch-Site` khác `cross-site`. JSON body tối đa 16384 byte. Mỗi trường chuẩn hóa bằng trim, trường kiểu khác string được coi là rỗng. Giới hạn tính theo UTF-16.

| Bắt buộc | Tùy chọn |
|---|---|
| `fullName` 120, `address` 250, `subject` 200, `content` 2500, `code` 4, `token` 36 | `email` 160, kiểm mẫu `^[^\s@]+@[^\s@]+\.[^\s@]+$`. `phone` 32, kiểm mẫu `^[0-9+(). -]{6,32}$`. |

`201 {id: string}` với id bằng token khi mã đúng, còn hạn và chưa được sử dụng để lưu câu hỏi. Worker chặn gửi lại bằng khóa duy nhất id. `400` lần lượt `Dữ liệu câu hỏi không hợp lệ.`, `Một số trường vượt quá độ dài cho phép.`, `Điền đầy đủ các trường bắt buộc.`, `Kiểm tra lại email hoặc số điện thoại.` hoặc `Mã bảo vệ sai, đã dùng hoặc đã hết hạn. Hãy đổi mã.`. `403` `Yêu cầu gửi câu hỏi không hợp lệ.`, `413` `Nội dung quá dài.`, `405` `Thao tác không hợp lệ` khi method sai, `503` `Kênh tiếp nhận của bản dựng chưa được cấu hình.` nếu thiếu DB. `502` cho lỗi ngoài các nhánh này. JSON no-store, không có `cached`.

### 9. `GET /api/questions/challenge`

Tham số chưa được đọc. `200 {token: string, prompt: string}`. Token là UUID ngẫu nhiên dài 36 ký tự, prompt dạng `<1–9> + <1–9> = ?`. Tạo bản ghi hết hạn sau 600 giây, đồng thời xóa thử thách đã hết hạn. JSON no-store, không có `cached`. `405`, `503` và `502` như API hỏi đáp. Bằng chứng che token, chỉ gọi POST thân rỗng để quan sát lỗi mà không tạo câu hỏi.

## 14 nguồn tin

Lượt tải HTML/RSS của Worker dùng Accept HTML/XML, tối đa 7,5 giây và 1.800.000 byte, đọc UTF-8. Tối đa ba yêu cầu HTTP qua redirect thủ công cùng host. Lọc trang yêu cầu xác minh. Ảnh dẫn nguồn giữ URL gốc hợp lệ. Bộ đọc Java chỉ gửi yêu cầu tải tới host có trong danh mục nguồn. Với `city:news`, Node còn thử tải trang chi tiết của tối đa sáu tin đầu để gắn ảnh dù bài thuộc subdomain giáo dục khác. Java tải chi tiết nếu host nằm trong danh mục nguồn hoặc là gdthuongxuyen.hcm.edu.vn hay gdphothong.hcm.edu.vn. Hai host bổ sung do Claude chốt tại [CODEX-M1-Q3](../questions/CODEX-M1-Q3.md), chỉ áp dụng cho link đã đọc từ city:news, phải đúng linkPattern và redirect cùng host.

| Khóa | Tên và URL | Loại, cách đọc và bộ lọc |
|---|---|---|
| `schoolNews` | Trường THPT Phan Văn Hớn · [RSS tin](https://thptphanvanhon.hcm.edu.vn/rsskhoitruong.aspx?kt=1) | RSS. Tối đa 45 mục đầu. Cùng host trường, `linkPattern`, tiêu đề ≥ 9 ký tự, bỏ nhãn xem/tải chung. Chuẩn hóa ngày AM/PM, giới hạn tóm tắt 22 từ. RSS này để ảnh `null`. |
| `schoolDocuments` | Trường THPT Phan Văn Hớn · [RSS văn bản](https://thptphanvanhon.hcm.edu.vn/rsskhoitruong.aspx?kt=2) | RSS. Cùng bộ đọc `schoolNews`. Nguồn rỗng vẫn được xem là tải thành công. |
| `city` | Sở GD&ĐT TP.HCM và các đơn vị trực thuộc · [trang chủ trường](https://thptphanvanhon.hcm.edu.vn/) | HTML. Mỗi tab xét 10 `p.listitem` đầu. Cần `linkPattern`, host `.hcm.edu.vn` khác trường. `news` lấy Tin tức + Thông báo, lọc giáo dục. `documents` lấy Văn bản có loại văn bản hoặc path `vbct/vbctmb`. `awareness` lấy tin, thông báo, văn bản có chủ đề phù hợp. `invitations` lấy thư mời phù hợp giáo dục. |
| `cityDocuments` | Sở GD&ĐT TP.HCM và các đơn vị trực thuộc · [bảng văn bản](https://thptphanvanhon.hcm.edu.vn/tinsogd/rss/vb) | HTML. Đọc bảng `tr`, link `vbct/vbctmb` trên mạng giáo dục TP.HCM, ngày cuối hàng, bỏ mầm non/nhà trẻ. |
| `ministry` | Cục Quản lý chất lượng · Bộ GD&ĐT · [RSS](https://vqa.moet.gov.vn/vi/news/rss/) | RSS. Giữ đường dẫn `/vi/news/` đúng host và tiêu đề phù hợp giáo dục. Ảnh từ mô tả. Ngày chuyển qua định dạng `vi-VN`; ngày RFC có năm hai chữ số sau định dạng nên bộ lọc ngày hiện trả rỗng. |
| `nguyenDu` | Trường THPT Nguyễn Du · [tin video](https://thptnguyendu.hcm.edu.vn/tin-video/c/62774) | HTML. `qi-cm-nb` và `qi-tlq-the`, link tiêu đề cùng host, prefix `/tin-video/` + `linkPattern`, ngày `time`, ảnh từ thẻ link hợp lệ. Tối đa 14. |
| `namSaiGon` | Trường TH, THCS và THPT Nam Sài Gòn · [tin video](https://thptnamsaigon.hcm.edu.vn/tin-video/c/71884/1) | HTML. Như Nguyễn Du với host Nam Sài Gòn. |
| `namSaiGonYouth` | Đoàn trường Nam Sài Gòn · [Đoàn trường](https://thptnamsaigon.hcm.edu.vn/doan-truong/c/100335) | HTML. Thẻ danh mục trường, prefix `/doan-truong/`, tối đa 14. |
| `youth` | Trung ương Đoàn TNCS Hồ Chí Minh · [chuyên mục](https://doanthanhnien.vn/danh-muc/chuyen-muc-938) | HTML. Giữ link đúng host `/chi-tiet/<slug>-<số>`. Tiêu đề ở heading hoặc thuộc tính/link, tối đa 235 ký tự, lọc thanh niên. Tìm ngày quanh link, ưu tiên bản ghi trùng có ảnh. Tối đa 12. |
| `youthCity` | Thành Đoàn TP.HCM · [phong trào](https://dtn01.myportal.vn/tin-tuc/chuyen-muc/phong-trao-chuong-trinh-3963) | HTML. Như `youth`, path `/tin-tuc/<slug>`, cho phép ảnh CDN `government.cdn.myaloha.com.vn`. |
| `schoolSafety` | Phòng Học sinh, sinh viên · Sở GD&ĐT TP.HCM · [trang chủ](https://hssv.hcm.edu.vn/) | HTML. Link cùng host theo `linkPattern`, tiêu đề ≥ 20 ký tự có chủ đề tuyên truyền. Tìm ngày trong 650 ký tự sau link, gộp theo mã bài, giữ ảnh/ngày cũ nếu thiếu. Tối đa 14. |
| `truongChinhLaw` | Trường THPT Trường Chinh · [năm học](https://thpttruongchinh.hcm.edu.vn/nam-hoc-2026-2027/c/100060) | HTML. Thẻ danh mục trường, prefix `/nam-hoc-2026-2027/`, tối đa 14. |
| `healthEducation` | Trung tâm Kiểm soát bệnh tật TP.HCM · [HIV/AIDS](https://hcdc.vn/category/van-de-suc-khoe/hivaids/) | HTML. `entry` / `entry__title`, đường dẫn một cấp `*.html` trên `hcdc.vn` hoặc `www.hcdc.vn`, ảnh ưu tiên `data-src`, ngày trong tin. Tối đa 12. |
| `culture` | Trang thông tin điện tử Hồ Chí Minh · [tin tức](https://hochiminh.vn/tin-tuc) | HTML. Bài cùng host, hai đoạn path và kết thúc `.html` hoặc `-<số>`, tiêu đề ≥ 20 ký tự, bỏ `Xem chi tiết`. Bỏ query, gộp theo URL, ảnh `data-original` hoặc `data-src` đã xác minh, ngày rỗng. Tối đa 15. |

`relevantEducation` khớp không phân biệt hoa thường với THPT, học sinh, phổ thông, tuyển sinh, tốt nghiệp, học đường, nhà giáo, giáo viên, thi cử, hướng nghiệp, Olympic, trường học, giáo dục trung học. `relevantYouth` dùng THPT, học sinh, học đường, đoàn trường, trường học, học bổng, tình nguyện trẻ, thanh niên, thanh thiếu niên, nhà giáo.

`awarenessTopic` chuẩn hóa NFC và chọn chủ đề khớp đầu tiên theo thứ tự **Ma túy, HIV/AIDS** → **An toàn giao thông** → **An toàn mạng** → **An toàn trường học** → **Phổ biến pháp luật**. Từ khóa cụ thể ở `awarenessTopic`. HCDC ngầm định chủ đề đầu, Trường Chinh ngầm định chủ đề cuối nếu tiêu đề không khớp từ khóa.

`officialDocumentFields` xét đầu tiêu đề không phân biệt hoa thường cho Công văn, Thông tư, Nghị định, Quyết định, Kế hoạch, Thông báo, Hướng dẫn, Chỉ thị, Nghị quyết. Số văn bản gồm 1–8 chữ số, năm `/YYYY` tùy chọn, sau đó `/` và 2–35 ký tự chữ hoặc dấu gạch ngang.

## 10 chuyên mục

Nguồn trong bảng theo thứ tự `updateFeeds`. Mọi danh mục bổ sung gộp theo đúng chuỗi `href`, ghi đè bằng trường của bài trường khi trùng, giữ ngày, ảnh và nguồn cũ nếu bản ghi đến sau để trống, mặc định tên nguồn là tên trường. Sắp xếp ngày mới trước theo `yyyyMMddHHmm`, dữ liệu không có định dạng này xuống cuối, đồng hạng giữ thứ tự gặp đầu tiên.

| Path | Khóa | Thứ tự nguồn | Lọc và gộp |
|---|---|---|---|
| `/tin-tuc-su-kien/c/99750` | `news` | `schoolNews`, `city:news`, `ministry` | Dùng bộ lọc từng nguồn rồi gộp tin trường. |
| `/van-ban/vbplus/99751/0/0/0`, `/van-ban/vbplus/0/0/0/0` | `documents` | `schoolDocuments`, `city:documents`, `cityDocuments` | Gộp và gắn loại, số văn bản cho cả tin trường. |
| `/tin-video/c/99752`, `/videocate` | `video` | `nguyenDu`, `namSaiGon` | Danh mục gộp tin trường. `/videocate` đi qua `/api/service` và trả tin nguồn ngoài. |
| `/hoat-dong-doan-the/c/99755` | `unions` | `namSaiGonYouth`, `youth`, `youthCity` | Dùng bộ lọc nguồn, gộp danh mục trường. |
| `/tuyen-truyen-hoc-duong` | `awareness` | `schoolSafety`, `truongChinhLaw`, `healthEducation`, `city:awareness`, `namSaiGonYouth` | Chỉ lấy bài có chủ đề, gồm chủ đề mặc định theo nguồn. Bỏ khâu đọc danh mục trường. |
| `/cong-tac-phap-che/c/99812` | `legal` | `truongChinhLaw`, `schoolSafety`, `city:awareness` | Tin bổ sung thuộc Phổ biến pháp luật. Gộp và gắn chủ đề còn thiếu cho tin trường. |
| `/phong-chong-ma-tuy-hiv-aids/c/99813` | `prevention` | `healthEducation`, `schoolSafety`, `city:awareness` | Tin bổ sung thuộc Ma túy, HIV/AIDS. Gộp và gắn chủ đề còn thiếu cho tin trường. |
| `/tuyen-sinh-lop-10/c/99766` | `admissions` | `schoolNews`, `city:news`, `ministry` | Tin bổ sung khớp `lớp\s*10`, `tuyển sinh.*THPT` hoặc `tuyển sinh.*phổ thông`. Gộp với danh mục trường. |
| `/thumoi` | `invitations` | `city:invitations` | Lọc liên quan giáo dục rồi gộp thư mời trường. |
| `/khong-gian-van-hoa-ho-chi-minh/c/99809` | `culture` | `culture` | Dùng bộ lọc liên kết/ảnh của nguồn rồi gộp tin trường. |
