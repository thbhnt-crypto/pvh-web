import type {
  AbsenceType,
  CommentGrade,
  EvaluationMode,
  GradebookColumn,
  GradebookScoreCell,
  GradebookStatus,
  GradebookStudentResult,
  PromotionStatus,
  SignoffStatus,
  StudentTitle,
  StudentTranscriptResponse,
  TranscriptSubjectRow,
  TranscriptSubjectTerm,
  TranscriptTermSummary,
  TranscriptYear,
  Tt22Level,
} from './types';

export const TT22_LEVEL_LABELS: Record<Tt22Level, string> = {
  TOT: 'Tốt',
  KHA: 'Khá',
  DAT: 'Đạt',
  CHUA_DAT: 'Chưa đạt',
};

export const TT22_LEVEL_COLORS: Record<Tt22Level, string> = {
  TOT: 'green',
  KHA: 'blue',
  DAT: 'gold',
  CHUA_DAT: 'red',
};

export const COMMENT_GRADE_LABELS: Record<CommentGrade, string> = {
  DAT: 'Đạt',
  CHUA_DAT: 'Chưa đạt',
};

export const COMMENT_GRADE_COLORS: Record<CommentGrade, string> = {
  DAT: 'green',
  CHUA_DAT: 'red',
};

export const STUDENT_TITLE_LABELS: Record<NonNullable<StudentTitle>, string> = {
  HS_XUAT_SAC: 'Học sinh Xuất sắc',
  HS_GIOI: 'Học sinh Giỏi',
};

export const STUDENT_TITLE_COLORS: Record<NonNullable<StudentTitle>, string> = {
  HS_XUAT_SAC: 'purple',
  HS_GIOI: 'geekblue',
};

export const PROMOTION_STATUS_LABELS: Record<string, string> = {
  LEN_LOP: 'Được lên lớp',
  REN_LUYEN_HE: 'Rèn luyện trong hè',
  KIEM_TRA_LAI: 'Kiểm tra, đánh giá lại',
  REN_LUYEN_HE_VA_KIEM_TRA_LAI: 'Rèn luyện trong hè và kiểm tra lại',
  O_LAI: 'Không được lên lớp',
  O_LAI_LOP: 'Không được lên lớp',
};

export const PROMOTION_STATUS_COLORS: Record<string, string> = {
  LEN_LOP: 'green',
  REN_LUYEN_HE: 'orange',
  KIEM_TRA_LAI: 'gold',
  REN_LUYEN_HE_VA_KIEM_TRA_LAI: 'volcano',
  O_LAI: 'red',
  O_LAI_LOP: 'red',
};

export const SIGNOFF_STATUS_LABELS: Record<SignoffStatus, string> = {
  UNSIGNED: 'Chưa ký duyệt',
  SIGNED: 'Đã ký duyệt',
  NEEDS_RESIGN: 'Cần ký lại (đã chỉnh sửa sau ký)',
};

export const SIGNOFF_STATUS_COLORS: Record<SignoffStatus, string> = {
  UNSIGNED: 'default',
  SIGNED: 'green',
  NEEDS_RESIGN: 'warning',
};

export const GRADEBOOK_STATUS_LABELS: Record<GradebookStatus, string> = {
  UNINITIALIZED: 'Chưa khởi tạo',
  OPEN: 'Đang mở nhập điểm',
  LOCKED: 'Đã khóa sổ',
  PUBLISHED: 'Đã công bố',
};

export const GRADEBOOK_STATUS_COLORS: Record<GradebookStatus, string> = {
  UNINITIALIZED: 'default',
  OPEN: 'processing',
  LOCKED: 'warning',
  PUBLISHED: 'success',
};

export const ABSENCE_TYPE_LABELS: Record<AbsenceType, string> = {
  NONE: 'Có mặt',
  EXCUSED: 'Vắng có phép',
  UNEXCUSED: 'Vắng không phép',
};

export const ABSENCE_TYPE_SHORT_LABELS: Record<AbsenceType, string> = {
  NONE: '',
  EXCUSED: 'P',
  UNEXCUSED: 'KP',
};

export const ABSENCE_TYPE_COLORS: Record<AbsenceType, string> = {
  NONE: 'default',
  EXCUSED: 'gold',
  UNEXCUSED: 'red',
};

export const EVALUATION_MODE_LABELS: Record<EvaluationMode, string> = {
  SCORE: 'Tính điểm + Nhận xét',
  COMMENT: 'Đánh giá nhận xét',
};

export const SCORE_CHANGE_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Từ chối',
};

export const SCORE_CHANGE_STATUS_COLORS: Record<string, string> = {
  PENDING: 'processing',
  APPROVED: 'success',
  REJECTED: 'error',
};

