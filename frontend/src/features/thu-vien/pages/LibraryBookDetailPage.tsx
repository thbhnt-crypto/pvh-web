import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Download } from 'lucide-react';
import { useAuth } from '@/context/useAuth';
import { libraryPath } from '../constants';
import {
  fetchBookDetail,
  getBookAuthor,
  getBookCategory,
  getBookCoverUrl,
  getBookEpubUrl,
} from '../api';
import { formatLibraryBusinessError, schoolLibraryApi } from '../physicalApi';

export const LibraryBookDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isAuthenticated } = useAuth();
  const [feedback, setFeedback] = useState('');
  const [borrowingDigital, setBorrowingDigital] = useState(false);
  const [downloadingEpub, setDownloadingEpub] = useState(false);
  const currentUrl = `${location.pathname}${location.search}`;

  const isValidId = Boolean(id && /^\d{1,10}$/.test(id));

  const detailQuery = useQuery({
    queryKey: ['thu-vien', 'book-detail', id],
    queryFn: ({ signal }) => fetchBookDetail(id!, signal),
    enabled: isValidId,
    staleTime: 5 * 60_000,
  });

  const book = detailQuery.data?.book;
  const pageCount = detailQuery.data?.pages.length ?? 0;
  const publisher = detailQuery.data?.publisher || book?.publisher || 'Chưa có thông tin';

  useEffect(() => {
    if (book?.title) {
      document.title = `${book.title} | Thư viện Trường THPT Phan Văn Hớn`;
    } else {
      document.title = 'Chi tiết sách | Thư viện Trường THPT Phan Văn Hớn';
    }
  }, [book?.title]);

  const handleBorrowClick = async () => {
    if (!book) return;
    if (!isAuthenticated) {
      setFeedback('Vui lòng đăng nhập bằng tài khoản trường để mượn sách số và lưu tiến độ đọc.');
      return;
    }
    setBorrowingDigital(true);
    setFeedback('Đang ghi nhận lượt mượn sách số vào tài khoản trường…');
    try {
      await schoolLibraryApi.borrowDigitalBook(book.postId);
      void queryClient.invalidateQueries({ queryKey: ['thu-vien', 'my-overview'] });
      void queryClient.invalidateQueries({ queryKey: ['thu-vien', 'digital-loans'] });
      navigate(libraryPath(`doc-sach/${book.postId}`));
    } catch (error) {
      setFeedback(formatLibraryBusinessError(error));
    } finally {
      setBorrowingDigital(false);
    }
  };

  const handleDownloadEpub = async () => {
    if (!book) return;
    setDownloadingEpub(true);
    setFeedback('Đang chuẩn bị tệp EPUB…');
    try {
      const response = await fetch(getBookEpubUrl(book.postId), {
        cache: 'no-store',
        signal: AbortSignal.timeout(120_000),
      });
      if (!response.ok) {
        const message = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(message.error || 'Chưa tải được tệp EPUB. Hãy thử lại.');
      }
      if (!response.headers.get('Content-Type')?.includes('application/epub+zip')) {
        throw new Error('Tệp tải về chưa đúng định dạng EPUB.');
      }
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = `gdl-${book.postId}.epub`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
      setFeedback('Đã tải tệp EPUB.');
    } catch (error) {
      if (error instanceof Error && error.name === 'TimeoutError') {
        setFeedback('Nguồn đang phản hồi chậm. Hãy thử tải lại.');
      } else {
        setFeedback(
          error instanceof Error ? error.message : 'Chưa tải được tệp EPUB. Hãy thử lại.',
        );
      }
    } finally {
      setDownloadingEpub(false);
    }
  };

  if (!isValidId) {
    return (
      <div className="tv-opac-page">
        <div className="tv-container">
          <div className="tv-alert">
            Mã sách không hợp lệ.{' '}
            <Link to={libraryPath('tra-cuu-truc-tuyen')}>Quay lại tra cứu</Link>.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="tv-opac-page">
      <div className="tv-container">
        <div className="tv-detail-topbar">
          <Link to={libraryPath('tra-cuu-truc-tuyen')}>Quay lại kết quả tra cứu</Link>
          <Link to={libraryPath('app')} className="tv-link-primary">
            Sách của tôi
          </Link>
        </div>

        {detailQuery.isLoading && <div className="tv-skeleton" style={{ minHeight: 340 }} />}

        {detailQuery.isError && (
          <div className="tv-alert" role="alert">
            {detailQuery.error instanceof Error
              ? detailQuery.error.message
              : 'Không tìm thấy sách.'}{' '}
            <Link to={libraryPath('tra-cuu-truc-tuyen')}>Tra cứu lại</Link>
          </div>
        )}

        {book && (
          <>
            <section className="tv-detail-card">
              <div className="tv-detail-layout">
                <div>
                  <img
                    src={getBookCoverUrl(book.postId)}
                    alt={book.title}
                    className="tv-detail-cover"
                    referrerPolicy="no-referrer"
                  />
                </div>

                <div>
                  <h1 className="tv-detail-title">{book.title}</h1>
                  <span className="tv-badge-primary">{getBookCategory(book)}</span>

                  <div className="tv-book-meta">
                    <div>
                      <strong>Tác giả:</strong> {getBookAuthor(book, 'Author')}
                    </div>
                    <div>
                      <strong>Nhà xuất bản:</strong> {publisher}
                    </div>
                    <div>
                      <strong>Chủ đề:</strong> {getBookCategory(book)}
                    </div>
                    <div>
                      <strong>Mã sách:</strong> {book.bookId}
                    </div>
                    <div>
                      <strong>Số trang:</strong> {pageCount}
                    </div>
                    <div>
                      <strong>Giấy phép:</strong> {book.licenseName}
                    </div>
                  </div>

                  {book.description && (
                    <p className="tv-detail-description">{book.description}</p>
                  )}

                  <div className="tv-detail-actions">
                    <button
                      type="button"
                      className="tv-btn-primary"
                      disabled={borrowingDigital}
                      onClick={() => void handleBorrowClick()}
                    >
                      {borrowingDigital ? 'Đang tạo lượt mượn…' : 'Mượn và đọc'}
                    </button>

                    <Link
                      to={libraryPath(`doc-sach/${book.postId}`)}
                      className="tv-btn-outline"
                    >
                      <BookOpen size={16} aria-hidden="true" />
                      <span>Đọc trực tuyến</span>
                    </Link>

                    <button
                      type="button"
                      className="tv-btn-outline"
                      disabled={downloadingEpub}
                      onClick={handleDownloadEpub}
                    >
                      <Download size={16} aria-hidden="true" />
                      <span>{downloadingEpub ? 'Đang tải EPUB…' : 'Tải EPUB'}</span>
                    </button>
                  </div>

                  <p className="open-feedback" role="status">
                    {feedback}
                    {!isAuthenticated && feedback && (
                      <>
                        {' '}
                        <Link
                          to={`/login?redirect=${encodeURIComponent(currentUrl)}`}
                          state={{ from: { pathname: currentUrl } }}
                        >
                          Đăng nhập ngay
                        </Link>
                      </>
                    )}
                  </p>

                  <div className="open-credits">
                    <p>
                      Tác giả: {getBookAuthor(book, 'Author')} · Minh họa:{' '}
                      {getBookAuthor(book, 'Illustrator')}
                    </p>
                    <p>
                      Nguồn:{' '}
                      <a href={book.source} target="_blank" rel="noopener noreferrer">
                        Global Digital Library
                      </a>
                      {book.licenseUrl ? (
                        <>
                          {' '}
                          ·{' '}
                          <a
                            href={book.licenseUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {book.licenseName}
                          </a>
                        </>
                      ) : (
                        <> · {book.licenseName}</>
                      )}
                    </p>
                    {book.licenseName.includes('-NC') && (
                      <p>Sử dụng phi thương mại và ghi công theo giấy phép của nguồn.</p>
                    )}
                    {book.licenseSource === 'content' && (
                      <p>Giấy phép được đối chiếu trong nội dung nguồn.</p>
                    )}
                  </div>
                </div>
              </div>
            </section>

            <section className="tv-detail-card">
              <h2
                style={{
                  fontSize: 19,
                  fontWeight: 700,
                  color: '#193b5c',
                  margin: '0 0 14px',
                }}
              >
                Tình trạng tài nguyên tại thư viện
              </h2>
              <div className="tv-table-wrap">
                <table className="tv-table">
                  <thead>
                    <tr>
                      <th>Mã sách</th>
                      <th>Trạng thái</th>
                      <th>Định dạng</th>
                      <th>Quyền sử dụng</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>{book.bookId}</td>
                      <td>
                        <span className="tv-badge-success">Sẵn sàng đọc</span>
                      </td>
                      <td>Sách điện tử</td>
                      <td>{book.licenseName}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
};
