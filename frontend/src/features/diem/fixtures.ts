import { ApiError, type PaginatedData } from '@/types/api';
import type { Principal } from '@/types/auth';
import {
  computeLearningLevelAndTitle,
  computePromotionStatus,
  computeSubjectTermResult,
  computeSubjectYearResult,
  computeYearConduct,
  getTxCountForPeriods,
  renderTranscriptPrintHtml,
  resolveEffectivePeriodicScore,
  type SubjectResultForClassification,
} from './tt22Utils';
import type {
  AbsenceType,
  ClassResultsView,
  ClassStudentTermResultRow,
  ClassSubjectMeta,
  CommentGrade,
  CreateScoreChangePayload,
  EvaluationMode,
  GradebookColumn,
  GradebookPermissions,
  GradebookScoreCell,
  GradebookStatus,
  GradebookStudentRow,
  GradingDemoClassOption,
  GradingDemoStudentOption,
  GradingDemoSubjectOption,
  GradingDemoTermOption,
  GradingDemoYearOption,
  ResolveScoreChangePayload,
  SaveGradebookScoresPayload,
  ScoreChangeItem,
  ScoreChangeListParams,
  SignoffStatus,
  StudentTranscriptResponse,
  TranscriptSignoff,
  TranscriptSubjectRow,
  TranscriptSubjectTerm,
  TranscriptTermSummary,
  TranscriptYear,
  Tt22Gradebook,
  Tt22Level,
  UpdateConductPayload,
  UpdateGradebookStatusPayload,
} from './types';

export const FIXTURE_GRADING_YEARS: readonly GradingDemoYearOption[] = [
  { id: 1, name: '2024–2025', isCurrent: false },
  { id: 2, name: '2025–2026', isCurrent: false },
  { id: 3, name: '2026–2027', isCurrent: true },
];

export const FIXTURE_GRADING_TERMS: readonly GradingDemoTermOption[] = [
  { id: 1, academicYearId: 1, termNumber: 1, name: 'Học kỳ I (2024–2025)', isCurrent: false },
  { id: 2, academicYearId: 1, termNumber: 2, name: 'Học kỳ II (2024–2025)', isCurrent: false },
  { id: 3, academicYearId: 2, termNumber: 1, name: 'Học kỳ I (2025–2026)', isCurrent: false },
  { id: 4, academicYearId: 2, termNumber: 2, name: 'Học kỳ II (2025–2026)', isCurrent: false },
  { id: 5, academicYearId: 3, termNumber: 1, name: 'Học kỳ I (2026–2027)', isCurrent: true },
  { id: 6, academicYearId: 3, termNumber: 2, name: 'Học kỳ II (2026–2027)', isCurrent: false },
];

export const FIXTURE_GRADING_CLASSES: readonly GradingDemoClassOption[] = [
  { id: 1, academicYearId: 3, name: '12A1', grade: 12, homeroomTeacherName: 'Cô Trần Thị Bích' },
  { id: 2, academicYearId: 3, name: '12A2', grade: 12, homeroomTeacherName: 'Thầy Lê Hoàng Nam' },
  { id: 3, academicYearId: 3, name: '11A1', grade: 11, homeroomTeacherName: 'Cô Phạm Thu Hà' },
  { id: 4, academicYearId: 3, name: '10A1', grade: 10, homeroomTeacherName: 'Thầy Võ Minh Khôi' },
  { id: 12, academicYearId: 3, name: '12A1', grade: 12, homeroomTeacherName: 'Cô Trần Thị Bích' },
];

export const FIXTURE_GRADING_SUBJECTS: readonly GradingDemoSubjectOption[] = [
  { id: 'TOAN', name: 'Toán', evaluationMode: 'SCORE', periodsPerYear: 105, txCount: 4 },
  { id: 'NGU_VAN', name: 'Ngữ văn', evaluationMode: 'SCORE', periodsPerYear: 105, txCount: 4 },
  { id: 'TIENG_ANH', name: 'Tiếng Anh', evaluationMode: 'SCORE', periodsPerYear: 105, txCount: 4 },
  { id: 'VAT_LI', name: 'Vật lí', evaluationMode: 'SCORE', periodsPerYear: 70, txCount: 3 },
  { id: 'LICH_SU', name: 'Lịch sử', evaluationMode: 'SCORE', periodsPerYear: 52, txCount: 3 },
  {
    id: 'GDQP_AN',
    name: 'Giáo dục quốc phòng và an ninh',
    evaluationMode: 'SCORE',
    periodsPerYear: 35,
    txCount: 2,
  },
  { id: 'GDTC', name: 'Giáo dục thể chất', evaluationMode: 'COMMENT', periodsPerYear: 70, txCount: 2 },
  {
    id: 'HDTN',
    name: 'Hoạt động trải nghiệm, hướng nghiệp',
    evaluationMode: 'COMMENT',
    periodsPerYear: 105,
    txCount: 2,
  },
  { id: 'TIN_HOC', name: 'Tin học', evaluationMode: 'SCORE', periodsPerYear: 70, txCount: 3 },
];

const CORE_SUBJECT_IDS = [
  'TOAN',
  'NGU_VAN',
  'TIENG_ANH',
  'VAT_LI',
  'LICH_SU',
  'GDQP_AN',
  'GDTC',
  'HDTN',
] as const;

const SUBJECT_ALIAS_MAP: Record<string, GradingDemoSubjectOption> = {
  MATH: FIXTURE_GRADING_SUBJECTS[0],
  VAN: FIXTURE_GRADING_SUBJECTS[1],
  LITERATURE: FIXTURE_GRADING_SUBJECTS[1],
  ANH: FIXTURE_GRADING_SUBJECTS[2],
  NGOAI_NGU: FIXTURE_GRADING_SUBJECTS[2],
  ENGLISH: FIXTURE_GRADING_SUBJECTS[2],
  LY: FIXTURE_GRADING_SUBJECTS[3],
  VAT_LY: FIXTURE_GRADING_SUBJECTS[3],
  PHYSICS: FIXTURE_GRADING_SUBJECTS[3],
  SU: FIXTURE_GRADING_SUBJECTS[4],
  HISTORY: FIXTURE_GRADING_SUBJECTS[4],
  GDQP: FIXTURE_GRADING_SUBJECTS[5],
  THE_DUC: FIXTURE_GRADING_SUBJECTS[6],
  TIN: FIXTURE_GRADING_SUBJECTS[8],
  HOA_HOC: { id: 'HOA_HOC', name: 'Hóa học', evaluationMode: 'SCORE', periodsPerYear: 70, txCount: 3 },
  SINH_HOC: { id: 'SINH_HOC', name: 'Sinh học', evaluationMode: 'SCORE', periodsPerYear: 70, txCount: 3 },
  DIA_LI: { id: 'DIA_LI', name: 'Địa lí', evaluationMode: 'SCORE', periodsPerYear: 70, txCount: 3 },
  GDKT_PL: {
    id: 'GDKT_PL',
    name: 'Giáo dục kinh tế và pháp luật',
    evaluationMode: 'SCORE',
    periodsPerYear: 70,
    txCount: 3,
  },
};

export const FIXTURE_GRADING_STUDENTS: readonly GradingDemoStudentOption[] = [
  {
    id: 1,
    studentCode: 'DEMO-HS-001',
    moetStudentId: '7900000001',
    fullName: 'Nguyễn Minh Anh',
    dateOfBirth: '2009-03-14',
    classId: 1,
    className: '12A1',
  },
  {
    id: 14,
    studentCode: 'DEMO-HS-002',
    moetStudentId: '7900000002',
    fullName: 'Lê Quốc Bảo',
    dateOfBirth: '2009-07-22',
    classId: 1,
    className: '12A1',
  },
  {
    id: 13,
    studentCode: 'DEMO-HS-013',
    moetStudentId: '7900000013',
    fullName: 'Phạm Ngọc Minh Châu',
    dateOfBirth: '2009-05-19',
    classId: 1,
    className: '12A1',
  },
  {
    id: 15,
    studentCode: 'DEMO-HS-003',
    moetStudentId: '7900000003',
    fullName: 'Trần Hoàng Khang',
    dateOfBirth: '2009-09-08',
    classId: 1,
    className: '12A1',
  },
  {
    id: 16,
    studentCode: 'DEMO-HS-004',
    moetStudentId: '7900000004',
    fullName: 'Võ Thị Thanh Thảo',
    dateOfBirth: '2009-11-12',
    classId: 1,
    className: '12A1',
  },
  {
    id: 17,
    studentCode: 'DEMO-HS-005',
    moetStudentId: '7900000005',
    fullName: 'Đặng Gia Huy',
    dateOfBirth: '2009-02-25',
    classId: 1,
    className: '12A1',
  },
  {
    id: 18,
    studentCode: 'DEMO-HS-006',
    moetStudentId: '7900000006',
    fullName: 'Hoàng Mai Phương',
    dateOfBirth: '2009-06-30',
    classId: 1,
    className: '12A1',
  },
  {
    id: 19,
    studentCode: 'DEMO-HS-007',
    moetStudentId: '7900000007',
    fullName: 'Bùi Tuấn Kiệt',
    dateOfBirth: '2009-08-17',
    classId: 1,
    className: '12A1',
  },
  {
    id: 20,
    studentCode: 'DEMO-HS-008',
    moetStudentId: '7900000008',
    fullName: 'Đỗ Khánh Linh',
    dateOfBirth: '2009-12-03',
    classId: 1,
    className: '12A1',
  },
];

interface StoredGradebookRecord {
  classId: number;
  className: string;
  termId: number;
  termNumber: 1 | 2;
  academicYearId: number;
  subjectId: string;
  subjectName: string;
  evaluationMode: EvaluationMode;
  periodsPerYear: number;
  txCount: 2 | 3 | 4;
  status: GradebookStatus;
  version: number;
  lockedAt: string | null;
  publishedAt: string | null;
  columns: GradebookColumn[];
  students: GradebookStudentRow[];
}

interface StoredTermConductRecord {
  studentId: number;
  termNumber: 1 | 2;
  academicYearId: number;
  conductResult: Tt22Level | null;
  excusedAbsences: number;
  unexcusedAbsences: number;
  homeroomComment: string | null;
  version: number;
  lockedAt: string | null;
}

interface HistoricalSubjectSeed {
  subjectId: string;
  hk1Tx?: Array<number | CommentGrade>;
  hk1Gk?: number | CommentGrade;
  hk1Ck?: number | CommentGrade;
  hk1Avg: number | null;
  hk1Comment: CommentGrade | null;
  hk2Tx?: Array<number | CommentGrade>;
  hk2Gk?: number | CommentGrade;
  hk2Ck?: number | CommentGrade;
  hk2Avg: number | null;
  hk2Comment: CommentGrade | null;
}

interface StoredHistoricalYearRecord {
  studentId: number;
  academicYearId: number;
  academicYearName: string;
  classId: number;
  className: string;
  grade: number;
  homeroomTeacherName: string;
  subjects: HistoricalSubjectSeed[];
  hk1Conduct: Tt22Level;
  hk2Conduct: Tt22Level;
  hk1Absences: [number, number];
  hk2Absences: [number, number];
  hk1Comment: string;
  hk2Comment: string;
  annualComment: string;
  signoff: TranscriptSignoff;
}

export const FIXTURE_SCORE_ID_BASE = 9000;
export const FIXTURE_SCORE_CHANGE_ID_BASE = 9500;

let nextScoreId = FIXTURE_SCORE_ID_BASE;
let nextAssessmentId = 5100;
let nextScoreChangeId = FIXTURE_SCORE_CHANGE_ID_BASE;

let gradebookStore = new Map<string, StoredGradebookRecord>();
let conductStore = new Map<string, StoredTermConductRecord>();
let signoffStore = new Map<string, TranscriptSignoff>();
let historicalYearStore: StoredHistoricalYearRecord[] = [];
let scoreChangeStore: ScoreChangeItem[] = [];

function allocScoreId(): number {
  const id = nextScoreId;
  nextScoreId += 1;
  return id;
}

function allocAssessmentId(): number {
  const id = nextAssessmentId;
  nextAssessmentId += 1;
  return id;
}

function allocScoreChangeId(): number {
  const id = nextScoreChangeId;
  nextScoreChangeId += 1;
  return id;
}

export function isFixtureScoreId(scoreId: number): boolean {
  if (scoreId >= FIXTURE_SCORE_ID_BASE) {
    return true;
  }
  for (const book of gradebookStore.values()) {
    for (const row of book.students) {
      if (row.scores.some((cell) => cell.scoreId === scoreId)) {
        return true;
      }
    }
  }
  return false;
}

export function isFixtureScoreChangeId(id: number): boolean {
  return id >= FIXTURE_SCORE_CHANGE_ID_BASE || scoreChangeStore.some((item) => item.id === id);
}

function normalizeClassKey(classId: number): number {
  return classId === 12 ? 1 : classId;
}

