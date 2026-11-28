import { academicApi } from '@/api/academic';
import { authApi } from '@/api/auth';
import { apiClient } from '@/api/client';
import type { AcademicYear, Assignment, SchoolClass, Student, Teacher, Term } from '@/types/academic';
import {
  getLessonSubjectName,
  isoDateToLessonDayOfWeek,
} from './labels';
import type {
  ApproveClassWeekPayload,
  AssignSubstitutePayload,
  ClassLessonRegisterDto,
  LessonAbsenceType,
  LessonAbsentStudentDto,
  LessonDayOfWeek,
  LessonDeliveryType,
  LessonLogClassStatDto,
  LessonLogEntryDto,
  LessonLogStatsDto,
  LessonLogTeacherStatDto,
  LessonPeriodNo,
  LessonRating,
  LessonSession,
  LessonWeekDto,
  PpctSuggestionDto,
  RequestWeekUnlockPayload,
  ReviewUnlockRequestPayload,
  SaveLessonEntryPayload,
  TeachingScheduleRowDto,
  UnlockClassWeekPayload,
  UnlockRequestDto,
  UnlockRequestStatus,
  WeekApprovalDto,
  WeekApprovalStatus,
} from './types';

/**
 * Bảng hằng đường dẫn REST tập trung cho phân hệ Sổ đầu bài & Lịch báo giảng (`/api/v1/lesson-logs/*`).
 * Gom tại một nơi duy nhất để khớp hợp đồng `SODAUBAI-KYTHI-API.md` tức thì.
 */
export const LESSON_LOG_ENDPOINTS = {
  WEEKS: '/lesson-logs/weeks',
  MY_LESSONS: '/lesson-logs/my-lessons',
  CLASS_REGISTER: (classId: number) => `/lesson-logs/classes/${classId}`,
  SAVE_ENTRY: (entryId: number) => `/lesson-logs/entries/${entryId}`,
  UPSERT_SLOT_ENTRY: '/lesson-logs/entries',
  SIGN_ENTRY: (entryId: number) => `/lesson-logs/entries/${entryId}/sign`,
  ASSIGN_SUBSTITUTE: (entryId: number) => `/lesson-logs/entries/${entryId}/substitute`,
  CREATE_MAKEUP: '/lesson-logs/makeup',
  PPCT_SUGGESTIONS: '/lesson-logs/ppct',
  TEACHING_SCHEDULE: '/lesson-logs/teaching-schedule',
  APPROVE_WEEK: '/lesson-logs/week-approvals/approve',
  UNLOCK_WEEK: '/lesson-logs/week-approvals/unlock',
  REQUEST_UNLOCK: '/lesson-logs/unlock-requests',
  REVIEW_UNLOCK_REQUEST: (requestId: number) => `/lesson-logs/unlock-requests/${requestId}/review`,
  STATS: '/lesson-logs/stats',
} as const;

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null;
}

function asString(val: unknown, fallback = ''): string {
  if (typeof val === 'string') return val;
  if (typeof val === 'number' && Number.isFinite(val)) return String(val);
  return fallback;
}

function asNullableString(val: unknown): string | null {
  if (typeof val === 'string') {
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  return null;
}

function asNumber(val: unknown, fallback = 0): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const parsed = Number(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function asNullableNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const parsed = Number(val);
  return Number.isFinite(parsed) ? parsed : null;
}

function asBoolean(val: unknown, fallback = false): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    const lower = val.trim().toLowerCase();
    if (lower === 'true' || lower === '1') return true;
    if (lower === 'false' || lower === '0') return false;
  }
  if (typeof val === 'number') return val !== 0;
  return fallback;
}

function extractArray(raw: unknown, candidateKeys: string[]): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (!isRecord(raw)) return [];
  for (const key of candidateKeys) {
    if (Array.isArray(raw[key])) {
      return raw[key] as unknown[];
    }
  }
  if (isRecord(raw.data)) {
    return extractArray(raw.data, candidateKeys);
  }
  return [];
}

function normalizeSession(val: unknown): LessonSession {
  const s = asString(val, 'MORNING').trim().toUpperCase();
  return s === 'AFTERNOON' || s === 'CHIEU' ? 'AFTERNOON' : 'MORNING';
}

function normalizeDayOfWeek(val: unknown, lessonDate: string): LessonDayOfWeek {
  const num = asNullableNumber(val);
  if (num != null) {
    if (num >= 1 && num <= 6) return num as LessonDayOfWeek;
    if (num === 7) return 6;
  }
  if (lessonDate) return isoDateToLessonDayOfWeek(lessonDate);
  return 1;
}

