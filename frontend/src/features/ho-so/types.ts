import type { PaginatedData } from '@/types/api';

export type GenderCode = 'MALE' | 'FEMALE' | 'NAM' | 'NU';

export type StudentStatusCode =
  | 'STUDYING'
  | 'RESERVED'
  | 'TRANSFERRED_OUT'
  | 'DROPPED'
  | 'GRADUATED';

export type FamilyRelationCode = 'FATHER' | 'MOTHER' | 'GUARDIAN' | 'OTHER';

export type StaffPositionCode =
  | 'HIEU_TRUONG'
  | 'PHO_HIEU_TRUONG'
  | 'TO_TRUONG'
  | 'TO_PHO'
  | 'GIAO_VIEN'
  | 'NHAN_VIEN';

export type RoleInDeptCode = 'HEAD' | 'DEPUTY' | 'MEMBER';

export type DegreeCode = 'CU_NHAN' | 'THAC_SI' | 'TIEN_SI';

export type ProfessionalRankCode = 'HANG_I' | 'HANG_II' | 'HANG_III';

export type EmploymentTypeCode = 'BIEN_CHE' | 'HOP_DONG';

export type PolicyFlagCode =
  | 'CON_THUONG_BINH'
  | 'CON_LIET_SI'
  | 'HO_NGHEO'
  | 'HO_CAN_NGHEO'
  | 'KHUYET_TAT'
  | 'DAN_TOC_THIEU_SO';

export type AdmissionMethodCode = 'THI_TUYEN' | 'XET_TUYEN' | 'TUYEN_THANG';

export type PoliticalTheoryCode = 'SO_CAP' | 'TRUNG_CAP' | 'CAO_CAP' | 'KHONG';

export type RewardLevelCode = 'LOP' | 'TRUONG' | 'PHUONG_XA' | 'THANH_PHO' | 'QUOC_GIA';

export type DisciplineFormCode = 'KHIEN_TRACH' | 'CANH_CAO' | 'TAM_DINH_CHI';

export type RewardStatusCode = 'PROPOSED' | 'APPROVED' | 'REJECTED';

export type DisciplineStatusCode = 'PROPOSED' | 'ACTIVE' | 'REVOKED' | 'REJECTED';

export interface StudentProfileSummary {
  id: number;
  studentCode: string;
  moetStudentId: string | null;
  fullName: string;
  gender: GenderCode | string;
  dateOfBirth: string | null;
  className: string;
  classId: number | null;
  grade?: number;
  status: StudentStatusCode | string;
  photoUrl: string | null;
}

export interface StudentIdentityInfo {
  lastName: string;
  middleName: string | null;
  firstName: string;
  fullName: string;
  gender: GenderCode | string;
  dateOfBirth: string | null;
  birthPlace: string | null;
  ethnicity: string | null;
  religion: string | null;
  nationality: string | null;
  hometown: string | null;
  identityNumber: string | null;
  photoUrl: string | null;
}

export interface StudentContactInfo {
  permanentAddress: string;
  currentAddress: string;
  phone: string | null;
  personalEmail: string | null;
}

export interface StudentSchoolingHistoryItem {
  effectiveDate: string;
  fromStatus: StudentStatusCode | string | null;
  toStatus: StudentStatusCode | string;
  fromClass: string | null;
  toClass: string | null;
  decisionNo: string | null;
  reason: string | null;
}

export interface StudentSchoolingInfo {
  enrollmentYear: number;
  currentClass: {
    id: number;
    name: string;
    homeroomTeacher: string | null;
  } | null;
  combination: {
    code: string;
    name: string;
  } | null;
  previousSchool: string | null;
  admissionScore: number | null;
  admissionMethod: AdmissionMethodCode | string | null;
  youthUnionJoinedAt: string | null;
  status: StudentStatusCode | string;
  history: StudentSchoolingHistoryItem[];
}

export interface StudentFamilyMember {
  id?: number;
  relation: FamilyRelationCode | string;
  fullName: string;
  birthYear: number | null;
  occupation: string | null;
  workplace: string | null;
  phone: string | null;
  email: string | null;
  isPrimaryContact: boolean;
  hasAccount: boolean;
}

