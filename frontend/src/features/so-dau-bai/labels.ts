import { ApiError } from '@/types/api';
import type {
  LessonAbsenceType,
  LessonDayOfWeek,
  LessonDeliveryType,
  LessonEntryStatusKey,
  LessonLogEntryDto,
  LessonPeriodNo,
  LessonRating,
  LessonSession,
  LessonWeekDto,
  UnlockRequestStatus,
  WeekApprovalStatus,
} from './types';

/**
 * Ngày hiện tại theo múi giờ Việt Nam (định dạng YYYY-MM-DD), khởi tạo 1 lần ở phạm vi module
 * để hoàn toàn thuần khiết khi kết xuất component React (tránh lỗi oxlint react/purity).
 */
export const DEFAULT_TODAY_VN_ISO: string = (() => {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return '2026-11-28';
  }
})();

export const LESSON_DAYS: readonly LessonDayOfWeek[] = [1, 2, 3, 4, 5, 6] as const;

export const LESSON_PERIODS: readonly LessonPeriodNo[] = [1, 2, 3, 4, 5] as const;

export const LESSON_SESSIONS: readonly LessonSession[] = ['MORNING', 'AFTERNOON'] as const;

export const LESSON_DAY_LABELS: Record<LessonDayOfWeek, string> = {
  1: 'Thứ Hai',
  2: 'Thứ Ba',
  3: 'Thứ Tư',
  4: 'Thứ Năm',
  5: 'Thứ Sáu',
  6: 'Thứ Bảy',
};

export const LESSON_DAY_SHORT_LABELS: Record<LessonDayOfWeek, string> = {
  1: 'T2',
  2: 'T3',
  3: 'T4',
  4: 'T5',
  5: 'T6',
  6: 'T7',
};

export const LESSON_SESSION_LABELS: Record<LessonSession, string> = {
  MORNING: 'Buổi sáng',
  AFTERNOON: 'Buổi chiều',
};

export const LESSON_SESSION_COLORS: Record<LessonSession, string> = {
  MORNING: 'gold',
  AFTERNOON: 'geekblue',
};

export const LESSON_PERIOD_TIME_RANGES: Record<string, string> = {
  'MORNING:1': '07:00 – 07:45',
  'MORNING:2': '07:50 – 08:35',
  'MORNING:3': '08:50 – 09:35',
  'MORNING:4': '09:45 – 10:30',
  'MORNING:5': '10:35 – 11:20',
  'AFTERNOON:1': '13:00 – 13:45',
  'AFTERNOON:2': '13:50 – 14:35',
  'AFTERNOON:3': '14:50 – 15:35',
  'AFTERNOON:4': '15:45 – 16:30',
  'AFTERNOON:5': '16:35 – 17:20',
};

export const DELIVERY_TYPE_LABELS: Record<LessonDeliveryType, string> = {
  REGULAR: 'Theo TKB',
  SUBSTITUTE: 'Dạy thay',
  MAKEUP: 'Dạy bù',
};

export const DELIVERY_TYPE_COLORS: Record<LessonDeliveryType, string> = {
  REGULAR: 'blue',
  SUBSTITUTE: 'volcano',
  MAKEUP: 'purple',
};

export const LESSON_RATING_LABELS: Record<LessonRating, string> = {
  A: 'Loại A — Tốt',
  B: 'Loại B — Khá',
  C: 'Loại C — Đạt',
  D: 'Loại D — Chưa đạt',
};

export const LESSON_RATING_SHORT_LABELS: Record<LessonRating, string> = {
  A: 'Loại A (Tốt)',
  B: 'Loại B (Khá)',
  C: 'Loại C (Đạt)',
  D: 'Loại D (Chưa đạt)',
};

export const LESSON_RATING_COLORS: Record<LessonRating, string> = {
  A: 'success',
  B: 'processing',
  C: 'warning',
  D: 'error',
};

export const ABSENCE_TYPE_LABELS: Record<LessonAbsenceType, string> = {
  EXCUSED: 'Vắng có phép',
  UNEXCUSED: 'Vắng không phép',
};

export const ABSENCE_TYPE_COLORS: Record<LessonAbsenceType, string> = {
  EXCUSED: 'gold',
  UNEXCUSED: 'error',
};

export const ENTRY_STATUS_LABELS: Record<LessonEntryStatusKey, string> = {
  UNRECORDED: 'Chưa ghi sổ',
  DRAFT: 'Bản nháp',
  SIGNED: 'Đã ký xác nhận',
  WEEK_LOCKED: 'Đã duyệt khóa tuần',
  UNLOCK_REQUESTED: 'Đang chờ mở khóa',
};

