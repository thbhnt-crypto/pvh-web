import { authApi } from '@/api/auth';
import { apiClient } from '@/api/client';
import { downloadExcelFile, postExcelMultipart } from '@/features/diem/excelTransfer';
import {
  EXAM_DEFAULT_MAX_STUDENTS_PER_ROOM,
  buildSeatPositionFromNo,
  getExamAbsenceShortLabel,
  getSubjectVietnameseName,
} from './labels';
import type {
  AutoAssignExamRoomsPayload,
  AutoAssignExamRoomsResultDto,
  CreateExamSessionPayload,
  ExamAbsenceType,
  ExamCandidateSeatDto,
  ExamCommentGrade,
  ExamEvaluationMode,
  ExamGradeLevel,
  ExamInvigilationDto,
  ExamInvigilationOverviewDto,
  ExamRoomClassCountDto,
  ExamRoomDto,
  ExamScoreDifferenceDto,
  ExamScoreEntryRowDto,
  ExamScoreImportPreviewRawDto,
  ExamScoreNormalizedPreview,
  ExamScoreSheetDto,
  ExamScoreSheetQuery,
  ExamSessionDto,
  ExamSessionStatus,
  ExamShift,
  ExamSlotDto,
  ExamType,
  MoveExamCandidatePayload,
  MyInvigilationDutyDto,
  StudentExamCardDto,
  StudentExamScheduleItemDto,
  SwapExamSeatPayload,
  SyncExamScoresPayload,
  SyncExamScoresResultDto,
  TeacherInvigilationBalanceDto,
  UpdateExamSessionPayload,
  UpdateInvigilationProctorsPayload,
  UpsertExamSlotPayload,
} from './types';

// ============================================================================
// HẰNG ĐƯỜNG DẪN REST HỢP ĐỒNG KỲ THI TẬP TRUNG (`/api/v1/exam-sessions/...`)
// Tập trung tại đầu file để khớp 100% hợp đồng SODAUBAI-KYTHI-API.md.
// Tuyệt đối KHÔNG trả dữ liệu giả khi API lỗi trong runtime thật!
// ============================================================================

export const EXAM_SESSION_ENDPOINTS = {
  sessions: '/exam-sessions',
  sessionDetail: (examId: number) => `/exam-sessions/${examId}`,
  publishSession: (examId: number) => `/exam-sessions/${examId}/publish`,
  slots: (examId: number) => `/exam-sessions/${examId}/slots`,
  slotDetail: (examId: number, slotId: number) => `/exam-sessions/${examId}/slots/${slotId}`,
  rooms: (examId: number) => `/exam-sessions/${examId}/rooms`,
  autoAssignRooms: (examId: number) => `/exam-sessions/${examId}/rooms/auto-assign`,
  swapSeats: (examId: number) => `/exam-sessions/${examId}/seating/swap`,
  moveCandidate: (examId: number) => `/exam-sessions/${examId}/seating/move`,
  exportRoomsExcel: (examId: number) => `/exam-sessions/${examId}/rooms/export`,
  invigilations: (examId: number) => `/exam-sessions/${examId}/invigilations`,
  autoAssignInvigilations: (examId: number) => `/exam-sessions/${examId}/invigilations/auto-assign`,
  updateInvigilation: (examId: number, assignmentId: number) =>
    `/exam-sessions/${examId}/invigilations/${assignmentId}`,
  exportInvigilationsExcel: (examId: number) => `/exam-sessions/${examId}/invigilations/export`,
  scores: (examId: number) => `/exam-sessions/${examId}/scores`,
  syncScoresToGradebook: (examId: number) => `/exam-sessions/${examId}/scores/sync-gradebook`,
  scoreTemplateExcel: (examId: number) => `/exam-sessions/${examId}/scores/template`,
  previewScoreImportExcel: (examId: number) => `/exam-sessions/${examId}/scores/import/preview`,
  confirmScoreImportExcel: (examId: number) => `/exam-sessions/${examId}/scores/import/confirm`,
  myInvigilations: '/exam-sessions/me/invigilations',
  studentExamCard: '/exam-sessions/me/student-card',
} as const;

// ============================================================================
// BỘ TIỆN ÍCH CSRF & CHUẨN HÓA DTO LINH HOẠT
// ============================================================================

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function asString(val: unknown, fallback = ''): string {
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  return fallback;
}

function asNullableString(val: unknown): string | null {
  if (typeof val === 'string' && val.trim().length > 0) return val.trim();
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
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const parsed = Number(val.replace(',', '.'));
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function extractArray(raw: unknown, candidateKeys: string[]): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (isRecord(raw)) {
    for (const k of candidateKeys) {
      if (Array.isArray(raw[k])) return raw[k] as unknown[];
    }
    if (Array.isArray(raw.items)) return raw.items;
    if (Array.isArray(raw.data)) return raw.data;
  }
  return [];
}

function normalizeGradeLevel(val: unknown): ExamGradeLevel {
  const n = asNumber(val, 12);
  if (n === 10 || n === 11 || n === 12) return n;
  return 12;
}

function normalizeExamType(val: unknown): ExamType {
  const raw = asString(val, 'GK').trim().toUpperCase();
  if (raw === 'CK' || raw === 'FINAL' || raw === 'CUOI_KY') return raw === 'FINAL' ? 'FINAL' : 'CK';
  if (raw === 'MIDTERM') return 'MIDTERM';
  return 'GK';
}