function normalizePeriodNo(val: unknown): LessonPeriodNo {
  const num = asNumber(val, 1);
  if (num >= 1 && num <= 5) return num as LessonPeriodNo;
  if (num > 5 && num <= 10) return ((num - 5) as LessonPeriodNo);
  return 1;
}

function normalizeDeliveryType(val: unknown): LessonDeliveryType {
  const s = asString(val, 'REGULAR').trim().toUpperCase();
  if (s === 'SUBSTITUTE' || s === 'DAY_THAY') return 'SUBSTITUTE';
  if (s === 'MAKEUP' || s === 'DAY_BU') return 'MAKEUP';
  return 'REGULAR';
}

function normalizeAbsenceType(val: unknown): LessonAbsenceType {
  const s = asString(val, 'EXCUSED').trim().toUpperCase();
  if (s === 'UNEXCUSED' || s === 'UNEXCUSED_ABSENCE' || s === 'KP') return 'UNEXCUSED';
  return 'EXCUSED';
}

function normalizeRating(val: unknown): LessonRating | null {
  const s = asString(val, '').trim().toUpperCase();
  if (s === 'A' || s === 'B' || s === 'C' || s === 'D') return s;
  return null;
}

function normalizeWeekApprovalStatus(val: unknown, weekLockedFallback = false): WeekApprovalStatus {
  const s = asString(val, '').trim().toUpperCase();
  if (s === 'APPROVED' || s === 'LOCKED') return 'APPROVED';
  if (s === 'UNLOCK_REQUESTED' || s === 'PENDING_UNLOCK') return 'UNLOCK_REQUESTED';
  if (s === 'SUBMITTED') return 'SUBMITTED';
  return weekLockedFallback ? 'APPROVED' : 'OPEN';
}

function normalizeUnlockStatus(val: unknown): UnlockRequestStatus {
  const s = asString(val, 'PENDING').trim().toUpperCase();
  if (s === 'APPROVED') return 'APPROVED';
  if (s === 'REJECTED') return 'REJECTED';
  return 'PENDING';
}

export function normalizeAbsentStudent(raw: unknown): LessonAbsentStudentDto | null {
  if (!isRecord(raw)) return null;
  const studentId = asNumber(raw.studentId ?? raw.id, 0);
  const studentCode = asString(raw.studentCode ?? raw.code, '');
  const studentName = asString(raw.studentName ?? raw.fullName ?? raw.name, '');
  if (!studentId && !studentName) return null;
  return {
    studentId,
    studentCode,
    studentName,
    absenceType: normalizeAbsenceType(raw.absenceType ?? raw.status ?? raw.type),
    note: asNullableString(raw.note ?? raw.reason) ?? undefined,
  };
}