export function formatTt22Level(level: Tt22Level | null | undefined): string {
  return level ? TT22_LEVEL_LABELS[level] : '—';
}

export function formatCommentGrade(value: CommentGrade | null | undefined): string {
  return value ? COMMENT_GRADE_LABELS[value] : '—';
}

export function formatStudentTitle(title: StudentTitle | undefined): string {
  return title ? STUDENT_TITLE_LABELS[title] : '—';
}

export function formatPromotionStatus(status: PromotionStatus | undefined): string {
  return status ? (PROMOTION_STATUS_LABELS[status] ?? status) : '—';
}

export function formatSignoffStatus(status: SignoffStatus | null | undefined): string {
  return status ? SIGNOFF_STATUS_LABELS[status] : '—';
}

export function formatScoreNumber(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return '—';
  }
  return value.toFixed(1);
}

export function getScoreColor(value: number | null | undefined): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 'default';
  }
  if (value >= 8) return 'green';
  if (value >= 6.5) return 'blue';
  if (value >= 5) return 'orange';
  return 'red';
}

/**
 * Làm tròn HALF_UP đến 1 chữ số thập phân giống `BigDecimal.divide(..., 1, RoundingMode.HALF_UP)`.
 */
export function roundHalfUp1(numerator: number, denominator = 1): number {
  const quotient = numerator / denominator;
  return Math.round((quotient + Number.EPSILON) * 10) / 10;
}

/**
 * Số cột đánh giá thường xuyên (ĐĐGtx) trong một học kỳ theo TT22 Điều 6:
 * - Môn đánh giá bằng nhận xét: 2 cột
 * - Môn đánh giá bằng điểm: <= 35 tiết/năm -> 2, 36..70 tiết/năm -> 3, > 70 tiết/năm -> 4
 */
export function getTxCountForPeriods(
  periodsPerYear: number,
  evaluationMode: EvaluationMode = 'SCORE'
): 2 | 3 | 4 {
  if (evaluationMode === 'COMMENT' || periodsPerYear <= 35) {
    return 2;
  }
  if (periodsPerYear <= 70) {
    return 3;
  }
  return 4;
}

function hasAssessedCellValue(
  cell: GradebookScoreCell | null | undefined,
  mode: EvaluationMode
): boolean {
  if (!cell || cell.absenceType !== 'NONE') {
    return false;
  }
  if (mode === 'COMMENT') {
    return cell.commentValue === 'DAT' || cell.commentValue === 'CHUA_DAT';
  }
  return typeof cell.value === 'number' && Number.isFinite(cell.value);
}

/**
 * Xác định điểm hiệu lực cho cột kiểm tra (TX hoặc định kỳ GK/CK có thi bù lần 2):
 * 1. Nếu lần 2 (`attempt2`) có giá trị hợp lệ -> lấy lần 2.
 * 2. Ngược lại nếu lần 1 vắng không phép (`UNEXCUSED`) -> tính `0` (môn điểm) hoặc `'CHUA_DAT'` (môn nhận xét).
 * 3. Ngược lại nếu lần 1 vắng có phép (`EXCUSED`) hoặc chưa nhập -> trả `null` (chưa đủ dữ liệu).
 * 4. Ngược lại lấy giá trị lần 1.
 */
export function resolveEffectivePeriodicScore(
  attempt1?: GradebookScoreCell | null,
  attempt2?: GradebookScoreCell | null,
  mode: EvaluationMode = 'SCORE'
): number | CommentGrade | null {
  if (hasAssessedCellValue(attempt2, mode)) {
    return mode === 'COMMENT' ? attempt2!.commentValue : attempt2!.value;
  }

  if (!attempt1) {
    return null;
  }

  if (attempt1.absenceType === 'UNEXCUSED') {
    return mode === 'COMMENT' ? 'CHUA_DAT' : 0;
  }

  if (attempt1.absenceType === 'EXCUSED') {
    return null;
  }

  if (hasAssessedCellValue(attempt1, mode)) {
    return mode === 'COMMENT' ? attempt1.commentValue : attempt1.value;
  }

  return null;
}

/**
 * Ô thi bù (lần 2) của GK/CK chỉ mở khi lần 1 vắng (`EXCUSED` / `UNEXCUSED`)
 * hoặc khi lần 2 đã có dữ liệu lưu trước đó.
 */
export function canEnterMakeupAttempt(
  attempt1?: GradebookScoreCell | null,
  attempt2?: GradebookScoreCell | null
): boolean {
  if (
    attempt2 &&
    (typeof attempt2.value === 'number' ||
      attempt2.commentValue === 'DAT' ||
      attempt2.commentValue === 'CHUA_DAT' ||
      attempt2.absenceType !== 'NONE')
  ) {
    return true;
  }
  if (!attempt1) {
    return false;
  }
  return attempt1.absenceType === 'EXCUSED' || attempt1.absenceType === 'UNEXCUSED';
}

