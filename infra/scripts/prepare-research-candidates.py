"""Create synthetic routing candidates for human review, never benchmark-ready data."""
import argparse
import csv
import hashlib
import json
from collections import Counter
from pathlib import Path

SCENARIOS = {
    'TUYEN_SINH': [
        'thời gian nhận hồ sơ tuyển sinh lớp 10', 'điều kiện đăng ký vào lớp 10',
        'cách nộp hồ sơ dự tuyển trực tuyến', 'giấy tờ cần có khi nhập học lớp 10',
        'cách xem chỉ tiêu tuyển sinh của trường', 'cách xem điểm chuẩn vào lớp 10',
        'cách điều chỉnh nguyện vọng dự tuyển', 'cách bổ sung giấy tờ tuyển sinh bị thiếu',
        'cách sửa thông tin trên hồ sơ dự tuyển', 'cách tra cứu kết quả tuyển sinh',
        'thời hạn xác nhận nhập học của học sinh mới', 'địa điểm tiếp nhận hồ sơ lớp 10',
        'cách liên hệ bộ phận tuyển sinh', 'lịch tư vấn tuyển sinh cho phụ huynh',
        'cách đăng ký tham quan trường trước khi dự tuyển', 'cách xin cấp lại biên nhận hồ sơ dự tuyển',
        'cách rút hồ sơ dự tuyển chưa nhập học', 'cách xác nhận trường đã nhận hồ sơ dự tuyển',
        'mẫu đơn đăng ký tuyển sinh lớp 10', 'thủ tục nhập học sau khi trúng tuyển',
        'cách cập nhật số điện thoại trong hồ sơ tuyển sinh', 'cách nộp giấy chứng nhận tốt nghiệp khi nhập học',
        'thông báo dành cho học sinh mới trúng tuyển', 'lịch gặp mặt học sinh lớp 10 mới',
        'cách xem kết quả xét tuyển bổ sung', 'thời gian tuyển sinh bổ sung lớp 10',
        'thông tin dành cho thí sinh chưa trúng tuyển', 'cách xác nhận nguyện vọng đã đăng ký',
        'cách nhận hướng dẫn nhập học qua email', 'cách hỏi lại tình trạng hồ sơ dự tuyển đang chờ',
    ],
    'GIAO_VU': [
        'thủ tục chuyển lớp trong trường', 'cách kiểm tra lớp đang theo học',
        'cách sửa họ tên bị sai trong hồ sơ học sinh', 'cách bổ sung ngày sinh trong hồ sơ học sinh',
        'cách xác minh liên kết phụ huynh với học sinh', 'cách thu hồi liên kết phụ huynh đã xác minh',
        'cách thay đổi thông tin người giám hộ trong hồ sơ', 'thủ tục chuyển đến từ trường khác',
        'thủ tục chuyển đi trường khác', 'cách cập nhật trạng thái bảo lưu học tập',
        'cách ghi nhận học sinh thôi học', 'cách ghi nhận học sinh đã tốt nghiệp',
        'cách tìm mã số học sinh', 'cách xin xác nhận thông tin lớp học hiện tại',
        'cách kiểm tra năm học trong hồ sơ cá nhân', 'cách đề nghị kiểm tra phân lớp bị nhầm',
        'cách bổ sung thông tin liên hệ học sinh', 'cách cập nhật địa chỉ thường trú trong hồ sơ',
        'cách sửa quan hệ người giám hộ với học sinh', 'cách kiểm tra yêu cầu liên kết con đang chờ',
        'cách giải quyết liên kết nhầm con', 'thủ tục học lại sau thời gian bảo lưu',
        'cách liên hệ cán bộ phụ trách hồ sơ học vụ', 'cách đề nghị điều chỉnh dữ liệu lớp cũ',
        'cách xác nhận học kỳ đang áp dụng', 'cách kiểm tra phân công giáo viên chủ nhiệm',
        'cách đối chiếu danh sách học sinh của lớp', 'cách đề nghị cập nhật hồ sơ sau chuyển lớp',
        'cách xác nhận việc ngừng theo dõi học sinh', 'cách bổ sung mã định danh vào hồ sơ học vụ',
    ],
    'CHUYEN_CAN': [
        'cách gửi đơn xin nghỉ học một buổi', 'cách gửi đơn xin đi học trễ',
        'cách xem tình trạng đơn xin nghỉ học', 'cách bổ sung tệp minh chứng cho đơn nghỉ',
        'cách hủy đơn xin nghỉ đang chờ duyệt', 'cách kiểm tra số buổi vắng đã ghi nhận',
        'cách đề nghị sửa điểm danh bị ghi nhầm vắng', 'cách đề nghị sửa trạng thái đi trễ bị nhầm',
        'cách phân biệt nghỉ có phép và không phép', 'cách xem chuyên cần theo khoảng ngày',
        'cách xem chuyên cần của con đã liên kết', 'cách xem lý do điều chỉnh điểm danh',
        'cách kiểm tra đơn nghỉ đã được phê duyệt', 'cách báo việc đến lớp sau khi bị ghi vắng',
        'cách xin nghỉ nhiều buổi liên tiếp', 'cách chọn buổi sáng hoặc chiều khi xin nghỉ',
        'cách bổ sung lý do cho đơn xin đi trễ', 'cách hỏi lý do đơn nghỉ bị từ chối',
        'cách kiểm tra chuyên cần sau khi chuyển lớp', 'cách liên hệ giám thị về số buổi vắng',
        'cách báo lỗi thống kê đi trễ trong tháng', 'cách xác nhận buổi học chưa được điểm danh',
        'cách đề nghị kiểm tra trạng thái có mặt bị thiếu', 'cách tra lịch sử chỉnh sửa chuyên cần',
        'cách xin xác nhận kết quả điểm danh trong tuần', 'cách kiểm tra đơn đi trễ đã cập nhật vào buổi học',
        'cách xem tình trạng khóa sổ điểm danh', 'cách gửi giải trình buổi vắng chưa có phép',
        'cách kiểm tra chuyên cần trong ngày hôm nay', 'cách báo nhầm ngày trên đơn xin nghỉ',
    ],
    'CHUYEN_MON': [
        'cách xem điểm đã công bố của học kỳ', 'cách đề nghị kiểm tra điểm kiểm tra bị nhập nhầm',
        'cách xem điểm môn Toán của học sinh', 'cách xem điểm của con đã được xác minh',
        'cách xem thời hạn nộp bài tập', 'cách nộp bài làm có tệp đính kèm',
        'cách sửa bài tập đã nộp trước hạn', 'cách xem nhận xét chấm bài của giáo viên',
        'cách tham gia phòng Quiz bằng mã PIN', 'cách quay lại phòng Quiz sau khi tải lại trang',
        'cách xem lịch học theo tuần', 'cách xem giáo án được phép tải',
        'cách xem lịch kiểm tra của lớp', 'cách xem môn học trong học kỳ hiện tại',
        'cách xem thông báo bài tập bị hủy', 'cách hỏi giáo viên về câu trả lời Quiz',
        'cách xem điểm thường xuyên và giữa kỳ', 'cách xem tiến độ công bố điểm môn học',
        'cách tra sổ nhận xét học tập', 'cách xem hướng dẫn tự luyện môn học',
        'cách kiểm tra tệp bài nộp đã tải lên thành công', 'cách xem kết quả bài tập đã chấm',
        'cách tìm bài tập theo lớp và môn', 'cách xem lịch báo giảng của giáo viên',
        'cách kiểm tra hạn trả lời câu hỏi Quiz', 'cách xem lịch coi thi được phân công',
        'cách theo dõi đề xuất sửa điểm đang chờ duyệt', 'cách báo lỗi không mở được bài tập của lớp',
        'cách xem thang điểm của bài kiểm tra', 'cách xem các môn còn thiếu điểm công bố',
    ],
    'THU_VIEN': [
        'cách tìm sách theo tên trong thư viện', 'cách lọc tài liệu theo danh mục',
        'cách tải tài liệu thư viện đã được công bố', 'cách gửi yêu cầu mượn sách giấy',
        'cách kiểm tra yêu cầu mượn sách đang chờ', 'cách hủy yêu cầu mượn sách chưa nhận',
        'cách xem hạn trả sách đã mượn', 'cách xác nhận việc trả sách cho thư viện',
        'cách liên hệ thủ thư khi làm mất sách', 'cách hỏi thủ thư về tài liệu đã hết hiệu lực',
        'cách xem phiên bản mới của tài liệu thư viện', 'cách đề nghị bổ sung đầu sách mới',
        'cách báo liên kết tải tài liệu bị lỗi', 'cách tìm nội quy thư viện đã công bố',
        'cách xem tài liệu chỉ dành cho lớp của mình', 'cách xem tài liệu giới hạn cho giáo viên',
        'cách hỏi lý do phiếu mượn bị từ chối', 'cách kiểm tra sách đã được duyệt cho mượn',
        'cách hỏi lịch nhận sách sau khi được duyệt', 'cách báo nhầm tài liệu trong phiếu mượn',
        'cách tìm sách điện tử theo từ khóa', 'cách tìm tài liệu hướng dẫn của thư viện',
        'cách kiểm tra trạng thái sách đang mượn', 'cách xem lịch sử mượn và trả của bản thân',
        'cách đề nghị thủ thư kiểm tra hạn trả bị nhầm', 'cách hỏi về tài liệu đã bị thu hồi',
        'cách đăng ký mượn sách tham khảo môn học', 'cách báo tệp sách điện tử không đọc được',
        'cách kiểm tra quyền đọc tài liệu được chia sẻ', 'cách tìm biểu mẫu đăng ký mượn sách',
    ],
    'VAN_PHONG': [
        'cách xin cấp bản sao học bạ', 'cách xin giấy xác nhận đang học tại trường',
        'cách xin cấp bản sao giấy chứng nhận tốt nghiệp', 'cách nộp hồ sơ một cửa trực tuyến',
        'cách tra tiến độ hồ sơ bằng mã biên nhận', 'cách đính kèm giấy tờ vào hồ sơ một cửa',
        'cách bổ sung hồ sơ hành chính còn thiếu', 'cách nhận phản hồi từ cán bộ tiếp nhận',
        'cách liên hệ văn phòng để nhận giấy tờ', 'cách báo mất mã biên nhận hồ sơ hành chính',
        'cách xin xác nhận đã nộp hồ sơ giấy', 'cách hỏi thời gian trả kết quả hồ sơ',
        'cách sửa số điện thoại của hồ sơ một cửa đã nộp', 'cách hỏi lý do hồ sơ hành chính bị từ chối',
        'cách gửi góp ý về thủ tục tiếp nhận hồ sơ', 'cách gửi phản ánh qua cổng một cửa',
        'cách kiểm tra cán bộ đang phụ trách hồ sơ', 'cách xin mẫu giấy giới thiệu của trường',
        'cách nhận giấy chứng nhận sau khi hồ sơ được duyệt', 'cách hỏi giờ tiếp nhận giấy tờ hành chính',
        'cách đăng ký nhận bản sao giấy tờ đã lưu', 'cách xác nhận thông tin trên giấy chứng nhận',
        'cách đề nghị sửa lỗi trên giấy xác nhận đã cấp', 'cách nhận lại giấy tờ đã nộp cho văn phòng',
        'cách hỏi hồ sơ đã hoàn thành nhưng chưa nhận kết quả', 'cách nộp đơn đề nghị cấp lại giấy tờ',
        'cách xem ghi chú của văn phòng trên hồ sơ', 'cách hỏi quy cách tệp đính kèm hồ sơ hành chính',
        'cách gửi đơn xin giấy xác nhận phục vụ thủ tục gia đình', 'cách liên hệ cán bộ tiếp nhận hồ sơ trực tuyến',
    ],
    'BAN_GIAM_HIEU': [
        'cách đăng ký lịch gặp ban giám hiệu', 'cách gửi đề xuất cải thiện môi trường học tập',
        'cách gửi kiến nghị về hoạt động chung của trường', 'cách hỏi lịch tiếp công dân của ban giám hiệu',
        'cách phản ánh vấn đề cần lãnh đạo nhà trường giải quyết', 'cách gửi đề xuất hợp tác với nhà trường',
        'cách gửi ý kiến về kế hoạch năm học toàn trường', 'cách đề nghị xem xét hoạt động ngoại khóa toàn trường',
        'cách gửi kiến nghị về cơ sở vật chất chung', 'cách đăng ký trao đổi với hiệu trưởng',
        'cách hỏi thẩm quyền phê duyệt thông báo toàn trường', 'cách đề xuất tổ chức sự kiện cấp trường',
        'cách gửi ý kiến về công tác phối hợp gia đình nhà trường', 'cách đề nghị lãnh đạo xem xét kiến nghị tập thể',
        'cách gửi ý kiến về định hướng phát triển nhà trường', 'cách hỏi đầu mối làm việc với lãnh đạo trường',
        'cách gửi đề xuất chương trình hỗ trợ học sinh toàn trường', 'cách kiến nghị cải thiện an toàn khuôn viên trường',
        'cách đề nghị lãnh đạo giải thích quyết định chung của trường', 'cách gửi đề xuất khen thưởng cấp trường',
        'cách hỏi quy trình lãnh đạo duyệt kế hoạch Đoàn trường', 'cách đề nghị điều chỉnh kế hoạch hoạt động cấp trường',
        'cách gửi lời mời ban giám hiệu tham dự hoạt động', 'cách kiến nghị nâng cao chất lượng dịch vụ nhà trường',
        'cách hỏi kết quả xem xét kiến nghị gửi ban giám hiệu', 'cách đề nghị cuộc họp giữa lãnh đạo và đại diện phụ huynh',
        'cách gửi đề xuất bảo vệ tài sản chung của trường', 'cách xin ý kiến lãnh đạo về hoạt động liên trường',
        'cách gửi báo cáo vấn đề phối hợp giữa các bộ phận', 'cách đề nghị ban giám hiệu xét duyệt bảng vàng danh hiệu',
    ],
    'TAI_KHOAN': [
        'cách đặt lại mật khẩu đã quên', 'cách đổi mật khẩu tài khoản hiện tại',
        'cách kích hoạt tài khoản qua email', 'cách xử lý liên kết xác thực email đã hết hạn',
        'cách đăng xuất khỏi tài khoản trên máy dùng chung', 'cách báo không nhận được email đặt lại mật khẩu',
        'cách xử lý tài khoản bị khóa sau nhiều lần đăng nhập sai', 'cách sửa email của tài khoản đăng nhập',
        'cách cập nhật họ tên hiển thị của tài khoản', 'cách đăng ký tài khoản phụ huynh mới',
        'cách xử lý thông báo sai tên đăng nhập hoặc mật khẩu', 'cách xác định tên đăng nhập đã đăng ký',
        'cách đổi mật khẩu tạm do quản trị viên cấp', 'cách báo tài khoản bị vô hiệu hóa nhầm',
        'cách xử lý phiên đăng nhập hết hạn', 'cách báo nghi ngờ tài khoản bị người khác sử dụng',
        'cách kiểm tra trạng thái xác thực tài khoản', 'cách đăng nhập bằng email đã đăng ký',
        'cách xử lý mã đặt lại mật khẩu đã dùng rồi', 'cách báo không lưu được thông tin hồ sơ tài khoản',
        'cách liên hệ quản trị khi mất quyền truy cập tài khoản', 'cách đăng nhập lại sau khi được cấp quyền mới',
        'cách đổi mật khẩu khi đang đăng nhập', 'cách xác nhận tài khoản đã được kích hoạt thành công',
        'cách báo lỗi không mở được trang đăng nhập', 'cách kiểm tra quyền truy cập đã được gán cho tài khoản',
        'cách xử lý đăng nhập xong bị yêu cầu đổi mật khẩu', 'cách báo email tài khoản đã được dùng trước đó',
        'cách khôi phục đăng nhập khi quên thông tin tài khoản', 'cách báo tài khoản mới vẫn chờ xác thực',
    ],
}
OOD = [
    'nấu món canh chua cho bữa tối', 'chọn tuyến xe buýt đi du lịch cuối tuần',
    'tìm lịch chiếu phim ngoài rạp', 'sửa máy giặt không thoát nước',
    'chăm sóc cây cảnh trong ban công', 'tìm công thức làm bánh sinh nhật',
    'đặt phòng khách sạn cho chuyến nghỉ hè', 'tra kết quả bóng đá quốc tế',
    'chọn món quà kỷ niệm cho gia đình', 'đổi vé máy bay của hãng hàng không',
    'sửa lỗi điện thoại không bắt được wifi tại nhà', 'tìm đường đến một cửa hàng sửa xe',
    'soạn lời chúc sinh nhật cho người bạn', 'tìm bản nhạc để tập đàn guitar',
    'mua vé hòa nhạc cuối tuần', 'đặt giao hàng thực phẩm tại nhà',
    'tìm cách giặt vết bẩn trên áo khoác', 'tìm địa điểm cắm trại cho gia đình',
    'đăng ký thẻ thành viên thư viện thành phố', 'tra cứu hồ sơ hành chính tại phường',
    'đăng nhập tài khoản mạng xã hội cá nhân', 'xem lịch học của một trung tâm ngoại ngữ ngoài trường',
    'tra tuyển sinh của một trường đại học khác', 'mượn sách từ nhà sách tư nhân',
]
FORMS = [
    'Cho tôi hỏi về {topic}.', 'Tôi cần hướng dẫn về {topic}.',
    'Ai có thể hỗ trợ tôi về {topic}?', 'Tôi chưa rõ {topic}, nhờ hỗ trợ.',
    'Tôi muốn biết {topic} thì liên hệ bộ phận nào?',
]


