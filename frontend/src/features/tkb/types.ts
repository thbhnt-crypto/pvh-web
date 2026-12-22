/**
 * Hợp đồng kiểu dữ liệu Thời khóa biểu (CODEX-M3 / AGY-M3)
 * Khớp chính xác với `contracts/TIMETABLE-API.md`.
 */

export type TimetableSession = 'MORNING' | 'AFTERNOON';

export type TimetableClassSession = 'MORNING' | 'AFTERNOON' | 'BOTH';

export type RoomType = 'CLASSROOM' | 'LAB' | 'GYM' | 'LIBRARY';

export type LessonKind = 'LESSON' | 'SALUTE' | 'HOMEROOM';

export type TimetableVersionStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'APPROVED'
  | 'PUBLISHED'
  | 'ARCHIVED';

export type ViolationSeverity = 'HARD' | 'SOFT';

export interface TimetablePeriod {
  session: TimetableSession;
  periodNo: number;
  startTime: string;
  endTime: string;
}

export interface TimetableClassItem {
  id: number;
  name: string;
  grade: number;
  session: TimetableClassSession;
  roomId: number | null;
}

export interface TimetableTeacherItem {
  id: number;
  name: string;
}

export interface TimetableRoomItem {
  id: number;
  code: string;
  name: string;
  type: RoomType;
  capacity: number;
}

export interface TimetableRequirementItem {
  classId: number;
  subjectId: string;
  teacherId: number;
  periodsPerWeek: number;
  preferDouble: boolean;
  roomType: RoomType | null;
}

export interface TeacherUnavailabilitySlot {
  teacherId: number;
  dayOfWeek: number;
  session: TimetableSession;
  periodNo: number;
  reason: string | null;
}

export interface TimetableConstraintItem {
  key: string;
  isHard: boolean;
  weight: number;
  params: Record<string, unknown>;
}

export interface TimetableConfig {
  termId: number;
  periods: TimetablePeriod[];
  classes: TimetableClassItem[];
  teachers: TimetableTeacherItem[];
  rooms: TimetableRoomItem[];
  requirements: TimetableRequirementItem[];
  unavailability: TeacherUnavailabilitySlot[];
  constraints: TimetableConstraintItem[];
}

export interface TimetableVersionPermissions {
  canEdit: boolean;
  canSubmit: boolean;
  canApprove: boolean;
  canPublish: boolean;
  canDelete?: boolean;
}

export interface TimetableVersionSummary {
  id: number;
  termId: number;
  name: string;
  status: TimetableVersionStatus;
  version: number;
  seed: number;
  violationCount: number;
  generatedAt: string;
  submittedAt: string | null;
  approvedBy: number | null;
  approvedAt: string | null;
  publishedAt: string | null;
  permissions: TimetableVersionPermissions;
}

export interface TimetableEntryItem {
  id: number;
  classId: number;
  className: string;
  subjectId: string;
  subjectName: string;
  teacherId: number | null;
  teacherName: string | null;
  roomId: number | null;
  roomName: string | null;
  kind: LessonKind;
  dayOfWeek: number;
  session: TimetableSession;
  periodNo: number;
  isLocked: boolean;
}

export interface TimetableViolationItem {
  constraintKey: string;
  severity: ViolationSeverity;
  message: string;
  details: Record<string, unknown>;
}

export interface TimetableVersionDetail {
  version: TimetableVersionSummary;
  periods: TimetablePeriod[];
  entries: TimetableEntryItem[];
  violations: TimetableViolationItem[];
}

export interface MyTimetableData {
  version: TimetableVersionSummary | null;
  periods: TimetablePeriod[];
  entries: TimetableEntryItem[];
}

export interface GenerateTimetablePayload {
  termId: number;
  name: string;
  seed?: number;
  baseVersionId?: number | null;
}

export interface GenerateTimetableResponse {
  versionId: number;
  version: TimetableVersionSummary;
  violations: TimetableViolationItem[];
}

export interface MoveTimetableEntryPayload {
  version: number;
  dayOfWeek: number;
  session: TimetableSession;
  periodNo: number;
  roomId: number | null;
  isLocked: boolean;
}

export interface MoveTimetableEntryResponse {
  version: TimetableVersionSummary;
  entry: TimetableEntryItem;
  violations: TimetableViolationItem[];
}

export interface TimetableDataResult<T> {
  data: T;
  fromFixture: boolean;
}

export interface UpdateTimetableRequirementsPayload {
  termId: number;
  items: TimetableRequirementItem[];
}

export interface TeacherUnavailabilityInputSlot {
  dayOfWeek: number;
  session: TimetableSession;
  periodNo: number;
  reason?: string | null;
}

export interface UpdateTeacherUnavailabilityPayload {
  termId: number;
  slots: TeacherUnavailabilityInputSlot[];
}

export interface TimetableConstraintUpdateItem {
  key: string;
  weight: number;
  params?: Record<string, unknown>;
}

export interface UpdateTimetableConstraintsPayload {
  termId: number;
  items: TimetableConstraintUpdateItem[];
}

export interface TimetableVersionFilterParams {
  classId?: number;
  teacherId?: number;
  roomId?: number;
}

export interface MyTimetableParams {
  termId?: number;
  studentId?: number;
}

export interface TimetableWorkflowPayload {
  version: number;
}
