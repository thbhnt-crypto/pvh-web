import {
  COMMENT_GRADE_COLORS,
  COMMENT_GRADE_LABELS,
  PROMOTION_STATUS_LABELS,
  TT22_LEVEL_COLORS,
  TT22_LEVEL_LABELS,
  formatCommentGrade,
  formatScoreNumber,
  formatTt22Level,
} from '@/features/diem/tt22Utils';
import type {
  CommentGrade,
  EvaluationMode,
  RetestCaseDto,
  RetestCaseStatus,
  RetestSubjectDto,
  SummerCaseCategory,
} from './types';

export {
  COMMENT_GRADE_COLORS,
  COMMENT_GRADE_LABELS,
  TT22_LEVEL_COLORS,
  TT22_LEVEL_LABELS,
  formatCommentGrade,
  formatScoreNumber,
  formatTt22Level,
};

export const TT22_SUMMER_LEGAL_TITLE =
  'Căn cứ pháp lý: Điều 12, Điều 13, Điều 14 Thông tư 22/2021/TT-BGDĐT (sửa đổi bởi Thông tư 89/2026/TT-BGDĐT, hiệu lực từ 01/12/2026)';

export const TT22_ARTICLE_13_CITATION =
  'Điều 13 (Rèn luyện trong kỳ nghỉ hè): Học sinh có kết quả rèn luyện cả năm mức Chưa đạt (nghỉ không quá 45 buổi) phải rèn luyện trong kỳ nghỉ hè; mức Đạt sau hè cần xác nhận của cha mẹ học sinh và đánh giá của Giáo viên chủ nhiệm / Hiệu trưởng.';

export const TT22_ARTICLE_14_CITATION =
  'Điều 14 (Kiểm tra, đánh giá lại môn học): Học sinh nghỉ không quá 45 buổi, kết quả học tập cả năm Chưa đạt (khi rèn luyện đã đạt, kể cả sau rèn luyện hè) được đánh giá lại môn nhận xét Chưa đạt và môn tính điểm có ĐTBmcn dưới 5,0; kết quả mới thay thế kết quả cũ của đúng môn và sinh phiên bản Học bạ mới (giữ nguyên snapshot trước/sau).';

export const MAX_ALLOWED_ABSENCES_TT22 = 45;

export const SUMMER_CATEGORY_LABELS: Record<SummerCaseCategory, string> = {
  RE_EXAM: 'Kiểm tra lại môn học (Điều 14)',
  SUMMER_CONDUCT: 'Rèn luyện trong hè (Điều 13)',
  BOTH: 'Kiểm tra lại & Rèn luyện hè (Điều 13–14)',
};

export const SUMMER_CATEGORY_COLORS: Record<SummerCaseCategory, string> = {
  RE_EXAM: 'gold',
  SUMMER_CONDUCT: 'orange',
  BOTH: 'volcano',
};

export const RETEST_CASE_STATUS_LABELS: Record<RetestCaseStatus, string> = {
  PENDING: 'Đang xét lại trong hè',
  FINALIZED: 'Đã chốt xét lại & cập nhật Học bạ',
};

export const RETEST_CASE_STATUS_COLORS: Record<RetestCaseStatus, string> = {
  PENDING: 'processing',
  FINALIZED: 'success',
};

export const OUTCOME_LABELS: Record<string, string> = {
  ...PROMOTION_STATUS_LABELS,
  LEN_LOP: 'Được lên lớp (đủ điều kiện học vụ)',
  O_LAI: 'Không được lên lớp (Ở lại lớp)',
  KIEM_TRA_LAI: 'Kiểm tra lại môn học trong hè',
  REN_LUYEN_HE: 'Rèn luyện trong kỳ nghỉ hè',
  PENDING: 'Chờ chốt xét lại',
  FINALIZED: 'Đã chốt xét lại',
};

export function deriveCaseCategory(
  c: Pick<RetestCaseDto, 'training' | 'subjects' | 'originalLearningResult'>
): SummerCaseCategory {
  const hasTraining = Boolean(c.training?.required);
  const hasSubjects = (c.subjects?.length ?? 0) > 0 || c.originalLearningResult === 'CHUA_DAT';
  if (hasTraining && hasSubjects) return 'BOTH';
  if (hasTraining) return 'SUMMER_CONDUCT';
  return 'RE_EXAM';
}

