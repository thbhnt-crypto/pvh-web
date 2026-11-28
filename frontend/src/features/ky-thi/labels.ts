import { ApiError } from '@/types/api';
import type {
  ExamAbsenceType,
  ExamCommentGrade,
  ExamEvaluationMode,
  ExamSessionStatus,
  ExamShift,
  ExamType,
} from './types';

/**
 * Bảng nhãn tiếng Việt 100% có dấu cho phân hệ Kỳ thi tập trung.
 * Tuyệt đối không để lọt mã thô (GK, CK, MIDTERM, FINAL, DRAFT, PLANNED,
 * PUBLISHED, COMPLETED, LOCKED, MORNING, AFTERNOON, EXCUSED, UNEXCUSED) ra DOM.
 */

export const EXAM_SEATING_COLUMNS = 4;
export const EXAM_SEATING_ROWS = 6;
export const EXAM_DEFAULT_MAX_STUDENTS_PER_ROOM = 24;

export const EXAM_TYPE_LABELS: Record<ExamType, string> = {
  GK: 'Kiểm tra Giữa kỳ',
  MIDTERM: 'Kiểm tra Giữa kỳ',
  CK: 'Kiểm tra Cuối kỳ',
  FINAL: 'Kiểm tra Cuối kỳ',
};

export const EXAM_TYPE_GRADEBOOK_COLUMN_LABELS: Record<ExamType, string> = {
  GK: 'Điểm Giữa kỳ',
  MIDTERM: 'Điểm Giữa kỳ',
  CK: 'Điểm Cuối kỳ',
  FINAL: 'Điểm Cuối kỳ',
};

export const EXAM_TYPE_COLORS: Record<ExamType, string> = {
  GK: 'blue',
  MIDTERM: 'blue',
  CK: 'purple',
  FINAL: 'purple',
};

export const EXAM_STATUS_LABELS: Record<ExamSessionStatus, string> = {
  DRAFT: 'Bản nháp',
  PLANNED: 'Đã lên kế hoạch',
  PUBLISHED: 'Đã công bố lịch & phòng',
  COMPLETED: 'Đã hoàn thành',
  LOCKED: 'Đã khóa điểm',
};

export const EXAM_STATUS_COLORS: Record<ExamSessionStatus, string> = {
  DRAFT: 'default',
  PLANNED: 'processing',
  PUBLISHED: 'cyan',
  COMPLETED: 'success',
  LOCKED: 'gold',
};

export const EXAM_SHIFT_LABELS: Record<ExamShift, string> = {
  MORNING: 'Ca sáng',
  AFTERNOON: 'Ca chiều',
  CA_1: 'Ca 1 (Buổi sáng)',
  CA_2: 'Ca 2 (Buổi chiều)',
};

export const EXAM_SHIFT_COLORS: Record<ExamShift, string> = {
  MORNING: 'gold',
  AFTERNOON: 'geekblue',
  CA_1: 'gold',
  CA_2: 'geekblue',
};

export const EXAM_ABSENCE_LABELS: Record<ExamAbsenceType, string> = {
  NONE: 'Có mặt dự thi',
  EXCUSED: 'Vắng có phép — Đủ điều kiện thi bù',
  UNEXCUSED: 'Vắng không phép',
};

export const EXAM_ABSENCE_SHORT_LABELS: Record<ExamAbsenceType, string> = {
  NONE: 'Có mặt',
  EXCUSED: 'Vắng có phép (Thi bù)',
  UNEXCUSED: 'Vắng không phép',
};

export const EXAM_ABSENCE_COLORS: Record<ExamAbsenceType, string> = {
  NONE: 'success',
  EXCUSED: 'warning',
  UNEXCUSED: 'error',
};

export const EXAM_COMMENT_GRADE_LABELS: Record<ExamCommentGrade, string> = {
  DAT: 'Đạt',
  CHUA_DAT: 'Chưa đạt',
};

export const EXAM_COMMENT_GRADE_COLORS: Record<ExamCommentGrade, string> = {
  DAT: 'success',
  CHUA_DAT: 'error',
};

export const EXAM_EVALUATION_MODE_LABELS: Record<ExamEvaluationMode, string> = {
  SCORE: 'Tính điểm số (thang 10)',
  COMMENT: 'Đánh giá nhận xét',
};

