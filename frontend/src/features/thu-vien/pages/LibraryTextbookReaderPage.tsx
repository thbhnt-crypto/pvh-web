import React, { useEffect, useRef } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '@/context/useAuth';
import { getLibraryApiPrefix } from '../api';
import { libraryPath } from '../constants';
import { SCHOOL_DISPLAY_NAME } from '../data/schoolContent';
import { mountTextbookReader } from '../legacy/textbookReader';
import '../styles/textbooks.css';

export const LibraryTextbookReaderPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { isAuthenticated } = useAuth();
  const readerRef = useRef<HTMLDivElement | null>(null);
  const isValidId = Boolean(id && /^\d{1,14}$/.test(id));

  useEffect(() => {
    document.title = `Đọc sách giáo khoa | Thư viện ${SCHOOL_DISPLAY_NAME}`;
  }, []);

  useEffect(() => {
    if (!isValidId || !id || !readerRef.current) return undefined;
    const cleanup = mountTextbookReader(readerRef.current, {
      bookId: id,
      apiPrefix: getLibraryApiPrefix(),
      syncServerProgress: isAuthenticated,
      onLoaded: data => {
        document.title = `Đọc ${data.book.title} | Thư viện ${SCHOOL_DISPLAY_NAME}`;
      },
    });
    return cleanup;
  }, [isValidId, id, isAuthenticated]);

  if (!isValidId || !id) {
    return (
      <div className="tv-opac-page">
        <div className="tv-container">
          <p className="tv-alert">
            Mã sách giáo khoa chưa hợp lệ.{' '}
            <Link to={libraryPath('sach-giao-khoa')}>Quay lại danh mục SGK</Link>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="tv-opac-page">
      <div className="tv-container">
        <div
          className="textbook-reader"
          id="textbook-reader"
          ref={readerRef}
          data-book={id}
          tabIndex={-1}
        >
          <nav className="school-breadcrumb" aria-label="Đường dẫn đọc sách giáo khoa">
            <Link to={libraryPath('sach-giao-khoa')}>Sách giáo khoa THPT</Link>
            <span>›</span>
            <Link to={libraryPath(`sach-giao-khoa/${id}`)}>Thông tin sách</Link>
          </nav>

          <h1 id="textbook-reader-title">Đọc sách giáo khoa</h1>
          <p id="textbook-reader-status" className="textbook-status" role="status">
            Đang lấy thông tin các trang sách…
          </p>

          <div className="textbook-reader-tools">
            <button id="textbook-prev" className="tv-btn-outline" type="button" disabled>
              Trang trước
            </button>

            <label>
              <span>Trang</span>
              <input id="textbook-page" type="number" min={1} defaultValue={1} disabled />
              <span id="textbook-total" />
            </label>

            <div className="textbook-zoom">
              <button id="textbook-zoom-out" type="button" aria-label="Thu nhỏ">
                −
              </button>
              <span id="textbook-zoom-value">100%</span>
              <button id="textbook-zoom-in" type="button" aria-label="Phóng to">
                +
              </button>
            </div>

            <button id="textbook-next" className="tv-btn-primary" type="button" disabled>
              Trang sau
            </button>
          </div>

          <div className="textbook-page-stage" id="textbook-page-stage">
            <img id="textbook-page-image" alt="Trang sách" hidden />
            <p id="textbook-page-error" hidden>
              Trang này chưa tải được từ nguồn.{' '}
              <button className="tv-btn-outline" id="textbook-retry" type="button">
                Tải lại trang sách
              </button>
            </p>
          </div>

          <p className="textbook-position-note">
            Vị trí đọc sách giáo khoa được nhớ trên trình duyệt này. Chỉ trang đang xem được tải
            từ nguồn.
          </p>
          <p className="textbook-source-note" id="textbook-reader-source" />
        </div>
      </div>
    </div>
  );
};