export function normalizeLessonEntry(raw: unknown, idxFallback = 0): LessonLogEntryDto {
  const r = isRecord(raw) ? raw : {};
  const lessonDate = asString(r.lessonDate ?? r.date ?? r.sessionDate, '');
  const subjectId = asString(r.subjectId ?? r.subjectCode, '');
  const subjectName = getLessonSubjectName(subjectId, asNullableString(r.subjectName));
  const rawAbsences = extractArray(r.absentStudents ?? r.absences ?? [], ['items']);
  const absentStudents = rawAbsences
    .map(normalizeAbsentStudent)
    .filter((item): item is LessonAbsentStudentDto => item !== null);

  const totalStudents = asNumber(r.totalStudents ?? r.classSize ?? r.studentCount, 42);
  const rawPresent = asNullableNumber(r.presentCount ?? r.presentStudents);
  const presentCount =
    rawPresent != null ? rawPresent : Math.max(0, totalStudents - absentStudents.length);

  const scheduledTeacherId = asNullableNumber(r.scheduledTeacherId ?? r.teacherId);
  const scheduledTeacherName = asString(
    r.scheduledTeacherName ?? r.teacherName,
    scheduledTeacherId ? `GV #${scheduledTeacherId}` : '—'
  );
  const actualTeacherId = asNullableNumber(r.actualTeacherId ?? scheduledTeacherId);
  const actualTeacherName = asString(
    r.actualTeacherName ?? r.substituteTeacherName ?? scheduledTeacherName,
    scheduledTeacherName
  );

  const statusStr = asString(r.status ?? r.entryStatus, '').trim().toUpperCase();
  const signed =
    asBoolean(r.signed ?? r.isSigned, false) ||
    statusStr === 'SIGNED' ||
    Boolean(asNullableString(r.signedAt));
  const weekLocked =
    asBoolean(r.weekLocked ?? r.isWeekLocked ?? r.locked, false) ||
    asString(r.weekStatus ?? r.approvalStatus, '').trim().toUpperCase() === 'APPROVED';

  return {
    id: asNumber(r.id ?? r.entryId ?? r.lessonLogId, idxFallback + 1),
    timetableEntryId: asNullableNumber(r.timetableEntryId ?? r.slotId),
    termId: asNullableNumber(r.termId) ?? undefined,
    weekNumber: asNullableNumber(r.weekNumber ?? r.weekNo) ?? undefined,
    classId: asNumber(r.classId, 0),
    className: asString(r.className, ''),
    lessonDate,
    dayOfWeek: normalizeDayOfWeek(r.dayOfWeek, lessonDate),
    session: normalizeSession(r.session ?? r.sessionType),
    periodNo: normalizePeriodNo(r.periodNo ?? r.period),
    subjectId,
    subjectName,
    roomName: asNullableString(r.roomName ?? r.roomNumber),
    scheduledTeacherId,
    scheduledTeacherName,
    actualTeacherId,
    actualTeacherName,
    deliveryType: normalizeDeliveryType(r.deliveryType ?? r.lessonType ?? r.teachingType),
    substituteReason: asNullableString(r.substituteReason ?? r.assignmentNote),
    ppctNumber: asNullableNumber(r.ppctNumber ?? r.ppctLessonNo ?? r.ppctNo ?? r.curriculumPeriod),
    lessonTitle: asString(r.lessonTitle ?? r.topic ?? r.title ?? r.content, ''),
    absentStudents,
    presentCount,
    totalStudents,
    comment: asString(r.comment ?? r.teacherComment ?? r.remarks ?? r.note, ''),
    rating: normalizeRating(r.rating ?? r.grade ?? r.evaluation),
    signed,
    signedAt: asNullableString(r.signedAt),
    signedByName: asNullableString(r.signedByName ?? (signed ? actualTeacherName : null)),
    weekLocked,
    unlockRequested: asBoolean(
      r.unlockRequested ?? (asString(r.weekStatus, '').toUpperCase() === 'UNLOCK_REQUESTED'),
      false
    ),
    version: asNullableNumber(r.version) ?? undefined,
  };
}

export function normalizePpctSuggestion(raw: unknown): PpctSuggestionDto | null {
  if (!isRecord(raw)) return null;
  const ppctNumber = asNumber(raw.ppctNumber ?? raw.ppctLessonNo ?? raw.lessonNo ?? raw.periodNo, 0);
  const lessonTitle = asString(raw.lessonTitle ?? raw.topic ?? raw.title ?? raw.name, '');
  if (!ppctNumber && !lessonTitle) return null;
  const subjectId = asString(raw.subjectId ?? raw.subjectCode, '');
  return {
    id: asNullableNumber(raw.id) ?? undefined,
    subjectId,
    subjectName: getLessonSubjectName(subjectId, asNullableString(raw.subjectName)),
    gradeLevel: asNullableNumber(raw.gradeLevel ?? raw.grade) ?? undefined,
    termNumber: asNullableNumber(raw.termNumber) ?? undefined,
    ppctNumber: ppctNumber || 1,
    lessonTitle,
    chapterTitle: asNullableString(raw.chapterTitle ?? raw.chapter ?? raw.unitName),
    periodCount: asNullableNumber(raw.periodCount) ?? undefined,
  };
}

export function normalizeWeekApproval(raw: unknown, fallbackClassId = 0): WeekApprovalDto {
  const r = isRecord(raw) ? raw : {};
  const locked = asBoolean(r.weekLocked ?? r.locked ?? r.isLocked, false);
  const totalPeriods = asNumber(r.totalPeriods ?? r.scheduledPeriods, 0);
  const signedPeriods = asNumber(r.signedPeriods ?? r.recordedPeriods, 0);
  const unrecordedPeriods = asNumber(
    r.unrecordedPeriods ?? r.missingPeriods,
    Math.max(0, totalPeriods - signedPeriods)
  );
  return {
    id: asNullableNumber(r.id) ?? undefined,
    termId: asNullableNumber(r.termId) ?? undefined,
    weekNumber: asNumber(r.weekNumber ?? r.weekNo, 1),
    weekStartDate: asNullableString(r.weekStartDate ?? r.startDate) ?? undefined,
    weekEndDate: asNullableString(r.weekEndDate ?? r.endDate) ?? undefined,
    classId: asNumber(r.classId, fallbackClassId),
    className: asString(r.className, ''),
    homeroomTeacherName: asNullableString(r.homeroomTeacherName),
    totalPeriods,
    signedPeriods,
    unrecordedPeriods,
    substitutePeriods: asNumber(r.substitutePeriods, 0),
    makeupPeriods: asNumber(r.makeupPeriods, 0),
    status: normalizeWeekApprovalStatus(r.status ?? r.approvalStatus ?? r.weekStatus, locked),
    approvedByName: asNullableString(r.approvedByName ?? r.reviewerName),
    approvedAt: asNullableString(r.approvedAt ?? r.reviewedAt),
    note: asNullableString(r.note),
    unlockRequestCount: asNullableNumber(r.unlockRequestCount) ?? undefined,
  };
}

