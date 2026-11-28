import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchLibraryNews, getNewsImageUrl, type LibraryNewsItem } from '../api';
import { libraryPath } from '../constants';
import { SCHOOL_DISPLAY_NAME } from '../data/schoolContent';

const ACTIVITY_PATTERN =
  /học sinh|Olympic|hướng nghiệp|hội thi|học tập|tuyển sinh|thi tốt nghiệp|trí tuệ nhân tạo|văn hóa/i;
const PAGE_SIZE = 30;

const NewsGridItem: React.FC<{ item: LibraryNewsItem }> = ({ item }) => {
  const [imageHidden, setImageHidden] = useState(false);

  return (
    <Link to={libraryPath(`tin-thpt/${item.id}`)} className="card box-solid">
      {item.photo && !imageHidden && (
        <div className="img">
          <img
            className="card-img-top"
            src={getNewsImageUrl(item.id)}
            alt={item.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImageHidden(true)}
          />
        </div>
      )}
      <div className="card-body">
        <h2 className="card-heading">{item.title}</h2>
        <p className="school-news-source">{item.sourceName}</p>
        <time className="school-news-date">{item.date}</time>
      </div>
    </Link>
  );
};

export const LibraryNewsPage: React.FC<{ mode: 'all' | 'activity' }> = ({ mode }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const title =
    mode === 'activity' ? 'Hoạt động học tập & hướng nghiệp' : 'Tin tức & Sự kiện THPT';

  useEffect(() => {
    document.title = `${title} | Thư viện ${SCHOOL_DISPLAY_NAME}`;
  }, [title]);

  const newsQuery = useQuery({
    queryKey: ['thu-vien', 'news'],
    queryFn: ({ signal }) => fetchLibraryNews(signal),
    refetchInterval: 180_000,
    refetchOnWindowFocus: true,
  });

  const filteredItems = useMemo(() => {
    const items = newsQuery.data?.items || [];
    if (mode === 'activity') {
      return items.filter(item => ACTIVITY_PATTERN.test(item.title));
    }
    return items;
  }, [newsQuery.data, mode]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
  const rawPage = Number.parseInt(searchParams.get('page') || '1', 10);
  const currentPage =
    Number.isFinite(rawPage) && rawPage > 0 ? Math.min(rawPage, totalPages) : 1;

  const visibleItems = filteredItems.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  const statusText = useMemo(() => {
    if (newsQuery.isLoading) return 'Đang tải tin tức từ nguồn giáo dục…';
    if (!newsQuery.data) {
      return 'Tin từ Cục Quản lý chất lượng · Bộ GD&ĐT và các cổng trường THPT.';
    }
    const checked = newsQuery.data.checkedAt
      ? new Date(newsQuery.data.checkedAt * 1000).toLocaleString('vi-VN')
      : '';
    return checked
      ? `Kiểm tra nguồn lúc ${checked}${
          newsQuery.data.failures.length > 0 ? ' · Một nguồn đang gián đoạn' : ''
        }`
      : 'Tin từ Cục Quản lý chất lượng · Bộ GD&ĐT và các cổng trường THPT. Ngày đăng và đơn vị phát hành được ghi trên từng bài.';
  }, [newsQuery.data, newsQuery.isLoading]);

  return (
    <div className="tv-opac-page blog">
      <div className="tv-container">
        <h1 className="tv-page-heading">{title}</h1>
        <p className="school-news-status" role="status">
          {statusText}
        </p>

        {newsQuery.isLoading && (
          <div className="tv-news-list-grid" aria-busy="true">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="tv-skeleton" style={{ minHeight: 240 }} />
            ))}
          </div>
        )}

        {newsQuery.isError && (
          <p className="tv-alert" role="alert">
            Chưa tải được danh sách tin từ máy chủ thư viện. Vui lòng thử lại sau.
          </p>
        )}

        {!newsQuery.isLoading && !newsQuery.isError && (
          <>
            {visibleItems.length > 0 ? (
              <div className="tv-news-list-grid">
                {visibleItems.map(item => (
                  <NewsGridItem key={item.id} item={item} />
                ))}
              </div>
            ) : (
              <p className="tv-alert">Chưa có bài viết phù hợp trong mục này.</p>
            )}

            {totalPages > 1 && (
              <nav aria-label="Trang tin tức">
                <ul className="tv-pagination">
                  {Array.from({ length: totalPages }, (_, idx) => idx + 1).map(page => (
                    <li key={page}>
                      <button
                        type="button"
                        className={`tv-page-btn${page === currentPage ? ' active' : ''}`}
                        aria-current={page === currentPage ? 'page' : undefined}
                        onClick={() => {
                          const params = new URLSearchParams();
                          if (page > 1) params.set('page', String(page));
                          setSearchParams(params);
                        }}
                      >
                        {page}
                      </button>
                    </li>
                  ))}
                </ul>
              </nav>
            )}
          </>
        )}
      </div>
    </div>
  );
};
