import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  BookOpen,
  ClipboardCheck,
  GraduationCap,
  HelpCircle,
  Library,
  MessageSquareMore,
  Newspaper,
  Sparkles,
} from 'lucide-react';
import {
  fetchLibraryCatalog,
  fetchLibraryNews,
  fetchResourcesCatalog,
  fetchTextbooksCatalog,
  getBookCoverUrl,
  getNewsImageUrl,
  type LibraryNewsItem,
  type OpenBook,
  type TextbookItem,
} from '../api';
import { HeroSlideshow } from '../components/HeroSlideshow';
import { libraryPath } from '../constants';

const FEATURED_TEXTBOOK_SLOTS: Array<[number, string]> = [
  [10, 'Ngữ văn'],
  [10, 'Toán'],
  [10, 'Vật lí'],
  [11, 'Hóa học'],
  [11, 'Sinh học'],
  [12, 'Lịch sử'],
  [12, 'Địa lí'],
  [12, 'Tiếng Anh'],
];

const PREFERRED_SPOTLIGHT_IDS = [17625, 17627, 17601, 17747, 17761, 17773, 17815, 17763];

const NewsCard: React.FC<{ item: LibraryNewsItem }> = ({ item }) => {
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
        <h3 className="card-heading">{item.title}</h3>
        <p className="school-news-source">{item.sourceName}</p>
        <time className="school-news-date">{item.date}</time>
      </div>
    </Link>
  );
};