function resolveTermMeta(termId: number): { termNumber: 1 | 2; academicYearId: number } {
  const found = FIXTURE_GRADING_TERMS.find((t) => t.id === termId);
  if (found) {
    return { termNumber: found.termNumber, academicYearId: found.academicYearId };
  }
  // Khi backend thật trên 8080 trả termId=1 (HK1 năm hiện hành) hoặc termId=2 (HK2 năm hiện hành)
  return {
    termNumber: termId % 2 === 0 ? 2 : 1,
    academicYearId: 3,
  };
}

function canonicalTermSlot(termId: number): string {
  const found = FIXTURE_GRADING_TERMS.find((t) => t.id === termId);
  // Đồng bộ dữ liệu năm hiện hành: nếu UI gọi termId=1 (từ DB cũ) hoặc termId=5 (theo hợp đồng), cùng mở sổ HK1 lớp hiện hành
  if (termId === 1 || termId === 5) return 'Y3-T1';
  if (termId === 2 || termId === 6) return 'Y3-T2';
  if (found) return `Y${found.academicYearId}-T${found.termNumber}`;
  return `Y3-T${termId % 2 === 0 ? 2 : 1}`;
}

function gradebookMapKey(classId: number, subjectId: string, termId: number): string {
  return `${normalizeClassKey(classId)}:${subjectId.toUpperCase()}:${canonicalTermSlot(termId)}`;
}

function conductMapKey(studentId: number, academicYearId: number, termNumber: 1 | 2): string {
  return `${studentId}:Y${academicYearId}:T${termNumber}`;
}

function signoffMapKey(studentId: number, academicYearId: number): string {
  return `${studentId}:Y${academicYearId}`;
}

function resolveSubjectMeta(subjectId: string): GradingDemoSubjectOption {
  const upper = subjectId.trim().toUpperCase();
  const direct = FIXTURE_GRADING_SUBJECTS.find((s) => s.id === upper);
  if (direct) return direct;
  const alias = SUBJECT_ALIAS_MAP[upper];
  if (alias) {
    return { ...alias, id: upper };
  }
  return {
    id: upper,
    name: subjectId,
    evaluationMode: 'SCORE',
    periodsPerYear: 70,
    txCount: 3,
  };
}

function resolveClassMeta(classId: number): GradingDemoClassOption {
  const found = FIXTURE_GRADING_CLASSES.find((c) => c.id === classId);
  if (found) return found;
  return {
    id: classId,
    academicYearId: 3,
    name: `Lớp ${classId}`,
    grade: 12,
    homeroomTeacherName: 'Cô Trần Thị Bích',
  };
}

function getViewerRoles(viewer?: Principal | null): Set<string> {
  if (!viewer) return new Set<string>();
  return new Set(viewer.grants.map((g) => g.roleId));
}

function hasAnyRole(roles: Set<string>, targets: readonly string[]): boolean {
  return targets.some((r) => roles.has(r));
}

function computeGradebookPermissions(
  status: GradebookStatus,
  viewer?: Principal | null
): GradebookPermissions {
  if (!viewer) {
    return {
      canInitialize: status === 'UNINITIALIZED',
      canEditScores: status === 'OPEN',
      canLock: status === 'OPEN',
      canReopen: status === 'LOCKED' || status === 'PUBLISHED',
      canPublish: status === 'LOCKED',
    };
  }

  const roles = getViewerRoles(viewer);
  const isGiaoVu = hasAnyRole(roles, ['giao_vu']);
  const isTeacher = hasAnyRole(roles, ['gv_bomon', 'teacher', 'to_truong', 'to_pho']);

  return {
    canInitialize: status === 'UNINITIALIZED' && (isTeacher || isGiaoVu),
    canEditScores: status === 'OPEN' && isTeacher,
    canLock: status === 'OPEN' && isGiaoVu,
    canReopen: (status === 'LOCKED' || status === 'PUBLISHED') && isGiaoVu,
    canPublish: status === 'LOCKED' && isGiaoVu,
  };
}

function ensureStaffViewer(viewer?: Principal | null): void {
  if (!viewer) return;
  const roles = getViewerRoles(viewer);
  if (
    !hasAnyRole(roles, [
      'principal',
      'hieu_truong',
      'pho_hieu_truong',
      'giao_vu',
      'gv_chunhiem',
      'gv_bomon',
      'teacher',
      'to_truong',
      'to_pho',
      'admin',
    ])
  ) {
    throw new ApiError(403, 'Bạn không có quyền truy cập sổ điểm lớp.');
  }
}

function buildColumns(txCount: 2 | 3 | 4, initialized: boolean, termNumber: 1 | 2): GradebookColumn[] {
  const columns: GradebookColumn[] = [];
  for (let i = 1; i <= txCount; i += 1) {
    columns.push({
      assessmentId: initialized ? allocAssessmentId() : null,
      key: `TX${i}`,
      kind: 'TX',
      ordinal: i,
      title: `TX${i}`,
      scheduledDate: null,
      maxAttempts: 1,
    });
  }
  columns.push({
    assessmentId: initialized ? allocAssessmentId() : null,
    key: 'GK',
    kind: 'MIDTERM',
    ordinal: 1,
    title: 'Giữa kỳ',
    scheduledDate: termNumber === 1 ? '2026-11-02' : '2027-03-10',
    maxAttempts: 2,
  });
  columns.push({
    assessmentId: initialized ? allocAssessmentId() : null,
    key: 'CK',
    kind: 'FINAL',
    ordinal: 1,
    title: 'Cuối kỳ',
    scheduledDate: termNumber === 1 ? '2026-12-22' : '2027-05-12',
    maxAttempts: 2,
  });
  return columns;
}

interface SeedCellSpec {
  val?: number | CommentGrade | null;
  absence?: AbsenceType;
  reason?: string | null;
  l2?: number | CommentGrade | null;
}

interface SeedRowSpec {
  tx: Array<number | CommentGrade | null>;
  gk?: SeedCellSpec | number | CommentGrade | null;
  ck?: SeedCellSpec | number | CommentGrade | null;
}

function normalizeSeedPeriodic(
  input: SeedCellSpec | number | CommentGrade | null | undefined
): SeedCellSpec {
  if (input === null || input === undefined) {
    return { val: null, absence: 'NONE', reason: null };
  }
  if (typeof input === 'number' || input === 'DAT' || input === 'CHUA_DAT') {
    return { val: input, absence: 'NONE', reason: null };
  }
  return input;
}

function createScoreCell(
  assessmentId: number,
  attempt: 1 | 2,
  mode: EvaluationMode,
  rawVal: number | CommentGrade | null | undefined,
  absenceType: AbsenceType = 'NONE',
  absenceReason: string | null = null
): GradebookScoreCell {
  const isComment = mode === 'COMMENT';
  return {
    scoreId: allocScoreId(),
    assessmentId,
    attempt,
    value: !isComment && typeof rawVal === 'number' ? rawVal : null,
    commentValue:
      isComment && (rawVal === 'DAT' || rawVal === 'CHUA_DAT') ? rawVal : null,
    absenceType,
    absenceReason: absenceType === 'NONE' ? null : absenceReason,
    version: 0,
  };
}

function buildStudentRowFromSeed(
  student: GradingDemoStudentOption,
  columns: GradebookColumn[],
  mode: EvaluationMode,
  seed: SeedRowSpec | undefined
): GradebookStudentRow {
  const scores: GradebookScoreCell[] = [];

  if (seed) {
    const txCols = columns.filter((c) => c.kind === 'TX').sort((a, b) => a.ordinal - b.ordinal);
    txCols.forEach((col, idx) => {
      const txVal = seed.tx[idx];
      if (col.assessmentId !== null && txVal !== null && txVal !== undefined) {
        scores.push(createScoreCell(col.assessmentId, 1, mode, txVal));
      }
    });

    const gkCol = columns.find((c) => c.kind === 'MIDTERM');
    const gkSpec = normalizeSeedPeriodic(seed.gk);
    if (gkCol?.assessmentId) {
      if (
        (gkSpec.absence && gkSpec.absence !== 'NONE') ||
        (gkSpec.val !== null && gkSpec.val !== undefined)
      ) {
        scores.push(
          createScoreCell(
            gkCol.assessmentId,
            1,
            mode,
            gkSpec.absence && gkSpec.absence !== 'NONE' ? null : gkSpec.val,
            gkSpec.absence ?? 'NONE',
            gkSpec.reason ?? null
          )
        );
      }
      if (gkSpec.l2 !== null && gkSpec.l2 !== undefined) {
        scores.push(createScoreCell(gkCol.assessmentId, 2, mode, gkSpec.l2));
      }
    }

    const ckCol = columns.find((c) => c.kind === 'FINAL');
    const ckSpec = normalizeSeedPeriodic(seed.ck);
    if (ckCol?.assessmentId) {
      if (
        (ckSpec.absence && ckSpec.absence !== 'NONE') ||
        (ckSpec.val !== null && ckSpec.val !== undefined)
      ) {
        scores.push(
          createScoreCell(
            ckCol.assessmentId,
            1,
            mode,
            ckSpec.absence && ckSpec.absence !== 'NONE' ? null : ckSpec.val,
            ckSpec.absence ?? 'NONE',
            ckSpec.reason ?? null
          )
        );
      }
      if (ckSpec.l2 !== null && ckSpec.l2 !== undefined) {
        scores.push(createScoreCell(ckCol.assessmentId, 2, mode, ckSpec.l2));
      }
    }
  }

  return {
    studentId: student.id,
    studentCode: student.studentCode,
    fullName: student.fullName,
    scores,
    result: computeSubjectTermResult(columns, scores, mode),
  };
}

/**
 * Dữ liệu mẫu HK1 & HK2 năm 2026–2027 (Lớp 12A1) khớp chính xác 5 học sinh tính tay trong `tinh-tay.md`
 * cùng học sinh demo `1`, `13`, `14` để tài khoản `student` / `guardian` luôn có điểm công bố & học bạ 3 năm.
 */
function buildYear3Seeds(): Record<
  string,
  {
    hk1Status: GradebookStatus;
    hk2Status: GradebookStatus;
    hk1: Record<number, SeedRowSpec>;
    hk2: Record<number, SeedRowSpec>;
  }