export const PROCTOR_ROLE_LABELS: Record<string, string> = {
  PROCTOR_1: 'Giám thị 1',
  PROCTOR_2: 'Giám thị 2',
  INVIGILATOR_1: 'Giám thị 1',
  INVIGILATOR_2: 'Giám thị 2',
  GT1: 'Giám thị 1',
  GT2: 'Giám thị 2',
};

export const SUBJECT_VI_LABELS: Record<string, string> = {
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
  THE_DUC: 'Giáo dục thể chất',
  GDTC: 'Giáo dục thể chất',
  GDQP: 'GDQP - An ninh',
  GDQP_AN: 'GDQP - An ninh',
  QPAN: 'GDQP - An ninh',
  HDTN: 'HĐTN - Hướng nghiệp',
  HDTN_HN: 'HĐTN - Hướng nghiệp',
  GDDP: 'GD Địa phương',
  GD_DIA_PHUONG: 'GD Địa phương',
};

const CLASS_TAG_PALETTE = [
  'blue',
  'volcano',
  'green',
  'purple',
  'cyan',
  'magenta',
  'gold',
  'geekblue',
  'lime',
  'orange',
] as const;

export function getClassTagColor(className: string | null | undefined): string {
  if (!className) return 'default';
  let hash = 0;
  for (let i = 0; i < className.length; i++) {
    hash = (hash * 31 + className.charCodeAt(i)) >>> 0;
  }
  return CLASS_TAG_PALETTE[hash % CLASS_TAG_PALETTE.length];
}

export function getExamTypeLabel(examType: ExamType | string | null | undefined): string {
  if (!examType) return 'Kiểm tra tập trung';
  const norm = examType.trim().toUpperCase() as ExamType;
  return EXAM_TYPE_LABELS[norm] ?? 'Kiểm tra tập trung';
}

export function getExamTypeGradebookColumnLabel(
  examType: ExamType | string | null | undefined
): string {
  if (!examType) return 'Điểm định kỳ';
  const norm = examType.trim().toUpperCase() as ExamType;
  return EXAM_TYPE_GRADEBOOK_COLUMN_LABELS[norm] ?? 'Điểm định kỳ';
}

export function getExamTypeColor(examType: ExamType | string | null | undefined): string {
  if (!examType) return 'blue';
  const norm = examType.trim().toUpperCase() as ExamType;
  return EXAM_TYPE_COLORS[norm] ?? 'blue';
}

export function getExamStatusLabel(status: ExamSessionStatus | string | null | undefined): string {
  if (!status) return 'Đang cập nhật';
  const norm = status.trim().toUpperCase() as ExamSessionStatus;
  return EXAM_STATUS_LABELS[norm] ?? 'Đang cập nhật';
}

export function getExamStatusColor(status: ExamSessionStatus | string | null | undefined): string {
  if (!status) return 'default';
  const norm = status.trim().toUpperCase() as ExamSessionStatus;
  return EXAM_STATUS_COLORS[norm] ?? 'default';
}

export function getExamShiftLabel(shift: ExamShift | string | null | undefined): string {
  if (!shift) return 'Ca sáng';
  const norm = shift.trim().toUpperCase() as ExamShift;
  return EXAM_SHIFT_LABELS[norm] ?? 'Ca thi tiêu chuẩn';
}

export function getExamShiftColor(shift: ExamShift | string | null | undefined): string {
  if (!shift) return 'default';
  const norm = shift.trim().toUpperCase() as ExamShift;
  return EXAM_SHIFT_COLORS[norm] ?? 'default';
}

export function getExamAbsenceLabel(absenceType: ExamAbsenceType | string | null | undefined): string {
  if (!absenceType) return EXAM_ABSENCE_LABELS.NONE;
  const norm = absenceType.trim().toUpperCase() as ExamAbsenceType;
  return EXAM_ABSENCE_LABELS[norm] ?? EXAM_ABSENCE_LABELS.NONE;
}

export function getExamAbsenceShortLabel(
  absenceType: ExamAbsenceType | string | null | undefined
): string {
  if (!absenceType) return EXAM_ABSENCE_SHORT_LABELS.NONE;
  const norm = absenceType.trim().toUpperCase() as ExamAbsenceType;
  return EXAM_ABSENCE_SHORT_LABELS[norm] ?? EXAM_ABSENCE_SHORT_LABELS.NONE;
}

