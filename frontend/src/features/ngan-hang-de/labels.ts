import {
  SUBJECT_LABELS as TKB_SUBJECT_LABELS,
  getSubjectLabel,
} from '@/features/tkb/labels';
import type {
  AssignmentWindowStatus,
  AttemptStatus,
  ExamType,
  ExamVisibility,
  MatrixDifficulty,
  MatrixRuleInput,
  QuestionDifficulty,
  QuestionSource,
  QuestionType,
  WorkflowStatus,
} from './types';

export const SUBJECT_LABELS: Record<string, string> = {
  ...TKB_SUBJECT_LABELS,
  AM_NHAC: 'Âm nhạc',
  MI_THUAT: 'Mĩ thuật',
  MY_THUAT: 'Mĩ thuật',
  THE_DUC: 'Giáo dục thể chất',
  CONG_NGHE: 'Công nghệ',
  HDTN_HN: 'HĐTN - Hướng nghiệp',
  CHUYEN_DE: 'Chuyên đề học tập',
};

export { getSubjectLabel };

export const NHD_06_NOTICE_TITLE =
  'Lưu ý quy chế (NHD-06): Điểm ôn tập không vào sổ điểm chính thức';

export const NHD_06_NOTICE_DESCRIPTION =
  'Toàn bộ kết quả làm đề ôn tập và thi thử trực tuyến phục vụ tự đánh giá, rèn luyện kỹ năng của học sinh — hoàn toàn tách biệt và KHÔNG ghi sang Sổ điểm hay Học bạ Thông tư 22.';

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  MCQ: 'Trắc nghiệm 4 lựa chọn (A–D)',
  TRUE_FALSE_4: 'Đúng / Sai 4 ý (a–d)',
  SHORT_ANSWER: 'Trả lời ngắn',
  ESSAY: 'Tự luận',
};

export const QUESTION_TYPE_SHORT_LABELS: Record<QuestionType, string> = {
  MCQ: 'MCQ (4 lựa chọn)',
  TRUE_FALSE_4: 'Đúng/Sai 4 ý',
  SHORT_ANSWER: 'Trả lời ngắn',
  ESSAY: 'Tự luận',
};

export const QUESTION_TYPE_COLORS: Record<QuestionType, string> = {
  MCQ: 'blue',
  TRUE_FALSE_4: 'purple',
  SHORT_ANSWER: 'cyan',
  ESSAY: 'volcano',
};

export const DIFFICULTY_LABELS: Record<QuestionDifficulty, string> = {
  NB: 'Nhận biết (NB)',
  TH: 'Thông hiểu (TH)',
  VD: 'Vận dụng (VD)',
  VDC: 'Vận dụng cao (VDC)',
};

export const MATRIX_DIFFICULTY_LABELS: Record<MatrixDifficulty, string> = {
  NB: 'Nhận biết (NB)',
  TH: 'Thông hiểu (TH)',
  VD: 'Vận dụng (VD)',
  VDC: 'Vận dụng cao (VDC)',
  ANY: 'Bất kỳ (gồm VNHSGE)',
};

export const DIFFICULTY_COLORS: Record<QuestionDifficulty, string> = {
  NB: 'green',
  TH: 'blue',
  VD: 'orange',
  VDC: 'red',
};

export const SOURCE_LABELS: Record<QuestionSource, string> = {
  VNHSGE: 'Học thuật VNHSGE',
  TEACHER: 'Giáo viên biên soạn',
  IMPORT: 'Nhập từ tệp',
};

export const SOURCE_COLORS: Record<QuestionSource, string> = {
  VNHSGE: 'geekblue',
  TEACHER: 'cyan',
  IMPORT: 'gold',
};

export const WORKFLOW_STATUS_LABELS: Record<WorkflowStatus, string> = {
  DRAFT: 'Bản nháp cá nhân',
  SHARED: 'Chờ tổ trưởng duyệt',
  APPROVED: 'Đã duyệt dùng chung',
};

export const WORKFLOW_STATUS_COLORS: Record<WorkflowStatus, string> = {
  DRAFT: 'default',
  SHARED: 'processing',
  APPROVED: 'success',
};

export const EXAM_TYPE_LABELS: Record<ExamType, string> = {
  QUIZ15: 'Ôn tập 15 phút',
  MIDTERM: 'Ôn tập Giữa kỳ',
  FINAL: 'Ôn tập Cuối kỳ',
  MOCK: 'Thi thử Tốt nghiệp THPT',
  PRACTICE: 'Luyện tập chuyên đề',
};

