export type GraduationExamStatus =
  | 'PENDING'
  | 'REGISTRATION'
  | 'READY'
  | 'RESULTS'
  | 'FINALIZED';

export type GraduationCandidateStatus =
  | 'NOT_REGISTERED'
  | 'REGISTERED'
  | 'VERIFIED'
  | 'RESULT_RECORDED'
  | 'DECIDED';

export type TechnologyTrack = 'CONG_NGHE_CN' | 'CONG_NGHE_NN';

export interface GraduationExamDto {
  id: number;
  yearId: number;
  name: string;
  registrationOpens: string;
  registrationCloses: string;
  examDate: string;
  technologyTrack: TechnologyTrack | string | null;
  demo: boolean;
  status: GraduationExamStatus | string;
  statusLabel: string;
}

export interface GraduationExamSubjectDto {
  code: string;
  label: string;
}

export interface GraduationYearAverageDto {
  gradeLevel: number;
  average: number | null;
  signed: boolean;
  source: string;
  sourceLabel: string;
}

export interface GraduationEligibilityDto {
  eligible: boolean;
  pending: boolean;
  blockers: string[];
  learningResult: string | null;
  conductResult: string | null;
  absenceSessions: number | null;
  yearAverages: GraduationYearAverageDto[];
}

export interface GraduationDocumentsDto {
  application: boolean;
  photo: boolean;
  identity: boolean;
  awardsEvidence: boolean;
}

export interface GraduationScoreDto {
  subjectId: string;
  score: number;
}

export interface GraduationResultDto {
  examNumber: string;
  scores: GraduationScoreDto[];
  absent: boolean;
  cancelled: boolean;
  examAverage: number | null;
  schoolAverage: number | null;
  graduationScore: number | null;
  recommendedGraduated: boolean | null;
}

export interface GraduationDecisionDto {
  graduated: boolean;
  decisionReference: string;
  decisionDate: string;
}

export interface GraduationCandidateDto {
  studentId: number;
  studentCode: string;
  fullName: string;
  classId: number;
  className: string;
  status: GraduationCandidateStatus | string;
  statusLabel: string;
  version: number;
  electiveSubjects: string[];
  requiredSubjects: string[];
  selectableSubjects: GraduationExamSubjectDto[];
  documents: GraduationDocumentsDto;
  priorityPoints: number;
  incentivePoints: number;
  eligibility: GraduationEligibilityDto;
  result: GraduationResultDto | null;
  decision: GraduationDecisionDto | null;
}

export interface MyGraduationRegistrationDto {
  exam: GraduationExamDto;
  candidate: GraduationCandidateDto;
}

export interface GraduationCountsDto {
  created: number;
  existing: number;
}

export interface CreateGraduationExamPayload {
  yearId: number;
  name: string;
  registrationOpens: string;
  registrationCloses: string;
  examDate: string;
  technologyTrack?: TechnologyTrack | null;
}

export interface RegisterElectivesPayload {
  version: number;
  electiveSubjects: [string, string];
}

export interface VerifyCandidatePayload {
  version: number;
  documents: GraduationDocumentsDto;
  priorityPoints: number;
  incentivePoints: number;
}

export interface RecordExamResultPayload {
  version: number;
  examNumber: string;
  scores: GraduationScoreDto[];
  absent: boolean;
  cancelled: boolean;
}

export interface RecordDecisionsPayload {
  decisionReference: string;
  decisionDate: string;
  candidates: Array<{
    studentId: number;
    version: number;
    graduated: boolean;
  }>;
}
