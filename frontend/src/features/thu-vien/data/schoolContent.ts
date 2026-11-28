/**
 * Nội dung tĩnh của trường THPT Phan Văn Hớn (chuyển từ school_content.py và library_guides.py).
 * Giữ nguyên nội dung tiếng Việt gốc; mọi đường dẫn nội bộ trỏ vào /thu-vien-moi/* và cổng trường.
 */

import { libraryPath } from '../constants';

export const SCHOOL_DISPLAY_NAME = 'Trường THPT Phan Văn Hớn';

export interface AboutRow {
  heading: string;
  p1: string;
  p2: string;
  image: string;
}

export const ABOUT_ROWS: AboutRow[] = [
  {
    heading: 'Không gian đọc dành cho học sinh THPT',
    p1: `Thư viện ${SCHOOL_DISPLAY_NAME} là nơi tìm đọc sách, khám phá ý tưởng và xây dựng thói quen tự học. Website kết nối kho sách mở với thông tin giáo dục phù hợp bậc trung học phổ thông.`,
    p2: 'Tìm kiếm theo nhan đề hoặc tác giả, xem thông tin tài liệu và bắt đầu đọc trên máy tính hay điện thoại.',
    image: '/thu-vien/reading-lights.jpg',
  },
  {
    heading: 'Tự chủ trong hành trình đọc',
    p1: 'Tài khoản trường kết nối với thư viện để lưu phiếu mượn, lịch sử và vị trí đọc. Bạn có thể đọc tiếp tài liệu đang mượn hoặc trả sách sau khi hoàn thành.',
    p2: 'Mục Hướng dẫn giải thích cách tra cứu, mượn sách, chuyển trang và sử dụng tài nguyên có trích dẫn.',
    image: '/thu-vien/study-table.jpg',
  },
  {
    heading: 'Kết nối với nguồn tri thức mở',
    p1: 'Thư viện kết nối sách giáo khoa tiếng Việt từ NXB Giáo dục Việt Nam, sách đọc từ Global Digital Library và học liệu tham khảo tiếng Anh từ OpenStax. Tin tức đến từ Cục Quản lý chất lượng, Bộ GD&ĐT và các cổng trường THPT.',
    p2: 'Thông tin tác giả, đơn vị đăng tin và liên kết gốc giúp bạn kiểm chứng nội dung trước khi sử dụng trong học tập.',
    image: '/thu-vien/reading-lights.jpg',
  },
];

export type GuideTone = 'blue' | 'violet' | 'teal' | 'amber' | 'rose' | 'navy';
export type GuideIconName =
  | 'search'
  | 'book'
  | 'download'
  | 'shield'
  | 'quote'
  | 'clipboard'
  | 'comments';

export interface GuideTopic {
  key: string;
  shortTitle: string;
  description: string;
  icon: GuideIconName;
  tone: GuideTone;
  actionPath: string;
  actionLabel: string;
  image: string;
}

