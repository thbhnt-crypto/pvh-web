import type { Principal } from '@/types/auth';

const BGH_ROLES = ['principal', 'hieu_truong', 'pho_hieu_truong'] as const;

export type GraduationViewerKind = 'SCHOOL_MANAGER' | 'STUDENT' | 'OUT_OF_SCOPE';

export interface GraduationAccess {
  viewerKind: GraduationViewerKind;
  canAccessModule: boolean;
  isSchoolManager: boolean;
  isBgh: boolean;
  isGiaoVu: boolean;
  isStudent: boolean;
  canCreateExam: boolean;
  canGenerateCandidates: boolean;
  canVerifyDocuments: boolean;
  canExportXlsx: boolean;
  canRecordResult: boolean;
  canRecordDecision: boolean;
  canRegisterOwnElectives: boolean;
  canPrintCertificate: boolean;
}

/**
 * Ma trận phân quyền khớp 100% với `GraduationService.java`:
 * - BGH (`principal`, `hieu_truong`, `pho_hieu_truong` GLOBAL): toàn quyền, lập kỳ thi, ghi nhận quyết định công nhận tốt nghiệp (`POST /decisions`).
 * - Giáo vụ (`giao_vu` GLOBAL): quản lý kỳ thi, lập danh sách lớp 12, xác nhận hồ sơ (`POST /verify`), xuất XLSX nộp Sở, nhập điểm thi mô phỏng, in giấy chứng nhận tạm thời.
 * - Học sinh (`student`): tra cứu qua `GET /graduation/my-registrations`, tự đăng ký 2 môn tự chọn trong hạn, xem kết quả & in giấy chứng nhận tạm thời của chính mình.
 * - Vai trò ngoài phạm vi (admin kỹ thuật đơn thuần, GVBM, thủ thư, văn phòng, kế toán, y tế...): chặn lịch sự.
 */
export function computeGraduationAccess(user: Principal | null | undefined): GraduationAccess {
  const grants = user?.grants ?? [];
  const hasGlobalRole = (...roles: string[]) =>
    grants.some(
      (g) => roles.includes(g.roleId) && g.scopeType === 'GLOBAL' && g.scopeId === '*'
    );
  const hasRole = (...roles: string[]) => grants.some((g) => roles.includes(g.roleId));

  const isBgh = hasGlobalRole(...BGH_ROLES);
  const isGiaoVu = hasGlobalRole('giao_vu');
  const isSchoolManager = isBgh || isGiaoVu;
  const isStudent = !isSchoolManager && hasRole('student');

  const viewerKind: GraduationViewerKind = isSchoolManager
    ? 'SCHOOL_MANAGER'
    : isStudent
      ? 'STUDENT'
      : 'OUT_OF_SCOPE';

  return {
    viewerKind,
    canAccessModule: viewerKind !== 'OUT_OF_SCOPE',
    isSchoolManager,
    isBgh,
    isGiaoVu,
    isStudent,
    canCreateExam: isBgh,
    canGenerateCandidates: isSchoolManager,
    canVerifyDocuments: isSchoolManager,
    canExportXlsx: isSchoolManager,
    canRecordResult: isSchoolManager,
    canRecordDecision: isBgh,
    canRegisterOwnElectives: isStudent,
    canPrintCertificate: isSchoolManager || isStudent,
  };
}
