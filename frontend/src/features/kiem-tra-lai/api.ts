import { authApi } from '@/api/auth';
import { apiClient } from '@/api/client';
import { ApiError } from '@/types/api';
import type {
  FinalizeRetestPayload,
  GuardianLinkedChildOption,
  RetestCaseDto,
  RetestGenerateResult,
  RetestPreviewDto,
  RetestRevisionDto,
  RetestScheduleRowDto,
  SetRetestResultPayload,
  SetRetestSchedulePayload,
  SetSummerTrainingPayload,
} from './types';

export const RETEST_ENDPOINTS = {
  CASES: (yearId: number) => `/retest/years/${yearId}/cases`,
  GENERATE_CASES: (yearId: number) => `/retest/years/${yearId}/cases/generate`,
  CASE_DETAIL: (yearId: number, studentId: number) => `/retest/years/${yearId}/cases/${studentId}`,
  SCHEDULE: (yearId: number) => `/retest/years/${yearId}/schedule`,
  SUBJECT_SCHEDULE: (yearId: number, studentId: number, subjectId: string) =>
    `/retest/years/${yearId}/cases/${studentId}/subjects/${encodeURIComponent(subjectId)}/schedule`,
  SUMMER_TRAINING: (yearId: number, studentId: number) =>
    `/retest/years/${yearId}/cases/${studentId}/summer-training`,
  SUBJECT_RESULT: (yearId: number, studentId: number, subjectId: string) =>
    `/retest/years/${yearId}/cases/${studentId}/subjects/${encodeURIComponent(subjectId)}/result`,
  REVIEW_PREVIEW: (yearId: number, studentId: number) =>
    `/retest/years/${yearId}/cases/${studentId}/review-preview`,
  FINALIZE: (yearId: number, studentId: number) =>
    `/retest/years/${yearId}/cases/${studentId}/finalize`,
  REVISIONS: (yearId: number, studentId: number) =>
    `/retest/years/${yearId}/cases/${studentId}/revisions`,
} as const;

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function unwrapArray<T>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (isRecord(raw)) {
    if (Array.isArray(raw.items)) return raw.items as T[];
    if (Array.isArray(raw.data)) return raw.data as T[];
  }
  return [];
}

/**
 * Lớp gọi API Kiểm tra lại & Rèn luyện hè thật (`/api/v1/retest/years/{yearId}/*`).
 * Tuyệt đối KHÔNG fallback sang dữ liệu giả khi máy chủ báo lỗi.
 */
