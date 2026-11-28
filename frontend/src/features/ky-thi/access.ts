import type { Principal } from '@/types/auth';

export interface ExamSessionAccess {
  isBgh: boolean;
  isGiaoVu: boolean;
  isTeacher: boolean;
  isStudent: boolean;
  isGuardian: boolean;
  canAccessModule: boolean;
  canManageExams: boolean;
  canEnterExamScores: boolean;
  canViewMyInvigilation: boolean;
  canViewStudentExamCard: boolean;
}

const BGH_ROLES = new Set(['principal', 'hieu_truong', 'pho_hieu_truong']);
const GIAO_VU_ROLES = new Set(['giao_vu']);
const TEACHER_ROLES = new Set([
  'teacher',
  'gv_bomon',
  'gv_chunhiem',
  'to_truong',
  'to_pho',
  'giam_thi',
]);
const STUDENT_ROLES = new Set(['student']);
const GUARDIAN_ROLES = new Set(['guardian', 'parent']);

/**
 * Tính toán ma trận phân quyền cho phân hệ Kỳ thi tập trung (AGY-M8).
 * Tài khoản thuần kỹ thuật/hành chính khác (`admin`, `thu_thu`, `van_phong`,
 * `ke_toan`, `y_te`, `doan_truong`) có `canAccessModule = false`.
 */
export function computeExamSessionAccess(user: Principal | null | undefined): ExamSessionAccess {
  const roleSet = new Set(
    (user?.grants ?? []).map((g) => String(g.roleId ?? '').trim().toLowerCase()).filter(Boolean)
  );

  const hasAny = (allowed: Set<string>): boolean => {
    for (const r of roleSet) {
      if (allowed.has(r)) return true;
    }
    return false;
  };

  const isBgh = hasAny(BGH_ROLES);
  const isGiaoVu = hasAny(GIAO_VU_ROLES);
  const isTeacher = hasAny(TEACHER_ROLES);
  const isStudent = hasAny(STUDENT_ROLES);
  const isGuardian = hasAny(GUARDIAN_ROLES);

  const canAccessModule = isBgh || isGiaoVu || isTeacher || isStudent || isGuardian;
  const canManageExams = isGiaoVu || isBgh;
  const canEnterExamScores = isGiaoVu || isBgh || isTeacher;
  const canViewMyInvigilation = isTeacher;
  const canViewStudentExamCard = isStudent || isGuardian;

  return {
    isBgh,
    isGiaoVu,
    isTeacher,
    isStudent,
    isGuardian,
    canAccessModule,
    canManageExams,
    canEnterExamScores,
    canViewMyInvigilation,
    canViewStudentExamCard,
  };
}
