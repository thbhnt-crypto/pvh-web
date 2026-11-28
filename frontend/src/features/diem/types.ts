import type { PaginatedData } from '@/types/api';

export type EvaluationMode = 'SCORE' | 'COMMENT';

export type GradebookStatus = 'UNINITIALIZED' | 'OPEN' | 'LOCKED' | 'PUBLISHED';

export type AbsenceType = 'NONE' | 'EXCUSED' | 'UNEXCUSED';

export type CommentGrade = 'DAT' | 'CHUA_DAT';

export type Tt22Level = 'TOT' | 'KHA' | 'DAT' | 'CHUA_DAT';

export type StudentTitle = 'HS_XUAT_SAC' | 'HS_GIOI' | null;

export type PromotionStatus =
  | 'LEN_LOP'
  | 'REN_LUYEN_HE'
  | 'KIEM_TRA_LAI'
  | 'REN_LUYEN_HE_VA_KIEM_TRA_LAI'
  | 'O_LAI'
  | 'O_LAI_LOP'
  | (string & {})
  | null;

export type SignoffStatus = 'UNSIGNED' | 'SIGNED' | 'NEEDS_RESIGN';

export type GradebookAction = 'LOCK' | 'REOPEN' | 'PUBLISH';

export type GradebookColumnKind = 'TX' | 'CHUYEN_DE' | 'CD' | 'MIDTERM' | 'FINAL' | (string & {});

export type ScoreChangeStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface GradebookColumn {
  assessmentId: number | null;
  key: string;
  kind: GradebookColumnKind;
  ordinal: number;
  title: string;
  label?: string | null;
  studyTopic?: boolean;
  specializedTopic?: boolean;
  chuyenDe?: boolean;
  isChuyenDe?: boolean;
  scheduledDate: string | null;
  maxAttempts: number;
}

export interface GradebookScoreCell {
  scoreId?: number | null;
  assessmentId: number;
  attempt: 1 | 2;
  value: number | null;
  absenceType: AbsenceType;
  absenceReason: string | null;
  commentValue: CommentGrade | null;
  version: number;
}

export interface GradebookStudentResult {
  average: number | null;
  commentValue: CommentGrade | null;
  complete: boolean;
}

export interface GradebookStudentRow {
  studentId: number;
  studentCode: string;
  fullName: string;
  scores: GradebookScoreCell[];
  result: GradebookStudentResult;
}

export interface GradebookPermissions {
  canInitialize: boolean;
  canEditScores: boolean;
  canLock: boolean;
  canReopen: boolean;
  canPublish: boolean;
}

export interface Tt22Gradebook {
  classId: number;
  className: string;
  termId: number;
  subjectId: string;
  subjectName: string;
  evaluationMode: EvaluationMode;
  periodsPerYear: number;
  txCount: number;
  status: GradebookStatus;
  version: number;
  lockedAt: string | null;
  publishedAt: string | null;
  columns: GradebookColumn[];
  students: GradebookStudentRow[];
  permissions: GradebookPermissions;
}

export interface InitializeGradebookPayload {
  termId: number;
}

export interface SaveScoreCellInput {
  studentId: number;
  assessmentId: number;
  attempt: 1 | 2;
  value: number | null;
  absenceType: AbsenceType;
  absenceReason: string | null;
  commentValue: CommentGrade | null;
  version?: number | null;
}

export interface SaveGradebookScoresPayload {
  termId: number;
  version: number;
  scores: SaveScoreCellInput[];
}

export interface UpdateGradebookStatusPayload {
  termId: number;
  version: number;
  action: GradebookAction;
  reason?: string | null;
}

export interface ScoreChangeItem {
  id: number;
  scoreId: number;
  studentId: number;
  studentCode?: string;
  studentName: string;
  classId?: number;
  className?: string;
  subjectId?: string;
  subjectName: string;
  assessmentTitle: string;
  attempt?: 1 | 2;
  evaluationMode?: EvaluationMode;
  oldValue: number | null;
  newValue: number | null;
  oldCommentValue?: CommentGrade | null;
  newCommentValue?: CommentGrade | null;
  reason: string;
  requesterId: number;
  requesterName?: string | null;
  evidenceFileId: string | null;
  status: ScoreChangeStatus | string;
  reviewerId: number | null;
  reviewerName?: string | null;
  reviewNotes: string | null;
  reviewedAt: string | null;
  createdAt?: string | null;
  version: number;
}

export interface CreateScoreChangePayload {
  scoreId: number;
  version: number;
  newValue: number | null;
  newCommentValue?: CommentGrade | null;
  reason: string;
  evidenceFileId?: string | null;
}

export interface ResolveScoreChangePayload {
  version: number;
  status: 'APPROVED' | 'REJECTED';
  reviewNotes: string;
}

export interface ScoreChangeListParams {
  status?: string;
  page?: number;
  size?: number;
}