> {
  return {
    TOAN: {
      // Môn mặc định đầu tiên đang OPEN ở HK1 để GVBM nhập điểm trực tiếp, đánh dấu vắng & nhập thi bù L2!
      hk1Status: 'OPEN',
      hk2Status: 'PUBLISHED',
      hk1: {
        // HS1 (id 1): (36 + 18 + 27)/9 = 9.0
        1: { tx: [9, 9, 10, 8], gk: 9, ck: 9 },
        // HS2 (id 14): ĐTB cả năm 8.6 (HK1 8.6, HK2 8.6)
        14: { tx: [8, 9, 9, 8], gk: 8, ck: 9 },
        // id 13 (Phạm Ngọc Minh Châu): Giỏi
        13: { tx: [8, 8, 9, 8], gk: 8.5, ck: 8.5 },
        // HS3 (id 15): Khá — minh họa đã thi bù GK có phép ở Toán
        15: {
          tx: [7, 7, 8, 7],
          gk: { absence: 'EXCUSED', reason: 'Dự thi phong trào cấp trường', l2: 7.5 },
          ck: 7.5,
        },
        // id 16: GK vắng có phép CHỜ thi bù ngay trong sổ Toán OPEN để GVBM nhập L2!
        16: {
          tx: [8, 7, 8, 8],
          gk: { absence: 'EXCUSED', reason: 'Nghỉ ốm có đơn xin phép phụ huynh' },
          ck: 8,
        },
        // HS4 (id 17): GK vắng không phép tính 0 ngay trên bảng Toán -> (26 + 0 + 24)/9 = 5.6
        17: {
          tx: [7, 6, 7, 6],
          gk: { absence: 'UNEXCUSED', reason: 'Vắng kiểm tra không phép' },
          ck: 8,
        },
        // HS5 (id 18): CK vắng có phép chưa thi bù -> thiếu ĐTB HK1 & Cả năm (khớp tinh-tay.md HS5!)
        18: {
          tx: [7, 8, 8, 9],
          gk: 7,
          ck: { absence: 'EXCUSED', reason: 'Nghỉ ốm có giấy xác nhận bệnh viện, chờ thi bù' },
        },
        19: { tx: [7, 7, 8, 7], gk: 7.5, ck: 7.5 },
        20: { tx: [8, 8, 9, 8], gk: 8.5, ck: 8.5 },
      },
      hk2: {
        // HS1: (37 + 18 + 30)/9 = 9.4 -> CN (9.0 + 2*9.4)/3 = 9.3
        1: { tx: [9, 9, 9, 10], gk: 9, ck: 10 },
        14: { tx: [9, 8, 9, 8], gk: 8.5, ck: 8.5 },
        13: { tx: [8, 9, 8, 9], gk: 8.5, ck: 8.5 },
        15: { tx: [7, 8, 7, 8], gk: 7.5, ck: 7.5 },
        16: { tx: [8, 7, 8, 8], gk: 7.5, ck: 8 },
        17: { tx: [5, 5, 5, 5], gk: 5, ck: 5 },
        // HS5 HK2: (32 + 16 + 24)/9 = 8.0
        18: { tx: [8, 8, 8, 8], gk: 8, ck: 8 },
        19: { tx: [8, 7, 8, 8], gk: 7.5, ck: 8 },
        20: { tx: [9, 8, 8, 9], gk: 8.5, ck: 8.5 },
      },
    },
    VAT_LI: {
      hk1Status: 'PUBLISHED',
      hk2Status: 'PUBLISHED',
      hk1: {
        // HS1: CN 9.0
        1: { tx: [9, 9, 9], gk: 9, ck: 9 },
        // HS2 (tinh-tay.md dòng HS2): (25 + 2*7 + 3*9)/8 = 8.25 -> 8.3
        14: { tx: [8, 9, 8], gk: 7, ck: 9 },
        13: { tx: [8, 8, 8], gk: 8, ck: 8.5 },
        15: { tx: [7, 8, 7], gk: 7.5, ck: 7.5 },
        16: { tx: [8, 7, 8], gk: 7.5, ck: 8 },
        17: { tx: [5, 5, 6], gk: 5, ck: 5.5 },
        18: { tx: [8, 8, 8], gk: 8, ck: 8 },
        19: { tx: [7, 7, 7], gk: 7, ck: 7.5 },
        20: { tx: [8, 9, 8], gk: 8, ck: 8.5 },
      },
      hk2: {
        1: { tx: [9, 9, 9], gk: 9, ck: 9 },
        // HS2 (tinh-tay.md): (26 + 2*8 + 3*8)/8 = 8.25 -> 8.3 -> CN 8.3
        14: { tx: [9, 9, 8], gk: 8, ck: 8 },
        13: { tx: [8, 9, 8], gk: 8.5, ck: 8.5 },
        15: { tx: [7, 7, 8], gk: 7.5, ck: 7.5 },
        16: { tx: [8, 8, 7], gk: 7.5, ck: 8 },
        17: { tx: [5, 5, 6], gk: 5, ck: 5.5 },
        18: { tx: [8, 8, 8], gk: 8, ck: 8 },
        19: { tx: [7, 8, 7], gk: 7.5, ck: 7.5 },
        20: { tx: [8, 8, 9], gk: 8.5, ck: 8.5 },
      },
    },
    GDQP_AN: {
      hk1Status: 'PUBLISHED',
      hk2Status: 'PUBLISHED',
      hk1: {
        // HS1: CN 9.4
        1: { tx: [9, 10], gk: 9, ck: 9.5 },
        14: { tx: [8, 8], gk: 8, ck: 8 },
        13: { tx: [8, 9], gk: 8, ck: 8.5 },
        // HS3 (tinh-tay.md dòng HS3): GK vắng có phép, thi bù 6 -> (15 + 2*6 + 3*8)/7 = 7.3
        15: {
          tx: [7, 8],
          gk: { absence: 'EXCUSED', reason: 'Nghỉ ốm có giấy phép', l2: 6 },
          ck: 8,
        },
        16: { tx: [7, 8], gk: 7.5, ck: 8 },
        // HS4 (tinh-tay.md dòng HS4): GK vắng không phép, chưa thi bù -> (15 + 0 + 18)/7 = 4.7
        17: {
          tx: [8, 7],
          gk: { absence: 'UNEXCUSED', reason: 'Vắng kiểm tra không phép' },
          ck: 6,
        },
        18: { tx: [8, 8], gk: 8, ck: 8 },
        19: { tx: [7, 7], gk: 7, ck: 7.5 },
        20: { tx: [8, 8], gk: 8.5, ck: 8.5 },
      },
      hk2: {
        1: { tx: [9, 10], gk: 9.5, ck: 9.5 },
        14: { tx: [8, 8], gk: 8, ck: 8 },
        13: { tx: [8, 9], gk: 8.5, ck: 8.5 },
        // HS3 HK2: (14 + 14 + 21)/7 = 7.0 -> CN (7.3 + 14.0)/3 = 7.1
        15: { tx: [7, 7], gk: 7, ck: 7 },
        16: { tx: [8, 8], gk: 7.5, ck: 8 },
        // HS4 HK2: (12 + 12 + 18)/7 = 6.0 -> CN (4.7 + 12.0)/3 = 5.6
        17: { tx: [6, 6], gk: 6, ck: 6 },
        18: { tx: [8, 8], gk: 8, ck: 8 },
        19: { tx: [7, 8], gk: 7.5, ck: 7.5 },
        20: { tx: [8, 9], gk: 8.5, ck: 8.5 },
      },
    },
    NGU_VAN: {
      hk1Status: 'PUBLISHED',
      hk2Status: 'PUBLISHED',
      hk1: {
        1: { tx: [9, 9, 9, 9], gk: 9, ck: 9.5 },
        14: { tx: [8, 9, 9, 8], gk: 8.5, ck: 9 },
        13: { tx: [9, 8, 9, 8], gk: 8.5, ck: 8.5 },
        15: { tx: [6.5, 6.5, 6.5, 6.5], gk: 6.5, ck: 6.5 },
        16: { tx: [7, 7.5, 8, 7.5], gk: 7.5, ck: 7.5 },
        17: { tx: [6, 6, 6, 6], gk: 6, ck: 6.5 },
        18: { tx: [8, 8, 8, 8], gk: 8, ck: 8 },
        19: { tx: [7, 7, 7.5, 7.5], gk: 7, ck: 7.5 },
        20: { tx: [8, 8.5, 8, 8.5], gk: 8, ck: 8.5 },
      },
      hk2: {
        1: { tx: [9, 9, 9, 9], gk: 9, ck: 9 },
        14: { tx: [9, 8.5, 9, 8.5], gk: 8.5, ck: 9 },
        13: { tx: [8.5, 9, 8.5, 9], gk: 8.5, ck: 9 },
        15: { tx: [6.5, 6.5, 6.5, 6.5], gk: 6.5, ck: 6.5 },
        16: { tx: [7.5, 8, 7.5, 8], gk: 7.5, ck: 8 },
        17: { tx: [6, 6.5, 6, 6.5], gk: 6, ck: 6.5 },
        18: { tx: [8, 8, 8, 8], gk: 8, ck: 8 },
        19: { tx: [7.5, 7, 7.5, 7.5], gk: 7.5, ck: 7.5 },
        20: { tx: [8.5, 8, 8.5, 8.5], gk: 8.5, ck: 8.5 },
      },
    },
    TIENG_ANH: {
      hk1Status: 'PUBLISHED',
      hk2Status: 'PUBLISHED',
      hk1: {
        1: { tx: [9, 9.5, 9, 9.5], gk: 9, ck: 9.5 },
        // HS2: 1 môn >= 9.0 (9.2) như tinh-tay.md!
        14: { tx: [9, 9, 9.5, 9], gk: 9, ck: 9.5 },
        13: { tx: [9, 9, 9, 9], gk: 9, ck: 9 },
        // HS3: 1 môn >= 8.0 (8.2)
        15: { tx: [8, 8, 8.5, 8], gk: 8, ck: 8.5 },
        16: { tx: [8, 8, 7.5, 8], gk: 8, ck: 8 },
        17: { tx: [6.5, 6.5, 6.5, 6.5], gk: 6.5, ck: 6.5 },
        18: { tx: [8, 8, 8, 8], gk: 8, ck: 8 },
        19: { tx: [7.5, 7.5, 7.5, 7.5], gk: 7.5, ck: 7.5 },
        20: { tx: [8.5, 8.5, 8, 8.5], gk: 8.5, ck: 8.5 },
      },
      hk2: {
        1: { tx: [9, 9.5, 9, 9.5], gk: 9.5, ck: 9 },
        14: { tx: [9, 9.5, 9, 9], gk: 9, ck: 9.5 },
        13: { tx: [9, 9, 9, 9], gk: 9, ck: 9 },
        15: { tx: [8, 8.5, 8, 8], gk: 8, ck: 8.5 },
        16: { tx: [8, 8, 8, 8], gk: 8, ck: 8 },
        17: { tx: [6.5, 6.5, 6.5, 6.5], gk: 6.5, ck: 7 },
        18: { tx: [8, 8, 8, 8], gk: 8, ck: 8 },
        19: { tx: [7.5, 8, 7.5, 8], gk: 7.5, ck: 8 },
        20: { tx: [8.5, 8.5, 8.5, 8.5], gk: 8.5, ck: 8.5 },
      },
    },
    LICH_SU: {
      // Môn LOCKED ở HK1 để Giáo vụ có thể bấm PUBLISH ngay, hoặc GVBM gửi yêu cầu sửa điểm sau khóa!
      hk1Status: 'LOCKED',
      hk2Status: 'PUBLISHED',
      hk1: {
        1: { tx: [9, 9.5, 9], gk: 9.5, ck: 9 },
        14: { tx: [8, 8, 8.5], gk: 8, ck: 8 },
        13: { tx: [8, 8.5, 8], gk: 8, ck: 8.5 },
        15: { tx: [7, 7, 6.5], gk: 6.5, ck: 7 },
        16: { tx: [7.5, 7.5, 7.5], gk: 7.5, ck: 7.5 },
        17: { tx: [7, 7.5, 7], gk: 7, ck: 7.5 },
        18: { tx: [8, 8, 8], gk: 8, ck: 8 },
        19: { tx: [7, 7.5, 7], gk: 7, ck: 7.5 },
        20: { tx: [8, 8, 8.5], gk: 8, ck: 8.5 },
      },
      hk2: {
        1: { tx: [9.5, 9, 9.5], gk: 9, ck: 9.5 },
        14: { tx: [8, 8, 8.5], gk: 8, ck: 8 },
        13: { tx: [8.5, 8, 8.5], gk: 8.5, ck: 8.5 },
        15: { tx: [7, 6.5, 7], gk: 7, ck: 6.5 },
        16: { tx: [7.5, 8, 7.5], gk: 7.5, ck: 8 },
        17: { tx: [7.5, 7, 7.5], gk: 7.5, ck: 7.5 },
        18: { tx: [8, 8, 8], gk: 8, ck: 8 },
        19: { tx: [7.5, 7, 7.5], gk: 7.5, ck: 7.5 },
        20: { tx: [8, 8.5, 8.5], gk: 8.5, ck: 8.5 },
      },
    },
    GDTC: {
      hk1Status: 'PUBLISHED',
      hk2Status: 'PUBLISHED',
      hk1: {
        1: { tx: ['DAT', 'DAT'], gk: 'DAT', ck: 'DAT' },
        14: { tx: ['DAT', 'DAT'], gk: 'DAT', ck: 'DAT' },
        13: { tx: ['DAT', 'DAT'], gk: 'DAT', ck: 'DAT' },
        15: { tx: ['DAT', 'DAT'], gk: 'DAT', ck: 'DAT' },
        16: { tx: ['DAT', 'DAT'], gk: 'DAT', ck: 'DAT' },
        17: { tx: ['DAT', 'DAT'], gk: 'DAT', ck: 'DAT' },
        18: { tx: ['DAT', 'DAT'], gk: 'DAT', ck: 'DAT' },
        19: { tx: ['DAT', 'DAT'], gk: 'DAT', ck: 'DAT' },
        20: { tx: ['DAT', 'DAT'], gk: 'DAT', ck: 'DAT' },
      },
      hk2: {
        1: { tx: ['DAT', 'DAT'], gk: 'DAT', ck: 'DAT' },
        14: { tx: ['DAT', 'DAT'], gk: 'DAT', ck: 'DAT' },
        13: { tx: ['DAT', 'DAT'], gk: 'DAT', ck: 'DAT' },
        15: { tx: ['DAT', 'DAT'], gk: 'DAT', ck: 'DAT' },
        16: { tx: ['DAT', 'DAT'], gk: 'DAT', ck: 'DAT' },
        17: { tx: ['DAT', 'DAT'], gk: 'DAT', ck: 'DAT' },
        18: { tx: ['DAT', 'DAT'], gk: 'DAT', ck: 'DAT' },
        19: { tx: ['DAT', 'DAT'], gk: 'DAT', ck: 'DAT' },
        20: { tx: ['DAT', 'DAT'], gk: 'DAT', ck: 'DAT' },
      },
    },
    HDTN: {
      // Môn nhận xét đang OPEN ở HK1 (đã đủ ô Đạt/Chưa đạt) để GVBM thử chọn Đạt/Chưa đạt và Giáo vụ khóa sổ ngay!
      hk1Status: 'OPEN',
      hk2Status: 'PUBLISHED',
      hk1: {
        1: { tx: ['DAT', 'DAT'], gk: 'DAT', ck: 'DAT' },
        14: { tx: ['DAT', 'DAT'], gk: 'DAT', ck: 'DAT' },
        13: { tx: ['DAT', 'DAT'], gk: 'DAT', ck: 'DAT' },
        15: { tx: ['DAT', 'DAT'], gk: 'DAT', ck: 'DAT' },
        16: { tx: ['DAT', 'DAT'], gk: 'DAT', ck: 'DAT' },
        // HS4 (id 17): 1 môn nhận xét Chưa đạt -> Học tập Đạt (theo tinh-tay.md!)
        17: { tx: ['DAT', 'CHUA_DAT'], gk: 'DAT', ck: 'DAT' },
        18: { tx: ['DAT', 'DAT'], gk: 'DAT', ck: 'DAT' },
        19: { tx: ['DAT', 'DAT'], gk: 'DAT', ck: 'DAT' },
        20: { tx: ['DAT', 'DAT'], gk: 'DAT', ck: 'DAT' },
      },
      hk2: {
        1: { tx: ['DAT', 'DAT'], gk: 'DAT', ck: 'DAT' },
        14: { tx: ['DAT', 'DAT'], gk: 'DAT', ck: 'DAT' },
        13: { tx: ['DAT', 'DAT'], gk: 'DAT', ck: 'DAT' },
        15: { tx: ['DAT', 'DAT'], gk: 'DAT', ck: 'DAT' },
        16: { tx: ['DAT', 'DAT'], gk: 'DAT', ck: 'DAT' },
        17: { tx: ['DAT', 'DAT'], gk: 'CHUA_DAT', ck: 'DAT' },
        18: { tx: ['DAT', 'DAT'], gk: 'DAT', ck: 'DAT' },
        19: { tx: ['DAT', 'DAT'], gk: 'DAT', ck: 'DAT' },
        20: { tx: ['DAT', 'DAT'], gk: 'DAT', ck: 'DAT' },
      },
    },
  };
}

