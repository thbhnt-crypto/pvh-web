import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { useAuth } from '@/context/useAuth';
import { libraryPath } from '../constants';
import {
  fetchLibraryCatalog,
  foldVietnamese,
  getBookAuthor,
  getBookCategory,
  getBookCoverUrl,
  searchLibraryBooks,
  type OpenBook,
} from '../api';
import {
  formatLibraryBusinessError,
  schoolLibraryApi,
  type BookTitleDto,
} from '../physicalApi';

type SearchField = 'all' | 'title' | 'author' | 'topic' | 'classification';

const PAGE_SIZE = 5;

const FIELD_OPTIONS: Array<{ value: SearchField; label: string }> = [
  { value: 'all', label: 'Toàn bộ' },
  { value: 'title', label: 'Nhan đề' },
  { value: 'author', label: 'Tác giả' },
  { value: 'topic', label: 'Chủ đề' },
  { value: 'classification', label: 'Mã sách' },
];

function parseField(raw: string | null): SearchField {
  if (raw === 'title' || raw === 'author' || raw === 'topic' || raw === 'classification') {
    return raw;
  }
  return 'all';
}

function buildPaginationWindow(current: number, total: number): Array<number | 'ellipsis'> {
  const numbers = new Set<number>([1, total]);
  for (let p = Math.max(1, current - 2); p <= Math.min(total, current + 2); p += 1) {
    numbers.add(p);
  }
  const sorted = [...numbers].sort((a, b) => a - b);
  const items: Array<number | 'ellipsis'> = [];
  let prev = 0;
  for (const num of sorted) {
    if (prev && num > prev + 1) {
      items.push('ellipsis');
    }
    items.push(num);
    prev = num;
  }
  return items;
}