export const GUIDE_TOPICS: GuideTopic[] = [
  {
    key: 'tra-cuu',
    shortTitle: 'Tìm sách & sách giáo khoa',
    description: 'Chọn sách giáo khoa theo lớp, môn học; tra cứu sách theo tên và tác giả.',
    icon: 'search',
    tone: 'blue',
    actionPath: libraryPath('sach-giao-khoa'),
    actionLabel: 'Tra cứu sách giáo khoa',
    image: 'search',
  },
  {
    key: 'muon-doc',
    shortTitle: 'Mượn, đọc và trả sách',
    description: 'Mở sách, chuyển trang, lưu vị trí và quản lý hành trình đọc.',
    icon: 'book',
    tone: 'violet',
    actionPath: libraryPath('sach/17727'),
    actionLabel: 'Thử mở một cuốn sách',
    image: 'reader',
  },
  {
    key: 'tai-tai-lieu',
    shortTitle: 'EPUB và học liệu PDF',
    description: 'Đọc học liệu theo môn học hoặc tải tệp để đọc ngoại tuyến.',
    icon: 'download',
    tone: 'teal',
    actionPath: libraryPath('tai-lieu-thpt'),
    actionLabel: 'Khám phá học liệu',
    image: 'pdf',
  },
  {
    key: 'tai-khoan',
    shortTitle: 'Tài khoản và mật khẩu',
    description: 'Đăng nhập bằng tài khoản trường, bảo mật và khôi phục mật khẩu.',
    icon: 'shield',
    tone: 'amber',
    actionPath: '/ho-so',
    actionLabel: 'Hồ sơ tài khoản trường',
    image: 'recovery',
  },
  {
    key: 'nguon-trich-dan',
    shortTitle: 'Nguồn và trích dẫn',
    description: 'Kiểm chứng tài liệu, ghi công tác giả và xem giấy phép sử dụng.',
    icon: 'quote',
    tone: 'rose',
    actionPath: libraryPath('tra-cuu-truc-tuyen'),
    actionLabel: 'Xem nguồn của sách',
    image: '',
  },
  {
    key: 'noi-quy',
    shortTitle: 'Nội quy thư viện số',
    description: 'Cùng giữ không gian đọc an toàn và sử dụng tài nguyên có trách nhiệm.',
    icon: 'clipboard',
    tone: 'navy',
    actionPath: libraryPath('app'),
    actionLabel: 'Sách của tôi',
    image: '',
  },
];

export interface GuideStep {
  label: string;
  title: string;
  description: string;
  bullets: string[];
  image: string;
  actionPath: string;
  actionLabel: string;
  articleKey: string;
}

export const GUIDE_STEPS: GuideStep[] = [
  {
    label: 'Tìm sách',
    title: 'Chọn cuốn sách bạn muốn đọc',
    description:
      'Vào Tra cứu trực tuyến, nhập tên sách hoặc tác giả rồi chọn kết quả phù hợp.',
    bullets: [
      'Tìm theo nhiều trường thông tin',
      'Lọc theo danh mục nguồn',
      'Xem tác giả, giấy phép và số trang',
    ],
    image: 'search',
    actionPath: libraryPath('tra-cuu-truc-tuyen'),
    actionLabel: 'Bắt đầu tìm sách',
    articleKey: 'tra-cuu',
  },
  {
    label: 'Mượn và mở',
    title: 'Bắt đầu hành trình đọc',
    description:
      'Mở trang chi tiết và chọn Đọc trực tuyến hoặc Mượn và đọc bằng tài khoản trường của bạn.',
    bullets: [
      'Dùng chung một tài khoản trường THPT Phan Văn Hớn',
      'Không cần tạo tài khoản thư viện riêng',
      'Sách mở được đọc ngay trên website',
    ],
    image: 'borrow',
    actionPath: libraryPath('sach/17727'),
    actionLabel: 'Xem sách minh họa',
    articleKey: 'muon-doc',
  },
  {
    label: 'Đọc và lưu',
    title: 'Quay lại đúng trang đang đọc',
    description:
      'Dùng Trang trước, Trang sau hoặc chọn số trang. Vị trí trang đang đọc được lưu lại để lần sau mở tiếp.',
    bullets: [
      'Đọc chữ và xem hình minh họa',
      'Phát âm thanh nếu trang sách có hỗ trợ',
      'Mở lại sách để tiếp tục đúng vị trí đã đọc',
    ],
    image: 'reader',
    actionPath: libraryPath('doc-sach/17727'),
    actionLabel: 'Mở trình đọc',
    articleKey: 'muon-doc',
  },
  {
    label: 'Trả và xem lại',
    title: 'Quản lý sách của riêng bạn',
    description:
      'Vào Sách của tôi để xem danh sách sách đang mượn và lịch sử đọc gắn với tài khoản trường.',
    bullets: [
      'Theo dõi hạn phiếu và lịch sử đọc tập trung',
      'Có thể trả sớm bất cứ lúc nào khi nối hệ thống mượn',
      'Việc trả phiếu không thay đổi giấy phép sách mở',
    ],
    image: 'account',
    actionPath: libraryPath('app'),
    actionLabel: 'Mở Sách của tôi',
    articleKey: 'muon-doc',
  },
];

