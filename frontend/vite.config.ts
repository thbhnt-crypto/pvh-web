import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import type { IncomingMessage } from 'node:http';

const backend = `http://127.0.0.1:${process.env.SERVER_PORT || '8080'}`;
// Trang chính + thư viện của phan-van-hon-local (Node, cổng 8800; thư viện đi qua cầu nối /thu-vien-so/).
const schoolSite = `http://127.0.0.1:${process.env.SCHOOL_SITE_PORT || '8800'}`;

// Đường dẫn do React phục vụ. Mọi đường dẫn khác (/, /lienhe, /api/home, /thu-vien-so/…) đi sang trang chính.
// Xem docs/implementation/KE-HOACH-1-THIET-KE-HE-THONG.md, mục 4.0.
const reactRoutes = [
  '/login', '/dang-ky-phu-huynh', '/quen-mat-khau', '/dat-lai-mat-khau', '/xac-thuc-email',
  '/doi-mat-khau-bat-buoc', '/portal', '/admin', '/ho-so',
  // Trang React công khai cũ: React tự chuyển hướng sang trang tương ứng của trang chính.
  '/gioi-thieu', '/tin-tuc', '/thu-vien', '/tuyen-sinh', '/lien-he', '/dich-vu-cong',
  // Thư viện số React mới (đang phát triển song song với /thu-vien-so/ cũ).
  '/thu-vien-moi',
];
// Tài nguyên của React (bản build ở /_app/, file trong frontend/public) và đường dẫn nội bộ của Vite khi dev.
const reactFiles = ['/_app/', '/images/', '/favicon.svg', '/icons.svg', '/logo.png', '/@', '/src/', '/node_modules/', '/__vite'];

function servedByReact(url: string): boolean {
  const path = url.split('?')[0];
  if (path === '/index.html') return true;
  if (reactFiles.some(prefix => path.startsWith(prefix))) return true;
  return reactRoutes.some(route => path === route || path.startsWith(route + '/'));
}

const proxy = {
  '/api/v1': { target: backend, changeOrigin: true },
  '/actuator': { target: backend, changeOrigin: true },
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