function normalizeExamStatus(val: unknown): ExamSessionStatus {
  const raw = asString(val, 'PLANNED').trim().toUpperCase();
  if (
    raw === 'DRAFT' ||
    raw === 'PLANNED' ||
    raw === 'PUBLISHED' ||
    raw === 'COMPLETED' ||
    raw === 'LOCKED'
  ) {
    return raw;
  }
  if (raw === 'DONE' || raw === 'FINISHED') return 'COMPLETED';
  if (raw === 'OPEN' || raw === 'ACTIVE') return 'PUBLISHED';
  return 'PLANNED';
}

function normalizeExamShift(val: unknown): ExamShift {
  const raw = asString(val, 'MORNING').trim().toUpperCase();
  if (raw === 'AFTERNOON' || raw === 'CHIEU') return 'AFTERNOON';
  if (raw === 'CA_1' || raw === 'SHIFT_1') return 'CA_1';
  if (raw === 'CA_2' || raw === 'SHIFT_2') return 'CA_2';
  return 'MORNING';
}

function normalizeAbsenceType(val: unknown): ExamAbsenceType {
  const raw = asString(val, 'NONE').trim().toUpperCase();
  if (raw === 'EXCUSED' || raw === 'CO_PHEP' || raw === 'ABSENT_EXCUSED') return 'EXCUSED';
  if (raw === 'UNEXCUSED' || raw === 'KHONG_PHEP' || raw === 'ABSENT_UNEXCUSED') return 'UNEXCUSED';
  return 'NONE';
}

function normalizeCommentGrade(val: unknown): ExamCommentGrade | null {
  const raw = asString(val, '').trim().toUpperCase();
  if (raw === 'DAT' || raw === 'PASS') return 'DAT';
  if (raw === 'CHUA_DAT' || raw === 'FAIL') return 'CHUA_DAT';
  return null;
}

function hasXsrfCookie(): boolean {
  if (typeof document === 'undefined') return true;
  return /(?:^|;\s*)XSRF-TOKEN=([^;]+)/.test(document.cookie);
}

async function ensureCsrfReady(): Promise<void> {
  if (hasXsrfCookie()) return;
  try {
    await authApi.getCsrf();
  } catch {
    // Nếu môi trường test không bật endpoint /auth/csrf riêng thì để apiClient xử lý tiếp
  }
}

export function normalizeExamSessionDto(raw: unknown): ExamSessionDto {
  const r = isRecord(raw) ? raw : {};
  const id = asNumber(r.id ?? r.examId ?? r.sessionId, 0);
  const examType = normalizeExamType(r.examType ?? r.type ?? r.kind);
  return {
    id,
    code: asString(r.code ?? r.examCode, `KTT-${id || 1}`),
    name: asString(r.name ?? r.title ?? r.examName, 'Kỳ kiểm tra tập trung'),
    examType,
    academicYearId: asNumber(r.academicYearId ?? r.yearId, 0),
    academicYearName: asString(r.academicYearName ?? r.yearName, '2026-2027'),
    termId: asNumber(r.termId, 0),
    termName: asString(r.termName, 'Học kỳ I'),
    status: normalizeExamStatus(r.status ?? r.state),
    startDate: asString(r.startDate ?? r.fromDate, ''),
    endDate: asString(r.endDate ?? r.toDate, ''),
    maxStudentsPerRoom: Math.min(
      24,
      Math.max(1, asNumber(r.maxStudentsPerRoom ?? r.roomCapacity ?? r.maxPerRoom, EXAM_DEFAULT_MAX_STUDENTS_PER_ROOM))
    ),
    subjectCount: asNumber(r.subjectCount ?? r.totalSubjects, 0),
    slotCount: asNumber(r.slotCount ?? r.totalSlots, 0),
    roomCount: asNumber(r.roomCount ?? r.totalRooms, 0),
    candidateCount: asNumber(r.candidateCount ?? r.studentCount ?? r.totalCandidates, 0),
    invigilationCount: asNumber(r.invigilationCount ?? r.dutyCount ?? r.totalInvigilations, 0),
    notes: asNullableString(r.notes ?? r.description),
    version: asNullableNumber(r.version) ?? undefined,
  };
}

export function normalizeExamSlotDto(raw: unknown): ExamSlotDto {
  const r = isRecord(raw) ? raw : {};
  const subjectId = asString(r.subjectId ?? r.subjectCode, 'TOAN');
  const shift = normalizeExamShift(r.shift ?? r.session);
  const defaultStart = shift === 'AFTERNOON' || shift === 'CA_2' ? '13:30' : '07:30';
  const durationMinutes = asNumber(r.durationMinutes ?? r.duration, 90);
  const evalRaw = asString(r.evaluationMode, 'SCORE').toUpperCase();
  const evaluationMode: ExamEvaluationMode = evalRaw === 'COMMENT' ? 'COMMENT' : 'SCORE';
  return {
    id: asNumber(r.id ?? r.slotId, 0),
    examId: asNumber(r.examId ?? r.examSessionId, 0),
    gradeLevel: normalizeGradeLevel(r.gradeLevel ?? r.grade),
    subjectId,
    subjectName: getSubjectVietnameseName(subjectId, asNullableString(r.subjectName)),
    examDate: asString(r.examDate ?? r.date, ''),
    shift,
    startTime: asString(r.startTime, defaultStart),
    endTime: asString(r.endTime, shift === 'AFTERNOON' || shift === 'CA_2' ? '15:00' : '09:00'),
    durationMinutes,
    evaluationMode,
  };
}

