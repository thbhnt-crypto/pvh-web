import type { Principal } from '@/types/auth';

const BGH_ROLES = ['principal', 'hieu_truong', 'pho_hieu_truong'] as const;
const SCHOOL_WIDE_DISPATCH_ROLES = [...BGH_ROLES, 'giao_vu', 'van_phong'] as const;
const MULTI_CHANNEL_MANAGER_ROLES = [...SCHOOL_WIDE_DISPATCH_ROLES, 'gv_chunhiem'] as const;

export interface NotificationModuleAccess {
  /** Mọi người dùng đã đăng nhập đều xem được hộp thông báo trong hệ thống */
  canViewInbox: boolean;
  /** Phụ huynh (`guardian`) bật/tắt kênh Email, SMS giả lập, Zalo giả lập và xem lịch sử gửi tới mình */
  canManageGuardianPreferences: boolean;
  /** GVCN, Giáo vụ, Văn phòng, BGH gửi thông báo lớp/trường & xem nhật ký hàng đợi đa kênh */
  canSendAndViewMultiChannel: boolean;
  /** GVCN, Giáo vụ, Văn phòng, BGH xem thống kê tỉ lệ đã gửi / phụ huynh đã đọc */
  canViewStats: boolean;
  /** Giáo vụ, Văn phòng, BGH được gửi thông báo phạm vi toàn trường */
  canSendSchoolWide: boolean;
  /** GVCN chỉ phụ trách lớp chủ nhiệm (không kiêm vai trò toàn trường) */
  isHomeroomScopedOnly: boolean;
  /** Danh sách ID lớp chủ nhiệm trích xuất từ grants của GVCN */
  homeroomClassIds: number[];
}

/**
 * Tính toán phân quyền giao diện phân hệ Thông báo phụ huynh đa kênh (KH5 mục 1 #6, AGY-M9).
 */
export function computeNotificationAccess(
  user: Principal | null | undefined
): NotificationModuleAccess {
  if (!user) {
    return {
      canViewInbox: false,
      canManageGuardianPreferences: false,
      canSendAndViewMultiChannel: false,
      canViewStats: false,
      canSendSchoolWide: false,
      isHomeroomScopedOnly: false,
      homeroomClassIds: [],
    };
  }

  const grants = user.grants ?? [];
  const permissions = user.permissions ?? [];

  const hasRole = (...roles: string[]) => grants.some((g) => roles.includes(g.roleId));
  const hasPerm = (...perms: string[]) => perms.some((p) => permissions.includes(p));

  const canManageGuardianPreferences =
    hasRole('guardian', 'parent') || hasPerm('NOTIFICATION_PREFERENCE_WRITE');

  const canSendSchoolWide =
    hasRole(...SCHOOL_WIDE_DISPATCH_ROLES) || hasPerm('NOTIFICATION_DISPATCH_SCHOOL');

  const canSendAndViewMultiChannel =
    hasRole(...MULTI_CHANNEL_MANAGER_ROLES) ||
    hasPerm('NOTIFICATION_DISPATCH', 'NOTIFICATION_DISPATCH_SCHOOL', 'NOTIFICATION_DELIVERY_READ');

  const canViewStats =
    hasRole(...MULTI_CHANNEL_MANAGER_ROLES) ||
    hasPerm('NOTIFICATION_STATS_READ', 'NOTIFICATION_DELIVERY_READ');

  const homeroomClassIds = Array.from(
    new Set(
      grants
        .filter((g) => g.roleId === 'gv_chunhiem' && g.scopeType === 'CLASS' && g.scopeId !== '*')
        .map((g) => Number(g.scopeId))
        .filter((n) => Number.isFinite(n) && n > 0)
    )
  );

  const isHomeroomScopedOnly = hasRole('gv_chunhiem') && !canSendSchoolWide;

  return {
    canViewInbox: true,
    canManageGuardianPreferences,
    canSendAndViewMultiChannel,
    canViewStats,
    canSendSchoolWide,
    isHomeroomScopedOnly,
    homeroomClassIds,
  };
}