export function normalizeUnlockRequest(raw: unknown, idxFallback = 0): UnlockRequestDto {
  const r = isRecord(raw) ? raw : {};
  return {
    id: asNumber(r.id ?? r.requestId, idxFallback + 1),
    termId: asNullableNumber(r.termId) ?? undefined,
    weekNumber: asNumber(r.weekNumber ?? r.weekNo, 1),
    classId: asNumber(r.classId, 0),
    className: asString(r.className, ''),
    entryId: asNullableNumber(r.entryId ?? r.lessonLogId),
    lessonDate: asNullableString(r.lessonDate),
    periodNo: asNullableNumber(r.periodNo ?? r.period),
    subjectName: asNullableString(r.subjectName),
    requesterId: asNumber(r.requesterId ?? r.teacherId ?? r.createdBy, 0),
    requesterName: asString(r.requesterName ?? r.teacherName ?? r.createdByName, 'Giáo viên'),
    reason: asString(r.reason ?? r.requestReason ?? r.note, ''),
    status: normalizeUnlockStatus(r.status),
    createdAt: asString(r.createdAt ?? r.requestedAt, ''),
    reviewedByName: asNullableString(r.reviewedByName),
    reviewedAt: asNullableString(r.reviewedAt),
    reviewNote: asNullableString(r.reviewNote),
  };
}

export function normalizeClassRegister(
  raw: unknown,
  fallbackClassId: number,
  fallbackWeekNumber: number
): ClassLessonRegisterDto {
  const r = isRecord(raw) ? raw : {};
  const rawEntries = extractArray(raw, ['entries', 'items', 'slots', 'lessons']);
  const entries = rawEntries.map((item, idx) => normalizeLessonEntry(item, idx));

  const approvalRaw = isRecord(r.approval ?? r.weekApproval)
    ? (r.approval ?? r.weekApproval)
    : r;

  const computedTotal = entries.length;
  const computedSigned = entries.filter((e) => e.signed).length;
  const computedSub = entries.filter((e) => e.deliveryType === 'SUBSTITUTE').length;
  const computedMakeup = entries.filter((e) => e.deliveryType === 'MAKEUP').length;
  const anyLocked = entries.some((e) => e.weekLocked);
  const anyUnlockReq = entries.some((e) => e.unlockRequested);

  const baseApproval = normalizeWeekApproval(approvalRaw, fallbackClassId);
  const approval: WeekApprovalDto = {
    ...baseApproval,
    classId: baseApproval.classId || fallbackClassId,
    className: baseApproval.className || entries[0]?.className || '',
    weekNumber: baseApproval.weekNumber || fallbackWeekNumber,
    totalPeriods: baseApproval.totalPeriods || computedTotal,
    signedPeriods: baseApproval.totalPeriods ? baseApproval.signedPeriods : computedSigned,
    unrecordedPeriods: baseApproval.totalPeriods
      ? baseApproval.unrecordedPeriods
      : Math.max(0, computedTotal - computedSigned),
    substitutePeriods: baseApproval.substitutePeriods || computedSub,
    makeupPeriods: baseApproval.makeupPeriods || computedMakeup,
    status:
      baseApproval.status !== 'OPEN'
        ? baseApproval.status
        : anyUnlockReq
          ? 'UNLOCK_REQUESTED'
          : anyLocked
            ? 'APPROVED'
            : 'OPEN',
  };

  const isLocked = approval.status === 'APPROVED' || approval.status === 'UNLOCK_REQUESTED';
  const normalizedEntries = entries.map((e) => ({
    ...e,
    weekLocked: e.weekLocked || isLocked,
    unlockRequested: e.unlockRequested || approval.status === 'UNLOCK_REQUESTED',
  }));

  return {
    classId: asNumber(r.classId, approval.classId || fallbackClassId),
    className: asString(r.className, approval.className),
    homeroomTeacherId: asNullableNumber(r.homeroomTeacherId),
    homeroomTeacherName: asNullableString(r.homeroomTeacherName ?? approval.homeroomTeacherName),
    weekNumber: asNumber(r.weekNumber ?? r.weekNo, fallbackWeekNumber),
    weekStartDate: asNullableString(r.weekStartDate ?? r.startDate) ?? undefined,
    weekEndDate: asNullableString(r.weekEndDate ?? r.endDate) ?? undefined,
    approval,
    entries: normalizedEntries,
  };
}

