import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/context/useAuth';
import { SCHOOL_DISPLAY_NAME } from '../data/schoolContent';
import { getPrimaryRoleLabel } from '../utils/roles';

export const LibraryAccountPage: React.FC = () => {
  const { user, isAuthenticated, isLoading, logout } = useAuth();
  const [statusMessage, setStatusMessage] = useState('');
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    document.title = `Sách của tôi | Thư viện ${SCHOOL_DISPLAY_NAME}`;
  }, []);

  const displayName = user?.fullName?.trim() || user?.username || '';
  const roleLabel = getPrimaryRoleLabel(user?.grants);

  const handleLogout = async () => {
    setLoggingOut(true);
    setStatusMessage('');
    try {
      await logout();
      setStatusMessage('Đã đăng xuất khỏi tài khoản trường.');
    } catch (error) {
      setStatusMessage(
        error instanceof Error ? error.message : 'Chưa thể đăng xuất. Vui lòng thử lại.',
      );
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <div className="tv-opac-page">
      <div className="tv-container">
        <h1 className="tv-page-heading">Sách của tôi</h1>

        {isLoading && (
          <p className="open-result-count" role="status">
            Đang kiểm tra phiên đăng nhập tài khoản trường…
          </p>
        )}

        {!isLoading && !isAuthenticated && (
          <section className="tv-detail-card">
            <p className="tv-detail-description" style={{ marginTop: 0 }}>
              Đăng nhập bằng tài khoản trường để xem sách đang mượn và lịch sử đọc. Thư viện số
              không còn sử dụng tài khoản đăng ký riêng.
            </p>
            <Link
              to={`/login?redirect=${encodeURIComponent('/thu-vien-moi/app')}`}
              state={{ from: { pathname: '/thu-vien-moi/app' } }}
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
                  onClick={handleLogout}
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

            <section className="tv-detail-card">
              <h2 style={{ fontSize: 19, fontWeight: 700, color: '#0959a7', margin: '0 0 10px' }}>
                Đang mượn
              </h2>
              <p style={{ color: '#5c7287', margin: 0, fontSize: 14 }}>
                Chưa có lượt mượn. Dữ liệu mượn sách và tiến độ đọc gắn với tài khoản trường sẽ
                được nối ở mốc sau.
              </p>
            </section>

            <section className="tv-detail-card">
              <h2 style={{ fontSize: 19, fontWeight: 700, color: '#0959a7', margin: '0 0 10px' }}>
                Lịch sử mượn
              </h2>
              <p style={{ color: '#5c7287', margin: 0, fontSize: 14 }}>
                Chưa có lượt mượn. Lịch sử mượn sách số và sách giấy sẽ hiển thị tại đây khi kết
                nối backend thư viện ở mốc sau.
              </p>
            </section>
          </>
        )}
      </div>
    </div>
  );
};
