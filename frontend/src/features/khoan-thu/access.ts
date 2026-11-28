import type { Principal } from '@/types/auth';

const BGH_ROLES = ['principal', 'hieu_truong', 'pho_hieu_truong'];
const ACCOUNTANT_ROLES = ['ke_toan'];

export interface SchoolFeeAccess {
  hasAnyAccess: boolean;
  isAccountant: boolean;
  isBgh: boolean;
  isHomeroomTeacher: boolean;
  isGuardian: boolean;
  isStudent: boolean;
  isPersonalLookupOnly: boolean;
  homeroomClassIds: number[];
  canManageCatalog: boolean;
  canAssignExemption: boolean;
  canApproveExemptionPolicy: boolean;
  canIssueInvoices: boolean;
  canRecordPayment: boolean;
  canPrintReceipt: boolean;
  canExportDebtExcel: boolean;
  canViewSchoolSummary: boolean;
  canViewHomeroomClassSummary: boolean;
  roleBadgeLabel: string;
}

/**
 * Ma trận phân quyền Khoản thu mô phỏng (KTHU-01..KTHU-05, KH1 §2.2 & KH5 mục 1 #4):
 * - `ke_toan` (Kế toán): toàn quyền cấu hình danh mục, áp miễn giảm, phát hành phiếu thu,
 *   ghi nhận đã thu (tiền mặt/chuyển khoản), in biên lai A4/A5, xuất Excel công nợ.
 * - `BGH` (`principal`, `hieu_truong`, `pho_hieu_truong`): xem tổng hợp thu–nợ toàn trường/theo lớp,
 *   duyệt chính sách & hồ sơ miễn giảm, xuất Excel báo cáo, xem/in biên lai đối chiếu.
 * - `gv_chunhiem`: chỉ xem tình hình hoàn thành khoản thu của lớp chủ nhiệm (để nhắc nhở PH),
 *   tuyệt đối không sửa số tiền, không ghi thu, không xuất báo cáo toàn trường.
 * - `guardian` & `student`: chỉ xem phiếu báo thu, đối tượng miễn giảm và biên lai đã nộp của
 *   con (`VERIFIED`) / bản thân; 0 nút quản trị.
 */
export function computeSchoolFeeAccess(user: Principal | null | undefined): SchoolFeeAccess {
  const grants = user?.grants ?? [];
  const permissions = user?.permissions ?? [];

  const hasRole = (...roles: string[]) => grants.some((g) => roles.includes(g.roleId));
  const hasPerm = (...perms: string[]) => perms.some((p) => permissions.includes(p));

  const isAccountant =
    hasRole(...ACCOUNTANT_ROLES) || hasPerm('SCHOOL_FEE_MANAGE', 'FEE_MANAGE', 'FEE_COLLECT');
  const isBgh = hasRole(...BGH_ROLES) || hasPerm('SCHOOL_FEE_APPROVE');

  const homeroomClassIds = Array.from(
    new Set(
      grants
        .filter((g) => g.roleId === 'gv_chunhiem' && g.scopeType === 'CLASS' && /^\d+$/.test(g.scopeId))
        .map((g) => Number(g.scopeId))
    )
  );

  const isHomeroomTeacher = !isAccountant && !isBgh && hasRole('gv_chunhiem');
  const isGuardian = !isAccountant && !isBgh && !isHomeroomTeacher && hasRole('guardian');
  const isStudent =
    !isAccountant && !isBgh && !isHomeroomTeacher && !isGuardian && hasRole('student');
  const isPersonalLookupOnly = isGuardian || isStudent;

  const hasAnyAccess =
    isAccountant || isBgh || isHomeroomTeacher || isGuardian || isStudent;

  let roleBadgeLabel = 'Không thuộc phạm vi';
  if (isAccountant) {
    roleBadgeLabel = 'Kế toán nhà trường (Quản lý thu nộp)';
  } else if (isBgh) {
    roleBadgeLabel = 'Ban Giám hiệu (Giám sát & Phê duyệt miễn giảm)';
  } else if (isHomeroomTeacher) {
    roleBadgeLabel = 'Giáo viên chủ nhiệm (Theo dõi lớp chủ nhiệm)';
  } else if (isGuardian) {
    roleBadgeLabel = 'Phụ huynh học sinh (Tra cứu khoản thu của con)';
  } else if (isStudent) {
    roleBadgeLabel = 'Học sinh (Tra cứu phiếu báo thu cá nhân)';
  }

  return {
    hasAnyAccess,
    isAccountant,
    isBgh,
    isHomeroomTeacher,
    isGuardian,
    isStudent,
    isPersonalLookupOnly,
    homeroomClassIds,
    canManageCatalog: isAccountant,
    canAssignExemption: isAccountant,
    canApproveExemptionPolicy: isBgh,
    canIssueInvoices: isAccountant,
    canRecordPayment: isAccountant,
    canPrintReceipt: isAccountant || isBgh || isGuardian || isStudent,
    canExportDebtExcel: isAccountant || isBgh,
    canViewSchoolSummary: isAccountant || isBgh,
    canViewHomeroomClassSummary: isHomeroomTeacher,
    roleBadgeLabel,
  };
}