/**
 * Nhận diện cột "ĐĐGtx chuyên đề" (Điều 6 khoản 3 TT22) để hiển thị nhãn "CĐ" trên sổ điểm
 * và tính hệ số 1 cùng các cột ĐĐGtx thường xuyên của môn học có cụm chuyên đề.
 */
export function isChuyenDeColumn(
  col: Pick<
    GradebookColumn,
    'key' | 'kind' | 'title' | 'label' | 'studyTopic' | 'specializedTopic' | 'chuyenDe' | 'isChuyenDe'
  >
): boolean {
  if (col.studyTopic || col.specializedTopic || col.chuyenDe || col.isChuyenDe) {
    return true;
  }
  const kind = (col.kind || '').toUpperCase();
  const key = (col.key || '').toUpperCase();
  const label = (col.label || '').trim().toUpperCase();
  if (
    kind === 'CHUYEN_DE' ||
    kind === 'CD' ||
    kind === 'TX_CD' ||
    key === 'CD' ||
    key === 'CHUYEN_DE' ||
    key === 'TX_CD' ||
    label === 'CĐ' ||
    label === 'CD'
  ) {
    return true;
  }
  return /chuyên\s*đề|^cđ$/i.test(col.title || '');
}

export function isRegularGradebookColumn(col: GradebookColumn): boolean {
  return col.kind === 'TX' || isChuyenDeColumn(col);
}

/**
 * Tính ĐTB môn học kỳ hoặc mức nhận xét học kỳ theo TT22 Điều 6, Điều 7, Điều 9:
 * - SCORE: `(sum(TX + CĐ) + 2 * GK + 3 * CK) / (regularCount + 5)` làm tròn 1 chữ số thập phân.
 * - COMMENT: tất cả TX + GK + CK đạt `'DAT'` -> `'DAT'`, ngược lại có ít nhất một `'CHUA_DAT'` -> `'CHUA_DAT'`.
 */
export function computeSubjectTermResult(
  columns: GradebookColumn[],
  scores: GradebookScoreCell[],
  evaluationMode: EvaluationMode
): GradebookStudentResult {
  const incomplete: GradebookStudentResult = {
    average: null,
    commentValue: null,
    complete: false,
  };

  const txColumns = columns
    .filter((col) => isRegularGradebookColumn(col))
    .slice()
    .sort((a, b) => a.ordinal - b.ordinal);
  const gkColumn = columns.find((col) => col.kind === 'MIDTERM');
  const ckColumn = columns.find((col) => col.kind === 'FINAL');

  if (
    txColumns.length === 0 ||
    !gkColumn ||
    !ckColumn ||
    txColumns.some((col) => col.assessmentId === null) ||
    gkColumn.assessmentId === null ||
    ckColumn.assessmentId === null
  ) {
    return incomplete;
  }

  const findCell = (assessmentId: number, attempt: 1 | 2): GradebookScoreCell | undefined =>
    scores.find((cell) => cell.assessmentId === assessmentId && cell.attempt === attempt);

  const txEffective = txColumns.map((col) =>
    resolveEffectivePeriodicScore(findCell(col.assessmentId!, 1), undefined, evaluationMode)
  );
  const gkEffective = resolveEffectivePeriodicScore(
    findCell(gkColumn.assessmentId, 1),
    findCell(gkColumn.assessmentId, 2),
    evaluationMode
  );
  const ckEffective = resolveEffectivePeriodicScore(
    findCell(ckColumn.assessmentId, 1),
    findCell(ckColumn.assessmentId, 2),
    evaluationMode
  );

  if (txEffective.some((v) => v === null) || gkEffective === null || ckEffective === null) {
    return incomplete;
  }

  if (evaluationMode === 'COMMENT') {
    const allItems = [...txEffective, gkEffective, ckEffective] as CommentGrade[];
    const commentValue: CommentGrade = allItems.every((item) => item === 'DAT') ? 'DAT' : 'CHUA_DAT';
    return {
      average: null,
      commentValue,
      complete: true,
    };
  }

  const numericTx = txEffective as number[];
  const gk = gkEffective as number;
  const ck = ckEffective as number;
  const sumTx = numericTx.reduce((acc, item) => acc + item, 0);
  const average = roundHalfUp1(sumTx + 2 * gk + 3 * ck, numericTx.length + 5);

  return {
    average,
    commentValue: null,
    complete: true,
  };
}

/**
 * ĐTB môn cả năm = `(ĐTB_HK1 + 2 * ĐTB_HK2) / 3` làm tròn 1 chữ số thập phân.
 */