export function formatSummerCategory(category: SummerCaseCategory): string {
  return SUMMER_CATEGORY_LABELS[category] ?? 'Diện đánh giá lại trong hè';
}

export function formatRetestCaseStatus(status: string | null | undefined, statusLabel?: string | null): string {
  if (statusLabel && !/^[A-Z0-9_]+$/.test(statusLabel)) return statusLabel;
  if (!status) return '—';
  const upper = status.toUpperCase();
  if (upper in RETEST_CASE_STATUS_LABELS) {
    return RETEST_CASE_STATUS_LABELS[upper as RetestCaseStatus];
  }
  return 'Đang cập nhật';
}

export function formatOutcomeLabel(code: string | null | undefined, gradeLevel?: number): string {
  if (!code) return 'Chưa có kết luận';
  const upper = code.toUpperCase();
  if (upper === 'LEN_LOP' && gradeLevel === 12) {
    return 'Hoàn thành chương trình lớp 12 (chờ xét tốt nghiệp)';
  }
  if (upper in OUTCOME_LABELS) {
    return OUTCOME_LABELS[upper];
  }
  return 'Đang xử lý học vụ';
}

export function formatLevelSafe(level: string | null | undefined): string {
  if (!level) return '—';
  const upper = level.toUpperCase();
  if (upper === 'TOT' || upper === 'KHA' || upper === 'DAT' || upper === 'CHUA_DAT') {
    return formatTt22Level(upper);
  }
  return 'Chưa xếp loại';
}

export function getLevelColorSafe(level: string | null | undefined): string {
  if (!level) return 'default';
  const upper = level.toUpperCase();
  if (upper === 'TOT' || upper === 'KHA' || upper === 'DAT' || upper === 'CHUA_DAT') {
    return TT22_LEVEL_COLORS[upper];
  }
  return 'default';
}

export function formatEvaluationModeVi(mode: EvaluationMode | string | null | undefined): string {
  return mode === 'COMMENT' ? 'Nhận xét (Đạt / Chưa đạt)' : 'Tính điểm (thang 10)';
}

export function formatSubjectValueVi(
  mode: EvaluationMode | string,
  score: number | null | undefined,
  comment: CommentGrade | string | null | undefined
): string {
  if (mode === 'COMMENT') {
    if (comment === 'DAT' || comment === 'CHUA_DAT') {
      return formatCommentGrade(comment);
    }
    return '—';
  }
  return formatScoreNumber(score);
}

export function isSubjectEvaluated(sub: RetestSubjectDto): boolean {
  return sub.evaluationMode === 'COMMENT'
    ? sub.commentResult !== null
    : sub.score !== null;
}

export function isSubjectPassedAfterRetest(sub: RetestSubjectDto): boolean {
  if (sub.evaluationMode === 'COMMENT') {
    return sub.commentResult === 'DAT';
  }
  return typeof sub.score === 'number' && sub.score >= 5.0;
}

export function formatDateVi(isoOrDate: string | null | undefined): string {
  if (!isoOrDate) return '—';
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrDate)) {
    const [y, m, d] = isoOrDate.split('-');
    return `${d}/${m}/${y}`;
  }
  const parsed = new Date(isoOrDate);
  if (Number.isNaN(parsed.getTime())) return isoOrDate;
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(parsed);
}

export function formatDateTimeVi(iso: string | null | undefined): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(parsed);
}

export function validateReExamNumericScore(score: number | null | undefined): string | null {
  if (score === null || score === undefined || Number.isNaN(score)) {
    return 'Vui lòng nhập điểm kiểm tra lại từ 0,0 đến 10,0.';
  }
  if (score < 0 || score > 10) {
    return 'Điểm kiểm tra lại phải nằm trong khoảng từ 0,0 đến 10,0 (tối đa 1 chữ số thập phân).';
  }
  const scaled = Math.round(score * 10);
  if (Math.abs(score * 10 - scaled) > 1e-6) {
    return 'Điểm kiểm tra lại chỉ được nhập tối đa 1 chữ số thập phân (ví dụ: 5.5).';
  }
  return null;
}

export function sanitizeRetestError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : '';
  if (!raw) return fallback;
  if (/STALE_VERSION/i.test(raw)) {
    return 'Hồ sơ đã được cập nhật bởi phiên làm việc khác. Vui lòng tải lại trang trước khi thao tác tiếp.';
  }
  return raw;
}