export function normalizeCandidateSeatDto(
  raw: unknown,
  fallbackRoom?: { roomId: number; roomCode: string; roomName: string; gradeLevel: ExamGradeLevel },
  index = 0
): ExamCandidateSeatDto {
  const r = isRecord(raw) ? raw : {};
  const seatNo = Math.max(1, asNumber(r.seatNo ?? r.seatNumber ?? r.deskNo, index + 1));
  const computed = buildSeatPositionFromNo(seatNo);
  const seatRow = asNumber(r.seatRow ?? r.rowNo ?? r.row, computed.seatRow);
  const seatCol = asNumber(r.seatCol ?? r.colNo ?? r.col, computed.seatCol);
  const roomId = asNumber(r.roomId ?? r.examRoomId, fallbackRoom?.roomId ?? 0);
  const roomCode = asString(r.roomCode, fallbackRoom?.roomCode ?? `P.${roomId || 1}`);
  const roomName = asString(r.roomName, fallbackRoom?.roomName ?? roomCode);
  const gradeLevel = normalizeGradeLevel(r.gradeLevel ?? r.grade ?? fallbackRoom?.gradeLevel ?? 12);
  const studentId = asNumber(r.studentId, index + 1);

  return {
    candidateId: asNumber(r.candidateId ?? r.id, studentId),
    studentId,
    studentCode: asString(r.studentCode, `HS${String(studentId).padStart(4, '0')}`),
    studentName: asString(r.studentName ?? r.fullName, 'Học sinh'),
    dateOfBirth: asNullableString(r.dateOfBirth ?? r.dob),
    classId: asNullableNumber(r.classId),
    className: asString(r.className, `${gradeLevel}A1`),
    gradeLevel,
    sbd: asString(
      r.sbd ?? r.registrationNumber ?? r.candidateNumber ?? r.examNumber,
      `${gradeLevel}${String(index + 1).padStart(4, '0')}`
    ),
    roomId,
    roomCode,
    roomName,
    seatNo,
    seatCode: asString(r.seatCode, `D${seatCol}-B${seatRow}`),
    seatRow,
    seatCol,
  };
}

