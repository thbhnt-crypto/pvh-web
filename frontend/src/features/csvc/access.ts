import type { Principal } from '@/types/auth';

/**
 * Ma trận phân quyền phân hệ Cơ sở vật chất & Thiết bị dạy học (M9-C: CSVC-01..CSVC-05)
 * Căn cứ: KE-HOACH-5-BO-SUNG.md mục 1 (#5):
 * - Cán bộ Văn phòng / Thiết bị (`van_phong`), Giáo vụ (`giao_vu`), Ban Giám hiệu (`principal`, `hieu_truong`, `pho_hieu_truong`):
 *   quản lý danh mục tài sản/phòng, duyệt lượt đặt phòng/mượn thiết bị, tiếp nhận báo hỏng → giao kỹ thuật → nghiệm thu hoàn thành,
 *   lập và chốt biên bản kiểm kê tài sản cuối năm.
 * - Giáo viên (`teacher`, `gv_bomon`, `gv_chunhiem`, `to_truong`, `to_pho`):
 *   tra cứu phòng/thiết bị, đặt phòng thí nghiệm/phòng máy/thiết bị theo tiết (kiểm trùng TKB), gửi phiếu báo hỏng & theo dõi tiến độ.
 * - Học sinh, Phụ huynh, Thủ thư, Kế toán thuần, Y tế, Giám thị, Khách...:
 *   chặn lịch sự bằng thông báo tiếng Việt và nút quay về `/portal`.
 */

const LEADERSHIP_ROLES = ['principal', 'hieu_truong', 'pho_hieu_truong'] as const;
const FACILITY_MANAGER_ROLES = [
  'van_phong',
  'thiet_bi',
  'giao_vu',
  ...LEADERSHIP_ROLES,
] as const;
const TEACHER_BOOKING_ROLES = [
  'teacher',
  'gv_bomon',
  'gv_chunhiem',
  'to_truong',
  'to_pho',
] as const;

export interface FacilitiesAccess {
  canAccessFacilities: boolean;
  isFacilityManager: boolean;
  isTeacherRequester: boolean;
  isLeadership: boolean;
  canManageCatalog: boolean;
  canCreateBooking: boolean;
  canReviewBooking: boolean;
  canReportDamage: boolean;
  canAssignAndCompleteRepair: boolean;
  canViewInventory: boolean;
  canManageInventory: boolean;
  viewerRoleSummary: string;
}

const ROLE_DISPLAY_NAMES: Record<string, string> = {
  van_phong: 'Cán bộ Văn phòng & Thiết bị',
  thiet_bi: 'Cán bộ Thiết bị dạy học',
  giao_vu: 'Giáo vụ',
  principal: 'Ban Giám hiệu',
  hieu_truong: 'Hiệu trưởng',
  pho_hieu_truong: 'Phó Hiệu trưởng',
  to_truong: 'Tổ trưởng chuyên môn',
  to_pho: 'Tổ phó chuyên môn',
  gv_chunhiem: 'Giáo viên chủ nhiệm',
  gv_bomon: 'Giáo viên bộ môn',
  teacher: 'Giáo viên',
  student: 'Học sinh',
  guardian: 'Phụ huynh',
  thu_thu: 'Thủ thư',
  ke_toan: 'Kế toán',
  y_te: 'Nhân viên Y tế',
  giam_thi: 'Giám thị',
  doan_truong: 'Bí thư Đoàn',
  admin: 'Quản trị kỹ thuật',
  guest: 'Khách',
};

export function computeFacilitiesAccess(user: Principal | null | undefined): FacilitiesAccess {
  const grants = user?.grants ?? [];
  const permissions = user?.permissions ?? [];

  const hasRole = (...roles: readonly string[]) =>
    grants.some((g) => roles.includes(g.roleId));
  const hasPerm = (...perms: readonly string[]) =>
    perms.some((p) => permissions.includes(p));

  const isLeadership = hasRole(...LEADERSHIP_ROLES);
  const isFacilityManager =
    hasRole(...FACILITY_MANAGER_ROLES) ||
    hasPerm('FACILITY_MANAGE', 'FACILITY_INVENTORY_WRITE');
  const isTeacherRequester =
    hasRole(...TEACHER_BOOKING_ROLES) || hasPerm('FACILITY_BOOKING_REQUEST');

  const canAccessFacilities = isFacilityManager || isTeacherRequester;

  const primaryRoleId = grants[0]?.roleId ?? 'guest';
  const viewerRoleSummary = ROLE_DISPLAY_NAMES[primaryRoleId] ?? 'Người dùng nội bộ';

  return {
    canAccessFacilities,
    isFacilityManager,
    isTeacherRequester,
    isLeadership,
    canManageCatalog: isFacilityManager,
    canCreateBooking: isFacilityManager || isTeacherRequester,
    canReviewBooking: isFacilityManager,
    canReportDamage: isFacilityManager || isTeacherRequester,
    canAssignAndCompleteRepair: isFacilityManager,
    canViewInventory: isFacilityManager,
    canManageInventory: isFacilityManager,
    viewerRoleSummary,
  };
}
