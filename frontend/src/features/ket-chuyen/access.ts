import type { Principal } from '@/types/auth';

const BGH_ROLES = ['principal', 'hieu_truong', 'pho_hieu_truong'];
const GIAO_VU_ROLES = ['giao_vu'];
const VIEW_PERMISSIONS = ['YEAR_ROLLOVER_MANAGE', 'YEAR_ROLLOVER_EXECUTE'];
const EXECUTE_PERMISSIONS = ['YEAR_ROLLOVER_EXECUTE'];

export interface YearRolloverAccess {
  isBgh: boolean;
  isGiaoVu: boolean;
  canViewRollover: boolean;
  canRunPrecheckAndDryRun: boolean;
  canConfirmRollover: boolean;
  canRollbackSameDay: boolean;
  operatorRoleLabel: string;
  deniedTitle: string;
  deniedSubTitle: string;
}

/**
 * Kiểm tra phân quyền phân hệ Kết chuyển năm học mới (KC-01) theo hợp đồng M10:
 * - GET /rollover/runs, GET /rollover/runs/{id}, POST /rollover/preview: Giáo vụ & Ban Giám hiệu.
 * - POST /rollover/confirm, POST /rollover/runs/{id}/undo: Chỉ Ban Giám hiệu.
 * - Quản trị viên kỹ thuật (admin thuần), GVBM, GVCN, Thủ thư, Đoàn trường,
 *   Văn phòng, Giám thị, Học sinh và Phụ huynh đều bị chặn lịch sự 403.
 */
export function computeYearRolloverAccess(
  user: Principal | null | undefined
): YearRolloverAccess {
  const grants = user?.grants ?? [];
  const permissions = user?.permissions ?? [];

  const hasRole = (...roles: string[]) => grants.some((g) => roles.includes(g.roleId));
  const hasPerm = (...perms: string[]) => perms.some((p) => permissions.includes(p));

  const isBgh = hasRole(...BGH_ROLES);
  const isGiaoVu = hasRole(...GIAO_VU_ROLES);
  const isPureTechnicalAdmin = hasRole('admin') && !isBgh && !isGiaoVu;

  const canView =
    !isPureTechnicalAdmin && (isBgh || isGiaoVu || hasPerm(...VIEW_PERMISSIONS));
  const canExecuteBgh = !isPureTechnicalAdmin && (isBgh || hasPerm(...EXECUTE_PERMISSIONS));

  const operatorRoleLabel = isBgh
    ? 'Ban Giám hiệu'
    : isGiaoVu
      ? 'Cán bộ Giáo vụ'
      : 'Người dùng nội bộ';

  return {
    isBgh,
    isGiaoVu,
    canViewRollover: canView,
    canRunPrecheckAndDryRun: canView,
    canConfirmRollover: canExecuteBgh,
    canRollbackSameDay: canExecuteBgh,
    operatorRoleLabel,
    deniedTitle: '403 — Không có quyền truy cập phân hệ Kết chuyển năm học',
    deniedSubTitle:
      'Nghiệp vụ kiểm tra điều kiện cuối năm, chạy thử lên lớp — tốt nghiệp, mở năm học mới và hoàn tác kết chuyển chỉ dành cho Ban Giám hiệu và Cán bộ Giáo vụ. Vui lòng liên hệ Ban Giám hiệu nếu bạn cần hỗ trợ.',
  };
}