export function computeSubjectYearAverage(hk1: number | null, hk2: number | null): number | null {
  if (
    typeof hk1 !== 'number' ||
    typeof hk2 !== 'number' ||
    !Number.isFinite(hk1) ||
    !Number.isFinite(hk2)
  ) {
    return null;
  }
  return roundHalfUp1(hk1 + 2 * hk2, 3);
}

/**
 * Kết quả môn cả năm cho cả môn điểm và môn nhận xét (môn nhận xét cả năm lấy kết quả HK2).
 */
export function computeSubjectYearResult(
  evaluationMode: EvaluationMode,
  hk1?: GradebookStudentResult | null,
  hk2?: GradebookStudentResult | null
): GradebookStudentResult {
  if (!hk2 || !hk2.complete) {
    return { average: null, commentValue: null, complete: false };
  }
  if (evaluationMode === 'COMMENT') {
    return {
      average: null,
      commentValue: hk2.commentValue,
      complete: hk2.commentValue !== null,
    };
  }
  if (!hk1 || !hk1.complete || hk1.average === null || hk2.average === null) {
    return { average: null, commentValue: null, complete: false };
  }
  const average = computeSubjectYearAverage(hk1.average, hk2.average);
  return {
    average,
    commentValue: null,
    complete: average !== null,
  };
}

export interface SubjectResultForClassification {
  evaluationMode: EvaluationMode;
  average: number | null;
  commentValue: CommentGrade | null;
  complete?: boolean;
}

export interface Tt22ClassificationOptions {
  scoreSubjectsRequired?: number;
  excellenceScore?: number;
  excellenceSubjectsRequired?: number;
}

const LEVEL_ASCENDING: readonly Tt22Level[] = ['CHUA_DAT', 'DAT', 'KHA', 'TOT'];

function levelOrdinal(level: Tt22Level): number {
  return LEVEL_ASCENDING.indexOf(level);
}

function isEligibleScoreDistribution(
  scores: number[],
  minEach: number,
  atLeast: number,
  requiredCount: number
): boolean {
  return (
    scores.every((score) => score >= minEach) &&
    scores.filter((score) => score >= atLeast).length >= requiredCount
  );
}

function classifyOrdinaryLearningLevel(
  subjects: SubjectResultForClassification[],
  scoreSubjectsRequired: number
): Tt22Level {
  const scores = subjects
    .filter((s) => s.evaluationMode === 'SCORE')
    .map((s) => s.average as number);
  const commentFailures = subjects.filter(
    (s) => s.evaluationMode === 'COMMENT' && s.commentValue === 'CHUA_DAT'
  ).length;

  if (commentFailures === 0 && isEligibleScoreDistribution(scores, 6.5, 8.0, scoreSubjectsRequired)) {
    return 'TOT';
  }
  if (commentFailures === 0 && isEligibleScoreDistribution(scores, 5.0, 6.5, scoreSubjectsRequired)) {
    return 'KHA';
  }
  if (commentFailures <= 1 && isEligibleScoreDistribution(scores, 3.5, 5.0, scoreSubjectsRequired)) {
    return 'DAT';
  }
  return 'CHUA_DAT';
}

/**
 * Xếp loại kết quả học tập và danh hiệu thi đua theo TT22 Điều 9 (bao gồm quy tắc điều chỉnh
 * hạ bậc do duy nhất 1 môn tại Khoản 2 Điểm đ) và Điều 15 (`HS_XUAT_SAC`, `HS_GIOI`).
 * Khớp tuyệt đối 100% với `Tt22Calculator.java` & 5 học sinh mẫu trong `tinh-tay.md`.
 */