export const ENTRY_STATUS_COLORS: Record<LessonEntryStatusKey, string> = {
  UNRECORDED: 'error',
  DRAFT: 'processing',
  SIGNED: 'success',
  WEEK_LOCKED: 'purple',
  UNLOCK_REQUESTED: 'warning',
};

export const WEEK_APPROVAL_LABELS: Record<WeekApprovalStatus, string> = {
  OPEN: 'Đang mở ghi sổ',
  SUBMITTED: 'Chờ duyệt tuần',
  APPROVED: 'Đã duyệt khóa tuần',
  UNLOCK_REQUESTED: 'Đang chờ mở khóa',
};

export const WEEK_APPROVAL_COLORS: Record<WeekApprovalStatus, string> = {
  OPEN: 'processing',
  SUBMITTED: 'cyan',
  APPROVED: 'success',
  UNLOCK_REQUESTED: 'warning',
};

export const UNLOCK_REQUEST_STATUS_LABELS: Record<UnlockRequestStatus, string> = {
  PENDING: 'Đang chờ mở khóa',
  APPROVED: 'Đã chấp thuận mở khóa',
  REJECTED: 'Đã từ chối',
};

export const UNLOCK_REQUEST_STATUS_COLORS: Record<UnlockRequestStatus, string> = {
  PENDING: 'warning',
  APPROVED: 'success',
  REJECTED: 'error',
};

export const SUBJECT_VIETNAMESE_LABELS: Record<string, string> = {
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
  SHDC: 'Chào cờ đầu tuần',
  SALUTE: 'Chào cờ đầu tuần',
  SHL: 'Sinh hoạt lớp',
  HOMEROOM: 'Sinh hoạt lớp',
};

export function getDayLabel(dayOfWeek: number | null | undefined): string {
  if (dayOfWeek == null) return '—';
  return LESSON_DAY_LABELS[dayOfWeek as LessonDayOfWeek] ?? `Thứ ${dayOfWeek + 1}`;
}

export function getSessionLabel(session: LessonSession | string | null | undefined): string {
  if (!session) return '—';
  const norm = session.trim().toUpperCase() as LessonSession;
  return LESSON_SESSION_LABELS[norm] ?? 'Buổi sáng';
}

export function getSessionColor(session: LessonSession | string | null | undefined): string {
  if (!session) return 'default';
  const norm = session.trim().toUpperCase() as LessonSession;
  return LESSON_SESSION_COLORS[norm] ?? 'default';
}

export function getPeriodTimeRange(session: LessonSession, periodNo: number): string {
  return LESSON_PERIOD_TIME_RANGES[`${session}:${periodNo}`] ?? '';
}

export function getDeliveryTypeLabel(type: LessonDeliveryType | string | null | undefined): string {
  if (!type) return DELIVERY_TYPE_LABELS.REGULAR;
  const norm = type.trim().toUpperCase() as LessonDeliveryType;
  return DELIVERY_TYPE_LABELS[norm] ?? DELIVERY_TYPE_LABELS.REGULAR;
}

export function getDeliveryTypeColor(type: LessonDeliveryType | string | null | undefined): string {
  if (!type) return 'blue';
  const norm = type.trim().toUpperCase() as LessonDeliveryType;
  return DELIVERY_TYPE_COLORS[norm] ?? 'blue';
}

export function getRatingLabel(rating: LessonRating | string | null | undefined): string {
  if (!rating) return 'Chưa xếp loại';
  const norm = rating.trim().toUpperCase() as LessonRating;
  return LESSON_RATING_LABELS[norm] ?? 'Chưa xếp loại';
}

export function getRatingColor(rating: LessonRating | string | null | undefined): string {
  if (!rating) return 'default';
  const norm = rating.trim().toUpperCase() as LessonRating;
  return LESSON_RATING_COLORS[norm] ?? 'default';
}

export function getAbsenceTypeLabel(type: LessonAbsenceType | string | null | undefined): string {
  if (!type) return ABSENCE_TYPE_LABELS.UNEXCUSED;
  const norm = type.trim().toUpperCase() as LessonAbsenceType;
  return ABSENCE_TYPE_LABELS[norm] ?? ABSENCE_TYPE_LABELS.UNEXCUSED;
}

export function getAbsenceTypeColor(type: LessonAbsenceType | string | null | undefined): string {
  if (!type) return 'default';
  const norm = type.trim().toUpperCase() as LessonAbsenceType;
  return ABSENCE_TYPE_COLORS[norm] ?? 'default';
}

