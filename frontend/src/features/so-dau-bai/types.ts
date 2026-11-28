export type LessonSession = 'MORNING' | 'AFTERNOON';

export type LessonDeliveryType = 'REGULAR' | 'SUBSTITUTE' | 'MAKEUP';

export type LessonAbsenceType = 'EXCUSED' | 'UNEXCUSED';

export type LessonRating = 'A' | 'B' | 'C' | 'D';

export type LessonDayOfWeek = 1 | 2 | 3 | 4 | 5 | 6;

export type LessonPeriodNo = 1 | 2 | 3 | 4 | 5;

export type WeekApprovalStatus = 'OPEN' | 'SUBMITTED' | 'APPROVED' | 'UNLOCK_REQUESTED';

export type UnlockRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export type LessonEntryStatusKey =
  | 'UNRECORDED'
  | 'DRAFT'
  | 'SIGNED'
  | 'WEEK_LOCKED'
  | 'UNLOCK_REQUESTED';

export interface LessonAbsentStudentDto {
  studentId: number;
  studentCode: string;
  studentName: string;
  absenceType: LessonAbsenceType;
  note?: string;
}

export interface LessonLogEntryDto {
  id: number;
  timetableEntryId?: number | null;
  termId?: number;
  weekNumber?: number;
  classId: number;
  className: string;
  lessonDate: string; // YYYY-MM-DD
  dayOfWeek: LessonDayOfWeek;
  session: LessonSession;
  periodNo: LessonPeriodNo;
  subjectId: string;
  subjectName: string;
  roomName?: string | null;
  scheduledTeacherId: number | null;
  scheduledTeacherName: string;
  actualTeacherId: number | null;
  actualTeacherName: string;
  deliveryType: LessonDeliveryType;
  substituteReason?: string | null;
  ppctNumber: number | null;
  lessonTitle: string;
  absentStudents: LessonAbsentStudentDto[];
  presentCount: number;
  totalStudents: number;
  comment: string;
  rating: LessonRating | null;
  signed: boolean;
  signedAt: string | null;
  signedByName: string | null;
  weekLocked: boolean;
  unlockRequested?: boolean;
  version?: number;
}

export interface LessonWeekDto {
  weekNumber: number;
  startDate: string; // YYYY-MM-DD (Thứ Hai hoặc ngày khai giảng tuần 1)
  endDate: string; // YYYY-MM-DD (Thứ Bảy)
  label: string;
  isCurrent?: boolean;
}

export interface PpctSuggestionDto {
  id?: number;
  subjectId: string;
  subjectName?: string;
  gradeLevel?: number;
  termNumber?: number;
  ppctNumber: number;
  lessonTitle: string;
  chapterTitle?: string | null;
  periodCount?: number;
}

export interface WeekApprovalDto {
  id?: number;
  termId?: number;
  weekNumber: number;
  weekStartDate?: string;
  weekEndDate?: string;
  classId: number;
  className: string;
  homeroomTeacherName?: string | null;
  totalPeriods: number;
  signedPeriods: number;
  unrecordedPeriods: number;
  substitutePeriods: number;
  makeupPeriods: number;
  status: WeekApprovalStatus;
  approvedByName?: string | null;
  approvedAt?: string | null;
  note?: string | null;
  unlockRequestCount?: number;
}

export interface UnlockRequestDto {
  id: number;
  termId?: number;
  weekNumber: number;
  classId: number;
  className: string;
  entryId?: number | null;
  lessonDate?: string | null;
  periodNo?: number | null;
  subjectName?: string | null;
  requesterId: number;
  requesterName: string;
  reason: string;
  status: UnlockRequestStatus;
  createdAt: string;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  reviewNote?: string | null;
}

export interface TeachingScheduleRowDto {
  id: string | number;
  dayOfWeek: LessonDayOfWeek;
  lessonDate: string;
  session: LessonSession;
  periodNo: LessonPeriodNo;
  classId: number;
  className: string;
  roomName?: string | null;
  subjectId: string;
  subjectName: string;
  teacherId: number | null;
  teacherName: string;
  deliveryType: LessonDeliveryType;
  ppctNumber: number | null;
  lessonTitle: string;
  notes?: string | null;
  signed?: boolean;
}

export interface LessonLogTeacherStatDto {
  teacherId: number;
  teacherName: string;
  departmentName?: string | null;
  scheduledPeriods: number;
  signedPeriods: number;
  unrecordedPeriods: number;
  substitutePeriods: number;
  makeupPeriods: number;
}

export interface LessonLogClassStatDto {
  classId: number;
  className: string;
  gradeLevel?: number;
  homeroomTeacherName?: string | null;
  scheduledPeriods: number;
  signedPeriods: number;
  unrecordedPeriods: number;
  substitutePeriods: number;
  makeupPeriods: number;
  weekStatus: WeekApprovalStatus;
}

export interface LessonLogStatsDto {
  termId?: number;
  weekNumber: number;
  weekStartDate?: string;
  weekEndDate?: string;
  totalScheduledPeriods: number;
  totalSignedPeriods: number;
  totalUnrecordedPeriods: number;
  totalSubstitutePeriods: number;
  totalMakeupPeriods: number;
  approvedClassCount: number;
  totalClassCount: number;
  byTeacher: LessonLogTeacherStatDto[];
  byClass: LessonLogClassStatDto[];
  weekApprovals: WeekApprovalDto[];
  unlockRequests: UnlockRequestDto[];
}

export interface ClassLessonRegisterDto {
  classId: number;
  className: string;
  homeroomTeacherId?: number | null;
  homeroomTeacherName?: string | null;
  weekNumber: number;
  weekStartDate?: string;
  weekEndDate?: string;
  approval: WeekApprovalDto;
  entries: LessonLogEntryDto[];
}

export interface SaveLessonEntryPayload {
  entryId?: number;
  termId?: number;
  weekNumber?: number;
  classId: number;
  lessonDate: string;
  dayOfWeek: LessonDayOfWeek;
  session: LessonSession;
  periodNo: LessonPeriodNo;
  subjectId: string;
  ppctNumber: number | null;
  lessonTitle: string;
  absentStudents: LessonAbsentStudentDto[];
  comment: string;
  rating: LessonRating | null;
  sign: boolean;
  version?: number;
}

export interface AssignSubstitutePayload {
  actualTeacherId: number;
  deliveryType: 'SUBSTITUTE' | 'MAKEUP';
  reason?: string;
}

export interface RequestWeekUnlockPayload {
  termId?: number;
  weekNumber: number;
  classId: number;
  entryId?: number;
  reason: string;
}

export interface ApproveClassWeekPayload {
  termId?: number;
  weekNumber: number;
  classId: number;
  note?: string;
}

export interface UnlockClassWeekPayload {
  termId?: number;
  weekNumber: number;
  classId: number;
  reason?: string;
}

export interface ReviewUnlockRequestPayload {
  decision: 'APPROVED' | 'REJECTED';
  reviewNote?: string;
}

export type LessonLogTabKey =
  | 'today'
  | 'class-register'
  | 'teaching-schedule'
  | 'review-stats';