function buildHistoricalSubjectsForStudent(baseScore: number, excellent: boolean): HistoricalSubjectSeed[] {
  const high = (offset: number) => Math.min(9.8, Math.round((baseScore + offset) * 10) / 10);
  return [
    {
      subjectId: 'TOAN',
      hk1Tx: [high(0), high(0.2), high(0.1), high(0)],
      hk1Gk: high(0),
      hk1Ck: high(0.2),
      hk1Avg: high(0.1),
      hk1Comment: null,
      hk2Tx: [high(0.1), high(0.3), high(0.2), high(0.1)],
      hk2Gk: high(0.2),
      hk2Ck: high(0.3),
      hk2Avg: high(0.2),
      hk2Comment: null,
    },
    {
      subjectId: 'NGU_VAN',
      hk1Tx: [high(-0.1), high(0), high(0.1), high(0)],
      hk1Gk: high(0),
      hk1Ck: high(0.1),
      hk1Avg: high(0),
      hk1Comment: null,
      hk2Tx: [high(0), high(0.1), high(0.1), high(0.2)],
      hk2Gk: high(0.1),
      hk2Ck: high(0.2),
      hk2Avg: high(0.1),
      hk2Comment: null,
    },
    {
      subjectId: 'TIENG_ANH',
      hk1Tx: [high(0.1), high(0.2), high(0.1), high(0.2)],
      hk1Gk: high(0.2),
      hk1Ck: high(0.3),
      hk1Avg: high(0.2),
      hk1Comment: null,
      hk2Tx: [high(0.2), high(0.2), high(0.3), high(0.2)],
      hk2Gk: high(0.3),
      hk2Ck: high(0.3),
      hk2Avg: high(0.3),
      hk2Comment: null,
    },
    {
      subjectId: 'VAT_LI',
      hk1Tx: [high(0), high(0.1), high(0)],
      hk1Gk: high(0),
      hk1Ck: high(0.1),
      hk1Avg: high(0.1),
      hk1Comment: null,
      hk2Tx: [high(0.1), high(0.2), high(0.1)],
      hk2Gk: high(0.1),
      hk2Ck: high(0.2),
      hk2Avg: high(0.2),
      hk2Comment: null,
    },
    {
      subjectId: 'LICH_SU',
      hk1Tx: [high(-0.1), high(0), high(0)],
      hk1Gk: high(0),
      hk1Ck: high(0),
      hk1Avg: excellent ? Math.max(9.0, high(0)) : high(-0.1),
      hk1Comment: null,
      hk2Tx: [high(0), high(0.1), high(0)],
      hk2Gk: high(0.1),
      hk2Ck: high(0.1),
      hk2Avg: excellent ? Math.max(9.0, high(0.1)) : high(0),
      hk2Comment: null,
    },
    {
      subjectId: 'GDQP_AN',
      hk1Tx: [high(0), high(0.2)],
      hk1Gk: high(0.1),
      hk1Ck: high(0.2),
      hk1Avg: excellent ? Math.max(9.0, high(0.1)) : high(0.1),
      hk1Comment: null,
      hk2Tx: [high(0.2), high(0.2)],
      hk2Gk: high(0.2),
      hk2Ck: high(0.2),
      hk2Avg: excellent ? Math.max(9.1, high(0.2)) : high(0.2),
      hk2Comment: null,
    },
    {
      subjectId: 'GDTC',
      hk1Tx: ['DAT', 'DAT'],
      hk1Gk: 'DAT',
      hk1Ck: 'DAT',
      hk1Avg: null,
      hk1Comment: 'DAT',
      hk2Tx: ['DAT', 'DAT'],
      hk2Gk: 'DAT',
      hk2Ck: 'DAT',
      hk2Avg: null,
      hk2Comment: 'DAT',
    },
    {
      subjectId: 'HDTN',
      hk1Tx: ['DAT', 'DAT'],
      hk1Gk: 'DAT',
      hk1Ck: 'DAT',
      hk1Avg: null,
      hk1Comment: 'DAT',
      hk2Tx: ['DAT', 'DAT'],
      hk2Gk: 'DAT',
      hk2Ck: 'DAT',
      hk2Avg: null,
      hk2Comment: 'DAT',
    },
  ];
}

function seedInitialState(): void {
  nextScoreId = FIXTURE_SCORE_ID_BASE;
  nextAssessmentId = 5100;
  nextScoreChangeId = FIXTURE_SCORE_CHANGE_ID_BASE;
  gradebookStore = new Map();
  conductStore = new Map();
  signoffStore = new Map();
  historicalYearStore = [];
  scoreChangeStore = [];

  const year3Seeds = buildYear3Seeds();

  for (const subjectId of CORE_SUBJECT_IDS) {
    const meta = resolveSubjectMeta(subjectId);
    const seed = year3Seeds[subjectId];

    // HK1 (canonical Y3-T1, termId=5)
    const hk1Cols = buildColumns(meta.txCount, true, 1);
    const hk1Rows = FIXTURE_GRADING_STUDENTS.map((s) =>
      buildStudentRowFromSeed(s, hk1Cols, meta.evaluationMode, seed.hk1[s.id])
    );
    gradebookStore.set(`1:${subjectId}:Y3-T1`, {
      classId: 1,
      className: '12A1',
      termId: 5,
      termNumber: 1,
      academicYearId: 3,
      subjectId,
      subjectName: meta.name,
      evaluationMode: meta.evaluationMode,
      periodsPerYear: meta.periodsPerYear,
      txCount: meta.txCount,
      status: seed.hk1Status,
      version: 3,
      lockedAt:
        seed.hk1Status === 'LOCKED' || seed.hk1Status === 'PUBLISHED'
          ? '2026-11-20T10:30:00Z'
          : null,
      publishedAt: seed.hk1Status === 'PUBLISHED' ? '2026-11-22T08:00:00Z' : null,
      columns: hk1Cols,
      students: hk1Rows,
    });

    // HK2 (canonical Y3-T2, termId=6)
    const hk2Cols = buildColumns(meta.txCount, true, 2);
    const hk2Rows = FIXTURE_GRADING_STUDENTS.map((s) =>
      buildStudentRowFromSeed(s, hk2Cols, meta.evaluationMode, seed.hk2[s.id])
    );
    gradebookStore.set(`1:${subjectId}:Y3-T2`, {
      classId: 1,
      className: '12A1',
      termId: 6,
      termNumber: 2,
      academicYearId: 3,
      subjectId,
      subjectName: meta.name,
      evaluationMode: meta.evaluationMode,
      periodsPerYear: meta.periodsPerYear,
      txCount: meta.txCount,
      status: seed.hk2Status,
      version: 2,
      lockedAt: '2027-05-18T10:00:00Z',
      publishedAt: '2027-05-20T08:30:00Z',
      columns: hk2Cols,
      students: hk2Rows,
    });
  }

  // TIN_HOC chưa khởi tạo (UNINITIALIZED) để kiểm thử POST /initialize
  const tinMeta = resolveSubjectMeta('TIN_HOC');
  gradebookStore.set('1:TIN_HOC:Y3-T1', {
    classId: 1,
    className: '12A1',
    termId: 5,
    termNumber: 1,
    academicYearId: 3,
    subjectId: 'TIN_HOC',
    subjectName: tinMeta.name,
    evaluationMode: 'SCORE',
    periodsPerYear: tinMeta.periodsPerYear,
    txCount: tinMeta.txCount,
    status: 'UNINITIALIZED',
    version: 0,
    lockedAt: null,
    publishedAt: null,
    columns: buildColumns(tinMeta.txCount, false, 1),
    students: FIXTURE_GRADING_STUDENTS.map((s) => ({
      studentId: s.id,
      studentCode: s.studentCode,
      fullName: s.fullName,
      scores: [],
      result: { average: null, commentValue: null, complete: false },
    })),
  });

  // Rèn luyện & nhận xét GVCN năm 2026–2027 cho 9 học sinh
  const conductDefaults: Record<
    number,
    {
      hk1: Tt22Level;
      hk2: Tt22Level;
      abs1: [number, number];
      abs2: [number, number];
      cmt1: string;
      cmt2: string;
    }
  > = {
    1: {
      hk1: 'TOT',
      hk2: 'TOT',
      abs1: [0, 0],
      abs2: [0, 0],
      cmt1: 'Chăm ngoan, gương mẫu, dẫn đầu phong trào học tập lớp 12A1.',
      cmt2: 'Giữ vững thành tích xuất sắc, tích cực hỗ trợ bạn bè ôn thi tốt nghiệp.',
    },
    14: {
      hk1: 'TOT',
      hk2: 'TOT',
      abs1: [1, 0],
      abs2: [0, 0],
      cmt1: 'Ý thức tổ chức kỷ luật tốt, chủ động trong các môn Khoa học tự nhiên.',
      cmt2: 'Hoàn thành tốt nhiệm vụ học tập và rèn luyện cuối cấp.',
    },
    13: {
      hk1: 'TOT',
      hk2: 'TOT',
      abs1: [1, 0],
      abs2: [1, 0],
      cmt1: 'Nề nếp tốt, tích cực tham gia hoạt động Đoàn trường.',
      cmt2: 'Tiến bộ đều ở tất cả các môn học.',
    },
    15: {
      hk1: 'TOT',
      hk2: 'TOT',
      abs1: [2, 0],
      abs2: [1, 0],
      cmt1: 'Nghiêm túc hoàn thành bài kiểm tra bù sau đợt nghỉ ốm có phép.',
      cmt2: 'Chăm chỉ, hòa đồng với tập thể lớp.',
    },
    16: {
      hk1: 'TOT',
      hk2: 'TOT',
      abs1: [1, 0],
      abs2: [0, 0],
      cmt1: 'Ngoan hiền, đang chờ bố trí lịch kiểm tra bù môn Vật lí.',
      cmt2: 'Cố gắng vươn lên trong học tập.',
    },
    17: {
      hk1: 'TOT',
      hk2: 'TOT',
      abs1: [1, 1],
      abs2: [0, 0],
      cmt1: 'Cần khắc phục tình trạng vắng kiểm tra không phép và rèn thêm kỹ năng hoạt động nhóm.',
      cmt2: 'Có chuyển biến tích cực hơn trong học kỳ II.',
    },
    18: {
      hk1: 'KHA',
      hk2: 'TOT',
      abs1: [3, 0],
      abs2: [0, 0],
      cmt1: 'Nghỉ điều trị bệnh dài ngày cuối kỳ I, cần hoàn thành bài thi bổ sung.',
      cmt2: 'Sức khỏe ổn định, bắt kịp nhịp độ học tập của lớp.',
    },
    19: {
      hk1: 'KHA',
      hk2: 'KHA',
      abs1: [2, 0],
      abs2: [1, 0],
      cmt1: 'Thực hiện đúng nội quy nhà trường, cần phát biểu sôi nổi hơn.',
      cmt2: 'Duy trì lực học Khá ổn định.',
    },
    // id 20 (Đỗ Khánh Linh): Học tập TOT nhưng HK1 rèn luyện KHA -> nếu GVCN nâng lên TOT sẽ đạt HS_GIOI!
    20: {
      hk1: 'KHA',
      hk2: 'TOT',
      abs1: [1, 0],
      abs2: [0, 0],
      cmt1: 'Học lực giỏi đều các môn, cần đi sinh hoạt dưới cờ đúng giờ hơn.',
      cmt2: 'Khắc phục tốt hạn chế, tích cực trong công tác lớp.',
    },
  };

  for (const student of FIXTURE_GRADING_STUDENTS) {
    const cfg = conductDefaults[student.id];
    conductStore.set(conductMapKey(student.id, 3, 1), {
      studentId: student.id,
      termNumber: 1,
      academicYearId: 3,
      conductResult: cfg.hk1,
      excusedAbsences: cfg.abs1[0],
      unexcusedAbsences: cfg.abs1[1],
      homeroomComment: cfg.cmt1,
      version: 2,
      lockedAt: null,
    });
    conductStore.set(conductMapKey(student.id, 3, 2), {
      studentId: student.id,
      termNumber: 2,
      academicYearId: 3,
      conductResult: cfg.hk2,
      excusedAbsences: cfg.abs2[0],
      unexcusedAbsences: cfg.abs2[1],
      homeroomComment: cfg.cmt2,
      version: 1,
      lockedAt: null,
    });

    // Năm lớp 12 (academicYearId=3) mặc định UNSIGNED để Hiệu trưởng ký duyệt học bạ
    signoffStore.set(signoffMapKey(student.id, 3), {
      revision: 1,
      status: 'UNSIGNED',
      signedBy: null,
      signedByName: null,
      signedAt: null,
    });

    // Dữ liệu lịch sử Lớp 10 (2024–2025) & Lớp 11 (2025–2026) đã ký duyệt (SIGNED)
    const isExcellent = student.id === 1;
    const base10 = student.id === 1 ? 9.1 : student.id === 17 ? 6.2 : student.id === 15 ? 7.2 : 8.2;
    const base11 = student.id === 1 ? 9.2 : student.id === 17 ? 6.4 : student.id === 15 ? 7.4 : 8.4;

    historicalYearStore.push(
      {
        studentId: student.id,
        academicYearId: 1,
        academicYearName: '2024–2025',
        classId: 4,
        className: '10A1',
        grade: 10,
        homeroomTeacherName: 'Thầy Võ Minh Khôi',
        subjects: buildHistoricalSubjectsForStudent(base10, isExcellent),
        hk1Conduct: 'TOT',
        hk2Conduct: 'TOT',
        hk1Absences: [0, 0],
        hk2Absences: [1, 0],
        hk1Comment: 'Hòa nhập nhanh với môi trường THPT, chấp hành tốt nội quy.',
        hk2Comment: 'Hoàn thành tốt chương trình lớp 10.',
        annualComment: 'Đủ điều kiện lên lớp 11, ý thức rèn luyện tốt.',
        signoff: {
          revision: 1,
          status: 'SIGNED',
          signedBy: 2,
          signedByName: 'ThS. Nguyễn Văn Hòa — Hiệu trưởng',
          signedAt: '2025-05-28T09:15:00Z',
        },
      },
      {
        studentId: student.id,
        academicYearId: 2,
        academicYearName: '2025–2026',
        classId: 3,
        className: '11A1',
        grade: 11,
        homeroomTeacherName: 'Cô Phạm Thu Hà',
        subjects: buildHistoricalSubjectsForStudent(base11, isExcellent),
        hk1Conduct: 'TOT',
        hk2Conduct: 'TOT',
        hk1Absences: [1, 0],
        hk2Absences: [0, 0],
        hk1Comment: 'Chủ động trong học tập, tham gia tích cực CLB học thuật.',
        hk2Comment: 'Vững kiến thức nền tảng, chuẩn bị tốt cho năm cuối cấp.',
        annualComment: 'Hoàn thành xuất sắc/tốt nhiệm vụ năm học lớp 11.',
        signoff: {
          revision: 1,
          status: 'SIGNED',
          signedBy: 2,
          signedByName: 'ThS. Nguyễn Văn Hòa — Hiệu trưởng',
          signedAt: '2026-05-29T10:00:00Z',
        },
      }
    );
  }

  // Tạo sẵn 1 yêu cầu sửa điểm PENDING trên sổ LICH_SU (LOCKED) để Giáo vụ / BGH thấy ngay trên tab duyệt
  const lichSuBook = gradebookStore.get('1:LICH_SU:Y3-T1');
  const sampleStudent = lichSuBook?.students.find((r) => r.studentId === 19);
  const sampleCell = sampleStudent?.scores[0];
  if (lichSuBook && sampleStudent && sampleCell?.scoreId) {
    scoreChangeStore.push({
      id: allocScoreChangeId(),
      scoreId: sampleCell.scoreId,
      studentId: sampleStudent.studentId,
      studentCode: sampleStudent.studentCode,
      studentName: sampleStudent.fullName,
      classId: lichSuBook.classId,
      className: lichSuBook.className,
      subjectId: lichSuBook.subjectId,
      subjectName: lichSuBook.subjectName,
      assessmentTitle: 'TX1',
      attempt: 1,
      evaluationMode: 'SCORE',
      oldValue: sampleCell.value,
      newValue: 8.0,
      oldCommentValue: null,
      newCommentValue: null,
      reason: 'Cộng thiếu 1,0 điểm câu tự luận số 2 theo biên bản chấm phúc khảo tổ Sử - Địa.',
      requesterId: 205,
      requesterName: 'Thầy Phan Thanh Tùng (GVBM Lịch sử)',
      evidenceFileId: '550e8400-e29b-41d4-a716-446655440000',
      status: 'PENDING',
      reviewerId: null,
      reviewerName: null,
      reviewNotes: null,
      reviewedAt: null,
      createdAt: '2026-11-25T14:20:00Z',
      version: 0,
    });
  }
}