function buildClassBreakdown(candidates: ExamCandidateSeatDto[]): ExamRoomClassCountDto[] {
  const counts = new Map<string, number>();
  for (const c of candidates) {
    if (!c.className) continue;
    counts.set(c.className, (counts.get(c.className) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .sort(([a], [b]) => a.localeCompare(b, 'vi'))
    .map(([className, count]) => ({ className, count }));
}

export function normalizeExamRoomDto(raw: unknown): ExamRoomDto {
  const r = isRecord(raw) ? raw : {};
  const examRoomId = asNumber(r.examRoomId ?? r.id ?? r.roomId, 0);
  const roomId = asNumber(r.roomId ?? r.examRoomId ?? r.id, examRoomId);
  const roomCode = asString(r.roomCode ?? r.code, `P.${roomId || 1}`);
  const roomName = asString(r.roomName ?? r.name, roomCode);
  const gradeLevel = normalizeGradeLevel(r.gradeLevel ?? r.grade);
  const capacity = Math.min(24, Math.max(1, asNumber(r.capacity ?? r.maxCapacity, 24)));

  const rawCandidates = extractArray(r.candidates ?? r.students ?? r.seats, ['candidates', 'students', 'seats']);
  const candidates = rawCandidates
    .map((item, idx) =>
      normalizeCandidateSeatDto(item, { roomId: examRoomId || roomId, roomCode, roomName, gradeLevel }, idx)
    )
    .sort((a, b) => a.seatNo - b.seatNo || a.sbd.localeCompare(b.sbd));

  const rawBreakdown = extractArray(r.classBreakdown, ['classBreakdown']);
  const classBreakdown: ExamRoomClassCountDto[] =
    rawBreakdown.length > 0
      ? rawBreakdown
          .filter(isRecord)
          .map((b) => ({
            className: asString(b.className ?? b.name, ''),
            count: asNumber(b.count ?? b.studentCount, 0),
          }))
          .filter((b) => b.className.length > 0)
      : buildClassBreakdown(candidates);

  return {
    roomId: examRoomId || roomId,
    examRoomId: examRoomId || roomId,
    physicalRoomId: asNullableNumber(r.physicalRoomId),
    roomCode,
    roomName,
    gradeLevel,
    capacity,
    studentCount: asNumber(r.studentCount ?? r.candidateCount, candidates.length),
    classBreakdown,
    candidates,
  };
}

export function normalizeInvigilationDto(raw: unknown): ExamInvigilationDto {
  const r = isRecord(raw) ? raw : {};
  const subjectId = asNullableString(r.subjectId ?? r.subjectCode) ?? undefined;
  return {
    id: asNumber(r.id ?? r.assignmentId ?? r.examRoomId ?? r.roomId, 0),
    slotId: asNumber(r.slotId, 0),
    examRoomId: asNumber(r.examRoomId ?? r.roomId ?? r.id, 0),
    roomCode: asString(r.roomCode, asString(r.roomName, 'Phòng thi')),
    roomName: asString(r.roomName ?? r.roomCode, 'Phòng thi'),
    examDate: asString(r.examDate ?? r.date, ''),
    shift: normalizeExamShift(r.shift ?? r.session),
    startTime: asNullableString(r.startTime) ?? undefined,
    endTime: asNullableString(r.endTime) ?? undefined,
    subjectId,
    subjectName: getSubjectVietnameseName(subjectId, asNullableString(r.subjectName)),
    gradeLevel: normalizeGradeLevel(r.gradeLevel ?? r.grade),
    proctor1Id: asNullableNumber(r.proctor1Id ?? r.invigilator1Id ?? r.firstProctorId),
    proctor1Name: asNullableString(r.proctor1Name ?? r.invigilator1Name ?? r.firstProctorName),
    proctor2Id: asNullableNumber(r.proctor2Id ?? r.invigilator2Id ?? r.secondProctorId),
    proctor2Name: asNullableString(r.proctor2Name ?? r.invigilator2Name ?? r.secondProctorName),
    conflictWarning: asNullableString(r.conflictWarning ?? r.warning),
  };
}

function computeTeacherBalancesFromAssignments(
  assignments: ExamInvigilationDto[]
): TeacherInvigilationBalanceDto[] {
  const map = new Map<number, TeacherInvigilationBalanceDto>();
  for (const a of assignments) {
    if (a.proctor1Id != null && a.proctor1Name) {
      const cur = map.get(a.proctor1Id);
      map.set(a.proctor1Id, {
        teacherId: a.proctor1Id,
        teacherName: a.proctor1Name,
        dutyCount: (cur?.dutyCount ?? 0) + 1,
      });
    }
    if (a.proctor2Id != null && a.proctor2Name) {
      const cur = map.get(a.proctor2Id);
      map.set(a.proctor2Id, {
        teacherId: a.proctor2Id,
        teacherName: a.proctor2Name,
        dutyCount: (cur?.dutyCount ?? 0) + 1,
      });
    }
  }
  return Array.from(map.values()).sort(
    (x, y) => y.dutyCount - x.dutyCount || x.teacherName.localeCompare(y.teacherName, 'vi')
  );
}

export function normalizeInvigilationOverviewDto(raw: unknown): ExamInvigilationOverviewDto {
  const assignmentsRaw = extractArray(raw, ['assignments', 'invigilations', 'items']);
  const assignments = assignmentsRaw.map(normalizeInvigilationDto);

  let teacherBalances: TeacherInvigilationBalanceDto[] = [];
  if (isRecord(raw) && Array.isArray(raw.teacherBalances)) {
    teacherBalances = raw.teacherBalances.filter(isRecord).map((b) => {
      const subjectId = asNullableString(b.subjectId);
      return {
        teacherId: asNumber(b.teacherId ?? b.id, 0),
        teacherCode: asNullableString(b.teacherCode),
        teacherName: asString(b.teacherName ?? b.fullName, 'Giáo viên'),
        subjectId,
        subjectName: subjectId
          ? getSubjectVietnameseName(subjectId, asNullableString(b.subjectName))
          : asNullableString(b.subjectName),
        dutyCount: asNumber(b.dutyCount ?? b.invigilationCount ?? b.count, 0),
      };
    });
  } else {
    teacherBalances = computeTeacherBalancesFromAssignments(assignments);
  }

  return { assignments, teacherBalances };
}

export function normalizeScoreRowDto(raw: unknown, idx = 0): ExamScoreEntryRowDto {
  const r = isRecord(raw) ? raw : {};
  const studentId = asNumber(r.studentId, idx + 1);
  const absenceType = normalizeAbsenceType(r.absenceType);
  return {
    candidateId: asNumber(r.candidateId ?? r.id, studentId),
    studentId,
    sbd: asString(r.sbd ?? r.registrationNumber, String(idx + 1).padStart(6, '0')),
    studentCode: asString(r.studentCode, `HS${String(studentId).padStart(4, '0')}`),
    studentName: asString(r.studentName ?? r.fullName, 'Học sinh'),
    classId: asNumber(r.classId, 0),
    className: asString(r.className, '—'),
    roomName: asNullableString(r.roomName),
    score: absenceType !== 'NONE' ? null : asNullableNumber(r.score ?? r.value),
    commentValue: absenceType !== 'NONE' ? null : normalizeCommentGrade(r.commentValue),
    absenceType,
    absenceReason: asNullableString(r.absenceReason),
    syncedToGradebook: Boolean(r.syncedToGradebook ?? r.synced ?? false),
    makeupEligible:
      typeof r.makeupEligible === 'boolean' ? r.makeupEligible : absenceType === 'EXCUSED',
    version: asNullableNumber(r.version),
  };
}

export function normalizeScoreSheetDto(raw: unknown): ExamScoreSheetDto {
  const r = isRecord(raw) ? raw : {};
  const subjectId = asString(r.subjectId, 'TOAN');
  const evalModeRaw = asString(r.evaluationMode, 'SCORE').toUpperCase();
  const rowsRaw = extractArray(r.rows ?? r.students ?? r.scores, ['rows', 'students', 'scores']);
  return {
    examId: asNumber(r.examId, 0),
    examType: normalizeExamType(r.examType),
    termId: asNumber(r.termId, 0),
    slotId: asNullableNumber(r.slotId),
    examRoomId: asNullableNumber(r.examRoomId ?? r.roomId),
    roomName: asNullableString(r.roomName),
    classId: asNullableNumber(r.classId),
    className: asNullableString(r.className),
    subjectId,
    subjectName: getSubjectVietnameseName(subjectId, asNullableString(r.subjectName)),
    evaluationMode: evalModeRaw === 'COMMENT' ? 'COMMENT' : 'SCORE',
    locked: Boolean(r.locked ?? r.status === 'LOCKED'),
    rows: rowsRaw.map((item, idx) => normalizeScoreRowDto(item, idx)),
  };
}

export function normalizeMyInvigilationDutyDto(raw: unknown): MyInvigilationDutyDto {
  const r = isRecord(raw) ? raw : {};
  const subjectId = asString(r.subjectId, 'TOAN');
  const shift = normalizeExamShift(r.shift ?? r.session);
  return {
    id: asNumber(r.id ?? r.assignmentId, 0),
    examId: asNumber(r.examId, 0),
    examName: asString(r.examName, 'Kỳ kiểm tra tập trung'),
    examType: normalizeExamType(r.examType),
    slotId: asNumber(r.slotId, 0),
    examDate: asString(r.examDate ?? r.date, ''),
    shift,
    startTime: asString(r.startTime, shift === 'AFTERNOON' || shift === 'CA_2' ? '13:30' : '07:30'),
    endTime: asString(r.endTime, shift === 'AFTERNOON' || shift === 'CA_2' ? '15:00' : '09:00'),
    durationMinutes: asNumber(r.durationMinutes ?? r.duration, 90),
    examRoomId: asNumber(r.examRoomId ?? r.roomId, 0),
    roomCode: asString(r.roomCode ?? r.roomName, 'Phòng thi'),
    roomName: asString(r.roomName ?? r.roomCode, 'Phòng thi'),
    gradeLevel: normalizeGradeLevel(r.gradeLevel ?? r.grade),
    subjectId,
    subjectName: getSubjectVietnameseName(subjectId, asNullableString(r.subjectName)),
    roleInRoom: asString(r.roleInRoom ?? r.proctorRole, 'PROCTOR_1'),
    coProctorName: asNullableString(r.coProctorName ?? r.partnerProctorName),
    candidateCount: asNullableNumber(r.candidateCount ?? r.studentCount) ?? undefined,
  };
}

export function normalizeStudentExamCardDto(raw: unknown): StudentExamCardDto {
  const r = isRecord(raw) ? raw : {};
  const itemsRaw = extractArray(r.items ?? r.schedule ?? r.slots, ['items', 'schedule', 'slots']);
  const items: StudentExamScheduleItemDto[] = itemsRaw.filter(isRecord).map((it, idx) => {
    const subjectId = asString(it.subjectId, 'TOAN');
    const shift = normalizeExamShift(it.shift ?? it.session);
    const seatNo = Math.max(1, asNumber(it.seatNo ?? it.seatNumber ?? r.primarySeatNo, idx + 1));
    const pos = buildSeatPositionFromNo(seatNo);
    const seatRow = asNumber(it.seatRow ?? r.primarySeatRow, pos.seatRow);
    const seatCol = asNumber(it.seatCol ?? r.primarySeatCol, pos.seatCol);
    const roomCode = asString(it.roomCode ?? r.primaryRoomCode, 'P.A101');
    return {
      slotId: asNumber(it.slotId ?? it.id, idx + 1),
      subjectId,
      subjectName: getSubjectVietnameseName(subjectId, asNullableString(it.subjectName)),
      examDate: asString(it.examDate ?? it.date, ''),
      shift,
      startTime: asString(it.startTime, shift === 'AFTERNOON' || shift === 'CA_2' ? '13:30' : '07:30'),
      endTime: asString(it.endTime, shift === 'AFTERNOON' || shift === 'CA_2' ? '15:00' : '09:00'),
      durationMinutes: asNumber(it.durationMinutes ?? it.duration, 90),
      roomId: asNumber(it.roomId ?? it.examRoomId, 0),
      roomCode,
      roomName: asString(it.roomName ?? r.primaryRoomName, roomCode),
      seatNo,
      seatCode: asString(it.seatCode, `D${seatCol}-B${seatRow}`),
      seatRow,
      seatCol,
    };
  });

  const firstItem = items[0];
  const primarySeatNo = asNullableNumber(r.primarySeatNo ?? r.seatNo) ?? firstItem?.seatNo ?? null;
  const fallbackPos = primarySeatNo ? buildSeatPositionFromNo(primarySeatNo) : null;

  return {
    examId: asNumber(r.examId ?? r.id, 0),
    examCode: asString(r.examCode ?? r.code, 'KTT'),
    examName: asString(r.examName ?? r.name, 'Kỳ kiểm tra tập trung'),
    examType: normalizeExamType(r.examType),
    status: normalizeExamStatus(r.status),
    academicYearName: asString(r.academicYearName, '2026-2027'),
    termName: asString(r.termName, 'Học kỳ I'),
    studentId: asNumber(r.studentId, 0),
    studentCode: asString(r.studentCode, ''),
    studentName: asString(r.studentName ?? r.fullName, ''),
    dateOfBirth: asNullableString(r.dateOfBirth),
    classId: asNullableNumber(r.classId),
    className: asString(r.className, ''),
    gradeLevel: normalizeGradeLevel(r.gradeLevel ?? r.grade),
    sbd: asString(r.sbd ?? r.registrationNumber, ''),
    primaryRoomCode: asNullableString(r.primaryRoomCode ?? r.roomCode) ?? firstItem?.roomCode ?? null,
    primaryRoomName: asNullableString(r.primaryRoomName ?? r.roomName) ?? firstItem?.roomName ?? null,
    primarySeatNo,
    primarySeatCode:
      asNullableString(r.primarySeatCode ?? r.seatCode) ??
      firstItem?.seatCode ??
      fallbackPos?.seatCode ??
      null,
    primarySeatRow:
      asNullableNumber(r.primarySeatRow ?? r.seatRow) ??
      firstItem?.seatRow ??
      fallbackPos?.seatRow ??
      null,
    primarySeatCol:
      asNullableNumber(r.primarySeatCol ?? r.seatCol) ??
      firstItem?.seatCol ??
      fallbackPos?.seatCol ??
      null,
    roomCapacity: Math.min(24, Math.max(1, asNumber(r.roomCapacity, 24))),
    items,
  };
}

// ============================================================================
// CLIENT API KỲ THI TẬP TRUNG (KHÔNG FALLBACK DỮ LIỆU GIẢ TRONG RUNTIME THẬT)
// ============================================================================

export const examSessionApi = {
  async listSessions(params?: {
    academicYearId?: number;
    termId?: number;
  }): Promise<ExamSessionDto[]> {
    const raw = await apiClient.get<unknown>(EXAM_SESSION_ENDPOINTS.sessions, {
      params: {
        academicYearId: params?.academicYearId,
        termId: params?.termId,
      },
    });
    return extractArray(raw, ['sessions', 'examSessions']).map(normalizeExamSessionDto);
  },

  async getSession(examId: number): Promise<ExamSessionDto> {
    const raw = await apiClient.get<unknown>(EXAM_SESSION_ENDPOINTS.sessionDetail(examId));
    const inner = isRecord(raw) && isRecord(raw.session) ? raw.session : raw;
    return normalizeExamSessionDto(inner);
  },

  async createSession(payload: CreateExamSessionPayload): Promise<ExamSessionDto> {
    await ensureCsrfReady();
    const raw = await apiClient.post<unknown, CreateExamSessionPayload>(
      EXAM_SESSION_ENDPOINTS.sessions,
      payload
    );
    return normalizeExamSessionDto(raw);
  },

  async updateSession(examId: number, payload: UpdateExamSessionPayload): Promise<ExamSessionDto> {
    await ensureCsrfReady();
    const raw = await apiClient.put<unknown, UpdateExamSessionPayload>(
      EXAM_SESSION_ENDPOINTS.sessionDetail(examId),
      payload
    );
    return normalizeExamSessionDto(raw);
  },

  async deleteSession(examId: number): Promise<void> {
    await ensureCsrfReady();
    await apiClient.delete<void>(EXAM_SESSION_ENDPOINTS.sessionDetail(examId));
  },

  async publishSession(examId: number): Promise<ExamSessionDto> {
    await ensureCsrfReady();
    const raw = await apiClient.post<unknown>(EXAM_SESSION_ENDPOINTS.publishSession(examId));
    return normalizeExamSessionDto(raw);
  },

  async listSlots(examId: number): Promise<ExamSlotDto[]> {
    const raw = await apiClient.get<unknown>(EXAM_SESSION_ENDPOINTS.slots(examId));
    return extractArray(raw, ['slots', 'examSlots']).map(normalizeExamSlotDto);
  },

  async createSlot(examId: number, payload: UpsertExamSlotPayload): Promise<ExamSlotDto> {
    await ensureCsrfReady();
    const raw = await apiClient.post<unknown, UpsertExamSlotPayload>(
      EXAM_SESSION_ENDPOINTS.slots(examId),
      payload
    );
    return normalizeExamSlotDto(raw);
  },

  async updateSlot(
    examId: number,
    slotId: number,
    payload: UpsertExamSlotPayload
  ): Promise<ExamSlotDto> {
    await ensureCsrfReady();
    const raw = await apiClient.put<unknown, UpsertExamSlotPayload>(
      EXAM_SESSION_ENDPOINTS.slotDetail(examId, slotId),
      payload
    );
    return normalizeExamSlotDto(raw);
  },

  async deleteSlot(examId: number, slotId: number): Promise<void> {
    await ensureCsrfReady();
    await apiClient.delete<void>(EXAM_SESSION_ENDPOINTS.slotDetail(examId, slotId));
  },

  async listRooms(
    examId: number,
    gradeLevel?: ExamGradeLevel,
    slotId?: number
  ): Promise<ExamRoomDto[]> {
    const raw = await apiClient.get<unknown>(EXAM_SESSION_ENDPOINTS.rooms(examId), {
      params: { gradeLevel, slotId },
    });
    return extractArray(raw, ['rooms', 'examRooms']).map(normalizeExamRoomDto);
  },

  async autoAssignRooms(
    examId: number,
    payload: AutoAssignExamRoomsPayload = {}
  ): Promise<AutoAssignExamRoomsResultDto> {
    await ensureCsrfReady();
    const maxStudentsPerRoom = Math.min(
      24,
      Math.max(1, payload.maxStudentsPerRoom ?? EXAM_DEFAULT_MAX_STUDENTS_PER_ROOM)
    );
    const raw = await apiClient.post<unknown, AutoAssignExamRoomsPayload>(
      EXAM_SESSION_ENDPOINTS.autoAssignRooms(examId),
      {
        maxStudentsPerRoom,
        gradeLevel: payload.gradeLevel,
        mixClasses: payload.mixClasses ?? true,
      }
    );
    const rooms = extractArray(raw, ['rooms', 'examRooms']).map(normalizeExamRoomDto);
    const rec = isRecord(raw) ? raw : {};
    const totalCandidates = asNumber(
      rec.totalCandidates ?? rec.candidateCount,
      rooms.reduce((sum, rm) => sum + rm.studentCount, 0)
    );
    return {
      totalRooms: asNumber(rec.totalRooms ?? rec.roomCount, rooms.length),
      totalCandidates,
      maxStudentsPerRoom,
      rooms,
    };
  },

  async swapCandidateSeats(
    examId: number,
    payload: SwapExamSeatPayload
  ): Promise<ExamRoomDto | ExamRoomDto[]> {
    await ensureCsrfReady();
    const raw = await apiClient.post<unknown, SwapExamSeatPayload>(
      EXAM_SESSION_ENDPOINTS.swapSeats(examId),
      payload
    );
    if (Array.isArray(raw) || (isRecord(raw) && Array.isArray(raw.rooms))) {
      return extractArray(raw, ['rooms']).map(normalizeExamRoomDto);
    }
    return normalizeExamRoomDto(raw);
  },

  async moveCandidateRoom(
    examId: number,
    payload: MoveExamCandidatePayload
  ): Promise<ExamRoomDto[]> {
    await ensureCsrfReady();
    const raw = await apiClient.post<unknown, MoveExamCandidatePayload>(
      EXAM_SESSION_ENDPOINTS.moveCandidate(examId),
      payload
    );
    return extractArray(raw, ['rooms', 'examRooms']).map(normalizeExamRoomDto);
  },

  exportRoomsExcel(examId: number, gradeLevel?: ExamGradeLevel) {
    return downloadExcelFile(
      EXAM_SESSION_ENDPOINTS.exportRoomsExcel(examId),
      { gradeLevel },
      `danh-sach-phong-thi-${examId}.xlsx`
    );
  },

  async listInvigilations(examId: number): Promise<ExamInvigilationOverviewDto> {
    const raw = await apiClient.get<unknown>(EXAM_SESSION_ENDPOINTS.invigilations(examId));
    return normalizeInvigilationOverviewDto(raw);
  },

  async autoAssignInvigilations(examId: number): Promise<ExamInvigilationOverviewDto> {
    await ensureCsrfReady();
    const raw = await apiClient.post<unknown>(
      EXAM_SESSION_ENDPOINTS.autoAssignInvigilations(examId)
    );
    return normalizeInvigilationOverviewDto(raw);
  },

  async updateInvigilationProctors(
    examId: number,
    assignmentId: number,
    payload: UpdateInvigilationProctorsPayload
  ): Promise<ExamInvigilationDto> {
    await ensureCsrfReady();
    const raw = await apiClient.put<unknown, UpdateInvigilationProctorsPayload>(
      EXAM_SESSION_ENDPOINTS.updateInvigilation(examId, assignmentId),
      payload
    );
    return normalizeInvigilationDto(raw);
  },

  exportInvigilationsExcel(examId: number) {
    return downloadExcelFile(
      EXAM_SESSION_ENDPOINTS.exportInvigilationsExcel(examId),
      undefined,
      `phan-cong-coi-thi-${examId}.xlsx`
    );
  },

  async getScoreSheet(examId: number, query: ExamScoreSheetQuery): Promise<ExamScoreSheetDto> {
    const raw = await apiClient.get<unknown>(EXAM_SESSION_ENDPOINTS.scores(examId), {
      params: {
        slotId: query.slotId,
        examRoomId: query.examRoomId,
        classId: query.classId,
        subjectId: query.subjectId,
      },
    });
    return normalizeScoreSheetDto(raw);
  },

  async syncScoresToGradebook(
    examId: number,
    payload: SyncExamScoresPayload
  ): Promise<SyncExamScoresResultDto> {
    await ensureCsrfReady();
    const parseDifferences = (src: unknown): ExamScoreDifferenceDto[] => {
      const list = extractArray(src, ['differences', 'conflicts', 'diffs', 'existingConflicts']);
      return list.filter(isRecord).map((d, idx) => ({
        studentId: asNumber(d.studentId, idx + 1),
        studentCode: asString(d.studentCode, ''),
        studentName: asString(d.studentName ?? d.fullName, 'Học sinh'),
        className: asNullableString(d.className),
        existingValue: asString(
          d.existingValue ?? d.currentScore ?? d.oldScore ?? d.existingScore ?? d.oldValue,
          'Đã có điểm'
        ),
        newValue: asString(
          d.newValue ?? d.incomingScore ?? d.newScore ?? d.score,
          'Điểm mới'
        ),
      }));
    };

    try {
      const raw = await apiClient.post<unknown, SyncExamScoresPayload>(
        EXAM_SESSION_ENDPOINTS.syncScoresToGradebook(examId),
        {
          ...payload,
          overwrite: payload.overwrite ?? false,
        }
      );
      const rec = isRecord(raw) ? raw : {};
      const differences = parseDifferences(rec);
      const requiresConfirmation =
        Boolean(
          rec.requiresOverwriteConfirmation ??
            rec.requiresConfirmation ??
            rec.needConfirm ??
            rec.overwriteRequired
        ) || (!payload.overwrite && differences.length > 0);
      const rowsRaw = extractArray(rec.rows, ['rows']);
      return {
        syncedCount: requiresConfirmation
          ? 0
          : asNumber(rec.syncedCount ?? rec.updatedCount, payload.items.length),
        makeupMarkedCount: requiresConfirmation
          ? 0
          : asNumber(
              rec.makeupMarkedCount,
              payload.items.filter((i) => i.absenceType === 'EXCUSED').length
            ),
        gradebookColumn: asString(rec.gradebookColumn, ''),
        requiresConfirmation,
        differences,
        rows: rowsRaw.length > 0 ? rowsRaw.map((it, i) => normalizeScoreRowDto(it, i)) : undefined,
      };
    } catch (err) {
      // Điều kiện 3 duyệt hợp đồng M8: nếu backend trả 409 kèm danh sách ô điểm GK/CK khác biệt khi overwrite=false
      if (
        !payload.overwrite &&
        isRecord(err) &&
        err.status === 409 &&
        !/GRADEBOOK_LOCKED|EXAM_LOCKED/i.test(
          `${asString(err.message)} ${asString(err.detail)} ${asString(err.title)}`
        )
      ) {
        const errDetails = isRecord(err.details) ? err.details : err;
        const differences = parseDifferences(errDetails);
        if (
          differences.length > 0 ||
          /OVERWRITE|SCORE_DIFF|CONFLICT_SCORE|khác biệt/i.test(
            `${asString(err.message)} ${asString(err.detail)} ${asString(err.title)}`
          )
        ) {
          return {
            syncedCount: 0,
            makeupMarkedCount: 0,
            gradebookColumn: '',
            requiresConfirmation: true,
            differences,
          };
        }
      }
      throw err;
    }
  },

  downloadScoreTemplateExcel(examId: number, query: ExamScoreSheetQuery) {
    return downloadExcelFile(
      EXAM_SESSION_ENDPOINTS.scoreTemplateExcel(examId),
      {
        slotId: query.slotId,
        examRoomId: query.examRoomId,
        classId: query.classId,
        subjectId: query.subjectId,
      },
      `mau-nhap-diem-thi-${examId}.xlsx`
    );
  },

  async previewScoreImportExcel(
    examId: number,
    query: ExamScoreSheetQuery,
    file: File
  ): Promise<ExamScoreNormalizedPreview> {
    const fd = new FormData();
    fd.append('file', file);
    if (query.slotId !== undefined) fd.append('slotId', String(query.slotId));
    if (query.examRoomId !== undefined) fd.append('examRoomId', String(query.examRoomId));
    if (query.classId !== undefined) fd.append('classId', String(query.classId));
    if (query.subjectId) fd.append('subjectId', query.subjectId);

    const dto = await postExcelMultipart<ExamScoreImportPreviewRawDto>(
      EXAM_SESSION_ENDPOINTS.previewScoreImportExcel(examId),
      fd
    );

    const rows = (dto.rows ?? []).map((r, idx) => {
      const absLabel = r.absenceType ? getExamAbsenceShortLabel(r.absenceType) : 'Có mặt';
      const valSummary =
        r.score !== null && r.score !== undefined && String(r.score) !== ''
          ? `Điểm: ${r.score}`
          : r.commentValue
            ? `Đánh giá: ${r.commentValue === 'DAT' ? 'Đạt' : 'Chưa đạt'}`
            : absLabel;
      return {
        key: `${r.rowNumber ?? idx}-${r.sbd ?? r.studentCode ?? idx}`,
        rowNumber: r.rowNumber ?? idx + 8,
        identifier: r.sbd || r.studentCode || '—',
        label: [r.studentName, r.className ? `(${r.className})` : null].filter(Boolean).join(' '),
        actionLabel: r.changed ? 'Đồng bộ về sổ điểm' : undefined,
        summary: `${valSummary} · ${absLabel}`,
        valid: Boolean(r.valid),
        errors: r.errors ?? [],
      };
    });

    const errorCount = dto.errorRowCount ?? rows.filter((r) => !r.valid).length;
    const totalRows = dto.totalRows ?? rows.length;
    const validCount = dto.validRowCount ?? rows.filter((r) => r.valid).length;
    const globalErrors = dto.fileErrors ?? [];

    return {
      valid: Boolean(
        dto.valid && dto.canImport !== false && errorCount === 0 && globalErrors.length === 0
      ),
      totalRows,
      validCount,
      errorCount,
      globalErrors,
      rows,
      version: dto.version,
      previewToken: dto.previewToken,
      raw: dto,
    };
  },

  async confirmScoreImportExcel(
    examId: number,
    query: ExamScoreSheetQuery,
    file: File,
    preview: ExamScoreNormalizedPreview
  ): Promise<{ summaryMessage: string }> {
    const fd = new FormData();
    fd.append('file', file);
    if (query.slotId !== undefined) fd.append('slotId', String(query.slotId));
    if (query.examRoomId !== undefined) fd.append('examRoomId', String(query.examRoomId));
    if (query.classId !== undefined) fd.append('classId', String(query.classId));
    if (query.subjectId) fd.append('subjectId', query.subjectId);
    if (preview.version !== undefined) fd.append('version', String(preview.version));
    if (preview.previewToken) fd.append('previewToken', preview.previewToken);

    const res = await postExcelMultipart<{ importedRows?: number; syncedCount?: number }>(
      EXAM_SESSION_ENDPOINTS.confirmScoreImportExcel(examId),
      fd
    );

    const count = res.syncedCount ?? res.importedRows ?? preview.validCount;
    return {
      summaryMessage: `Đã nhập và đồng bộ điểm thi từ Excel thành công cho ${count} thí sinh.`,
    };
  },

  async getMyInvigilations(params?: {
    academicYearId?: number;
    termId?: number;
    examId?: number;
  }): Promise<MyInvigilationDutyDto[]> {
    const raw = await apiClient.get<unknown>(EXAM_SESSION_ENDPOINTS.myInvigilations, {
      params: {
        academicYearId: params?.academicYearId,
        termId: params?.termId,
        examId: params?.examId,
      },
    });
    return extractArray(raw, ['duties', 'invigilations', 'items']).map(
      normalizeMyInvigilationDutyDto
    );
  },

  async getStudentExamCard(params?: {
    examId?: number;
    termId?: number;
    studentId?: number;
  }): Promise<StudentExamCardDto> {
    const raw = await apiClient.get<unknown>(EXAM_SESSION_ENDPOINTS.studentExamCard, {
      params: {
        examId: params?.examId,
        termId: params?.termId,
        studentId: params?.studentId,
      },
    });
    return normalizeStudentExamCardDto(raw);
  },
};
