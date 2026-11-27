import type { Article, Announcement } from '../types/content';

export const SCHOOL_INFO = {
  name: 'TRƯỜNG THPT PHAN VĂN HỚN',
  subTitle: 'Sở Giáo dục và Đào tạo Thành phố Hồ Chí Minh',
  address: 'Ấp Tiền Lân, Xã Bà Điểm, Huyện Hóc Môn, TP. Hồ Chí Minh',
  phone: '(028) 3712 5555',
  email: 'c3phanvanhon.tphcm@moet.edu.vn',
  website: 'thptphanvanhon.hcm.edu.vn',
  workingHours: 'Thứ Hai - Thứ Bảy: 07:00 - 17:00',
  receptionSchedule: 'Sáng Thứ Năm hàng tuần (08:00 - 11:00) tại Phòng Tiếp công dân',
};

export const DEMO_ARTICLES: Article[] = [
  {
    id: 1,
    title: 'Kế hoạch tổ chức Ngày hội Văn hóa Học đường và Không gian Văn hóa Hồ Chí Minh 2026',
    slug: 'ngay-hoi-van-hoa-hoc-duong-2026',
    summary: 'Chào mừng các ngày lễ lớn, Đoàn trường phối hợp cùng Ban Giám Hiệu tổ chức chuỗi hoạt động triển lãm ảnh và thi tìm hiểu lịch sử truyền thống.',
    category: 'HOAT_DONG',
    categoryLabel: 'Hoạt động phong trào',
    publishedAt: '2026-10-28',
    author: 'Đoàn Trường',
    imageUrl: '/images/san-truong-khau-hieu.png',
    isFeatured: true,
  },
  {
    id: 2,
    title: 'Phát động Cuộc thi Sáng tạo Khoa học Kỹ thuật & STEM cấp Trường năm học 2026-2027',
    slug: 'cuoc-thi-stem-2026-2027',
    summary: 'Nhằm khơi dậy niềm đam mê nghiên cứu khoa học, Tổ Toán - Tin và Tổ KHTN phát động cuộc thi STEM dành cho học sinh cả 3 khối lớp.',
    category: 'TIN_TUC',
    categoryLabel: 'Chuyên môn',
    publishedAt: '2026-10-25',
    author: 'Tổ Chuyên môn STEM',
    imageUrl: '/images/hoi-thao-hoc-duong.png',
    isFeatured: true,
  },
  {
    id: 3,
    title: 'Thông báo Hướng dẫn Quy chế Tuyển sinh vào Lớp 10 THPT công lập năm 2026',
    slug: 'huong-dan-tuyen-sinh-10-2026',
    summary: 'Căn cứ chỉ đạo của Sở GD&ĐT TP.HCM, nhà trường thông báo kế hoạch tư vấn nguyện vọng và các mốc thời gian đăng ký trực tuyến tại ts10.hcm.edu.vn.',
    category: 'TUYEN_SINH',
    categoryLabel: 'Tuyển sinh',
    publishedAt: '2026-10-20',
    author: 'Ban Tuyển sinh',
    imageUrl: '/images/truong-toan-canh.jpg',
    isFeatured: false,
  },
  {
    id: 4,
    title: 'Tuyên dương 15 Học sinh đạt Giải cao trong Kỳ thi Học sinh Giỏi cấp Thành phố',
    slug: 'tuyen-duong-hoc-sinh-gioi-thanh-pho',
    summary: 'Nhiệt liệt chúc mừng các em học sinh đội tuyển môn Toán, Ngữ Văn, Tiếng Anh đã xuất sắc mang về thành tích vẻ vang cho ngôi trường mang tên anh hùng Phan Văn Hớn.',
    category: 'TIN_TUC',
    categoryLabel: 'Vinh danh',
    publishedAt: '2026-10-18',
    author: 'Ban Giám Hiệu',
    imageUrl: '/images/day-phong-hoc.jpg',
    isFeatured: false,
  },
];

export const DEMO_ANNOUNCEMENTS: Announcement[] = [
  {
    id: 1,
    title: 'Thông báo: Lịch kiểm tra giữa học kỳ 1 năm học 2026 - 2027 khối 10, 11, 12',
    content: 'Đề nghị quý thầy cô và học sinh theo dõi sát lịch thi và phòng thi được niêm yết trên cổng thông tin.',
    urgency: 'URGENT',
    publishedAt: '2026-10-29',
    isPinned: true,
  },
  {
    id: 2,
    title: 'Thông báo: Tiếp nhận hồ sơ giải quyết thủ tục hành chính công trực tuyến',
    content: 'Phụ huynh và học sinh có thể gửi yêu cầu cấp bản sao học bạ, xác nhận chuyển trường trực tiếp tại mục Dịch vụ công một cửa.',
    urgency: 'NORMAL',
    publishedAt: '2026-10-27',
    isPinned: false,
  },
];