export function computeLearningLevelAndTitle(
  subjects: SubjectResultForClassification[],
  conductResult: Tt22Level | null,
  options: Tt22ClassificationOptions = {}
): { learningResult: Tt22Level | null; title: StudentTitle } {
  if (subjects.length === 0) {
    return { learningResult: null, title: null };
  }

  const hasIncomplete = subjects.some((sub) => {
    if (sub.complete === false) return true;
    if (sub.evaluationMode === 'COMMENT') {
      return sub.commentValue !== 'DAT' && sub.commentValue !== 'CHUA_DAT';
    }
    return typeof sub.average !== 'number' || !Number.isFinite(sub.average);
  });

  if (hasIncomplete) {
    return { learningResult: null, title: null };
  }

  const scoreSubjectsRequired = options.scoreSubjectsRequired ?? 6;
  const excellenceScore = options.excellenceScore ?? 9.0;
  const excellenceSubjectsRequired = options.excellenceSubjectsRequired ?? 6;

  let learningResult = classifyOrdinaryLearningLevel(subjects, scoreSubjectsRequired);
  const ordinaryOrd = levelOrdinal(learningResult);

  // Điều 9 Khoản 2 Điểm đ: nếu do duy nhất 1 môn làm giảm từ 2 mức trở lên so với Tốt/Khá -> nâng 1 bậc từ mức thông thường
  if (ordinaryOrd < levelOrdinal('KHA')) {
    for (let index = 0; index < subjects.length; index += 1) {
      const revised = subjects.slice();
      const current = subjects[index];
      revised[index] =
        current.evaluationMode === 'COMMENT'
          ? { evaluationMode: 'COMMENT', average: null, commentValue: 'DAT', complete: true }
          : { evaluationMode: 'SCORE', average: 10, commentValue: null, complete: true };

      const possible = classifyOrdinaryLearningLevel(revised, scoreSubjectsRequired);
      const possibleOrd = levelOrdinal(possible);
      if (possibleOrd >= levelOrdinal('KHA') && possibleOrd - ordinaryOrd >= 2) {
        learningResult = LEVEL_ASCENDING[ordinaryOrd + 1];
        break;
      }
    }
  }

  let title: StudentTitle = null;
  if (learningResult === 'TOT' && conductResult === 'TOT') {
    const excellentCount = subjects.filter(
      (sub) => sub.evaluationMode === 'SCORE' && typeof sub.average === 'number' && sub.average >= excellenceScore
    ).length;
    title = excellentCount >= excellenceSubjectsRequired ? 'HS_XUAT_SAC' : 'HS_GIOI';
  }

  return { learningResult, title };
}

/**
 * Xếp loại rèn luyện cả năm từ HK1 & HK2 theo TT22 Điều 8.
 */
export function computeYearConduct(
  hk1Conduct: Tt22Level | null,
  hk2Conduct: Tt22Level | null
): Tt22Level | null {
  if (!hk1Conduct || !hk2Conduct) {
    return null;
  }
  switch (hk2Conduct) {
    case 'TOT':
      return levelOrdinal(hk1Conduct) >= levelOrdinal('KHA') ? 'TOT' : 'KHA';
    case 'KHA':
      return hk1Conduct === 'CHUA_DAT' ? 'DAT' : 'KHA';
    case 'DAT':
      return hk1Conduct === 'TOT' ? 'KHA' : 'DAT';
    case 'CHUA_DAT':
      return 'CHUA_DAT';
  }
}

/**
 * Xét lên lớp cuối năm theo TT22 Điều 12 (nghỉ quá 45 buổi không được lên lớp).
 */
export function computePromotionStatus(
  learningResult: Tt22Level | null,
  conductResult: Tt22Level | null,
  totalAbsences: number,
  maxAbsences = 45
): PromotionStatus {
  if (!learningResult || !conductResult) {
    return null;
  }
  if (totalAbsences > maxAbsences) {
    return 'O_LAI';
  }
  if (conductResult === 'CHUA_DAT') {
    return 'REN_LUYEN_HE';
  }
  return learningResult === 'CHUA_DAT' ? 'KIEM_TRA_LAI' : 'LEN_LOP';
}

function escapeHtml(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) return '';
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatComponentItem(val: number | CommentGrade | null | undefined): string {
  if (val === null || val === undefined) return '—';
  if (val === 'DAT') return 'Đ';
  if (val === 'CHUA_DAT') return 'CĐ';
  return typeof val === 'number' && Number.isFinite(val) ? val.toFixed(1) : '—';
}

function formatSubjectCellResult(
  mode: EvaluationMode,
  average: number | null | undefined,
  commentValue: CommentGrade | null | undefined,
  complete = true
): string {
  if (!complete) return '—';
  if (mode === 'COMMENT') {
    if (commentValue === 'DAT') return 'Đạt';
    if (commentValue === 'CHUA_DAT') return 'Chưa đạt';
    return '—';
  }
  return formatScoreNumber(average);
}

function findSubjectTerm(subject: TranscriptSubjectRow, termNumber: number): TranscriptSubjectTerm | undefined {
  return subject.terms.find((t) => t.termNumber === termNumber);
}

function findSummaryTerm(year: TranscriptYear, termNumber: number): TranscriptTermSummary | undefined {
  return year.terms.find((t) => t.termNumber === termNumber);
}

function formatDateVi(isoOrDate: string | null | undefined): string {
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
  }).format(parsed);
}

/**
 * Sinh tài liệu HTML UTF-8 chuẩn khổ A4 tự chứa (`@page { size: A4; margin: 14mm; }`)
 * phục vụ xem trước / in Học bạ THPT (lưu PDF từ hộp thoại in trình duyệt).
 */
