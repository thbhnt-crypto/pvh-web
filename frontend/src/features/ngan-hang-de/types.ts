export type QuestionType = 'MCQ' | 'TRUE_FALSE_4' | 'SHORT_ANSWER' | 'ESSAY';
export type QuestionDifficulty = 'NB' | 'TH' | 'VD' | 'VDC';
export type MatrixDifficulty = QuestionDifficulty | 'ANY';
export type QuestionSource = 'VNHSGE' | 'TEACHER' | 'IMPORT';
export type WorkflowStatus = 'DRAFT' | 'SHARED' | 'APPROVED';
export type ExamType = 'QUIZ15' | 'MIDTERM' | 'FINAL' | 'MOCK' | 'PRACTICE';
export type ExamVisibility = 'PRIVATE' | 'DEPARTMENT';
export type ImportFileFormat = 'XLSX' | 'CSV' | 'GIFT' | 'MOODLE_XML';
export type AssignmentWindowStatus = 'UPCOMING' | 'OPEN' | 'CLOSED';
export type AttemptStatus = 'IN_PROGRESS' | 'SUBMITTED' | 'GRADED';
export type ReviewAction = 'APPROVE' | 'REJECT';

export interface QuestionOptionDto {
  id?: number | null;
  label: string;
  content: string;
  isCorrect?: boolean | null;
}

export interface QuestionOptionInput {
  label: string;
  content: string;
  isCorrect?: boolean;
}

