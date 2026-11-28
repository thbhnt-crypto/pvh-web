import React, { useEffect, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchResourcesCatalog, foldVietnamese, getResourceCoverUrl } from '../api';
import { libraryPath } from '../constants';
import { SCHOOL_DISPLAY_NAME } from '../data/schoolContent';

export const LibraryResourcesPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const keyword = (searchParams.get('keyword') || '').trim().slice(0, 120);
  const subject = searchParams.get('mon') || '';

  useEffect(() => {
    document.title = `Học liệu tham khảo THPT | Thư viện ${SCHOOL_DISPLAY_NAME}`;
  }, []);

  const resourcesQuery = useQuery({
    queryKey: ['thu-vien', 'resources'],
    queryFn: ({ signal }) => fetchResourcesCatalog(signal),
    staleTime: 10 * 60_000,
  });

  const subjects = useMemo(() => {
    const items = resourcesQuery.data?.books || [];
    return [...new Set(items.map(item => item.subject))];
  }, [resourcesQuery.data]);

  const filteredItems = useMemo(() => {
    const items = resourcesQuery.data?.books || [];
    const term = foldVietnamese(keyword);
    return items.filter(item => {
      if (subject && item.subject !== subject) return false;
      if (
        term &&
        !foldVietnamese(`${item.title} ${item.originalTitle} ${item.subject}`).includes(term)
      ) {
        return false;
      }
      return true;
    });
  }, [resourcesQuery.data, keyword, subject]);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const nextKeyword = String(formData.get('keyword') || '').trim();
    const nextSubject = String(formData.get('mon') || '');
    const params = new URLSearchParams();
    if (nextKeyword) params.set('keyword', nextKeyword);
    if (nextSubject) params.set('mon', nextSubject);
    setSearchParams(params);
  };

  return (
    <div className="tv-opac-page">
      <div className="tv-container">
        <h1 className="tv-page-heading">Học liệu tham khảo THPT</h1>

        <nav className="school-resource-tabs" aria-label="Kho tài nguyên">
          <Link to={libraryPath('sach-giao-khoa')}>Sách giáo khoa 10–12</Link>
          <Link to={libraryPath('tra-cuu-truc-tuyen')}>Sách tiếng Việt</Link>
          <Link to={libraryPath('tai-lieu-thpt')} aria-current="page">
            Học liệu THPT
          </Link>
        </nav>

        <p style={{ color: '#586e84', margin: '0 0 18px', fontSize: 15 }}>
          Tài liệu mở bổ trợ các môn học và tự học. Các đầu sách dưới đây là bản tiếng Anh do
          OpenStax phát hành.
        </p>

        <div className="tv-search-panel">
          <form
            key={`${keyword}|${subject}|${subjects.length}`}
            className="tv-resource-filter"
            onSubmit={handleSubmit}
          >
            <div className="tv-field">
              <label htmlFor="tv-resource-keyword">Tìm học liệu</label>
              <input
                id="tv-resource-keyword"
                name="keyword"
                type="search"
                className="tv-input"
                defaultValue={keyword}
                placeholder="Tên tài liệu hoặc môn học"
              />
            </div>

            <div className="tv-field">
              <label htmlFor="tv-resource-subject">Môn học</label>
              <select
                id="tv-resource-subject"
                name="mon"
                className="tv-select"
                defaultValue={subject}
              >
                <option value="">Tất cả môn học</option>
                {subjects.map(item => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>

            <button className="tv-btn-primary" type="submit">
              Tìm kiếm
            </button>
          </form>
        </div>

        {resourcesQuery.isLoading && (
          <div className="school-resource-grid" aria-busy="true">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="tv-skeleton" style={{ minHeight: 320 }} />
            ))}
          </div>
        )}

        {resourcesQuery.isError && (
          <p className="tv-alert" role="alert">
            Chưa tải được danh mục học liệu THPT. Vui lòng thử lại sau.
          </p>
        )}

        {!resourcesQuery.isLoading && !resourcesQuery.isError && (
          <>
            <p className="open-result-count">{filteredItems.length} học liệu</p>

            {filteredItems.length > 0 ? (
              <div className="school-resource-grid">
                {filteredItems.map(item => (
                  <Link
                    key={item.id}
                    to={libraryPath(`tai-lieu-thpt/${item.id}`)}
                    className="school-resource-card"
                  >
                    <div className="school-resource-cover">
                      <img
                        src={getResourceCoverUrl(item.id)}
                        alt={item.originalTitle}
                        loading="lazy"
                      />
                    </div>
                    <div className="school-resource-card-body">
                      <p className="school-resource-label">{item.subject} · Tiếng Anh</p>
                      <h2>{item.title}</h2>
                      <p className="school-resource-orig">{item.originalTitle}</p>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="tv-alert">Không tìm thấy học liệu phù hợp.</p>
            )}
          </>
        )}
      </div>
    </div>
  );
};