export const GUIDE_ARTICLES: Record<string, { title: string; sections: Array<[string, string]> }> = {
  'tra-cuu': {
    title: 'Tìm sách theo cách của bạn',
    sections: [
      [
        'Tìm sách giáo khoa lớp 10–12',
        'Chọn Sách giáo khoa 10–12 ở trang tra cứu hoặc Khám phá sách giáo khoa trên trang chủ. Chọn lớp, môn học hoặc nhập nhan đề; mở bìa để xem thông tin và bấm Đọc sách. Nội dung được nạp từng trang từ nguồn Nhà xuất bản Giáo dục Việt Nam.',
      ],
      [
        'Bắt đầu từ Tra cứu trực tuyến',
        'Chọn tìm theo nhan đề, tác giả, chủ đề hoặc mã sách. Nhập từ khóa rồi bấm Tìm kiếm.',
      ],
      [
        'Thu hẹp kết quả',
        'Bộ lọc danh mục hiển thị các cấp độ đọc mà nguồn sách đang có. Chọn một danh mục hoặc chuyển trang để xem thêm.',
      ],
      [
        'Xem thông tin trước khi đọc',
        'Trang chi tiết có mô tả, tác giả, người minh họa, số trang, giấy phép và liên kết nguồn. Hãy chọn nội dung phù hợp với mục đích đọc của bạn.',
      ],
    ],
  },
  'muon-doc': {
    title: 'Mượn sách và đọc trực tuyến',
    sections: [
      [
        'Đăng nhập bằng tài khoản trường',
        'Thư viện số dùng chung tài khoản cổng trường THPT Phan Văn Hớn. Bấm Đăng nhập trên thanh điều hướng để đăng nhập một lần cho cả cổng trường và thư viện.',
      ],
      [
        'Mở sách và đọc trực tuyến',
        'Từ trang chi tiết, bấm Đọc trực tuyến để mở sách ngay trên trình duyệt, hoặc bấm Tải EPUB để đọc ngoại tuyến.',
      ],
      [
        'Giữ lại vị trí',
        'Chuyển trang bằng nút Trang trước, Trang sau, bộ chọn trang hoặc phím mũi tên trái/phải. Vị trí đọc hiện được lưu tạm trên trình duyệt và sẽ đồng bộ tài khoản ở giai đoạn tiếp theo.',
      ],
      [
        'Theo dõi trong Sách của tôi',
        'Vào Sách của tôi để xem trạng thái tài khoản, sách đang mượn và lịch sử đọc khi luồng mượn/trả được kết nối đầy đủ.',
      ],
    ],
  },
  'nguon-trich-dan': {
    title: 'Đọc có chọn lọc, sử dụng có trích dẫn',
    sections: [
      [
        'Kiểm tra nguồn',
        'Ưu tiên tài liệu có tác giả và đơn vị phát hành rõ ràng. Với thông tin học tập, hãy đối chiếu ngày đăng và các thông báo của cơ quan giáo dục.',
      ],
      [
        'Ghi lại thông tin tài liệu',
        'Khi sử dụng ý tưởng hoặc hình ảnh, ghi tên tác giả, tên tài liệu, nguồn và đường dẫn. Với sách trong thư viện, kiểm tra giấy phép ở trang chi tiết.',
      ],
      [
        'Tôn trọng giấy phép mở',
        'Giấy phép được ghi riêng trên từng cuốn sách. Khi tái sử dụng, ghi công, dẫn giấy phép và nêu thay đổi nếu có. Với nhóm CC BY-NC và CC BY-NC-SA, việc sử dụng phải đáp ứng điều kiện phi thương mại của nguồn.',
      ],
      [
        'Hình thành thói quen tự học',
        'Đặt câu hỏi trước khi đọc, ghi chú những ý chính và viết lại điều đã hiểu bằng lời của mình.',
      ],
    ],
  },
  'tai-khoan': {
    title: 'Tài khoản và mật khẩu',
    sections: [
      [
        'Dùng chung tài khoản trường',
        'Học sinh, giáo viên và cán bộ sử dụng trực tiếp tài khoản do nhà trường cấp tại trang Đăng nhập của cổng trường — không cần đăng ký tài khoản riêng cho thư viện.',
      ],
      [
        'Đổi mật khẩu và quản lý hồ sơ',
        'Sau khi đăng nhập, mở mục Hồ sơ (/ho-so) trong cổng nội bộ để đổi mật khẩu và cập nhật thông tin tài khoản.',
      ],
      [
        'Khôi phục mật khẩu khi quên',
        'Chọn Quên mật khẩu ở trang đăng nhập cổng trường (/quen-mat-khau) hoặc liên hệ quản trị viên nhà trường để được cấp lại.',
      ],
      [
        'Bảo vệ phiên trên máy dùng chung',
        'Sau khi đọc trên máy dùng chung, chọn Đăng xuất trong Sách của tôi hoặc cổng nội bộ để bảo vệ thông tin tài khoản.',
      ],
    ],
  },
  'tai-tai-lieu': {
    title: 'Tải EPUB và đọc tài liệu PDF',
    sections: [
      [
        'Đọc sách giáo khoa theo từng trang',
        'Trong mục Sách giáo khoa THPT, chọn lớp 10, 11 hoặc 12 rồi mở sách. Dùng Trang trước, Trang sau hoặc ô nhập số trang; nút cộng/trừ điều chỉnh độ phóng to. Vị trí được nhớ trên trình duyệt đang dùng, và nội dung chỉ được nạp khi bạn mở trang đó.',
      ],
      [
        'Chọn đúng loại tài liệu',
        'Sách tiếng Việt trong Tra cứu trực tuyến có trình đọc chữ và hình ngay trên website. Học liệu THPT là nhóm tài liệu tham khảo môn học của OpenStax bằng tiếng Anh; ngôn ngữ, tác giả và giấy phép được ghi trên trang chi tiết.',
      ],
      [
        'Tải sách tiếng Việt dưới dạng EPUB',
        'Mở trang chi tiết một cuốn sách rồi bấm Tải EPUB. Giữ trang mở trong lúc xuất hiện Đang chuẩn bị tệp EPUB. Khi hoàn tất, tệp được tải về máy; bạn có thể mở bằng ứng dụng hỗ trợ EPUB để đọc ngoại tuyến.',
      ],
      [
        'Đọc học liệu THPT ngay trên web',
        'Chọn Học liệu THPT ở trang tra cứu, chọn môn học hoặc nhập tên tài liệu. Mở một tài liệu rồi bấm Đọc tài liệu. Trình xem PDF cho phép chuyển trang, phóng to và tìm chữ theo các công cụ của trình duyệt.',
      ],
      [
        'Lưu PDF để học khi không có mạng',
        'Bấm Tải PDF ở trang chi tiết hoặc trang đọc. Một số giáo trình nhiều trang có dung lượng lớn, vì vậy hãy đợi quá trình tải hoàn tất.',
      ],
      [
        'Giữ thông tin nguồn khi sử dụng',
        'Ghi lại tác giả, tên sách, đơn vị phát hành, liên kết và giấy phép. Tệp tải về vẫn chịu các điều kiện sử dụng ghi trên tài liệu.',
      ],
    ],
  },
};