export function normalizeTeachingScheduleRows(raw: unknown): TeachingScheduleRowDto[] {
  const list = extractArray(raw, ['rows', 'entries', 'items', 'schedule', 'slots']);
  return list.map((item, idx) => {
    const r = isRecord(item) ? item : {};
    const lessonDate = asString(r.lessonDate ?? r.date, '');
    const subjectId = asString(r.subjectId ?? r.subjectCode, '');
    return {
      id: (r.id as string | number | undefined) ?? `sched-${idx + 1}`,
      dayOfWeek: normalizeDayOfWeek(r.dayOfWeek, lessonDate),
      lessonDate,
      session: normalizeSession(r.session ?? r.sessionType),
      periodNo: normalizePeriodNo(r.periodNo ?? r.period),
      classId: asNumber(r.classId, 0),
      className: asString(r.className, ''),
      roomName: asNullableString(r.roomName ?? r.roomNumber),
      subjectId,
      subjectName: getLessonSubjectName(subjectId, asNullableString(r.subjectName)),
      teacherId: asNullableNumber(r.teacherId ?? r.actualTeacherId ?? r.scheduledTeacherId),
      teacherName: asString(r.teacherName ?? r.actualTeacherName ?? r.scheduledTeacherName, ''),
      deliveryType: normalizeDeliveryType(r.deliveryType ?? r.lessonType),
      ppctNumber: asNullableNumber(r.ppctNumber ?? r.ppctLessonNo ?? r.ppctNo),
      lessonTitle: asString(r.lessonTitle ?? r.topic ?? r.title, ''),
      notes: asNullableString(r.notes ?? r.note ?? r.equipmentNote),
      signed: asBoolean(r.signed ?? r.isSigned, false),
    };
  });
}

