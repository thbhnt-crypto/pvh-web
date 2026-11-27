import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchLibraryNews, getNewsImageUrl } from '../api';
import { libraryPath } from '../constants';
import { SCHOOL_DISPLAY_NAME } from '../data/schoolContent';

export const LibraryNewsDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [imageHidden, setImageHidden] = useState(false);

  const newsQuery = useQuery({
    queryKey: ['thu-vien', 'news'],
    queryFn: ({ signal }) => fetchLibraryNews(signal),
    staleTime: 60_000,
  });

  const item = newsQuery.data?.items.find(row => row.id === id);

  useEffect(() => {
    document.title = item
      ? `${item.title} | Thư viện ${SCHOOL_DISPLAY_NAME}`
      : `Tin THPT | Thư viện ${SCHOOL_DISPLAY_NAME}`;
  }, [item]);

  return (
    <div className="tv-opac-page">
      <div className="tv-container">
        <nav className="school-breadcrumb" aria-label="Đường dẫn bản tin">
          <Link to={libraryPath('/')}>Trang chủ</Link>
          <span>›</span>
          <Link to={libraryPath('danh-muc/tin-tuc-su-kien')}>Tin tức THPT</Link>
        </nav>

        {newsQuery.isLoading && <div className="tv-skeleton" style={{ minHeight: 320 }} />}

        {!newsQuery.isLoading && !item && (
          <div className="tv-alert">
            Bản tin đã được làm mới hoặc không còn trong danh mục gần đây.{' '}
            <Link to={libraryPath('danh-muc/tin-tuc-su-kien')}>Xem danh sách tin</Link>
          </div>
        )}

        {item && (
          <article className="school-article">
            <h1>{item.title}</h1>
            <p className="school-news-source">
              {item.sourceName}
              {item.date ? ` · ${item.date}` : ''}
            </p>

            {item.photo && !imageHidden && (
              <img
                className="school-news-cover"
                src={getNewsImageUrl(item.id)}
                alt={item.title}
                referrerPolicy="no-referrer"
                onError={() => setImageHidden(true)}
              />
            )}

            {item.summary && item.summary !== item.title && (
              <p className="school-news-summary">{item.summary}</p>
            )}

            <a
              className="tv-btn-primary"
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              Đọc toàn bài tại nguồn
            </a>
          </article>
        )}
      </div>
    </div>
  );
};
