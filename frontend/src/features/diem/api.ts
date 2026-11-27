import { apiClient } from '@/api/client';
import { ApiError, type ProblemDetails } from '@/types/api';
import type { Principal } from '@/types/auth';
import type {
  ClassResultsView,
  ClassStudentTermResultRow,
  ClassSubjectMeta,
  CommentGrade,
  CreateScoreChangePayload,
  EvaluationMode,
  GradingDataResult,
  GradingPaginatedResult,
  InitializeGradebookPayload,
  ResolveScoreChangePayload,
  SaveGradebookScoresPayload,
  ScoreChangeItem,
  ScoreChangeListParams,
  SignTranscriptPayload,
  StudentTranscriptResponse,
  TranscriptYear,
  Tt22Gradebook,
  Tt22Level,
  UpdateConductPayload,
  UpdateGradebookStatusPayload,
} from './types';

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null;
}

const KNOWN_SUBJECT_META: Record<string, { name: string; mode: EvaluationMode }> = {
  TOAN: { name: 'Toán', mode: 'SCORE' },
  VAN: { name: 'Ngữ văn', mode: 'SCORE' },
  NGU_VAN: { name: 'Ngữ văn', mode: 'SCORE' },
  ANH: { name: 'Ngoại ngữ 1', mode: 'SCORE' },
  TIENG_ANH: { name: 'Tiếng Anh', mode: 'SCORE' },
  SU: { name: 'Lịch sử', mode: 'SCORE' },
  LICH_SU: { name: 'Lịch sử', mode: 'SCORE' },
  LY: { name: 'Vật lí', mode: 'SCORE' },
  VAT_LI: { name: 'Vật lí', mode: 'SCORE' },
  HOA: { name: 'Hoá học', mode: 'SCORE' },
  SINH: { name: 'Sinh học', mode: 'SCORE' },
  DIA: { name: 'Địa lí', mode: 'SCORE' },
  GDCD: { name: 'GDKT & Pháp luật', mode: 'SCORE' },
  TIN_HOC: { name: 'Tin học', mode: 'SCORE' },
  CONG_NGHE: { name: 'Công nghệ', mode: 'SCORE' },
  QPAN: { name: 'GDQP và An ninh', mode: 'SCORE' },
  GDQP_AN: { name: 'GDQP và An ninh', mode: 'SCORE' },
  CHUYEN_DE: { name: 'Chuyên đề học tập', mode: 'SCORE' },
  THE_DUC: { name: 'Giáo dục thể chất', mode: 'COMMENT' },
  GDTC: { name: 'Giáo dục thể chất', mode: 'COMMENT' },
  HDTN_HN: { name: 'HĐTN, hướng nghiệp', mode: 'COMMENT' },
  HDTN: { name: 'HĐTN, hướng nghiệp', mode: 'COMMENT' },
  GD_DIA_PHUONG: { name: 'GD địa phương', mode: 'COMMENT' },
  AM_NHAC: { name: 'Âm nhạc', mode: 'COMMENT' },
  MI_THUAT: { name: 'Mĩ thuật', mode: 'COMMENT' },
};

function lookupSubjectMeta(subjectId: string): ClassSubjectMeta {
  const upper = subjectId.toUpperCase();
  const known = KNOWN_SUBJECT_META[upper];
  if (known) {
    return {
      subjectId,
      subjectName: known.name,
      evaluationMode: known.mode,
    };
  }
  return {
    subjectId,
    subjectName: subjectId,
    evaluationMode: 'SCORE',
  };
}

export function normalizeScoreChangeItem(raw: ScoreChangeItem): ScoreChangeItem {
  return {
    ...raw,
    oldValue: typeof raw.oldValue === 'number' ? raw.oldValue : null,
    newValue: typeof raw.newValue === 'number' ? raw.newValue : null,
    oldCommentValue: raw.oldCommentValue ?? null,
    newCommentValue: raw.newCommentValue ?? null,
    evidenceFileId: raw.evidenceFileId ?? null,
    reviewerId: raw.reviewerId ?? null,
    reviewNotes: raw.reviewNotes ?? null,
    reviewedAt: raw.reviewedAt ?? null,
  };
}

