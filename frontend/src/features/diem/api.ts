import { apiClient } from '@/api/client';
import { ApiError, type ProblemDetails } from '@/types/api';
import type { Principal } from '@/types/auth';
import {
  createFixtureScoreChangeRequest,
  exportFixtureTranscriptHtml,
  FIXTURE_GRADING_CLASSES,
  FIXTURE_GRADING_SUBJECTS,
  getFixtureClassResults,
  getFixtureGradebook,
  getFixtureStudentResults,
  getFixtureStudentTranscript,
  initializeFixtureGradebook,
  isFixtureScoreChangeId,
  isFixtureScoreId,
  listFixtureScoreChangeRequests,
  resetGradingFixtures,
  resolveFixtureScoreChangeRequest,
  saveFixtureGradebookScores,
  signFixtureTranscript,
  updateFixtureConduct,
  updateFixtureGradebookStatus,
} from './fixtures';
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

let liveGradingApiDetected = false;
let fixtureGradingModeActive = false;

export function isLiveGradingApiDetected(): boolean {
  return liveGradingApiDetected;
}

export function isFixtureGradingModeActive(): boolean {
  return fixtureGradingModeActive;
}

export function resetGradingApiDetection(): void {
  liveGradingApiDetected = false;
  fixtureGradingModeActive = false;
  resetGradingFixtures();
}

/**
 * Chỉ fallback sang dữ liệu mẫu khi endpoint `/api/v1/grading/*` chưa được triển khai trên backend
 * (`404`, lỗi kết nối `status === 0`, hoặc lỗi proxy dev `502/503/504` trước khi `liveGradingApiDetected === true`).
 * Tuyệt đối KHÔNG nuốt lỗi `400`, `401`, `403`, `409`!
 */
export function isGradingApiUnavailable(err: unknown): boolean {
  if (!(err instanceof ApiError)) {
    return false;
  }
  if (
    err.status === 400 ||
    err.status === 401 ||
    err.status === 403 ||
    err.status === 409
  ) {
    return false;
  }
  if (err.status === 0) {
    return !liveGradingApiDetected;
  }
  if (
    !liveGradingApiDetected &&
    (err.status === 404 ||
      err.status === 502 ||
      err.status === 503 ||
      err.status === 504 ||
      (err.status === 500 && !err.detail))
  ) {
    return true;
  }
  return false;
}

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null;
}

