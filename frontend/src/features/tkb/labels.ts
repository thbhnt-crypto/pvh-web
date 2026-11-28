import type {
  LessonKind,
  RoomType,
  TimetableSession,
  TimetableVersionStatus,
  ViolationSeverity,
} from './types';

/**
 * Bảng nhãn & màu sắc tiếng Việt chuẩn cho phân hệ Thời khóa biểu.
 */

export const TIMETABLE_DAYS = [1, 2, 3, 4, 5, 6] as const;

export const TIMETABLE_PERIOD_NUMBERS = [1, 2, 3, 4, 5] as const;

export const TIMETABLE_SESSION_LABELS: Record<TimetableSession, string> = {
  MORNING: 'Buổi sáng',
  AFTERNOON: 'Buổi chiều',
};

export const TIMETABLE_SESSION_COLORS: Record<TimetableSession, string> = {
  MORNING: 'gold',
  AFTERNOON: 'geekblue',
};

export const DAY_OF_WEEK_LABELS: Record<number, string> = {
  1: 'Thứ Hai',
  2: 'Thứ Ba',
  3: 'Thứ Tư',
  4: 'Thứ Năm',
  5: 'Thứ Sáu',
  6: 'Thứ Bảy',
};

export const DAY_OF_WEEK_SHORT_LABELS: Record<number, string> = {
  1: 'T2',
  2: 'T3',
  3: 'T4',
  4: 'T5',
  5: 'T6',
  6: 'T7',
};

export const ROOM_TYPE_LABELS: Record<RoomType, string> = {
  CLASSROOM: 'Phòng học lớp',
  LAB: 'Phòng thực hành / Lab',
  GYM: 'Nhà đa năng / Sân bãi',
  LIBRARY: 'Thư viện',
};

export const ROOM_TYPE_COLORS: Record<RoomType, string> = {
  CLASSROOM: 'blue',
  LAB: 'purple',
  GYM: 'green',
  LIBRARY: 'cyan',
};

export const LESSON_KIND_LABELS: Record<LessonKind, string> = {
  LESSON: 'Tiết học',
  SALUTE: 'Chào cờ đầu tuần',
  HOMEROOM: 'Sinh hoạt lớp',
};

export const LESSON_KIND_COLORS: Record<LessonKind, string> = {
  LESSON: 'blue',
  SALUTE: 'red',
  HOMEROOM: 'gold',
};

export const TIMETABLE_VERSION_STATUS_LABELS: Record<TimetableVersionStatus, string> = {
  DRAFT: 'Bản nháp',
  SUBMITTED: 'Chờ BGH duyệt',
  APPROVED: 'Đã phê duyệt',
  PUBLISHED: 'Đang áp dụng (Đã công bố)',
  ARCHIVED: 'Lưu trữ',
};

export const TIMETABLE_STATUS_LABELS = TIMETABLE_VERSION_STATUS_LABELS;

export const TIMETABLE_VERSION_STATUS_COLORS: Record<TimetableVersionStatus, string> = {
  DRAFT: 'default',
  SUBMITTED: 'processing',
  APPROVED: 'cyan',
  PUBLISHED: 'success',
  ARCHIVED: 'warning',
};

export const TIMETABLE_STATUS_COLORS = TIMETABLE_VERSION_STATUS_COLORS;

export const VIOLATION_SEVERITY_LABELS: Record<ViolationSeverity, string> = {
  HARD: 'Vi phạm cứng',
  SOFT: 'Ràng buộc mềm',
};

export const VIOLATION_SEVERITY_COLORS: Record<ViolationSeverity, string> = {
  HARD: 'error',
  SOFT: 'warning',
};