export function normalizeLessonStats(raw: unknown, fallbackWeekNumber = 1): LessonLogStatsDto {
  const r = isRecord(raw) ? raw : {};
  const byTeacherRaw = extractArray(r.byTeacher ?? r.teacherStats ?? r.teachers, ['items']);
  const byClassRaw = extractArray(r.byClass ?? r.classStats ?? r.classes, ['items']);
  const approvalsRaw = extractArray(r.weekApprovals ?? r.approvals ?? byClassRaw, ['items']);
  const unlockRaw = extractArray(r.unlockRequests ?? r.pendingUnlockRequests, ['items']);

  const byTeacher: LessonLogTeacherStatDto[] = byTeacherRaw.map((item, idx) => {
    const t = isRecord(item) ? item : {};
    const scheduled = asNumber(t.scheduledPeriods ?? t.totalPeriods, 0);
    const signed = asNumber(t.signedPeriods ?? t.recordedPeriods, 0);
    return {
      teacherId: asNumber(t.teacherId ?? t.id, idx + 1),
      teacherName: asString(t.teacherName ?? t.fullName ?? t.name, `Giáo viên #${idx + 1}`),
      departmentName: asNullableString(t.departmentName),
      scheduledPeriods: scheduled,
      signedPeriods: signed,
      unrecordedPeriods: asNumber(
        t.unrecordedPeriods ?? t.missingPeriods,
        Math.max(0, scheduled - signed)
      ),
      substitutePeriods: asNumber(t.substitutePeriods, 0),
      makeupPeriods: asNumber(t.makeupPeriods, 0),
    };
  });

  const byClass: LessonLogClassStatDto[] = byClassRaw.map((item, idx) => {
    const c = isRecord(item) ? item : {};
    const scheduled = asNumber(c.scheduledPeriods ?? c.totalPeriods, 0);
    const signed = asNumber(c.signedPeriods ?? c.recordedPeriods, 0);
    return {
      classId: asNumber(c.classId ?? c.id, idx + 1),
      className: asString(c.className ?? c.name, ''),
      gradeLevel: asNullableNumber(c.gradeLevel ?? c.grade) ?? undefined,
      homeroomTeacherName: asNullableString(c.homeroomTeacherName),
      scheduledPeriods: scheduled,
      signedPeriods: signed,
      unrecordedPeriods: asNumber(
        c.unrecordedPeriods ?? c.missingPeriods,
        Math.max(0, scheduled - signed)
      ),
      substitutePeriods: asNumber(c.substitutePeriods, 0),
      makeupPeriods: asNumber(c.makeupPeriods, 0),
      weekStatus: normalizeWeekApprovalStatus(
        c.weekStatus ?? c.status ?? c.approvalStatus,
        asBoolean(c.weekLocked ?? c.locked, false)
      ),
    };
  });

  const weekApprovals = approvalsRaw.map((item, idx) => normalizeWeekApproval(item, idx + 1));
  const unlockRequests = unlockRaw.map((item, idx) => normalizeUnlockRequest(item, idx));

  const sumScheduled = byClass.reduce((acc, c) => acc + c.scheduledPeriods, 0);
  const sumSigned = byClass.reduce((acc, c) => acc + c.signedPeriods, 0);
  const sumUnrecorded = byClass.reduce((acc, c) => acc + c.unrecordedPeriods, 0);
  const sumSub = byClass.reduce((acc, c) => acc + c.substitutePeriods, 0);
  const sumMakeup = byClass.reduce((acc, c) => acc + c.makeupPeriods, 0);
  const approvedCount = weekApprovals.filter((w) => w.status === 'APPROVED').length;

  return {
    termId: asNullableNumber(r.termId) ?? undefined,
    weekNumber: asNumber(r.weekNumber ?? r.weekNo, fallbackWeekNumber),
    weekStartDate: asNullableString(r.weekStartDate ?? r.startDate) ?? undefined,
    weekEndDate: asNullableString(r.weekEndDate ?? r.endDate) ?? undefined,
    totalScheduledPeriods: asNumber(r.totalScheduledPeriods ?? r.totalPeriods, sumScheduled),
    totalSignedPeriods: asNumber(r.totalSignedPeriods ?? r.signedPeriods, sumSigned),
    totalUnrecordedPeriods: asNumber(r.totalUnrecordedPeriods ?? r.unrecordedPeriods, sumUnrecorded),
    totalSubstitutePeriods: asNumber(r.totalSubstitutePeriods ?? r.substitutePeriods, sumSub),
    totalMakeupPeriods: asNumber(r.totalMakeupPeriods ?? r.makeupPeriods, sumMakeup),
    approvedClassCount: asNumber(r.approvedClassCount, approvedCount),
    totalClassCount: asNumber(r.totalClassCount, weekApprovals.length || byClass.length),
    byTeacher,
    byClass,
    weekApprovals,
    unlockRequests,
  };
}

export function normalizeWeeksList(raw: unknown): LessonWeekDto[] {
  const list = extractArray(raw, ['weeks', 'items', 'data']);
  return list
    .map((item, idx): LessonWeekDto | null => {
      if (!isRecord(item)) return null;
      const weekNumber = asNumber(item.weekNumber ?? item.weekNo ?? item.number, idx + 1);
      const startDate = asString(item.startDate ?? item.fromDate, '');
      const endDate = asString(item.endDate ?? item.toDate, '');
      if (!startDate && !endDate) return null;
      return {
        weekNumber,
        startDate,
        endDate,
        label: asString(item.label, `Tuần ${weekNumber} (${startDate} - ${endDate})`),
        isCurrent: asBoolean(item.isCurrent ?? item.current, false),
      };
    })
    .filter((w): w is LessonWeekDto => w !== null);
}

async function ensureCsrfCookie(): Promise<void> {
  if (typeof document !== 'undefined' && /(?:^|;\s*)XSRF-TOKEN=[^;]+/.test(document.cookie)) {
    return;
  }
  try {
    await authApi.getCsrf();
  } catch {
    // Để lời gọi apiClient bên dưới trả về lỗi xác thực / kết nối chính xác nếu có
  }
}

/**
 * Lớp gọi API Sổ đầu bài & Lịch báo giảng thật (`/api/v1/lesson-logs/*`).
 * TUYỆT ĐỐI không trả dữ liệu giả trong bản chạy thật — mọi lỗi đi qua `formatFriendlyLessonLogError`.
 */
