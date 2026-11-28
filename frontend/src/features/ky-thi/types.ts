import type { NormalizedExcelPreview } from '@/features/diem/ExcelImportModal';

export type ExamType = 'GK' | 'CK' | 'MIDTERM' | 'FINAL';

export type ExamSessionStatus = 'DRAFT' | 'PLANNED' | 'PUBLISHED' | 'COMPLETED' | 'LOCKED';

export type ExamShift = 'MORNING' | 'AFTERNOON' | 'CA_1' | 'CA_2';

export type ExamGradeLevel = 10 | 11 | 12;

export type ExamAbsenceType = 'NONE' | 'EXCUSED' | 'UNEXCUSED';

export type ExamCommentGrade = 'DAT' | 'CHUA_DAT';

export type ExamEvaluationMode = 'SCORE' | 'COMMENT';

export interface ExamSessionDto {
  id: number;
  code: string;
  name: string;
  examType: ExamType;
  academicYearId: number;
  academicYearName: string;
  termId: number;
  termName: string;
  status: ExamSessionStatus;
  startDate: string;
  endDate: string;
  maxStudentsPerRoom: number;
  subjectCount: number;
  slotCount: number;
  roomCount: number;
  candidateCount: number;
  invigilationCount: number;
  notes?: string | null;
  version?: number;
}

export interface CreateExamSessionPayload {
  code?: string;
  name: string;
  examType: 'GK' | 'CK';
  academicYearId: number;
  termId: number;
  startDate: string;
  endDate: string;
  maxStudentsPerRoom: number;
  notes?: string | null;
}

export interface UpdateExamSessionPayload {
  name?: string;
  examType?: 'GK' | 'CK';
  startDate?: string;
  endDate?: string;
  maxStudentsPerRoom?: number;
  status?: ExamSessionStatus;
  notes?: string | null;
}

export interface ExamSlotDto {
  id: number;
  examId: number;
  gradeLevel: ExamGradeLevel;
  subjectId: string;
  subjectName: string;
  examDate: string;
  shift: ExamShift;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  evaluationMode?: ExamEvaluationMode;
}

export interface UpsertExamSlotPayload {
  gradeLevel: ExamGradeLevel;
  subjectId: string;
  examDate: string;
  shift: ExamShift;
  startTime: string;
  endTime: string;
  durationMinutes: number;
}

export interface ExamCandidateSeatDto {
  candidateId: number;
  studentId: number;
  studentCode: string;
  studentName: string;
  dateOfBirth?: string | null;
  classId?: number | null;
  className: string;
  gradeLevel: ExamGradeLevel;
  sbd: string;
  roomId: number;
  roomCode: string;
  roomName: string;
  seatNo: number;
  seatCode: string;
  seatRow: number;
  seatCol: number;
}

export interface ExamRoomClassCountDto {
  className: string;
  count: number;
}

export interface ExamRoomDto {
  roomId: number;
  examRoomId: number;
  physicalRoomId?: number | null;
  roomCode: string;
  roomName: string;
  gradeLevel: ExamGradeLevel;
  capacity: number;
  studentCount: number;
  classBreakdown: ExamRoomClassCountDto[];
  candidates: ExamCandidateSeatDto[];
}

export interface AutoAssignExamRoomsPayload {
  maxStudentsPerRoom?: number;
  gradeLevel?: ExamGradeLevel;
  mixClasses?: boolean;
}

export interface AutoAssignExamRoomsResultDto {
  totalRooms: number;
  totalCandidates: number;
  maxStudentsPerRoom: number;
  rooms: ExamRoomDto[];
}

export interface SwapExamSeatPayload {
  roomId: number;
  firstCandidateId: number;
  secondCandidateId?: number | null;
  targetSeatNo?: number;
  targetSeatRow?: number;
  targetSeatCol?: number;
}

export interface MoveExamCandidatePayload {
  candidateId: number;
  fromRoomId?: number;
  targetRoomId: number;
  targetSeatNo?: number;
}

export interface TeacherInvigilationBalanceDto {
  teacherId: number;
  teacherCode?: string | null;
  teacherName: string;
  subjectId?: string | null;
  subjectName?: string | null;
  dutyCount: number;
}

export interface ExamInvigilationDto {
  id: number;
  slotId: number;
  examRoomId: number;
  roomCode: string;
  roomName: string;
  examDate: string;
  shift: ExamShift;
  startTime?: string;
  endTime?: string;
  subjectId?: string;
  subjectName: string;
  gradeLevel: ExamGradeLevel;
  proctor1Id: number | null;
  proctor1Name: string | null;
  proctor2Id: number | null;
  proctor2Name: string | null;
  conflictWarning: string | null;
}

