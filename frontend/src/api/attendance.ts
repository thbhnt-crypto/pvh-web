import { apiClient } from './client';
import type { AttendanceSession, AttendanceRecord, AttendanceChange, AttendanceHistory, AttendanceSummary, LeaveRequest, LeaveInput, UploadedFile } from '../types/attendance';
type Params = Record<string, string | number | undefined>;
export const attendanceApi = {
  sessions: (params: Params) => apiClient.getPaginated<AttendanceSession>('/attendance-sessions', { params }),
  session: (id: number) => apiClient.get<AttendanceSession>(`/attendance-sessions/${id}`),
  create: (data: { classId: number; sessionDate: string; sessionType: string }) => apiClient.post<AttendanceSession>('/attendance-sessions', data),
  save: (session: AttendanceSession, records: AttendanceRecord[]) => apiClient.put<AttendanceSession>(`/attendance-sessions/${session.id}/batch-save`, { version: session.version, records: records.map(r => ({ studentId: r.studentId, status: r.status, reason: r.reason, version: r.version })) }),
  lock: (id: number, version: number) => apiClient.put<AttendanceSession>(`/attendance-sessions/${id}/lock`, { version }),
  correct: (id: number, version: number, status: string, editReason: string) => apiClient.put<AttendanceRecord>(`/attendance-records/${id}/edit`, { version, status, editReason }),
  changes: (id: number) => apiClient.get<AttendanceChange[]>(`/attendance-records/${id}/changes`),
  records: (params: Params) => apiClient.getPaginated<AttendanceHistory>('/attendance-records', { params }),
  summary: (params: Params) => apiClient.get<AttendanceSummary[]>('/attendance-summary', { params }),
  leaves: (params: Params) => apiClient.getPaginated<LeaveRequest>('/leave-requests', { params }),
  requestLeave: (data: LeaveInput) => apiClient.post<LeaveRequest>('/leave-requests', data),
  review: (id: number, version: number, status: string, reviewNotes: string) => apiClient.put<LeaveRequest>(`/leave-requests/${id}/review`, { version, status, reviewNotes }),
  upload: (file: File) => { const data = new FormData(); data.set('file', file); return apiClient.post<UploadedFile>('/files', data); },
};
