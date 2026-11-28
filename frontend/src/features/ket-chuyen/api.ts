import { apiClient } from '@/api/client';
import type {
  RolloverAcademicYearItem,
  RolloverBlockerItem,
  RolloverClassPreviewItem,
  RolloverConfirmPayload,
  RolloverCounts,
  RolloverPreviewPayload,
  RolloverPreviewResponse,
  RolloverRunEntry,
  RolloverRunStatusCode,
  RolloverUndoPayload,
} from './types';

/**
 * Hằng số đường dẫn REST của phân hệ Kết chuyển năm học (`TUYENSINH-KETCHUYEN-API.md`).
 * Tiền tố `/api/v1` do `apiClient` tự ghép. Không dùng dữ liệu giả hay fallback mẫu trong runtime thật.
 */
export const YEAR_ROLLOVER_ENDPOINTS = {
  ACADEMIC_YEARS: '/academic-years',
  RUNS: '/rollover/runs',
  runById: (runId: number | string) =>
    `/rollover/runs/${encodeURIComponent(String(runId))}`,
  PREVIEW: '/rollover/preview',
  CONFIRM: '/rollover/confirm',
  undoById: (runId: number | string) =>
    `/rollover/runs/${encodeURIComponent(String(runId))}/undo`,
  graduationDecisions: (sourceYearId: number | string) =>
    `/rollover/years/${encodeURIComponent(String(sourceYearId))}/graduation-decisions`,
} as const;

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null;
}

function unwrapData(raw: unknown): unknown {
  if (
    isRecord(raw) &&
    'data' in raw &&
    raw.data !== undefined &&
    Object.keys(raw).every(
      (k) => k === 'data' || k === 'meta' || k === 'message' || k === 'timestamp' || k === 'success'
    )
  ) {
    return raw.data;
  }
  return raw;
}

function asNumber(val: unknown, fallback = 0): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const parsed = Number(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function asNullableNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const parsed = Number(val);
  return Number.isFinite(parsed) ? parsed : null;
}

function asString(val: unknown, fallback = ''): string {
  return typeof val === 'string' ? val : fallback;
}

function asNullableString(val: unknown): string | null {
  return typeof val === 'string' && val.trim() !== '' ? val : null;
}

function normalizeCounts(raw: unknown): RolloverCounts {
  const rec = isRecord(raw) ? raw : {};
  return {
    promoted: asNumber(rec.promoted ?? rec.promotedCount),
    retained: asNumber(rec.retained ?? rec.retainedCount),
    graduated: asNumber(rec.graduated ?? rec.graduatedCount),
  };
}

function normalizeBlocker(raw: unknown, idx: number): RolloverBlockerItem {
  if (!isRecord(raw)) {
    return {
      code: `BLOCKER_${idx + 1}`,
      message: typeof raw === 'string' ? raw : `Hạng mục điều kiện #${idx + 1} chưa đạt`,
      count: 1,
    };
  }
  return {
    code: asString(raw.code, `BLOCKER_${idx + 1}`),
    message: asString(raw.message ?? raw.detail, 'Điều kiện kết chuyển chưa hoàn tất.'),
    count: asNumber(raw.count, 1),
  };
}

function normalizeClassPreviewItem(raw: unknown, idx: number): RolloverClassPreviewItem {
  const rec = isRecord(raw) ? raw : {};
  const className = asString(rec.className ?? rec.targetClassName, `Lớp #${idx + 1}`);
  const gradeLevel = asNumber(rec.gradeLevel ?? rec.targetGradeLevel ?? rec.sourceGradeLevel, 10);
  const promoted = asNumber(rec.promoted ?? rec.promotedCount);
  const retained = asNumber(rec.retained ?? rec.retainedCount);
  const combinationCode = asNullableString(rec.combinationCode);

  return {
    rowKey: asString(rec.rowKey, `${gradeLevel}-${className}-${idx}`),
    className,
    gradeLevel,
    combinationCode,
    combinationName: asNullableString(rec.combinationName),
    promoted,
    retained,
    teacherId: asNullableNumber(rec.teacherId ?? rec.proposedHomeroomTeacherId),
    teacherName: asNullableString(rec.teacherName ?? rec.proposedHomeroomTeacherName),
    expectedSize: asNumber(rec.expectedSize, promoted + retained),
  };
}

function normalizePreviewResponse(
  raw: unknown,
  fallbackPayload?: RolloverPreviewPayload
): RolloverPreviewResponse {
  const rec = isRecord(raw) ? raw : {};
  const blockers = Array.isArray(rec.blockers) ? rec.blockers.map(normalizeBlocker) : [];
  const classes = Array.isArray(rec.classes)
    ? rec.classes.map(normalizeClassPreviewItem)
    : [];
  const counts = normalizeCounts(rec.counts);
  const canConfirm =
    typeof rec.canConfirm === 'boolean' ? rec.canConfirm : blockers.length === 0;

  return {
    previewToken: asString(rec.previewToken),
    canConfirm,
    blockers,
    classes,
    counts,
    assignmentCount: asNumber(rec.assignmentCount),
    statusLabel: asNullableString(rec.statusLabel),
    sourceYearId: asNullableNumber(rec.sourceYearId) ?? fallbackPayload?.sourceYearId,
    targetYearName: asNullableString(rec.targetYearName) ?? fallbackPayload?.targetYearName,
    startDate: asNullableString(rec.startDate) ?? fallbackPayload?.startDate,
    endDate: asNullableString(rec.endDate) ?? fallbackPayload?.endDate,
    terms: fallbackPayload?.terms,
    generatedAt: asNullableString(rec.generatedAt),
  };
}

