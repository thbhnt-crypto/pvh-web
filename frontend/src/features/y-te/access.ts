import type { Principal } from '@/types/auth';
import type { StudentHealthRecordDto } from './types';

export type SchoolHealthRoleMode =
  | 'MEDICAL_STAFF'
  | 'BGH'
  | 'HOMEROOM'
  | 'GUARDIAN'
  | 'STUDENT'
  | 'RESTRICTED';

export interface SchoolHealthAccess {
  canAccessModule: boolean;
  roleMode: SchoolHealthRoleMode;
  roleDisplayLabel: string;
  /** Hiện cảnh báo ghi nhật ký kiểm toán khi truy cập dữ liệu sức khỏe nhạy cảm (y_te & BGH). */
  showSensitiveAuditBanner: boolean;
  /** Cho phép xem bệnh án chi tiết / bệnh mãn tính / thuốc điều trị (ẨN TUYỆT ĐỐI với GVCN). */
  canViewSensitiveMedical: boolean;
  /** Nhân viên y tế được thêm/cập nhật hồ sơ sức khỏe học sinh. */
  canEditHealthRecords: boolean;
  /** Nhân viên y tế được lập & cập nhật đợt khám sức khỏe định kỳ đầu năm. */
  canManagePeriodicChecks: boolean;
  /** Nhân viên y tế được ghi sổ lượt đến phòng y tế, đánh dấu báo PH & cho về. */
  canRecordClinicVisits: boolean;
  /** Phụ huynh được khai báo dị ứng / lưu ý sức khỏe đầu năm cho con đã xác minh. */
  canGuardianDeclareAllergy: boolean;
  /** Y tế & BGH được xem thống kê BMI, cận thị, BHYT và lượt phòng y tế toàn trường. */
  canViewStatistics: boolean;
  /** Phạm vi cá nhân (Phụ huynh xem con đã VERIFIED / Học sinh xem bản thân). */
  isPersonalOrChildScope: boolean;
  /** Danh sách ID lớp chủ nhiệm của GVCN (nếu có). */
  homeroomClassIds: number[];
}

const BGH_ROLES = ['principal', 'hieu_truong', 'pho_hieu_truong'];

