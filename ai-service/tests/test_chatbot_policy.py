from app.chatbot_policy import relevant, terms

def test_literal_vietnamese_queries_keep_subject_words():
    assert terms('Phụ huynh xem điểm thế nào?') == terms('phu huynh xem diem the nao')
    assert relevant('Làm sao mượn sách thư viện?', 'Đăng ký mượn sách trong Thư viện, chờ thủ thư duyệt.')
    assert relevant('Làm sao đăng nhập vào website?', 'Đăng nhập tài khoản ở đâu? Mở Cổng nội bộ và nhập tài khoản, mật khẩu.')
    assert not relevant('Làm sao đăng nhập vào website?', 'Lịch học và thư viện của trường.')
    assert not relevant('Hướng dẫn nấu phở bò tại nhà', 'Phụ huynh đã xác minh liên kết có thể xem điểm.')
    assert not relevant('Học phí là bao nhiêu?', 'Học sinh xem lịch học và bài tập sau khi đăng nhập.')
    assert not relevant('Xin chào', 'Một nguồn bất kỳ.')
    assert not relevant('Mượn sách thư viện', 'Mượn sách tại thư viện.', distance=1.8)
