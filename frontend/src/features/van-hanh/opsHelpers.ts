import { ApiError } from '@/types/api';
import type { Principal } from '@/types/auth';

export const OPS_PAGE_STYLE = `
  .pvh-ops-page .ant-card-head-wrapper { flex-wrap: wrap; gap: 8px; }
  .pvh-ops-page .ant-card-head-title,
  .pvh-ops-page .ant-card-extra { white-space: normal; min-width: 0; max-width: 100%; }
  .pvh-ops-page .ant-descriptions-view,
  .pvh-ops-page .ant-tabs-nav-wrap { overflow-x: auto; }
  .pvh-ops-page code { word-break: break-all; }
`;

export const STAFF_ROLE_IDS = [
  'principal',
  'hieu_truong',
  'pho_hieu_truong',
  'giao_vu',
  'van_phong',
  'giam_thi',
  'doan_truong',
  'to_truong',
  'to_pho',
  'gv_chunhiem',
  'gv_bomon',
  'teacher',
  'thu_thu',
  'ke_toan',
  'y_te',
  'tu_van_tam_ly',
] as const;

export const PRINCIPAL_ROLE_IDS = ['principal', 'hieu_truong', 'pho_hieu_truong'] as const;

export function hasAnyRole(user: Principal | null | undefined, roles: readonly string[]): boolean {
  if (!user) return false;
  return (user.grants ?? []).some((g) => roles.includes(g.roleId));
}

export function hasGlobalRole(user: Principal | null | undefined, roles: readonly string[]): boolean {
  if (!user) return false;
  return (user.grants ?? []).some(
    (g) => roles.includes(g.roleId) && g.scopeType === 'GLOBAL'
  );
}

export function isStaffOrTeacher(user: Principal | null | undefined): boolean {
  return hasAnyRole(user, STAFF_ROLE_IDS);
}

export function formatDateVi(isoOrDate: string | null | undefined): string {
  if (!isoOrDate) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoOrDate.trim());
  if (m && isoOrDate.trim().length === 10) {
    return `${m[3]}/${m[2]}/${m[1]}`;
  }
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return isoOrDate;
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(d);
}

export function formatDateTimeVi(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(d);
}

export function formatTimeVi(timeStr: string | null | undefined): string {
  if (!timeStr) return '—';
  const m = /^(\d{2}:\d{2})/.exec(timeStr.trim());
  return m ? m[1] : timeStr;
}

export function safeLabel(
  preferredLabel: string | null | undefined,
  fallbackMap: Record<string, string>,
  rawCode: string | null | undefined,
  defaultText = 'Đang cập nhật'
): string {
  if (preferredLabel && !/^[A-Z0-9_]+$/.test(preferredLabel.trim())) {
    return preferredLabel;
  }
  if (rawCode) {
    const key = rawCode.trim().toUpperCase();
    if (key in fallbackMap) return fallbackMap[key];
  }
  return defaultText;
}

export function sanitizeOpsError(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.status === 403) {
      return error.detail || 'Bạn không có quyền thực hiện thao tác này trong phạm vi được phân công.';
    }
    if (error.status === 409) {
      return error.detail || error.message || 'Dữ liệu đã thay đổi hoặc bị trùng lịch. Vui lòng tải lại trang.';
    }
    const raw = (error.detail || error.message || '').trim();
    if (raw && !/^[A-Z0-9_]+$/.test(raw)) return raw;
    return fallback;
  }
  if (error instanceof Error && error.message.trim() && !/^[A-Z0-9_]+$/.test(error.message.trim())) {
    return error.message.trim();
  }
  return fallback;
}
