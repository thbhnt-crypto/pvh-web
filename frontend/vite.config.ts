import { defineConfig, type Plugin } from 'vitest/config';
import type { ProxyOptions } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';

const backend = `http://127.0.0.1:${process.env.SERVER_PORT || '8080'}`;

// CLAUDE-M5 (KH1 mục 4.0 bước 3, quyết định số 8): trang chính HTML được phục vụ TRỰC TIẾP từ thư mục
// phan-van-hon-local/web-chinh/public (không còn tiến trình Node 8800); thư viện số là React tại /thu-vien-so/*
// (không còn Python 5180). Đặt SCHOOL_SITE=node để quay về cách cũ (proxy sang Node 8800) khi cần đối chiếu.
const legacySchoolSite = process.env.SCHOOL_SITE === 'node';
const schoolSite = `http://127.0.0.1:${process.env.SCHOOL_SITE_PORT || '8800'}`;
const schoolDir = resolve(
  process.env.SCHOOL_SITE_DIR || fileURLToPath(new URL('../phan-van-hon-local/web-chinh/public', import.meta.url)),
);

// Đường dẫn do React phục vụ (khớp cả nhánh con).
const reactRoutes = [
  '/login', '/dang-ky-phu-huynh', '/quen-mat-khau', '/dat-lai-mat-khau', '/xac-thuc-email',
  '/doi-mat-khau-bat-buoc', '/portal', '/admin', '/ho-so', '/dich-vu-cong',
  '/tuyen-sinh/xac-nhan-nhap-hoc',
  // Thư viện số React: /thu-vien-so/* là địa chỉ chính thức; /thu-vien-moi/* chỉ còn chuyển hướng.
  '/thu-vien-so', '/thu-vien-moi',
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

// Đường dẫn trang của trang chính → index.html của trang chính (chép đúng quy tắc của web-chinh/worker/index.js).
const schoolPagePattern = /^\/(?:[a-z0-9-]+\/c\/\d+|van-ban\/vbplus\/\d+\/0\/0\/0|tuyen-truyen-hoc-duong\/?|lienhe|lichcongtac|Timkiem|sodo|tin-moi|thongbao|thumoi|bacongkhai|Thuvienanh|cocautochuc|DSLichCongTacTuan|Hoidap|HoiDaPost\.aspx|bando|CongKhaiCoSoGiaoDuc|Thutuchanhchinh|videocate|rss)?$/i;
const schoolArticlePattern = /\/(?:ct|ctfull|vbct|vbctmb)\/(\d+)\/(\d+)\/?$/;
const schoolMime: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
};

function schoolFile(rawUrl: string): string | null {
  const path = rawUrl.split('?')[0].split('#')[0];
  if (servedByReact(path) || path.startsWith('/api/') || path.startsWith('/actuator')) return null;
  if (schoolPagePattern.test(path) || schoolArticlePattern.test(path)) return join(schoolDir, 'index.html');
  let decoded: string;
  try { decoded = decodeURIComponent(path); } catch { return null; }
  const candidate = normalize(join(schoolDir, decoded));
  if (!candidate.startsWith(schoolDir + sep) || !schoolMime[extname(candidate).toLowerCase()]) return null;
  return existsSync(candidate) && statSync(candidate).isFile() ? candidate : null;
}