export interface ExamInvigilationOverviewDto {
  assignments: ExamInvigilationDto[];
  teacherBalances: TeacherInvigilationBalanceDto[];
}

export interface UpdateInvigilationProctorsPayload {
  proctor1Id: number | null;
  proctor2Id: number | null;
}

export interface ExamScoreEntryRowDto {
  candidateId: number;
  studentId: number;
  sbd: string;
  studentCode: string;
  studentName: string;
  classId: number;
  className: string;
  roomName?: string | null;
  score: number | null;
  commentValue?: ExamCommentGrade | null;
  absenceType: ExamAbsenceType;
  absenceReason?: string | null;
  syncedToGradebook: boolean;
  makeupEligible: boolean;
  version?: number | null;
}

export interface ExamScoreSheetQuery {
  slotId?: number;
  examRoomId?: number;
  classId?: number;
  subjectId?: string;
}

export interface ExamScoreSheetDto {
  examId: number;
  examType: ExamType;
  termId: number;
  slotId?: number | null;
  examRoomId?: number | null;
  roomName?: string | null;
  classId?: number | null;
  className?: string | null;
  subjectId: string;
  subjectName: string;
  evaluationMode: ExamEvaluationMode;
  locked: boolean;
  rows: ExamScoreEntryRowDto[];
}

export interface ExamScoreSyncItemPayload {
  candidateId?: number;
  studentId: number;
  classId?: number;
  attempt?: 1 | 2;
  score: number | null;
  commentValue?: ExamCommentGrade | null;
  absenceType: ExamAbsenceType;
  absenceReason?: string | null;
}

export interface SyncExamScoresPayload {
  slotId?: number | null;
  examRoomId?: number | null;
  classId?: number | null;
  subjectId: string;
  overwrite?: boolean;
  makeupAttempt?: boolean;
  items: ExamScoreSyncItemPayload[];
}

export interface ExamScoreDifferenceDto {
  studentId: number;
  studentCode: string;
  studentName: string;
  className?: string | null;
  existingValue: string;
  newValue: string;
}

export interface SyncExamScoresResultDto {
  syncedCount: number;
  makeupMarkedCount: number;
  gradebookColumn: string;
  requiresConfirmation?: boolean;
  differences?: ExamScoreDifferenceDto[];
  rows?: ExamScoreEntryRowDto[];
}

export interface ExamScoreImportPreviewRawDto {
  valid: boolean;
  canImport?: boolean;
  previewToken?: string;
  version?: number;
  totalRows: number;
  validRowCount?: number;
  errorRowCount?: number;
  fileErrors?: string[];
  rows: Array<{
    rowNumber?: number;
    sbd?: string | null;
    studentCode?: string | null;
    studentName?: string | null;
    className?: string | null;
    score?: number | string | null;
    commentValue?: string | null;
    absenceType?: string | null;
    valid: boolean;
    changed?: boolean;
    errors?: string[];
  }>;
}

export type ExamScoreNormalizedPreview = NormalizedExcelPreview<ExamScoreImportPreviewRawDto>;

export interface MyInvigilationDutyDto {
  id: number;
  examId: number;
  examName: string;
  examType: ExamType;
  slotId: number;
  examDate: string;
  shift: ExamShift;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  examRoomId: number;
  roomCode: string;
  roomName: string;
  gradeLevel: ExamGradeLevel;
  subjectId: string;
  subjectName: string;
  roleInRoom: string;
  coProctorName: string | null;
  candidateCount?: number;
}

export interface StudentExamScheduleItemDto {
  slotId: number;
  subjectId: string;
  subjectName: string;
  examDate: string;
  shift: ExamShift;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  roomId: number;
  roomCode: string;
  roomName: string;
  seatNo: number;
  seatCode: string;
  seatRow: number;
  seatCol: number;
}

export interface StudentExamCardDto {
  examId: number;
  examCode: string;
  examName: string;
  examType: ExamType;
  status: ExamSessionStatus;
  academicYearName: string;
  termName: string;
  studentId: number;
  studentCode: string;
  studentName: string;
  dateOfBirth?: string | null;
  classId?: number | null;
  className: string;
  gradeLevel: ExamGradeLevel;
  sbd: string;
  primaryRoomCode?: string | null;
  primaryRoomName?: string | null;
  primarySeatNo?: number | null;
  primarySeatCode?: string | null;
  primarySeatRow?: number | null;
  primarySeatCol?: number | null;
  roomCapacity?: number;
  items: StudentExamScheduleItemDto[];
}
