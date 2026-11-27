import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import type { IncomingMessage } from 'node:http';

const backend = `http://127.0.0.1:${process.env.SERVER_PORT || '8080'}`;
// Trang chính + thư viện của phan-van-hon-local (Node, cổng 8800; thư viện đi qua cầu nối /thu-vien-so/).
const schoolSite = `http://127.0.0.1:${process.env.SCHOOL_SITE_PORT || '8800'}`;

// Đường dẫn do React phục vụ. Mọi đường dẫn khác (/, /lienhe, /api/home, /thu-vien-so/…) đi sang trang chính.
// Xem docs/implementation/KE-HOACH-1-THIET-KE-HE-THONG.md, mục 4.0.
// Khớp cả nhánh con (/portal, /portal/...).
const reactRoutes = [
  '/login', '/dang-ky-phu-huynh', '/quen-mat-khau', '/dat-lai-mat-khau', '/xac-thuc-email',
  '/doi-mat-khau-bat-buoc', '/portal', '/admin', '/ho-so', '/dich-vu-cong',
  // Thư viện số React mới (đang phát triển song song với /thu-vien-so/ cũ).
  '/thu-vien-moi',
];
// Trang React công khai cũ, React tự chuyển hướng sang trang chính. CHỈ khớp chính xác vì trang chính có
// đường dẫn con trùng tiền tố (ví dụ /gioi-thieu/c/99749 là chuyên mục của trang chính).
const reactExactRoutes = ['/gioi-thieu', '/tin-tuc', '/thu-vien', '/tuyen-sinh', '/lien-he'];
// Tài nguyên của React (bản build ở /_app/, file trong frontend/public) và đường dẫn nội bộ của Vite khi dev.
const reactFiles = ['/_app/', '/images/', '/thu-vien/', '/favicon.svg', '/icons.svg', '/logo.png', '/@', '/src/', '/node_modules/', '/__vite'];

function servedByReact(url: string): boolean {
  const path = url.split('?')[0];
  if (path === '/index.html') return true;
  if (reactFiles.some(prefix => path.startsWith(prefix))) return true;
  if (reactExactRoutes.some(route => path === route || path === route + '/')) return true;
  return reactRoutes.some(route => path === route || path.startsWith(route + '/'));
}

// API của trang chính HTML (bản Node cũ ở /api/*) → backend Java /api/v1/portal/* (CODEX-M1, khớp 35/35).
// Đặt PORTAL_API=node để quay về bản Node khi cần đối chiếu.
const portalApiToJava = process.env.PORTAL_API !== 'node';
const portalApi = portalApiToJava
  ? {
      '^/api/(home|category|article|search|service|document|source-photo|questions)(/|\\?|$)': {
        target: backend,
        changeOrigin: true,
        rewrite: (path: string) => path.replace(/^\/api\//, '/api/v1/portal/'),
      },
    }
  : {};

const proxy = {
  '/api/v1': { target: backend, changeOrigin: true },
  '/actuator': { target: backend, changeOrigin: true },
  ...portalApi,
  // Giữ nguyên Host (127.0.0.1:5173) để trang chính và thư viện tạo liên kết đúng địa chỉ đang mở.
  '^/(?!api/v1|actuator).*': {
    target: schoolSite,
    changeOrigin: false,
    bypass: (req: IncomingMessage) => (servedByReact(req.url || '/') ? req.url : undefined),
  },
};

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    // Không dùng /assets/ vì trang chính của phan-van-hon-local đã dùng đường dẫn này.
    assetsDir: '_app',
  },
  server: { port: Number(process.env.FRONTEND_PORT || 5173), proxy },
  preview: { proxy },
  test: {
    maxWorkers: 1,
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