function serveSchoolSite(req: IncomingMessage, res: ServerResponse, next: () => void) {
  if (!['GET', 'HEAD'].includes(req.method || 'GET')) return next();
  const file = schoolFile(req.url || '/');
  if (!file) return next();
  const type = schoolMime[extname(file).toLowerCase()];
  const binary = !/^(text\/|application\/json)/.test(type);
  res.statusCode = 200;
  res.setHeader('Content-Type', type);
  res.setHeader('Cache-Control', binary ? 'public, max-age=3600' : 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(req.method === 'HEAD' ? undefined : readFileSync(file));
}

// Minh chứng nghiệm thu (ảnh, video, gallery) xem qua web: /nghiem-thu/* → docs/acceptance/2026-11-28/*.
// Chỉ phục vụ tệp trong thư mục đó (chặn thoát thư mục), hỗ trợ Range để tua video.
const acceptanceDir = resolve(fileURLToPath(new URL('../docs/acceptance/2026-11-28', import.meta.url)));
const acceptanceMime: Record<string, string> = { ...schoolMime, '.webm': 'video/webm', '.mp4': 'video/mp4', '.md': 'text/markdown; charset=utf-8' };

function serveAcceptance(req: IncomingMessage, res: ServerResponse, next: () => void) {
  if (!['GET', 'HEAD'].includes(req.method || 'GET')) return next();
  const raw = (req.url || '/').split('?')[0].split('#')[0];
  if (!raw.startsWith('/nghiem-thu')) return next();
  if (raw === '/nghiem-thu' || raw === '/nghiem-thu/') { res.statusCode = 302; res.setHeader('Location', '/nghiem-thu/gallery.html'); res.end(); return; }
  let decoded: string;
  try { decoded = decodeURIComponent(raw.slice('/nghiem-thu'.length)); } catch { return next(); }
  const file = normalize(join(acceptanceDir, decoded));
  const type = acceptanceMime[extname(file).toLowerCase()];
  if (!file.startsWith(acceptanceDir + sep) || !type || !existsSync(file) || !statSync(file).isFile()) return next();
  const size = statSync(file).size;
  res.setHeader('Content-Type', type);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-cache');
  const range = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || ''));
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start >= size || start > end) { res.statusCode = 416; res.setHeader('Content-Range', `bytes */${size}`); res.end(); return; }
    res.statusCode = 206;
    res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
    res.setHeader('Content-Length', String(end - start + 1));
    if (req.method === 'HEAD') { res.end(); return; }
    createReadStream(file, { start, end }).pipe(res);
    return;
  }
  res.statusCode = 200;
  res.setHeader('Content-Length', String(size));
  if (req.method === 'HEAD') { res.end(); return; }
  createReadStream(file).pipe(res);
}

function schoolSiteStatic(): Plugin {
  return {
    name: 'pvh-school-site-static',
    configureServer(server) { server.middlewares.use(serveAcceptance); if (!legacySchoolSite) server.middlewares.use(serveSchoolSite); },
    configurePreviewServer(server) { server.middlewares.use(serveAcceptance); if (!legacySchoolSite) server.middlewares.use(serveSchoolSite); },
  };
}

// API của trang chính HTML (bản Node cũ ở /api/*) → backend Java /api/v1/portal/* (CODEX-M1, khớp 35/35).
// Đặt PORTAL_API=node để quay về bản Node khi cần đối chiếu.
const portalApiToJava = process.env.PORTAL_API !== 'node';
const portalApi: Record<string, ProxyOptions> = portalApiToJava
  ? {
      '^/api/(home|category|article|search|service|document|source-photo|questions)(/|\\?|$)': {
        target: backend,
        changeOrigin: true,
        rewrite: (path: string) => path.replace(/^\/api\//, '/api/v1/portal/'),
      },
    }
  : {};

const legacyProxy: Record<string, ProxyOptions> = legacySchoolSite
  ? {
      // Chỉ dùng khi SCHOOL_SITE=node: mọi đường dẫn không phải React đi sang Node 8800 (giữ Host).
      '^/(?!api/v1|actuator).*': {
        target: schoolSite,
        changeOrigin: false,
        bypass: (req: IncomingMessage) => (servedByReact(req.url || '/') ? req.url : undefined),
      },
    }
  : {};

const proxy = {
  '/api/v1': { target: backend, changeOrigin: true },
  '/actuator': { target: backend, changeOrigin: true },
  ...portalApi,
  ...legacyProxy,
};

// https://vite.dev/config/
export default defineConfig({
  plugins: [schoolSiteStatic(), react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    // Không dùng /assets/ vì trang chính của phan-van-hon-local đã dùng đường dẫn này.
    assetsDir: '_app',
    emptyOutDir: true,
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
