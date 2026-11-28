import React, { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  fetchResourcesCatalog,
  getResourceCoverUrl,
  getResourcePdfUrl,
} from '../api';
import { libraryPath } from '../constants';
import { SCHOOL_DISPLAY_NAME } from '../data/schoolContent';

export const LibraryResourceDetailPage: React.FC<{ reading?: boolean }> = ({
  reading = false,
}) => {
  const { id } = useParams<{ id: string }>();

  const resourcesQuery = useQuery({
    queryKey: ['thu-vien', 'resources'],
    queryFn: ({ signal }) => fetchResourcesCatalog(signal),
    staleTime: 10 * 60_000,
  });

  const item = resourcesQuery.data?.books.find(book => book.id === id);

  useEffect(() => {
    document.title = item
      ? `${item.title} | Thư viện ${SCHOOL_DISPLAY_NAME}`
      : `Học liệu THPT | Thư viện ${SCHOOL_DISPLAY_NAME}`;
  }, [item]);

  return (
    <div className="tv-opac-page">
      <div className="tv-container">
        <nav className="school-breadcrumb" aria-label="Đường dẫn học liệu THPT">
          <Link to={libraryPath('tai-lieu-thpt')}>Học liệu THPT</Link>
          <span>›</span>
          <span>{item ? item.title : 'Chi tiết học liệu'}</span>
        </nav>

        {resourcesQuery.isLoading && <div className="tv-skeleton" style={{ minHeight: 320 }} />}

        {!resourcesQuery.isLoading && !item && (
          <div className="tv-alert">
            Không tìm thấy học liệu.{' '}
            <Link to={libraryPath('tai-lieu-thpt')}>Quay lại danh mục học liệu THPT</Link>
          </div>
        )}

        {item && reading && (
          <div>
            <h1 className="tv-detail-title">{item.title}</h1>
            <p style={{ color: '#586f85', margin: '0 0 8px' }}>
              {item.subject} · Tiếng Anh
              {item.pages ? ` · ${item.pages} trang` : ''}
            </p>
            <p style={{ fontSize: 13.5, color: '#5b7187', margin: '0 0 6px' }}>
              Tác giả: {item.authors.join(', ')}
            </p>
            <p className="school-credit-links" style={{ fontSize: 13.5, margin: '0 0 16px' }}>
              <a href={item.source} target="_blank" rel="noopener noreferrer">
                Nguồn OpenStax
              </a>{' '}
              ·{' '}
              <a href={item.licenseUrl} target="_blank" rel="noopener noreferrer">
                {item.licenseName}
              </a>
            </p>

            <div className="tv-detail-actions" style={{ marginBottom: 16 }}>
              <Link to={libraryPath(`tai-lieu-thpt/${item.id}`)} className="tv-btn-outline">
                Thông tin tài liệu
              </Link>
              <a href={getResourcePdfUrl(item.id, true)} className="tv-btn-primary">
                Tải PDF
              </a>
            </div>

            <iframe
              className="school-pdf-reader"
              src={getResourcePdfUrl(item.id, false)}
              title={`Đọc ${item.title}`}
            />
          </div>
        )}

        {item && !reading && (
          <section className="tv-detail-card">
            <div className="tv-detail-layout">
              <div>
                <img
                  className="school-resource-detail-cover"
                  src={getResourceCoverUrl(item.id)}
                  alt={item.originalTitle}
                />
              </div>
              <div>
                <h1 className="tv-detail-title">{item.title}</h1>
                <p style={{ fontSize: 18, fontWeight: 600, color: '#2b4966', margin: '0 0 10px' }}>
                  {item.originalTitle}
                </p>
                <p style={{ color: '#586f85', margin: '0 0 14px' }}>
                  {item.subject} · Tiếng Anh
                  {item.pages ? ` · ${item.pages} trang` : ''}
                </p>
                <p className="tv-detail-description">{item.description}</p>
                <p style={{ fontSize: 13.5, color: '#5b7187', margin: '0 0 6px' }}>
                  Tác giả: {item.authors.join(', ')}
                </p>
                <p className="school-credit-links" style={{ fontSize: 13.5, margin: '0 0 18px' }}>
                  <a href={item.source} target="_blank" rel="noopener noreferrer">
                    Nguồn OpenStax
                  </a>{' '}
                  ·{' '}
                  <a href={item.licenseUrl} target="_blank" rel="noopener noreferrer">
                    {item.licenseName}
                  </a>
                </p>

                <div className="tv-detail-actions">
                  <Link
                    to={libraryPath(`tai-lieu-thpt/${item.id}/doc`)}
                    className="tv-btn-primary"
                  >
                    Đọc tài liệu
                  </Link>
                  <a href={getResourcePdfUrl(item.id, true)} className="tv-btn-outline">
                    Tải PDF
                  </a>
                </div>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
