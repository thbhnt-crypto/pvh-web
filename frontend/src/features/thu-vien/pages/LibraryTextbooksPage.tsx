import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchTextbooksCatalog, foldVietnamese, type TextbookItem } from '../api';
import { libraryPath } from '../constants';
import { SCHOOL_DISPLAY_NAME } from '../data/schoolContent';
import '../styles/textbooks.css';

const PAGE_SIZE = 16;

function parseGrade(raw: string | null): 10 | 11 | 12 {
  if (raw === '11') return 11;
  if (raw === '12') return 12;
  return 10;
}

function parseCollection(raw: string | null): 'thong-nhat' | 'khac' {
  return raw === 'khac' ? 'khac' : 'thong-nhat';
}

const TextbookCard: React.FC<{ book: TextbookItem }> = ({ book }) => {
  const [coverFailed, setCoverFailed] = useState(false);

  return (
    <Link to={libraryPath(`sach-giao-khoa/${book.id}`)} className="textbook-card">
      <div className={`textbook-cover${coverFailed ? ' cover-unavailable' : ''}`}>
        {!coverFailed ? (
          <img
            src={book.cover}
            alt={book.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setCoverFailed(true)}
          />
        ) : (
          <span>Chưa tải được ảnh bìa</span>
        )}
      </div>
      <div className="textbook-card-copy">
        <p className="textbook-card-meta">
          {book.subject} · Lớp {book.grade}
        </p>
        <h2>{book.title}</h2>
        <span className="textbook-card-read">Xem sách</span>
      </div>
    </Link>
  );
};