seedInitialState();

export function resetGradingFixtures(): void {
  seedInitialState();
}

function getOrCreateGradebookRecord(
  classId: number,
  subjectId: string,
  termId: number
): StoredGradebookRecord {
  if (classId <= 0 || classId >= 90000 || termId <= 0) {
    throw new ApiError(404, 'Không tìm thấy sổ điểm lớp – môn – kỳ yêu cầu.');
  }

  const key = gradebookMapKey(classId, subjectId, termId);
  const existing = gradebookStore.get(key);
  if (existing) {
    return existing;
  }

  // Nếu lớp khác (vd 12A2 / 11A1 / 10A1 từ danh sách lớp thật trên 8080) được chọn, clone khung từ lớp 1
  const templateKey = gradebookMapKey(1, subjectId, termId);
  const template = gradebookStore.get(templateKey);
  const classMeta = resolveClassMeta(classId);
  const subjectMeta = resolveSubjectMeta(subjectId);
  const termMeta = resolveTermMeta(termId);

  if (template) {
    const clonedCols = template.columns.map((col) => ({
      ...col,
      assessmentId: col.assessmentId !== null ? allocAssessmentId() : null,
    }));
    const oldToNewCol = new Map<number, number>();
    template.columns.forEach((col, i) => {
      if (col.assessmentId !== null && clonedCols[i].assessmentId !== null) {
        oldToNewCol.set(col.assessmentId, clonedCols[i].assessmentId!);
      }
    });

    const clonedStudents: GradebookStudentRow[] = template.students.map((row) => {
      const clonedScores: GradebookScoreCell[] = row.scores.map((cell) => ({
        ...cell,
        scoreId: allocScoreId(),
        assessmentId: oldToNewCol.get(cell.assessmentId) ?? cell.assessmentId,
      }));
      return {
        ...row,
        scores: clonedScores,
        result: computeSubjectTermResult(clonedCols, clonedScores, template.evaluationMode),
      };
    });

    const created: StoredGradebookRecord = {
      ...template,
      classId,
      className: classMeta.name,
      termId,
      termNumber: termMeta.termNumber,
      academicYearId: termMeta.academicYearId,
      columns: clonedCols,
      students: clonedStudents,
    };
    gradebookStore.set(key, created);
    return created;
  }

  const freshCols = buildColumns(subjectMeta.txCount, true, termMeta.termNumber);
  const fresh: StoredGradebookRecord = {
    classId,
    className: classMeta.name,
    termId,
    termNumber: termMeta.termNumber,
    academicYearId: termMeta.academicYearId,
    subjectId: subjectMeta.id,
    subjectName: subjectMeta.name,
    evaluationMode: subjectMeta.evaluationMode,
    periodsPerYear: subjectMeta.periodsPerYear,
    txCount: subjectMeta.txCount,
    status: 'OPEN',
    version: 1,
    lockedAt: null,
    publishedAt: null,
    columns: freshCols,
    students: FIXTURE_GRADING_STUDENTS.map((s) => ({
      studentId: s.id,
      studentCode: s.studentCode,
      fullName: s.fullName,
      scores: [],
      result: { average: null, commentValue: null, complete: false },
    })),
  };
  gradebookStore.set(key, fresh);
  return fresh;
}

function serializeGradebook(
  record: StoredGradebookRecord,
  requestedClassId: number,
  requestedTermId: number,
  viewer?: Principal | null
): Tt22Gradebook {
  const classMeta = resolveClassMeta(requestedClassId);
  return {
    classId: requestedClassId,
    className: requestedClassId === record.classId ? record.className : classMeta.name,
    termId: requestedTermId,
    subjectId: record.subjectId,
    subjectName: record.subjectName,
    evaluationMode: record.evaluationMode,
    periodsPerYear: record.periodsPerYear,
    txCount: record.txCount,
    status: record.status,
    version: record.version,
    lockedAt: record.lockedAt,
    publishedAt: record.publishedAt,
    columns: record.columns.map((c) => ({ ...c })),
    students: record.students.map((row) => ({
      studentId: row.studentId,
      studentCode: row.studentCode,
      fullName: row.fullName,
      scores: row.scores.map((cell) => ({ ...cell })),
      result: { ...row.result },
    })),
    permissions: computeGradebookPermissions(record.status, viewer),
  };
}

export function getFixtureGradebook(
  classId: number,
  subjectId: string,
  termId: number,
  viewer?: Principal | null
): Tt22Gradebook {
  ensureStaffViewer(viewer);
  const record = getOrCreateGradebookRecord(classId, subjectId, termId);
  return serializeGradebook(record, classId, termId, viewer);
}

export function initializeFixtureGradebook(
  classId: number,
  subjectId: string,
  termId: number,
  viewer?: Principal | null
): Tt22Gradebook {
  ensureStaffViewer(viewer);
  if (viewer) {
    const roles = getViewerRoles(viewer);
    if (!hasAnyRole(roles, ['gv_bomon', 'teacher', 'to_truong', 'to_pho', 'giao_vu', 'admin'])) {
      throw new ApiError(403, 'Chỉ giáo viên bộ môn hoặc giáo vụ mới được khởi tạo sổ điểm.');
    }
  }

  const record = getOrCreateGradebookRecord(classId, subjectId, termId);
  if (record.status === 'UNINITIALIZED') {
    const txCount = getTxCountForPeriods(record.periodsPerYear, record.evaluationMode);
    record.txCount = txCount;
    record.columns = record.columns.map((col) => ({
      ...col,
      assessmentId: col.assessmentId ?? allocAssessmentId(),
    }));
    record.status = 'OPEN';
    record.version = Math.max(1, record.version + 1);
  }
  return serializeGradebook(record, classId, termId, viewer);
}