export interface QuestionDto {
  id: number;
  version: number;
  subjectId: string;
  subjectName: string;
  grade: number;
  topic: string | null;
  type: QuestionType;
  content: string;
  options: QuestionOptionDto[];
  answerKey: string | null;
  explanation: string | null;
  difficulty: QuestionDifficulty | null;
  source: QuestionSource;
  sourceRef: string | null;
  sourceCitation: string | null;
  hasQuestionImage: boolean;
  questionImageUrl: string | null;
  hasAnswerImage: boolean;
  answerImageUrl: string | null;
  mediaFileIds: string[];
  ownerId: number | null;
  ownerName: string | null;
  departmentId: string | null;
  status: WorkflowStatus;
  reviewNotes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertQuestionRequest {
  version?: number;
  subjectId: string;
  grade: number;
  topic?: string | null;
  type: QuestionType;
  difficulty?: QuestionDifficulty | null;
  content: string;
  options?: QuestionOptionInput[];
  answerKey?: string | null;
  explanation?: string | null;
  mediaFileIds?: string[];
}

export interface ReviewDecisionRequest {
  action: ReviewAction;
  reviewNotes?: string;
}

export interface SourceSubjectCountDto {
  subjectId: string;
  subjectName: string;
  vnhsgeCount: number;
  teacherCount: number;
  importCount: number;
  totalCount: number;
}

export interface SourcesSummaryDto {
  totalQuestions: number;
  totalVnhsgeQuestions: number;
  vnhsgeCitation: string;
  vnhsgeRepoUrl: string;
  bySubject: SourceSubjectCountDto[];
}

export interface ImportQuestionsResultDto {
  importedCount: number;
  byType: Record<string, number>;
  items: QuestionDto[];
}

export interface ExamQuestionItemInput {
  questionId: number;
  points: number;
}

export interface UpsertExamRequest {
  version?: number;
  title: string;
  description?: string | null;
  subjectId: string;
  grade: number;
  termId?: number | null;
  examType: ExamType;
  durationMin: number;
  totalPoints?: number;
  fileId?: string | null;
  questions: ExamQuestionItemInput[];
}

export interface MatrixRuleInput {
  type: QuestionType;
  difficulty?: MatrixDifficulty | null;
  topic?: string | null;
  count: number;
  pointsEach: number;
}

export interface GenerateExamRequest {
  title: string;
  description?: string | null;
  subjectId: string;
  grade: number;
  termId?: number | null;
  examType: ExamType;
  durationMin: number;
  totalPoints?: number;
  seed?: number;
  matrix: MatrixRuleInput[];
}

export interface ExamQuestionItemDto {
  ordinal: number;
  points: number;
  question: QuestionDto;
}

export interface ExamAssignmentDto {
  id: number;
  examId: number;
  classId: number;
  className: string;
  gradeLevel: number;
  openAt: string;
  closeAt: string;
  maxAttempts: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  submittedCount: number;
  createdAt: string;
}

export interface ExamSummaryDto {
  id: number;
  version: number;
  title: string;
  description: string | null;
  subjectId: string;
  subjectName: string;
  grade: number;
  termId: number | null;
  examType: ExamType;
  durationMin: number;
  totalPoints: number;
  questionCount: number;
  visibility: ExamVisibility;
  status: WorkflowStatus;
  fileId: string | null;
  generatorSeed: number | null;
  ownerId: number | null;
  ownerName: string | null;
  departmentId: string | null;
  reviewNotes: string | null;
  assignedClassCount: number;
  attemptCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ExamDetailDto {
  exam: ExamSummaryDto;
  questions: ExamQuestionItemDto[];
  assignments: ExamAssignmentDto[];
}

export interface AssignExamRequest {
  classIds: number[];
  openAt: string;
  closeAt: string;
  maxAttempts: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
}

export interface StudentAssignedExamDto {
  assignmentId: number;
  examId: number;
  title: string;
  description: string | null;
  subjectId: string;
  subjectName: string;
  examType: ExamType;
  durationMin: number;
  totalPoints: number;
  questionCount: number;
  fileId: string | null;
  classId: number;
  className: string;
  openAt: string;
  closeAt: string;
  windowStatus: AssignmentWindowStatus;
  maxAttempts: number;
  attemptsUsed: number;
  activeAttemptId: number | null;
  bestScore: number | null;
}

export interface AttemptQuestionDto {
  questionId: number;
  displayOrder: number;
  points: number;
  type: QuestionType;
  content: string;
  hasQuestionImage: boolean;
  questionImageUrl: string | null;
  options: QuestionOptionDto[];
  studentAnswer: string | null;
  isCorrect: boolean | null;
  earnedScore: number | null;
  teacherComment: string | null;
  answerKey: string | null;
  explanation: string | null;
  answerImageUrl: string | null;
}

export interface AttemptDetailDto {
  attemptId: number;
  examId: number;
  assignmentId: number | null;
  examTitle: string;
  subjectId: string;
  subjectName: string;
  examType: ExamType;
  durationMin: number;
  totalPoints: number;
  studentId: number;
  studentCode: string;
  studentName: string;
  className: string | null;
  attemptNo: number;
  startedAt: string;
  expiresAt: string;
  submittedAt: string | null;
  remainingSeconds: number;
  status: AttemptStatus;
  autoSubmittedByTimeout: boolean;
  autoScore: number | null;
  manualScore: number | null;
  finalScore: number | null;
  pendingManualCount: number;
  questions: AttemptQuestionDto[];
}

export interface AnswerItemInput {
  questionId: number;
  answer: string | null;
}

export interface SaveAnswersRequest {
  answers: AnswerItemInput[];
}

export interface AttemptSummaryRowDto {
  attemptId: number;
  examId: number;
  studentId: number;
  studentCode: string;
  studentName: string;
  classId: number | null;
  className: string | null;
  attemptNo: number;
  startedAt: string;
  submittedAt: string | null;
  status: AttemptStatus;
  autoScore: number | null;
  manualScore: number | null;
  finalScore: number | null;
  pendingManualCount: number;
}

export interface EssayGradeItemInput {
  questionId: number;
  score: number;
  teacherComment?: string;
}

export interface GradeAttemptRequest {
  grades: EssayGradeItemInput[];
}

export interface ScoreBucketDto {
  bucket: string;
  min: number;
  max: number;
  count: number;
}

export interface QuestionAccuracyDto {
  questionId: number;
  ordinal: number;
  type: QuestionType;
  difficulty: QuestionDifficulty | null;
  topic: string | null;
  points: number;
  answeredCount: number;
  fullCreditCount: number;
  correctRatePercent: number;
  averageEarnedPoints: number;
}

export interface ExamStatisticsDto {
  examId: number;
  examTitle: string;
  subjectId: string;
  totalPoints: number;
  classId: number | null;
  totalSubmittedOrGraded: number;
  gradedCount: number;
  pendingManualCount: number;
  averageScore: number | null;
  medianScore: number | null;
  minScore: number | null;
  maxScore: number | null;
  passRatePercent: number | null;
  spectrum: ScoreBucketDto[];
  questionStats: QuestionAccuracyDto[];
}

export interface SubjectProgressDto {
  subjectId: string;
  subjectName: string;
  assignedCount: number;
  completedExamsCount: number;
  attemptsCount: number;
  averageScoreOn10: number | null;
}

export interface WeakTopicDto {
  subjectId: string;
  topic: string;
  questionsAttempted: number;
  accuracyPercent: number;
}

export interface StudentPracticeProgressDto {
  studentId: number;
  studentCode: string;
  studentName: string;
  className: string | null;
  assignedExamsCount: number;
  completedExamsCount: number;
  totalAttemptsCount: number;
  completionRatePercent: number;
  overallAverageOn10: number | null;
  bySubject: SubjectProgressDto[];
  weakTopics: WeakTopicDto[];
  recentAttempts: AttemptSummaryRowDto[];
}
