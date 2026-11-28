import type { Principal } from '@/types/auth';
import type { LessonLogEntryDto } from './types';

const BGH_ROLE_IDS = ['principal', 'hieu_truong', 'pho_hieu_truong'] as const;
const TEACHER_ROLE_IDS = [
  'teacher',
  'gv_bomon',
  'gv_chunhiem',
  'to_truong',
  'to_pho',
] as const;

export interface LessonLogAccess {
  isBgh: boolean;
  isGiaoVu: boolean;
  isGvcn: boolean;
  isTeacher: boolean;
  homeroomClassIds: number[];
  canAccessModule: boolean;
  canRecordOwnPeriods: boolean;
  canAssignSubstituteOrMakeup: boolean;
  canApproveAndUnlockWeek: boolean;
  canViewStats: boolean;
  canViewClassRegister: boolean;
}

export function computeLessonLogAccess(user: Principal | null | undefined): LessonLogAccess {
  const grants = user?.grants ?? [];
  const permissions = user?.permissions ?? [];

  const hasRole = (...roleIds: string[]) => grants.some((g) => roleIds.includes(g.roleId));
  const hasPerm = (...perms: string[]) => perms.some((p) => permissions.includes(p));

  const isBgh = hasRole(...BGH_ROLE_IDS);
  const isGiaoVu = hasRole('giao_vu');
  const isGvcn = hasRole('gv_chunhiem');
  const isTeacher = hasRole(...TEACHER_ROLE_IDS);

  const homeroomClassIdSet = new Set<number>();
  for (const grant of grants) {
    if (grant.scopeType === 'CLASS' && /^\d+$/.test(grant.scopeId)) {
      if (isGvcn || grant.roleId === 'gv_chunhiem') {
        homeroomClassIdSet.add(Number(grant.scopeId));
      }
    }
  }

  // Admin kỹ thuật đơn thuần, học sinh, phụ huynh, thủ thư, văn phòng, kế toán, y tế, đoàn trường -> chặn lịch sự
  const isBlockedRoleOnly =
    !isBgh &&
    !isGiaoVu &&
    !isTeacher &&
    hasRole(
      'student',
      'guardian',
      'admin',
      'thu_thu',
      'van_phong',
      'ke_toan',
      'y_te',
      'doan_truong'
    );

  const hasExplicitLessonLogPerm =
    !isBlockedRoleOnly && hasPerm('LESSON_LOG_WRITE', 'LESSON_LOG_APPROVE');

  const canAccessModule = isBgh || isGiaoVu || isTeacher || hasExplicitLessonLogPerm;
  const canRecordOwnPeriods = isTeacher || (!isBlockedRoleOnly && hasPerm('LESSON_LOG_WRITE'));
  const canAssignSubstituteOrMakeup =
    isGiaoVu || isBgh || (!isBlockedRoleOnly && hasPerm('LESSON_LOG_APPROVE'));
  const canApproveAndUnlockWeek =
    isGiaoVu || isBgh || (!isBlockedRoleOnly && hasPerm('LESSON_LOG_APPROVE'));
  const canViewStats = isGiaoVu || isBgh || (!isBlockedRoleOnly && hasPerm('LESSON_LOG_APPROVE'));
  const canViewClassRegister = isBgh || isGiaoVu || isGvcn || isTeacher || hasExplicitLessonLogPerm;

  return {
    isBgh,
    isGiaoVu,
    isGvcn,
    isTeacher,
    homeroomClassIds: Array.from(homeroomClassIdSet),
    canAccessModule,
    canRecordOwnPeriods,
    canAssignSubstituteOrMakeup,
    canApproveAndUnlockWeek,
    canViewStats,
    canViewClassRegister,
  };
}

/**
 * Kiểm tra giáo viên hiện tại có phải người trực tiếp dạy tiết học này (theo TKB hoặc dạy thay/dạy bù) hay không.
 * Giáo viên khác (kể cả GVCN của lớp đối với tiết môn đồng nghiệp dạy) chỉ được xem, tuyệt đối không ghi đè!
 */
export function canEditLessonEntry(
  user: Principal | null | undefined,
  access: LessonLogAccess,
  entry: LessonLogEntryDto
): boolean {
  if (!user || !access.canRecordOwnPeriods) return false;
  const effectiveTeacherId =
    entry.deliveryType === 'SUBSTITUTE' || entry.deliveryType === 'MAKEUP'
      ? (entry.actualTeacherId ?? entry.scheduledTeacherId)
      : (entry.actualTeacherId ?? entry.scheduledTeacherId);

  if (effectiveTeacherId != null) {
    return user.id === effectiveTeacherId;
  }

  // Trường hợp hiếm DTO chỉ trả tên GV mà chưa gắn mã số
  const myName = user.fullName?.trim();
  if (!myName) return false;
  return (
    entry.actualTeacherName.trim() === myName ||
    (entry.deliveryType === 'REGULAR' && entry.scheduledTeacherName.trim() === myName)
  );
}