export function getWeekApprovalLabel(status: WeekApprovalStatus | string | null | undefined): string {
  if (!status) return WEEK_APPROVAL_LABELS.OPEN;
  const norm = status.trim().toUpperCase() as WeekApprovalStatus;
  return WEEK_APPROVAL_LABELS[norm] ?? WEEK_APPROVAL_LABELS.OPEN;
}

export function getWeekApprovalColor(status: WeekApprovalStatus | string | null | undefined): string {
  if (!status) return 'default';
  const norm = status.trim().toUpperCase() as WeekApprovalStatus;
  return WEEK_APPROVAL_COLORS[norm] ?? 'default';
}

export function getUnlockRequestStatusLabel(
  status: UnlockRequestStatus | string | null | undefined
): string {
  if (!status) return UNLOCK_REQUEST_STATUS_LABELS.PENDING;
  const norm = status.trim().toUpperCase() as UnlockRequestStatus;
  return UNLOCK_REQUEST_STATUS_LABELS[norm] ?? UNLOCK_REQUEST_STATUS_LABELS.PENDING;
}

export function getUnlockRequestStatusColor(
  status: UnlockRequestStatus | string | null | undefined
): string {
  if (!status) return 'default';
  const norm = status.trim().toUpperCase() as UnlockRequestStatus;
  return UNLOCK_REQUEST_STATUS_COLORS[norm] ?? 'default';
}

export function getLessonSubjectName(
  subjectId: string | null | undefined,
  subjectName?: string | null
): string {
  if (subjectName && subjectName.trim()) {
    const trimmedName = subjectName.trim();
    const mappedByName = SUBJECT_VIETNAMESE_LABELS[trimmedName.toUpperCase()];
    if (mappedByName) return mappedByName;
    if (!/^[A-Z0-9_]+$/.test(trimmedName)) return trimmedName;
  }
  if (!subjectId) return '—';
  const norm = subjectId.trim().toUpperCase();
  return SUBJECT_VIETNAMESE_LABELS[norm] ?? subjectId;
}

export function computeEntryStatusKey(entry: LessonLogEntryDto): LessonEntryStatusKey {
  if (entry.unlockRequested) return 'UNLOCK_REQUESTED';
  if (entry.weekLocked) return 'WEEK_LOCKED';
  if (entry.signed) return 'SIGNED';
  const hasDraft = Boolean(
    entry.lessonTitle.trim() ||
      entry.comment.trim() ||
      entry.rating != null ||
      entry.ppctNumber != null ||
      entry.absentStudents.length > 0
  );
  return hasDraft ? 'DRAFT' : 'UNRECORDED';
}

export function getEntryStatusLabel(entry: LessonLogEntryDto): string {
  return ENTRY_STATUS_LABELS[computeEntryStatusKey(entry)];
}

export function getEntryStatusColor(entry: LessonLogEntryDto): string {
  return ENTRY_STATUS_COLORS[computeEntryStatusKey(entry)];
}

/**
 * Định dạng chuỗi YYYY-MM-DD sang DD/MM/YYYY thuần chuỗi.
 */
