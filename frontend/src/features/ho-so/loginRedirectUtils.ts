import {
  LIBRARY_BASE,
  LIBRARY_CANONICAL_BASE,
  LIBRARY_LEGACY_DEV_BASE,
} from '../thu-vien/constants';

const REACT_ROUTE_PREFIXES = Array.from(
  new Set([
    '/portal',
    '/admin',
    '/ho-so',
    LIBRARY_BASE,
    LIBRARY_LEGACY_DEV_BASE,
    LIBRARY_CANONICAL_BASE,
    '/dich-vu-cong',
    '/dang-ky-phu-huynh',
    '/quen-mat-khau',
    '/dat-lai-mat-khau',
    '/xac-thuc-email',
    '/doi-mat-khau-bat-buoc',
  ]),
);

function isSafeInternalPath(candidate: string | null | undefined): candidate is string {
  if (!candidate) return false;
  const trimmed = candidate.trim();
  if (!trimmed.startsWith('/')) return false;
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return false;
  for (let i = 0; i < trimmed.length; i += 1) {
    const code = trimmed.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return false;
  }
  try {
    const parsed = new URL(trimmed, 'http://pvh.local');
    if (parsed.origin !== 'http://pvh.local') return false;
    if (parsed.pathname === '/login' || parsed.pathname.startsWith('/login/')) return false;
    return `${parsed.pathname}${parsed.search}${parsed.hash}` === trimmed;
  } catch {
    return false;
  }
}

export function resolveSafeRedirect(
  search: string,
  stateFrom?: { pathname?: string; search?: string; hash?: string } | null
): string {
  const params = new URLSearchParams(search);
  const redirectParam = params.get('redirect');
  if (isSafeInternalPath(redirectParam)) {
    return redirectParam;
  }
  if (stateFrom?.pathname) {
    const combined = `${stateFrom.pathname}${stateFrom.search || ''}${stateFrom.hash || ''}`;
    if (isSafeInternalPath(combined)) {
      return combined;
    }
  }
  return '/portal';
}

export function isReactInternalDestination(target: string): boolean {
  const pathOnly = target.split('?')[0].split('#')[0];
  if (pathOnly === '/') return true;
  return REACT_ROUTE_PREFIXES.some((prefix) => pathOnly === prefix || pathOnly.startsWith(`${prefix}/`));
}