export const LibraryHomePage: React.FC = () => {
  useEffect(() => {
    document.title = 'Thư Viện Số Trường THPT Phan Văn Hớn';
  }, []);

  const catalogQuery = useQuery({
    queryKey: ['thu-vien', 'catalog'],
    queryFn: ({ signal }) => fetchLibraryCatalog(signal),
    staleTime: 5 * 60_000,
  });

  const textbooksQuery = useQuery({
    queryKey: ['thu-vien', 'textbooks-home'],
    queryFn: async ({ signal }) => {
      const results = await Promise.allSettled([
        fetchTextbooksCatalog(10, 'thong-nhat', signal),
        fetchTextbooksCatalog(11, 'thong-nhat', signal),
        fetchTextbooksCatalog(12, 'thong-nhat', signal),
      ]);
      const allBooks: TextbookItem[] = [];
      for (const item of results) {
        if (item.status === 'fulfilled') {
          allBooks.push(...item.value.books);
        }
      }
      return allBooks;
    },
    staleTime: 10 * 60_000,
  });

  const resourcesQuery = useQuery({
    queryKey: ['thu-vien', 'resources'],
    queryFn: ({ signal }) => fetchResourcesCatalog(signal),
    staleTime: 10 * 60_000,
  });

  const newsQuery = useQuery({
    queryKey: ['thu-vien', 'news'],
    queryFn: ({ signal }) => fetchLibraryNews(signal),
    refetchInterval: 180_000,
    refetchOnWindowFocus: true,
  });

  const featuredTextbooks = useMemo(() => {
    const all = textbooksQuery.data || [];
    if (all.length === 0) return [];
    const picked: TextbookItem[] = [];
    for (const [grade, subject] of FEATURED_TEXTBOOK_SLOTS) {
      const found = all.find(
        book =>
          book.grade === grade &&
          book.subject === subject &&
          !book.title.startsWith('Chuyên đề'),
      );
      if (found) picked.push(found);
    }
    return picked.length > 0 ? picked : all.slice(0, 8);
  }, [textbooksQuery.data]);

  const spotlightBooks = useMemo(() => {
    const all = catalogQuery.data?.books || [];
    if (all.length === 0) return [];
    const byId = new Map<number, OpenBook>(all.map(book => [book.postId, book]));
    const ordered: OpenBook[] = [];
    for (const id of PREFERRED_SPOTLIGHT_IDS) {
      const match = byId.get(id);
      if (match) ordered.push(match);
    }
    for (const book of all) {
      if (ordered.length >= 4) break;
      if (!ordered.some(item => item.postId === book.postId)) {
        ordered.push(book);
      }
    }
    return ordered.slice(0, 4);
  }, [catalogQuery.data]);

  const latestOpenBooks = useMemo(() => {
    const all = catalogQuery.data?.books || [];
    return all.slice(0, 8);
  }, [catalogQuery.data]);

  const newsStatusText = useMemo(() => {
    if (newsQuery.isLoading) return 'Nguồn tin đang được kiểm tra…';
    if (!newsQuery.data || newsQuery.data.homeItems.length === 0) {
      return 'Nguồn tin đang được kiểm tra.';
    }
    const checked = newsQuery.data.checkedAt
      ? new Date(newsQuery.data.checkedAt * 1000).toLocaleString('vi-VN')
      : '';
    const suffix =
      newsQuery.data.failures.length > 0 ? ' · Một nguồn đang gián đoạn' : '';
    return checked
      ? `Kiểm tra nguồn lúc ${checked}${suffix}`
      : 'Tin từ các nguồn giáo dục chính thức';
  }, [newsQuery.data, newsQuery.isLoading]);

  const homeNews = newsQuery.data?.homeItems || [];

  return (
    <>
      <HeroSlideshow />

      {/* Dải SGK & học liệu + Lưới sách mới */}
      <section className="tv-section book" id="sach-noi-bat">
        <div className="tv-container">
          <h2 className="block-title">Sách giáo khoa &amp; học liệu THPT</h2>

          {textbooksQuery.isLoading ? (
            <div className="tv-book-grid" aria-busy="true">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div key={idx} className="tv-skeleton" />
              ))}
            </div>
          ) : featuredTextbooks.length > 0 ? (
            <div className="tv-book-grid">
              {featuredTextbooks.map(book => (
                <article key={book.id} className="book-block__item">
                  <Link to={libraryPath(`sach-giao-khoa/${book.id}`)} aria-label={book.title}>
                    <img
                      src={book.cover}
                      alt={book.title}
                      title={book.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                    />
                    <span className="school-book-name">{book.title}</span>
                  </Link>
                </article>
              ))}
            </div>
          ) : (
            <p className="tv-alert">Chưa tải được danh mục sách giáo khoa từ nguồn.</p>
          )}

          {spotlightBooks.length > 0 && (
            <div className="tv-spotlight-grid">
              {spotlightBooks.map(book => (
                <Link
                  key={book.postId}
                  to={libraryPath(`sach/${book.postId}`)}
                  className="video-block__item"
                  aria-label={book.title}
                >
                  <img
                    src={getBookCoverUrl(book.postId)}
                    alt={book.title}
                    title={book.title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                  />
                  <div className="meta">
                    <span className="badge">Sách điện tử</span>
                    <span className="school-spotlight-name">{book.title}</span>
                  </div>
                </Link>
              ))}
            </div>
          )}

          <div className="tv-section-actions">
            <Link to={libraryPath('sach-giao-khoa')} className="tv-btn-gold">
              Khám phá sách giáo khoa
            </Link>
          </div>

          {/* Lưới sách mở mới cập nhật */}
          {latestOpenBooks.length > 0 && (
            <>
              <div className="tv-home-open-heading">
                <h3>Sách mở mới cập nhật</h3>
                <Link to={libraryPath('tra-cuu-truc-tuyen')}>
                  Xem toàn bộ {catalogQuery.data?.books.length ?? 0} sách →
                </Link>
              </div>
              <div className="tv-book-grid">
                {latestOpenBooks.map(book => (
                  <article key={book.postId} className="book-block__item">
                    <Link to={libraryPath(`sach/${book.postId}`)} aria-label={book.title}>
                      <img
                        src={getBookCoverUrl(book.postId)}
                        alt={book.title}
                        title={book.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                      />
                      <span className="school-book-name">{book.title}</span>
                    </Link>
                  </article>
                ))}
              </div>
            </>
          )}
        </div>
      </section>

      {/* Truy cập nhanh */}
      <section className="tv-section quicklink">
        <div className="tv-container">
          <h2 className="block-title">Truy Cập Nhanh</h2>
          <div className="tv-quicklink-grid">
            <Link to={libraryPath('app')} className="tv-quicklink-item quicklink-block__item">
              <span className="quicklink-block__item-circle">
                <BookOpen size={28} aria-hidden="true" />
              </span>
              <span>Sách của tôi</span>
            </Link>

            <Link
              to={libraryPath('huong-dan/noi-quy')}
              className="tv-quicklink-item quicklink-block__item"
            >
              <span className="quicklink-block__item-circle">
                <ClipboardCheck size={28} aria-hidden="true" />
              </span>
              <span>Nội quy thư viện</span>
            </Link>

            <Link
              to={libraryPath('huong-dan')}
              className="tv-quicklink-item quicklink-block__item"
            >
              <span className="quicklink-block__item-circle">
                <HelpCircle size={28} aria-hidden="true" />
              </span>
              <span>Hướng dẫn sử dụng</span>
            </Link>

            <Link
              to={libraryPath('huong-dan/cau-hoi-thuong-gap')}
              className="tv-quicklink-item quicklink-block__item"
            >
              <span className="quicklink-block__item-circle">
                <MessageSquareMore size={28} aria-hidden="true" />
              </span>
              <span>Câu hỏi thường gặp</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Khối nổi bật 3 cột */}
      <section className="tv-section school-featured">
        <div className="tv-container">
          <h2 className="block-title">Đọc, kết nối và trưởng thành cùng thư viện</h2>
          <div className="tv-featured-grid">
            <Link to={libraryPath('tra-cuu-truc-tuyen')} className="library-link">
              <div className="library-icon school-feature-icon">
                <BookOpen size={58} aria-hidden="true" />
              </div>
              <h3 className="library-title">Kho sách công khai</h3>
            </Link>

            <Link to={libraryPath('gioi-thieu')} className="library-link tv-featured-center">
              <div className="library-icon school-feature-photo">
                <img
                  src="/thu-vien/reading-lights.jpg"
                  alt="Ảnh cảnh kệ sách và không gian đọc"
                  loading="lazy"
                />
                <span className="feature-photo-caption">Không gian đọc và tự học</span>
              </div>
              <h3 className="library-title">Giới thiệu thư viện</h3>
            </Link>

            <Link to={libraryPath('sach-giao-khoa')} className="library-link">
              <div className="library-icon school-feature-icon">
                <GraduationCap size={58} aria-hidden="true" />
              </div>
              <h3 className="library-title">Sách giáo khoa và học liệu THPT</h3>
            </Link>
          </div>
        </div>
      </section>

      {/* Khối tin tức & sự kiện THPT */}
      <section className="tv-section blog">
        <div className="tv-container">
          <h2 className="block-title">Tin tức &amp; Sự kiện THPT</h2>
          <p className="school-news-status" role="status">
            {newsStatusText}
          </p>

          {homeNews.length > 0 ? (
            <div className="tv-news-grid">
              {homeNews.map(item => (
                <NewsCard key={item.id} item={item} />
              ))}
            </div>
          ) : (
            !newsQuery.isLoading && (
              <p className="tv-alert">Chưa có bản tin nào từ các nguồn giáo dục.</p>
            )
          )}

          <div className="tv-section-actions">
            <Link to={libraryPath('danh-muc/tin-tuc-su-kien')} className="tv-btn-gold">
              Xem thêm
            </Link>
          </div>
        </div>
      </section>

      {/* Tổng quan tài nguyên thật từ API (thay khối thống kê lượt truy cập dùng icon dlib.vn cũ) */}
      <section className="tv-section tv-summary-section" aria-label="Tổng quan tài nguyên thư viện">
        <div className="tv-container">
          <h2 className="block-title">Tài nguyên đang sẵn sàng</h2>
          <div className="tv-summary-grid">
            <div className="tv-summary-card">
              <span className="tv-summary-icon" aria-hidden="true">
                <Library size={24} />
              </span>
              <div>
                <strong>{catalogQuery.data?.books.length ?? '—'}</strong>
                <span>Sách đọc mở tiếng Việt (GDL)</span>
              </div>
            </div>

            <div className="tv-summary-card">
              <span className="tv-summary-icon" aria-hidden="true">
                <GraduationCap size={24} />
              </span>
              <div>
                <strong>{textbooksQuery.data?.length ?? '—'}</strong>
                <span>Sách giáo khoa lớp 10–12</span>
              </div>
            </div>

            <div className="tv-summary-card">
              <span className="tv-summary-icon" aria-hidden="true">
                <Sparkles size={24} />
              </span>
              <div>
                <strong>{resourcesQuery.data?.books.length ?? '—'}</strong>
                <span>Học liệu tham khảo THPT (OpenStax)</span>
              </div>
            </div>

            <div className="tv-summary-card">
              <span className="tv-summary-icon" aria-hidden="true">
                <Newspaper size={24} />
              </span>
              <div>
                <strong>{newsQuery.data?.items.length ?? '—'}</strong>
                <span>Tin tức giáo dục THPT</span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
};
