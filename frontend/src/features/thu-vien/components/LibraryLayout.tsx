import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  BookOpen,
  ExternalLink,
  LogIn,
  Menu,
  MessageCircle,
  Newspaper,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '@/context/useAuth';
import { libraryPath } from '../constants';
import { getPrimaryRoleLabel } from '../utils/roles';
import '../styles/school-theme.css';
import '../styles/open-library.css';
import '../styles/library-layout.css';

const SCHOOL_NAME = 'Trường THPT Phan Văn Hớn';
const SCHOOL_ADDRESS = 'Khu tái định cư 38ha, phường Đông Hưng Thuận, Thành phố Hồ Chí Minh';

const NAV_ITEMS = [
  { label: 'Trang chủ', to: libraryPath('/'), end: true },
  { label: 'Tin tức', to: libraryPath('danh-muc/tin-tuc-su-kien'), end: false },
  { label: 'Hoạt động thư viện', to: libraryPath('hoat-dong-thu-vien'), end: false },
  { label: 'Hướng dẫn', to: libraryPath('huong-dan'), end: false },
  { label: 'Giới thiệu', to: libraryPath('gioi-thieu'), end: false },
  { label: 'Tra cứu trực tuyến', to: libraryPath('tra-cuu-truc-tuyen'), end: false },
] as const;

