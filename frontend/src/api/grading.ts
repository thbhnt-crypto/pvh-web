import { apiClient } from './client';
import type { Assessment, Gradebook, ScoreChange, StudentGrades, SchoolSchedule, ScheduleInput } from '../types/grading';
export const gradingApi = {
  gradebook: (classId: number, termId: number, subjectId: string) => apiClient.get<Gradebook>(`/scores/class/${classId}/subject/${subjectId}`, { params: { termId } }),
  createAssessment: (data: { classId: number; termId: number; subjectId: string; title: string; assessmentType: string }) => apiClient.post<Assessment>('/assessments', data),
  save: (assessmentId: number, version: number, scores: Array<{ studentId: number; value: number; version?: number }>) => apiClient.put<Gradebook>('/scores/batch-save', { assessmentId, version, scores }),
  publish: (id: number, version: number) => apiClient.put<Assessment>(`/assessments/${id}/publish`, { version }),
  myGrades: (termId: number, studentId: number) => apiClient.get<StudentGrades>('/scores/my-grades', { params: { termId, studentId } }),
  requestChange: (data: { scoreId: number; version: number; newValue: number; reason: string; evidenceFileId?: string }) => apiClient.post<ScoreChange>('/score-change-requests', data),
  changes: (status: string | undefined, page: number) => apiClient.getPaginated<ScoreChange>('/score-change-requests', { params: { status, page } }),
  resolve: (id: number, version: number, status: string, reviewNotes: string) => apiClient.put<ScoreChange>(`/score-change-requests/${id}/resolve`, { version, status, reviewNotes }),
  schedules: (kind: string, page: number, classId?: number) => apiClient.getPaginated<SchoolSchedule>(`/schedules/${kind}`, { params: { page, classId } }),
  saveSchedule: (kind: string, data: ScheduleInput, id?: number) => id ? apiClient.put<SchoolSchedule>(`/schedules/${kind}/${id}`, data) : apiClient.post<SchoolSchedule>(`/schedules/${kind}`, data),
};
