import type { Principal } from '@/types/auth';

const BGH_ROLES = ['principal', 'hieu_truong', 'pho_hieu_truong'];
const GIAO_VU_ROLES = ['giao_vu'];
const SUBJECT_TEACHER_ROLES = ['gv_bomon', 'teacher'];
const HOMEROOM_ROLES = ['gv_chunhiem'];
const STUDENT_ROLES = ['student'];
const GUARDIAN_ROLES = ['guardian', 'parent'];

export interface SummerReassessmentAccess {
  canAccessModule: boolean;
  isStaffViewer: boolean;
  isPersonalLookupOnly: boolean;
  isStudentViewer: boolean;
  isGuardianViewer: boolean;
  isBgh: boolean;
  isGiaoVu: boolean;
  isSubjectTeacher: boolean;
  isHomeroomTeacher: boolean;
  canListCases: boolean;
  canListSchedule: boolean;
  canGenerateCases: boolean;
  canManageSchedules: boolean;
  canAccessScoreEntryTab: boolean;
  canAccessSummerConductTab: boolean;
  canPreviewFinalize: boolean;
  canFinalizePromotion: boolean;
  assignedSubjectIds: string[];
  homeroomClassIds: number[];
}

/**
 * Ma trận phân quyền khớp 100% với `RetestService.java` & `AcademicAccess.java`:
 * - BGH (`principal`, `hieu_truong`, `pho_hieu_truong` GLOBAL): toàn quyền, chốt xét lại (`POST /finalize`).
 * - Giáo vụ (`giao_vu` GLOBAL): lập danh sách, xếp lịch, xem trước xét lại, tra cứu toàn trường.
 * - GVCN (`gv_chunhiem`): xem hồ sơ & đánh giá rèn luyện hè lớp chủ nhiệm (`PUT /summer-training`).
 * - GVBM (`gv_bomon`, `teacher`): xem lịch (`GET /schedule`) và nhập điểm môn được phân công (`PUT /result`).
 * - Học sinh & Phụ huynh: tra cứu hồ sơ cá nhân / con đã xác minh (`GET /cases/{studentId}`).
 * - Tài khoản kỹ thuật (`admin` đơn thuần), Thủ thư, Văn phòng, Kế toán, Y tế: chặn lịch sự.
 */
export function computeSummerReassessmentAccess(
  user: Principal | null | undefined
): SummerReassessmentAccess {
  const grants = user?.grants ?? [];

  const hasRole = (...roles: string[]) => grants.some((g) => roles.includes(g.roleId));
  const hasGlobalRole = (...roles: string[]) =>
    grants.some(
      (g) => roles.includes(g.roleId) && g.scopeType === 'GLOBAL' && g.scopeId === '*'
    );

  const isBgh = hasGlobalRole(...BGH_ROLES);
  const isGiaoVu = hasGlobalRole(...GIAO_VU_ROLES);
  const isHomeroomTeacher = hasRole(...HOMEROOM_ROLES);
  const isSubjectTeacher = hasRole(...SUBJECT_TEACHER_ROLES);

  const isStaffViewer = isBgh || isGiaoVu || isHomeroomTeacher || isSubjectTeacher;
  const isStudentViewer = !isStaffViewer && hasRole(...STUDENT_ROLES);
  const isGuardianViewer = !isStaffViewer && !isStudentViewer && hasRole(...GUARDIAN_ROLES);
  const isPersonalLookupOnly = isStudentViewer || isGuardianViewer;
  const canAccessModule = isStaffViewer || isPersonalLookupOnly;

  const assignedSubjectIds = Array.from(
    new Set(
      grants
        .filter(
          (g) =>
            SUBJECT_TEACHER_ROLES.includes(g.roleId) &&
            g.scopeType === 'SUBJECT' &&
            Boolean(g.scopeId) &&
            g.scopeId !== '*'
        )
        .map((g) => g.scopeId.toUpperCase())
    )
  );

  const homeroomClassIds = Array.from(
    new Set(
      grants
        .filter(
          (g) =>
            g.roleId === 'gv_chunhiem' &&
            g.scopeType === 'CLASS' &&
            /^\d+$/.test(g.scopeId)
        )
        .map((g) => Number(g.scopeId))
    )
  );

  return {
    canAccessModule,
    isStaffViewer,
    isPersonalLookupOnly,
    isStudentViewer,
    isGuardianViewer,
    isBgh,
    isGiaoVu,
    isSubjectTeacher,
    isHomeroomTeacher,
    canListCases: isBgh || isGiaoVu || isHomeroomTeacher,
    canListSchedule: isStaffViewer,
    canGenerateCases: isBgh || isGiaoVu,
    canManageSchedules: isBgh || isGiaoVu,
    canAccessScoreEntryTab: isBgh || isGiaoVu || isSubjectTeacher,
    canAccessSummerConductTab: isBgh || isGiaoVu || isHomeroomTeacher,
    canPreviewFinalize: isBgh || isGiaoVu,
    canFinalizePromotion: isBgh,
    assignedSubjectIds,
    homeroomClassIds,
  };
}

export function canScoreReExamSubject(
  access: SummerReassessmentAccess,
  subjectId: string
): boolean {
  if (access.isBgh) return true;
  if (!access.isSubjectTeacher) return false;
  if (access.assignedSubjectIds.length === 0) return true;
  return access.assignedSubjectIds.includes(subjectId.toUpperCase());
}

export function canReviewCandidateSummerConduct(
  access: SummerReassessmentAccess,
  classId: number
): boolean {
  if (access.isBgh) return true;
  if (!access.isHomeroomTeacher) return false;
  if (access.homeroomClassIds.length === 0) return true;
  return access.homeroomClassIds.includes(classId);
}