export const LibraryCatalogPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { isAuthenticated } = useAuth();
  const [loanBanner, setLoanBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const keywordParam = (searchParams.get('keyword') || '').trim().slice(0, 120);
  const fieldParam = parseField(searchParams.get('field'));
  const categoryParam = searchParams.get('category') || 'all';
  const rawPage = Number.parseInt(searchParams.get('page') || '1', 10);
  const pageParam = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;

  useEffect(() => {
    document.title = 'Tra cứu sách | Thư viện Trường THPT Phan Văn Hớn';
  }, []);

  const catalogQuery = useQuery({
    queryKey: ['thu-vien', 'catalog'],
    queryFn: ({ signal }) => fetchLibraryCatalog(signal),
    staleTime: 5 * 60_000,
  });

  const searchQuery = useQuery({
    queryKey: ['thu-vien', 'search', keywordParam],
    queryFn: ({ signal }) => searchLibraryBooks(keywordParam, 0, signal),
    enabled: keywordParam.length > 0,
    staleTime: 60_000,
  });

  const physicalQuery = useQuery({
    queryKey: ['thu-vien', 'physical-titles', keywordParam],
    queryFn: () => schoolLibraryApi.listPhysicalTitles({ q: keywordParam || undefined, page: 1, size: 8 }),
    retry: false,
    staleTime: 60_000,
  });

  const requestLoanMutation = useMutation({
    mutationFn: (bookTitle: BookTitleDto) => schoolLibraryApi.createLoanRequest(bookTitle.id),
    onSuccess: (created) => {
      setLoanBanner({
        kind: 'ok',
        text: `Đã gửi đăng ký mượn sách giấy "${created.bookTitle || created.title || ''}" — vui lòng theo dõi trong mục Thẻ & sách của tôi.`,
      });
      void queryClient.invalidateQueries({ queryKey: ['thu-vien', 'physical-titles'] });
      void queryClient.invalidateQueries({ queryKey: ['thu-vien', 'my-overview'] });
    },
    onError: (err) => {
      setLoanBanner({
        kind: 'err',
        text: formatLibraryBusinessError(err),
      });
    },
  });

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const book of catalogQuery.data?.books || []) {
      const cat = getBookCategory(book);
      counts.set(cat, (counts.get(cat) || 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0], 'vi'));
  }, [catalogQuery.data]);

  const validCategory = useMemo(() => {
    if (categoryParam === 'all') return 'all';
    return categories.some(([name]) => name === categoryParam) ? categoryParam : 'all';
  }, [categoryParam, categories]);

  const filteredBooks = useMemo(() => {
    const catalog = catalogQuery.data?.books || [];
    if (catalog.length === 0) return [];

    if (!keywordParam) {
      return catalog.filter(
        book => validCategory === 'all' || getBookCategory(book) === validCategory,
      );
    }

    const term = foldVietnamese(keywordParam);
    const localIds = new Set<number>();

    for (const book of catalog) {
      const authors = getBookAuthor(book, 'Author');
      const values: Record<Exclude<SearchField, 'all'>, string> = {
        title: book.title,
        author: authors === 'Chưa có thông tin' ? '' : authors,
        topic: `${book.level || ''} ${book.description || ''}`,
        classification: book.bookId,
      };
      const haystack =
        fieldParam === 'all' ? Object.values(values).join(' ') : values[fieldParam];
      if (foldVietnamese(haystack).includes(term)) {
        localIds.add(book.postId);
      }
    }

    const byId = new Map<number, OpenBook>(catalog.map(book => [book.postId, book]));
    const remoteIds = (searchQuery.data?.books || []).map(book => book.postId);
    const orderedIds = [
      ...remoteIds,
      ...catalog
        .filter(book => localIds.has(book.postId) && !remoteIds.includes(book.postId))
        .map(book => book.postId),
    ];

    const finalIds =
      fieldParam === 'all' ? orderedIds : orderedIds.filter(id => localIds.has(id));

    const results: OpenBook[] = [];
    for (const id of finalIds) {
      const book = byId.get(id);
      if (!book) continue;
      if (validCategory !== 'all' && getBookCategory(book) !== validCategory) continue;
      results.push(book);
    }
    return results;
  }, [catalogQuery.data, searchQuery.data, keywordParam, fieldParam, validCategory]);

  const totalPages = Math.max(1, Math.ceil(filteredBooks.length / PAGE_SIZE));
  const currentPage = Math.min(pageParam, totalPages);
  const pageItems = filteredBooks.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );
  const paginationWindow = buildPaginationWindow(currentPage, totalPages);

  const updateQuery = (next: {
    keyword?: string;
    field?: SearchField;
    category?: string;
    page?: number;
  }) => {
    const params = new URLSearchParams();
    const k = (next.keyword ?? keywordParam).trim();
    const f = next.field ?? fieldParam;
    const c = next.category ?? validCategory;
    const p = next.page ?? 1;

    if (k) params.set('keyword', k);
    if (f !== 'all') params.set('field', f);
    if (c !== 'all') params.set('category', c);
    if (p > 1) params.set('page', String(p));
    setSearchParams(params);
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    updateQuery({
      keyword: String(formData.get('keyword') || ''),
      field: parseField(String(formData.get('field') || 'all')),
      category: String(formData.get('category') || 'all'),
      page: 1,
    });
  };

  const handleCategorySelect = (category: string) => {
    updateQuery({
      keyword: keywordParam,
      field: fieldParam,
      category,
      page: 1,
    });
  };

  const isLoading = catalogQuery.isLoading || (keywordParam.length > 0 && searchQuery.isFetching);
  const formKey = `${keywordParam}|${fieldParam}|${validCategory}|${categories.length}`;

  return (
    <div className="tv-opac-page">
      <div className="tv-container">
        <h1 className="tv-page-heading">Tra cứu sách trực tuyến</h1>

        <nav className="school-resource-tabs" aria-label="Kho tài nguyên">
          <Link to={libraryPath('sach-giao-khoa')}>Sách giáo khoa 10–12</Link>
          <Link to={libraryPath('tra-cuu-truc-tuyen')} aria-current="page">
            Sách tiếng Việt
          </Link>
          <Link to={libraryPath('tai-lieu-thpt')}>Học liệu THPT</Link>
        </nav>

        <div className="tv-search-panel">
          <form key={formKey} className="tv-search-form" onSubmit={handleSubmit}>
            <div className="tv-field">
              <label htmlFor="tv-search-field">Tìm theo</label>
              <select
                id="tv-search-field"
                name="field"
                className="tv-select"
                defaultValue={fieldParam}
              >
                {FIELD_OPTIONS.map(option => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="tv-field">
              <label htmlFor="tv-search-category">Danh mục</label>
              <select
                id="tv-search-category"
                name="category"
                className="tv-select"
                defaultValue={validCategory}
              >
                <option value="all">Tất cả danh mục</option>
                {categories.map(([name]) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            <div className="tv-field">
              <label htmlFor="tv-search-keyword">Từ khóa</label>
              <input
                id="tv-search-keyword"
                name="keyword"
                type="search"
                className="tv-input"
                placeholder="Nhập thông tin cần tra cứu (vd: tên sách, tác giả...)"
                defaultValue={keywordParam}
                maxLength={120}
              />
            </div>

            <button type="submit" className="tv-btn-primary" disabled={isLoading}>
              <Search size={16} aria-hidden="true" />
              <span>{isLoading ? 'Đang tìm…' : 'Tìm kiếm'}</span>
            </button>
          </form>
        </div>

        <div className="tv-opac-grid">
          <aside className="tv-sidebar-card" aria-label="Danh mục sách">
            <h2 className="tv-sidebar-header">Danh mục sách</h2>
            <div className="tv-category-list">
              <button
                type="button"
                className={`tv-category-btn${validCategory === 'all' ? ' active' : ''}`}
                aria-current={validCategory === 'all' ? 'page' : undefined}
                onClick={() => handleCategorySelect('all')}
              >
                <span>Tất cả danh mục</span>
                <span className="tv-category-count">
                  {catalogQuery.data?.books.length ?? 0}
                </span>
              </button>
              {categories.map(([name, count]) => {
                const isActive = validCategory === name;
                return (
                  <button
                    key={name}
                    type="button"
                    className={`tv-category-btn${isActive ? ' active' : ''}`}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => handleCategorySelect(name)}
                  >
                    <span>{name}</span>
                    <span className="tv-category-count">{count}</span>
                  </button>
                );
              })}
            </div>
          </aside>

          <div>
            {catalogQuery.isError && (
              <p className="tv-alert" role="alert">
                Không tải được danh mục sách từ API thư viện. Vui lòng thử lại sau.
              </p>
            )}

            {!catalogQuery.isLoading && !catalogQuery.isError && (
              <>
                <p className="open-result-count">{filteredBooks.length} sách</p>

                {keywordParam && searchQuery.data?.cached && (
                  <p className="open-result-count" role="status">
                    Nguồn tìm kiếm đang gián đoạn. Kết quả được tìm trong danh mục đã lưu.
                  </p>
                )}

                {pageItems.length === 0 ? (
                  <div className="tv-alert">
                    <p style={{ margin: '0 0 10px' }}>Không tìm thấy sách phù hợp.</p>
                    <button
                      type="button"
                      className="tv-btn-outline"
                      onClick={() => {
                        setSearchParams(new URLSearchParams());
                      }}
                    >
                      Xóa bộ lọc
                    </button>
                  </div>
                ) : (
                  <div className="tv-book-list">
                    {pageItems.map(book => (
                      <article key={book.postId} className="tv-book-card book-item">
                        <Link
                          to={libraryPath(`sach/${book.postId}`)}
                          className="tv-book-cover-link"
                          tabIndex={-1}
                          aria-hidden="true"
                        >
                          <img
                            src={getBookCoverUrl(book.postId)}
                            alt=""
                            className="tv-book-cover"
                            loading="lazy"
                            referrerPolicy="no-referrer"
                          />
                        </Link>

                        <div>
                          <h3 className="tv-book-title">
                            <Link to={libraryPath(`sach/${book.postId}`)}>{book.title}</Link>
                          </h3>
                          <div className="tv-book-meta">
                            <div>
                              <strong>Tác giả:</strong> {getBookAuthor(book)}
                            </div>
                            <div>
                              <strong>Nhà xuất bản:</strong>{' '}
                              {book.publisher || 'Chưa có thông tin'}
                            </div>
                            <div>
                              <strong>Chủ đề:</strong> {getBookCategory(book)}
                            </div>
                            <div>
                              <strong>Mã sách:</strong> {book.bookId}
                            </div>
                            <div>
                              <strong>Định dạng:</strong> Sách điện tử
                            </div>
                            <div>
                              <strong>Giấy phép:</strong> {book.licenseName}
                            </div>
                          </div>
                        </div>

                        <div className="tv-book-availability">
                          <div>
                            <strong>Sẵn sàng:</strong> Đọc trực tuyến
                          </div>
                          <div className="tv-copy-pill">
                            <span>{book.bookId}</span>
                            <span className="tv-copy-status">Có sẵn</span>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}

                {totalPages > 1 && (
                  <nav aria-label="Phân trang kết quả tra cứu">
                    <ul className="tv-pagination">
                      <li>
                        <button
                          type="button"
                          className="tv-page-btn"
                          aria-label="Trang trước"
                          disabled={currentPage <= 1}
                          onClick={() => updateQuery({ page: currentPage - 1 })}
                        >
                          ‹
                        </button>
                      </li>

                      {paginationWindow.map((entry, idx) =>
                        entry === 'ellipsis' ? (
                          <li key={`ellipsis-${idx}`}>
                            <span className="tv-page-btn" aria-hidden="true">
                              …
                            </span>
                          </li>
                        ) : (
                          <li key={entry}>
                            <button
                              type="button"
                              className={`tv-page-btn${entry === currentPage ? ' active' : ''}`}
                              aria-label={`Trang ${entry}`}
                              aria-current={entry === currentPage ? 'page' : undefined}
                              onClick={() => updateQuery({ page: entry })}
                            >
                              {entry}
                            </button>
                          </li>
                        ),
                      )}

                      <li>
                        <button
                          type="button"
                          className="tv-page-btn"
                          aria-label="Trang sau"
                          disabled={currentPage >= totalPages}
                          onClick={() => updateQuery({ page: currentPage + 1 })}
                        >
                          ›
                        </button>
                      </li>
                    </ul>
                  </nav>
                )}
              </>
            )}

            {catalogQuery.isLoading && (
              <div className="tv-book-list" aria-busy="true">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <div key={idx} className="tv-skeleton" />
                ))}
              </div>
            )}

            {/* Kho sách giấy vật lý tại Thư viện trường (V34) */}
            {(physicalQuery.data?.items?.length ?? 0) > 0 && (
              <section
                className="tv-detail-card"
                style={{ marginTop: 28 }}
                aria-label="Sách giấy tại Thư viện trường"
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 8,
                    marginBottom: 14,
                  }}
                >
                  <h2 style={{ fontSize: 19, fontWeight: 700, color: '#163d61', margin: 0 }}>
                    Sách giấy tại Thư viện trường (Mượn trực tiếp bằng thẻ)
                  </h2>
                  <Link to={libraryPath('app')} className="tv-link-primary">
                    Thẻ &amp; sách của tôi →
                  </Link>
                </div>

                {loanBanner && (
                  <div
                    role="alert"
                    className="tv-alert"
                    style={{
                      marginBottom: 14,
                      borderColor: loanBanner.kind === 'ok' ? '#86EFAC' : '#FCA5A5',
                      backgroundColor: loanBanner.kind === 'ok' ? '#F0FDF4' : '#FEF2F2',
                      color: loanBanner.kind === 'ok' ? '#166534' : '#991B1B',
                    }}
                  >
                    {loanBanner.text}
                  </div>
                )}

                <div className="tv-book-list">
                  {(physicalQuery.data?.items ?? []).map((item) => (
                    <article
                      key={`phys-${item.id}`}
                      className="tv-book-card book-item"
                      data-physical-title-id={item.id}
                    >
                      <div
                        className="tv-book-cover-link"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          background: '#EFF6FF',
                          color: '#1E3A8A',
                          fontWeight: 700,
                          fontSize: 13,
                          textAlign: 'center',
                          padding: 8,
                          borderRadius: 6,
                        }}
                      >
                        {item.coverUrl ? (
                          <img
                            src={item.coverUrl}
                            alt=""
                            className="tv-book-cover"
                            loading="lazy"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <span>Sách giấy · {item.category || 'THPT'}</span>
                        )}
                      </div>

                      <div>
                        <h3 className="tv-book-title" style={{ marginBottom: 6 }}>
                          {item.title}
                        </h3>
                        <div className="tv-book-meta">
                          <div>
                            <strong>Tác giả:</strong> {item.authors || 'Nhiều tác giả'}
                          </div>
                          <div>
                            <strong>Nhà xuất bản:</strong> {item.publisher || 'NXB Giáo dục VN'}
                          </div>
                          <div>
                            <strong>Vị trí kệ:</strong> {item.shelfLocation || 'Phòng đọc chính'}
                          </div>
                          <div>
                            <strong>ISBN / Mã:</strong> {item.isbn || item.externalId || `#${item.id}`}
                          </div>
                        </div>
                      </div>

                      <div className="tv-book-availability">
                        <div>
                          <strong>Số bản còn:</strong>{' '}
                          <span
                            style={{
                              fontWeight: 700,
                              color: item.availableCopies > 0 ? '#15803D' : '#DC2626',
                            }}
                          >
                            {item.availableCopies} / {item.totalCopies} bản
                          </span>
                        </div>
                        <div style={{ marginTop: 8 }}>
                          {!isAuthenticated ? (
                            <Link
                              to={`/login?redirect=${encodeURIComponent(`${location.pathname}${location.search}`)}`}
                              className="tv-btn-outline"
                            >
                              Đăng ký mượn
                            </Link>
                          ) : (
                            <button
                              type="button"
                              className="tv-btn-primary"
                              disabled={
                                item.availableCopies <= 0 || requestLoanMutation.isPending
                              }
                              onClick={() => requestLoanMutation.mutate(item)}
                            >
                              {item.availableCopies > 0 ? 'Đăng ký mượn' : 'Tạm hết bản rảnh'}
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