export function renderTranscriptPrintHtml(
  transcript: StudentTranscriptResponse,
  academicYearId?: number
): string {
  const selectedYears =
    academicYearId !== undefined
      ? transcript.years.filter((year) => year.academicYearId === academicYearId)
      : transcript.years.slice(0, 3);

  const student = transcript.student;

  const yearSectionsHtml = selectedYears
    .map((year, idx) => {
      const hk1Summary = findSummaryTerm(year, 1);
      const hk2Summary = findSummaryTerm(year, 2);

      const visibleSubjects = year.subjects.filter((subject) => subject.subjectId !== 'CHUYEN_DE');
      const subjectRowsHtml = visibleSubjects
        .map((subject, sIdx) => {
          const hk1 = findSubjectTerm(subject, 1);
          const hk2 = findSubjectTerm(subject, 2);

          const hk1Items = [
            ...(hk1?.txScores ?? []),
            ...(hk1?.chuyenDeScore != null ? [hk1.chuyenDeScore] : []),
          ];
          const hk2Items = [
            ...(hk2?.txScores ?? []),
            ...(hk2?.chuyenDeScore != null ? [hk2.chuyenDeScore] : []),
          ];
          const hk1Tx =
            hk1Items.length > 0 ? hk1Items.map((item) => formatComponentItem(item)).join('; ') : '—';
          const hk2Tx =
            hk2Items.length > 0 ? hk2Items.map((item) => formatComponentItem(item)).join('; ') : '—';

          return `
            <tr>
              <td class="center">${sIdx + 1}</td>
              <td>${escapeHtml(subject.subjectName)}</td>
              <td class="center">${subject.evaluationMode === 'COMMENT' ? 'Nhận xét' : 'Tính điểm'}</td>
              <td class="center">${escapeHtml(hk1Tx)}</td>
              <td class="center">${escapeHtml(formatComponentItem(hk1?.gkScore))}</td>
              <td class="center">${escapeHtml(formatComponentItem(hk1?.ckScore))}</td>
              <td class="center bold">${escapeHtml(
                formatSubjectCellResult(subject.evaluationMode, hk1?.average, hk1?.commentValue, hk1?.complete ?? false)
              )}</td>
              <td class="center">${escapeHtml(hk2Tx)}</td>
              <td class="center">${escapeHtml(formatComponentItem(hk2?.gkScore))}</td>
              <td class="center">${escapeHtml(formatComponentItem(hk2?.ckScore))}</td>
              <td class="center bold">${escapeHtml(
                formatSubjectCellResult(subject.evaluationMode, hk2?.average, hk2?.commentValue, hk2?.complete ?? false)
              )}</td>
              <td class="center bold highlight">${escapeHtml(
                formatSubjectCellResult(
                  subject.evaluationMode,
                  subject.year.average,
                  subject.year.commentValue,
                  subject.year.complete
                )
              )}</td>
            </tr>
          `;
        })
        .join('');

      const signoffLine =
        year.signoff.status === 'SIGNED'
          ? `Đã ký duyệt điện tử nội bộ (Phiên bản ${year.signoff.revision}) — Người ký: ${escapeHtml(
              year.signoff.signedByName || 'Hiệu trưởng'
            )} (${escapeHtml(formatDateVi(year.signoff.signedAt))})`
          : `${escapeHtml(formatSignoffStatus(year.signoff.status))} (Phiên bản ${year.signoff.revision})`;

      return `
        <section class="year-sheet ${idx > 0 ? 'page-break' : ''}">
          <div class="doc-header">
            <div class="header-left">
              <div class="org-upper">SỞ GIÁO DỤC VÀ ĐÀO TẠO TP. HỒ CHÍ MINH</div>
              <div class="org-school">TRƯỜNG THPT PHAN VĂN HỚN</div>
              <div class="org-line"></div>
            </div>
            <div class="header-right">
              <div class="nation-upper">CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</div>
              <div class="nation-motto">Độc lập - Tự do - Hạnh phúc</div>
              <div class="org-line"></div>
            </div>
          </div>

          <div class="doc-title-wrap">
            <h1 class="doc-title">HỌC BẠ TRUNG HỌC PHỔ THÔNG</h1>
            <div class="doc-subtitle">
              Năm học: <strong>${escapeHtml(year.academicYearName)}</strong> · Lớp: <strong>${escapeHtml(
        year.className
      )}</strong> (Khối ${escapeHtml(year.grade)})
            </div>
            <div class="doc-norm">(Thực hiện theo Thông tư số 22/2021/TT-BGDĐT của Bộ Giáo dục và Đào tạo)</div>
          </div>

          <div class="student-meta">
            <div><span>Họ và tên học sinh:</span> <strong>${escapeHtml(student.fullName)}</strong></div>
            <div><span>Ngày sinh:</span> <strong>${escapeHtml(formatDateVi(student.dateOfBirth))}</strong></div>
            <div><span>Mã học sinh:</span> <strong>${escapeHtml(student.studentCode)}</strong></div>
            <div><span>Mã định danh Bộ GD&amp;ĐT:</span> <strong>${escapeHtml(
              student.moetStudentId || '—'
            )}</strong></div>
          </div>

          <h2 class="section-heading">I. KẾT QUẢ HỌC TẬP CÁC MÔN HỌC VÀ HOẠT ĐỘNG GIÁO DỤC</h2>
          <table class="hb-table">
            <thead>
              <tr>
                <th rowspan="2" style="width: 34px;">TT</th>
                <th rowspan="2" style="width: 175px;">Môn học / Hoạt động giáo dục</th>
                <th rowspan="2" style="width: 68px;">Hình thức</th>
                <th colspan="4">Học kỳ I</th>
                <th colspan="4">Học kỳ II</th>
                <th rowspan="2" style="width: 72px;">ĐTB Cả năm</th>
              </tr>
              <tr>
                <th>TX</th>
                <th style="width: 40px;">GK</th>
                <th style="width: 40px;">CK</th>
                <th style="width: 56px;">ĐTB HK I</th>
                <th>TX</th>
                <th style="width: 40px;">GK</th>
                <th style="width: 40px;">CK</th>
                <th style="width: 56px;">ĐTB HK II</th>
              </tr>
            </thead>
            <tbody>
              ${subjectRowsHtml}
            </tbody>
          </table>

          <h2 class="section-heading">II. TỔNG HỢP KẾT QUẢ GIÁO DỤC</h2>
          <table class="hb-table summary-table">
            <thead>
              <tr>
                <th style="width: 130px;">Giai đoạn</th>
                <th style="width: 95px;">Kết quả học tập</th>
                <th style="width: 95px;">Kết quả rèn luyện</th>
                <th style="width: 145px;">Danh hiệu thi đua</th>
                <th style="width: 115px;">Nghỉ học (P / KP)</th>
                <th>Nhận xét của Giáo viên chủ nhiệm</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td class="bold">Học kỳ I</td>
                <td class="center bold">${escapeHtml(formatTt22Level(hk1Summary?.learningResult))}</td>
                <td class="center bold">${escapeHtml(formatTt22Level(hk1Summary?.conductResult))}</td>
                <td class="center">${escapeHtml(formatStudentTitle(hk1Summary?.title ?? null))}</td>
                <td class="center">${escapeHtml(hk1Summary?.excusedAbsences ?? 0)} / ${escapeHtml(
        hk1Summary?.unexcusedAbsences ?? 0
      )}</td>
                <td>${escapeHtml(hk1Summary?.homeroomComment || '—')}</td>
              </tr>
              <tr>
                <td class="bold">Học kỳ II</td>
                <td class="center bold">${escapeHtml(formatTt22Level(hk2Summary?.learningResult))}</td>
                <td class="center bold">${escapeHtml(formatTt22Level(hk2Summary?.conductResult))}</td>
                <td class="center">${escapeHtml(formatStudentTitle(hk2Summary?.title ?? null))}</td>
                <td class="center">${escapeHtml(hk2Summary?.excusedAbsences ?? 0)} / ${escapeHtml(
        hk2Summary?.unexcusedAbsences ?? 0
      )}</td>
                <td>${escapeHtml(hk2Summary?.homeroomComment || '—')}</td>
              </tr>
              <tr class="annual-row">
                <td class="bold">Cả năm</td>
                <td class="center bold">${escapeHtml(formatTt22Level(year.annual.learningResult))}</td>
                <td class="center bold">${escapeHtml(formatTt22Level(year.annual.conductResult))}</td>
                <td class="center bold">${escapeHtml(formatStudentTitle(year.annual.title))}</td>
                <td class="center">${escapeHtml(year.annual.excusedAbsences ?? 0)} / ${escapeHtml(
        year.annual.unexcusedAbsences ?? 0
      )}</td>
                <td>${escapeHtml(year.annual.homeroomComment || '—')}</td>
              </tr>
            </tbody>
          </table>

          <div class="promotion-box">
            <div><strong>Quyết định cuối năm học:</strong> ${escapeHtml(
              formatPromotionStatus(year.annual.promotionStatus)
            )}</div>
            <div class="signoff-meta"><strong>Trạng thái ký duyệt:</strong> ${signoffLine}</div>
          </div>

          <div class="signature-grid">
            <div class="sig-col">
              <div class="sig-role">GIÁO VIÊN CHỦ NHIỆM</div>
              <div class="sig-note">(Ký và ghi rõ họ tên)</div>
              <div class="sig-space"></div>
              <div class="sig-name">${escapeHtml(year.homeroomTeacherName || '')}</div>
            </div>
            <div class="sig-col">
              <div class="sig-date">TP. Hồ Chí Minh, ngày ${escapeHtml(
                year.signoff.signedAt ? formatDateVi(year.signoff.signedAt) : '...... / ...... / 20......'
              )}</div>
              <div class="sig-role">HIỆU TRƯỞNG</div>
              <div class="sig-note">(Ký tên, đóng dấu / phê duyệt số)</div>
              <div class="sig-space">
                ${
                  year.signoff.status === 'SIGNED'
                    ? `<div class="digital-stamp">ĐÃ KÝ DUYỆT · REV ${year.signoff.revision}</div>`
                    : ''
                }
              </div>
              <div class="sig-name">${escapeHtml(year.signoff.signedByName || '')}</div>
            </div>
          </div>
        </section>
      `;
    })
    .join('');

  const emptyHtml =
    selectedYears.length === 0
      ? `<p style="text-align:center;margin-top:40px;">Chưa có dữ liệu học bạ cho năm học được chọn.</p>`
      : yearSectionsHtml;

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Học bạ THPT - ${escapeHtml(student.fullName)} (${escapeHtml(student.studentCode)})</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      font-family: "Times New Roman", Times, serif;
      font-size: 11.5pt;
      line-height: 1.38;
      color: #111827;
      background: #ffffff;
    }
    .year-sheet {
      max-width: 182mm;
      margin: 0 auto 20px auto;
      padding: 2mm 0;
    }
    .page-break {
      page-break-before: always;
      break-before: page;
    }
    .doc-header {
      display: flex;
      justify-content: space-between;
      gap: 16px;
      margin-bottom: 10px;
    }
    .header-left, .header-right {
      text-align: center;
      flex: 1;
    }
    .org-upper, .nation-upper {
      font-size: 10.5pt;
      font-weight: 600;
      text-transform: uppercase;
    }
    .org-school {
      font-size: 11pt;
      font-weight: 700;
      text-transform: uppercase;
    }
    .nation-motto {
      font-size: 11pt;
      font-weight: 700;
    }
    .org-line {
      width: 96px;
      height: 1px;
      background: #111827;
      margin: 4px auto 0 auto;
    }
    .doc-title-wrap {
      text-align: center;
      margin: 10px 0 12px 0;
    }
    .doc-title {
      margin: 0;
      font-size: 15.5pt;
      font-weight: 700;
      letter-spacing: 0.4px;
    }
    .doc-subtitle {
      margin-top: 3px;
      font-size: 11.5pt;
    }
    .doc-norm {
      font-size: 10pt;
      font-style: italic;
      color: #374151;
    }
    .student-meta {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 4px 18px;
      padding: 8px 10px;
      border: 1px solid #9ca3af;
      margin-bottom: 10px;
      font-size: 11pt;
    }
    .section-heading {
      font-size: 11pt;
      font-weight: 700;
      margin: 10px 0 5px 0;
      text-transform: uppercase;
    }
    .hb-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 10.2pt;
      margin-bottom: 8px;
    }
    .hb-table th, .hb-table td {
      border: 1px solid #374151;
      padding: 4px 5px;
      vertical-align: middle;
    }
    .hb-table th {
      background: #f3f4f6;
      font-weight: 700;
      text-align: center;
    }
    .center { text-align: center; }
    .bold { font-weight: 700; }
    .highlight { background: #f9fafb; }
    .annual-row td { background: #f9fafb; }
    .promotion-box {
      border: 1px solid #9ca3af;
      padding: 6px 10px;
      margin: 8px 0 12px 0;
      font-size: 10.5pt;
    }
    .signoff-meta {
      margin-top: 2px;
      font-size: 10pt;
      color: #374151;
    }
    .signature-grid {
      display: flex;
      justify-content: space-between;
      margin-top: 10px;
      page-break-inside: avoid;
    }
    .sig-col {
      width: 46%;
      text-align: center;
    }
    .sig-date {
      font-style: italic;
      font-size: 10.5pt;
      margin-bottom: 2px;
    }
    .sig-role {
      font-weight: 700;
      font-size: 11pt;
    }
    .sig-note {
      font-size: 9.5pt;
      font-style: italic;
      color: #4b5563;
    }
    .sig-space {
      min-height: 54px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .digital-stamp {
      border: 1.5px solid #b91c1c;
      color: #b91c1c;
      padding: 3px 10px;
      font-size: 9.5pt;
      font-weight: 700;
      letter-spacing: 0.3px;
    }
    .sig-name {
      font-weight: 700;
      font-size: 11pt;
    }
    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .year-sheet { margin-bottom: 0; }
    }
  </style>
</head>
<body>
  ${emptyHtml}
</body>
</html>`;
}