def write_json(path, value):
    payload = json.dumps(value, ensure_ascii=False, indent=2).encode('utf-8')
    path.write_bytes(payload)
    return hashlib.sha256(payload).hexdigest()


def prepare(output):
    assert len(SCENARIOS) == 8 and all(len(v) == 30 for v in SCENARIOS.values())
    labeled, ood = [], []
    for label, topics in {**SCENARIOS, 'OOD': OOD}.items():
        for group, topic in enumerate(topics, 1):
            for variant, form in enumerate(FORMS, 1):
                row = {'id': f'{label.lower()}-{group:02}-{variant}', 'groupId': f'{label.lower()}-{group:02}',
                       'text': form.format(topic=topic), 'label': label, 'reviewed': False,
                       'author': 'codex-generated-draft', 'reviewer': None}
                (ood if label == 'OOD' else labeled).append(row)
    all_rows = labeled + ood
    assert len(labeled) == 1200 and len(ood) == 120
    assert len({row['text'].casefold() for row in all_rows}) == 1320
    assert len({row['id'] for row in all_rows}) == 1320
    assert Counter(row['label'] for row in labeled) == Counter({label: 150 for label in SCENARIOS})
    output.mkdir(parents=True, exist_ok=False)
    manifest = {'status': 'DRAFT_REQUIRES_INDEPENDENT_REVIEW', 'reviewedSamples': 0,
                'counts': {'labeled': len(labeled), 'ood': len(ood)},
                'labeledSha256': write_json(output / 'labeled-draft.json', labeled),
                'oodSha256': write_json(output / 'ood-draft.json', ood),
                'warning': 'Synthetic candidates use shared paraphrase templates. Review labels, replace repetitive wording and inspect group isolation before any experiment. Not a measured benchmark.'}
    write_json(output / 'manifest.json', manifest)
    with (output / 'review-sheet.csv').open('w', newline='', encoding='utf-8-sig') as stream:
        writer = csv.DictWriter(stream, fieldnames=['id', 'groupId', 'label', 'text', 'decision', 'reviewer', 'reviewedAt', 'notes'])
        writer.writeheader()
        writer.writerows({**{k: row[k] for k in ('id', 'groupId', 'label', 'text')}, 'decision': '', 'reviewer': '', 'reviewedAt': '', 'notes': ''} for row in all_rows)
    print('Created 1200 labeled + 120 OOD synthetic candidates; reviewed=0. Not accepted for training or benchmark.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, required=True)
    prepare(parser.parse_args().output)
