import json
from pathlib import Path
from html import escape
root=Path('evidence/final-comparison-2026-11-24')
def read(name):return json.loads((root/name).read_text('utf8'))
comparison=read('comparison.json')
edges=read('edge-checks.json')
covers=read('covers.json')
media=read('media-cache.json')
links=read('link-checks.json')
accounts=read('account-checks.json')
source=json.loads(Path('evidence/full-api-2026-11-24/source-checks.json').read_text('utf8'))
blue=json.loads(Path('evidence/blue-library-2026-11-24/checks.json').read_text('utf8'))
new_reader=json.loads(Path('evidence/full-api-2026-11-24/browser-checks.json').read_text('utf8'))
assert len(comparison['records'])==28
assert all(record.get('status')==200 and not record.get('error') for record in comparison['records'])
assert all(test['status']=='passed' for test in edges['checks']+blue['results'])
assert not links['failures'] and not links['oldNames']
assert covers['valid']==190
assert media['cached']==media['checked'] and not media['failed']
names={
 'trang-chu':'Trang chủ','tra-cuu':'Tra cứu sách','chi-tiet':'Chi tiết sách','tin-tuc':'Tin tức',
 'hoat-dong':'Hoạt động thư viện','huong-dan':'Hướng dẫn','noi-quy':'Nội quy',
 'hoi-dap':'Câu hỏi thường gặp','gioi-thieu':'Giới thiệu','dang-nhap':'Đăng nhập',
 'trang-chu-mobile':'Trang chủ trên điện thoại','tra-cuu-mobile':'Tra cứu trên điện thoại',
 'huong-dan-mobile':'Hướng dẫn trên điện thoại','dang-nhap-mobile':'Đăng nhập trên điện thoại',
}
lookup={(r['side'],r['name']):r for r in comparison['records']}
pairs=[]
for key,title in names.items():
 old,new=lookup['goc',key],lookup['ban-dung',key]
 op,np='goc-'+key+'.jpg','ban-dung-'+key+'.jpg'
 assert (root/op).is_file() and (root/np).is_file()
 local='http://127.0.0.1:5180'+new['path']
 pairs.append(f"""<details class="pair"><summary>{escape(title)}<span>{old['width']} px</span></summary>
 <p class="pair-links"><a href="{escape(old['base']+old['path'],quote=True)}" target="_blank" rel="noopener">Mở trang gốc</a><a href="{escape(local,quote=True)}" target="_blank" rel="noopener">Mở bản thư viện</a></p>
 <div class="images"><figure><figcaption>Trang gốc</figcaption><a href="{op}"><img src="{op}" alt="Trang gốc, {escape(title)}" loading="lazy"></a></figure>
 <figure><figcaption>Bản thư viện Phan Văn Hớn</figcaption><a href="{np}"><img src="{np}" alt="Bản thư viện, {escape(title)}" loading="lazy"></a></figure></div></details>""")