export function normalizeClassStudentResultRow(
  raw: unknown,
  termId?: number
): ClassStudentTermResultRow {
  const rec = isRecord(raw) ? raw : {};
  const studentObj = isRecord(rec.student) ? rec.student : undefined;

  let termObj: Record<string, unknown> = rec;
  if (isRecord(rec.result)) {
    termObj = rec.result;
  } else if (isRecord(rec.term)) {
    termObj = rec.term;
  } else if (Array.isArray(rec.terms) && rec.terms.length > 0) {
    const matched = rec.terms.find(
      (t) => isRecord(t) && (termId === undefined || Number(t.termId) === termId)
    );
    const chosen = matched ?? rec.terms[0];
    if (isRecord(chosen)) {
      termObj = chosen;
    }
  }

  const subjectAverages: Record<string, number | CommentGrade | null> = {};

  if (isRecord(rec.subjectAverages)) {
    for (const [k, v] of Object.entries(rec.subjectAverages)) {
      if (typeof v === 'number' || v === 'DAT' || v === 'CHUA_DAT' || v === null) {
        subjectAverages[k] = v;
      }
    }
  }

  if (Array.isArray(rec.subjects)) {
    for (const item of rec.subjects) {
      if (!isRecord(item) || typeof item.subjectId !== 'string') continue;
      const mode: EvaluationMode = item.evaluationMode === 'COMMENT' ? 'COMMENT' : 'SCORE';
      let source: Record<string, unknown> = item;
      if (Array.isArray(item.terms) && item.terms.length > 0) {
        const matchedTerm = item.terms.find(
          (t) => isRecord(t) && (termId === undefined || Number(t.termId) === termId)
        );
        const picked = matchedTerm ?? item.terms[0];
        if (isRecord(picked)) {
          source = picked;
        }
      }
      if (mode === 'COMMENT') {
        const cVal = source.commentValue;
        subjectAverages[item.subjectId] =
          cVal === 'DAT' || cVal === 'CHUA_DAT' ? cVal : null;
      } else {
        const avg = source.average;
        subjectAverages[item.subjectId] =
          typeof avg === 'number' && Number.isFinite(avg) ? avg : null;
      }
    }
  }

  const numericVals = Object.values(subjectAverages).filter(
    (v): v is number => typeof v === 'number' && Number.isFinite(v)
  );
  const computedMean =
    numericVals.length > 0
      ? Math.round((numericVals.reduce((a, b) => a + b, 0) / numericVals.length + Number.EPSILON) * 10) / 10
      : null;

  const rawTermAvg = rec.termAverage ?? termObj.termAverage;

  const toTt22Level = (val: unknown): Tt22Level | null =>
    val === 'TOT' || val === 'KHA' || val === 'DAT' || val === 'CHUA_DAT' ? val : null;

  const rawTitle = termObj.title ?? rec.title;
  const title = rawTitle === 'HS_XUAT_SAC' || rawTitle === 'HS_GIOI' ? rawTitle : null;

  return {
    studentId: Number(rec.studentId ?? rec.id ?? studentObj?.id ?? 0),
    studentCode: String(rec.studentCode ?? studentObj?.studentCode ?? ''),
    fullName: String(rec.fullName ?? rec.studentName ?? studentObj?.fullName ?? ''),
    subjectAverages: Object.keys(subjectAverages).length > 0 ? subjectAverages : undefined,
    termAverage: typeof rawTermAvg === 'number' ? rawTermAvg : computedMean,
    learningResult: toTt22Level(termObj.learningResult ?? rec.learningResult),
    conductResult: toTt22Level(termObj.conductResult ?? rec.conductResult),
    title,
    excusedAbsences: Number(termObj.excusedAbsences ?? rec.excusedAbsences ?? 0) || 0,
    unexcusedAbsences: Number(termObj.unexcusedAbsences ?? rec.unexcusedAbsences ?? 0) || 0,
    homeroomComment:
      typeof (termObj.homeroomComment ?? rec.homeroomComment) === 'string'
        ? ((termObj.homeroomComment ?? rec.homeroomComment) as string)
        : null,
    version: Number(termObj.version ?? rec.version ?? 0) || 0,
    lockedAt:
      typeof (termObj.lockedAt ?? rec.lockedAt) === 'string'
        ? ((termObj.lockedAt ?? rec.lockedAt) as string)
        : null,
    rankInClass:
      typeof (termObj.rankInClass ?? rec.rankInClass) === 'number'
        ? Number(termObj.rankInClass ?? rec.rankInClass)
        : null,
    complete:
      typeof rec.complete === 'boolean'
        ? rec.complete
        : toTt22Level(termObj.learningResult ?? rec.learningResult) !== null,
  };
}