export interface StudentFamilyMemberInput {
  id?: number;
  relation: FamilyRelationCode | string;
  fullName: string;
  birthYear: number | null;
  occupation: string | null;
  workplace: string | null;
  phone: string | null;
  email: string | null;
  isPrimaryContact: boolean;
}

export interface StudentSensitiveInfo {
  policyFlags: Array<PolicyFlagCode | string>;
  healthInsuranceNo: string | null;
  notesPrivate: string | null;
}

export interface StudentProfilePermissions {
  canEditContact: boolean;
  canEditSchooling: boolean;
  canViewSensitive: boolean;
}

export interface StudentProfileDetail {
  id: number;
  version?: number;
  studentCode: string;
  moetStudentId: string | null;
  identity: StudentIdentityInfo;
  contact: StudentContactInfo | null;
  schooling: StudentSchoolingInfo;
  family: StudentFamilyMember[];
  sensitive: StudentSensitiveInfo | null;
  permissions: StudentProfilePermissions;
}

export interface UpdateStudentContactPayload {
  version: number;
  permanentAddress: string;
  currentAddress: string;
  phone: string;
  personalEmail: string | null;
}

export interface UpdateStudentFamilyPayload {
  version: number;
  members: StudentFamilyMemberInput[];
}

export interface StudentAttendanceSummaryItem {
  termName: string;
  totalSessions?: number;
  presentCount?: number;
  excusedAbsences: number;
  unexcusedAbsences: number;
  lateCount: number;
  note?: string | null;
}

export interface StudentRewardDisciplineItem {
  id?: number | string;
  kind?: 'REWARD' | 'DISCIPLINE' | string;
  type?: 'REWARD' | 'DISCIPLINE' | string;
  date?: string;
  effectiveDate?: string;
  decidedAt?: string | null;
  year?: number;
  academicYearId?: number | null;
  academicYearName?: string | null;
  termName?: string;
  title?: string;
  content?: string | null;
  form?: DisciplineFormCode | string | null;
  level?: RewardLevelCode | string | null;
  decisionNo?: string | null;
  reason?: string | null;
  status?: string;
  revokedAt?: string | null;
  revokeReason?: string | null;
}

export interface StudentRewardRecord {
  id: number;
  kind?: 'REWARD';
  studentId: number;
  academicYearId: number | null;
  academicYearName?: string | null;
  level: RewardLevelCode | string;
  title: string;
  content: string | null;
  decisionNo: string | null;
  decidedAt: string | null;
  status: RewardStatusCode | string;
  proposedBy?: number | null;
  proposedByName?: string | null;
  decidedBy?: number | null;
  decidedByName?: string | null;
}

export interface StudentDisciplineRecord {
  id: number;
  kind?: 'DISCIPLINE';
  studentId: number;
  academicYearId: number | null;
  academicYearName?: string | null;
  form: DisciplineFormCode | string;
  reason: string;
  decisionNo: string | null;
  decidedAt: string | null;
  status: DisciplineStatusCode | string;
  revokedAt: string | null;
  revokeReason: string | null;
  proposedBy?: number | null;
  proposedByName?: string | null;
  decidedBy?: number | null;
  decidedByName?: string | null;
}

export interface StudentAffairsPermissions {
  canPropose: boolean;
  canDecide: boolean;
  canRevoke: boolean;
}

export interface StudentAffairsData {
  studentId: number;
  rewards: StudentRewardRecord[];
  disciplines: StudentDisciplineRecord[];
  permissions: StudentAffairsPermissions;
}

export interface SaveStudentRewardPayload {
  academicYearId?: number | null;
  level: RewardLevelCode | string;
  title: string;
  content?: string | null;
  decisionNo?: string | null;
  decidedAt?: string | null;
  status?: RewardStatusCode | string;
}