export function getExamAbsenceColor(absenceType: ExamAbsenceType | string | null | undefined): string {
  if (!absenceType) return 'success';
  const norm = absenceType.trim().toUpperCase() as ExamAbsenceType;
  return EXAM_ABSENCE_COLORS[norm] ?? 'default';
}

export function getProctorRoleLabel(role: string | null | undefined): string {
  if (!role) return 'Giám thị coi thi';
  const norm = role.trim().toUpperCase();
  return PROCTOR_ROLE_LABELS[norm] ?? role;
}

export function getSubjectVietnameseName(
  subjectId: string | null | undefined,
  subjectName?: string | null
): string {
  if (subjectName && subjectName.trim() && !/^[A-Z0-9_]+$/.test(subjectName.trim())) {
    return subjectName.trim();
  }
  if (!subjectId) return subjectName?.trim() || '—';
  const norm = subjectId.trim().toUpperCase();
  return SUBJECT_VI_LABELS[norm] ?? subjectName?.trim() ?? subjectId;
}

/**
 * Chuyển tên kỳ thi / nhãn học kỳ nếu có chứa mã viết tắt thô sang tiếng Việt đầy đủ.
 */
export function sanitizeVietnameseExamTitle(raw: string | null | undefined): string {
  if (!raw) return '—';
  return raw
    .replace(/\bMIDTERM\b/gi, 'Giữa kỳ')
    .replace(/\bFINAL\b/gi, 'Cuối kỳ')
    .replace(/\bGK\b/g, 'Giữa kỳ')
    .replace(/\bCK\b/g, 'Cuối kỳ')
    .replace(/\bDRAFT\b/gi, 'Bản nháp')
    .replace(/\bPLANNED\b/gi, 'Đã lên kế hoạch')
    .replace(/\bPUBLISHED\b/gi, 'Đã công bố')
    .replace(/\bCOMPLETED\b/gi, 'Đã hoàn thành')
    .replace(/\bMORNING\b/gi, 'Ca sáng')
    .replace(/\bAFTERNOON\b/gi, 'Ca chiều')
    .replace(/\bEXCUSED\b/gi, 'Vắng có phép')
    .replace(/\bUNEXCUSED\b/gi, 'Vắng không phép');
}

export function formatExamDate(value: string | null | undefined): string {
  if (!value) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!match) return value;
  const [, yyyy, mm, dd] = match;
  return `${dd}/${mm}/${yyyy}`;
}

export function formatExamScore(score: number | null | undefined): string {
  if (score === null || score === undefined || !Number.isFinite(score)) return '—';
  return score.toFixed(1).replace('.', ',');
}

export function buildSeatPositionFromNo(seatNo: number): {
  seatRow: number;
  seatCol: number;
  seatCode: string;
} {
  const clamped = Math.max(1, Math.min(24, Math.floor(seatNo || 1)));
  const seatRow = Math.floor((clamped - 1) / EXAM_SEATING_COLUMNS) + 1;
  const seatCol = ((clamped - 1) % EXAM_SEATING_COLUMNS) + 1;
  return {
    seatRow,
    seatCol,
    seatCode: `D${seatCol}-B${seatRow}`,
  };
}

export function formatSeatDisplayLabel(
  seatNo?: number | null,
  seatRow?: number | null,
  seatCol?: number | null,
  seatCode?: string | null
): string {
  if (!seatNo && !seatCode) return '—';
  const fallback = seatNo ? buildSeatPositionFromNo(seatNo) : null;
  const r = seatRow || fallback?.seatRow;
  const c = seatCol || fallback?.seatCol;
  if (seatNo && r && c) {
    return `Ghế ${String(seatNo).padStart(2, '0')} (Dãy ${c} · Bàn ${r})`;
  }
  return seatCode || `Ghế ${seatNo}`;
}

