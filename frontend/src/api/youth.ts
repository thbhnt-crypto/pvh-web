import { apiClient } from './client';
export interface Branch { id: number; classId: number; className: string; gradeLevel: number; academicYearId: number; secretaryId: number | null; secretaryName: string | null; rating: string | null; memberCount: number; version: number }
export interface YouthMember { id: number; studentId: number; studentCode: string; fullName: string; branchId: number; className: string; cardCode: string; joinedDate: string; status: string; version: number }
export interface Activity { id: number; authorId: number; title: string; description: string; startsAt: string; endsAt: string; location: string; status: string; branchIds: number[]; secretaryReviewer: number | null; principalReviewer: number | null; reviewNotes: string | null; version: number }
export interface ActivityRecord { memberId: number; studentCode: string; fullName: string; branchId: number; status: string | null; notes: string | null; version: number }
export interface Ranking { classId: number; className: string; rank: number; basePoints: number; adjustment: number; total: number }
export interface EmulationLog { id: number; classId: number; weekStart: string; points: number; reason: string; actorId: number; requestId: string | null; createdAt: string }
export interface Nominee { studentId: number; studentCode: string; fullName: string; reason: string; rank: number }
export interface Honor { id: number; academicYearId: number; title: string; awardTitle: string; status: string; authorId: number; reviewerId: number | null; reviewNotes: string | null; publishedAt: string | null; nominees: Nominee[]; version: number }
export interface Achievement { id: number; title: string; description: string; awardedOn: string; withdrawn: boolean; version: number }
export interface YouthOverview { branches: number; activeMembers: number; pendingActivities: number; approvedActivities: number; membersByGrade: Record<number, number>; activityAttendance: Record<string, number> }
export interface YouthAudit { id: number; occurredAt: string; actorId: string; action: string; resourceType: string; resourceId: string; status: string }
export const youthApi = {
  branches: (academicYearId?: number) => apiClient.get<Branch[]>('/youth/branches', { params: { academicYearId } }),
  saveBranch: (r: Pick<Branch, 'classId' | 'secretaryId' | 'rating' | 'version'>, id?: number) => id ? apiClient.put<Branch>(`/youth/branches/${id}`, r) : apiClient.post<Branch>('/youth/branches', r),
  candidates: (id: number) => apiClient.get<Array<{ id: number; studentCode: string; fullName: string }>>(`/youth/branches/${id}/candidates`),
  members: (branchId: number | undefined, search: string, status: string | undefined, page: number, academicYearId?: number) => apiClient.getPaginated<YouthMember>('/youth/members', { params: { academicYearId, branchId, search, status, page } }),
  saveMember: (r: Pick<YouthMember, 'studentId' | 'branchId' | 'cardCode' | 'joinedDate' | 'status' | 'version'>, id?: number) => id ? apiClient.put<YouthMember>(`/youth/members/${id}`, r) : apiClient.post<YouthMember>('/youth/members', r),
  card: (code: string) => apiClient.get<{ available: boolean }>(`/youth/members/check-code/${encodeURIComponent(code)}`),
  archive: (m: YouthMember) => apiClient.delete<YouthMember>(`/youth/members/${m.id}`, { body: { version: m.version, notes: 'Ngừng hoạt động' } }),
  activities: (page: number, academicYearId?: number) => apiClient.getPaginated<Activity>('/youth/activities', { params: { academicYearId, page } }),
  saveActivity: (r: Pick<Activity, 'title' | 'description' | 'startsAt' | 'endsAt' | 'location' | 'branchIds' | 'version'>, id?: number) => id ? apiClient.put<Activity>(`/youth/activities/${id}`, r) : apiClient.post<Activity>('/youth/activities', r),
  reviewActivity: (r: Activity, action: string, notes: string) => apiClient.put<Activity>(`/youth/activities/${r.id}/status`, { version: r.version, action, notes }),
  attendance: (id: number) => apiClient.get<{ version: number; records: ActivityRecord[] }>(`/youth/attendance/${id}`),
  saveAttendance: (id: number, version: number, records: ActivityRecord[]) => apiClient.put<{ version: number; records: ActivityRecord[] }>(`/youth/attendance/${id}`, { version, records }),
  ranking: (academicYearId: number, week?: string) => apiClient.get<Ranking[]>('/youth/emulation', { params: { academicYearId, week } }),
  points: (classId: number, weekStart: string, points: number, reason: string, requestId: string) => apiClient.post<EmulationLog>('/youth/emulation/log', { classId, weekStart, points, reason, requestId }),
  pointHistory: (id: number, week?: string) => apiClient.get<EmulationLog[]>(`/youth/emulation/logs/${id}`, { params: { week } }),
  honors: (academicYearId: number | undefined, page: number) => apiClient.getPaginated<Honor>('/youth/honors', { params: { academicYearId, page } }),
  saveHonor: (r: Pick<Honor, 'academicYearId' | 'title' | 'awardTitle' | 'version'> & { nominees: Array<Pick<Nominee, 'studentId' | 'reason' | 'rank'>> }, id?: number) => id ? apiClient.put<Honor>(`/youth/honors/${id}`, r) : apiClient.post<Honor>('/youth/honors', r),
  reviewHonor: (r: Honor, action: string, notes: string) => apiClient.put<Honor>(`/youth/honors/${r.id}/status`, { version: r.version, action, notes }),
  achievements: () => apiClient.get<Achievement[]>('/principal/achievements'),
  saveAchievement: (r: Pick<Achievement, 'title' | 'description' | 'awardedOn' | 'version'>, id?: number) => id ? apiClient.put<Achievement>(`/principal/achievements/${id}`, r) : apiClient.post<Achievement>('/principal/achievements', r),
  removeAchievement: (r: Achievement) => apiClient.delete(`/principal/achievements/${r.id}`, { body: { version: r.version, notes: 'Thu hồi thành tích' } }),
  overview: (academicYearId?: number) => apiClient.get<YouthOverview>('/youth/overview', { params: { academicYearId } }),
  audits: (page: number) => apiClient.getPaginated<YouthAudit>('/youth/audit-logs', { params: { page } }),
};