export function saveFixtureGradebookScores(
  classId: number,
  subjectId: string,
  payload: SaveGradebookScoresPayload,
  viewer?: Principal | null
): Tt22Gradebook {
  ensureStaffViewer(viewer);
  if (viewer) {
    const roles = getViewerRoles(viewer);
    if (!hasAnyRole(roles, ['gv_bomon', 'teacher', 'to_truong', 'to_pho', 'admin'])) {
      throw new ApiError(403, 'Chỉ giáo viên bộ môn được phân công mới được nhập điểm trực tiếp.');
    }
  }

  if (payload.scores.length > 500) {
    throw new ApiError(400, 'Mỗi lô lưu điểm tối đa 500 ô.');
  }

  const record = getOrCreateGradebookRecord(classId, subjectId, payload.termId);

  if (record.status === 'UNINITIALIZED') {
    throw new ApiError(409, 'Sổ điểm chưa được khởi tạo. Vui lòng khởi tạo sổ trước khi nhập điểm.');
  }
  if (record.status !== 'OPEN') {
    throw new ApiError(
      409,
      'Sổ điểm đã khóa hoặc đã công bố. Vui lòng gửi yêu cầu sửa điểm kèm minh chứng.'
    );
  }
  if (payload.version !== record.version) {
    throw new ApiError(
      409,
      'Dữ liệu sổ điểm đã thay đổi (xung đột phiên bản). Vui lòng tải lại.'
    );
  }

  const seenSlots = new Set<string>();

  for (const input of payload.scores) {
    const slotKey = `${input.studentId}:${input.assessmentId}:${input.attempt}`;
    if (seenSlots.has(slotKey)) {
      throw new ApiError(400, 'Mỗi ô điểm chỉ được xuất hiện tối đa một lần trong cùng một lô lưu.');
    }
    seenSlots.add(slotKey);

    const col = record.columns.find((c) => c.assessmentId === input.assessmentId);
    if (!col) {
      throw new ApiError(400, 'Cột điểm không thuộc sổ điểm hiện tại.');
    }
    if (input.attempt > col.maxAttempts || (input.attempt !== 1 && input.attempt !== 2)) {
      throw new ApiError(400, `Cột ${col.title} không hỗ trợ lần kiểm tra thứ ${input.attempt}.`);
    }

    const studentRow = record.students.find((s) => s.studentId === input.studentId);
    if (!studentRow) {
      throw new ApiError(400, 'Học sinh không thuộc danh sách lớp của sổ điểm.');
    }

    const absenceType: AbsenceType = input.absenceType ?? 'NONE';
    if (absenceType !== 'NONE') {
      if (input.value !== null || (input.commentValue !== null && input.commentValue !== undefined)) {
        throw new ApiError(400, 'Ô đánh dấu vắng không được đồng thời mang giá trị điểm/nhận xét.');
      }
    } else if (record.evaluationMode === 'SCORE') {
      if (input.commentValue !== null && input.commentValue !== undefined) {
        throw new ApiError(400, 'Môn tính điểm không nhận giá trị nhận xét Đạt/Chưa đạt.');
      }
      if (input.value !== null && input.value !== undefined) {
        if (!Number.isFinite(input.value) || input.value < 0 || input.value > 10) {
          throw new ApiError(400, 'Điểm số phải nằm trong thang 0 – 10.');
        }
        const rounded = Math.round(input.value * 10) / 10;
        if (Math.abs(rounded - input.value) > 1e-6) {
          throw new ApiError(400, 'Điểm số chỉ lấy tối đa một chữ số thập phân.');
        }
      }
    } else if (input.value !== null && input.value !== undefined) {
      throw new ApiError(400, 'Môn đánh giá bằng nhận xét không nhận điểm số.');
    }
  }

  for (const input of payload.scores) {
    const studentRow = record.students.find((s) => s.studentId === input.studentId)!;
    const existingIdx = studentRow.scores.findIndex(
      (c) => c.assessmentId === input.assessmentId && c.attempt === input.attempt
    );
    const existingCell = existingIdx >= 0 ? studentRow.scores[existingIdx] : undefined;

    if (
      existingCell &&
      input.version !== undefined &&
      input.version !== null &&
      input.version !== existingCell.version
    ) {
      throw new ApiError(
        409,
        'Dữ liệu sổ điểm đã thay đổi (xung đột phiên bản). Vui lòng tải lại.'
      );
    }

    const absenceType: AbsenceType = input.absenceType ?? 'NONE';
    const isClearing =
      absenceType === 'NONE' &&
      (input.value === null || input.value === undefined) &&
      (input.commentValue === null || input.commentValue === undefined);

    if (isClearing) {
      if (existingIdx >= 0) {
        studentRow.scores.splice(existingIdx, 1);
      }
      continue;
    }

    const normalizedValue =
      record.evaluationMode === 'SCORE' && typeof input.value === 'number'
        ? Math.round(input.value * 10) / 10
        : null;
    const normalizedComment: CommentGrade | null =
      record.evaluationMode === 'COMMENT' &&
      (input.commentValue === 'DAT' || input.commentValue === 'CHUA_DAT')
        ? input.commentValue
        : null;

    if (existingCell) {
      existingCell.value = absenceType === 'NONE' ? normalizedValue : null;
      existingCell.commentValue = absenceType === 'NONE' ? normalizedComment : null;
      existingCell.absenceType = absenceType;
      existingCell.absenceReason = absenceType === 'NONE' ? null : input.absenceReason?.trim() || null;
      existingCell.version += 1;
    } else {
      studentRow.scores.push({
        scoreId: allocScoreId(),
        assessmentId: input.assessmentId,
        attempt: input.attempt,
        value: absenceType === 'NONE' ? normalizedValue : null,
        commentValue: absenceType === 'NONE' ? normalizedComment : null,
        absenceType,
        absenceReason: absenceType === 'NONE' ? null : input.absenceReason?.trim() || null,
        version: 0,
      });
    }
  }

  for (const studentRow of record.students) {
    studentRow.result = computeSubjectTermResult(
      record.columns,
      studentRow.scores,
      record.evaluationMode
    );
  }

  record.version += 1;
  return serializeGradebook(record, classId, payload.termId, viewer);
}

export function updateFixtureGradebookStatus(
  classId: number,
  subjectId: string,
  payload: UpdateGradebookStatusPayload,
  viewer?: Principal | null
): Tt22Gradebook {
  ensureStaffViewer(viewer);
  if (viewer) {
    const roles = getViewerRoles(viewer);
    if (!hasAnyRole(roles, ['giao_vu', 'principal', 'hieu_truong', 'admin'])) {
      throw new ApiError(403, 'Chỉ giáo vụ mới có quyền khóa, mở lại hoặc công bố sổ điểm.');
    }
  }

  const record = getOrCreateGradebookRecord(classId, subjectId, payload.termId);

  if (payload.version !== record.version) {
    throw new ApiError(
      409,
      'Dữ liệu sổ điểm đã thay đổi (xung đột phiên bản). Vui lòng tải lại.'
    );
  }

  const nowIso = new Date().toISOString();

  if (payload.action === 'LOCK') {
    if (record.status !== 'OPEN') {
      throw new ApiError(409, 'Chỉ có thể khóa sổ điểm đang ở trạng thái mở.');
    }
    const incompleteStudents = record.students.filter((row) => !row.result.complete);
    if (incompleteStudents.length > 0) {
      throw new ApiError(
        400,
        `Không thể khóa sổ điểm khi còn ${incompleteStudents.length} học sinh chưa đủ điểm hoặc chờ kiểm tra bù có phép.`
      );
    }
    record.status = 'LOCKED';
    record.lockedAt = nowIso;
    record.version += 1;
  } else if (payload.action === 'PUBLISH') {
    if (record.status !== 'LOCKED') {
      throw new ApiError(409, 'Chỉ có thể công bố sổ điểm sau khi đã khóa sổ (LOCKED).');
    }
    record.status = 'PUBLISHED';
    record.publishedAt = nowIso;
    record.version += 1;
  } else if (payload.action === 'REOPEN') {
    if (record.status !== 'LOCKED' && record.status !== 'PUBLISHED') {
      throw new ApiError(409, 'Chỉ có thể mở khóa sổ điểm đang khóa hoặc đã công bố.');
    }
    if (!payload.reason || !payload.reason.trim()) {
      throw new ApiError(400, 'Vui lòng nhập lý do mở khóa sổ điểm để ghi nhận nhật ký kiểm toán.');
    }
    record.status = 'OPEN';
    record.lockedAt = null;
    record.publishedAt = null;
    record.version += 1;
  } else {
    throw new ApiError(400, 'Thao tác trạng thái sổ điểm không hợp lệ.');
  }

  return serializeGradebook(record, classId, payload.termId, viewer);
}

interface LocatedScoreCell {
  book: StoredGradebookRecord;
  student: GradebookStudentRow;
  column: GradebookColumn;
  cell: GradebookScoreCell;
}

function locateScoreCellById(scoreId: number): LocatedScoreCell | null {
  for (const book of gradebookStore.values()) {
    for (const student of book.students) {
      for (const cell of student.scores) {
        if (cell.scoreId === scoreId) {
          const column = book.columns.find((c) => c.assessmentId === cell.assessmentId);
          if (column) {
            return { book, student, column, cell };
          }
        }
      }
    }
  }
  return null;
}

export function createFixtureScoreChangeRequest(
  payload: CreateScoreChangePayload,
  viewer?: Principal | null
): ScoreChangeItem {
  ensureStaffViewer(viewer);
  if (viewer) {
    const roles = getViewerRoles(viewer);
    if (!hasAnyRole(roles, ['gv_bomon', 'teacher', 'to_truong', 'to_pho', 'admin'])) {
      throw new ApiError(403, 'Chỉ giáo viên bộ môn mới có quyền gửi đề xuất sửa điểm sau khóa.');
    }
  }

  if (!payload.reason || !payload.reason.trim()) {
    throw new ApiError(400, 'Vui lòng nhập lý do đề xuất điều chỉnh điểm.');
  }

  const located = locateScoreCellById(payload.scoreId);
  if (!located) {
    throw new ApiError(404, 'Không tìm thấy ô điểm cần điều chỉnh.');
  }

  const { book, student, column, cell } = located;

  if (book.status !== 'LOCKED' && book.status !== 'PUBLISHED') {
    throw new ApiError(
      409,
      'Sổ điểm đang mở, giáo viên có thể chỉnh sửa trực tiếp không cần tạo phiếu đề xuất.'
    );
  }

  if (payload.version !== cell.version) {
    throw new ApiError(
      409,
      'Dữ liệu sổ điểm đã thay đổi (xung đột phiên bản). Vui lòng tải lại.'
    );
  }

  if (scoreChangeStore.some((req) => req.scoreId === payload.scoreId && req.status === 'PENDING')) {
    throw new ApiError(409, 'Ô điểm này đã có một yêu cầu điều chỉnh đang chờ phê duyệt.');
  }

  if (book.evaluationMode === 'COMMENT') {
    if (payload.newCommentValue !== 'DAT' && payload.newCommentValue !== 'CHUA_DAT') {
      throw new ApiError(400, 'Vui lòng chọn mức nhận xét mới (Đạt / Chưa đạt).');
    }
  } else {
    if (
      typeof payload.newValue !== 'number' ||
      !Number.isFinite(payload.newValue) ||
      payload.newValue < 0 ||
      payload.newValue > 10
    ) {
      throw new ApiError(400, 'Điểm đề xuất mới phải nằm trong khoảng 0 – 10.');
    }
  }

  const created: ScoreChangeItem = {
    id: allocScoreChangeId(),
    scoreId: payload.scoreId,
    studentId: student.studentId,
    studentCode: student.studentCode,
    studentName: student.fullName,
    classId: book.classId,
    className: book.className,
    subjectId: book.subjectId,
    subjectName: book.subjectName,
    assessmentTitle: cell.attempt === 2 ? `${column.title} (Lần 2)` : column.title,
    attempt: cell.attempt,
    evaluationMode: book.evaluationMode,
    oldValue: cell.value,
    newValue:
      book.evaluationMode === 'SCORE' && typeof payload.newValue === 'number'
        ? Math.round(payload.newValue * 10) / 10
        : null,
    oldCommentValue: cell.commentValue,
    newCommentValue: book.evaluationMode === 'COMMENT' ? payload.newCommentValue ?? null : null,
    reason: payload.reason.trim(),
    requesterId: viewer?.id ?? 205,
    requesterName: viewer?.fullName ?? 'Giáo viên bộ môn',
    evidenceFileId: payload.evidenceFileId ?? null,
    status: 'PENDING',
    reviewerId: null,
    reviewerName: null,
    reviewNotes: null,
    reviewedAt: null,
    createdAt: new Date().toISOString(),
    version: 0,
  };

  scoreChangeStore.unshift(created);
  return { ...created };
}

export function listFixtureScoreChangeRequests(
  params: ScoreChangeListParams = {},
  viewer?: Principal | null
): PaginatedData<ScoreChangeItem> {
  ensureStaffViewer(viewer);
  const roles = getViewerRoles(viewer);
  const isManager =
    !viewer || hasAnyRole(roles, ['giao_vu', 'principal', 'hieu_truong', 'pho_hieu_truong', 'admin']);

  const filtered = scoreChangeStore.filter((item) => {
    if (params.status && item.status !== params.status) {
      return false;
    }
    if (!isManager && viewer) {
      // GVBM thấy yêu cầu do họ gửi (hoặc yêu cầu demo 205 để dễ kiểm thử)
      return item.requesterId === viewer.id || item.requesterId === 205;
    }
    return true;
  });

  const page = Math.max(1, params.page ?? 1);
  const size = Math.max(1, params.size ?? 20);
  const start = (page - 1) * size;
  const items = filtered.slice(start, start + size).map((item) => ({ ...item }));

  return {
    data: items,
    items,
    meta: {
      page,
      size,
      totalElements: filtered.length,
      totalPages: filtered.length > 0 ? Math.ceil(filtered.length / size) : 0,
    },
  };
}

