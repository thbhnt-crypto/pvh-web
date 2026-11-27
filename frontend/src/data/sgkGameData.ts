// Data mini-game "Chơi Mà Học" bám sát chương trình SGK Lớp 12
export const sgkQuizSubjects = [
  {
    id: 'toan12',
    name: 'Toán Học 12',
    icon: 'Calculator',
    color: 'from-blue-600 to-indigo-700',
    badge: 'Đại số & Giải tích, Hình học Oxyz',
    description: 'Chinh phục hàm số, đạo hàm, nguyên hàm tích phân và tọa độ không gian Oxyz.',
    questions: [
      {
        id: 1,
        question: 'Cho hàm số y = f(x) có đạo hàm f\'(x) = x(x - 1)(x + 2)². Điểm cực đại của hàm số đã cho là:',
        options: [
          'A. x = 0',
          'B. x = 1',
          'C. x = -2',
          'D. x = 2'
        ],
        correct: 0,
        explanation: 'Ta có f\'(x) = 0 khi x = 0, x = 1, x = -2. Nghiệm x = -2 là nghiệm bội chẵn nên qua x = -2 đạo hàm không đổi dấu. Khi x đi qua 0 từ trái sang phải, f\'(x) đổi dấu từ dương sang âm, do đó x = 0 là điểm cực đại của hàm số.'
      },
      {
        id: 2,
        question: 'Đường tiệm cận ngang của đồ thị hàm số y = (2x - 1) / (x + 3) là đường thẳng có phương trình:',
        options: [
          'A. y = -3',
          'B. y = 2',
          'C. x = -3',
          'D. x = 2'
        ],
        correct: 1,
        explanation: 'Tiệm cận ngang của đồ thị hàm số y = (ax + b) / (cx + d) là đường thẳng y = a/c. Ở đây a = 2, c = 1 nên tiệm cận ngang là đường thẳng y = 2.'
      },
      {
        id: 3,
        question: 'Trong không gian Oxyz, cho mặt cầu (S): (x - 1)² + (y + 2)² + (z - 3)² = 16. Tọa độ tâm I và bán kính R của mặt cầu là:',
        options: [
          'A. I(1; -2; 3), R = 16',
          'B. I(-1; 2; -3), R = 4',
          'C. I(1; -2; 3), R = 4',
          'D. I(1; 2; 3), R = 4'
        ],
        correct: 2,
        explanation: 'Phương trình mặt cầu (x - a)² + (y - b)² + (z - c)² = R² có tâm I(a; b; c) và bán kính R. Suy ra tâm I(1; -2; 3) và bán kính R = √16 = 4.'
      },
      {
        id: 4,
        question: 'Tích phân I = ∫ từ 0 đến 1 của e^(2x) dx bằng:',
        options: [
          'A. (e² - 1) / 2',
          'B. e² - 1',
          'C. 2(e² - 1)',
          'D. e² / 2'
        ],
        correct: 0,
        explanation: 'Nguyên hàm của e^(2x) là (1/2)e^(2x). Thay cận từ 0 đến 1: I = (1/2)(e² - e⁰) = (e² - 1) / 2.'
      },
      {
        id: 5,
        question: 'Thể tích của khối chóp có diện tích đáy B = 6 và chiều cao h = 5 bằng:',
        options: [
          'A. 30',
          'B. 10',
          'C. 15',
          'D. 20'
        ],
        correct: 1,
        explanation: 'Công thức thể tích khối chóp là V = (1/3) * B * h = (1/3) * 6 * 5 = 10.'
      }
    ]
  },
  {
    id: 'ly12',
    name: 'Vật Lý 12',
    icon: 'Zap',
    color: 'from-amber-500 to-orange-600',
    badge: 'Dao động & Sóng cơ, Dòng điện RLC',
    description: 'Thử tài con lắc, sóng cơ, sóng âm và hiện tượng cộng hưởng xoay chiều.',
    questions: [
      {
        id: 1,
        question: 'Một con lắc lò xo gồm vật nặng m và lò xo độ cứng k dao động điều hòa. Chu kỳ dao động T của con lắc được tính bằng công thức:',
        options: [
          'A. T = 2π √(k/m)',
          'B. T = 2π √(m/k)',
          'C. T = (1/2π) √(m/k)',
          'D. T = 2π √(g/l)'
        ],
        correct: 1,
        explanation: 'Chu kỳ dao động điều hòa của con lắc lò xo là T = 2π √(m/k).'
      },
      {
        id: 2,
        question: 'Trong mạch điện xoay chiều RLC nối tiếp, khi xảy ra hiện tượng cộng hưởng điện thì:',
        options: [
          'A. Cường độ dòng điện hiệu dụng đạt giá trị nhỏ nhất',
          'B. Điện áp hai đầu mạch sớm pha π/2 so với dòng điện',
          'C. ZL = ZC và hệ số công suất cosφ = 1',
          'D. Tổng trở của mạch đạt giá trị lớn nhất'
        ],
        correct: 2,
        explanation: 'Khi hiện tượng cộng hưởng điện xảy ra: Cảm kháng bằng dung kháng (ZL = ZC), tổng trở mạch cực tiểu Z_min = R, cường độ dòng điện đạt cực đại I_max = U/R, và hệ số công suất cosφ = 1.'
      },
      {
        id: 3,
        question: 'Sóng cơ truyền từ môi trường không khí vào môi trường nước thì đại lượng nào sau đây KHÔNG đổi?',
        options: [
          'A. Vận tốc truyền sóng',
          'B. Tần số dao động của sóng',
          'C. Bước sóng',
          'D. Biên độ sóng'
        ],
        correct: 1,
        explanation: 'Khi sóng truyền qua các môi trường khác nhau, tần số f do nguồn phát quyết định và luôn không đổi. Tốc độ v thay đổi dẫn đến bước sóng λ = v/f cũng thay đổi.'
      },
      {
        id: 4,
        question: 'Trong thí nghiệm giao thoa ánh sáng Young với ánh sáng đơn sắc có bước sóng λ, khoảng cách giữa hai khe là a, khoảng cách từ mặt phẳng chứa hai khe đến màn là D. Khoảng vân i được tính bằng:',
        options: [
          'A. i = λD / a',
          'B. i = λa / D',
          'C. i = aD / λ',
          'D. i = λ / (aD)'
        ],
        correct: 0,
        explanation: 'Khoảng vân i là khoảng cách giữa hai vân sáng (hoặc hai vân tối) liên tiếp: i = λD / a.'
      }
    ]
  },
  {
    id: 'su12',
    name: 'Lịch Sử 12',
    icon: 'Landmark',
    color: 'from-rose-600 to-red-700',
    badge: 'Lịch sử Việt Nam hiện đại 1919 - 2000',
    description: 'Ôn tập các mốc son chói lọi, chiến dịch lịch sử và bài học cách mạng.',
    questions: [
      {
        id: 1,
        question: 'Hội nghị Ban Chấp hành Trung ương Đảng Cộng sản Đông Dương tháng 5/1941 do ai chủ trì?',
        options: [
          'A. Đồng chí Trường Chinh',
          'B. Đồng chí Nguyễn Ái Quốc',
          'C. Đồng chí Trần Phú',
          'D. Đồng chí Lê Hồng Phong'
        ],
        correct: 1,
        explanation: 'Tháng 5/1941, lãnh tụ Nguyễn Ái Quốc chủ trì Hội nghị lần thứ 8 Ban Chấp hành Trung ương Đảng tại Pác Bó (Cao Bằng), quyết định đặt nhiệm vụ giải phóng dân tộc lên hàng đầu và thành lập Mặt trận Việt Minh.'
      },
      {
        id: 2,
        question: 'Chiến thắng nào của quân và dân ta đã làm phá sản hoàn toàn Kế hoạch Nava của thực dân Pháp?',
        options: [
          'A. Chiến dịch Biên giới thu - đông 1950',
          'B. Chiến dịch Việt Bắc thu - đông 1947',
          'C. Chiến dịch Điện Biên Phủ 1954',
          'D. Cuộc tiến công chiến lược Đông - Xuân 1953 - 1954'
        ],
        correct: 2,
        explanation: 'Chiến thắng lịch sử Điện Biên Phủ lừng lẫy năm châu, chấn động địa cầu vào ngày 7/5/1954 đã đập tan tập đoàn cứ điểm mạnh nhất Đông Dương của Pháp, làm phá sản hoàn toàn Kế hoạch Nava và buộc Pháp ký Hiệp định Giơ-ne-vơ.'
      },
      {
        id: 3,
        question: 'Đại hội đại biểu toàn quốc lần thứ VI của Đảng (12/1986) đã đề ra đường lối nào mang tính bước ngoặt cho đất nước?',
        options: [
          'A. Đường lối công nghiệp hóa - hiện đại hóa',
          'B. Đường lối Đổi mới toàn diện đất nước',
          'C. Đường lối kháng chiến chống Mỹ cứu nước',
          'D. Đường lối xây dựng chủ nghĩa xã hội ở miền Bắc'
        ],
        correct: 1,
        explanation: 'Đại hội VI của Đảng (tháng 12/1986) mở đầu công cuộc Đổi mới toàn diện, trước hết là đổi mới về kinh tế kết hợp với đổi mới chính trị, chuyển từ nền kinh tế tập trung quan liêu bao cấp sang kinh tế thị trường định hướng xã hội chủ nghĩa.'
      },
      {
        id: 4,
        question: 'Địa phương đầu tiên giành được chính quyền trong Cách mạng tháng Tám năm 1945 là:',
        options: [
          'A. Hà Nội, Huế, Sài Gòn',
          'B. Bắc Giang, Hải Dương, Hà Tĩnh, Quảng Nam',
          'C. Cao Bằng, Bắc Kạn, Lạng Sơn',
          'D. Thái Nguyên, Tuyên Quang'
        ],
        correct: 1,
        explanation: 'Ngày 18/8/1945, bốn tỉnh giành được chính quyền ở tỉnh lỵ sớm nhất cả nước là Bắc Giang, Hải Dương, Hà Tĩnh và Quảng Nam.'
      }
    ]
  },
  {
    id: 'anh12',
    name: 'Tiếng Anh 12',
    icon: 'Languages',
    color: 'from-emerald-600 to-teal-700',
    badge: 'Chương trình THPT Chuẩn & Hội Nhập',
    description: 'Rèn luyện ngữ pháp, từ vựng theo chủ đề SGK và kỹ năng làm đề thi THPT.',
    questions: [
      {
        id: 1,
        question: 'If humans continue to use fossil fuels at the current rate, natural resources _______ exhausted in the near future.',
        options: [
          'A. will be',
          'B. would be',
          'C. are',
          'D. were'
        ],
        correct: 0,
        explanation: 'Đây là câu điều kiện loại 1 (Conditional Sentence Type 1) diễn tả sự việc có thể xảy ra trong tương lai: If + S + V(hiện tại đơn), S + will + V-inf. Do đó đáp án chính xác là "will be".'
      },
      {
        id: 2,
        question: 'The government has launched a campaign to raise people\'s _______ about the importance of reducing single-use plastic.',
        options: [
          'A. aware',
          'B. awareness',
          'C. unaware',
          'D. awared'
        ],
        correct: 1,
        explanation: 'Cụm từ cố định trong Tiếng Anh: "raise someone\'s awareness about something" (nâng cao nhận thức của ai về vấn đề gì). Cần một danh từ sau sở hữu cách, do đó "awareness" là đáp án đúng.'
      },
      {
        id: 3,
        question: 'The scientist _______ discovered the new energy-saving material was awarded an international prize.',
        options: [
          'A. which',
          'B. whom',
          'C. who',
          'D. whose'
        ],
        correct: 2,
        explanation: 'Đại từ quan hệ thay thế cho danh từ chỉ người "The scientist" làm chủ ngữ trong mệnh đề quan hệ xác định là "who".'
      },
      {
        id: 4,
        question: 'Artificial Intelligence is predicted to _______ significant changes in medical diagnosis and healthcare.',
        options: [
          'A. bring about',
          'B. turn down',
          'C. give up',
          'D. carry away'
        ],
        correct: 0,
        explanation: 'Cụm động từ "bring about" mang nghĩa là đem lại, gây ra hoặc dẫn đến sự thay đổi (bring about significant changes). "turn down" = từ chối; "give up" = từ bỏ.'
      }
    ]
  }
];
