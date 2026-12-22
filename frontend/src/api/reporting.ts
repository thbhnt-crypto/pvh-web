import { apiClient } from './client';
export interface Notice { id: number; title: string; body: string; targetPath: string | null; createdAt: string; readAt: string | null }
export interface Dashboard { scope: string; counts: Record<string, number> }
export interface AttendanceReport { counts: Record<string, number>; recorded: number; presentRate: number | null; scope: string }
export interface AcademicReport { assessmentCount: number; publishedCount: number; enteredScores: number; publishedScores: number; averageScore: number | null; distribution: Record<string, number>; formula: string }
export interface Quality { studentId: number; studentCode: string; fullName: string; className: string; average: number | null; classification: string }
export interface SchoolSummary { academicYearName: string; termName: string; attendance: AttendanceReport; quality: Record<string, number>; studentCount: number; pendingArticleCount: number; pendingArticles: { id: number; title: string; channel: string; author: string; updatedAt: string }[] }
export interface TeacherLoad { id: number; fullName: string; periods: number; scheduledMinutes: number; departments: string | null; academicYearId: number | null; targetPeriods: number | null; minutesPerPeriod: number | null; equivalentPeriods: number | null; difference: number | null; workloadStatus: 'UNCONFIGURED' | 'UNDER' | 'ON_TARGET' | 'OVER'; targetVersion: number }
export interface Audit { id: number; occurredAt: string; actorId: string; actorRole: string | null; action: string; resourceType: string; resourceId: string; status: string; clientIp: string | null; payload: string | null; payloadRestricted: boolean }
export const reportingApi = {
  inbox: (page = 1, unread?: boolean, size = 20) => apiClient.getPaginated<Notice>('/notifications', { params: { page, size, unread } }),
  unread: () => apiClient.get<{ count: number }>('/notifications/unread-count'),
  read: (id: number) => apiClient.put<Notice>(`/notifications/${id}/read`),
  readAll: () => apiClient.put('/notifications/read-all'),
  dashboard: (academicYearId?: number) => apiClient.get<Dashboard>('/dashboard', { params: { academicYearId } }),
  schoolSummary: (termId: number) => apiClient.get<SchoolSummary>('/principal/summary', { params: { termId } }),
  technical: () => apiClient.get<Record<string, number>>('/admin/stats'),
  attendance: (academicYearId: number, classId?: number, from?: string, to?: string) => apiClient.get<AttendanceReport>('/reports/attendance', { params: { academicYearId, classId, from, to } }),
  academic: (termId: number, classId?: number, subjectId?: string, assessmentType?: string) => apiClient.get<AcademicReport>('/reports/academic', { params: { termId, classId, subjectId, assessmentType } }),
  quality: (termId: number, page: number, classId?: number, grade?: number, band?: string) => apiClient.getPaginated<Quality>('/principal/students', { params: { termId, page, classId, grade, band } }),
  teachers: (week?: string, academicYearId?: number) => apiClient.get<TeacherLoad[]>('/principal/teachers', { params: { week, academicYearId } }),
  saveWorkload: (teacherId: number, academicYearId: number, values: { targetPeriods: number; minutesPerPeriod: number; version: number }) => apiClient.put(`/principal/teachers/${teacherId}/workload-target`, values, { params: { academicYearId } }),
  clearWorkload: (teacherId: number, academicYearId: number, version: number) => apiClient.delete(`/principal/teachers/${teacherId}/workload-target`, { params: { academicYearId, version } }),
  audit: (page: number, action?: string, resourceType?: string) => apiClient.getPaginated<Audit>('/admin/audit-logs', { params: { page, action: action || undefined, resourceType: resourceType || undefined } }),
  stats: () => apiClient.get<{
    totalVisits: number;
    todayVisits: number;
    activeVisitors: number | null;
    onlineCounterAvailable: boolean;
    yesterdayVisits?: number;
    thisWeekVisits?: number;
    lastWeekVisits?: number;
    thisMonthVisits?: number;
    lastMonthVisits?: number;
  }>('/public/site-stats'),
  hit: () => apiClient.post('/public/site-stats/hit'),
};
export const metricLabels: Record<string, string> = {
  unreadNotifications: 'Thông báo chưa đọc', classes: 'Lớp học', students: 'Học sinh đang học', teachers: 'Giáo viên được phân công', unpublishedAssessments: 'Cột điểm chưa công bố', pendingScoreChanges: 'Yêu cầu sửa điểm chờ duyệt', linkedStudents: 'Học sinh liên kết', openAssignments: 'Bài tập còn hạn', classesInScope: 'Lớp trong phạm vi', assignmentsCreated: 'Bài tập đã giao', ungradedSubmissions: 'Bài nộp chưa chấm', users: 'Tài khoản', disabledUsers: 'Tài khoản vô hiệu hóa', departments: 'Phòng ban', storedFiles: 'Tệp lưu trữ', pendingOutbox: 'Sự kiện chờ xử lý', pendingMail: 'Email chờ gửi', failedMail: 'Email gửi thất bại',
};
// Only navigate to internal destinations; a stored notification is not a trusted URL.
export function noticeDestination(path: string | null): string | undefined {
  if (!path || [...path].some(c => c === '\\' || c.charCodeAt(0) < 32)) return undefined;
  if (/^\/tin-tuc\?article=[1-9]\d*$/.test(path)) return path;
  return /^\/(?:portal(?:\/|$)|ho-so(?:\/|$)|admin\/)/.test(path) ? path : undefined;
}
