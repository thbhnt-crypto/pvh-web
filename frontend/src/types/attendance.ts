export type AttendanceStatus = 'PRESENT' | 'EXCUSED_ABSENCE' | 'UNEXCUSED_ABSENCE' | 'LATE';
export interface AttendanceRecord { id: number; studentId: number; studentCode: string; fullName: string; status: AttendanceStatus | null; reason: string | null; version: number }
export interface AttendanceSession { id: number; classId: number; className: string; sessionDate: string; sessionType: string; isLocked: boolean; version: number; records: AttendanceRecord[] }
export interface AttendanceChange { id: number; actorId: number; oldStatus: string | null; newStatus: string; reason: string; changedAt: string }
export interface AttendanceHistory extends AttendanceRecord { sessionId: number; classId: number; sessionDate: string; sessionType: string }
export interface AttendanceSummary { studentId: number; studentCode: string; fullName: string; present: number; excusedAbsence: number; unexcusedAbsence: number; late: number; unrecorded: number }
export interface LeaveRequest { id: number; applicantId: number; studentId: number; studentName: string; classId: number; requestType: string; fromDate: string; toDate: string; sessionType: string; reason: string; status: string; reviewNotes: string | null; reviewerId: number | null; reviewedAt: string | null; attachmentIds: string[]; version: number; history: Array<{ reviewerId: number; status: string; notes: string; reviewedAt: string }> }
export interface LeaveInput { studentId: number; requestType: string; fromDate: string; toDate: string; sessionType: string; reason: string; attachmentIds?: string[] }
export interface UploadedFile { id: string; name: string; size: number; contentType: string }
