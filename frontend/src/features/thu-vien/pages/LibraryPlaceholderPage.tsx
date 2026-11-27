import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/context/useAuth';

export type PlaceholderSection =
  | 'textbooks'
  | 'resources'
  | 'guides'
  | 'about'
  | 'news'
  | 'reader'
  | 'account'
  | 'notfound';

const SECTION_COPY: Record<
  PlaceholderSection,
  { title: string; description: string; phaseNote: string }
> = {
  textbooks: {
    title: 'Sách giáo khoa THPT (Lớp 10–12)',
    description:
      'Danh mục, chi tiết và trình đọc sách giáo khoa từng trang từ nguồn NXB Giáo dục Việt Nam.',
    phaseNote: 'Trang này thuộc phạm vi triển khai tiếp theo (AGY-T02).',
  },
  resources: {
    title: 'Học liệu tham khảo THPT',
    description: 'Kho giáo trình tham khảo môn học OpenStax và trình xem PDF trực tuyến.',
    phaseNote: 'Trang này thuộc phạm vi triển khai tiếp theo (AGY-T02).',
  },
  guides: {
    title: 'Hướng dẫn sử dụng thư viện số',
    description:
      'Hướng dẫn 4 bước, 6 chủ đề tra cứu, nội quy thư viện số và 10 câu hỏi thường gặp.',
    phaseNote: 'Trang này thuộc phạm vi triển khai tiếp theo (AGY-T02).',
  },
  about: {
    title: 'Giới thiệu thư viện Trường THPT Phan Văn Hớn',
    description: 'Giới thiệu không gian đọc, nguồn tri thức mở và thông tin nguồn ảnh.',
    phaseNote: 'Trang này thuộc phạm vi triển khai tiếp theo (AGY-T02).',
  },
  news: {
    title: 'Tin tức & Hoạt động thư viện THPT',
    description:
      'Tổng hợp tin tức giáo dục THPT từ Bộ GD&ĐT và các cổng trường THPT trên địa bàn.',
    phaseNote: 'Trang chi tiết/danh sách đầy đủ thuộc phạm vi AGY-T02.',
  },
  reader: {
    title: 'Trình đọc sách trực tuyến',
    description: 'Trình đọc sách điện tử GDL hỗ trợ chữ, hình minh họa, âm thanh và lưu tiến độ.',
    phaseNote: 'Trình đọc bọc mã JS người dùng tự viết sẽ được lắp ở AGY-T02.',
  },
  account: {
    title: 'Sách của tôi',
    description:
      'Hiển thị danh sách sách đang mượn, vị trí đọc đã lưu và lịch sử mượn gắn với tài khoản trường.',
    phaseNote: 'Luồng mượn/trả và trang tài khoản hoàn chỉnh sẽ triển khai ở AGY-T02 / Giai đoạn 6.',
  },
  notfound: {
    title: 'Không tìm thấy trang trong thư viện số',
    description: 'Đường dẫn bạn truy cập không tồn tại trong bộ khung thư viện mới.',
    phaseNote: 'Vui lòng quay lại trang chủ hoặc tra cứu sách trực tuyến.',
  },
};

export const LibraryPlaceholderPage: React.FC<{ section: PlaceholderSection }> = ({ section }) => {
  const { isAuthenticated, user } = useAuth();
  const copy = SECTION_COPY[section];

  useEffect(() => {
    document.title = `${copy.title} | Thư viện Trường THPT Phan Văn Hớn`;
  }, [copy.title]);

  return (
    <div className="tv-opac-page">
      <div className="tv-container">
        <div className="tv-detail-card">
          <h1 className="tv-detail-title">{copy.title}</h1>
          <p className="tv-detail-description">{copy.description}</p>
          <p className="tv-alert">{copy.phaseNote}</p>

          {section === 'account' && (
            <div style={{ marginTop: 18 }}>
              {isAuthenticated && user ? (
                <p style={{ margin: '0 0 12px', color: '#1b4368', fontWeight: 600 }}>
                  Đang đăng nhập tài khoản trường: {user.fullName || user.username} ({user.username})
                </p>
              ) : (
                <p style={{ margin: '0 0 12px', color: '#4d657c' }}>
                  Bạn chưa đăng nhập. Hãy đăng nhập bằng tài khoản trường để đồng bộ phiên làm việc.
                </p>
              )}
            </div>
          )}

          <div className="tv-detail-actions">
            <Link to="/thu-vien-moi/" className="tv-btn-primary">
              Về trang chủ thư viện
            </Link>
            <Link to="/thu-vien-moi/tra-cuu-truc-tuyen" className="tv-btn-outline">
              Tra cứu sách mở
            </Link>
            {section === 'account' && !isAuthenticated && (
              <Link to="/login" className="tv-btn-outline">
                Đăng nhập tài khoản trường
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
