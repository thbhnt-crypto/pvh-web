/**
 * M10-A (`tuyen-sinh`) — Hợp đồng kiểu dữ liệu Tuyển sinh lớp 10 (6 bước + K1 + K2 + Tra cứu công khai).
 * Khớp 100% với `contracts/TUYENSINH-KETCHUYEN-API.md` + 8 điều kiện duyệt của Claude.
 */

export type AdmissionCampaignStatus = 'OPEN' | 'PLACEMENT' | 'APPROVED' | 'COMPLETED';

export type AdmissionApplicationStatus = 'TRUNG_TUYEN' | 'DA_NHAP_HOC' | 'KHONG_NHAP_HOC';

export type PlacementPlanStatus = 'DRAFT' | 'APPROVED' | 'COMPLETED';

export type SyncExecutionStatus = 'SUCCESS' | 'PARTIAL' | 'FAILED';

export type AdmissionNewsType = 'ANNOUNCEMENT' | 'SCHEDULE' | 'QUOTA' | 'CUTOFF';

export type CandidateGender = 'MALE' | 'FEMALE';

export type AdmissionChoicePriority = 'SCORE_APP_CODE' | 'SCORE_EXAM_NUMBER';

export interface AdmissionCampaignOffer {
  combinationCode: string;
  combinationName?: string | null;
  subjects?: string[];
  quota: number;
  specializationCodes: string[];
  assignedCount?: number;
  remainingQuota?: number;
  firstChoiceCount?: number;
  secondChoiceCount?: number;
}

export interface AdmissionCampaignCounts {
  total?: number;
  TRUNG_TUYEN?: number;
  DA_NHAP_HOC?: number;
  KHONG_NHAP_HOC?: number;
  confirmed?: number;
  choicesSubmitted?: number;
  placed?: number;
  [key: string]: number | undefined;
}