function lookupSubjectMeta(subjectId: string): ClassSubjectMeta {
  const upper = subjectId.toUpperCase();
  const known = FIXTURE_GRADING_SUBJECTS.find((s) => s.id === upper);
  if (known) {
    return {
      subjectId,
      subjectName: known.name,
      evaluationMode: known.evaluationMode,
    };
  }
  return {
    subjectId,
    subjectName: subjectId,
    evaluationMode: upper === 'GDTC' || upper === 'HDTN' ? 'COMMENT' : 'SCORE',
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

/**
 * Chuẩn hóa kết quả từ `GET /grading/classes/{classId}/results?termId=…`
 * dù backend trả mảng trực tiếp `[...]` hay `{ classId, termId, students: [...] }` hay các dòng dạng `Year`.
 */
export function normalizeClassResults(
  raw: unknown,
  classId: number,
  termId: number,
  viewer?: Principal | null
): ClassResultsView {
  let rawRows: unknown[] = [];
  let className = FIXTURE_GRADING_CLASSES.find((c) => c.id === classId)?.name ?? `Lớp ${classId}`;
  let termNumber: number | undefined;
  let academicYearId: number | undefined;
  let academicYearName: string | undefined;
  let explicitSubjects: ClassSubjectMeta[] | undefined;
  let explicitCanEditConduct: boolean | undefined;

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
    if (isRecord(raw.permissions) && typeof raw.permissions.canEditConduct === 'boolean') {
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

  const defaultCanEdit = viewer
    ? viewer.grants.some((g) => g.roleId === 'gv_chunhiem' || g.roleId === 'admin')
    : true;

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
      canEditConduct: explicitCanEditConduct ?? defaultCanEdit,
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
  // Chống nhận nhầm trang SPA index.html khi reverse proxy fallback trên 200
  if (html.includes('<div id="root"')) {
    throw new ApiError(404, 'Endpoint xuất học bạ chưa được triển khai trên máy chủ.');
  }
  return html;
}

export const diemApi = {
  async getGradebook(
    classId: number,
    subjectId: string,
    termId: number,
    viewer: Principal | null = null
  ): Promise<GradingDataResult<Tt22Gradebook>> {
    try {
      const data = await apiClient.get<Tt22Gradebook>(
        `/grading/gradebooks/${classId}/${encodeURIComponent(subjectId)}`,
        { params: { termId } }
      );
      liveGradingApiDetected = true;
      fixtureGradingModeActive = false;
      return { data, fromFixture: false };
    } catch (err) {
      if (isGradingApiUnavailable(err)) {
        fixtureGradingModeActive = true;
        return { data: getFixtureGradebook(classId, subjectId, termId, viewer), fromFixture: true };
      }
      throw err;
    }
  },

  async initializeGradebook(
    classId: number,
    subjectId: string,
    payload: InitializeGradebookPayload | number,
    viewer: Principal | null = null
  ): Promise<GradingDataResult<Tt22Gradebook>> {
    const body: InitializeGradebookPayload =
      typeof payload === 'number' ? { termId: payload } : payload;
    try {
      const data = await apiClient.post<Tt22Gradebook, InitializeGradebookPayload>(
        `/grading/gradebooks/${classId}/${encodeURIComponent(subjectId)}/initialize`,
        body
      );
      liveGradingApiDetected = true;
      fixtureGradingModeActive = false;
      return { data, fromFixture: false };
    } catch (err) {
      if (isGradingApiUnavailable(err)) {
        fixtureGradingModeActive = true;
        return {
          data: initializeFixtureGradebook(classId, subjectId, body.termId, viewer),
          fromFixture: true,
        };
      }
      throw err;
    }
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
    viewer: Principal | null = null
  ): Promise<GradingDataResult<Tt22Gradebook>> {
    try {
      const data = await apiClient.put<Tt22Gradebook, SaveGradebookScoresPayload>(
        `/grading/gradebooks/${classId}/${encodeURIComponent(subjectId)}/scores`,
        payload
      );
      liveGradingApiDetected = true;
      fixtureGradingModeActive = false;
      return { data, fromFixture: false };
    } catch (err) {
      if (isGradingApiUnavailable(err)) {
        fixtureGradingModeActive = true;
        return {
          data: saveFixtureGradebookScores(classId, subjectId, payload, viewer),
          fromFixture: true,
        };
      }
      throw err;
    }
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
    viewer: Principal | null = null
  ): Promise<GradingDataResult<Tt22Gradebook>> {
    try {
      const data = await apiClient.put<Tt22Gradebook, UpdateGradebookStatusPayload>(
        `/grading/gradebooks/${classId}/${encodeURIComponent(subjectId)}/status`,
        payload
      );
      liveGradingApiDetected = true;
      fixtureGradingModeActive = false;
      return { data, fromFixture: false };
    } catch (err) {
      if (isGradingApiUnavailable(err)) {
        fixtureGradingModeActive = true;
        return {
          data: updateFixtureGradebookStatus(classId, subjectId, payload, viewer),
          fromFixture: true,
        };
      }
      throw err;
    }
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
    viewer: Principal | null = null
  ): Promise<GradingDataResult<ScoreChangeItem>> {
    // Khi `/grading/*` chưa được gộp nhưng `/score-change-requests` cũ đã có trên 8080,
    // các ô thuộc sổ TT22 mẫu (`scoreId >= 9000` hoặc chế độ fixture đang bật) phải đi qua fixture!
    if (!liveGradingApiDetected && (isFixtureScoreId(payload.scoreId) || fixtureGradingModeActive)) {
      fixtureGradingModeActive = true;
      return {
        data: createFixtureScoreChangeRequest(payload, viewer),
        fromFixture: true,
      };
    }

    try {
      const data = await apiClient.post<ScoreChangeItem, CreateScoreChangePayload>(
        '/score-change-requests',
        payload
      );
      return { data: normalizeScoreChangeItem(data), fromFixture: false };
    } catch (err) {
      if (isGradingApiUnavailable(err)) {
        fixtureGradingModeActive = true;
        return {
          data: createFixtureScoreChangeRequest(payload, viewer),
          fromFixture: true,
        };
      }
      throw err;
    }
  },

  async listScoreChangeRequests(
    params: ScoreChangeListParams = {},
    viewer: Principal | null = null
  ): Promise<GradingPaginatedResult<ScoreChangeItem>> {
    if (!liveGradingApiDetected && fixtureGradingModeActive) {
      const fallback = listFixtureScoreChangeRequests(params, viewer);
      return { ...fallback, fromFixture: true };
    }

    try {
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
    } catch (err) {
      if (isGradingApiUnavailable(err)) {
        fixtureGradingModeActive = true;
        const fallback = listFixtureScoreChangeRequests(params, viewer);
        return { ...fallback, fromFixture: true };
      }
      throw err;
    }
  },

  async resolveScoreChangeRequest(
    id: number,
    payload: ResolveScoreChangePayload,
    viewer: Principal | null = null
  ): Promise<GradingDataResult<ScoreChangeItem>> {
    if (!liveGradingApiDetected && (isFixtureScoreChangeId(id) || fixtureGradingModeActive)) {
      fixtureGradingModeActive = true;
      return {
        data: resolveFixtureScoreChangeRequest(id, payload, viewer),
        fromFixture: true,
      };
    }

    try {
      const data = await apiClient.put<ScoreChangeItem, ResolveScoreChangePayload>(
        `/score-change-requests/${id}/resolve`,
        payload
      );
      return { data: normalizeScoreChangeItem(data), fromFixture: false };
    } catch (err) {
      if (isGradingApiUnavailable(err)) {
        fixtureGradingModeActive = true;
        return {
          data: resolveFixtureScoreChangeRequest(id, payload, viewer),
          fromFixture: true,
        };
      }
      throw err;
    }
  },

  async getClassResults(
    classId: number,
    termId: number,
    viewer: Principal | null = null
  ): Promise<GradingDataResult<ClassResultsView>> {
    try {
      const raw = await apiClient.get<unknown>(`/grading/classes/${classId}/results`, {
        params: { termId },
      });
      liveGradingApiDetected = true;
      fixtureGradingModeActive = false;
      return {
        data: normalizeClassResults(raw, classId, termId, viewer),
        fromFixture: false,
      };
    } catch (err) {
      if (isGradingApiUnavailable(err)) {
        fixtureGradingModeActive = true;
        return {
          data: getFixtureClassResults(classId, termId, viewer),
          fromFixture: true,
        };
      }
      throw err;
    }
  },

  async updateConduct(
    classId: number,
    studentId: number,
    payload: UpdateConductPayload,
    viewer: Principal | null = null
  ): Promise<GradingDataResult<ClassStudentTermResultRow>> {
    try {
      const raw = await apiClient.put<unknown, UpdateConductPayload>(
        `/grading/classes/${classId}/conduct/${studentId}`,
        payload
      );
      liveGradingApiDetected = true;
      fixtureGradingModeActive = false;
      return {
        data: normalizeClassStudentResultRow(raw, payload.termId),
        fromFixture: false,
      };
    } catch (err) {
      if (isGradingApiUnavailable(err)) {
        fixtureGradingModeActive = true;
        return {
          data: updateFixtureConduct(classId, studentId, payload, viewer),
          fromFixture: true,
        };
      }
      throw err;
    }
  },

  async getStudentResults(
    studentId: number,
    academicYearId?: number,
    viewer: Principal | null = null
  ): Promise<GradingDataResult<TranscriptYear>> {
    try {
      const raw = await apiClient.get<unknown>(`/grading/students/${studentId}/results`, {
        params: { academicYearId },
      });
      liveGradingApiDetected = true;
      fixtureGradingModeActive = false;
      return {
        data: normalizeTranscriptYear(raw),
        fromFixture: false,
      };
    } catch (err) {
      if (isGradingApiUnavailable(err)) {
        fixtureGradingModeActive = true;
        return {
          data: getFixtureStudentResults(studentId, academicYearId, viewer),
          fromFixture: true,
        };
      }
      throw err;
    }
  },

  async getStudentTranscript(
    studentId: number,
    viewer: Principal | null = null
  ): Promise<GradingDataResult<StudentTranscriptResponse>> {
    try {
      const raw = await apiClient.get<StudentTranscriptResponse>(
        `/grading/students/${studentId}/transcript`
      );
      liveGradingApiDetected = true;
      fixtureGradingModeActive = false;
      return {
        data: normalizeStudentTranscript(raw),
        fromFixture: false,
      };
    } catch (err) {
      if (isGradingApiUnavailable(err)) {
        fixtureGradingModeActive = true;
        return {
          data: getFixtureStudentTranscript(studentId, viewer),
          fromFixture: true,
        };
      }
      throw err;
    }
  },

  async signTranscript(
    studentId: number,
    academicYearId: number,
    payload: SignTranscriptPayload | number,
    viewer: Principal | null = null
  ): Promise<GradingDataResult<TranscriptYear>> {
    const body: SignTranscriptPayload =
      typeof payload === 'number' ? { revision: payload } : payload;
    try {
      const raw = await apiClient.post<unknown, SignTranscriptPayload>(
        `/grading/students/${studentId}/transcript/${academicYearId}/sign`,
        body
      );
      liveGradingApiDetected = true;
      fixtureGradingModeActive = false;
      return {
        data: normalizeTranscriptYear(raw),
        fromFixture: false,
      };
    } catch (err) {
      if (isGradingApiUnavailable(err)) {
        fixtureGradingModeActive = true;
        return {
          data: signFixtureTranscript(studentId, academicYearId, body.revision, viewer),
          fromFixture: true,
        };
      }
      throw err;
    }
  },

  async exportTranscriptHtml(
    studentId: number,
    academicYearId?: number,
    viewer: Principal | null = null
  ): Promise<GradingDataResult<string>> {
    try {
      const html = await fetchTranscriptExportHtml(studentId, academicYearId);
      liveGradingApiDetected = true;
      fixtureGradingModeActive = false;
      return { data: html, fromFixture: false };
    } catch (err) {
      if (isGradingApiUnavailable(err)) {
        fixtureGradingModeActive = true;
        return {
          data: exportFixtureTranscriptHtml(studentId, academicYearId, viewer),
          fromFixture: true,
        };
      }
      throw err;
    }
  },
};

export const gradingTt22Api = diemApi;
export const api = diemApi;