export const LibraryTextbooksPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const filterRef = useRef<HTMLFormElement | null>(null);

  const grade = parseGrade(searchParams.get('grade'));
  const collection = parseCollection(searchParams.get('collection'));
  const subjectParam = searchParams.get('subject') || '';
  const keywordParam = searchParams.get('keyword') || '';
  const rawPage = Number.parseInt(searchParams.get('page') || '1', 10);
  const pageParam = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;

  useEffect(() => {
    document.title = `Sách giáo khoa THPT | Thư viện ${SCHOOL_DISPLAY_NAME}`;
  }, []);

  const catalogQuery = useQuery({
    queryKey: ['thu-vien', 'textbooks', grade, collection],
    queryFn: ({ signal }) => fetchTextbooksCatalog(grade, collection, signal),
    staleTime: 10 * 60_000,
  });

  const subjects = useMemo(() => {
    const books = catalogQuery.data?.books || [];
    return [...new Set(books.map(book => book.subject))];
  }, [catalogQuery.data]);

  const activeSubject = subjects.includes(subjectParam) ? subjectParam : '';

  const filteredBooks = useMemo(() => {
    const books = catalogQuery.data?.books || [];
    const term = foldVietnamese(keywordParam).trim();
    return books.filter(book => {
      if (activeSubject && book.subject !== activeSubject) return false;
      if (term && !foldVietnamese(`${book.title} ${book.subject}`).includes(term)) return false;
      return true;
    });
  }, [catalogQuery.data, activeSubject, keywordParam]);

  const totalPages = Math.max(1, Math.ceil(filteredBooks.length / PAGE_SIZE));
  const currentPage = Math.min(pageParam, totalPages);
  const visibleBooks = filteredBooks.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  const updateParams = (next: {
    grade?: 10 | 11 | 12;
    collection?: 'thong-nhat' | 'khac';
    subject?: string;
    keyword?: string;
    page?: number;
  }) => {
    const params = new URLSearchParams();
    const g = next.grade ?? grade;
    const c = next.collection ?? collection;
    const s = next.subject !== undefined ? next.subject : activeSubject;
    const k = next.keyword !== undefined ? next.keyword : keywordParam;
    const p = next.page ?? 1;

    params.set('grade', String(g));
    params.set('collection', c);
    if (s) params.set('subject', s);
    if (k.trim()) params.set('keyword', k.trim());
    if (p > 1) params.set('page', String(p));
    setSearchParams(params);
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    updateParams({
      grade: parseGrade(String(formData.get('grade') || '10')),
      collection: parseCollection(String(formData.get('collection') || 'thong-nhat')),
      subject: String(formData.get('subject') || ''),
      keyword: String(formData.get('keyword') || ''),
      page: 1,
    });
  };

  const statusText = useMemo(() => {
    if (catalogQuery.isLoading) return `Đang kiểm tra danh mục lớp ${grade}…`;
    if (catalogQuery.isError) {
      return catalogQuery.error instanceof Error
        ? catalogQuery.error.message
        : 'Nguồn sách giáo khoa đang gián đoạn.';
    }
    const base = `${filteredBooks.length} sách lớp ${grade} · Tiếng Việt · Nguồn NXB Giáo dục Việt Nam`;
    return catalogQuery.data?.cached ? `${base} · Đang dùng danh mục đã lưu` : base;
  }, [catalogQuery.isLoading, catalogQuery.isError, catalogQuery.error, catalogQuery.data?.cached, filteredBooks.length, grade]);

  return (
    <div className="tv-opac-page">
      <div className="tv-container textbook-catalog">
        <header className="textbook-heading">
          <p className="textbook-kicker">HỌC LIỆU TIẾNG VIỆT · LỚP 10–12</p>
          <h1>Sách giáo khoa THPT</h1>
          <p>
            Tìm sách theo lớp và môn học. Bìa và nội dung từ nguồn Nhà xuất bản Giáo dục Việt Nam.
          </p>
        </header>

        <nav className="school-resource-tabs" aria-label="Kho tài nguyên">
          <Link to={libraryPath('sach-giao-khoa')} aria-current="page">
            Sách giáo khoa 10–12
          </Link>
          <Link to={libraryPath('tai-lieu-thpt')}>Tài liệu tham khảo</Link>
          <Link to={libraryPath('tra-cuu-truc-tuyen')}>Sách đọc mở rộng</Link>
        </nav>

        <form
          ref={filterRef}
          className="textbook-filter"
          onSubmit={handleSubmit}
        >
          <label>
            Lớp học
            <select
              name="grade"
              value={String(grade)}
              onChange={event =>
                updateParams({ grade: parseGrade(event.target.value), subject: '', page: 1 })
              }
            >
              <option value="10">Lớp 10</option>
              <option value="11">Lớp 11</option>
              <option value="12">Lớp 12</option>
            </select>
          </label>

          <label>
            Bộ sách
            <select
              name="collection"
              value={collection}
              onChange={event =>
                updateParams({
                  collection: parseCollection(event.target.value),
                  subject: '',
                  page: 1,
                })
              }
            >
              <option value="thong-nhat">SGK thống nhất</option>
              <option value="khac">Bộ SGK khác</option>
            </select>
          </label>

          <label>
            Môn học
            <select
              name="subject"
              value={activeSubject}
              onChange={event => updateParams({ subject: event.target.value, page: 1 })}
            >
              <option value="">Tất cả môn học</option>
              {subjects.map(subject => (
                <option key={subject} value={subject}>
                  {subject}
                </option>
              ))}
            </select>
          </label>

          <label className="textbook-keyword">
            Tìm sách
            <input
              name="keyword"
              type="search"
              placeholder="Nhập tên sách hoặc môn học"
              value={keywordParam}
              onChange={event => updateParams({ keyword: event.target.value, page: 1 })}
            />
          </label>

          <button className="tv-btn-primary" type="submit">
            Tìm kiếm
          </button>
        </form>

        <p className="textbook-status" role="status" aria-live="polite">
          {statusText}
        </p>

        {catalogQuery.isError ? (
          <div style={{ marginTop: 12 }}>
            <a
              className="tv-btn-outline"
              href={`https://taphuan.nxbgd.vn/tap-huan?grade=${grade}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Mở danh mục tại NXB
            </a>
          </div>
        ) : (
          <div className="textbook-grid" aria-busy={catalogQuery.isLoading}>
            {catalogQuery.isLoading
              ? Array.from({ length: 8 }).map((_, idx) => (
                  <div key={idx} className="tv-skeleton" style={{ minHeight: 280 }} />
                ))
              : visibleBooks.length > 0
                ? visibleBooks.map(book => <TextbookCard key={book.id} book={book} />)
                : (
                    <p className="textbook-empty">
                      Chưa có sách phù hợp. Thử đổi môn học hoặc từ khóa.
                    </p>
                  )}
          </div>
        )}

        {totalPages > 1 && (
          <nav className="textbook-pagination" aria-label="Trang sách giáo khoa">
            {Array.from({ length: totalPages }, (_, idx) => idx + 1).map(pageNum => (
              <button
                key={pageNum}
                type="button"
                className={pageNum === currentPage ? 'active' : ''}
                aria-label={`Trang ${pageNum}`}
                aria-current={pageNum === currentPage ? 'page' : undefined}
                onClick={() => {
                  updateParams({ page: pageNum });
                  filterRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
                }}
              >
                {pageNum}
              </button>
            ))}
          </nav>
        )}

        <p className="textbook-source-note">
          Nguồn:{' '}
          <a
            href="https://taphuan.nxbgd.vn/tap-huan"
            target="_blank"
            rel="noopener noreferrer"
          >
            Nhà xuất bản Giáo dục Việt Nam
          </a>
          . Sử dụng miễn phí cho giảng dạy, học tập; không sử dụng cho mục đích kinh doanh.
        </p>
      </div>
    </div>
  );
};