export interface ClassSubjectMeta {
  subjectId: string;
  subjectName: string;
  evaluationMode: EvaluationMode;
}

export interface ClassStudentTermResultRow {
  studentId: number;
  studentCode: string;
  fullName: string;
  subjectAverages?: Record<string, number | CommentGrade | null>;
  termAverage?: number | null;
  learningResult: Tt22Level | null;
  conductResult: Tt22Level | null;
  title: StudentTitle;
  excusedAbsences: number;
  unexcusedAbsences: number;
  homeroomComment: string | null;
  version: number;
  lockedAt: string | null;
  rankInClass?: number | null;
  complete?: boolean;
}

export interface ClassResultsPermissions {
  canEditConduct: boolean;
}

export interface ClassResultsView {
  classId: number;
  className: string;
  termId: number;
  termNumber?: number;
  academicYearId?: number;
  academicYearName?: string;
  subjects: ClassSubjectMeta[];
  students: ClassStudentTermResultRow[];
  permissions: ClassResultsPermissions;
}

export interface UpdateConductPayload {
  termId: number;
  version: number;
  conductResult: Tt22Level | null;
  homeroomComment: string | null;
}

export interface TranscriptSubjectTerm {
  termId: number;
  termNumber: number;
  average: number | null;
  commentValue: CommentGrade | null;
  complete: boolean;
  published: boolean;
  txScores?: Array<number | CommentGrade | null>;
  txLabels?: string[];
  chuyenDeScore?: number | CommentGrade | null;
  gkScore?: number | CommentGrade | null;
  ckScore?: number | CommentGrade | null;
}

export interface TranscriptSubjectYearResult {
  average: number | null;
  commentValue: CommentGrade | null;
  complete: boolean;
}

export interface TranscriptSubjectRow {
  subjectId: string;
  subjectName: string;
  evaluationMode: EvaluationMode;
  periodsPerYear?: number;
  terms: TranscriptSubjectTerm[];
  year: TranscriptSubjectYearResult;
}

export interface TranscriptTermSummary {
  termId: number;
  termNumber: number;
  learningResult: Tt22Level | null;
  conductResult: Tt22Level | null;
  title: StudentTitle;
  excusedAbsences: number | null;
  unexcusedAbsences: number | null;
  homeroomComment: string | null;
  rankInClass?: number | null;
  version: number;
  lockedAt: string | null;
}

export interface TranscriptAnnualSummary {
  learningResult: Tt22Level | null;
  conductResult: Tt22Level | null;
  title: StudentTitle;
  promotionStatus: PromotionStatus;
  excusedAbsences: number | null;
  unexcusedAbsences: number | null;
  homeroomComment: string | null;
  rankInClass?: number | null;
  lockedAt: string | null;
}

export interface TranscriptSignoff {
  revision: number;
  status: SignoffStatus;
  signedBy: number | null;
  signedByName: string | null;
  signedAt: string | null;
}

export interface TranscriptPermissions {
  canSign: boolean;
  canExport: boolean;
}

export interface TranscriptYear {
  academicYearId: number;
  academicYearName: string;
  classId: number;
  className: string;
  grade: number;
  homeroomTeacherName?: string | null;
  subjects: TranscriptSubjectRow[];
  terms: TranscriptTermSummary[];
  annual: TranscriptAnnualSummary;
  signoff: TranscriptSignoff;
  permissions: TranscriptPermissions;
}

export interface TranscriptStudentInfo {
  id: number;
  studentCode: string;
  moetStudentId: string | null;
  fullName: string;
  dateOfBirth: string | null;
  gender?: string | null;
  ethnicity?: string | null;
  birthPlace?: string | null;
}

export interface StudentTranscriptResponse {
  student: TranscriptStudentInfo;
  years: TranscriptYear[];
}

export interface SignTranscriptPayload {
  revision: number;
}

export interface GradingDataResult<T> {
  data: T;
  fromFixture: boolean;
}

export interface GradingPaginatedResult<T> extends PaginatedData<T> {
  fromFixture: boolean;
}

export interface GradingDemoYearOption {
  id: number;
  name: string;
  isCurrent: boolean;
}

export interface GradingDemoTermOption {
  id: number;
  academicYearId: number;
  termNumber: 1 | 2;
  name: string;
  isCurrent: boolean;
}

export interface GradingDemoClassOption {
  id: number;
  academicYearId: number;
  name: string;
  grade: number;
  homeroomTeacherName: string;
}

export interface GradingDemoSubjectOption {
  id: string;
  name: string;
  evaluationMode: EvaluationMode;
  periodsPerYear: number;
  txCount: 2 | 3 | 4;
}

export interface GradingDemoStudentOption {
  id: number;
  studentCode: string;
  moetStudentId: string;
  fullName: string;
  dateOfBirth: string;
  classId: number;
  className: string;
}
