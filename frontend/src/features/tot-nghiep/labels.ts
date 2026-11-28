import type { GraduationExamSubjectDto } from './types';

export const FOREIGN_LANGUAGE_CODES = new Set([
  'ANH',
  'NGA',
  'PHAP',
  'TRUNG',
  'DUC',
  'NHAT',
  'HAN',
]);

export const PRIORITY_POINT_OPTIONS = [
  { value: 0, label: '0,00 điểm (Không hưởng ưu tiên)' },
  { value: 0.25, label: '+0,25 điểm (Diện ưu tiên 2)' },
  { value: 0.5, label: '+0,50 điểm (Diện ưu tiên 3)' },
];

export const INCENTIVE_POINT_OPTIONS = [
  { value: 0, label: '0,00 điểm (Không hưởng khuyến khích)' },
  { value: 1, label: '+1,00 điểm khuyến khích' },
  { value: 1.5, label: '+1,50 điểm khuyến khích' },
  { value: 2, label: '+2,00 điểm khuyến khích' },
];

export const GRADUATION_SUBJECT_LABELS: Record<string, string> = {
  TOAN: 'Toán',
  VAN: 'Ngữ văn',
  LY: 'Vật lí',
  HOA: 'Hóa học',
  SINH: 'Sinh học',
  SU: 'Lịch sử',
  DIA: 'Địa lí',
  GDCD: 'Giáo dục kinh tế và pháp luật',
  TIN_HOC: 'Tin học',
  CONG_NGHE: 'Công nghệ',
  CONG_NGHE_CN: 'Công nghệ Công nghiệp',
  CONG_NGHE_NN: 'Công nghệ Nông nghiệp',
  ANH: 'Tiếng Anh',
  NGA: 'Tiếng Nga',
  PHAP: 'Tiếng Pháp',
  TRUNG: 'Tiếng Trung Quốc',
  DUC: 'Tiếng Đức',
  NHAT: 'Tiếng Nhật',
  HAN: 'Tiếng Hàn',
};

export const CANDIDATE_STATUS_LABELS: Record<string, string> = {
  NOT_REGISTERED: 'Chưa đăng ký',
  REGISTERED: 'Đã đăng ký',
  VERIFIED: 'Đã xác nhận hồ sơ',
  RESULT_RECORDED: 'Đã nhập điểm thi',
  DECIDED: 'Đã có quyết định',
};

export const CANDIDATE_STATUS_COLORS: Record<string, string> = {
  NOT_REGISTERED: 'default',
  REGISTERED: 'processing',
  VERIFIED: 'cyan',
  RESULT_RECORDED: 'warning',
  DECIDED: 'success',
};

export const EXAM_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Chưa mở đăng ký',
  REGISTRATION: 'Đang đăng ký',
  READY: 'Chờ kỳ thi',
  RESULTS: 'Nhập điểm và xét tốt nghiệp',
  FINALIZED: 'Đã hoàn tất',
};

export const EXAM_STATUS_COLORS: Record<string, string> = {
  PENDING: 'default',
  REGISTRATION: 'processing',
  READY: 'blue',
  RESULTS: 'warning',
  FINALIZED: 'success',
};

export const TT22_RATING_LABELS: Record<string, string> = {
  TOT: 'Tốt',
  KHA: 'Khá',
  DAT: 'Đạt',
  CHUA_DAT: 'Chưa đạt',
};

export const TT22_RATING_COLORS: Record<string, string> = {
  TOT: 'success',
  KHA: 'processing',
  DAT: 'warning',
  CHUA_DAT: 'error',
};

export function getGraduationSubjectLabel(code: string | null | undefined): string {
  if (!code) return '—';
  const upper = code.trim().toUpperCase();
  return GRADUATION_SUBJECT_LABELS[upper] ?? 'Môn học';
}

export function getCandidateStatusLabel(status: string, statusLabel?: string | null): string {
  if (statusLabel && !/^[A-Z0-9_]+$/.test(statusLabel)) return statusLabel;
  return CANDIDATE_STATUS_LABELS[status.toUpperCase()] ?? 'Đang cập nhật';
}

export function getCandidateStatusColor(status: string): string {
  return CANDIDATE_STATUS_COLORS[status.toUpperCase()] ?? 'default';
}

export function getExamStatusLabel(status: string, statusLabel?: string | null): string {
  if (statusLabel && !/^[A-Z0-9_]+$/.test(statusLabel)) return statusLabel;
  return EXAM_STATUS_LABELS[status.toUpperCase()] ?? 'Đang tổ chức';
}

export function getExamStatusColor(status: string): string {
  return EXAM_STATUS_COLORS[status.toUpperCase()] ?? 'default';
}

export function getTt22RatingLabel(code: string | null | undefined): string {
  if (!code) return 'Chưa có';
  return TT22_RATING_LABELS[code.toUpperCase()] ?? 'Chưa có';
}

export function getTt22RatingColor(code: string | null | undefined): string {
  if (!code) return 'default';
  return TT22_RATING_COLORS[code.toUpperCase()] ?? 'default';
}

