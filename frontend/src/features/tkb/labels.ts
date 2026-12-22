import type {
  LessonKind,
  RoomType,
  TimetableClassSession,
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

export const CLASS_SESSION_LABELS: Record<TimetableClassSession, string> = {
  BOTH: 'Cả ngày',
  MORNING: 'Buổi sáng',
  AFTERNOON: 'Buổi chiều',
};

export const CLASS_SESSION_COLORS: Record<TimetableClassSession, string> = {
  BOTH: 'green',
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
  TEACHER_GAP: 'Hạn chế giáo viên trống tiết giữa buổi',
  SPREAD_SUBJECT: 'Hạn chế một môn lặp lại trong ngày',
  SPLIT_TWO: 'Hạn chế một môn lặp lại trong ngày',
  PREFER_DOUBLE: 'Xếp 2 tiết liên tiếp cho các môn đã chọn',
  DOUBLE_PERIOD: 'Xếp 2 tiết liên tiếp cho các môn đã chọn',
  DAILY_BALANCE: 'Phân bổ đều số tiết giữa các ngày',
  BALANCE_DAYS: 'Phân bổ đều số tiết giữa các ngày',
  MAX_CONSECUTIVE_TEACHER: 'Hạn chế giáo viên dạy quá nhiều tiết liên tiếp',
  TEACHER_MAX_PER_DAY: 'Hạn chế giáo viên dạy quá nhiều tiết trong ngày',
  HEAVY_SUBJECT_MORNING: 'Ưu tiên môn chính khóa vào đầu buổi',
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
  TEACHER_GAP: 'Giảm tối đa tình trạng giáo viên phải chờ tiết trống giữa các tiết dạy trong cùng một buổi.',
  SPREAD_SUBJECT: 'Tránh xếp 2 tiết của môn có thời lượng 2 tiết/tuần vào cùng một ngày.',
  SPLIT_TWO: 'Tránh xếp 2 tiết của môn có thời lượng 2 tiết/tuần vào cùng một ngày.',
  PREFER_DOUBLE: 'Ưu tiên xếp 2 tiết liền kề trong cùng buổi đối với các môn có bật Tiết đôi (Toán, Ngữ văn...).',
  DOUBLE_PERIOD: 'Ưu tiên xếp 2 tiết liền kề trong cùng buổi đối với các môn có bật Tiết đôi (Toán, Ngữ văn...).',
  DAILY_BALANCE: 'Giữ số tiết mỗi ngày trong tuần của lớp cân đối, tránh ngày quá nặng hoặc quá nhẹ.',
  BALANCE_DAYS: 'Giữ số tiết mỗi ngày trong tuần của lớp cân đối, tránh ngày quá nặng hoặc quá nhẹ.',
  TEACHER_MAX_PER_DAY: 'Tránh xếp giáo viên dạy vượt quá 7 tiết mỗi ngày hoặc quá 5 tiết trong một buổi.',
  MAX_CONSECUTIVE_TEACHER: 'Tránh xếp giáo viên dạy quá nhiều tiết liên tiếp không nghỉ trong cùng buổi.',
};

export const SUBJECT_LABELS: Record<string, string> = {
  TOAN: 'Toán',
  VAN: 'Ngữ văn',
  NGU_VAN: 'Ngữ văn',
  ANH: 'Tiếng Anh',
  TIENG_ANH: 'Tiếng Anh',
  NGOAI_NGU: 'Ngoại ngữ',
  LY: 'Vật lí',
  VAT_LY: 'Vật lí',
  VAT_LI: 'Vật lí',
  HOA: 'Hóa học',
  HOA_HOC: 'Hóa học',
  SINH: 'Sinh học',
  SINH_HOC: 'Sinh học',
  SU: 'Lịch sử',
  LICH_SU: 'Lịch sử',
  DIA: 'Địa lí',
  DIA_LY: 'Địa lí',
  DIA_LI: 'Địa lí',
  GDCD: 'GDKT & Pháp luật',
  KTPL: 'GDKT & Pháp luật',
  GDKTPL: 'GDKT & Pháp luật',
  GDKT_PL: 'GDKT & Pháp luật',
  TIN: 'Tin học',
  TIN_HOC: 'Tin học',
  CONG_NGHE: 'Công nghệ',
  CN: 'Công nghệ',
  THE_DUC: 'Giáo dục thể chất',
  GDTC: 'Giáo dục thể chất',
  QPAN: 'GDQP - An ninh',
  GDQP: 'GDQP - An ninh',
  GDQP_AN: 'GDQP - An ninh',
  GDQPAN: 'GDQP - An ninh',
  AM_NHAC: 'Âm nhạc',
  MI_THUAT: 'Mĩ thuật',
  MY_THUAT: 'Mĩ thuật',
  HDTN: 'HĐTN - Hướng nghiệp',
  HDTN_HN: 'HĐTN - Hướng nghiệp',
  GD_DIA_PHUONG: 'GD Địa phương',
  GDDP: 'GD Địa phương',
  CHUYEN_DE: 'Chuyên đề học tập',
  SHDC: 'Sinh hoạt dưới cờ',
  SHL: 'Sinh hoạt lớp',
  VAN_PHONG: 'Văn phòng',
  GIAM_THI: 'Giám thị',
  BGH: 'Ban Giám hiệu',
  GIAO_VU: 'Giáo vụ',
  THU_VIEN: 'Thư viện',
  DOAN_TRUONG: 'Đoàn trường',
  TO_TOAN: 'Tổ Toán',
  TO_VAN: 'Tổ Ngữ văn',
  TO_NGOAI_NGU: 'Tổ Ngoại ngữ',
  TO_TIN_HOC: 'Tổ Tin học',
  TO_LY_CONG_NGHE: 'Tổ Vật lí – Công nghệ',
  TO_HOA_SINH: 'Tổ Hóa – Sinh',
  TO_SU_DIA_KTPL: 'Tổ Sử – Địa – GDKT&PL',
  TO_GDTC_GDQP: 'Tổ GDTC – GDQP-AN',
};

export const SUBJECT_COLORS: Record<string, string> = {
  TOAN: 'blue',
  VAN: 'volcano',
  NGU_VAN: 'volcano',
  ANH: 'geekblue',
  TIENG_ANH: 'geekblue',
  NGOAI_NGU: 'geekblue',
  LY: 'purple',
  VAT_LY: 'purple',
  VAT_LI: 'purple',
  HOA: 'magenta',
  HOA_HOC: 'magenta',
  SINH: 'green',
  SINH_HOC: 'green',
  SU: 'gold',
  LICH_SU: 'gold',
  DIA: 'orange',
  DIA_LY: 'orange',
  DIA_LI: 'orange',
  GDCD: 'cyan',
  KTPL: 'cyan',
  GDKTPL: 'cyan',
  GDKT_PL: 'cyan',
  TIN: 'lime',
  TIN_HOC: 'lime',
  CONG_NGHE: 'processing',
  CN: 'processing',
  THE_DUC: 'success',
  GDTC: 'success',
  QPAN: 'red',
  GDQP: 'red',
  GDQP_AN: 'red',
  GDQPAN: 'red',
  HDTN: 'gold',
  HDTN_HN: 'gold',
  GD_DIA_PHUONG: 'default',
  GDDP: 'default',
  CHUYEN_DE: 'blue',
  AM_NHAC: 'magenta',
  MI_THUAT: 'purple',
  MY_THUAT: 'purple',
  SHDC: 'red',
  SHL: 'gold',
  VAN_PHONG: 'default',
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

export function getClassSessionLabel(session: TimetableClassSession | string | null | undefined): string {
  return lookupCodeLabel(CLASS_SESSION_LABELS, session);
}

export function getClassSessionColor(session: TimetableClassSession | string | null | undefined): string {
  if (!session) return 'default';
  const normalized = session.trim().toUpperCase() as TimetableClassSession;
  return CLASS_SESSION_COLORS[normalized] ?? 'default';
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
  if (!subjectId) return '—';
  const trimmed = subjectId.trim();
  if (!trimmed) return '—';
  const direct = SUBJECT_LABELS[trimmed.toUpperCase()] ?? SUBJECT_LABELS[trimmed];
  if (direct) return direct;
  if (trimmed.includes(',') || trimmed.includes(';')) {
    const parts = trimmed
      .split(/\s*[,;]\s*/)
      .map((part) => part.trim())
      .filter(Boolean);
    if (parts.length > 1) {
      return parts
        .map((part) => SUBJECT_LABELS[part.toUpperCase()] ?? SUBJECT_LABELS[part] ?? part)
        .join(', ');
    }
  }
  return trimmed.replace(
    /\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/g,
    (token) => SUBJECT_LABELS[token] ?? token
  );
}

export function getSubjectColor(subjectId: string | null | undefined): string {
  if (!subjectId) return 'default';
  const normalized = subjectId.trim().toUpperCase();
  return SUBJECT_COLORS[normalized] ?? 'blue';
}

export interface SubjectCardPalette {
  bg: string;
  accent: string;
  title: string;
}

const SUBJECT_PALETTES_BY_TOKEN: Record<string, SubjectCardPalette> = {
  blue: { bg: '#EFF6FF', accent: '#3B82F6', title: '#1D4ED8' },
  geekblue: { bg: '#EEF2FF', accent: '#6366F1', title: '#4338CA' },
  cyan: { bg: '#F0F9FF', accent: '#0EA5E9', title: '#0369A1' },
  green: { bg: '#ECFDF5', accent: '#10B981', title: '#047857' },
  lime: { bg: '#F7FEE7', accent: '#65A30D', title: '#3F6212' },
  purple: { bg: '#F5F3FF', accent: '#8B5CF6', title: '#6D28D9' },
  magenta: { bg: '#FDF2F8', accent: '#EC4899', title: '#BE185D' },
  red: { bg: '#FEF2F2', accent: '#EF4444', title: '#B91C1C' },
  volcano: { bg: '#FFF7ED', accent: '#F97316', title: '#C2410C' },
  orange: { bg: '#FFF7ED', accent: '#F59E0B', title: '#B45309' },
  gold: { bg: '#FEFCE8', accent: '#EAB308', title: '#A16207' },
};

export function getSubjectCardPalette(
  subjectId: string | null | undefined,
  kind?: LessonKind | string | null
): SubjectCardPalette {
  if (kind === 'SALUTE') {
    return SUBJECT_PALETTES_BY_TOKEN.cyan;
  }
  if (kind === 'HOMEROOM') {
    return SUBJECT_PALETTES_BY_TOKEN.purple;
  }
  const token = getSubjectColor(subjectId);
  return SUBJECT_PALETTES_BY_TOKEN[token] ?? SUBJECT_PALETTES_BY_TOKEN.blue;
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
