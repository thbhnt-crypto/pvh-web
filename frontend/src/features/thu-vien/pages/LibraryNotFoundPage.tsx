import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { libraryPath } from '../constants';
import { SCHOOL_DISPLAY_NAME } from '../data/schoolContent';

export const LibraryNotFoundPage: React.FC = () => {
  useEffect(() => {
    document.title = `Không tìm thấy trang | Thư viện ${SCHOOL_DISPLAY_NAME}`;
  }, []);

  return (
    <div className="tv-opac-page">
      <div className="tv-container">
        <section className="tv-detail-card" style={{ maxWidth: 680, marginInline: 'auto' }}>
          <p className="school-eyebrow" style={{ color: '#0959a7', marginBottom: 8 }}>
            LỖI 404 · THƯ VIỆN SỐ
          </p>
          <h1 className="tv-detail-title">Không tìm thấy trang bạn yêu cầu</h1>
          <p className="tv-detail-description">
            Đường dẫn không tồn tại hoặc tài liệu đã thay đổi địa chỉ. Bạn có thể quay về trang
            chủ thư viện hoặc tra cứu sách trong danh mục.
          </p>
          <div className="tv-detail-actions">
            <button
              type="button"
              className="tv-btn-outline"
              onClick={() => window.history.back()}
            >
              Quay lại trang trước
            </button>
            <Link to={libraryPath('/')} className="tv-btn-primary">
              Về trang chủ thư viện
            </Link>
            <Link to={libraryPath('tra-cuu-truc-tuyen')} className="tv-btn-outline">
              Tra cứu sách trực tuyến
            </Link>
            <Link to={libraryPath('sach-giao-khoa')} className="tv-btn-outline">
              Sách giáo khoa 10–12
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
};