export function resolveFixtureScoreChangeRequest(
  id: number,
  payload: ResolveScoreChangePayload,
  viewer?: Principal | null
): ScoreChangeItem {
  ensureStaffViewer(viewer);
  if (viewer) {
    const roles = getViewerRoles(viewer);
    if (!hasAnyRole(roles, ['giao_vu', 'principal', 'hieu_truong', 'pho_hieu_truong', 'admin'])) {
      throw new ApiError(403, 'Chỉ giáo vụ hoặc Ban Giám hiệu mới có quyền duyệt yêu cầu sửa điểm.');
    }
  }

  const item = scoreChangeStore.find((req) => req.id === id);
  if (!item) {
    throw new ApiError(404, 'Không tìm thấy yêu cầu điều chỉnh điểm.');
  }

  if (viewer && viewer.id === item.requesterId) {
    throw new ApiError(403, 'Người phê duyệt phải khác người gửi yêu cầu sửa điểm.');
  }

  if (payload.version !== item.version) {
    throw new ApiError(
      409,
      'Dữ liệu yêu cầu sửa điểm đã thay đổi (xung đột phiên bản). Vui lòng tải lại.'
    );
  }

  if (item.status !== 'PENDING') {
    throw new ApiError(409, 'Yêu cầu sửa điểm này đã được xử lý trước đó.');
  }

  if (!payload.reviewNotes || !payload.reviewNotes.trim()) {
    throw new ApiError(400, 'Vui lòng nhập ý kiến xử lý phê duyệt / từ chối.');
  }

  if (payload.status === 'APPROVED') {
    const located = locateScoreCellById(item.scoreId);
    if (located) {
      const { book, student, cell } = located;
      if (book.evaluationMode === 'COMMENT') {
        cell.commentValue = item.newCommentValue ?? cell.commentValue;
        cell.value = null;
      } else {
        cell.value = item.newValue;
        cell.commentValue = null;
      }
      cell.absenceType = 'NONE';
      cell.absenceReason = null;
      cell.version += 1;
      book.version += 1;

      student.result = computeSubjectTermResult(book.columns, student.scores, book.evaluationMode);

      // Nếu học bạ năm đó đã ký duyệt (SIGNED), chuyển sang NEEDS_RESIGN ở revision kế tiếp!
      const sKey = signoffMapKey(student.studentId, book.academicYearId);
      const currentSignoff = signoffStore.get(sKey);
      if (currentSignoff && currentSignoff.status === 'SIGNED') {
        signoffStore.set(sKey, {
          ...currentSignoff,
          revision: currentSignoff.revision + 1,
          status: 'NEEDS_RESIGN',
        });
      }
    }
  }

  item.status = payload.status;
  item.reviewerId = viewer?.id ?? 6;
  item.reviewerName = viewer?.fullName ?? 'Giáo vụ nhà trường';
  item.reviewNotes = payload.reviewNotes.trim();
  item.reviewedAt = new Date().toISOString();
  item.version += 1;

  return { ...item };
}

function getOrCreateConductRecord(
  studentId: number,
  academicYearId: number,
  termNumber: 1 | 2
): StoredTermConductRecord {
  const key = conductMapKey(studentId, academicYearId, termNumber);
  const existing = conductStore.get(key);
  if (existing) return existing;

  const fallback: StoredTermConductRecord = {
    studentId,
    termNumber,
    academicYearId,
    conductResult: 'TOT',
    excusedAbsences: 0,
    unexcusedAbsences: 0,
    homeroomComment: null,
    version: 0,
    lockedAt: null,
  };
  conductStore.set(key, fallback);
  return fallback;
}

function computeStudentClassTermRow(
  classId: number,
  termId: number,
  student: GradingDemoStudentOption
): ClassStudentTermResultRow {
  const termMeta = resolveTermMeta(termId);
  const conduct = getOrCreateConductRecord(student.id, termMeta.academicYearId, termMeta.termNumber);

  const subjectAverages: Record<string, number | CommentGrade | null> = {};
  const classificationInputs: SubjectResultForClassification[] = [];
  const numericScores: number[] = [];

  for (const subjectId of CORE_SUBJECT_IDS) {
    const book = getOrCreateGradebookRecord(classId, subjectId, termId);
    const sRow = book.students.find((r) => r.studentId === student.id);
    const res = sRow?.result ?? { average: null, commentValue: null, complete: false };

    if (book.evaluationMode === 'COMMENT') {
      subjectAverages[subjectId] = res.complete ? res.commentValue : null;
    } else {
      subjectAverages[subjectId] = res.complete ? res.average : null;
      if (res.complete && typeof res.average === 'number') {
        numericScores.push(res.average);
      }
    }

    classificationInputs.push({
      evaluationMode: book.evaluationMode,
      average: res.average,
      commentValue: res.commentValue,
      complete: res.complete,
    });
  }

  const { learningResult, title } = computeLearningLevelAndTitle(
    classificationInputs,
    conduct.conductResult
  );

  const termAverage =
    numericScores.length === CORE_SUBJECT_IDS.filter((id) => resolveSubjectMeta(id).evaluationMode === 'SCORE').length
      ? Math.round((numericScores.reduce((a, b) => a + b, 0) / numericScores.length + Number.EPSILON) * 10) / 10
      : null;

  return {
    studentId: student.id,
    studentCode: student.studentCode,
    fullName: student.fullName,
    subjectAverages,
    termAverage,
    learningResult,
    conductResult: conduct.conductResult,
    title,
    excusedAbsences: conduct.excusedAbsences,
    unexcusedAbsences: conduct.unexcusedAbsences,
    homeroomComment: conduct.homeroomComment,
    version: conduct.version,
    lockedAt: conduct.lockedAt,
    rankInClass: null,
    complete: learningResult !== null,
  };
}

export function getFixtureClassResults(
  classId: number,
  termId: number,
  viewer?: Principal | null
): ClassResultsView {
  ensureStaffViewer(viewer);
  if (viewer) {
    const roles = getViewerRoles(viewer);
    if (!hasAnyRole(roles, ['gv_chunhiem', 'giao_vu', 'principal', 'hieu_truong', 'pho_hieu_truong', 'admin'])) {
      throw new ApiError(403, 'Chỉ giáo viên chủ nhiệm, giáo vụ hoặc Ban Giám hiệu mới được xem tổng kết lớp.');
    }
  }

  if (classId <= 0 || classId >= 90000 || termId <= 0) {
    throw new ApiError(404, 'Không tìm thấy dữ liệu tổng kết lớp theo học kỳ yêu cầu.');
  }

  const classMeta = resolveClassMeta(classId);
  const termMeta = resolveTermMeta(termId);
  const yearMeta = FIXTURE_GRADING_YEARS.find((y) => y.id === termMeta.academicYearId);

  const subjects: ClassSubjectMeta[] = CORE_SUBJECT_IDS.map((id) => {
    const meta = resolveSubjectMeta(id);
    return {
      subjectId: meta.id,
      subjectName: meta.name,
      evaluationMode: meta.evaluationMode,
    };
  });

  const students = FIXTURE_GRADING_STUDENTS.map((s) =>
    computeStudentClassTermRow(classId, termId, s)
  );

  const roles = getViewerRoles(viewer);
  const canEditConduct = !viewer || hasAnyRole(roles, ['gv_chunhiem', 'admin']);

  return {
    classId,
    className: classMeta.name,
    termId,
    termNumber: termMeta.termNumber,
    academicYearId: termMeta.academicYearId,
    academicYearName: yearMeta?.name ?? '2026–2027',
    subjects,
    students,
    permissions: { canEditConduct },
  };
}

export function updateFixtureConduct(
  classId: number,
  studentId: number,
  payload: UpdateConductPayload,
  viewer?: Principal | null
): ClassStudentTermResultRow {
  ensureStaffViewer(viewer);
  if (viewer) {
    const roles = getViewerRoles(viewer);
    if (!hasAnyRole(roles, ['gv_chunhiem', 'admin'])) {
      throw new ApiError(403, 'Chỉ giáo viên chủ nhiệm lớp mới có quyền cập nhật kết quả rèn luyện và nhận xét.');
    }
  }

  const student = FIXTURE_GRADING_STUDENTS.find((s) => s.id === studentId);
  if (!student) {
    throw new ApiError(404, 'Không tìm thấy học sinh trong danh sách lớp.');
  }

  const termMeta = resolveTermMeta(payload.termId);
  const record = getOrCreateConductRecord(studentId, termMeta.academicYearId, termMeta.termNumber);

  if (payload.version !== record.version) {
    throw new ApiError(
      409,
      'Dữ liệu sổ điểm đã thay đổi (xung đột phiên bản). Vui lòng tải lại.'
    );
  }

  record.conductResult = payload.conductResult;
  record.homeroomComment = payload.homeroomComment?.trim() ? payload.homeroomComment.trim() : null;
  record.version += 1;

  // Nếu học bạ năm đó đã ký (SIGNED), chỉnh sửa rèn luyện/nhận xét sau ký cũng chuyển sang NEEDS_RESIGN
  const sKey = signoffMapKey(studentId, termMeta.academicYearId);
  const currentSignoff = signoffStore.get(sKey);
  if (currentSignoff && currentSignoff.status === 'SIGNED') {
    signoffStore.set(sKey, {
      ...currentSignoff,
      revision: currentSignoff.revision + 1,
      status: 'NEEDS_RESIGN',
    });
  }

  return computeStudentClassTermRow(classId, payload.termId, student);
}

function resolveTargetStudent(
  requestedStudentId: number,
  viewer?: Principal | null
): { baseStudent: GradingDemoStudentOption; displayId: number; displayName: string } {
  if (requestedStudentId <= 0 || requestedStudentId >= 90000) {
    throw new ApiError(404, 'Không tìm thấy học sinh trong phạm vi quản lý.');
  }

  const roles = getViewerRoles(viewer);
  const isPersonalViewer = viewer && hasAnyRole(roles, ['student', 'guardian']) && !hasAnyRole(roles, [
    'principal',
    'hieu_truong',
    'pho_hieu_truong',
    'giao_vu',
    'gv_chunhiem',
    'gv_bomon',
    'teacher',
    'admin',
  ]);

  if (isPersonalViewer && viewer) {
    const allowedSelfIds = new Set<number>([1, 13, 14, viewer.id]);
    if (!allowedSelfIds.has(requestedStudentId)) {
      throw new ApiError(403, 'Bạn chỉ được xem kết quả học tập và học bạ đã công bố của bản thân / con mình.');
    }
  }

  const exact = FIXTURE_GRADING_STUDENTS.find((s) => s.id === requestedStudentId);
  if (exact) {
    return {
      baseStudent: exact,
      displayId: exact.id,
      displayName: exact.fullName,
    };
  }

  // Trường hợp tài khoản student/guardian trên DB thật có id khác (vd id=25), ánh xạ sang học sinh mẫu 14 (đủ học bạ 3 năm & điểm công bố)
  const fallbackBase = FIXTURE_GRADING_STUDENTS.find((s) => s.id === 14)!;
  return {
    baseStudent: fallbackBase,
    displayId: requestedStudentId,
    displayName:
      viewer && viewer.id === requestedStudentId && viewer.fullName
        ? viewer.fullName
        : fallbackBase.fullName,
  };
}

function extractPublishedTermDetail(
  book: StoredGradebookRecord,
  studentId: number,
  onlyPublished: boolean
): TranscriptSubjectTerm {
  const isPublished = book.status === 'PUBLISHED';
  const row = book.students.find((r) => r.studentId === studentId);
  const visible = !onlyPublished || isPublished;

  const txCols = book.columns
    .filter((c) => c.kind === 'TX')
    .sort((a, b) => a.ordinal - b.ordinal);
  const gkCol = book.columns.find((c) => c.kind === 'MIDTERM');
  const ckCol = book.columns.find((c) => c.kind === 'FINAL');

  const findCell = (assessmentId: number | null | undefined, attempt: 1 | 2) =>
    assessmentId ? row?.scores.find((s) => s.assessmentId === assessmentId && s.attempt === attempt) : undefined;

  const txScores = visible
    ? txCols.map((col) =>
        resolveEffectivePeriodicScore(findCell(col.assessmentId, 1), undefined, book.evaluationMode)
      )
    : undefined;
  const gkScore = visible
    ? resolveEffectivePeriodicScore(
        findCell(gkCol?.assessmentId, 1),
        findCell(gkCol?.assessmentId, 2),
        book.evaluationMode
      )
    : undefined;
  const ckScore = visible
    ? resolveEffectivePeriodicScore(
        findCell(ckCol?.assessmentId, 1),
        findCell(ckCol?.assessmentId, 2),
        book.evaluationMode
      )
    : undefined;

  return {
    termId: book.termId,
    termNumber: book.termNumber,
    average: visible && row ? row.result.average : null,
    commentValue: visible && row ? row.result.commentValue : null,
    complete: visible && row ? row.result.complete : false,
    published: isPublished,
    txScores,
    gkScore,
    ckScore,
  };
}

