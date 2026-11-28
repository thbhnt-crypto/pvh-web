/**
 * Phân hệ Y tế học đường (AGY-M9 / M9-A: y-te)
 * Căn cứ nghiệp vụ: Thông tư liên tịch 13/2016/TTLT-BYT-BGDĐT quy định về công tác y tế trường học.
 */

export type BmiCategoryCode = 'UNDERWEIGHT' | 'NORMAL' | 'OVERWEIGHT' | 'OBESE';

export type VisionCategoryCode =
  | 'NORMAL'
  | 'MILD_MYOPIA'
  | 'MODERATE_MYOPIA'
  | 'SEVERE_MYOPIA'
  | 'ASTIGMATISM'
  | 'HYPEROPIA'
  | 'REFRACTIVE_ERROR';

export type BhytStatusCode = 'ACTIVE' | 'EXPIRING_SOON' | 'EXPIRED' | 'MISSING' | 'UNREGISTERED';

export type ClinicDispositionCode =
  | 'TREATED'
  | 'MONITORING'
  | 'SENT_HOME'
  | 'REFERRED'
  | 'RETURN_TO_CLASS'
  | 'REST_AT_CLINIC'
  | 'TRANSFERRED_HOSPITAL';

export type GuardianNotifyStatusCode = 'NOT_REQUIRED' | 'PENDING' | 'NOTIFIED' | 'CONFIRMED';

export type CheckupCampaignStatusCode = 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED';

export type HealthClassificationCode = 'TYPE_1' | 'TYPE_2' | 'TYPE_3' | 'TYPE_4' | 'TYPE_5';

/**
 * Khối dữ liệu bệnh án nhạy cảm — Mọi lượt xem của Nhân viên Y tế / Ban Giám hiệu đều ghi nhật ký kiểm toán (audit).
 * TUYỆT ĐỐI ẨN đối với Giáo viên chủ nhiệm (`gv_chunhiem`).
 */
export interface StudentSensitiveMedicalDto {
  chronicDiseases: string | null;
  medicalHistory: string | null;
  currentMedications: string | null;
  familyMedicalNotes?: string | null;
  doctorPrivateNotes?: string | null;
  auditLogged?: boolean;
  lastAuditedAt?: string | null;
}

/**
 * Hồ sơ sức khỏe học sinh (YT-01, YT-02, YT-04)
 */
export interface StudentHealthRecordDto {
  id: number;
  studentId: number;
  studentCode: string;
  fullName: string;
  gender: string | null;
  dateOfBirth: string | null;
  classId: number | null;
  className: string | null;
  gradeLevel: number | null;
  academicYearId: number | null;
  academicYearName: string | null;

  // Chỉ số thể lực & thị lực
  heightCm: number | null;
  weightKg: number | null;
  bmi: number | null;
  bmiCategory: BmiCategoryCode | string | null;
  visionLeft: string | null;
  visionRight: string | null;
  visionCategory: VisionCategoryCode | string | null;
  bloodPressure: string | null;
  heartRate: number | null;
  bloodType: string | null;
  dentalStatus: string | null;
  entStatus: string | null;
  musculoskeletalStatus: string | null;
  healthClassification: HealthClassificationCode | string | null;

  // Bảo hiểm y tế (số thẻ BHYT giả lập minh họa + hạn + nơi ĐKKCB ban đầu)
  bhytCardNumber: string | null;
  bhytValidFrom: string | null;
  bhytExpiryDate: string | null;
  bhytPrimaryFacility: string | null;
  bhytStatus: BhytStatusCode | string;

  // Cảnh báo dị ứng & lưu ý vận động (GVCN được phép xem để phối hợp chăm sóc trên lớp & giờ Thể dục)
  allergyWarnings: string | null;
  exerciseNotes: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;

  // Phần dữ liệu bệnh án nhạy cảm có kiểm toán (ẩn với GVCN)
  sensitiveMedical: StudentSensitiveMedicalDto | null;
  sensitiveRedacted: boolean;

  lastCheckupDate: string | null;
  updatedAt: string | null;
  version?: number;
}

export interface HealthRecordListParams {
  academicYearId?: number;
  gradeLevel?: number;
  classId?: number;
  bmiCategory?: string;
  visionCategory?: string;
  bhytStatus?: string;
  hasAllergyWarning?: boolean;
  q?: string;
  page?: number;
  size?: number;
}

export interface HealthRecordListResult {
  items: StudentHealthRecordDto[];
  totalElements: number;
  page: number;
  size: number;
  totalPages: number;
}

export interface UpsertHealthRecordPayload {
  academicYearId?: number | null;
  heightCm?: number | null;
  weightKg?: number | null;
  visionLeft?: string | null;
  visionRight?: string | null;
  visionCategory?: string | null;
  bloodPressure?: string | null;
  heartRate?: number | null;
  bloodType?: string | null;
  dentalStatus?: string | null;
  entStatus?: string | null;
  musculoskeletalStatus?: string | null;
  healthClassification?: string | null;
  bhytCardNumber?: string | null;
  bhytValidFrom?: string | null;
  bhytExpiryDate?: string | null;
  bhytPrimaryFacility?: string | null;
  allergyWarnings?: string | null;
  exerciseNotes?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  chronicDiseases?: string | null;
  medicalHistory?: string | null;
  currentMedications?: string | null;
  doctorPrivateNotes?: string | null;
  lastCheckupDate?: string | null;
  version?: number;
}