export function normalizeClassResults(
  raw: unknown,
  classId: number,
  termId: number,
  _viewer?: Principal | null
): ClassResultsView {
  let rawRows: unknown[] = [];
  let className = `Lớp ${classId}`;
  let termNumber: number | undefined;
  let academicYearId: number | undefined;
  let academicYearName: string | undefined;
  let explicitSubjects: ClassSubjectMeta[] | undefined;
  let explicitCanEditConduct = false;

  if (Array.isArray(raw)) {
    rawRows = raw;
  } else if (isRecord(raw)) {
    if (typeof raw.className === 'string' && raw.className) {
      className = raw.className;
    }
    if (typeof raw.termNumber === 'number') {
      termNumber = raw.termNumber;
    }
    if (typeof raw.academicYearId === 'number') {
      academicYearId = raw.academicYearId;
    }
    if (typeof raw.academicYearName === 'string') {
      academicYearName = raw.academicYearName;
    }
    if (typeof raw.canEditConduct === 'boolean') {
      explicitCanEditConduct = raw.canEditConduct;
    } else if (isRecord(raw.permissions) && typeof raw.permissions.canEditConduct === 'boolean') {
      explicitCanEditConduct = raw.permissions.canEditConduct;
    }
    if (Array.isArray(raw.subjects)) {
      explicitSubjects = raw.subjects
        .filter((s): s is Record<string, unknown> => isRecord(s) && typeof s.subjectId === 'string')
        .map((s) => ({
          subjectId: String(s.subjectId),
          subjectName:
            typeof s.subjectName === 'string' && s.subjectName
              ? s.subjectName
              : lookupSubjectMeta(String(s.subjectId)).subjectName,
          evaluationMode: s.evaluationMode === 'COMMENT' ? 'COMMENT' : 'SCORE',
        }));
    }
    if (Array.isArray(raw.students)) {
      rawRows = raw.students;
    } else if (Array.isArray(raw.rows)) {
      rawRows = raw.rows;
    } else if (Array.isArray(raw.items)) {
      rawRows = raw.items;
    }
  }

  const students = rawRows.map((row) => normalizeClassStudentResultRow(row, termId));

  let subjects: ClassSubjectMeta[] = explicitSubjects ?? [];
  if (subjects.length === 0) {
    const discovered = new Map<string, ClassSubjectMeta>();
    for (const rawRow of rawRows) {
      if (isRecord(rawRow) && Array.isArray(rawRow.subjects)) {
        for (const sub of rawRow.subjects) {
          if (isRecord(sub) && typeof sub.subjectId === 'string' && !discovered.has(sub.subjectId)) {
            discovered.set(sub.subjectId, {
              subjectId: sub.subjectId,
              subjectName:
                typeof sub.subjectName === 'string' && sub.subjectName
                  ? sub.subjectName
                  : lookupSubjectMeta(sub.subjectId).subjectName,
              evaluationMode: sub.evaluationMode === 'COMMENT' ? 'COMMENT' : 'SCORE',
            });
          }
        }
      }
    }
    for (const st of students) {
      if (st.subjectAverages) {
        for (const subjectId of Object.keys(st.subjectAverages)) {
          if (!discovered.has(subjectId)) {
            discovered.set(subjectId, lookupSubjectMeta(subjectId));
          }
        }
      }
    }
    subjects = Array.from(discovered.values());
  }

  return {
    classId,
    className,
    termId,
    termNumber,
    academicYearId,
    academicYearName,
    subjects,
    students,
    permissions: {
      canEditConduct: explicitCanEditConduct,
    },
  };
}

export function normalizeTranscriptYear(raw: unknown): TranscriptYear {
  if (isRecord(raw) && isRecord(raw.year) && !Array.isArray(raw.subjects)) {
    return raw.year as unknown as TranscriptYear;
  }
  return raw as TranscriptYear;
}

export function normalizeStudentTranscript(raw: StudentTranscriptResponse): StudentTranscriptResponse {
  return {
    student: {
      id: raw.student.id,
      studentCode: raw.student.studentCode,
      moetStudentId: raw.student.moetStudentId ?? null,
      fullName: raw.student.fullName,
      dateOfBirth: raw.student.dateOfBirth ?? null,
      gender: raw.student.gender ?? null,
      ethnicity: raw.student.ethnicity ?? null,
      birthPlace: raw.student.birthPlace ?? null,
    },
    years: Array.isArray(raw.years) ? raw.years : [],
  };
}