tests=''.join('<li>'+escape(item['name'])+'</li>' for item in blue['results']+edges['checks'])
record_summary={
 'comparisonPairs':len(names),'internalLinks':links['routes'],'bookCovers':190,
 'readerRecords':source['readers'],'pages':source['pages'],
 'mediaFilesCached':media['cached'],'browserGroups':len(blue['results'])+len(edges['checks']),
 'sourceIntegrationChecks':len(new_reader['check']),
 'javascriptErrors':sum(len(r.get('jsErrors',[])) for r in comparison['records'] if r['side']=='ban-dung')+len(edges['errors'])+len(blue['errors']),
 'accountChecks':accounts,
}
(root/'summary.json').write_text(json.dumps(record_summary,ensure_ascii=False,indent=2),encoding='utf8')
report=f"""<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Đối chiếu thư viện THPT Phan Văn Hớn</title>
<style>
:root{{color:#18324b;background:#edf4fa;font:16px/1.65 system-ui,sans-serif}}body{{max-width:1280px;margin:auto;padding:clamp(14px,3vw,32px)}}h1,h2{{line-height:1.2;color:#094e8b}}h1{{font-size:clamp(26px,4vw,40px);max-width:850px}}header,section{{background:white;border:1px solid #cbdde9;border-radius:14px;padding:clamp(16px,3vw,28px);margin-bottom:20px}}a{{color:#075e9f;text-underline-offset:3px}}p{{margin:12px 0}}.intro{{font-size:18px;max-width:950px}}.counts{{display:flex;flex-wrap:wrap;gap:12px;margin:20px 0}}.counts p{{border:1px solid #cddfeb;border-radius:9px;padding:9px 16px;background:#f4f9fd;margin:0}}.counts strong{{color:#085b99}}.pair{{border:1px solid #cfdfea;border-radius:10px;margin-bottom:12px;overflow:hidden}}summary{{cursor:pointer;padding:15px 18px;font-weight:700;background:#f3f8fc;color:#104f80}}summary span{{float:right;font-size:13px;font-weight:500;color:#536f85}}.pair-links{{display:flex;flex-wrap:wrap;gap:20px;padding:0 18px}}.images{{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;padding:0 16px 18px}}figure{{margin:0;min-width:0}}figcaption{{font-size:14px;color:#355b75;margin:8px 0}}img{{display:block;width:100%;height:auto;border:1px solid #d4e2ed;border-radius:7px}}.images img{{max-height:700px;object-fit:contain;object-position:top;background:#e9f2f8}}li{{padding:3px 0}}.hero{{max-width:950px}}.note{{color:#4b657c;font-size:14px}}@media(max-width:700px){{.images{{grid-template-columns:1fr}}summary span{{float:none;margin-left:8px}}}}
</style>
<header><p>Kiểm tra ngày 24/11/2026</p><h1>Thư viện Trường THPT Phan Văn Hớn</h1>
<p class="intro">Đã đối chiếu trực tiếp các khối bố cục, menu và kiểu trang với thư viện mẫu, theo bản thiết kế xanh dương và nhận diện Phan Văn Hớn đã chọn.</p>
<p><a href="http://127.0.0.1:5180/">Mở thư viện</a> · <a href="http://127.0.0.1:5180/tra-cuu-truc-tuyen">Tra cứu sách</a> · <a href="https://th-truongdinh-donghungthuan.hcm.dlib.vn/" target="_blank" rel="noopener">Thư viện gốc</a></p>
<div class="counts"><p><strong>{len(names)}</strong> cặp ảnh</p><p><strong>{links['routes']}</strong> đường dẫn nội bộ</p><p><strong>190</strong> sách và bìa</p><p><strong>{source['pages']:,}</strong> trang đọc</p></div>
<a href="ban-dung-trang-chu.jpg"><img class="hero" src="ban-dung-trang-chu-viewport.jpg" alt="Thư viện Phan Văn Hớn sau kiểm tra"></a>
</header>
<section><h2>Các điểm đã sửa trong lượt này</h2><ul>
<li>Hoàn thiện metadata trên thẻ sách và bỏ dòng tồn kho sách giấy còn sót. Đưa phân trang xuống sau danh sách sách.</li>
<li>Thêm liên kết trang trước, trang sau và trang cuối. Bộ lọc giữ được khi chuyển trang và quay lại từ chi tiết sách. Danh mục đang chọn được làm nổi bật.</li>
<li>Lưu ảnh bìa, hình minh họa và âm thanh đã lấy được từ nguồn vào bộ nhớ đệm. Đã lưu thành công {media['cached']} tệp bìa và ảnh tin chính, đồng thời thử đọc lại bìa khi nguồn tạm mất kết nối.</li>
<li>Hỗ trợ yêu cầu từng phần của tệp âm thanh. Phiếu đã trả hoặc hết hạn được chặn cập nhật vị trí đọc.</li>
<li>Tăng độ tương phản liên kết chân trang và thống nhất tiêu đề thống kê với tông xanh dương.</li>
</ul></section>
<section><h2>Đối chiếu từng kiểu trang</h2><p>Bộ ảnh gồm 10 cặp trên máy tính và 4 cặp trên điện thoại. Nhấp một mục để xem hai ảnh, hoặc mở từng ảnh ở kích thước đầy đủ.</p>{''.join(pairs)}</section>
<section><h2>Các luồng đã kiểm tra</h2><ul>{tests}</ul>
<p>Đã gọi lại endpoint nội dung của cả 190 cuốn, kiểm 190 đường dẫn bìa và thử trực tiếp tìm kiếm API. Kiểm tra bằng hai tài khoản xác nhận phiếu thuộc đúng tài khoản, mượn đồng thời giữ một phiếu đang hoạt động, đăng nhập lại còn vị trí đọc, trả sách có lịch sử và phiếu hết hạn được xử lý.</p>
<p>Đợt bổ sung đã kiểm cấu trúc EPUB của cả 190 cuốn; 89 tệp âm thanh giải mã được và trình phát đã chạy tiến thời gian. Sáu tệp khác hiện bị thiếu ở nguồn, giao diện có thông báo khi mở. Âm thanh qua loa vật lý chưa được nghe kiểm tra. <a href="../completion-2026-11-24/">Xem đợt kiểm tra và tính năng mới</a>.</p>
<p>Các nguồn tin được kiểm lại mỗi 10 phút khi máy chủ chạy. Trang tự kiểm tra tin sau ba phút và khi quay lại thẻ. Danh mục sách được kiểm lại mỗi 20 phút. Nội dung phiên bản mới được tải khi mở sách.</p>
<p><a href="summary.json">Tổng hợp kết quả</a> · <a href="comparison.json">Dữ liệu đối chiếu</a> · <a href="link-checks.json">Kết quả đường dẫn</a> · <a href="covers.json">Kết quả bìa sách</a> · <a href="edge-checks.json">Kiểm tra điều hướng</a> · <a href="account-checks.json">Kiểm tra tài khoản</a> · <a href="media-checks.json">Kiểm tra tệp ảnh và âm thanh</a></p>
</section>
<section><h2>Thông tin để duyệt</h2><p>Đây là bản thư viện riêng, chờ người dùng duyệt trước khi gộp. Địa chỉ đã đối chiếu cổng Sở GD&amp;ĐT, liên hệ dẫn đến cổng trường chính. Không thêm số điện thoại và email chưa được công bố. Hình trang trí là hình minh họa được tạo cho bản thiết kế. Tin của đơn vị khác luôn kèm tên nguồn và liên kết bài gốc.</p></section></html>"""
(root/'index.html').write_text(report,encoding='utf8')
print(json.dumps(record_summary,ensure_ascii=False))
