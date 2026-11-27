import { Navigate, Route, Routes } from 'react-router-dom';
import { LibraryLayout } from './components/LibraryLayout';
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

/**
 * Thư viện số dựng lại bằng React (Kế hoạch 1, mục 4.0, bước 3).
 * Phát triển song song tại /thu-vien-moi/* theo đúng cấu trúc đường dẫn bản cũ.
 * Hoàn thiện trọn mốc AGY-M1 (phần A–E) bởi Antigravity.
 */
export function LibraryRoutes() {
  return (
    <Routes>
      <Route element={<LibraryLayout />}>
        <Route index element={<LibraryHomePage />} />
        <Route path="tra-cuu-truc-tuyen" element={<LibraryCatalogPage />} />
        <Route path="tra-cuu-truc-tuyen/:id" element={<LibraryBookDetailPage />} />
        <Route path="sach/:id" element={<LibraryBookDetailPage />} />
        <Route path="doc-sach/:id" element={<LibraryBookReaderPage />} />
        <Route path="doc/:id" element={<LibraryBookReaderPage />} />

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
        <Route path="hoat-dong-thu-vien" element={<LibraryNewsPage mode="activity" />} />
        <Route path="tin-thpt/:id" element={<LibraryNewsDetailPage />} />

        {/* Tài khoản dùng chung tài khoản trường (không còn đăng ký/đăng nhập/quản trị riêng) */}
        <Route path="app" element={<LibraryAccountPage />} />
        <Route path="tai-khoan" element={<Navigate to="/thu-vien-moi/app" replace />} />
        <Route path="app/login" element={<Navigate to="/login" replace />} />
        <Route path="dang-nhap" element={<Navigate to="/login" replace />} />
        <Route path="quen-mat-khau" element={<Navigate to="/quen-mat-khau" replace />} />
        <Route path="tai-khoan/bao-mat" element={<Navigate to="/ho-so" replace />} />
        <Route path="quan-tri" element={<Navigate to="/portal/thu-vien" replace />} />

        <Route path="*" element={<LibraryNotFoundPage />} />
      </Route>
    </Routes>
  );
}