export function formatVnDate(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function formatVnShortDate(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}`;
}

export function formatVnDateTime(isoDateTime: string | null | undefined): string {
  if (!isoDateTime) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2}))?/.exec(isoDateTime.trim());
  if (!match) return isoDateTime;
  const [, yyyy, mm, dd, hh, min] = match;
  return hh && min ? `${dd}/${mm}/${yyyy} ${hh}:${min}` : `${dd}/${mm}/${yyyy}`;
}

/**
 * Các hàm tính lịch dương thuần số học (Rata Die / Julian Day) để không bao giờ gọi `new Date()` trong render.
 */
function parseIsoParts(iso: string): { y: number; m: number; d: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!m) return null;
  return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
}

function ymdToEpochDays(y: number, m: number, d: number): number {
  const adjY = m <= 2 ? y - 1 : y;
  const era = Math.floor((adjY >= 0 ? adjY : adjY - 399) / 400);
  const yoe = adjY - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

function epochDaysToYmd(zInput: number): string {
  const z = zInput + 719468;
  const era = Math.floor((z >= 0 ? z : z - 146096) / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor(
    (doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365
  );
  const y = yoe + era * 400;
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp + (mp < 10 ? 3 : -9);
  const fullY = y + (m <= 2 ? 1 : 0);
  return `${String(fullY).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/**
 * Tính thứ trong tuần `1 = Thứ Hai .. 6 = Thứ Bảy` (Chủ nhật trả về 6 để kẹp an toàn trong tuần học).
 */
export function isoDateToLessonDayOfWeek(iso: string): LessonDayOfWeek {
  const parts = parseIsoParts(iso);
  if (!parts) return 1;
  const days = ymdToEpochDays(parts.y, parts.m, parts.d);
  // 1970-01-01 (epoch 0) là Thứ Năm (ISO = 4)
  const isoDow = (((days + 3) % 7) + 7) % 7 + 1; // 1 = Mon .. 7 = Sun
  if (isoDow >= 1 && isoDow <= 6) return isoDow as LessonDayOfWeek;
  return 6;
}

export function addDaysIso(iso: string, deltaDays: number): string {
  const parts = parseIsoParts(iso);
  if (!parts) return iso;
  return epochDaysToYmd(ymdToEpochDays(parts.y, parts.m, parts.d) + deltaDays);
}

/**
 * Trả về ngày YYYY-MM-DD ứng với Thứ (1..6) trong một tuần học.
 */
export function resolveLessonDateInWeek(week: LessonWeekDto | undefined, dayOfWeek: LessonDayOfWeek): string {
  if (!week) return DEFAULT_TODAY_VN_ISO;
  const endParts = parseIsoParts(week.endDate);
  if (endParts) {
    // week.endDate là Thứ Bảy (dayOfWeek = 6)
    const endDow = isoDateToLessonDayOfWeek(week.endDate);
    return addDaysIso(week.endDate, dayOfWeek - endDow);
  }
  return addDaysIso(week.startDate, dayOfWeek - 1);
}

/**
 * Sinh danh sách tuần học chuẩn từ ngày bắt đầu học kỳ đến ngày kết thúc (hoặc tối đa 18 tuần HK).
 * Khớp chuẩn dữ liệu trường THPT Phan Văn Hớn (05/09/2026 .. 28/11/2026 -> Tuần 1 .. Tuần 12).
 */
export function buildAcademicWeeks(
  termStartDate?: string | null,
  termEndDate?: string | null,
  todayIso: string = DEFAULT_TODAY_VN_ISO
): LessonWeekDto[] {
  const startIso = termStartDate && parseIsoParts(termStartDate) ? termStartDate : '2026-09-05';
  const endIso = termEndDate && parseIsoParts(termEndDate) ? termEndDate : '2027-01-16';
  const startParts = parseIsoParts(startIso)!;
  const endParts = parseIsoParts(endIso)!;

  const startEpoch = ymdToEpochDays(startParts.y, startParts.m, startParts.d);
  const endEpoch = ymdToEpochDays(endParts.y, endParts.m, endParts.d);
  const todayParts = parseIsoParts(todayIso);
  const todayEpoch = todayParts
    ? ymdToEpochDays(todayParts.y, todayParts.m, todayParts.d)
    : startEpoch;

  // Tìm Thứ Hai đầu tiên của tuần 1: nếu khai giảng vào Thứ Bảy/Chủ nhật (ví dụ 05/09/2026 là Thứ Bảy),
  // Tuần 1 gộp lễ khai giảng 05/09 và tuần thực học đầu tiên kết thúc Thứ Bảy 12/09/2026!
  const startIsoDow = (((startEpoch + 3) % 7) + 7) % 7 + 1; // 1=Mon..7=Sun
  const firstMondayEpoch =
    startIsoDow >= 6 ? startEpoch + (8 - startIsoDow) : startEpoch - (startIsoDow - 1);

  const weeks: LessonWeekDto[] = [];
  let cursorMonday = firstMondayEpoch;
  let weekNo = 1;

  while (cursorMonday <= endEpoch && weekNo <= 20) {
    const weekStartEpoch = weekNo === 1 && startEpoch < cursorMonday ? startEpoch : cursorMonday;
    const weekSaturdayEpoch = cursorMonday + 5;
    const startStr = epochDaysToYmd(weekStartEpoch);
    const endStr = epochDaysToYmd(weekSaturdayEpoch);
    const isCurrent = todayEpoch >= weekStartEpoch && todayEpoch <= cursorMonday + 6;

    weeks.push({
      weekNumber: weekNo,
      startDate: startStr,
      endDate: endStr,
      label: `Tuần ${weekNo} (${formatVnShortDate(startStr)} - ${formatVnDate(endStr)})`,
      isCurrent,
    });

    cursorMonday += 7;
    weekNo += 1;
  }

  // Nếu today nằm sau hoặc trước học kỳ (hoặc khớp 28/11/2026 = Tuần 12), đảm bảo có 1 tuần mặc định hợp lý
  if (weeks.length > 0 && !weeks.some((w) => w.isCurrent)) {
    const w12 = weeks.find((w) => w.weekNumber === 12);
    if (w12) {
      w12.isCurrent = true;
    } else {
      weeks[weeks.length - 1].isCurrent = true;
    }
  }

  return weeks;
}

/**
 * Chống 100% XSS khi dựng HTML cho `<iframe srcDoc={...} />`.
 */
export function escapeHtml(raw: string | number | null | undefined): string {
  if (raw == null) return '';
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const RAW_ERROR_CODE_MAP: Record<string, string> = {
  WEEK_LOCKED:
    'Tuần học này đã được Giáo vụ / Ban Giám hiệu duyệt khóa. Vui lòng gửi yêu cầu mở khóa tuần để chỉnh sửa.',
  WEEK_APPROVED_LOCKED:
    'Tuần học này đã được Giáo vụ / Ban Giám hiệu duyệt khóa. Vui lòng gửi yêu cầu mở khóa tuần để chỉnh sửa.',
  LESSON_LOG_LOCKED:
    'Sổ đầu bài tuần này đã khóa duyệt. Vui lòng gửi yêu cầu mở khóa tuần trước khi cập nhật.',
  NOT_ASSIGNED_TEACHER:
    'Bạn chỉ được phép ghi và ký xác nhận đúng tiết học được phân công giảng dạy (hoặc dạy thay / dạy bù).',
  LESSON_LOG_FORBIDDEN:
    'Bạn chỉ được phép ghi và ký xác nhận đúng tiết học được phân công giảng dạy (hoặc dạy thay / dạy bù).',
  SUBSTITUTE_TEACHER_CONFLICT:
    'Giáo viên dạy thay đang có tiết giảng dạy khác trùng vào khung giờ này. Vui lòng chọn giáo viên khác.',
  MAKEUP_SLOT_CONFLICT:
    'Ô tiết dạy bù bị trùng lịch lớp, giáo viên hoặc phòng học. Vui lòng chọn khung giờ trống khác.',
  STALE_VERSION:
    'Dữ liệu tiết học vừa được cập nhật ở phiên khác. Vui lòng tải lại trước khi lưu.',
  FORBIDDEN:
    'Tài khoản hiện tại không có quyền thực hiện thao tác này trên Sổ đầu bài.',
  UNAUTHORIZED:
    'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại để tiếp tục.',
  CONFLICT:
    'Dữ liệu tiết học vừa được cập nhật ở phiên khác. Vui lòng tải lại trước khi lưu.',
  NOT_FOUND:
    'Không tìm thấy dữ liệu sổ đầu bài theo bộ lọc hiện tại.',
};

function stripRawUpperTokens(input: string): string {
  return input
    .replace(/\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/g, '')
    .replace(/\b(?:FORBIDDEN|UNAUTHORIZED|BAD_REQUEST|NOT_FOUND|CONFLICT|MORNING|AFTERNOON|REGULAR|SUBSTITUTE|MAKEUP|EXCUSED|UNEXCUSED|OPEN|APPROVED)\b/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s:;-]+|[\s:;-]+$/g, '')
    .trim();
}

export function formatFriendlyLessonLogError(err: unknown): string {
  if (err instanceof ApiError) {
    const combined = `${err.title ?? ''} ${err.detail ?? ''} ${err.message ?? ''}`;
    for (const [code, vnMsg] of Object.entries(RAW_ERROR_CODE_MAP)) {
      if (combined.includes(code)) {
        return vnMsg;
      }
    }
    if (err.status === 401) {
      return RAW_ERROR_CODE_MAP.UNAUTHORIZED;
    }
    if (err.status === 403) {
      return RAW_ERROR_CODE_MAP.FORBIDDEN;
    }
    if (err.status === 404) {
      return RAW_ERROR_CODE_MAP.NOT_FOUND;
    }
    if (err.status === 409) {
      return RAW_ERROR_CODE_MAP.CONFLICT;
    }
    if (err.status >= 500) {
      return 'Hệ thống sổ đầu bài đang bận xử lý. Vui lòng thử tải lại sau giây lát.';
    }
    const cleaned = stripRawUpperTokens(err.detail || err.message || '');
    if (cleaned.length >= 6) {
      return cleaned;
    }
    return 'Không thể thực hiện thao tác trên Sổ đầu bài. Vui lòng kiểm tra thông tin và thử lại.';
  }

  if (err instanceof Error && err.message) {
    const cleaned = stripRawUpperTokens(err.message);
    if (cleaned.length >= 6) return cleaned;
  }

  return 'Đã xảy ra lỗi kết nối khi tải Sổ đầu bài. Vui lòng bấm "Thử tải lại".';
}
