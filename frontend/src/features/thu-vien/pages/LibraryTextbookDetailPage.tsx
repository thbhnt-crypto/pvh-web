import React, { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchTextbookDetail } from '../api';
import { libraryPath } from '../constants';
import { SCHOOL_DISPLAY_NAME } from '../data/schoolContent';
import '../styles/textbooks.css';

export const LibraryTextbookDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const isValidId = Boolean(id && /^\d{1,14}$/.test(id));

  const detailQuery = useQuery({
    queryKey: ['thu-vien', 'textbook-detail', id],
    queryFn: ({ signal }) => fetchTextbookDetail(id!, signal),
    enabled: isValidId,
    staleTime: 10 * 60_000,
  });

  const book = detailQuery.data?.book;

  useEffect(() => {
    document.title = book
      ? `${book.title} | Thư viện ${SCHOOL_DISPLAY_NAME}`
      : `Thông tin sách giáo khoa | Thư viện ${SCHOOL_DISPLAY_NAME}`;
  }, [book]);

  return (
    <div className="tv-opac-page">
      <div className="tv-container">
        <nav className="school-breadcrumb" aria-label="Đường dẫn sách giáo khoa">
          <Link to={libraryPath('sach-giao-khoa')}>Sách giáo khoa THPT</Link>
          <span>›</span>
          <span>{book ? book.title : 'Thông tin sách'}</span>
        </nav>

        {!isValidId && (
          <p className="tv-alert">
            Mã sách giáo khoa chưa hợp lệ.{' '}
            <Link to={libraryPath('sach-giao-khoa')}>Quay lại danh mục SGK</Link>
          </p>
        )}

        {isValidId && detailQuery.isLoading && (
          <p className="textbook-status" role="status">
            Đang mở thông tin sách…
          </p>
        )}

        {isValidId && detailQuery.isError && (
          <p className="tv-alert" role="alert">
            {detailQuery.error instanceof Error
              ? detailQuery.error.message
              : 'Không tìm thấy sách giáo khoa trong danh mục.'}
          </p>
        )}

        {book && (
          <article className="textbook-detail-layout">
            <img
              className="textbook-detail-cover"
              src={book.cover}
              alt={book.title}
              referrerPolicy="no-referrer"
            />
            <div className="textbook-detail-copy">
              <p className="textbook-kicker">
                {book.subject} · LỚP {book.grade}
              </p>
              <h1>{book.title}</h1>
              <p className="textbook-detail-description">
                Sách giáo khoa tiếng Việt từ nguồn Nhà xuất bản Giáo dục Việt Nam. Mở sách để đọc
                từng trang ngay trên thư viện.
              </p>

              <dl className="textbook-detail-meta">
                <dt>Lớp học</dt>
                <dd>Lớp {book.grade}</dd>
                <dt>Môn học</dt>
                <dd>{book.subject}</dd>
                <dt>Ngôn ngữ</dt>
                <dd>{book.language}</dd>
                <dt>Đơn vị phát hành</dt>
                <dd>{book.publisher}</dd>
                <dt>Danh mục</dt>
                <dd>{book.collectionName}</dd>
              </dl>

              <div className="textbook-detail-actions">
                <Link
                  to={libraryPath(`sach-giao-khoa/${book.id}/doc`)}
                  className="tv-btn-primary"
                >
                  Đọc sách
                </Link>
                <a
                  href={book.source}
                  className="textbook-ext-link"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Thông tin tại NXB
                </a>
              </div>

              <p className="textbook-source-note">
                Sử dụng miễn phí cho giảng dạy, học tập; không sử dụng cho mục đích kinh doanh.
              </p>
            </div>
          </article>
        )}
      </div>
    </div>
  );
};
