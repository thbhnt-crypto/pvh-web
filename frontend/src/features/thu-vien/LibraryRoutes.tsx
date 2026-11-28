import { Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { SchoolSiteRedirect } from '@/components/layout/SchoolSiteRedirect';
import { LibraryLayout } from './components/LibraryLayout';
import {
  LIBRARY_BASE,
  LIBRARY_LEGACY_DEV_BASE,
  libraryPath,
  resolveLegacyLibraryNextPath,
} from './constants';
import { LibraryHomePage } from './pages/LibraryHomePage';
import { LibraryCatalogPage } from './pages/LibraryCatalogPage';
import { LibraryBookDetailPage } from './pages/LibraryBookDetailPage';
import { LibraryBookReaderPage } from './pages/LibraryBookReaderPage';
import { LibraryTextbooksPage } from './pages/LibraryTextbooksPage';
import { LibraryTextbookDetailPage } from './pages/LibraryTextbookDetailPage';
import { LibraryTextbookReaderPage } from './pages/LibraryTextbookReaderPage';
import { LibraryResourcesPage } from './pages/LibraryResourcesPage';
import { LibraryResourceDetailPage } from './pages/LibraryResourceDetailPage';
import { LibraryAboutPage } from './pages/LibraryAboutPage';
import { LibraryGuidesPage } from './pages/LibraryGuidesPage';
import { LibraryNewsPage } from './pages/LibraryNewsPage';
import { LibraryNewsDetailPage } from './pages/LibraryNewsDetailPage';
import { LibraryAccountPage } from './pages/LibraryAccountPage';
import { LibraryNotFoundPage } from './pages/LibraryNotFoundPage';

function LegacyAccountRedirect() {
  const location = useLocation();
  return <Navigate to={`${libraryPath('app')}${location.search}${location.hash}`} replace />;
}

function LegacyDocRedirect() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  if (!id || !/^\d{1,10}$/.test(id)) {
    return <Navigate to={libraryPath('tra-cuu-truc-tuyen')} replace />;
  }
  return (
    <Navigate
      to={`${libraryPath(`doc-sach/${id}`)}${location.search}${location.hash}`}
      replace
    />
  );
}

function LegacyBookOrCatalogEntry() {
  const { id } = useParams<{ id: string }>();
  if (!id || !/^\d{1,10}$/.test(id)) {
    return <Navigate to={libraryPath('tra-cuu-truc-tuyen')} replace />;
  }
  return <LibraryBookDetailPage />;
}

function LegacyLibraryLoginRedirect() {
  const location = useLocation();
  const nextPath = resolveLegacyLibraryNextPath(location.search);
  return <Navigate to={`/login?redirect=${encodeURIComponent(nextPath)}`} replace />;
}

/**
 * Chuyển hướng tự động từ `/thu-vien-moi/*` sang `LIBRARY_BASE/*` khi `LIBRARY_BASE` được chuyển hẳn
 * sang `/thu-vien-so` ở `CLAUDE-M5` (giữ nguyên đường dẫn con, query string và hash).
 */
export function LibraryLegacyBaseRedirect({ targetBase = LIBRARY_BASE }: { targetBase?: string }) {
  const location = useLocation();
  const rest = location.pathname.startsWith(LIBRARY_LEGACY_DEV_BASE)
    ? location.pathname.slice(LIBRARY_LEGACY_DEV_BASE.length)
    : '';
  const destination = `${libraryPath(rest || '/', targetBase)}${location.search}${location.hash}`;
  return <Navigate to={destination} replace />;
}

/**
 * Thư viện số dựng lại bằng React (Kế hoạch 1, mục 4.0, bước 3).
 * Đường dẫn gốc lấy từ hằng duy nhất `LIBRARY_BASE` trong `./constants`.
 */
export function LibraryRoutes() {
  return (
    <Routes>
      <Route element={<LibraryLayout />}>
        <Route index element={<LibraryHomePage />} />
        <Route path="tra-cuu-truc-tuyen" element={<LibraryCatalogPage />} />
        <Route path="tra-cuu-truc-tuyen/:id" element={<LegacyBookOrCatalogEntry />} />
        <Route
          path="tra-cuu-truc-tuyen/*"
          element={<Navigate to={libraryPath('tra-cuu-truc-tuyen')} replace />}
        />
        <Route
          path="app/doc-sach/*"
          element={<Navigate to={libraryPath('tra-cuu-truc-tuyen')} replace />}
        />
        <Route path="sach/:id" element={<LibraryBookDetailPage />} />
        <Route path="doc-sach/:id" element={<LibraryBookReaderPage />} />
        <Route path="doc/:id" element={<LegacyDocRedirect />} />

        {/* Sách giáo khoa 10-12 */}
        <Route path="sach-giao-khoa" element={<LibraryTextbooksPage />} />
        <Route path="sach-giao-khoa/:id" element={<LibraryTextbookDetailPage />} />
        <Route path="sach-giao-khoa/:id/doc" element={<LibraryTextbookReaderPage />} />

        {/* Học liệu tham khảo THPT (OpenStax) */}
        <Route path="tai-lieu-thpt" element={<LibraryResourcesPage />} />
        <Route path="tai-lieu-thpt/:id" element={<LibraryResourceDetailPage />} />
        <Route path="tai-lieu-thpt/:id/doc" element={<LibraryResourceDetailPage reading />} />

        {/* Giới thiệu, hướng dẫn, tin tức & hoạt động */}
        <Route path="gioi-thieu" element={<LibraryAboutPage />} />
        <Route path="huong-dan" element={<LibraryGuidesPage />} />
        <Route path="huong-dan/:slug" element={<LibraryGuidesPage />} />
        <Route path="danh-muc/tin-tuc-su-kien" element={<LibraryNewsPage mode="all" />} />
        <Route
          path="danh-muc/*"
          element={<Navigate to={libraryPath('danh-muc/tin-tuc-su-kien')} replace />}
        />
        <Route path="hoat-dong-thu-vien" element={<LibraryNewsPage mode="activity" />} />
        <Route
          path="hoat-dong-thu-vien/*"
          element={<Navigate to={libraryPath('danh-muc/tin-tuc-su-kien')} replace />}
        />
        <Route path="tin-thpt/:id" element={<LibraryNewsDetailPage />} />
        <Route path="lienhe" element={<SchoolSiteRedirect to="/lienhe" />} />

        {/* Tài khoản dùng chung tài khoản trường (không còn đăng ký/đăng nhập/quản trị riêng) */}
        <Route path="app" element={<LibraryAccountPage />} />
        <Route path="tai-khoan" element={<LegacyAccountRedirect />} />
        <Route path="app/login" element={<LegacyLibraryLoginRedirect />} />
        <Route path="dang-nhap" element={<LegacyLibraryLoginRedirect />} />
        <Route path="quen-mat-khau" element={<Navigate to="/quen-mat-khau" replace />} />
        <Route path="tai-khoan/bao-mat" element={<Navigate to="/ho-so" replace />} />
        <Route path="quan-tri" element={<Navigate to="/portal/thu-vien" replace />} />

        <Route path="*" element={<LibraryNotFoundPage />} />
      </Route>
    </Routes>
  );
}