export const CONSTRAINT_KEY_LABELS: Record<string, string> = {
  TEACHER_GAP: 'Giáo viên trống tiết giữa buổi',
  SPREAD_SUBJECT: 'Môn ít tiết xếp trùng ngày',
  SPLIT_TWO: 'Môn ít tiết xếp trùng ngày',
  PREFER_DOUBLE: 'Ưu tiên tiết đôi Văn / Toán',
  DOUBLE_PERIOD: 'Ưu tiên tiết đôi Văn / Toán',
  DAILY_BALANCE: 'Cân bằng số tiết mỗi ngày',
  BALANCE_DAYS: 'Cân bằng số tiết mỗi ngày',
  MAX_CONSECUTIVE_TEACHER: 'Giới hạn số tiết dạy liên tiếp của giáo viên',
  TEACHER_MAX_PER_DAY: 'Giáo viên vượt số tiết tối đa mỗi ngày / mỗi buổi',
  HEAVY_SUBJECT_MORNING: 'Ưu tiên môn tự nhiên / chính khóa đầu buổi',
  CLASS_OVERLAP: 'Trùng lịch học của lớp',
  TEACHER_OVERLAP: 'Trùng lịch giảng dạy của giáo viên',
  TEACHER_UNAVAILABLE: 'Giáo viên bận trong khung giờ này',
  TEACHER_OVERLAP_OR_BUSY: 'Trùng lịch dạy hoặc giờ bận của giáo viên',
  ROOM_OVERLAP: 'Trùng lịch sử dụng phòng học',
  ROOM_TYPE_OR_CAPACITY: 'Sai loại phòng hoặc vượt sức chứa',
  ROOM_REQUIRED: 'Thiếu phòng chuyên dụng theo yêu cầu',
  CLASS_SESSION: 'Sai buổi học của lớp',
  FIXED_PERIOD: 'Xung đột tiết cố định (Chào cờ / Sinh hoạt lớp)',
  SALUTE: 'Thiếu tiết Chào cờ đầu tuần',
  HOMEROOM: 'Thiếu tiết Sinh hoạt lớp cuối tuần',
  WEEKLY_PERIODS: 'Chưa xếp đủ số tiết/tuần theo CT 2018',
  REQUIREMENT: 'Không khớp phân công chuyên môn',
  LOCKED_CLASS_OVERLAP: 'Tiết khóa trùng lịch lớp',
  LOCKED_TEACHER_OVERLAP_OR_BUSY: 'Tiết khóa đụng lịch bận hoặc trùng lịch giáo viên',
  LOCKED_ROOM_OVERLAP: 'Tiết khóa trùng phòng học',
  LOCKED_ROOM_TYPE_OR_CAPACITY: 'Tiết khóa sai loại phòng hoặc sức chứa',
  LOCKED_CLASS_SESSION: 'Tiết khóa sai buổi học của lớp',
  LOCKED_FIXED_PERIOD: 'Tiết khóa đụng vị trí tiết cố định',
  LOCKED_REQUIREMENT: 'Tiết khóa không còn khớp phân công giảng dạy',
};

export const CONSTRAINT_DESCRIPTIONS: Record<string, string> = {
  TEACHER_GAP: 'Hạn chế tối đa các tiết trống xen kẽ giữa ca dạy của giáo viên trong cùng một buổi.',
  SPREAD_SUBJECT: 'Tránh xếp 2 tiết của môn có thời lượng 2 tiết/tuần vào cùng một ngày.',
  SPLIT_TWO: 'Tránh xếp 2 tiết của môn có thời lượng 2 tiết/tuần vào cùng một ngày.',
  PREFER_DOUBLE: 'Ưu tiên xếp 2 tiết liền kề trong cùng buổi đối với Toán, Ngữ văn hoặc môn thực hành.',
  DOUBLE_PERIOD: 'Ưu tiên xếp 2 tiết liền kề trong cùng buổi đối với Toán, Ngữ văn hoặc môn thực hành.',
  DAILY_BALANCE: 'Phân bổ đều số tiết học giữa các ngày Thứ Hai đến Thứ Bảy của từng lớp.',
  BALANCE_DAYS: 'Phân bổ đều số tiết học giữa các ngày Thứ Hai đến Thứ Bảy của từng lớp.',
};

export const SUBJECT_LABELS: Record<string, string> = {
  TOAN: 'Toán',
  VAN: 'Ngữ văn',
  ANH: 'Tiếng Anh',
  LY: 'Vật lí',
  HOA: 'Hóa học',
  SINH: 'Sinh học',
  SU: 'Lịch sử',
  DIA: 'Địa lí',
  GDCD: 'GDKT & Pháp luật',
  TIN_HOC: 'Tin học',
  CONG_NGHE: 'Công nghệ',
  THE_DUC: 'Giáo dục thể chất',
  QPAN: 'GDQP - An ninh',
  HDTN_HN: 'HĐTN - Hướng nghiệp',
  GD_DIA_PHUONG: 'GD Địa phương',
  CHUYEN_DE: 'Chuyên đề học tập',
  AM_NHAC: 'Âm nhạc',
  MI_THUAT: 'Mĩ thuật',
};

export const SUBJECT_COLORS: Record<string, string> = {
  TOAN: 'blue',
  VAN: 'volcano',
  ANH: 'geekblue',
  LY: 'purple',
  HOA: 'magenta',
  SINH: 'green',
  SU: 'gold',
  DIA: 'orange',
  GDCD: 'cyan',
  TIN_HOC: 'lime',
  CONG_NGHE: 'processing',
  THE_DUC: 'success',
  QPAN: 'red',
  HDTN_HN: 'gold',
  GD_DIA_PHUONG: 'default',
  CHUYEN_DE: 'blue',
};