function normalizeRunStatus(rawStatus: string): RolloverRunStatusCode {
  const upper = rawStatus.trim().toUpperCase();
  if (upper === 'UNDONE' || upper === 'ROLLED_BACK') {
    return 'UNDONE';
  }
  return 'CONFIRMED';
}

function normalizeRunEntry(raw: unknown): RolloverRunEntry {
  const rec = isRecord(raw) ? raw : {};
  const status = normalizeRunStatus(asString(rec.status, 'CONFIRMED'));

  return {
    id: asNumber(rec.id),
    sourceYearId: asNumber(rec.sourceYearId ?? rec.sourceAcademicYearId),
    targetYearId: asNullableNumber(rec.targetYearId ?? rec.targetAcademicYearId),
    sourceYearName: asNullableString(rec.sourceYearName ?? rec.sourceAcademicYearName),
    targetYearName: asNullableString(rec.targetYearName ?? rec.targetAcademicYearName),
    status,
    statusLabel: asNullableString(rec.statusLabel),
    counts: isRecord(rec.counts)
      ? normalizeCounts(rec.counts)
      : normalizeCounts({
          promoted: rec.promoted ?? rec.promotedCount,
          retained: rec.retained ?? rec.retainedCount,
          graduated: rec.graduated ?? rec.graduatedCount,
        }),
    assignmentCount: asNullableNumber(rec.assignmentCount ?? rec.copiedAssignmentCount),
    confirmedAt: asString(rec.confirmedAt ?? rec.executedAt),
    undoDeadline: asNullableString(rec.undoDeadline ?? rec.rollbackDeadlineAt),
    undoneAt: asNullableString(rec.undoneAt ?? rec.rolledBackAt),
    undoReason: asNullableString(rec.undoReason ?? rec.rollbackReason),
    confirmedByName: asNullableString(rec.confirmedByName ?? rec.executedByName),
    confirmedByRole: asNullableString(rec.confirmedByRole ?? rec.executedByRole),
    undoneByName: asNullableString(rec.undoneByName ?? rec.rolledBackByName),
    canUndo:
      typeof rec.canUndo === 'boolean'
        ? rec.canUndo
        : typeof rec.canRollbackSameDay === 'boolean'
          ? rec.canRollbackSameDay
          : undefined,
  };
}

export const yearRolloverApi = {
  listAcademicYears: async (): Promise<RolloverAcademicYearItem[]> => {
    const raw = unwrapData(
      await apiClient.get<unknown>(YEAR_ROLLOVER_ENDPOINTS.ACADEMIC_YEARS)
    );
    return Array.isArray(raw) ? (raw as RolloverAcademicYearItem[]) : [];
  },

  previewRollover: async (
    payload: RolloverPreviewPayload
  ): Promise<RolloverPreviewResponse> => {
    const raw = await apiClient.post<unknown, RolloverPreviewPayload>(
      YEAR_ROLLOVER_ENDPOINTS.PREVIEW,
      payload
    );
    return normalizePreviewResponse(unwrapData(raw), payload);
  },

  confirmRollover: async (payload: RolloverConfirmPayload): Promise<RolloverRunEntry> => {
    const raw = await apiClient.post<unknown, RolloverConfirmPayload>(
      YEAR_ROLLOVER_ENDPOINTS.CONFIRM,
      payload
    );
    return normalizeRunEntry(unwrapData(raw));
  },

  listRuns: async (sourceYearId?: number): Promise<RolloverRunEntry[]> => {
    const raw = unwrapData(
      await apiClient.get<unknown>(
        YEAR_ROLLOVER_ENDPOINTS.RUNS,
        sourceYearId !== undefined ? { params: { sourceYearId } } : undefined
      )
    );
    if (Array.isArray(raw)) {
      return raw.map(normalizeRunEntry);
    }
    if (isRecord(raw) && Array.isArray(raw.items)) {
      return raw.items.map(normalizeRunEntry);
    }
    if (isRecord(raw) && Array.isArray(raw.data)) {
      return raw.data.map(normalizeRunEntry);
    }
    return [];
  },

  getRunDetail: async (runId: number): Promise<RolloverRunEntry> => {
    const raw = await apiClient.get<unknown>(YEAR_ROLLOVER_ENDPOINTS.runById(runId));
    return normalizeRunEntry(unwrapData(raw));
  },

  undoRun: async (
    runId: number,
    payload: RolloverUndoPayload
  ): Promise<RolloverRunEntry> => {
    const raw = await apiClient.post<unknown, RolloverUndoPayload>(
      YEAR_ROLLOVER_ENDPOINTS.undoById(runId),
      payload
    );
    return normalizeRunEntry(unwrapData(raw));
  },

  saveGraduationDecisions: async (
    sourceYearId: number,
    decisions: Array<{ studentId: number; graduated: boolean; decisionReference?: string }>
  ): Promise<{ recorded: number }> => {
    const raw = unwrapData(
      await apiClient.put<unknown>(
        YEAR_ROLLOVER_ENDPOINTS.graduationDecisions(sourceYearId),
        { decisions }
      )
    );
    const rec = isRecord(raw) ? raw : {};
    return { recorded: asNumber(rec.recorded, decisions.length) };
  },
};
