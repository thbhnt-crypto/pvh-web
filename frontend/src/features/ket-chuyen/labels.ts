import type { RolloverRunEntry, RolloverTermInput } from './types';

/**
 * Bộ nhãn hiển thị tiếng Việt 100% cho phân hệ Kết chuyển năm học mới (M10-B).
 * Ưu tiên `statusLabel` từ backend (điều kiện duyệt số 8), đồng thời chặn tuyệt đối
 * mọi mã kỹ thuật thô (CONFIRMED, UNDONE, PROMOTED, RETAINED, GRADUATED...) lọt ra giao diện.
 */

export const ROLLOVER_RUN_STATUS_LABELS: Record<string, string> = {
  CONFIRMED: 'Đã kết chuyển chính thức',
  UNDONE: 'Đã hoàn tác trong ngày',
  COMPLETED: 'Đã kết chuyển chính thức',
  COMMITTED: 'Đã kết chuyển chính thức',
  ROLLED_BACK: 'Đã hoàn tác trong ngày',
};

export const ROLLOVER_RUN_STATUS_COLORS: Record<string, string> = {
  CONFIRMED: 'success',
  UNDONE: 'volcano',
  COMPLETED: 'success',
  COMMITTED: 'success',
  ROLLED_BACK: 'volcano',
};

export const BLOCKER_CODE_LABELS: Record<string, string> = {
  OPEN_GRADEBOOKS: 'Sổ điểm bộ môn chưa khóa',
  GRADEBOOKS_NOT_LOCKED: 'Sổ điểm bộ môn chưa khóa',
  GRADEBOOKS_LOCKED: 'Khóa toàn bộ sổ điểm bộ môn cả năm học',
  UNFINALIZED_SUMMARY: 'Tổng kết cuối năm học chưa hoàn tất',
  YEAR_SUMMARY_NOT_FINALIZED: 'Tổng kết cuối năm học chưa hoàn tất',
  YEAR_SUMMARY_FINALIZED: 'Hoàn tất tổng kết học lực và rèn luyện cuối năm',
  UNSIGNED_TRANSCRIPTS: 'Học bạ điện tử chưa ký duyệt đủ',
  TRANSCRIPTS_NOT_SIGNED: 'Học bạ điện tử chưa ký duyệt đủ',
  TRANSCRIPTS_SIGNED: 'Ký duyệt học bạ điện tử toàn trường',
  SUMMER_REEXAM_PENDING: 'Chưa hoàn tất kiểm tra lại và rèn luyện hè',
  SUMMER_REEXAM_RESOLVED: 'Hoàn tất xét duyệt kiểm tra lại và rèn luyện trong hè',
  TARGET_YEAR_EXISTS: 'Năm học đích đã tồn tại trong hệ thống',
  TARGET_YEAR_CONFLICT: 'Thông tin năm học đích trùng lặp hoặc chưa hợp lệ',
  SOURCE_YEAR_CLOSED: 'Năm học nguồn đã được kết chuyển trước đó',
  NO_SOURCE_ENROLLMENTS: 'Năm học nguồn chưa có dữ liệu ghi danh học sinh',
  CLASS_OVER_CAPACITY: 'Sĩ số lớp dự kiến vượt giới hạn quy định',
};

export const SUBJECT_COMBINATION_LABELS: Record<string, string> = {
  'DS-KHTN-1': 'Tổ hợp KHTN 1 (Vật lý – Hóa học – Sinh học)',
  'DS-KHTN-2': 'Tổ hợp KHTN 2 (Vật lý – Hóa học – Tin học)',
  'DS-KHXH-1': 'Tổ hợp KHXH 1 (Lịch sử – Địa lý – KT&PL)',
  'DS-KHXH-2': 'Tổ hợp KHXH 2 (Lịch sử – Địa lý – Tin học)',
  KHTN_1: 'Tổ hợp KHTN 1 (Vật lý – Hóa học – Sinh học)',
  KHTN_2: 'Tổ hợp KHTN 2 (Vật lý – Hóa học – Tin học)',
  KHXH_1: 'Tổ hợp KHXH 1 (Lịch sử – Địa lý – KT&PL)',
  KHXH_2: 'Tổ hợp KHXH 2 (Lịch sử – Địa lý – Tin học)',
  KHTN1: 'Tổ hợp KHTN 1 (Vật lý – Hóa học – Sinh học)',
  KHTN2: 'Tổ hợp KHTN 2 (Vật lý – Hóa học – Tin học)',
  KHXH1: 'Tổ hợp KHXH 1 (Lịch sử – Địa lý – KT&PL)',
  KHXH2: 'Tổ hợp KHXH 2 (Lịch sử – Địa lý – Tin học)',
};