function buildHistoricalTranscriptYear(
  hist: StoredHistoricalYearRecord,
  canSignRole: boolean
): TranscriptYear {
  const subjects: TranscriptSubjectRow[] = hist.subjects.map((seed) => {
    const meta = resolveSubjectMeta(seed.subjectId);
    const hk1Res = {
      average: seed.hk1Avg,
      commentValue: seed.hk1Comment,
      complete: true,
    };
    const hk2Res = {
      average: seed.hk2Avg,
      commentValue: seed.hk2Comment,
      complete: true,
    };
    const yearRes = computeSubjectYearResult(meta.evaluationMode, hk1Res, hk2Res);

    return {
      subjectId: meta.id,
      subjectName: meta.name,
      evaluationMode: meta.evaluationMode,
      periodsPerYear: meta.periodsPerYear,
      terms: [
        {
          termId: hist.academicYearId === 1 ? 1 : 3,
          termNumber: 1,
          average: seed.hk1Avg,
          commentValue: seed.hk1Comment,
          complete: true,
          published: true,
          txScores: seed.hk1Tx,
          gkScore: seed.hk1Gk ?? null,
          ckScore: seed.hk1Ck ?? null,
        },
        {
          termId: hist.academicYearId === 1 ? 2 : 4,
          termNumber: 2,
          average: seed.hk2Avg,
          commentValue: seed.hk2Comment,
          complete: true,
          published: true,
          txScores: seed.hk2Tx,
          gkScore: seed.hk2Gk ?? null,
          ckScore: seed.hk2Ck ?? null,
        },
      ],
      year: yearRes,
    };
  });

  const hk1Class = computeLearningLevelAndTitle(
    subjects.map((s) => ({
      evaluationMode: s.evaluationMode,
      average: s.terms[0].average,
      commentValue: s.terms[0].commentValue,
      complete: s.terms[0].complete,
    })),
    hist.hk1Conduct
  );
  const hk2Class = computeLearningLevelAndTitle(
    subjects.map((s) => ({
      evaluationMode: s.evaluationMode,
      average: s.terms[1].average,
      commentValue: s.terms[1].commentValue,
      complete: s.terms[1].complete,
    })),
    hist.hk2Conduct
  );
  const annualConduct = computeYearConduct(hist.hk1Conduct, hist.hk2Conduct);
  const annualClass = computeLearningLevelAndTitle(
    subjects.map((s) => ({
      evaluationMode: s.evaluationMode,
      average: s.year.average,
      commentValue: s.year.commentValue,
      complete: s.year.complete,
    })),
    annualConduct
  );
  const totalExcused = hist.hk1Absences[0] + hist.hk2Absences[0];
  const totalUnexcused = hist.hk1Absences[1] + hist.hk2Absences[1];
  const promotionStatus = computePromotionStatus(
    annualClass.learningResult,
    annualConduct,
    totalExcused + totalUnexcused
  );

  const storedSignoff =
    signoffStore.get(signoffMapKey(hist.studentId, hist.academicYearId)) ?? hist.signoff;

  return {
    academicYearId: hist.academicYearId,
    academicYearName: hist.academicYearName,
    classId: hist.classId,
    className: hist.className,
    grade: hist.grade,
    homeroomTeacherName: hist.homeroomTeacherName,
    subjects,
    terms: [
      {
        termId: hist.academicYearId === 1 ? 1 : 3,
        termNumber: 1,
        learningResult: hk1Class.learningResult,
        conductResult: hist.hk1Conduct,
        title: hk1Class.title,
        excusedAbsences: hist.hk1Absences[0],
        unexcusedAbsences: hist.hk1Absences[1],
        homeroomComment: hist.hk1Comment,
        version: 1,
        lockedAt: `${hist.academicYearId === 1 ? '2024' : '2025'}-12-28T10:00:00Z`,
      },
      {
        termId: hist.academicYearId === 1 ? 2 : 4,
        termNumber: 2,
        learningResult: hk2Class.learningResult,
        conductResult: hist.hk2Conduct,
        title: hk2Class.title,
        excusedAbsences: hist.hk2Absences[0],
        unexcusedAbsences: hist.hk2Absences[1],
        homeroomComment: hist.hk2Comment,
        version: 1,
        lockedAt: `${hist.academicYearId === 1 ? '2025' : '2026'}-05-25T10:00:00Z`,
      },
    ],
    annual: {
      learningResult: annualClass.learningResult,
      conductResult: annualConduct,
      title: annualClass.title,
      promotionStatus,
      excusedAbsences: totalExcused,
      unexcusedAbsences: totalUnexcused,
      homeroomComment: hist.annualComment,
      lockedAt: `${hist.academicYearId === 1 ? '2025' : '2026'}-05-26T10:00:00Z`,
    },
    signoff: { ...storedSignoff },
    permissions: {
      canSign: canSignRole && storedSignoff.status !== 'SIGNED',
      canExport: true,
    },
  };
}

function buildCurrentYear3Transcript(
  studentId: number,
  onlyPublished: boolean,
  canSignRole: boolean
): TranscriptYear {
  const subjects: TranscriptSubjectRow[] = CORE_SUBJECT_IDS.map((subjectId) => {
    const meta = resolveSubjectMeta(subjectId);
    const hk1Book = getOrCreateGradebookRecord(1, subjectId, 5);
    const hk2Book = getOrCreateGradebookRecord(1, subjectId, 6);

    const hk1Term = extractPublishedTermDetail(hk1Book, studentId, onlyPublished);
    const hk2Term = extractPublishedTermDetail(hk2Book, studentId, onlyPublished);
    const yearRes = computeSubjectYearResult(meta.evaluationMode, hk1Term, hk2Term);

    return {
      subjectId: meta.id,
      subjectName: meta.name,
      evaluationMode: meta.evaluationMode,
      periodsPerYear: meta.periodsPerYear,
      terms: [hk1Term, hk2Term],
      year: yearRes,
    };
  });

  const c1 = getOrCreateConductRecord(studentId, 3, 1);
  const c2 = getOrCreateConductRecord(studentId, 3, 2);

  const hk1Class = computeLearningLevelAndTitle(
    subjects.map((s) => ({
      evaluationMode: s.evaluationMode,
      average: s.terms[0].average,
      commentValue: s.terms[0].commentValue,
      complete: s.terms[0].complete,
    })),
    c1.conductResult
  );

  const hk2Class = computeLearningLevelAndTitle(
    subjects.map((s) => ({
      evaluationMode: s.evaluationMode,
      average: s.terms[1].average,
      commentValue: s.terms[1].commentValue,
      complete: s.terms[1].complete,
    })),
    c2.conductResult
  );

  const annualConduct = computeYearConduct(c1.conductResult, c2.conductResult);
  const annualClass = computeLearningLevelAndTitle(
    subjects.map((s) => ({
      evaluationMode: s.evaluationMode,
      average: s.year.average,
      commentValue: s.year.commentValue,
      complete: s.year.complete,
    })),
    annualConduct
  );

  const totalExcused = c1.excusedAbsences + c2.excusedAbsences;
  const totalUnexcused = c1.unexcusedAbsences + c2.unexcusedAbsences;
  const promotionStatus = computePromotionStatus(
    annualClass.learningResult,
    annualConduct,
    totalExcused + totalUnexcused
  );

  const terms: TranscriptTermSummary[] = [
    {
      termId: 5,
      termNumber: 1,
      learningResult: hk1Class.learningResult,
      conductResult: c1.conductResult,
      title: hk1Class.title,
      excusedAbsences: c1.excusedAbsences,
      unexcusedAbsences: c1.unexcusedAbsences,
      homeroomComment: c1.homeroomComment,
      version: c1.version,
      lockedAt: c1.lockedAt,
    },
    {
      termId: 6,
      termNumber: 2,
      learningResult: hk2Class.learningResult,
      conductResult: c2.conductResult,
      title: hk2Class.title,
      excusedAbsences: c2.excusedAbsences,
      unexcusedAbsences: c2.unexcusedAbsences,
      homeroomComment: c2.homeroomComment,
      version: c2.version,
      lockedAt: c2.lockedAt,
    },
  ];

  const signoff = signoffStore.get(signoffMapKey(studentId, 3)) ?? {
    revision: 1,
    status: 'UNSIGNED' as SignoffStatus,
    signedBy: null,
    signedByName: null,
    signedAt: null,
  };

  const annualComplete = annualClass.learningResult !== null && annualConduct !== null;

  return {
    academicYearId: 3,
    academicYearName: '2026–2027',
    classId: 1,
    className: '12A1',
    grade: 12,
    homeroomTeacherName: 'Cô Trần Thị Bích',
    subjects,
    terms,
    annual: {
      learningResult: annualClass.learningResult,
      conductResult: annualConduct,
      title: annualClass.title,
      promotionStatus,
      excusedAbsences: totalExcused,
      unexcusedAbsences: totalUnexcused,
      homeroomComment: c2.homeroomComment,
      lockedAt: annualComplete ? '2027-05-22T09:00:00Z' : null,
    },
    signoff: { ...signoff },
    permissions: {
      canSign: canSignRole && annualComplete && signoff.status !== 'SIGNED',
      canExport: true,
    },
  };
}

function isPersonalOnlyViewer(viewer?: Principal | null): boolean {
  if (!viewer) return false;
  const roles = getViewerRoles(viewer);
  return (
    hasAnyRole(roles, ['student', 'guardian']) &&
    !hasAnyRole(roles, [
      'principal',
      'hieu_truong',
      'pho_hieu_truong',
      'giao_vu',
      'gv_chunhiem',
      'gv_bomon',
      'teacher',
      'to_truong',
      'to_pho',
      'admin',
    ])
  );
}

function canViewerSignTranscript(viewer?: Principal | null): boolean {
  if (!viewer) return true;
  const roles = getViewerRoles(viewer);
  return hasAnyRole(roles, ['principal', 'hieu_truong']);
}

export function getFixtureStudentTranscript(
  studentId: number,
  viewer?: Principal | null
): StudentTranscriptResponse {
  const { baseStudent, displayId, displayName } = resolveTargetStudent(studentId, viewer);
  const personalOnly = isPersonalOnlyViewer(viewer);
  const canSignRole = canViewerSignTranscript(viewer);

  const histYears = historicalYearStore
    .filter((h) => h.studentId === baseStudent.id)
    .sort((a, b) => a.academicYearId - b.academicYearId)
    .map((h) => buildHistoricalTranscriptYear(h, canSignRole));

  // Đối với HS/PH xem học bạ của học sinh mẫu (1, 13, 14), đảm bảo các môn HK1 lớp 12 của các em hiển thị phần đã công bố;
  // riêng đối với Hiệu trưởng / Giáo vụ / GVCN xem toàn bộ kết quả để ký duyệt học bạ!
  const currentYear = buildCurrentYear3Transcript(baseStudent.id, personalOnly, canSignRole);

  return {
    student: {
      id: displayId,
      studentCode: baseStudent.studentCode,
      moetStudentId: baseStudent.moetStudentId,
      fullName: displayName,
      dateOfBirth: baseStudent.dateOfBirth,
      gender: baseStudent.id === 14 ? 'MALE' : 'FEMALE',
      ethnicity: 'Kinh',
      birthPlace: 'TP. Hồ Chí Minh',
    },
    years: [...histYears, currentYear],
  };
}

export function getFixtureStudentResults(
  studentId: number,
  academicYearId?: number,
  viewer?: Principal | null
): TranscriptYear {
  const transcript = getFixtureStudentTranscript(studentId, viewer);
  if (academicYearId !== undefined) {
    const exact = transcript.years.find((y) => y.academicYearId === academicYearId);
    if (exact) return exact;
  }
  return transcript.years[transcript.years.length - 1];
}

export function signFixtureTranscript(
  studentId: number,
  academicYearId: number,
  revision: number,
  viewer?: Principal | null
): TranscriptYear {
  if (viewer) {
    const roles = getViewerRoles(viewer);
    if (!hasAnyRole(roles, ['principal', 'hieu_truong'])) {
      throw new ApiError(403, 'Chỉ Hiệu trưởng mới có thẩm quyền ký duyệt học bạ.');
    }
  }

  const { baseStudent } = resolveTargetStudent(studentId, viewer);
  const transcript = getFixtureStudentTranscript(baseStudent.id, viewer);
  const targetYear = transcript.years.find((y) => y.academicYearId === academicYearId);

  if (!targetYear) {
    throw new ApiError(404, 'Không tìm thấy năm học cần ký duyệt trong học bạ.');
  }

  if (revision !== targetYear.signoff.revision) {
    throw new ApiError(
      409,
      'Phiên bản học bạ (revision) đã thay đổi. Vui lòng tải lại học bạ trước khi ký duyệt.'
    );
  }

  // Nếu ở năm lớp 12 còn môn chưa chốt cho học sinh này (vd HS5 thiếu CK Toán), từ chối ký
  if (
    targetYear.annual.learningResult === null ||
    targetYear.annual.conductResult === null
  ) {
    throw new ApiError(
      400,
      'Chưa thể ký duyệt học bạ khi kết quả học tập hoặc rèn luyện cả năm của học sinh chưa hoàn tất.'
    );
  }

  const signed: TranscriptSignoff = {
    revision: targetYear.signoff.revision,
    status: 'SIGNED',
    signedBy: viewer?.id ?? 2,
    signedByName: viewer?.fullName || 'ThS. Nguyễn Văn Hòa — Hiệu trưởng',
    signedAt: new Date().toISOString(),
  };

  signoffStore.set(signoffMapKey(baseStudent.id, academicYearId), signed);

  return getFixtureStudentResults(studentId, academicYearId, viewer);
}

export function exportFixtureTranscriptHtml(
  studentId: number,
  academicYearId?: number,
  viewer?: Principal | null
): string {
  const transcript = getFixtureStudentTranscript(studentId, viewer);
  return renderTranscriptPrintHtml(transcript, academicYearId);
}