export const EXAM_VISIBILITY_LABELS: Record<ExamVisibility, string> = {
  PRIVATE: 'Cá nhân',
  DEPARTMENT: 'Tổ chuyên môn',
};

export const WINDOW_STATUS_LABELS: Record<AssignmentWindowStatus, string> = {
  OPEN: 'Đang mở (Còn hạn)',
  UPCOMING: 'Sắp mở',
  CLOSED: 'Đã đóng',
};

export const WINDOW_STATUS_COLORS: Record<AssignmentWindowStatus, string> = {
  OPEN: 'success',
  UPCOMING: 'processing',
  CLOSED: 'default',
};

export const ATTEMPT_STATUS_LABELS: Record<AttemptStatus, string> = {
  IN_PROGRESS: 'Đang làm bài',
  SUBMITTED: 'Đã nộp (Chờ chấm tự luận)',
  GRADED: 'Đã chấm điểm',
};

export const ATTEMPT_STATUS_COLORS: Record<AttemptStatus, string> = {
  IN_PROGRESS: 'processing',
  SUBMITTED: 'warning',
  GRADED: 'success',
};

export type TrueFalseStatementKey = 'a' | 'b' | 'c' | 'd';
export const TRUE_FALSE_KEYS: TrueFalseStatementKey[] = ['a', 'b', 'c', 'd'];

export function parseTrueFalseAnswer(
  raw: string | null | undefined,
): Partial<Record<TrueFalseStatementKey, boolean>> {
  const result: Partial<Record<TrueFalseStatementKey, boolean>> = {};
  if (!raw || !raw.trim()) return result;
  const trimmed = raw.trim();

  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      for (const k of TRUE_FALSE_KEYS) {
        const val = parsed[k] ?? parsed[k.toUpperCase()];
        if (typeof val === 'boolean') {
          result[k] = val;
        } else if (typeof val === 'string') {
          const b = parseBoolToken(val);
          if (b !== null) result[k] = b;
        }
      }
      if (Object.keys(result).length > 0) return result;
    } catch {
      // fall through to pair regex
    }
  }

  const pairRegex = /([abcd])\s*[:=]\s*([^\s,;]+)/gi;
  let match: RegExpExecArray | null;
  while ((match = pairRegex.exec(trimmed)) !== null) {
    const key = match[1].toLowerCase() as TrueFalseStatementKey;
    const boolVal = parseBoolToken(match[2]);
    if (boolVal !== null) {
      result[key] = boolVal;
    }
  }
  if (Object.keys(result).length > 0) {
    return result;
  }

  const tokens = trimmed.includes(',') ? trimmed.split(',') : trimmed.split('');
  let idx = 0;
  for (const token of tokens) {
    if (!token.trim()) continue;
    if (idx >= TRUE_FALSE_KEYS.length) break;
    const boolVal = parseBoolToken(token);
    if (boolVal !== null) {
      result[TRUE_FALSE_KEYS[idx]] = boolVal;
      idx += 1;
    }
  }
  return result;
}

function parseBoolToken(token: string): boolean | null {
  const t = token.trim().toLowerCase();
  if (['t', 'true', '1', 'đ', 'd', 'đúng', 'dung'].includes(t)) return true;
  if (['f', 'false', '0', 's', 'sai'].includes(t)) return false;
  return null;
}

export function serializeTrueFalseAnswer(
  map: Partial<Record<TrueFalseStatementKey, boolean>>,
  requireAllFour = false,
): string {
  if (requireAllFour) {
    return TRUE_FALSE_KEYS.map((k) => `${k}:${map[k] ? 'T' : 'F'}`).join(',');
  }
  return TRUE_FALSE_KEYS.filter((k) => typeof map[k] === 'boolean')
    .map((k) => `${k}:${map[k] ? 'T' : 'F'}`)
    .join(',');
}

export function calculateMatrixSummary(matrix: MatrixRuleInput[]): {
  totalQuestions: number;
  totalPoints: number;
} {
  let totalQuestions = 0;
  let totalPoints = 0;
  for (const row of matrix) {
    const count = Number.isFinite(row.count) && row.count > 0 ? Math.floor(row.count) : 0;
    const pts = Number.isFinite(row.pointsEach) && row.pointsEach >= 0 ? row.pointsEach : 0;
    totalQuestions += count;
    totalPoints += count * pts;
  }
  return {
    totalQuestions,
    totalPoints: Math.round(totalPoints * 100) / 100,
  };
}

export function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export function formatPoints(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return '—';
  return Number(val).toFixed(2).replace(/\.00$/, '');
}