function lookupCodeLabel(
  map: Record<string, string>,
  code: string | null | undefined,
  fallback = '—'
): string {
  if (!code) return fallback;
  const normalized = code.trim().toUpperCase();
  return map[normalized] ?? map[code] ?? code;
}

export function getSessionLabel(session: TimetableSession | string | null | undefined): string {
  return lookupCodeLabel(TIMETABLE_SESSION_LABELS, session);
}

export function getSessionColor(session: TimetableSession | string | null | undefined): string {
  if (!session) return 'default';
  const normalized = session.trim().toUpperCase() as TimetableSession;
  return TIMETABLE_SESSION_COLORS[normalized] ?? 'default';
}

export function getDayOfWeekLabel(dayOfWeek: number | null | undefined): string {
  if (dayOfWeek == null) return '—';
  return DAY_OF_WEEK_LABELS[dayOfWeek] ?? `Thứ ${dayOfWeek + 1}`;
}

export function getDayOfWeekShortLabel(dayOfWeek: number | null | undefined): string {
  if (dayOfWeek == null) return '—';
  return DAY_OF_WEEK_SHORT_LABELS[dayOfWeek] ?? `T${dayOfWeek + 1}`;
}

export function getRoomTypeLabel(roomType: RoomType | string | null | undefined): string {
  if (!roomType) return 'Phòng mặc định của lớp';
  return lookupCodeLabel(ROOM_TYPE_LABELS, roomType);
}

export function getRoomTypeColor(roomType: RoomType | string | null | undefined): string {
  if (!roomType) return 'default';
  const normalized = roomType.trim().toUpperCase() as RoomType;
  return ROOM_TYPE_COLORS[normalized] ?? 'default';
}

export function getLessonKindLabel(kind: LessonKind | string | null | undefined): string {
  return lookupCodeLabel(LESSON_KIND_LABELS, kind);
}

export function getLessonKindColor(kind: LessonKind | string | null | undefined): string {
  if (!kind) return 'default';
  const normalized = kind.trim().toUpperCase() as LessonKind;
  return LESSON_KIND_COLORS[normalized] ?? 'default';
}

export function getTimetableStatusLabel(
  status: TimetableVersionStatus | string | null | undefined
): string {
  return lookupCodeLabel(TIMETABLE_VERSION_STATUS_LABELS, status);
}

export function getTimetableStatusColor(
  status: TimetableVersionStatus | string | null | undefined
): string {
  if (!status) return 'default';
  const normalized = status.trim().toUpperCase() as TimetableVersionStatus;
  return TIMETABLE_VERSION_STATUS_COLORS[normalized] ?? 'default';
}

export function getViolationSeverityLabel(
  severity: ViolationSeverity | string | null | undefined
): string {
  return lookupCodeLabel(VIOLATION_SEVERITY_LABELS, severity);
}

export function getViolationSeverityColor(
  severity: ViolationSeverity | string | null | undefined
): string {
  if (!severity) return 'default';
  const normalized = severity.trim().toUpperCase() as ViolationSeverity;
  return VIOLATION_SEVERITY_COLORS[normalized] ?? 'default';
}

export function getConstraintLabel(key: string | null | undefined): string {
  return lookupCodeLabel(CONSTRAINT_KEY_LABELS, key);
}

export function getConstraintDescription(key: string | null | undefined): string {
  if (!key) return '';
  const normalized = key.trim().toUpperCase();
  return CONSTRAINT_DESCRIPTIONS[normalized] ?? CONSTRAINT_DESCRIPTIONS[key] ?? '';
}

export function getSubjectLabel(subjectId: string | null | undefined): string {
  return lookupCodeLabel(SUBJECT_LABELS, subjectId);
}

export function getSubjectColor(subjectId: string | null | undefined): string {
  if (!subjectId) return 'default';
  const normalized = subjectId.trim().toUpperCase();
  return SUBJECT_COLORS[normalized] ?? 'blue';
}

/**
 * Định dạng chuỗi thời gian ISO sang `DD/MM/YYYY HH:mm` thuần chuỗi (không gọi new Date()).
 */
export function formatTimetableDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2}))?/.exec(value.trim());
  if (!match) return value;
  const [, yyyy, mm, dd, hh, min] = match;
  return hh && min ? `${dd}/${mm}/${yyyy} ${hh}:${min}` : `${dd}/${mm}/${yyyy}`;
}
