export type EvalLevel = 'CHUA_DAT' | 'DAT' | 'KHA' | 'TOT';

export interface StaffEvalRowDto {
  yearId: number;
  teacherId: number;
  teacherName: string;
  departmentName: string | null;
  framework: 'TT20_2018' | 'TT30_2026' | string;
  frameworkLabel: string;
  rank: string | null;
  rankLabel: string;
  status: 'NOT_STARTED' | 'SUBMITTED' | 'REVIEWED' | string;
  statusLabel: string;
  level: EvalLevel | null;
  levelLabel: string | null;
  trainingPeriods: number;
  targetPeriods: number;
  version: number;
  externalReviewRequired: boolean;
  reviewAuthorityLabel: string;
}

export interface StaffEvalCriterionDto {
  code: string;
  label: string;
  group: string;
  groupLabel: string;
  selfLevel: EvalLevel | null;
  reviewLevel: EvalLevel | null;
  selfLevelLabel: string | null;
  reviewLevelLabel: string | null;
}

export interface StaffTrainingEntryDto {
  id: number;
  program: 'P1' | 'P2' | 'P3' | string;
  programLabel: string;
  title: string;
  completedOn: string;
  periods: number;
  evidenceName: string | null;
}

export interface StaffEvalDetailDto {
  evaluation: StaffEvalRowDto;
  criteria: StaffEvalCriterionDto[];
  selfNote: string | null;
  reviewNote: string | null;
  training: StaffTrainingEntryDto[];
}

export interface StaffEvalSummaryDto {
  teachers: number;
  submitted: number;
  reviewed: number;
  onTrainingTarget: number;
}

export interface StaffEvalListData {
  items: StaffEvalRowDto[];
  summary: StaffEvalSummaryDto;
}

export interface SubmitEvalReviewRequest {
  version: number;
  ratings: Array<{ criterionCode: string; level: EvalLevel }>;
  note?: string;
}

export interface CreateTrainingEntryRequest {
  program: 'P1' | 'P2' | 'P3';
  title: string;
  completedOn: string;
  periods: number;
  evidenceName?: string;
}