const KNOWN_EXAM_CONFLICT_PATTERNS: Array<{ pattern: RegExp; message: string }> = [
  {
    pattern: /PROCTOR_TEACHES_SUBJECT|TEACHES_SAME_SUBJECT|SAME_SUBJECT|môn mình dạy|cùng môn|trùng môn dạy/i,
    message:
      'Không thể phân công: Giáo viên không được coi thi môn mình giảng dạy ở mọi khối và hai giám thị trong cùng một phòng không được dạy cùng một môn.',
  },
  {
    pattern: /MAKEUP_NOT_ELIGIBLE|không đủ điều kiện thi bù|chưa có trạng thái vắng có phép/i,
    message:
      'Không thể ghi điểm thi bù lần 2: Học sinh chỉ đủ điều kiện thi bù khi lần 1 được ghi nhận vắng có phép theo quy chế.',
  },
  {
    pattern: /PROCTOR_TIMETABLE_CONFLICT|TIMETABLE_CONFLICT|trùng tiết|trùng lịch dạy|TKB/i,
    message:
      'Xung đột lịch giảng dạy: Giáo viên có tiết dạy trên Thời khóa biểu trùng với khung giờ coi thi.',
  },
  {
    pattern: /SCHEDULE_CONFLICT|trùng giờ thi|trùng lịch thi/i,
    message:
      'Xung đột lịch thi: Khối lớp này đã có môn thi khác trùng vào cùng ngày và khung giờ thi.',
  },
  {
    pattern: /PROCTOR_SHIFT_CONFLICT|INVIGILATION_CONFLICT|PROCTOR_BUSY|PROCTOR_CONFLICT|trùng ca coi thi|phòng khác cùng ca/i,
    message:
      'Xung đột phân công coi thi: Giáo viên dạy trùng môn khối này, trùng tiết Thời khóa biểu hoặc đã coi phòng khác cùng ca.',
  },
  {
    pattern: /DUPLICATE_PROCTOR|SAME_PROCTOR|cùng một giáo viên|2 giám thị trùng nhau/i,
    message:
      'Giám thị 1 và Giám thị 2 của cùng một phòng thi phải là hai giáo viên khác nhau.',
  },
  {
    pattern: /ROOM_CAPACITY_EXCEEDED|MAX_STUDENTS_EXCEEDED|OVER_CAPACITY|vượt quá 24|vượt sĩ số/i,
    message:
      'Sĩ số phòng thi vượt quá giới hạn tối đa (không quá 24 thí sinh/phòng theo quy chế kỳ thi tập trung).',
  },
  {
    pattern: /INSUFFICIENT_ROOMS|NO_AVAILABLE_ROOMS|không đủ phòng/i,
    message:
      'Số lượng phòng học khả dụng trong trường chưa đủ để xếp toàn bộ thí sinh theo mức trần mỗi phòng.',
  },
  {
    pattern: /SEAT_OCCUPIED|SEAT_CONFLICT|중복|ghế đã có thí sinh/i,
    message:
      'Vị trí ghế đích đã có thí sinh ngồi. Vui lòng sử dụng thao tác đổi chỗ hai thí sinh hoặc chọn ghế trống.',
  },
  {
    pattern: /GRADEBOOK_LOCKED|EXAM_LOCKED|đã khóa sổ|đã khóa điểm/i,
    message:
      'Sổ điểm hoặc kỳ thi này đã khóa nên không thể ghi đè điểm trực tiếp. Vui lòng gửi yêu cầu mở khóa theo quy trình.',
  },
];

/**
 * Chuyển mọi mã xung đột coi thi, vượt sĩ số phòng, hoặc lỗi HTTP sang tiếng Việt rõ ràng.
 */
export function formatFriendlyExamError(err: unknown): string {
  const rawMsg =
    err instanceof ApiError
      ? [err.message, err.detail, err.title].filter(Boolean).join(' — ')
      : err instanceof Error
        ? err.message
        : typeof err === 'string'
          ? err
          : '';

  for (const rule of KNOWN_EXAM_CONFLICT_PATTERNS) {
    if (rule.pattern.test(rawMsg)) {
      return rule.message;
    }
  }

  if (err instanceof ApiError) {
    if (err.status === 401) {
      return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để tiếp tục.';
    }
    if (err.status === 403) {
      return 'Tài khoản của bạn không có quyền thực hiện thao tác quản lý kỳ thi này.';
    }
    if (err.status === 404) {
      return 'Không tìm thấy dữ liệu kỳ thi hoặc phòng thi yêu cầu trên máy chủ.';
    }
    if (err.status === 409 && (!rawMsg || /^[A-Z0-9_ -]+$/.test(rawMsg))) {
      return 'Phát hiện xung đột dữ liệu (trùng lịch coi thi, trùng môn giảng dạy hoặc vượt quá 24 thí sinh/phòng). Vui lòng kiểm tra lại.';
    }
  }

  if (rawMsg.trim()) {
    return sanitizeVietnameseExamTitle(rawMsg.trim());
  }

  return 'Không thể thực hiện thao tác trên phân hệ Kỳ thi tập trung. Vui lòng thử lại.';
}