export function computeSchoolHealthAccess(user: Principal | null | undefined): SchoolHealthAccess {
  const grants = user?.grants ?? [];
  const permissions = user?.permissions ?? [];

  const hasRole = (...roles: string[]) => grants.some((g) => roles.includes(g.roleId));
  const hasPerm = (...perms: string[]) => perms.some((p) => permissions.includes(p));

  const isPureAdmin = hasRole('admin') && !grants.some((g) => g.roleId !== 'admin');
  const isMedicalStaff =
    hasRole('y_te') || (!isPureAdmin && !hasRole(...BGH_ROLES) && hasPerm('HEALTH_RECORD_WRITE'));
  const isBgh = hasRole(...BGH_ROLES);
  const isHomeroom = hasRole('gv_chunhiem');
  const isGuardian = hasRole('guardian', 'parent');
  const isStudent = hasRole('student');

  const homeroomClassIds = grants
    .filter((g) => g.roleId === 'gv_chunhiem' && g.scopeType === 'CLASS' && /^\d+$/.test(g.scopeId))
    .map((g) => Number(g.scopeId));

  // 1. Nhân viên Y tế (ưu tiên cao nhất khi tác nghiệp chuyên môn phòng y tế)
  if (isMedicalStaff) {
    return {
      canAccessModule: true,
      roleMode: 'MEDICAL_STAFF',
      roleDisplayLabel: 'Nhân viên Y tế trường học',
      showSensitiveAuditBanner: true,
      canViewSensitiveMedical: true,
      canEditHealthRecords: true,
      canManagePeriodicChecks: true,
      canRecordClinicVisits: true,
      canGuardianDeclareAllergy: false,
      canViewStatistics: true,
      isPersonalOrChildScope: false,
      homeroomClassIds,
    };
  }

  // 2. Ban Giám hiệu (Hiệu trưởng / Phó Hiệu trưởng) — Xem toàn diện kèm kiểm toán, không trực tiếp sửa bệnh án trừ khi có quyền ghi y tế
  if (isBgh) {
    const canWrite = hasPerm('HEALTH_RECORD_WRITE');
    return {
      canAccessModule: true,
      roleMode: 'BGH',
      roleDisplayLabel: 'Ban Giám hiệu',
      showSensitiveAuditBanner: true,
      canViewSensitiveMedical: true,
      canEditHealthRecords: canWrite,
      canManagePeriodicChecks: canWrite,
      canRecordClinicVisits: canWrite,
      canGuardianDeclareAllergy: false,
      canViewStatistics: true,
      isPersonalOrChildScope: false,
      homeroomClassIds,
    };
  }

  // 3. Giáo viên chủ nhiệm — CHỈ xem lớp chủ nhiệm với thể trạng chung, BHYT & cảnh báo dị ứng/lưu ý vận động; TUYỆT ĐỐI ẨN bệnh án chi tiết
  if (isHomeroom) {
    return {
      canAccessModule: true,
      roleMode: 'HOMEROOM',
      roleDisplayLabel: 'Giáo viên chủ nhiệm',
      showSensitiveAuditBanner: false,
      canViewSensitiveMedical: false,
      canEditHealthRecords: false,
      canManagePeriodicChecks: false,
      canRecordClinicVisits: false,
      canGuardianDeclareAllergy: false,
      canViewStatistics: false,
      isPersonalOrChildScope: false,
      homeroomClassIds,
    };
  }

  // 4. Phụ huynh học sinh (xem hồ sơ sức khỏe, BHYT, khám định kỳ & lịch sử đến phòng y tế của con đã VERIFIED qua /health/me)
  if (isGuardian) {
    return {
      canAccessModule: true,
      roleMode: 'GUARDIAN',
      roleDisplayLabel: 'Phụ huynh học sinh',
      showSensitiveAuditBanner: false,
      canViewSensitiveMedical: true,
      canEditHealthRecords: false,
      canManagePeriodicChecks: false,
      canRecordClinicVisits: false,
      canGuardianDeclareAllergy: false,
      canViewStatistics: false,
      isPersonalOrChildScope: true,
      homeroomClassIds: [],
    };
  }

  // 5. Học sinh (xem hồ sơ sức khỏe, BHYT & lịch sử đến phòng y tế của chính mình)
  if (isStudent) {
    return {
      canAccessModule: true,
      roleMode: 'STUDENT',
      roleDisplayLabel: 'Học sinh',
      showSensitiveAuditBanner: false,
      canViewSensitiveMedical: true,
      canEditHealthRecords: false,
      canManagePeriodicChecks: false,
      canRecordClinicVisits: false,
      canGuardianDeclareAllergy: false,
      canViewStatistics: false,
      isPersonalOrChildScope: true,
      homeroomClassIds: [],
    };
  }

  // 6. Mọi vai trò khác (thu_thu, ke_toan, van_phong, giao_vu, gv_bomon thuần, admin kỹ thuật...) -> chặn lịch sự kèm nút về /portal
  return {
    canAccessModule: false,
    roleMode: 'RESTRICTED',
    roleDisplayLabel: 'Ngoài phạm vi Y tế học đường',
    showSensitiveAuditBanner: false,
    canViewSensitiveMedical: false,
    canEditHealthRecords: false,
    canManagePeriodicChecks: false,
    canRecordClinicVisits: false,
    canGuardianDeclareAllergy: false,
    canViewStatistics: false,
    isPersonalOrChildScope: false,
    homeroomClassIds: [],
  };
}

/**
 * Chốt chặn phòng thủ giao diện: nếu người xem không có quyền `canViewSensitiveMedical` (đặc biệt là `gv_chunhiem`),
 * luôn xóa trắng toàn bộ trường bệnh án nhạy cảm trước khi đưa vào state/render.
 */
export function redactHealthRecordForViewer(
  record: StudentHealthRecordDto,
  access: Pick<SchoolHealthAccess, 'canViewSensitiveMedical'>
): StudentHealthRecordDto {
  if (access.canViewSensitiveMedical) {
    return record;
  }
  return {
    ...record,
    sensitiveMedical: null,
    sensitiveRedacted: true,
  };
}