export interface GuardianHealthDeclarationPayload {
  allergyWarnings: string | null;
  exerciseNotes: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
}

/**
 * Phiếu khám sức khỏe định kỳ (Điều 8 TTLT 13/2016/TTLT-BYT-BGDĐT — khớp HealthCheckupDto)
 */
export interface PeriodicHealthCheckDto {
  id: number;
  studentId?: number | null;
  studentCode?: string | null;
  studentName?: string | null;
  className?: string | null;
  academicYearId: number | null;
  academicYearName: string;
  campaignCode?: string | null;
  title: string;
  checkupDate: string;
  endDate?: string | null;
  heightCm?: number | null;
  weightKg?: number | null;
  bmi?: number | null;
  bmiCategory?: string | null;
  bmiCategoryLabel?: string | null;
  visionLeft?: string | null;
  visionRight?: string | null;
  hasMyopia?: boolean;
  dentalNote?: string | null;
  generalNote?: string | null;
  conclusion?: string | null;
  medicalUnit: string;
  status: CheckupCampaignStatusCode | string;
  totalStudents: number;
  examinedCount: number;
  followUpCount: number;
  notes: string | null;
}

export interface SavePeriodicHealthCheckPayload {
  studentId?: number | null;
  academicYearId?: number | null;
  title?: string;
  checkupDate: string;
  heightCm?: number | null;
  weightKg?: number | null;
  visionLeft?: number | null;
  visionRight?: number | null;
  hasMyopia?: boolean | null;
  dentalNote?: string | null;
  generalNote?: string | null;
  conclusion?: string | null;
  examinerName?: string | null;
  endDate?: string | null;
  medicalUnit?: string;
  status?: CheckupCampaignStatusCode | string;
  notes?: string | null;
}

export interface ClassHealthAlertsResult {
  classId: number;
  className: string;
  totalStudents: number;
  alertCount: number;
  privacyNotice: string;
  items: StudentHealthRecordDto[];
}

export interface PersonalHealthDetailResult {
  profile: StudentHealthRecordDto;
  checkups: PeriodicHealthCheckDto[];
  visits: ClinicVisitDto[];
  legalReferenceNote: string;
}

/**
 * Sổ theo dõi lượt đến phòng y tế (YT-03)
 */
export interface ClinicVisitDto {
  id: number;
  visitCode: string | null;
  visitedAt: string;
  leftAt: string | null;
  studentId: number;
  studentCode: string;
  studentName: string;
  classId: number | null;
  className: string;
  gradeLevel: number | null;
  symptoms: string;
  temperatureC: number | null;
  bloodPressure: string | null;
  pulseRate: number | null;
  initialTreatment: string;
  medicinesUsed: string | null;
  guardianNotified: boolean;
  guardianNotifyStatus: GuardianNotifyStatusCode | string;
  guardianNotifiedAt: string | null;
  guardianContactNotes: string | null;
  disposition: ClinicDispositionCode | string;
  handledByUserId: number | null;
  handledByName: string | null;
  notes: string | null;
}

export interface ClinicVisitListParams {
  academicYearId?: number;
  classId?: number;
  studentId?: number;
  disposition?: string;
  guardianNotified?: boolean;
  fromDate?: string;
  toDate?: string;
  q?: string;
  page?: number;
  size?: number;
}

export interface ClinicVisitListResult {
  items: ClinicVisitDto[];
  totalElements: number;
  page: number;
  size: number;
  totalPages: number;
}

export interface SaveClinicVisitPayload {
  studentId: number;
  visitedAt: string;
  leftAt?: string | null;
  symptoms: string;
  temperatureC?: number | null;
  bloodPressure?: string | null;
  pulseRate?: number | null;
  initialTreatment: string;
  medicinesUsed?: string | null;
  guardianNotified: boolean;
  guardianNotifyStatus?: GuardianNotifyStatusCode | string;
  guardianContactNotes?: string | null;
  disposition: ClinicDispositionCode | string;
  notes?: string | null;
}

export interface NotifyGuardianVisitPayload {
  guardianNotified: boolean;
  guardianNotifyStatus?: GuardianNotifyStatusCode | string;
  guardianContactNotes?: string | null;
  disposition?: ClinicDispositionCode | string;
}

/**
 * Thống kê y tế học đường toàn trường (YT-05)
 */
export interface GradeBmiDistributionDto {
  gradeLevel: number;
  totalStudents: number;
  underweightCount: number;
  normalCount: number;
  overweightCount: number;
  obeseCount: number;
  myopiaCount: number;
  myopiaRate: number;
}

export interface VisionBreakdownItemDto {
  category: VisionCategoryCode | string;
  count: number;
  percentage: number;
}

export interface MonthlyClinicVisitStatDto {
  month: string;
  visitCount: number;
  sentHomeCount: number;
  notifiedGuardianCount: number;
}

export interface HealthStatsDto {
  academicYearId: number | null;
  academicYearName: string | null;
  totalStudents: number;
  profiledStudents: number;
  bhytCoverageRate: number;
  bhytActiveCount: number;
  bhytExpiringSoonCount: number;
  bhytExpiredOrMissingCount: number;
  refractiveErrorRate: number;
  myopiaCount: number;
  astigmatismCount: number;
  normalVisionCount: number;
  totalClinicVisits: number;
  sentHomeCount: number;
  bmiByGrade: GradeBmiDistributionDto[];
  visionBreakdown: VisionBreakdownItemDto[];
  monthlyClinicVisits: MonthlyClinicVisitStatDto[];
}
