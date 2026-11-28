import { apiClient } from '@/api/client';
import type { PaginatedData } from '@/types/api';
import type {
  AssignExamRequest,
  AttemptDetailDto,
  AttemptSummaryRowDto,
  ExamAssignmentDto,
  ExamDetailDto,
  ExamStatisticsDto,
  ExamSummaryDto,
  GenerateExamRequest,
  GradeAttemptRequest,
  ImportFileFormat,
  ImportQuestionsResultDto,
  QuestionDto,
  ReviewDecisionRequest,
  SaveAnswersRequest,
  SourcesSummaryDto,
  StudentAssignedExamDto,
  StudentPracticeProgressDto,
  UpsertExamRequest,
  UpsertQuestionRequest,
} from './types';

export interface QuestionListParams {
  subjectId?: string;
  grade?: number;
  topic?: string;
  type?: string;
  difficulty?: string;
  source?: string;
  status?: string;
  departmentId?: string;
  ownerOnly?: boolean;
  q?: string;
  /** 0-based page index per ExamBankController */
  page?: number;
  size?: number;
}

export interface ExamListParams {
  subjectId?: string;
  grade?: number;
  termId?: number;
  examType?: string;
  status?: string;
  visibility?: string;
  departmentId?: string;
  ownerOnly?: boolean;
  q?: string;
  /** 0-based page index per ExamBankController */
  page?: number;
  size?: number;
}