export const LIBRARY_RULES: Array<[string, string]> = [
  ['Sử dụng tài khoản của mình', 'Giữ kín mật khẩu và đăng xuất sau khi đọc trên máy dùng chung.'],
  [
    'Đọc và chia sẻ có trách nhiệm',
    'Sử dụng tài nguyên cho học tập, tự học và phát triển văn hóa đọc. Tôn trọng tác giả và người sử dụng khác.',
  ],
  [
    'Kiểm tra và ghi nguồn',
    'Ghi công tác giả, tên tài liệu, liên kết và giấy phép khi trích dẫn hoặc tái sử dụng nội dung.',
  ],
  [
    'Theo dõi lượt mượn',
    'Xem hạn phiếu trong Sách của tôi. Trả sách khi kết thúc để lịch sử đọc phản ánh đúng quá trình sử dụng.',
  ],
  [
    'Bảo vệ dữ liệu',
    'Không chia sẻ thông tin cá nhân nhạy cảm qua các liên kết bên ngoài. Kiểm tra địa chỉ trang trước khi đăng nhập.',
  ],
];

export const LIBRARY_FAQ: Array<[string, string]> = [
  [
    'Tôi có phải đăng nhập mới đọc được sách?',
    'Bạn có thể tra cứu, đọc SGK và sách mở ngay trên website. Đăng nhập bằng tài khoản trường giúp đồng bộ phiên giữa cổng trường, cổng nội bộ và thư viện.',
  ],
  [
    'Sách trong thư viện lấy từ đâu?',
    'Sách giáo khoa tiếng Việt đến từ nguồn Nhà xuất bản Giáo dục Việt Nam; sách đọc mở rộng từ Global Digital Library; tài liệu tham khảo tiếng Anh từ OpenStax. Trang chi tiết ghi nguồn và điều kiện sử dụng tương ứng của từng tài liệu.',
  ],
  [
    'Lượt mượn kéo dài bao lâu?',
    'Mỗi phiếu mượn sách số kéo dài 14 ngày. Khi hệ thống mượn/trả bằng tài khoản trường được kết nối, bạn có thể theo dõi và trả sớm tại Sách của tôi. SGK được mở trực tiếp bằng nút Đọc sách.',
  ],
  [
    'Làm sao đọc tiếp đúng trang?',
    'Cả trình đọc sách mở GDL và trình đọc SGK đều ghi nhớ trang bạn đang xem trên trình duyệt đang dùng; khi quay lại cuốn sách đó, trình đọc sẽ mở đúng vị trí trước đó.',
  ],
  [
    'Tin tức có tự cập nhật không?',
    'Thư viện kiểm tra các nguồn giáo dục THPT định kỳ mỗi 10 phút ở máy chủ và làm mới trên trình duyệt khi quay lại thẻ. Mỗi bài có nguồn và liên kết gốc.',
  ],
  [
    'Nếu hình ảnh hoặc nguồn tin đang lỗi thì sao?',
    'Nội dung đã lưu vẫn hiển thị khi có thể. Với hình ảnh chưa tải được, bạn có thể thử lại hoặc mở tài liệu ở liên kết nguồn.',
  ],
  [
    'Tôi quên mật khẩu thì làm thế nào?',
    'Chọn Quên mật khẩu trên trang đăng nhập cổng trường (/quen-mat-khau) hoặc liên hệ quản trị viên nhà trường để được hỗ trợ cấp lại.',
  ],
  [
    'Học liệu THPT có phải sách giáo khoa tiếng Việt?',
    'Học liệu THPT hiện là các giáo trình tham khảo tiếng Anh của OpenStax. Bạn xem môn học, tên tài liệu gốc, tác giả và giấy phép ở trang chi tiết để chọn nội dung phù hợp.',
  ],
  [
    'Tại sao có trang sách không phát được âm thanh?',
    'Một số tệp âm thanh có thể bị thiếu ngay ở nguồn. Khi tải không thành công, trang hiển thị thông báo; bạn vẫn tiếp tục đọc chữ và xem hình. Những cuốn không có âm thanh sẽ không có trình phát.',
  ],
  [
    'Vị trí đọc PDF có được lưu như sách tiếng Việt không?',
    'Học liệu PDF dùng trình xem của trình duyệt; bạn nên ghi lại số trang hoặc lưu tệp về máy để đọc tiếp.',
  ],
];