export function formatDateVn(iso: string | null | undefined): string {
  if (!iso) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return iso;
}

export function formatScore2(score: number | null | undefined): string {
  if (score === null || score === undefined || !Number.isFinite(score)) return '—';
  return score.toFixed(2);
}

/**
 * Kiểm tra hợp lệ khi chọn đúng 02 môn tự chọn theo Điều 3 & khoản 2 Điều 20 Quy chế thi TN THPT
 * (Thông tư 24/2024, Thông tư 13/2026 & 02/VBHN-BGDĐT):
 * - Chọn đúng 2 môn khác nhau nằm trong `selectableSubjects` của thí sinh.
 * - Tối đa 01 môn Ngoại ngữ trong 2 môn tự chọn.
 */
export function validateElectiveSelection(
  elective1: string | null | undefined,
  elective2: string | null | undefined,
  selectableSubjects: readonly GraduationExamSubjectDto[]
): string | null {
  const s1 = elective1?.trim().toUpperCase() || '';
  const s2 = elective2?.trim().toUpperCase() || '';
  if (!s1 || !s2) {
    return 'Vui lòng chọn đủ 02 môn thi tự chọn khác nhau.';
  }
  if (s1 === 'TOAN' || s1 === 'VAN' || s2 === 'TOAN' || s2 === 'VAN') {
    return 'Toán và Ngữ văn là 02 môn bắt buộc, không chọn lại ở nhóm môn tự chọn.';
  }
  if (s1 === s2) {
    return 'Hai môn thi tự chọn phải khác nhau.';
  }
  if (FOREIGN_LANGUAGE_CODES.has(s1) && FOREIGN_LANGUAGE_CODES.has(s2)) {
    return 'Chỉ được chọn tối đa 01 môn Ngoại ngữ trong 02 môn thi tự chọn.';
  }
  if (selectableSubjects.length > 0) {
    const allowed = new Set(selectableSubjects.map((o) => o.code.toUpperCase()));
    if (!allowed.has(s1)) {
      return `Môn ${getGraduationSubjectLabel(s1)} không thuộc danh mục môn được phép đăng ký của học sinh.`;
    }
    if (!allowed.has(s2)) {
      return `Môn ${getGraduationSubjectLabel(s2)} không thuộc danh mục môn được phép đăng ký của học sinh.`;
    }
  }
  return null;
}

/**
 * Tính dự kiến Điểm xét tốt nghiệp (ĐXTN) theo Điều 44 & Điều 45 (khớp 100% `GraduationRules.java`):
 * - schoolAverage = (L10*1 + L11*2 + L12*3) / 6 (làm tròn 2 chữ số)
 * - graduationScore = ((tổng 4 môn + điểm KK) / 4 + schoolAverage) / 2 + điểm UT (làm tròn 2 chữ số)
 * - Đạt khi: không vắng/hủy, mọi môn > 1,00 điểm và ĐXTN >= 5,00.
 */
export function previewGraduationScore(input: {
  scores: number[];
  schoolAverage: number | null;
  priorityPoints: number;
  incentivePoints: number;
  absent?: boolean;
  cancelled?: boolean;
}): {
  examAverage: number | null;
  graduationScore: number | null;
  hasParalysisScore: boolean;
  recommendedGraduated: boolean | null;
} {
  if (input.absent || input.cancelled) {
    return {
      examAverage: null,
      graduationScore: null,
      hasParalysisScore: false,
      recommendedGraduated: false,
    };
  }
  if (input.scores.length !== 4 || input.scores.some((s) => !Number.isFinite(s))) {
    return {
      examAverage: null,
      graduationScore: null,
      hasParalysisScore: false,
      recommendedGraduated: null,
    };
  }
  const total = input.scores.reduce((acc, s) => acc + s, 0);
  const examAverage = Math.round(((total / 4) + Number.EPSILON) * 100) / 100;
  const hasParalysisScore = input.scores.some((s) => s <= 1.0);
  if (input.schoolAverage === null || !Number.isFinite(input.schoolAverage)) {
    return {
      examAverage,
      graduationScore: null,
      hasParalysisScore,
      recommendedGraduated: null,
    };
  }
  const raw =
    ((total + input.incentivePoints) / 4 + input.schoolAverage) / 2 + input.priorityPoints;
  const graduationScore = Math.round((raw + Number.EPSILON) * 100) / 100;
  const recommendedGraduated = !hasParalysisScore && graduationScore >= 5.0;
  return { examAverage, graduationScore, hasParalysisScore, recommendedGraduated };
}

export function sanitizeGraduationError(err: unknown, fallback: string): string {
  const msg = err instanceof Error ? err.message : '';
  if (!msg) return fallback;
  if (/STALE_VERSION/i.test(msg)) {
    return 'Hồ sơ đã thay đổi bởi phiên làm việc khác. Vui lòng tải lại để tiếp tục.';
  }
  return msg;
}
