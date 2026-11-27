"""Original school content and artwork layouts for the standalone library."""
from html import escape

from library_backend import SCHOOL


def hero():
    slides = [
        ("Mỗi trang sách,<br>một chân trời mới.", "Không gian đọc của học sinh THPT",
         "Tìm cuốn sách tiếp theo, đọc trực tuyến và lưu lại hành trình đọc của bạn.", "Khám phá kho sách", "/sach-giao-khoa", "students"),
        ("Chủ động đọc.<br>Tự tin khám phá.", "Thư viện số " + SCHOOL,
         "Một cuốn sách hay có thể mở đầu cho một câu hỏi mới, một ý tưởng mới.", "Giới thiệu thư viện", "/gioi-thieu", "books"),
        ("Đọc hôm nay,<br>hiểu thêm ngày mai.", "Kết nối tri thức",
         "Theo dõi thông tin giáo dục, hoạt động học tập và tin tức dành cho bậc THPT.", "Xem tin giáo dục", "/danh-muc/tin-tuc-su-kien", "shelves"),
        ("Tập trung học tập,<br>nuôi dưỡng ý tưởng.", "Không gian tự học",
         "Khám phá sách giáo khoa và học liệu tham khảo, học theo nhịp riêng của bạn.", "Xem học liệu THPT", "/tai-lieu-thpt", "study"),
        ("Chậm lại một chút,<br>đọc sâu hơn mỗi ngày.", "Thói quen đọc bền lâu",
         "Chọn sách yêu thích, đánh dấu vị trí và quay lại hành trình đọc bất cứ khi nào.", "Bắt đầu đọc sách", "/tra-cuu-truc-tuyen", "window"),
    ]
    parts = []
    for i, (heading, tag, intro, label, target, photo) in enumerate(slides):
        parts.append('<article class="school-slide ' + ('active' if i == 0 else '') + ' slide-' + photo
                     + '" data-slide="' + str(i) + '" aria-hidden="' + ('false' if i == 0 else 'true')
                     + '"><div class="container"><div class="school-slide-copy"><p class="school-eyebrow">'
                     + escape(tag) + '</p><h1>' + heading + '</h1><p class="school-slide-intro">'
                     + escape(intro) + '</p><a class="school-hero-button" href="' + target + '">'
                     + label + '</a></div></div></article>')
    controls = ''.join('<button type="button" data-slide-to="' + str(i) + '" aria-label="Banner ' + str(i + 1)
                       + '" aria-pressed="' + ('true' if i == 0 else 'false') + '"></button>' for i in range(len(slides)))
    return ('<section class="slide school-slideshow" aria-label="Thông điệp thư viện">'
            + ''.join(parts) + '<div class="school-slide-controls"><button type="button" class="slide-step" data-slide-step="-1" aria-label="Banner trước">‹</button>'
            + controls + '<button type="button" class="slide-step" data-slide-step="1" aria-label="Banner sau">›</button>'
            '<button type="button" id="slide-pause" aria-pressed="false">Tạm dừng</button></div></section>')


def feature_card(title, href, icon, middle=False):
    if middle:
        visual = '<div class="library-icon center school-feature-photo"><img src="/school/reading-lights.jpg" alt="Ảnh cảnh kệ sách và không gian đọc"/><span class="feature-photo-caption">Không gian đọc và tự học</span></div>'
    else:
        visual = '<div class="library-icon school-feature-icon"><i class="' + icon + '" aria-hidden="true"></i><span>' + title + '</span></div>'
    return '<a class="library-link" href="' + href + '">' + visual + '<h2 class="library-title">' + title + '</h2></a>'


