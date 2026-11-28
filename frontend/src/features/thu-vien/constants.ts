/**
 * Đường dẫn gốc duy nhất của phân hệ Thư viện số React (AGY-M5 Phần A).
 *
 * - Trong thời gian phát triển song song (trước khi `CLAUDE-M5` gỡ cầu nối `/thu-vien-so` khỏi
 *   `vite.config.ts` / `nginx.conf` và tắt dịch vụ Python), `LIBRARY_BASE` đặt là `'/thu-vien-moi'`.
 * - Khi chuyển hẳn ở `CLAUDE-M5`, chỉ cần đổi duy nhất hằng `LIBRARY_BASE` bên dưới thành
 *   `'/thu-vien-so'`: toàn bộ `<Route>`, `<Link>`, `navigate()`, `?redirect=`, trình đọc và bộ kiểm
 *   thử Vitest / Playwright E2E sẽ chạy ở `/thu-vien-so/*`, đồng thời mọi đường dẫn cũ `/thu-vien-moi/*`
 *   tự động chuyển hướng sang `/thu-vien-so/*`.
 */
export const LIBRARY_LEGACY_DEV_BASE = '/thu-vien-moi';
export const LIBRARY_CANONICAL_BASE = '/thu-vien-so';

export const LIBRARY_BASE: string = LIBRARY_CANONICAL_BASE; // CLAUDE-M5: chuyển hẳn sang /thu-vien-so

/**
 * Ghép đường dẫn con vào `LIBRARY_BASE` chuẩn hóa dấu gạch chéo.
 * - `libraryPath()` hoặc `libraryPath('/')` -> `${LIBRARY_BASE}/`
 * - `libraryPath('tra-cuu-truc-tuyen')` -> `${LIBRARY_BASE}/tra-cuu-truc-tuyen`
 */
export function libraryPath(subPath = '', base: string = LIBRARY_BASE): string {
  const cleanBase = base.endsWith('/') ? base.slice(0, -1) : base;
  if (!subPath || subPath === '/') {
    return `${cleanBase}/`;
  }
  const normalized = subPath.startsWith('/') ? subPath : `/${subPath}`;
  return `${cleanBase}${normalized}`;
}

/**
 * Tạo biểu thức chính quy khớp URL của trang con thư viện cho kiểm thử E2E / router.
 */
export function libraryUrlRegex(subPattern = '', base: string = LIBRARY_BASE): RegExp {
  const escapedBase = (base.endsWith('/') ? base.slice(0, -1) : base).replace(
    /[.*+?^${}()|[\]\\]/g,
    '\\$&',
  );
  if (!subPattern || subPattern === '/') {
    return new RegExp(`${escapedBase}\\/?(?:\\?.*)?$`);
  }
  const cleanSub = subPattern.startsWith('\\/')
    ? subPattern
    : subPattern.startsWith('/')
      ? `\\/${subPattern.slice(1)}`
      : `\\/${subPattern}`;
  return new RegExp(`${escapedBase}${cleanSub}`);
}

/**
 * Chuẩn hóa tham số `?tiep=` hoặc `?next=` từ trang đăng nhập thư viện Python cũ
 * sang đường dẫn nội bộ hợp lệ dưới `LIBRARY_BASE`.
 */
export function resolveLegacyLibraryNextPath(
  search: string,
  base: string = LIBRARY_BASE,
): string {
  const params = new URLSearchParams(search);
  const raw = (params.get('next') || params.get('tiep') || '').trim();
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) {
    return libraryPath('app', base);
  }

  let parsed: URL;
  try {
    parsed = new URL(raw, 'http://pvh.local');
    if (parsed.origin !== 'http://pvh.local') {
      return libraryPath('app', base);
    }
  } catch {
    return libraryPath('app', base);
  }

  let stripped = parsed.pathname;
  for (const prefix of [LIBRARY_CANONICAL_BASE, LIBRARY_LEGACY_DEV_BASE, base]) {
    if (stripped === prefix) {
      stripped = '/';
      break;
    }
    if (stripped.startsWith(`${prefix}/`)) {
      stripped = stripped.slice(prefix.length);
      break;
    }
  }

  const suffix = `${parsed.search}${parsed.hash}`;

  if (stripped === '/' || stripped === '/tai-khoan' || stripped === '/app') {
    return `${libraryPath('app', base)}${suffix}`;
  }
  const docAlias = /^\/doc\/(\d{1,10})$/.exec(stripped);
  if (docAlias) {
    return `${libraryPath(`doc-sach/${docAlias[1]}`, base)}${suffix}`;
  }
  if (
    /^\/(?:sach|doc-sach)\/\d{1,10}$/.test(stripped) ||
    /^\/sach-giao-khoa(?:\/\d{1,14}(?:\/doc)?)?$/.test(stripped) ||
    /^\/tai-lieu-thpt(?:\/[a-z0-9-]+(?:\/doc)?)?$/.test(stripped) ||
    stripped === '/tra-cuu-truc-tuyen' ||
    /^\/huong-dan(?:\/[a-z0-9-]+)?$/.test(stripped) ||
    stripped === '/danh-muc/tin-tuc-su-kien' ||
    stripped === '/hoat-dong-thu-vien' ||
    /^\/tin-thpt\/[0-9a-f]{8,32}$/i.test(stripped) ||
    stripped === '/gioi-thieu'
  ) {
    return `${libraryPath(stripped, base)}${suffix}`;
  }
  return libraryPath('app', base);
}
