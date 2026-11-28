import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '@/context/useAuth';
import { libraryPath } from '../constants';
import {
  getBookAuthor,
  getLibraryApiPrefix,
  type OpenBook,
} from '../api';
import { SCHOOL_DISPLAY_NAME } from '../data/schoolContent';
import { mountOpenBookReader } from '../legacy/openBookReader';

export const LibraryBookReaderPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { isAuthenticated } = useAuth();
  const readerRef = useRef<HTMLDivElement | null>(null);
  const [loadedBook, setLoadedBook] = useState<OpenBook | null>(null);

  const isValidId = Boolean(id && /^\d{1,10}$/.test(id));
  const bookId = isValidId ? Number(id) : 0;

  useEffect(() => {
    document.title = loadedBook
      ? `Đọc ${loadedBook.title} | Thư viện ${SCHOOL_DISPLAY_NAME}`
      : `Đọc sách | Thư viện ${SCHOOL_DISPLAY_NAME}`;
  }, [loadedBook]);

  useEffect(() => {
    if (!isValidId || !readerRef.current) return undefined;
    const cleanup = mountOpenBookReader(readerRef.current, {
      bookId,
      apiPrefix: getLibraryApiPrefix(),
      syncServerProgress: isAuthenticated,
      onLoaded: data => setLoadedBook(data.book),
    });
    return cleanup;
  }, [isValidId, bookId, isAuthenticated]);

  if (!isValidId) {
    return (
      <div className="tv-opac-page">
        <div className="tv-container">
          <p className="tv-alert">
            Mã sách không hợp lệ.{' '}
            <Link to={libraryPath('tra-cuu-truc-tuyen')}>Quay lại tra cứu</Link>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="tv-opac-page">
      <div className="tv-container">
        <div className="tv-detail-topbar">
          <Link to={libraryPath(`sach/${bookId}`)}>Thông tin sách</Link>
          <Link to={libraryPath('app')} className="tv-link-primary">
            Sách của tôi
          </Link>
        </div>

        <h1 className="tv-detail-title" style={{ maxWidth: 920, marginInline: 'auto' }}>
          {loadedBook ? loadedBook.title : 'Đang mở sách…'}
        </h1>

        <div id="open-reader" ref={readerRef} data-book={String(bookId)} tabIndex={-1}>
          <nav className="open-reader-tools" aria-label="Điều khiển trang sách">
            <button type="button" className="tv-btn-outline" id="read-prev" disabled>
              Trang trước
            </button>
            <label>
              <span>Trang sách</span>
              <select id="read-page" disabled />
            </label>
            <span id="read-count" aria-live="polite" style={{ fontWeight: 600, color: '#274d70' }} />
            <button type="button" className="tv-btn-primary" id="read-next" disabled>
              Trang sau
            </button>
          </nav>

          <p id="read-status" role="status">
            Đang mở sách…
          </p>

          <article id="read-sheet" />
        </div>

        {loadedBook && (
          <div className="open-credits" style={{ maxWidth: 920, marginInline: 'auto' }}>
            <p>
              Tác giả: {getBookAuthor(loadedBook, 'Author')} · Minh họa:{' '}
              {getBookAuthor(loadedBook, 'Illustrator')}
            </p>
            <p>
              Nguồn:{' '}
              <a href={loadedBook.source} target="_blank" rel="noopener noreferrer">
                Global Digital Library
              </a>
              {loadedBook.licenseUrl ? (
                <>
                  {' '}
                  ·{' '}
                  <a href={loadedBook.licenseUrl} target="_blank" rel="noopener noreferrer">
                    {loadedBook.licenseName}
                  </a>
                </>
              ) : (
                <> · {loadedBook.licenseName}</>
              )}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