export const LibraryLayout: React.FC = () => {
  const { user, isAuthenticated } = useAuth();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const displayName = user?.fullName?.trim() || user?.username || '';
  const roleLabel = getPrimaryRoleLabel(user?.grants);
  const currentUrl = `${location.pathname}${location.search}`;
  const loginTo = `/login?redirect=${encodeURIComponent(currentUrl)}`;
  const loginState = { from: { pathname: currentUrl } };

  useEffect(() => {
    if (!helpOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setHelpOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [helpOpen]);

  return (
    <div className="tv-library school-library">
      <header className="tv-header">
        <div className="header-top">
          <div className="tv-container">
            <div className="tv-header-top-inner">
              <Link to={libraryPath('/')} className="tv-brand-link">
                <img
                  src="/thu-vien/logo.jpg"
                  alt={`Logo ${SCHOOL_NAME}`}
                  className="school-logo__img school-brand-logo"
                />
                <div className="school-name tv-brand-text">
                  <span>Thư viện</span>
                  <span>{SCHOOL_NAME}</span>
                </div>
              </Link>

              <div className="tv-header-actions">
                <Link
                  to={libraryPath('danh-muc/tin-tuc-su-kien')}
                  className="socials__item-link"
                >
                  <Newspaper size={22} aria-hidden="true" />
                  <span>Tin giáo dục</span>
                </Link>

                <Link to={libraryPath('app')} className="socials__item-link">
                  <User size={22} aria-hidden="true" />
                  <span>{isAuthenticated && displayName ? displayName : 'Sách của tôi'}</span>
                </Link>

                <a href="/" className="library-portal-return">
                  <span>Cổng trường</span>
                </a>
              </div>
            </div>
          </div>
        </div>

        <div className="header-bot tv-header-bot">
          <div className="tv-container">
            {/* Desktop navigation */}
            <nav className="tv-nav-inner" aria-label="Điều hướng thư viện số">
              <ul className="tv-nav-list">
                {NAV_ITEMS.map(item => (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.end}
                      className={({ isActive }) =>
                        `tv-nav-link${isActive ? ' active' : ''}`
                      }
                    >
                      {item.label}
                    </NavLink>
                  </li>
                ))}
              </ul>

              {isAuthenticated && displayName ? (
                <Link
                  to={libraryPath('app')}
                  className="tv-nav-cta"
                  title={`Đang đăng nhập: ${displayName}${roleLabel ? ` · ${roleLabel}` : ''}`}
                >
                  <User size={16} aria-hidden="true" />
                  <span>{roleLabel ? `${displayName} (${roleLabel})` : displayName}</span>
                </Link>
              ) : (
                <Link to={loginTo} state={loginState} className="tv-nav-cta">
                  <LogIn size={16} aria-hidden="true" />
                  <span>Đăng nhập</span>
                </Link>
              )}
            </nav>

            {/* Mobile header bar */}
            <div className="tv-mobile-bar">
              <Link
                to={libraryPath('/')}
                className="tv-mobile-brand"
                onClick={() => setMobileMenuOpen(false)}
              >
                <img src="/thu-vien/logo.jpg" alt={`Logo ${SCHOOL_NAME}`} />
                <div className="tv-mobile-brand-text">
                  <span>Thư viện</span>
                  <span>{SCHOOL_NAME}</span>
                </div>
              </Link>

              <button
                type="button"
                className="tv-mobile-toggle"
                aria-label={mobileMenuOpen ? 'Đóng trình đơn' : 'Mở trình đơn'}
                aria-expanded={mobileMenuOpen}
                aria-controls="tv-mobile-nav-drawer"
                onClick={() => setMobileMenuOpen(open => !open)}
              >
                {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
              </button>
            </div>
          </div>

          {mobileMenuOpen && (
            <nav
              id="tv-mobile-nav-drawer"
              className="tv-mobile-drawer"
              aria-label="Trình đơn di động"
            >
              <div className="tv-mobile-drawer-links">
                {NAV_ITEMS.map(item => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) => (isActive ? 'active' : '')}
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    {item.label}
                  </NavLink>
                ))}
                <NavLink
                  to={libraryPath('sach-giao-khoa')}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  Sách giáo khoa 10–12
                </NavLink>
                <NavLink
                  to={libraryPath('tai-lieu-thpt')}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  Học liệu THPT
                </NavLink>
              </div>

              <div className="tv-mobile-drawer-actions">
                {isAuthenticated && displayName ? (
                  <Link
                    to={libraryPath('app')}
                    className="tv-mobile-btn-primary"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    <BookOpen size={16} aria-hidden="true" />
                    <span>
                      {displayName}
                      {roleLabel ? ` (${roleLabel})` : ''}
                    </span>
                  </Link>
                ) : (
                  <Link
                    to={loginTo}
                    state={loginState}
                    className="tv-mobile-btn-primary"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    <LogIn size={16} aria-hidden="true" />
                    <span>Đăng nhập</span>
                  </Link>
                )}

                <a href="/" className="tv-mobile-btn-secondary">
                  <ExternalLink size={15} aria-hidden="true" />
                  <span>Cổng trường</span>
                </a>
              </div>
            </nav>
          )}
        </div>
      </header>

      <main className="tv-main">
        <Outlet />
      </main>

      <footer className="footer">
        <div className="tv-container tv-footer-inner">
          <h2 className="footer-school-name">{SCHOOL_NAME}</h2>
          <div className="tv-footer-grid">
            <div className="tv-footer-contact">
              <p>Địa chỉ: {SCHOOL_ADDRESS}</p>
              <p>
                <a href="/lienhe">Liên hệ trên cổng trường</a>
              </p>
              <p className="tv-footer-small">
                Nguồn địa chỉ:{' '}
                <a
                  href="https://baocaonhanh.hcm.edu.vn/csgd/phuong/so"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Cổng Báo cáo nhanh · Sở GD&amp;ĐT TP.HCM
                </a>
              </p>
            </div>
            <div className="tv-footer-right">
              <span>Thư viện số · </span>
              <Link to={libraryPath('gioi-thieu')}>{SCHOOL_NAME}</Link>
            </div>
          </div>
        </div>
      </footer>

      <aside className="school-assistant" aria-label="Hỗ trợ thư viện">
        {helpOpen && (
          <div id="school-help-panel" className="school-help-panel">
            <h2>Hỗ trợ thư viện</h2>
            <Link to={libraryPath('huong-dan/tra-cuu')} onClick={() => setHelpOpen(false)}>
              Tìm sách
            </Link>
            <Link to={libraryPath('huong-dan/muon-doc')} onClick={() => setHelpOpen(false)}>
              Mượn và đọc
            </Link>
            <Link
              to={libraryPath('huong-dan/cau-hoi-thuong-gap')}
              onClick={() => setHelpOpen(false)}
            >
              Câu hỏi thường gặp
            </Link>
          </div>
        )}
        <button
          type="button"
          className="school-assistant-toggle"
          aria-expanded={helpOpen}
          aria-controls="school-help-panel"
          onClick={() => setHelpOpen(open => !open)}
        >
          <span className="school-assistant-icon" aria-hidden="true">
            <MessageCircle size={20} />
          </span>
          <span className="school-assistant-label">
            Hỗ trợ thư viện
            <small>Hướng dẫn sử dụng</small>
          </span>
        </button>
      </aside>
    </div>
  );
};