export const EXECUTOR_ROLE_LABELS: Record<string, string> = {
  PRINCIPAL: 'Ban Giám hiệu',
  HIEU_TRUONG: 'Hiệu trưởng',
  PHO_HIEU_TRUONG: 'Phó Hiệu trưởng',
  GIAO_VU: 'Giáo vụ',
  principal: 'Ban Giám hiệu',
  hieu_truong: 'Hiệu trưởng',
  pho_hieu_truong: 'Phó Hiệu trưởng',
  giao_vu: 'Giáo vụ',
};

export function isRawTechnicalCode(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const trimmed = raw.trim();
  return /^[A-Z][A-Z0-9_]{2,}$/.test(trimmed);
}

function sanitizeTechnicalFallback(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '—';
  if (/^[A-Z0-9_]+$/.test(trimmed)) {
    return 'Trạng thái hệ thống đã ghi nhận';
  }
  return trimmed;
}

export function getRolloverRunStatusLabel(
  status: string | null | undefined,
  backendStatusLabel?: string | null
): string {
  if (
    backendStatusLabel &&
    backendStatusLabel.trim() !== '' &&
    !isRawTechnicalCode(backendStatusLabel)
  ) {
    return backendStatusLabel.trim();
  }
  if (!status) return '—';
  const upper = status.trim().toUpperCase();
  return ROLLOVER_RUN_STATUS_LABELS[upper] ?? sanitizeTechnicalFallback(status);
}

export function getRolloverRunStatusColor(status: string | null | undefined): string {
  if (!status) return 'default';
  return ROLLOVER_RUN_STATUS_COLORS[status.trim().toUpperCase()] ?? 'default';
}

export function getBlockerTitle(code: string | null | undefined): string {
  if (!code) return 'Điều kiện chặn kết chuyển';
  const upper = code.trim().toUpperCase();
  if (BLOCKER_CODE_LABELS[upper]) {
    return BLOCKER_CODE_LABELS[upper];
  }
  if (/^[A-Z0-9_]+$/.test(upper)) {
    return 'Hạng mục điều kiện cần hoàn tất';
  }
  return code.trim();
}

export function getSubjectCombinationLabel(
  code: string | null | undefined,
  explicitName?: string | null
): string {
  if (explicitName && explicitName.trim() && !/^[A-Z0-9_-]+$/.test(explicitName.trim())) {
    return explicitName.trim();
  }
  if (!code) return 'Giữ nguyên theo phân ban';
  const normalized = code.trim().toUpperCase();
  return SUBJECT_COMBINATION_LABELS[normalized] ?? code.trim();
}

export function getExecutorRoleLabel(role: string | null | undefined): string | null {
  if (!role) return null;
  const trimmed = role.trim();
  return EXECUTOR_ROLE_LABELS[trimmed] ?? EXECUTOR_ROLE_LABELS[trimmed.toUpperCase()] ?? null;
}

/**
 * Định dạng chuỗi ngày ISO YYYY-MM-DD sang DD/MM/YYYY thuần chuỗi.
 */
export function formatRolloverDate(value: string | null | undefined): string {
  if (!value) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!match) return value;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

/**
 * Định dạng chuỗi thời điểm ISO YYYY-MM-DDTHH:mm... sang DD/MM/YYYY HH:mm theo giờ địa phương/chuỗi ISO.
 */
