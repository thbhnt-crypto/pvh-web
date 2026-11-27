import { Routes, Route } from 'react-router-dom';

/**
 * Thư viện số dựng lại bằng React (Kế hoạch 1, mục 4.0, bước 3).
 * Đang phát triển ở /thu-vien-moi/* — /thu-vien-so/* vẫn là bản cũ cho tới khi bản React đạt kiểm tra.
 * Thư mục frontend/src/features/thu-vien/** do Antigravity phụ trách (docs/coordination/2026-11-27).
 */
export function LibraryRoutes() {
  return (
    <Routes>
      <Route path="*" element={<p style={{ padding: 24 }}>Thư viện React đang được dựng lại.</p>} />
    </Routes>
  );
}