def featured():
    left = feature_card("Kho sách công khai", "/tra-cuu-truc-tuyen", "fa-solid fa-book-open")
    center = feature_card("Giới thiệu thư viện", "/gioi-thieu", "", True)
    right = feature_card("Sách giáo khoa và học liệu THPT", "/sach-giao-khoa", "fa-solid fa-graduation-cap")
    return ('<section class="featured school-featured"><div class="container"><h2 class="block-title">Đọc, kết nối và trưởng thành cùng thư viện</h2>'
            '<div class="row align-items-start"><div class="col-md-3 col-6 order-1">' + left
            + '</div><div class="col-md-6 col-12 order-3 order-md-2">' + center
            + '</div><div class="col-md-3 col-6 order-2 order-md-3">' + right + '</div></div></div></section>')


GUIDES = {
    "tra-cuu": ("Tìm sách theo cách của bạn", [
        ("Tìm sách giáo khoa lớp 10–12", "Chọn Sách giáo khoa 10–12 ở trang tra cứu hoặc Khám phá sách giáo khoa trên trang chủ. Chọn lớp, môn học hoặc nhập nhan đề; mở bìa để xem thông tin và bấm Đọc sách. Nội dung được nạp từng trang từ nguồn Nhà xuất bản Giáo dục Việt Nam."),
        ("Bắt đầu từ Tra cứu trực tuyến", "Chọn tìm theo nhan đề, tác giả, chủ đề hoặc mã sách. Nhập từ khóa rồi bấm Tìm kiếm."),
        ("Thu hẹp kết quả", "Bộ lọc danh mục hiển thị các cấp độ đọc mà nguồn sách đang có. Chọn một danh mục hoặc chuyển trang để xem thêm."),
        ("Xem thông tin trước khi đọc", "Trang chi tiết có mô tả, tác giả, người minh họa, số trang, giấy phép và liên kết nguồn. Hãy chọn nội dung phù hợp với mục đích đọc của bạn."),
    ]),
    "muon-doc": ("Mượn sách và đọc trực tuyến", [
        ("Tạo tài khoản thư viện", "Ở mục Thư viện số, chọn Tạo tài khoản. Tên đăng nhập có 3–32 ký tự không dấu và mật khẩu có ít nhất 12 ký tự."),
        ("Mượn và mở sách", "Từ trang chi tiết, bấm Mượn và đọc. Nếu chưa đăng nhập, hệ thống đưa bạn đến trang tài khoản và tiếp tục mở sách sau khi đăng nhập."),
        ("Giữ lại vị trí", "Chuyển trang bằng nút Trang trước, Trang sau hoặc bộ chọn trang. Khi có phiếu mượn đang hoạt động, hệ thống lưu trang đọc vào tài khoản."),
        ("Trả sách", "Vào Sách của tôi, chọn Trả sách. Phiếu mượn có thời hạn 14 ngày. Lịch sử vẫn lưu lại lượt mượn đã kết thúc."),
    ]),
    "nguon-trich-dan": ("Đọc có chọn lọc, sử dụng có trích dẫn", [
        ("Kiểm tra nguồn", "Ưu tiên tài liệu có tác giả và đơn vị phát hành rõ ràng. Với thông tin học tập, hãy đối chiếu ngày đăng và các thông báo của cơ quan giáo dục."),
        ("Ghi lại thông tin tài liệu", "Khi sử dụng ý tưởng hoặc hình ảnh, ghi tên tác giả, tên tài liệu, nguồn và đường dẫn. Với sách trong thư viện, kiểm tra giấy phép ở trang chi tiết."),
        ("Tôn trọng giấy phép mở", "Giấy phép được ghi riêng trên từng cuốn sách. Khi tái sử dụng, ghi công, dẫn giấy phép và nêu thay đổi nếu có. Với nhóm CC BY-NC và CC BY-NC-SA, việc sử dụng phải đáp ứng điều kiện phi thương mại của nguồn."),
        ("Hình thành thói quen tự học", "Đặt câu hỏi trước khi đọc, ghi chú những ý chính và viết lại điều đã hiểu bằng lời của mình."),
    ]),
    "tai-khoan": ("Tài khoản và khôi phục mật khẩu", [
        ("Đăng ký tài khoản của bạn", "Chọn Thư viện số → Tạo tài khoản. Tên đăng nhập cần 3–32 ký tự, gồm chữ không dấu, số hoặc các dấu gạch dưới, chấm, gạch ngang. Dùng mật khẩu dài 12–128 ký tự và không chia sẻ với người khác."),
        ("Lưu mã khôi phục ngay khi đăng ký", "Sau khi tạo tài khoản, chọn Tải mã về máy trong hộp Lưu mã khôi phục. Giữ tệp ở nơi riêng tư rồi bấm Tiếp tục. Mã này chỉ dùng được một lần và giúp bạn lấy lại tài khoản khi quên mật khẩu."),
        ("Đổi mật khẩu khi còn đăng nhập", "Vào Sách của tôi → Bảo mật tài khoản. Điền mật khẩu hiện tại và mật khẩu mới, sau đó bấm Đổi mật khẩu. Các phiên đăng nhập cũ sẽ kết thúc; phiên bạn đang sử dụng được tiếp tục."),
        ("Đặt lại khi quên mật khẩu", "Chọn Quên mật khẩu ở trang đăng nhập. Điền tên tài khoản, mã khôi phục đã lưu và mật khẩu mới rồi bấm Đặt lại mật khẩu. Sau khi thành công, đăng nhập lại và tạo mã dự phòng mới trong Bảo mật tài khoản."),
        ("Nếu không còn mã dự phòng", "Liên hệ người quản trị thư viện để được hỗ trợ xác minh tài khoản và cấp mã mới. Sau khi dùng máy chung, chọn Đăng xuất trong Sách của tôi để bảo vệ vị trí đọc và thông tin tài khoản."),
    ]),
    "tai-tai-lieu": ("Tải EPUB và đọc tài liệu PDF", [
        ("Đọc sách giáo khoa theo từng trang", "Trong mục Sách giáo khoa THPT, chọn lớp 10, 11 hoặc 12 rồi mở sách. Dùng Trang trước, Trang sau hoặc ô nhập số trang; nút cộng/trừ điều chỉnh độ phóng to. Vị trí được nhớ trên trình duyệt đang dùng, và nội dung chỉ được nạp khi bạn mở trang đó."),
        ("Chọn đúng loại tài liệu", "Sách tiếng Việt trong Tra cứu trực tuyến có trình đọc chữ và hình ngay trên website. Học liệu THPT là nhóm tài liệu tham khảo môn học của OpenStax bằng tiếng Anh; ngôn ngữ, tác giả và giấy phép được ghi trên trang chi tiết."),
        ("Tải sách tiếng Việt dưới dạng EPUB", "Mở trang chi tiết một cuốn sách rồi bấm Tải EPUB. Giữ trang mở trong lúc xuất hiện Đang chuẩn bị tệp EPUB. Khi hoàn tất, tệp được tải về máy; bạn có thể mở bằng ứng dụng hỗ trợ EPUB để đọc ngoại tuyến."),
        ("Đọc học liệu THPT ngay trên web", "Chọn Học liệu THPT ở trang tra cứu, chọn môn học hoặc nhập tên tài liệu. Mở một tài liệu rồi bấm Đọc tài liệu. Trình xem PDF cho phép chuyển trang, phóng to và tìm chữ theo các công cụ của trình duyệt."),
        ("Lưu PDF để học khi không có mạng", "Bấm Tải PDF ở trang chi tiết hoặc trang đọc. Một số giáo trình nhiều trang có dung lượng lớn, vì vậy hãy đợi quá trình tải hoàn tất. Nếu trình duyệt điện thoại mở ứng dụng PDF riêng, bạn vẫn có thể đọc tệp ở đó."),
        ("Giữ thông tin nguồn khi sử dụng", "Ghi lại tác giả, tên sách, đơn vị phát hành, liên kết và giấy phép. Tệp tải về vẫn chịu các điều kiện sử dụng ghi trên tài liệu. Khi nguồn đang gián đoạn, thử lại sau hoặc dùng liên kết Nguồn ở trang chi tiết."),
    ]),
}
FAQ = [
    ("Tôi có phải đăng nhập mới đọc được sách?", "Bạn có thể tra cứu, đọc SGK và sách mở ngay trên website. Với sách đọc GDL, đăng nhập và mượn sách để lưu vị trí cùng lịch sử trong tài khoản. SGK nhớ trang đọc trên trình duyệt đang sử dụng."),
    ("Sách trong thư viện lấy từ đâu?", "Sách giáo khoa tiếng Việt đến từ nguồn Nhà xuất bản Giáo dục Việt Nam; sách đọc mở rộng từ Global Digital Library; tài liệu tham khảo tiếng Anh từ OpenStax. Trang chi tiết ghi nguồn và điều kiện sử dụng tương ứng của từng tài liệu."),
    ("Lượt mượn kéo dài bao lâu?", "Mỗi phiếu mượn sách GDL kéo dài 14 ngày. Bạn có thể trả sớm ở Sách của tôi. Khi phiếu hết hạn, sách mở ở nguồn vẫn được sử dụng theo giấy phép. SGK được mở trực tiếp bằng nút Đọc sách."),
    ("Làm sao đọc tiếp đúng trang?", "Với sách GDL đang mượn, đăng nhập bằng cùng tài khoản rồi vào Sách của tôi và chọn Đọc tiếp. Với SGK, mở lại cuốn sách trên cùng trình duyệt để quay về vị trí được nhớ trên thiết bị đó."),
    ("Tin tức có tự cập nhật không?", "Thư viện kiểm tra các nguồn giáo dục THPT mỗi 10 phút khi máy chủ đang chạy. Trên trang, tin được kiểm tra lại khi quay lại thẻ trình duyệt. Mỗi bài có nguồn và liên kết gốc."),
    ("Nếu hình ảnh hoặc nguồn tin đang lỗi thì sao?", "Nội dung đã lưu vẫn hiển thị khi có thể. Với hình ảnh chưa tải được, bạn có thể thử lại hoặc mở tài liệu ở liên kết nguồn."),
    ("Tôi quên mật khẩu thì làm thế nào?", "Chọn Quên mật khẩu ở trang đăng nhập, nhập tên tài khoản và mã khôi phục đã lưu để đặt mật khẩu mới. Mỗi mã chỉ dùng một lần. Nếu mất mã, người quản trị có thể cấp lại sau khi xác minh tài khoản."),
    ("Học liệu THPT có phải sách giáo khoa tiếng Việt?", "Học liệu THPT hiện là các giáo trình tham khảo tiếng Anh của OpenStax. Bạn xem môn học, tên tài liệu gốc, tác giả và giấy phép ở trang chi tiết để chọn nội dung phù hợp."),
    ("Tại sao có trang sách không phát được âm thanh?", "Một số tệp âm thanh có thể bị thiếu ngay ở nguồn. Khi tải không thành công, trang hiển thị thông báo; bạn vẫn tiếp tục đọc chữ và xem hình. Những cuốn không có âm thanh sẽ không có trình phát."),
    ("Vị trí đọc PDF có được lưu như sách tiếng Việt không?", "Hiện tài khoản lưu trang của sách tiếng Việt khi có phiếu mượn đang hoạt động. Học liệu PDF dùng trình xem của trình duyệt; bạn nên ghi lại số trang hoặc lưu tệp về máy để đọc tiếp."),
]
RULES = [
    ("Sử dụng tài khoản của mình", "Giữ kín mật khẩu và đăng xuất sau khi đọc trên máy dùng chung."),
    ("Đọc và chia sẻ có trách nhiệm", "Sử dụng tài nguyên cho học tập, tự học và phát triển văn hóa đọc. Tôn trọng tác giả và người sử dụng khác."),
    ("Kiểm tra và ghi nguồn", "Ghi công tác giả, tên tài liệu, liên kết và giấy phép khi trích dẫn hoặc tái sử dụng nội dung."),
    ("Theo dõi lượt mượn", "Xem hạn phiếu trong Sách của tôi. Trả sách khi kết thúc để lịch sử đọc phản ánh đúng quá trình sử dụng."),
    ("Bảo vệ dữ liệu", "Không chia sẻ thông tin cá nhân nhạy cảm qua các liên kết bên ngoài. Kiểm tra địa chỉ trang trước khi đăng nhập."),
]