export interface SaveStudentDisciplinePayload {
  academicYearId?: number | null;
  form: DisciplineFormCode | string;
  reason: string;
  decisionNo?: string | null;
  decidedAt?: string | null;
  status?: DisciplineStatusCode | string;
}

export interface RevokeStudentDisciplinePayload {
  revokeReason: string;
  reason?: string;
}

export interface StudentLibraryItem {
  id?: number | string;
  kind?: 'PHYSICAL' | 'DIGITAL' | string;
  bookCode?: string;
  barcode?: string;
  barcodeOrRef?: string | null;
  title: string;
  borrowedAt: string;
  dueAt?: string | null;
  returnedAt?: string | null;
  lateDays?: number | null;
  status: string;
}

export interface StudentListParams {
  classId?: number;
  grade?: number;
  q?: string;
  status?: string;
  page?: number;
  size?: number;
}

export interface StaffProfileSummary {
  userId: number;
  staffCode: string;
  fullName: string;
  position: StaffPositionCode | string;
  department: {
    id: string;
    name: string;
  } | null;
  mainSubject: string | null;
  photoUrl: string | null;
}

export interface StaffIdentityInfo {
  fullName: string;
  gender: GenderCode | string;
  dateOfBirth: string | null;
  ethnicity: string | null;
  hometown: string | null;
  identityNumber: string | null;
  photoUrl: string | null;
}

export interface StaffContactInfo {
  phone: string | null;
  email: string | null;
  currentAddress: string | null;
}

export interface StaffJobInfo {
  position: StaffPositionCode | string;
  department: {
    id: string;
    name: string;
    roleInDept?: RoleInDeptCode | string | null;
  } | null;
  mainSubject: string | null;
  employmentType: EmploymentTypeCode | string | null;
  professionalRank: ProfessionalRankCode | string | null;
  joinedSectorAt: string | null;
  joinedSchoolAt: string | null;
}

export interface StaffQualificationsInfo {
  degree: DegreeCode | string | null;
  major: string | null;
  trainingInstitution: string | null;
  politicalTheory: PoliticalTheoryCode | string | null;
  partyJoinedAt: string | null;
  foreignLanguageCert: string | null;
  itCert: string | null;
}

export interface StaffWorkHistoryItem {
  fromDate: string;
  toDate: string | null;
  unit: string;
  position: string;
}

export interface StaffRewardItem {
  year: number;
  title: string;
  level: RewardLevelCode | string;
  decisionNo: string | null;
}

export interface StaffTeachingItem {
  className: string;
  subject: string;
  termName: string;
}

export interface StaffProfilePermissions {
  canEdit: boolean;
  canViewSensitive: boolean;
}

export interface StaffProfileDetail {
  userId: number;
  version?: number;
  staffCode: string;
  identity: StaffIdentityInfo;
  contact: StaffContactInfo;
  job: StaffJobInfo;
  qualifications: StaffQualificationsInfo;
  workHistory: StaffWorkHistoryItem[];
  rewards: StaffRewardItem[];
  teaching: StaffTeachingItem[];
  permissions: StaffProfilePermissions;
}

export interface StaffListParams {
  departmentId?: string;
  position?: string;
  q?: string;
  page?: number;
  size?: number;
}

export interface GuardianLinkedChild {
  id: number;
  studentId?: number;
  studentCode?: string;
  fullName: string;
  className?: string;
  relationship?: FamilyRelationCode | string;
}

export interface GuardianProfileData extends Record<string, unknown> {
  fullName?: string;
  email?: string;
  phone?: string | null;
  relationship?: FamilyRelationCode | string;
  linkedStudents?: GuardianLinkedChild[];
  children?: GuardianLinkedChild[];
}

export interface MeProfileResponse {
  kind: 'STUDENT' | 'STAFF' | 'GUARDIAN';
  profile: StudentProfileDetail | StaffProfileDetail | Record<string, unknown>;
}

export interface ProfileListResult<T> extends PaginatedData<T> {
  fromFixture: boolean;
}

export interface ProfileDataResult<T> {
  data: T;
  fromFixture: boolean;
}
