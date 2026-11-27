import type { Principal } from '@/types/auth';

const BGH_ROLES = ['principal', 'hieu_truong', 'pho_hieu_truong'];
const TEACHER_ROLES = ['teacher', 'gv_bomon', 'gv_chunhiem', 'to_truong', 'to_pho'];

export interface PortalMenuAccess {
  canViewAdminUsers: boolean;
  canViewAdminDepartments: boolean;
  canViewStudentProfiles: boolean;
  canViewStaffProfiles: boolean;
  canViewContent: boolean;
  canViewLibrary: boolean;
  canViewAdminRequests: boolean;
  canViewAcademic: boolean;
  canViewAttendance: boolean;
  canViewGrades: boolean;
  canViewLearning: boolean;
  canViewYouth: boolean;
  canViewReports: boolean;
  canViewAiAssistant: boolean;
  canViewAiResearch: boolean;
  visibleMenuKeys: string[];
}

export function computePortalMenuAccess(user: Principal | null | undefined): PortalMenuAccess {
  const grants = user?.grants ?? [];
  const permissions = user?.permissions ?? [];

  const hasRole = (...roles: string[]) => grants.some((g) => roles.includes(g.roleId));
  const hasGlobalRole = (...roles: string[]) =>
    grants.some((g) => g.scopeType === 'GLOBAL' && g.scopeId === '*' && roles.includes(g.roleId));
  const hasPerm = (...perms: string[]) => perms.some((p) => permissions.includes(p));

  const isAdmin = hasRole('admin');
  const isBgh = hasRole(...BGH_ROLES);
  const isGiaoVu = hasRole('giao_vu');
  const isThuThu = hasRole('thu_thu');
  const isDoanTruong = hasGlobalRole('doan_truong');
  const isGiamThi = hasRole('giam_thi');
  const isGvChunhiem = hasRole('gv_chunhiem');
  const isToTruong = hasRole('to_truong', 'to_pho');
  const isTeacher = hasRole(...TEACHER_ROLES);
  const isStudent = hasRole('student');
  const isGuardian = hasRole('guardian');

  const canViewAdminUsers = hasPerm('USER_READ') || isAdmin || isBgh;
  const canViewAdminDepartments = hasPerm('DEPT_READ') || isAdmin || isBgh;

  // KH1 §2.3: Hồ sơ HS — BGH, Giáo vụ, GVCN, GVBM/GV, HS (của mình), PH (con mình); chặn Admin kỹ thuật, Thủ thư, Văn phòng…
  const canViewStudentProfiles =
    isBgh || isGiaoVu || isTeacher || isStudent || isGuardian || hasPerm('STUDENT_RECORD_READ');

  // KH1 §2.3: Hồ sơ cán bộ — BGH, Tổ trưởng/Tổ phó, Giáo vụ, GVBM/GV; chặn HS, PH, Admin kỹ thuật, Thủ thư…
  const canViewStaffProfiles =
    isBgh || isGiaoVu || isToTruong || isTeacher || hasPerm('STAFF_PROFILE_READ');

  const canViewContent = hasGlobalRole('admin', ...BGH_ROLES, 'giao_vu', 'doan_truong', 'van_phong');
  const canViewLibrary =
    isAdmin ||
    isBgh ||
    isThuThu ||
    isTeacher ||
    isStudent ||
    isGuardian ||
    hasPerm('LIBRARY_CIRCULATION', 'LIBRARY_CARD_MANAGE');
  const canViewAdminRequests = hasGlobalRole(...BGH_ROLES, 'giao_vu', 'van_phong');

  const canViewAcademic = isBgh || isGiaoVu || isTeacher || isStudent || isGuardian;
  const canViewAttendance =
    isBgh || isGiaoVu || isGiamThi || isGvChunhiem || isStudent || isGuardian || hasPerm('ATTENDANCE_READ');
  const canViewGrades =
    isBgh || isGiaoVu || isTeacher || isGiamThi || isStudent || isGuardian || hasPerm('TRANSCRIPT_READ');
  const canViewLearning =
    isBgh || isGiaoVu || isTeacher || isStudent || isGuardian || hasPerm('EXAM_BANK_WRITE', 'EXAM_BANK_APPROVE');
  const canViewYouth =
    isBgh || isDoanTruong || isGiamThi || isGvChunhiem || isStudent || isGuardian || hasRole('doan_truong');
  const canViewReports = isAdmin || isBgh || isGiaoVu || isGiamThi;
  const canViewAiAssistant = !isAdmin || isBgh || hasPerm('AI_CHAT');
  const canViewAiResearch = hasGlobalRole('admin', ...BGH_ROLES);

  const visibleMenuKeys: string[] = ['/portal'];
  if (canViewAdminUsers) visibleMenuKeys.push('/admin/nguoi-dung');
  if (canViewAdminDepartments) visibleMenuKeys.push('/admin/phong-ban');
  if (canViewStudentProfiles) visibleMenuKeys.push('/portal/ho-so-hoc-sinh');
  if (canViewStaffProfiles) visibleMenuKeys.push('/portal/ho-so-can-bo');
  if (canViewContent) visibleMenuKeys.push('/portal/noi-dung');
  if (canViewLibrary) visibleMenuKeys.push('/portal/thu-vien');
  if (canViewAdminRequests) visibleMenuKeys.push('/portal/ho-so-hanh-chinh');
  if (canViewAcademic) visibleMenuKeys.push('/portal/hoc-vu');
  if (canViewAttendance) visibleMenuKeys.push('/portal/diem-danh');
  if (canViewGrades) visibleMenuKeys.push('/portal/so-diem');
  if (canViewLearning) visibleMenuKeys.push('/portal/bai-tap');
  if (canViewYouth) visibleMenuKeys.push('/portal/doan-truong');
  if (canViewReports) visibleMenuKeys.push('/portal/bao-cao');
  if (canViewAiAssistant) visibleMenuKeys.push('/portal/tro-ly-ai');
  if (canViewAiResearch) visibleMenuKeys.push('/portal/nghien-cuu-ai');
  visibleMenuKeys.push('/ho-so');

  return {
    canViewAdminUsers,
    canViewAdminDepartments,
    canViewStudentProfiles,
    canViewStaffProfiles,
    canViewContent,
    canViewLibrary,
    canViewAdminRequests,
    canViewAcademic,
    canViewAttendance,
    canViewGrades,
    canViewLearning,
    canViewYouth,
    canViewReports,
    canViewAiAssistant,
    canViewAiResearch,
    visibleMenuKeys,
  };
}