export const examBankApi = {
  // 1. Question Bank
  listQuestions: (params: QuestionListParams = {}): Promise<PaginatedData<QuestionDto>> =>
    apiClient.getPaginated<QuestionDto>('/exambank/questions', {
      params: { ...params },
    }),

  getSourcesSummary: (): Promise<SourcesSummaryDto> =>
    apiClient.get<SourcesSummaryDto>('/exambank/questions/sources-summary'),

  getImportTemplateUrl: (format: ImportFileFormat): string =>
    `/api/v1/exambank/questions/import-template?format=${encodeURIComponent(format)}`,

  importQuestions: (payload: {
    file: File;
    format: ImportFileFormat;
    subjectId: string;
    grade: number;
    topic?: string;
  }): Promise<ImportQuestionsResultDto> => {
    const form = new FormData();
    form.set('file', payload.file);
    form.set('format', payload.format);
    form.set('subjectId', payload.subjectId);
    form.set('grade', String(payload.grade));
    if (payload.topic && payload.topic.trim()) {
      form.set('topic', payload.topic.trim());
    }
    return apiClient.post<ImportQuestionsResultDto>('/exambank/questions/import', form);
  },

  getQuestion: (id: number): Promise<QuestionDto> =>
    apiClient.get<QuestionDto>(`/exambank/questions/${id}`),

  createQuestion: (body: UpsertQuestionRequest): Promise<QuestionDto> =>
    apiClient.post<QuestionDto>('/exambank/questions', body),

  updateQuestion: (id: number, body: UpsertQuestionRequest): Promise<QuestionDto> =>
    apiClient.put<QuestionDto>(`/exambank/questions/${id}`, body),

  deleteQuestion: (id: number): Promise<void> =>
    apiClient.delete<void>(`/exambank/questions/${id}`),

  shareQuestion: (id: number): Promise<QuestionDto> =>
    apiClient.post<QuestionDto>(`/exambank/questions/${id}/share`),

  reviewQuestion: (id: number, body: ReviewDecisionRequest): Promise<QuestionDto> =>
    apiClient.post<QuestionDto>(`/exambank/questions/${id}/review`, body),

  // 2. Exams & Assignments
  listExams: (params: ExamListParams = {}): Promise<PaginatedData<ExamSummaryDto>> =>
    apiClient.getPaginated<ExamSummaryDto>('/exambank/exams', {
      params: { ...params },
    }),

  getExamDetail: (examId: number): Promise<ExamDetailDto> =>
    apiClient.get<ExamDetailDto>(`/exambank/exams/${examId}`),

  createExam: (body: UpsertExamRequest): Promise<ExamDetailDto> =>
    apiClient.post<ExamDetailDto>('/exambank/exams', body),

  generateExam: (body: GenerateExamRequest): Promise<ExamDetailDto> =>
    apiClient.post<ExamDetailDto>('/exambank/exams/generate', body),

  updateExam: (examId: number, body: UpsertExamRequest): Promise<ExamDetailDto> =>
    apiClient.put<ExamDetailDto>(`/exambank/exams/${examId}`, body),

  deleteExam: (examId: number): Promise<void> =>
    apiClient.delete<void>(`/exambank/exams/${examId}`),

  shareExam: (examId: number): Promise<ExamSummaryDto> =>
    apiClient.post<ExamSummaryDto>(`/exambank/exams/${examId}/share`),

  reviewExam: (examId: number, body: ReviewDecisionRequest): Promise<ExamSummaryDto> =>
    apiClient.post<ExamSummaryDto>(`/exambank/exams/${examId}/review`, body),

  listAssignments: (examId: number): Promise<ExamAssignmentDto[]> =>
    apiClient.get<ExamAssignmentDto[]>(`/exambank/exams/${examId}/assignments`),

  assignExam: (examId: number, body: AssignExamRequest): Promise<ExamAssignmentDto[]> =>
    apiClient.post<ExamAssignmentDto[]>(`/exambank/exams/${examId}/assignments`, body),

  deleteAssignment: (assignmentId: number): Promise<void> =>
    apiClient.delete<void>(`/exambank/assignments/${assignmentId}`),

  // 3. Student Timed Attempts & Essay Grading
  listStudentAssignments: (subjectId?: string): Promise<StudentAssignedExamDto[]> =>
    apiClient.get<StudentAssignedExamDto[]>('/exambank/student/assignments', {
      params: subjectId ? { subjectId } : undefined,
    }),

  startAttempt: (assignmentId: number): Promise<AttemptDetailDto> =>
    apiClient.post<AttemptDetailDto>(`/exambank/assignments/${assignmentId}/attempts`),

  getAttempt: (attemptId: number): Promise<AttemptDetailDto> =>
    apiClient.get<AttemptDetailDto>(`/exambank/attempts/${attemptId}`),

  saveDraftAnswers: (attemptId: number, body: SaveAnswersRequest): Promise<AttemptDetailDto> =>
    apiClient.put<AttemptDetailDto>(`/exambank/attempts/${attemptId}/answers`, body),

  submitAttempt: (attemptId: number, body?: SaveAnswersRequest): Promise<AttemptDetailDto> =>
    apiClient.post<AttemptDetailDto>(`/exambank/attempts/${attemptId}/submit`, body ?? { answers: [] }),

  listExamAttempts: (
    examId: number,
    params?: { classId?: number; status?: string },
  ): Promise<AttemptSummaryRowDto[]> =>
    apiClient.get<AttemptSummaryRowDto[]>(`/exambank/exams/${examId}/attempts`, {
      params: params ? { ...params } : undefined,
    }),

  gradeEssayAttempt: (attemptId: number, body: GradeAttemptRequest): Promise<AttemptDetailDto> =>
    apiClient.post<AttemptDetailDto>(`/exambank/attempts/${attemptId}/grade`, body),

  // 4. Statistics & Practice Progress
  getExamStatistics: (examId: number, classId?: number): Promise<ExamStatisticsDto> =>
    apiClient.get<ExamStatisticsDto>(`/exambank/exams/${examId}/statistics`, {
      params: classId ? { classId } : undefined,
    }),

  getMyProgress: (subjectId?: string): Promise<StudentPracticeProgressDto> =>
    apiClient.get<StudentPracticeProgressDto>('/exambank/student/progress', {
      params: subjectId ? { subjectId } : undefined,
    }),

  getStudentProgress: (studentId: number, subjectId?: string): Promise<StudentPracticeProgressDto> =>
    apiClient.get<StudentPracticeProgressDto>(`/exambank/stats/students/${studentId}`, {
      params: subjectId ? { subjectId } : undefined,
    }),
};
