import type { CommentGrade, EvaluationMode, Tt22Level } from '@/features/diem/types';

export type { CommentGrade, EvaluationMode, Tt22Level };

export type RetestCaseStatus = 'PENDING' | 'FINALIZED';
export type RetestOutcome = 'LEN_LOP' | 'O_LAI';
export type SummerTrainingResult = 'DAT' | 'CHUA_DAT';
export type SummerCaseCategory = 'RE_EXAM' | 'SUMMER_CONDUCT' | 'BOTH';

export interface RetestTrainingDto {
  required: boolean;
  result: SummerTrainingResult | null;
  notes: string | null;
  guardianConfirmed: boolean;
  evaluatedAt: string | null;
}

export interface RetestSubjectDto {
  subjectId: string;
  subjectName: string;
  evaluationMode: EvaluationMode;
  originalScore: number | null;
  originalComment: CommentGrade | null;
  startsAt: string | null;
  location: string | null;
  score: number | null;
  commentResult: CommentGrade | null;
  notes: string | null;
}

export interface RetestCaseDto {
  studentId: number;
  studentCode: string;
  fullName: string;
  classId: number;
  className: string;
  gradeLevel: number;
  version: number;
  status: RetestCaseStatus;
  statusLabel: string;
  originalLearningResult: Tt22Level | string;
  originalConductResult: Tt22Level | string;
  originalPromotionStatus: string;
  absenceSessions: number;
  training: RetestTrainingDto;
  subjects: RetestSubjectDto[];
  latestRevision: number | null;
}

export interface RetestScheduleRowDto {
  studentId: number;
  studentCode: string;
  fullName: string;
  classId: number;
  className: string;
  subjectId: string;
  subjectName: string;
  startsAt: string | null;
  location: string | null;
}

export interface RetestGenerateResult {
  created: number;
  existing: number;
}

export interface RetestPreviewDto {
  version: number;
  canFinalize: boolean;
  blockers: string[];
  learningResult: string | null;
  conductResult: string | null;
  absenceSessions: number;
  outcome: RetestOutcome | string | null;
}

export interface RetestRevisionSnapshotAnnual {
  learning_result?: string | null;
  conduct_result?: string | null;
  promotion_status?: string | null;
  title?: string | null;
}

export interface RetestRevisionSnapshotSubject {
  subject_id?: string;
  avg_score?: number | null;
  comment_value?: string | null;
}

export interface RetestRevisionSnapshot {
  annual?: RetestRevisionSnapshotAnnual | null;
  subjects?: RetestRevisionSnapshotSubject[] | null;
}

export interface RetestRevisionDto {
  revision: number;
  caseVersion: number;
  before: RetestRevisionSnapshot | null;
  after: RetestRevisionSnapshot | null;
  outcome: RetestOutcome | string;
  reason: string;
  reviewedAt: string;
  reviewedBy: number | null;
}

export interface SetRetestSchedulePayload {
  version: number;
  startsAt: string;
  location: string;
}

export interface SetSummerTrainingPayload {
  version: number;
  result: SummerTrainingResult;
  notes: string;
  guardianConfirmed: boolean;
}

export interface SetRetestResultPayload {
  version: number;
  score: number | null;
  commentResult: CommentGrade | null;
  notes: string | null;
}

export interface FinalizeRetestPayload {
  version: number;
  reason: string;
}

export interface GuardianLinkedChildOption {
  studentId: number;
  studentCode: string;
  fullName: string;
  className?: string | null;
}
