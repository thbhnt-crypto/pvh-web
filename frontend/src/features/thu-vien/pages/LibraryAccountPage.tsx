import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/useAuth';
import { libraryPath } from '../constants';
import { SCHOOL_DISPLAY_NAME } from '../data/schoolContent';
import {
  CARD_STATUS_LABELS,
  LOAN_STATUS_LABELS,
  formatLibraryBusinessError,
  formatLibraryShortDate,
  schoolLibraryApi,
} from '../physicalApi';
import { getPrimaryRoleLabel } from '../utils/roles';

export const LibraryAccountPage: React.FC = () => {
  const { user, isAuthenticated, isLoading, logout } = useAuth();
  const queryClient = useQueryClient();
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    document.title = `Thẻ & sách của tôi | Thư viện ${SCHOOL_DISPLAY_NAME}`;
  }, []);

  const overviewQuery = useQuery({
    queryKey: ['thu-vien', 'my-overview', user?.id],
    queryFn: () => schoolLibraryApi.getMyOverview(),
    enabled: isAuthenticated && !!user,
    retry: false,
  });

  const cancelRequestMutation = useMutation({
    mutationFn: (requestId: number) => schoolLibraryApi.cancelLoanRequest(requestId),
    onSuccess: () => {
      setErrorMessage('');
      setStatusMessage('Đã hủy yêu cầu đăng ký mượn sách.');
      void queryClient.invalidateQueries({ queryKey: ['thu-vien', 'my-overview'] });
    },
    onError: (err) => setErrorMessage(formatLibraryBusinessError(err)),
  });

  const renewLoanMutation = useMutation({
    mutationFn: (loanId: number) => schoolLibraryApi.renewPhysicalLoan(loanId),
    onSuccess: () => {
      setErrorMessage('');
      setStatusMessage('Đã gia hạn lượt mượn sách giấy thành công.');
      void queryClient.invalidateQueries({ queryKey: ['thu-vien', 'my-overview'] });
    },
    onError: (err) => setErrorMessage(formatLibraryBusinessError(err)),
  });

  const returnDigitalMutation = useMutation({
    mutationFn: (loanId: number) => schoolLibraryApi.returnDigitalLoan(loanId),
    onSuccess: () => {
      setErrorMessage('');
      setStatusMessage('Đã hoàn trả sách điện tử.');
      void queryClient.invalidateQueries({ queryKey: ['thu-vien', 'my-overview'] });
    },
    onError: (err) => setErrorMessage(formatLibraryBusinessError(err)),
  });

  const displayName = user?.fullName?.trim() || user?.username || '';
  const roleLabel = getPrimaryRoleLabel(user?.grants);

  const handleLogout = async () => {
    setLoggingOut(true);
    setStatusMessage('');
    setErrorMessage('');
    try {
      await logout();
      setStatusMessage('Đã đăng xuất khỏi tài khoản trường.');
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Chưa thể đăng xuất. Vui lòng thử lại.',
      );
    } finally {
      setLoggingOut(false);
    }
  };

  const overview = overviewQuery.data;
  const card = overview?.card ?? null;

  return (
    <div className="tv-opac-page">
      <div className="tv-container">
        <h1 className="tv-page-heading">Thẻ &amp; sách của tôi</h1>

        {isLoading && (
          <p className="open-result-count" role="status">
            Đang kiểm tra phiên đăng nhập tài khoản trường…
          </p>
        )}

        {!isLoading && !isAuthenticated && (
          <section className="tv-detail-card">
            <p className="tv-detail-description" style={{ marginTop: 0 }}>
              Đăng nhập bằng tài khoản trường để xem thẻ thư viện, sách đang mượn, hạn trả, yêu cầu
              đang chờ và tiến độ đọc sách số. Thư viện số dùng chung tài khoản trường, không đăng
              ký riêng.
            </p>
            <Link
              to={`/login?redirect=${encodeURIComponent(libraryPath('app'))}`}
              state={{ from: { pathname: libraryPath('app') } }}
              className="tv-btn-primary"
            >
              Đăng nhập bằng tài khoản trường
            </Link>
          </section>
        )}

        {!isLoading && isAuthenticated && user && (
          <>
            <div className="tv-account-header">
              <div>
                <p style={{ margin: 0, fontWeight: 700, color: '#163d61', fontSize: 16 }}>
                  Tài khoản · {displayName}
                  {roleLabel && <span className="tv-role-pill">{roleLabel}</span>}
                </p>
                <p style={{ margin: '4px 0 0', fontSize: 13, color: '#5c7388' }}>
                  Tên đăng nhập: {user.username}
                  {user.email ? ` · ${user.email}` : ''}
                </p>
              </div>

              <div className="tv-detail-actions" style={{ marginTop: 0 }}>
                <Link to={libraryPath('tra-cuu-truc-tuyen')} className="tv-btn-outline">
                  Tra cứu &amp; mượn thêm sách
                </Link>
                <Link to="/ho-so" className="tv-btn-outline">
                  Hồ sơ &amp; bảo mật
                </Link>
                <Link to="/portal" className="tv-btn-outline">
                  Cổng nội bộ
                </Link>
                <button
                  type="button"
                  className="tv-btn-outline"
                  disabled={loggingOut}
                  onClick={() => void handleLogout()}
                >
                  {loggingOut ? 'Đang đăng xuất…' : 'Đăng xuất'}
                </button>
              </div>
            </div>

            {statusMessage && (
              <p className="open-feedback" role="status" style={{ marginBottom: 16 }}>
                {statusMessage}
              </p>
            )}

            {errorMessage && (
              <div className="tv-alert" role="alert" style={{ marginBottom: 16 }}>
                {errorMessage}
              </div>
            )}

            {overviewQuery.isError && (
              <div className="tv-alert" role="alert" style={{ marginBottom: 16 }}>
                {formatLibraryBusinessError(overviewQuery.error)}
              </div>
            )}

            {/* 1. Thẻ thư viện */}
            <section className="tv-detail-card">
              <h2 style={{ fontSize: 19, fontWeight: 700, color: '#0959a7', margin: '0 0 12px' }}>
                Thẻ thư viện nhà trường
              </h2>
              {overviewQuery.isLoading ? (
                <p style={{ color: '#5c7287', margin: 0 }}>Đang tải thông tin thẻ thư viện…</p>
              ) : !card ? (
                <p style={{ color: '#5c7287', margin: 0, fontSize: 14 }}>
                  Tài khoản hiện chưa được cấp thẻ mượn sách giấy (vẫn đọc và mượn sách số bình
                  thường). Liên hệ Cô Thủ thư tại Phòng Thư viện để kích hoạt thẻ bạn đọc.
                </p>
              ) : (
                <div className="tv-book-meta">
                  <div>
                    <strong>Mã thẻ bạn đọc:</strong> <code>{card.cardNo}</code>
                  </div>
                  <div>
                    <strong>Trạng thái thẻ:</strong>{' '}
                    <span
                      className={
                        card.status === 'ACTIVE' ? 'tv-badge-success' : 'tv-badge-primary'
                      }
                      style={
                        card.status === 'LOCKED' || card.status === 'EXPIRED'
                          ? { background: '#FEE2E2', color: '#991B1B' }
                          : undefined
                      }
                    >
                      {CARD_STATUS_LABELS[card.status] ?? card.status}
                    </span>
                  </div>
                  <div>
                    <strong>Hạn sử dụng:</strong> {formatLibraryShortDate(card.expiresAt)}
                  </div>
                  <div>
                    <strong>Hạn mức mượn:</strong> Tối đa {card.maxLoans} cuốn · {card.loanDays}{' '}
                    ngày/lượt (Đang giữ {card.activeLoansCount} cuốn)
                  </div>
                  {card.lockedReason && (
                    <div style={{ gridColumn: '1 / -1', color: '#B91C1C' }}>
                      <strong>Lý do khóa thẻ:</strong> {card.lockedReason}
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* 2. Sách giấy đang mượn */}
            <section className="tv-detail-card">
              <h2 style={{ fontSize: 19, fontWeight: 700, color: '#0959a7', margin: '0 0 12px' }}>
                Sách giấy đang mượn ({overview?.activeLoans.length ?? 0})
              </h2>
              {(overview?.activeLoans.length ?? 0) === 0 ? (
                <p style={{ color: '#5c7287', margin: 0, fontSize: 14 }}>
                  Hiện không có sách giấy nào đang mượn.
                </p>
              ) : (
                <div className="tv-table-wrap">
                  <table className="tv-table">
                    <thead>
                      <tr>
                        <th>Nhan đề sách</th>
                        <th>Mã vạch</th>
                        <th>Ngày mượn</th>
                        <th>Hạn trả</th>
                        <th>Trạng thái</th>
                        <th>Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {overview!.activeLoans.map((loan) => (
                        <tr key={loan.id}>
                          <td>
                            <strong>{loan.bookTitle || loan.title}</strong>
                          </td>
                          <td>
                            <code>{loan.barcode}</code>
                          </td>
                          <td>{formatLibraryShortDate(loan.borrowedAt)}</td>
                          <td>{formatLibraryShortDate(loan.dueAt)}</td>
                          <td>
                            {LOAN_STATUS_LABELS[loan.status] ?? loan.status}
                            {loan.lateDays > 0 ? ` (Trễ ${loan.lateDays} ngày)` : ''}
                          </td>
                          <td>
                            {loan.status === 'BORROWED' && (
                              <button
                                type="button"
                                className="tv-btn-outline"
                                disabled={renewLoanMutation.isPending}
                                onClick={() => renewLoanMutation.mutate(loan.id)}
                              >
                                Gia hạn
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* 3. Yêu cầu đăng ký mượn đang chờ */}
            <section className="tv-detail-card">
              <h2 style={{ fontSize: 19, fontWeight: 700, color: '#0959a7', margin: '0 0 12px' }}>
                Yêu cầu đăng ký mượn sách giấy ({overview?.loanRequests.length ?? 0})
              </h2>
              {(overview?.loanRequests.length ?? 0) === 0 ? (
                <p style={{ color: '#5c7287', margin: 0, fontSize: 14 }}>
                  Chưa có yêu cầu đăng ký mượn sách giấy đang chờ xử lý.
                </p>
              ) : (
                <div className="tv-table-wrap">
                  <table className="tv-table">
                    <thead>
                      <tr>
                        <th>Đầu sách đăng ký</th>
                        <th>Ngày gửi</th>
                        <th>Trạng thái</th>
                        <th>Ghi chú</th>
                        <th>Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {overview!.loanRequests.map((req) => (
                        <tr key={req.id}>
                          <td>
                            <strong>{req.bookTitle || req.title || `Đầu sách #${req.titleId}`}</strong>
                          </td>
                          <td>{formatLibraryShortDate(req.createdAt || req.requestedAt)}</td>
                          <td>{LOAN_STATUS_LABELS[req.status] ?? req.status}</td>
                          <td>{req.reviewNotes || req.notes || '—'}</td>
                          <td>
                            {req.status === 'PENDING' && (
                              <button
                                type="button"
                                className="tv-btn-outline"
                                disabled={cancelRequestMutation.isPending}
                                onClick={() => cancelRequestMutation.mutate(req.id)}
                              >
                                Hủy yêu cầu
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* 4. Sách số đang mượn & Tiến độ đọc */}
            <section className="tv-detail-card">
              <h2 style={{ fontSize: 19, fontWeight: 700, color: '#0959a7', margin: '0 0 12px' }}>
                Sách điện tử đang mượn &amp; Tiến độ đọc ({overview?.digitalLoans.length ?? 0})
              </h2>
              {(overview?.digitalLoans.length ?? 0) === 0 ? (
                <p style={{ color: '#5c7287', margin: 0, fontSize: 14 }}>
                  Chưa có sách điện tử nào trong danh sách mượn đọc của bạn.
                </p>
              ) : (
                <div className="tv-table-wrap">
                  <table className="tv-table">
                    <thead>
                      <tr>
                        <th>Nhan đề sách số</th>
                        <th>Hạn mượn</th>
                        <th>Tiến độ đọc đã lưu</th>
                        <th>Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {overview!.digitalLoans.map((dl) => (
                        <tr key={dl.id}>
                          <td>
                            <strong>{dl.title}</strong>
                          </td>
                          <td>{formatLibraryShortDate(dl.dueAt)}</td>
                          <td>
                            {dl.progress
                              ? `Trang ${(dl.progress.pageIndex ?? 0) + 1} (${Math.round(dl.progress.percent ?? 0)}%)`
                              : 'Mới bắt đầu đọc'}
                          </td>
                          <td>
                            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                              <Link
                                to={libraryPath(`doc-sach/${dl.postId}`)}
                                className="tv-btn-primary"
                              >
                                Đọc tiếp
                              </Link>
                              {dl.status === 'ACTIVE' && (
                                <button
                                  type="button"
                                  className="tv-btn-outline"
                                  disabled={returnDigitalMutation.isPending}
                                  onClick={() => returnDigitalMutation.mutate(dl.id)}
                                >
                                  Trả sách số
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* 5. Lịch sử mượn trả */}
            <section className="tv-detail-card">
              <h2 style={{ fontSize: 19, fontWeight: 700, color: '#0959a7', margin: '0 0 12px' }}>
                Lịch sử mượn trả sách ({overview?.loanHistory.length ?? 0})
              </h2>
              {(overview?.loanHistory.length ?? 0) === 0 ? (
                <p style={{ color: '#5c7287', margin: 0, fontSize: 14 }}>
                  Chưa phát sinh lịch sử hoàn trả sách giấy.
                </p>
              ) : (
                <div className="tv-table-wrap">
                  <table className="tv-table">
                    <thead>
                      <tr>
                        <th>Nhan đề sách</th>
                        <th>Mã vạch</th>
                        <th>Ngày mượn</th>
                        <th>Ngày trả</th>
                        <th>Kết quả trả</th>
                      </tr>
                    </thead>
                    <tbody>
                      {overview!.loanHistory.map((h) => (
                        <tr key={h.id}>
                          <td>{h.bookTitle || h.title}</td>
                          <td>
                            <code>{h.barcode}</code>
                          </td>
                          <td>{formatLibraryShortDate(h.borrowedAt)}</td>
                          <td>{formatLibraryShortDate(h.returnedAt)}</td>
                          <td>
                            {LOAN_STATUS_LABELS[h.status] ?? h.status}
                            {h.lateDays > 0 ? ` · Trễ ${h.lateDays} ngày` : ' · Đúng hạn'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
};