export const lessonLogApi = {
  // Danh mục học vụ nền tảng từ `academicApi`
  getAcademicYears(): Promise<AcademicYear[]> {
    return academicApi.years();
  },

  getTerms(academicYearId: number): Promise<Term[]> {
    return academicApi.terms(academicYearId);
  },

  async getClasses(academicYearId: number): Promise<SchoolClass[]> {
    const page = await academicApi.classes({ academicYearId, size: 100 });
    return page.items ?? [];
  },

  async getClassStudents(academicYearId: number, classId: number): Promise<Student[]> {
    const page = await academicApi.students({ academicYearId, classId, size: 100 });
    return page.items ?? [];
  },

  getTeachers(): Promise<Teacher[]> {
    return academicApi.teachers();
  },

  getAssignments(params: { academicYearId?: number; teacherId?: number; classId?: number }): Promise<Assignment[]> {
    return academicApi.assignments(params);
  },

  // Sổ đầu bài & Lịch báo giảng
  async listWeeks(termId: number): Promise<LessonWeekDto[]> {
    const raw = await apiClient.get<unknown>(LESSON_LOG_ENDPOINTS.WEEKS, {
      params: { termId },
    });
    return normalizeWeeksList(raw);
  },

  async getMyLessons(params: {
    termId: number;
    weekNumber?: number;
    lessonDate?: string;
    fromDate?: string;
    toDate?: string;
  }): Promise<LessonLogEntryDto[]> {
    const raw = await apiClient.get<unknown>(LESSON_LOG_ENDPOINTS.MY_LESSONS, {
      params: {
        termId: params.termId,
        weekNumber: params.weekNumber,
        date: params.lessonDate,
        lessonDate: params.lessonDate,
        fromDate: params.fromDate,
        toDate: params.toDate,
      },
    });
    const list = extractArray(raw, ['entries', 'items', 'lessons', 'slots']);
    return list.map((item, idx) => normalizeLessonEntry(item, idx));
  },

  async getClassRegister(params: {
    classId: number;
    termId: number;
    weekNumber: number;
    fromDate?: string;
    toDate?: string;
  }): Promise<ClassLessonRegisterDto> {
    const raw = await apiClient.get<unknown>(LESSON_LOG_ENDPOINTS.CLASS_REGISTER(params.classId), {
      params: {
        termId: params.termId,
        weekNumber: params.weekNumber,
        fromDate: params.fromDate,
        toDate: params.toDate,
      },
    });
    return normalizeClassRegister(raw, params.classId, params.weekNumber);
  },

  async getPpctSuggestions(params: {
    subjectId: string;
    gradeLevel?: number;
    termId?: number;
  }): Promise<PpctSuggestionDto[]> {
    const raw = await apiClient.get<unknown>(LESSON_LOG_ENDPOINTS.PPCT_SUGGESTIONS, {
      params: {
        subjectId: params.subjectId,
        gradeLevel: params.gradeLevel,
        termId: params.termId,
      },
    });
    const list = extractArray(raw, ['items', 'suggestions', 'lessons', 'ppct']);
    return list
      .map(normalizePpctSuggestion)
      .filter((item): item is PpctSuggestionDto => item !== null);
  },

  async saveLessonEntry(payload: SaveLessonEntryPayload): Promise<LessonLogEntryDto> {
    await ensureCsrfCookie();
    const requestBody = {
      termId: payload.termId,
      weekNumber: payload.weekNumber,
      classId: payload.classId,
      lessonDate: payload.lessonDate,
      dayOfWeek: payload.dayOfWeek,
      session: payload.session,
      periodNo: payload.periodNo,
      subjectId: payload.subjectId,
      ppctNumber: payload.ppctNumber,
      ppctLessonNo: payload.ppctNumber,
      lessonTitle: payload.lessonTitle,
      topic: payload.lessonTitle,
      absentStudents: payload.absentStudents,
      comment: payload.comment,
      rating: payload.rating,
      signed: payload.sign,
      sign: payload.sign,
      version: payload.version,
    };

    const raw =
      payload.entryId && payload.entryId > 0
        ? await apiClient.put<unknown>(LESSON_LOG_ENDPOINTS.SAVE_ENTRY(payload.entryId), requestBody)
        : await apiClient.post<unknown>(LESSON_LOG_ENDPOINTS.UPSERT_SLOT_ENTRY, requestBody);

    return normalizeLessonEntry(isRecord(raw) && isRecord(raw.entry) ? raw.entry : raw);
  },

  async signLessonEntry(entryId: number, version?: number): Promise<LessonLogEntryDto> {
    await ensureCsrfCookie();
    const raw = await apiClient.post<unknown>(LESSON_LOG_ENDPOINTS.SIGN_ENTRY(entryId), {
      version,
    });
    return normalizeLessonEntry(isRecord(raw) && isRecord(raw.entry) ? raw.entry : raw);
  },

  async assignSubstituteOrMakeup(
    entryId: number,
    payload: AssignSubstitutePayload
  ): Promise<LessonLogEntryDto> {
    await ensureCsrfCookie();
    const raw = await apiClient.put<unknown>(LESSON_LOG_ENDPOINTS.ASSIGN_SUBSTITUTE(entryId), {
      actualTeacherId: payload.actualTeacherId,
      teacherId: payload.actualTeacherId,
      deliveryType: payload.deliveryType,
      reason: payload.reason,
    });
    return normalizeLessonEntry(isRecord(raw) && isRecord(raw.entry) ? raw.entry : raw);
  },

  async createMakeupLesson(payload: {
    classId: number;
    lessonDate: string;
    session: LessonSession;
    periodNo: LessonPeriodNo;
    subjectId: string;
    actualTeacherId: number;
    roomId?: number;
    reason?: string;
  }): Promise<LessonLogEntryDto> {
    await ensureCsrfCookie();
    const raw = await apiClient.post<unknown>(LESSON_LOG_ENDPOINTS.CREATE_MAKEUP, payload);
    return normalizeLessonEntry(isRecord(raw) && isRecord(raw.entry) ? raw.entry : raw);
  },

  async getTeachingSchedule(params: {
    termId: number;
    weekNumber: number;
    teacherId?: number;
    fromDate?: string;
    toDate?: string;
  }): Promise<TeachingScheduleRowDto[]> {
    const raw = await apiClient.get<unknown>(LESSON_LOG_ENDPOINTS.TEACHING_SCHEDULE, {
      params: {
        termId: params.termId,
        weekNumber: params.weekNumber,
        teacherId: params.teacherId,
        fromDate: params.fromDate,
        toDate: params.toDate,
      },
    });
    return normalizeTeachingScheduleRows(raw);
  },

  async requestWeekUnlock(payload: RequestWeekUnlockPayload): Promise<UnlockRequestDto> {
    await ensureCsrfCookie();
    const raw = await apiClient.post<unknown>(LESSON_LOG_ENDPOINTS.REQUEST_UNLOCK, {
      termId: payload.termId,
      weekNumber: payload.weekNumber,
      classId: payload.classId,
      entryId: payload.entryId,
      reason: payload.reason,
    });
    return normalizeUnlockRequest(isRecord(raw) && isRecord(raw.request) ? raw.request : raw);
  },

  async approveClassWeek(payload: ApproveClassWeekPayload): Promise<WeekApprovalDto> {
    await ensureCsrfCookie();
    const raw = await apiClient.post<unknown>(LESSON_LOG_ENDPOINTS.APPROVE_WEEK, {
      termId: payload.termId,
      weekNumber: payload.weekNumber,
      classId: payload.classId,
      note: payload.note,
    });
    return normalizeWeekApproval(raw, payload.classId);
  },

  async unlockClassWeek(payload: UnlockClassWeekPayload): Promise<WeekApprovalDto> {
    await ensureCsrfCookie();
    const raw = await apiClient.post<unknown>(LESSON_LOG_ENDPOINTS.UNLOCK_WEEK, {
      termId: payload.termId,
      weekNumber: payload.weekNumber,
      classId: payload.classId,
      reason: payload.reason,
    });
    return normalizeWeekApproval(raw, payload.classId);
  },

  async reviewUnlockRequest(
    requestId: number,
    payload: ReviewUnlockRequestPayload
  ): Promise<UnlockRequestDto> {
    await ensureCsrfCookie();
    const raw = await apiClient.post<unknown>(
      LESSON_LOG_ENDPOINTS.REVIEW_UNLOCK_REQUEST(requestId),
      {
        status: payload.decision,
        decision: payload.decision,
        reviewNote: payload.reviewNote,
      }
    );
    return normalizeUnlockRequest(raw);
  },

  async getStats(params: {
    termId: number;
    weekNumber: number;
    fromDate?: string;
    toDate?: string;
  }): Promise<LessonLogStatsDto> {
    const raw = await apiClient.get<unknown>(LESSON_LOG_ENDPOINTS.STATS, {
      params: {
        termId: params.termId,
        weekNumber: params.weekNumber,
        fromDate: params.fromDate,
        toDate: params.toDate,
      },
    });
    return normalizeLessonStats(raw, params.weekNumber);
  },
};