def visual_card(title, label, icon, href):
    return ('<a class="support-box" href="' + href + '"><div class="support-img school-support-visual"><i class="' + icon
            + '" aria-hidden="true"></i><span>' + label + '</span></div><h2 class="support-title">' + title
            + '</h2><span class="btn btn-primary btn-login btn-medium">Xem chi tiết</span></a>')


def guide_index():
    from library_guides import index
    return index()


def guide_article(key):
    from library_guides import article
    return article(key)


def about():
    rows = [
        ("Không gian đọc dành cho học sinh THPT",
         "Thư viện " + SCHOOL + " là nơi tìm đọc sách, khám phá ý tưởng và xây dựng thói quen tự học. Website kết nối kho sách mở với thông tin giáo dục phù hợp bậc trung học phổ thông.",
         "Tìm kiếm theo nhan đề hoặc tác giả, xem thông tin tài liệu và bắt đầu đọc trên máy tính hay điện thoại.", "/school/reading-lights.jpg"),
        ("Tự chủ trong hành trình đọc",
         "Tài khoản thư viện lưu các phiếu mượn, lịch sử và vị trí đọc. Bạn có thể đọc tiếp tài liệu đang mượn hoặc trả sách sau khi hoàn thành.",
         "Mục Hướng dẫn giải thích cách tra cứu, mượn sách, chuyển trang và sử dụng tài nguyên có trích dẫn.", "/school/study-table.jpg"),
        ("Kết nối với nguồn tri thức mở",
         "Thư viện kết nối sách giáo khoa tiếng Việt từ NXB Giáo dục Việt Nam, sách đọc từ Global Digital Library và học liệu tham khảo tiếng Anh từ OpenStax. Tin tức đến từ Cục Quản lý chất lượng, Bộ GD&ĐT và các cổng trường THPT.",
         "Thông tin tác giả, đơn vị đăng tin và liên kết gốc giúp bạn kiểm chứng nội dung trước khi sử dụng trong học tập.", "/school/reading-lights.jpg"),
    ]
    parts = []
    for index, (heading, p1, p2, image) in enumerate(rows):
        parts.append('<section class="row school-about-row align-items-center"><div class="col-md-6 school-about-copy '
                     + ('order-md-2' if index % 2 else '') + '"><h2>' + escape(heading) + '</h2><p>'
                     + escape(p1) + '</p><p>' + escape(p2) + '</p></div><div class="col-md-6 '
                     + ('order-md-1' if index % 2 else '') + '"><img src="' + image
                     + '" alt="Ảnh cảnh thư viện và bàn tự học" loading="lazy"/></div></section>')
    return ('<div class="intro-top school-intro-top"><h1 class="intro-heading">Giới thiệu thư viện</h1></div>'
            '<div class="container">' + ''.join(parts)
            + '<p class="small text-muted school-source-note">Nguồn sách · <a href="https://taphuan.nxbgd.vn/tap-huan" target="_blank" rel="noopener">NXB Giáo dục Việt Nam</a> · <a href="https://content.digitallibrary.io/api/" target="_blank" rel="noopener">Global Digital Library</a> · <a href="https://openstax.org/k12/" target="_blank" rel="noopener">OpenStax</a>. '
            'Ảnh cảnh trang trí từ Unsplash, không phải ảnh cơ sở vật chất của trường. <a href="/school/photo-sources.json" target="_blank" rel="noopener">Nguồn ảnh</a>.</p></div>')