async function fetchTranscriptExportHtml(
  studentId: number,
  academicYearId?: number
): Promise<string> {
  const query =
    academicYearId !== undefined ? `?academicYearId=${encodeURIComponent(String(academicYearId))}` : '';
  const url = `/api/v1/grading/students/${studentId}/transcript/export${query}`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'text/html, application/problem+json, application/json',
      },
      credentials: 'include',
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    throw new ApiError(0, `Không thể kết nối đến máy chủ (${message}).`);
  }

  const contentType = response.headers.get('content-type') || '';

  if (!response.ok) {
    if (contentType.includes('json')) {
      let problem: ProblemDetails | null = null;
      try {
        problem = (await response.json()) as ProblemDetails;
      } catch {
        problem = null;
      }
      const message =
        problem?.message ||
        problem?.detail ||
        problem?.title ||
        `Yêu cầu xuất học bạ thất bại với mã HTTP ${response.status}`;
      throw new ApiError(response.status, message, problem?.detail, undefined, problem?.title);
    }
    throw new ApiError(
      response.status,
      `Yêu cầu xuất học bạ thất bại với mã HTTP ${response.status}`
    );
  }

  if (contentType.includes('application/json')) {
    const payload = (await response.json()) as Record<string, unknown>;
    if (typeof payload.data === 'string') {
      return payload.data;
    }
  }

  const html = await response.text();
  if (html.includes('<div id="root"')) {
    throw new ApiError(404, 'Endpoint xuất học bạ chưa được triển khai trên máy chủ.');
  }
  return html;
}

/**
 * Lớp gọi API Điểm & Học bạ thật (`/api/v1/grading/*`, `/api/v1/score-change-requests*`).
 * Tuyệt đối KHÔNG tự chuyển sang dữ liệu mẫu khi API trả 404, 403 hay mất mạng.
 */
