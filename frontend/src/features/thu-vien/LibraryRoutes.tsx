import { Navigate, Route, Routes } from 'react-router-dom';
import { LibraryLayout } from './components/LibraryLayout';
import { LibraryHomePage } from './pages/LibraryHomePage';
import { LibraryCatalogPage } from './pages/LibraryCatalogPage';
import { LibraryBookDetailPage } from './pages/LibraryBookDetailPage';
import { LibraryPlaceholderPage } from './pages/LibraryPlaceholderPage';

/**
 * Thư viện số dựng lại bằng React (Kế hoạch 1, mục 4.0, bước 3).
 * Phát triển song song tại /thu-vien-moi/* theo đúng cấu trúc đường dẫn bản cũ.
 * Thư mục frontend/src/features/thu-vien/** do Antigravity phụ trách (AGY-T01).
 */
export function LibraryRoutes() {
  return (
    <Routes>
      <Route element={<LibraryLayout />}>
        <Route index element={<LibraryHomePage />} />
        <Route path="tra-cuu-truc-tuyen" element={<LibraryCatalogPage />} />
        <Route path="tra-cuu-truc-tuyen/:id" element={<LibraryBookDetailPage />} />
        <Route path="sach/:id" element={<LibraryBookDetailPage />} />

        {/* Các trang sẽ hoàn thiện ở AGY-T02 */}
        <Route path="doc-sach/:id" element={<LibraryPlaceholderPage section="reader" />} />
        <Route path="sach-giao-khoa" element={<LibraryPlaceholderPage section="textbooks" />} />
        <Route path="sach-giao-khoa/:id" element={<LibraryPlaceholderPage section="textbooks" />} />
        <Route
          path="sach-giao-khoa/:id/doc"
          element={<LibraryPlaceholderPage section="textbooks" />}
        />
        <Route path="tai-lieu-thpt" element={<LibraryPlaceholderPage section="resources" />} />
        <Route path="tai-lieu-thpt/:id" element={<LibraryPlaceholderPage section="resources" />} />
        <Route
          path="tai-lieu-thpt/:id/doc"
          element={<LibraryPlaceholderPage section="resources" />}
        />
        <Route path="gioi-thieu" element={<LibraryPlaceholderPage section="about" />} />
        <Route path="huong-dan" element={<LibraryPlaceholderPage section="guides" />} />
        <Route path="huong-dan/:slug" element={<LibraryPlaceholderPage section="guides" />} />
        <Route
          path="danh-muc/tin-tuc-su-kien"
          element={<LibraryPlaceholderPage section="news" />}
        />
        <Route path="hoat-dong-thu-vien" element={<LibraryPlaceholderPage section="news" />} />
        <Route path="tin-thpt/:id" element={<LibraryPlaceholderPage section="news" />} />
        <Route path="app" element={<LibraryPlaceholderPage section="account" />} />

        {/* Tài khoản riêng của bản cũ chuyển sang tài khoản trường dùng chung */}
        <Route path="app/login" element={<Navigate to="/login" replace />} />
        <Route path="quen-mat-khau" element={<Navigate to="/quen-mat-khau" replace />} />
        <Route path="tai-khoan/bao-mat" element={<Navigate to="/ho-so" replace />} />
        <Route path="quan-tri" element={<Navigate to="/portal/thu-vien" replace />} />

        <Route path="*" element={<LibraryPlaceholderPage section="notfound" />} />
      </Route>
    </Routes>
  );
}