export const retestApi = {
  async listCases(
    yearId: number,
    params: { classId?: number; status?: string } = {}
  ): Promise<RetestCaseDto[]> {
    const raw = await apiClient.get<unknown>(RETEST_ENDPOINTS.CASES(yearId), {
      params: {
        classId: params.classId,
        status: params.status || undefined,
      },
    });
    const baseCases = unwrapArray<RetestCaseDto>(raw);
    // Backend GET /cases trả danh sách tóm tắt (subjects=[]); tải chi tiết các hồ sơ có môn kiểm tra lại để hiển thị đủ điểm cũ→mới và lịch thi
    const needsDetail = baseCases.some(
      (c) => (c.subjects?.length ?? 0) === 0 && c.originalLearningResult === 'CHUA_DAT'
    );
    if (!needsDetail) {
      return baseCases;
    }
    return Promise.all(
      baseCases.map(async (c) => {
        if ((c.subjects?.length ?? 0) > 0 || c.originalLearningResult !== 'CHUA_DAT') {
          return c;
        }
        try {
          return await apiClient.get<RetestCaseDto>(
            RETEST_ENDPOINTS.CASE_DETAIL(yearId, c.studentId)
          );
        } catch {
          return c;
        }
      })
    );
  },

  async generateCases(yearId: number): Promise<RetestGenerateResult> {
    await authApi.getCsrf();
    return apiClient.post<RetestGenerateResult>(RETEST_ENDPOINTS.GENERATE_CASES(yearId), {});
  },

  async getCaseDetail(yearId: number, studentId: number): Promise<RetestCaseDto> {
    return apiClient.get<RetestCaseDto>(RETEST_ENDPOINTS.CASE_DETAIL(yearId, studentId));
  },

  async getPersonalCaseOrNull(yearId: number, studentId: number): Promise<RetestCaseDto | null> {
    try {
      return await apiClient.get<RetestCaseDto>(RETEST_ENDPOINTS.CASE_DETAIL(yearId, studentId));
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        return null;
      }
      throw err;
    }
  },

  async listSchedule(yearId: number, classId?: number): Promise<RetestScheduleRowDto[]> {
    const raw = await apiClient.get<unknown>(RETEST_ENDPOINTS.SCHEDULE(yearId), {
      params: { classId },
    });
    return unwrapArray<RetestScheduleRowDto>(raw);
  },

  async setSubjectSchedule(
    yearId: number,
    studentId: number,
    subjectId: string,
    payload: SetRetestSchedulePayload
  ): Promise<RetestCaseDto> {
    await authApi.getCsrf();
    return apiClient.put<RetestCaseDto, SetRetestSchedulePayload>(
      RETEST_ENDPOINTS.SUBJECT_SCHEDULE(yearId, studentId, subjectId),
      payload
    );
  },

  async setSummerTraining(
    yearId: number,
    studentId: number,
    payload: SetSummerTrainingPayload
  ): Promise<RetestCaseDto> {
    await authApi.getCsrf();
    return apiClient.put<RetestCaseDto, SetSummerTrainingPayload>(
      RETEST_ENDPOINTS.SUMMER_TRAINING(yearId, studentId),
      payload
    );
  },

  async setSubjectResult(
    yearId: number,
    studentId: number,
    subjectId: string,
    payload: SetRetestResultPayload
  ): Promise<RetestCaseDto> {
    await authApi.getCsrf();
    return apiClient.put<RetestCaseDto, SetRetestResultPayload>(
      RETEST_ENDPOINTS.SUBJECT_RESULT(yearId, studentId, subjectId),
      payload
    );
  },

  async previewFinalize(
    yearId: number,
    studentId: number,
    version: number
  ): Promise<RetestPreviewDto> {
    await authApi.getCsrf();
    return apiClient.post<RetestPreviewDto, { version: number }>(
      RETEST_ENDPOINTS.REVIEW_PREVIEW(yearId, studentId),
      { version }
    );
  },

  async finalizeCase(
    yearId: number,
    studentId: number,
    payload: FinalizeRetestPayload
  ): Promise<RetestCaseDto> {
    await authApi.getCsrf();
    return apiClient.post<RetestCaseDto, FinalizeRetestPayload>(
      RETEST_ENDPOINTS.FINALIZE(yearId, studentId),
      payload
    );
  },

  async listRevisions(yearId: number, studentId: number): Promise<RetestRevisionDto[]> {
    const raw = await apiClient.get<unknown>(RETEST_ENDPOINTS.REVISIONS(yearId, studentId));
    return unwrapArray<RetestRevisionDto>(raw);
  },

  async listGuardianChildren(): Promise<GuardianLinkedChildOption[]> {
    const raw = await apiClient.get<unknown>('/guardians/my-links');
    const items = unwrapArray<Record<string, unknown>>(raw);
    return items
      .filter((item) => !item.status || String(item.status).toUpperCase() === 'VERIFIED')
      .map((item) => ({
        studentId: Number(item.studentId ?? item.id ?? 0),
        studentCode: String(item.studentCode ?? ''),
        fullName: String(item.studentFullName ?? item.studentName ?? item.fullName ?? ''),
        className: typeof item.className === 'string' ? item.className : null,
      }))
      .filter((c) => c.studentId > 0);
  },
};

export const summerReassessmentApi = retestApi;
export const kiemTraLaiApi = retestApi;