export const diemApi = {
  async getGradebook(
    classId: number,
    subjectId: string,
    termId: number,
    _viewer: Principal | null = null
  ): Promise<GradingDataResult<Tt22Gradebook>> {
    const data = await apiClient.get<Tt22Gradebook>(
      `/grading/gradebooks/${classId}/${encodeURIComponent(subjectId)}`,
      { params: { termId } }
    );
    return { data, fromFixture: false };
  },

  async initializeGradebook(
    classId: number,
    subjectId: string,
    payload: InitializeGradebookPayload | number,
    _viewer: Principal | null = null
  ): Promise<GradingDataResult<Tt22Gradebook>> {
    const body: InitializeGradebookPayload =
      typeof payload === 'number' ? { termId: payload } : payload;
    const data = await apiClient.post<Tt22Gradebook, InitializeGradebookPayload>(
      `/grading/gradebooks/${classId}/${encodeURIComponent(subjectId)}/initialize`,
      body
    );
    return { data, fromFixture: false };
  },

  async initialize(
    classId: number,
    subjectId: string,
    payload: InitializeGradebookPayload | number,
    viewer: Principal | null = null
  ): Promise<GradingDataResult<Tt22Gradebook>> {
    return diemApi.initializeGradebook(classId, subjectId, payload, viewer);
  },

  async saveGradebookScores(
    classId: number,
    subjectId: string,
    payload: SaveGradebookScoresPayload,
    _viewer: Principal | null = null
  ): Promise<GradingDataResult<Tt22Gradebook>> {
    const data = await apiClient.put<Tt22Gradebook, SaveGradebookScoresPayload>(
      `/grading/gradebooks/${classId}/${encodeURIComponent(subjectId)}/scores`,
      payload
    );
    return { data, fromFixture: false };
  },

  async saveScores(
    classId: number,
    subjectId: string,
    payload: SaveGradebookScoresPayload,
    viewer: Principal | null = null
  ): Promise<GradingDataResult<Tt22Gradebook>> {
    return diemApi.saveGradebookScores(classId, subjectId, payload, viewer);
  },

  async updateGradebookStatus(
    classId: number,
    subjectId: string,
    payload: UpdateGradebookStatusPayload,
    _viewer: Principal | null = null
  ): Promise<GradingDataResult<Tt22Gradebook>> {
    const data = await apiClient.put<Tt22Gradebook, UpdateGradebookStatusPayload>(
      `/grading/gradebooks/${classId}/${encodeURIComponent(subjectId)}/status`,
      payload
    );
    return { data, fromFixture: false };
  },

  async updateStatus(
    classId: number,
    subjectId: string,
    payload: UpdateGradebookStatusPayload,
    viewer: Principal | null = null
  ): Promise<GradingDataResult<Tt22Gradebook>> {
    return diemApi.updateGradebookStatus(classId, subjectId, payload, viewer);
  },

  async createScoreChangeRequest(
    payload: CreateScoreChangePayload,
    _viewer: Principal | null = null
  ): Promise<GradingDataResult<ScoreChangeItem>> {
    const data = await apiClient.post<ScoreChangeItem, CreateScoreChangePayload>(
      '/score-change-requests',
      payload
    );
    return { data: normalizeScoreChangeItem(data), fromFixture: false };
  },

  async listScoreChangeRequests(
    params: ScoreChangeListParams = {},
    _viewer: Principal | null = null
  ): Promise<GradingPaginatedResult<ScoreChangeItem>> {
    const res = await apiClient.getPaginated<ScoreChangeItem>('/score-change-requests', {
      params: {
        status: params.status || undefined,
        page: params.page ?? 1,
        size: params.size ?? 20,
      },
    });
    const items = res.items.map((item) => normalizeScoreChangeItem(item));
    return {
      data: items,
      items,
      meta: { ...res.meta, page: params.page ?? 1 },
      fromFixture: false,
    };
  },

  async resolveScoreChangeRequest(
    id: number,
    payload: ResolveScoreChangePayload,
    _viewer: Principal | null = null
  ): Promise<GradingDataResult<ScoreChangeItem>> {
    const data = await apiClient.put<ScoreChangeItem, ResolveScoreChangePayload>(
      `/score-change-requests/${id}/resolve`,
      payload
    );
    return { data: normalizeScoreChangeItem(data), fromFixture: false };
  },

  async getClassResults(
    classId: number,
    termId: number,
    viewer: Principal | null = null
  ): Promise<GradingDataResult<ClassResultsView>> {
    const raw = await apiClient.get<unknown>(`/grading/classes/${classId}/results`, {
      params: { termId },
    });
    return {
      data: normalizeClassResults(raw, classId, termId, viewer),
      fromFixture: false,
    };
  },

  async updateConduct(
    classId: number,
    studentId: number,
    payload: UpdateConductPayload,
    _viewer: Principal | null = null
  ): Promise<GradingDataResult<ClassStudentTermResultRow>> {
    const raw = await apiClient.put<unknown, UpdateConductPayload>(
      `/grading/classes/${classId}/conduct/${studentId}`,
      payload
    );
    return {
      data: normalizeClassStudentResultRow(raw, payload.termId),
      fromFixture: false,
    };
  },

  async getStudentResults(
    studentId: number,
    academicYearId?: number,
    _viewer: Principal | null = null
  ): Promise<GradingDataResult<TranscriptYear>> {
    const raw = await apiClient.get<unknown>(`/grading/students/${studentId}/results`, {
      params: { academicYearId },
    });
    return {
      data: normalizeTranscriptYear(raw),
      fromFixture: false,
    };
  },

  async getStudentTranscript(
    studentId: number,
    _viewer: Principal | null = null
  ): Promise<GradingDataResult<StudentTranscriptResponse>> {
    const raw = await apiClient.get<StudentTranscriptResponse>(
      `/grading/students/${studentId}/transcript`
    );
    return {
      data: normalizeStudentTranscript(raw),
      fromFixture: false,
    };
  },

  async signTranscript(
    studentId: number,
    academicYearId: number,
    payload: SignTranscriptPayload | number,
    _viewer: Principal | null = null
  ): Promise<GradingDataResult<TranscriptYear>> {
    const body: SignTranscriptPayload =
      typeof payload === 'number' ? { revision: payload } : payload;
    const raw = await apiClient.post<unknown, SignTranscriptPayload>(
      `/grading/students/${studentId}/transcript/${academicYearId}/sign`,
      body
    );
    return {
      data: normalizeTranscriptYear(raw),
      fromFixture: false,
    };
  },

  async exportTranscriptHtml(
    studentId: number,
    academicYearId?: number,
    _viewer: Principal | null = null
  ): Promise<GradingDataResult<string>> {
    const html = await fetchTranscriptExportHtml(studentId, academicYearId);
    return { data: html, fromFixture: false };
  },
};

export const gradingTt22Api = diemApi;
export const api = diemApi;