export interface AdmissionCampaign {
  id: number;
  academicYearId?: number | null;
  intakeYear: number;
  name?: string | null;
  quota: number;
  plannedClasses: number;
  enrollmentDeadline: string;
  choiceDeadline: string;
  demo: boolean;
  status: AdmissionCampaignStatus;
  statusLabel?: string | null;
  choicePriority?: AdmissionChoicePriority | null;
  diversifyFeederSchools: boolean;
  offers: AdmissionCampaignOffer[];
  counts: AdmissionCampaignCounts;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateAdmissionCampaignPayload {
  academicYearId?: number | null;
  intakeYear: number;
  quota: number;
  plannedClasses: number;
  enrollmentDeadline: string;
  choiceDeadline: string;
  demo: boolean;
  offers: Array<{
    combinationCode: string;
    quota: number;
    specializationCodes: string[];
  }>;
  diversifyFeederSchools: boolean;
  choicePriority?: AdmissionChoicePriority;
}

export interface DeleteCampaignResponse {
  deleted: boolean;
}

// ============================================================================
// BƯỚC 2: NGUỒN DỮ LIỆU TRÚNG TUYỂN (EXCEL + K2 MÁY CHỦ SỞ GIẢ LẬP)
// ============================================================================

export interface AdmissionSyncLog {
  id: number;
  source: string;
  status: SyncExecutionStatus | string;
  statusLabel?: string | null;
  inserted: number;
  duplicates: number;
  message?: string | null;
  createdAt: string;
}

export interface AdmissionSyncResult {
  inserted: number;
  duplicates: number;
}

export interface AdmissionImportPreviewRowDto {
  rowNumber: number;
  applicationCode?: string | null;
  examNumber?: string | null;
  fullName?: string | null;
  valid: boolean;
  errors?: string[];
}

export interface AdmissionImportPreviewDto {
  previewToken: string;
  valid: boolean;
  canImport: boolean;
  totalRows: number;
  validRowCount: number;
  errorRowCount: number;
  fileErrors?: string[];
  rows: AdmissionImportPreviewRowDto[];
}

export interface AdmissionImportConfirmDto {
  inserted: number;
  duplicates: number;
}

export interface QueueLookupNotificationsResult {
  queued: number;
}

// ============================================================================
// BƯỚC 3 & 4: HỒ SƠ TUYỂN SINH, CHECKLIST GIẤY & NGUYỆN VỌNG TỔ HỢP
// ============================================================================

export interface PaperDossierChecklist {
  transcript: boolean;
  birthCertificate: boolean;
  graduationCertificate: boolean;
  photo: boolean;
}

export interface AdmissionApplication {
  id: number;
  applicationCode: string;
  examNumber: string;
  fullName: string;
  birthDate: string;
  gender: CandidateGender | string;
  ethnicity: string;
  middleSchool: string;
  mathScore: number;
  literatureScore: number;
  languageScore: number;
  totalScore: number;
  winningPreference: number;
  guardianPhone?: string | null;
  guardianEmail?: string | null;
  status: AdmissionApplicationStatus;
  statusLabel?: string | null;
  reason?: string | null;
  checklist: PaperDossierChecklist;
  confirmedAt?: string | null;
  firstChoice?: string | null;
  secondChoice?: string | null;
  specializationCode?: string | null;
  assignedCombination?: string | null;
  className?: string | null;
  studentId?: number | null;
  studentCode?: string | null;
  fixedClassName?: string | null;
  togetherGroup?: string | null;
  notes?: string | null;
}

export interface ApplicationListParams {
  status?: AdmissionApplicationStatus | '';
  q?: string;
}

export interface UpdateEnrollmentPayload {
  status: AdmissionApplicationStatus;
  reason?: string | null;
  checklist: PaperDossierChecklist;
}

export interface CloseEnrollmentResult {
  updated: number;
}

export interface UpdateApplicationChoicesPayload {
  firstChoice: string;
  secondChoice?: string | null;
  specializationCode?: string | null;
}

export interface UpdatePlacementConstraintsPayload {
  fixedClassName?: string | null;
  togetherGroup?: string | null;
  notes?: string | null;
}

// ============================================================================
// BƯỚC 5: XẾP LỚP TỰ ĐỘNG, CHỈNH TAY & DUYỆT BGH
// ============================================================================

export interface PlacementClassGroup {
  className: string;
  combinationCode: string;
  combinationName?: string | null;
  teacherId?: number | null;
  teacherName?: string | null;
  size: number;
  maleCount: number;
  femaleCount: number;
  averageScore: number;
  applicationIds: number[];
}

export interface PlacementUnassignedItem {
  applicationId: number;
  reason: string;
}

export interface PlacementBlocker {
  code?: string;
  message: string;
  count?: number;
}

export interface HomeroomTeacherOption {
  teacherId: number;
  fullName: string;
  subjectName?: string | null;
}

export interface PlacementPlan {
  version: number;
  status: PlacementPlanStatus;
  statusLabel?: string | null;
  classes: PlacementClassGroup[];
  unassigned: PlacementUnassignedItem[];
  blockers?: PlacementBlocker[];
  availableTeachers?: HomeroomTeacherOption[];
  approvedAt?: string | null;
  approvedByName?: string | null;
}

export interface UpdatePlacementPayload {
  version: number;
  moves: Array<{ applicationId: number; className: string }>;
  homerooms: Array<{ className: string; teacherId: number | null }>;
}

export interface ApprovePlacementPayload {
  version: number;
}

// ============================================================================
// BƯỚC 6: HOÀN TẤT, XUẤT LỚP & LỚP GVCN
// ============================================================================

export interface CompleteAdmissionPayload {
  version: number;
}

export interface CompleteAdmissionResult {
  createdStudents: number;
  createdEnrollments: number;
  guardianInvites: number;
}

export interface MyClassStudentItem {
  studentId?: number | null;
  studentCode: string;
  fullName: string;
  birthDate?: string | null;
  gender?: CandidateGender | string | null;
}

export interface MyPublishedClass {
  classId?: number | null;
  className: string;
  combinationCode: string;
  combinationName?: string | null;
  academicYearName?: string | null;
  size?: number;
  students: MyClassStudentItem[];
}

export type ClassExportFormat = 'xlsx' | 'print' | 'cards';

// ============================================================================
// CỔNG CÔNG KHAI: TRA CỨU MÃ XÁC NHẬN & TIN TUYỂN SINH K1
// ============================================================================

export interface PublicOfferOption {
  combinationCode: string;
  combinationName?: string | null;
  subjects?: string[];
  quota: number;
  remainingQuota?: number | null;
  specializationCodes?: string[];
}

export interface PublicLookupResponse {
  status: AdmissionApplicationStatus;
  statusLabel?: string | null;
  confirmed: boolean;
  canConfirm: boolean;
  canChoose: boolean;
  enrollmentDeadline: string;
  choiceDeadline: string;
  offers: PublicOfferOption[];
  confirmedAt?: string | null;
  firstChoice?: string | null;
  secondChoice?: string | null;
  specializationCode?: string | null;
  assignedCombination?: string | null;
  className?: string | null;
}

export interface PublicChoicesPayload {
  lookupCode: string;
  firstChoice: string;
  secondChoice: string;
  specializationCode?: string | null;
}

export interface PublicAdmissionNewsItem {
  id: number | string;
  type: AdmissionNewsType;
  typeLabel?: string | null;
  year?: number | null;
  title: string;
  summary?: string | null;
  sourceName: string;
  sourceUrl: string;
  publishedAt?: string | null;
  fetchedAt: string;
}

export interface PublicNewsSyncResult {
  fetched?: number;
  inserted?: number;
  updated?: number;
  sources?: Array<{
    sourceName: string;
    status: string;
    statusLabel?: string | null;
    count?: number;
    message?: string | null;
  }>;
}