export function formatRolloverDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const trimmed = value.trim();
  const parsedMs = Date.parse(trimmed);
  if (Number.isFinite(parsedMs) && /[Zz]|[+-]\d{2}:?\d{2}$/.test(trimmed)) {
    try {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).formatToParts(new Date(parsedMs));
      const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
      if (map.day && map.month && map.year && map.hour && map.minute) {
        return `${map.day}/${map.month}/${map.year} ${map.hour}:${map.minute}`;
      }
    } catch {
      // Fallback sang regex chuỗi bên dưới
    }
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2}))?/.exec(trimmed);
  if (!match) return value;
  const datePart = `${match[3]}/${match[2]}/${match[1]}`;
  if (match[4] && match[5]) {
    return `${datePart} ${match[4]}:${match[5]}`;
  }
  return datePart;
}

/**
 * Chuẩn hóa ký tự gạch nối của niên khóa ("2027-2028" và "2027–2028") để đối chiếu xác nhận 2 lớp.
 */
export function normalizeYearPhrase(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .trim()
    .replace(/\s+/g, '')
    .replace(/[–—−]/g, '-');
}

/**
 * Suy luận 02 học kỳ mặc định khớp khung năm học mới.
 */
export function deriveDefaultTerms(startDate: string, endDate: string): RolloverTermInput[] {
  const startMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(startDate.trim());
  const endMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(endDate.trim());
  if (startMatch && endMatch) {
    const startYear = Number(startMatch[1]);
    const endYear = Number(endMatch[1]);
    if (endYear > startYear) {
      return [
        {
          name: 'Học kỳ 1',
          startDate,
          endDate: `${startYear + 1}-01-15`,
        },
        {
          name: 'Học kỳ 2',
          startDate: `${startYear + 1}-01-16`,
          endDate,
        },
      ];
    }
  }
  return [
    {
      name: 'Học kỳ 1',
      startDate: '2027-09-01',
      endDate: '2028-01-15',
    },
    {
      name: 'Học kỳ 2',
      startDate: '2028-01-16',
      endDate: '2028-05-31',
    },
  ];
}

/**
 * Tự động suy luận niên khóa kế tiếp, ngày bắt đầu/kết thúc và 02 học kỳ mặc định từ năm học nguồn.
 */
export function deriveNextAcademicYearDefaults(sourceYearName: string | null | undefined): {
  targetYearName: string;
  startDate: string;
  endDate: string;
  terms: RolloverTermInput[];
} {
  const match = /(\d{4})\s*[-–—]\s*(\d{4})/.exec(sourceYearName ?? '');
  if (match) {
    const nextStart = Number(match[2]);
    const nextEnd = nextStart + 1;
    const usesEnDash = (sourceYearName ?? '').includes('–');
    const separator = usesEnDash ? '–' : '-';
    const startDate = `${nextStart}-09-01`;
    const endDate = `${nextEnd}-05-31`;
    return {
      targetYearName: `${nextStart}${separator}${nextEnd}`,
      startDate,
      endDate,
      terms: deriveDefaultTerms(startDate, endDate),
    };
  }
  const fallbackStart = '2027-09-01';
  const fallbackEnd = '2028-05-31';
  return {
    targetYearName: '2027–2028',
    startDate: fallbackStart,
    endDate: fallbackEnd,
    terms: deriveDefaultTerms(fallbackStart, fallbackEnd),
  };
}

/**
 * Kiểm tra phiên kết chuyển có còn hợp lệ để hoàn tác trong ngày theo `undoDeadline`.
 */
export function canUndoRunSameDay(entry: RolloverRunEntry): boolean {
  if (entry.status !== 'CONFIRMED') return false;
  if (typeof entry.canUndo === 'boolean') return entry.canUndo;
  if (!entry.undoDeadline) return false;
  const deadlineMs = Date.parse(entry.undoDeadline);
  return Number.isFinite(deadlineMs) && Date.now() <= deadlineMs;
}
