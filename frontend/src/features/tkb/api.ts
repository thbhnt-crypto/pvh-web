import { apiClient } from '@/api/client';
import type { Principal } from '@/types/auth';
import type {
  GenerateTimetablePayload,
  GenerateTimetableResponse,
  MoveTimetableEntryPayload,
  MoveTimetableEntryResponse,
  MyTimetableData,
  MyTimetableParams,
  TeacherUnavailabilitySlot,
  TimetableClassItem,
  TimetableClassSession,
  TimetableConfig,
  TimetableConstraintItem,
  TimetableDataResult,
  TimetableRequirementItem,
  TimetableVersionDetail,
  TimetableVersionFilterParams,
  TimetableVersionSummary,
  TimetableWorkflowPayload,
  UpdateTeacherUnavailabilityPayload,
  UpdateTimetableConstraintsPayload,
  UpdateTimetableRequirementsPayload,
} from './types';

function extractWorkflowVersion(versionOrPayload: number | TimetableWorkflowPayload): number {
  return typeof versionOrPayload === 'number' ? versionOrPayload : versionOrPayload.version;
}

function normalizeVersionSummaryResponse(
  raw: TimetableVersionSummary | { version: TimetableVersionSummary }
): TimetableVersionSummary {
  if (
    raw &&
    typeof raw === 'object' &&
    'version' in raw &&
    typeof (raw as { version: unknown }).version === 'object' &&
    (raw as { version: unknown }).version !== null
  ) {
    return (raw as { version: TimetableVersionSummary }).version;
  }
  return raw as TimetableVersionSummary;
}

/**
 * Lớp gọi API Thời khóa biểu thật (`/api/v1/timetable/*`).
 * Tuyệt đối KHÔNG tự chuyển sang dữ liệu mẫu khi gặp lỗi 404, 403 hay mất mạng.
 */
export const timetableApi = {
  async getConfig(
    termId: number,
    _viewer?: Principal | null
  ): Promise<TimetableDataResult<TimetableConfig>> {
    const data = await apiClient.get<TimetableConfig>('/timetable/config', {
      params: { termId },
    });
    return { data, fromFixture: false };
  },

  async refreshRequirements(
    termId: number,
    _viewer?: Principal | null
  ): Promise<TimetableDataResult<TimetableRequirementItem[]>> {
    const data = await apiClient.post<TimetableRequirementItem[], { termId: number }>(
      '/timetable/requirements/refresh',
      { termId }
    );
    return { data: Array.isArray(data) ? data : [], fromFixture: false };
  },

  async updateRequirements(
    payload: UpdateTimetableRequirementsPayload,
    _viewer?: Principal | null
  ): Promise<TimetableDataResult<TimetableRequirementItem[]>> {
    const data = await apiClient.put<TimetableRequirementItem[], UpdateTimetableRequirementsPayload>(
      '/timetable/requirements',
      payload
    );
    return { data: Array.isArray(data) ? data : [], fromFixture: false };
  },

  async updateUnavailability(
    teacherId: number,
    payload: UpdateTeacherUnavailabilityPayload,
    _viewer?: Principal | null
  ): Promise<TimetableDataResult<TeacherUnavailabilitySlot[]>> {
    const data = await apiClient.put<
      TeacherUnavailabilitySlot[],
      UpdateTeacherUnavailabilityPayload
    >(`/timetable/unavailability/${teacherId}`, payload);
    return { data: Array.isArray(data) ? data : [], fromFixture: false };
  },

  async updateConstraints(
    payload: UpdateTimetableConstraintsPayload,
    _viewer?: Principal | null
  ): Promise<TimetableDataResult<TimetableConstraintItem[]>> {
    const data = await apiClient.put<TimetableConstraintItem[], UpdateTimetableConstraintsPayload>(
      '/timetable/constraints',
      payload
    );
    return { data: Array.isArray(data) ? data : [], fromFixture: false };
  },

  async updateClassSession(
    classId: number,
    session: TimetableClassSession,
    _viewer?: Principal | null
  ): Promise<TimetableDataResult<TimetableClassItem>> {
    const data = await apiClient.put<TimetableClassItem, { session: TimetableClassSession }>(
      `/timetable/classes/${classId}/session`,
      { session }
    );
    return { data, fromFixture: false };
  },

  async listVersions(
    termId: number,
    _viewer?: Principal | null
  ): Promise<TimetableDataResult<TimetableVersionSummary[]>> {
    const data = await apiClient.get<TimetableVersionSummary[]>('/timetable/versions', {
      params: { termId },
    });
    return { data: Array.isArray(data) ? data : [], fromFixture: false };
  },

  async generate(
    payload: GenerateTimetablePayload,
    _viewer?: Principal | null
  ): Promise<TimetableDataResult<GenerateTimetableResponse>> {
    const normalizedSeed =
      payload.seed !== undefined && Number.isFinite(payload.seed)
        ? payload.seed | 0
        : Math.floor(Date.now() % 2147483647) || 202611;

    const requestBody = {
      termId: payload.termId,
      name: payload.name,
      seed: normalizedSeed,
      ...(payload.baseVersionId != null ? { baseVersionId: payload.baseVersionId } : {}),
    };

    const data = await apiClient.post<GenerateTimetableResponse, typeof requestBody>(
      '/timetable/generate',
      requestBody
    );
    return { data, fromFixture: false };
  },

  async getVersionDetail(
    versionId: number,
    params: TimetableVersionFilterParams = {},
    _viewer?: Principal | null
  ): Promise<TimetableDataResult<TimetableVersionDetail>> {
    const data = await apiClient.get<TimetableVersionDetail>(`/timetable/versions/${versionId}`, {
      params: {
        classId: params.classId,
        teacherId: params.teacherId,
        roomId: params.roomId,
      },
    });
    return { data, fromFixture: false };
  },

  async moveEntry(
    versionId: number,
    entryId: number,
    payload: MoveTimetableEntryPayload,
    _viewer?: Principal | null
  ): Promise<TimetableDataResult<MoveTimetableEntryResponse>> {
    const data = await apiClient.put<MoveTimetableEntryResponse, MoveTimetableEntryPayload>(
      `/timetable/versions/${versionId}/entries/${entryId}`,
      payload
    );
    return { data, fromFixture: false };
  },

  async submitVersion(
    versionId: number,
    versionOrPayload: number | TimetableWorkflowPayload,
    _viewer?: Principal | null
  ): Promise<TimetableDataResult<TimetableVersionSummary>> {
    const version = extractWorkflowVersion(versionOrPayload);
    const raw = await apiClient.post<
      TimetableVersionSummary | { version: TimetableVersionSummary },
      TimetableWorkflowPayload
    >(`/timetable/versions/${versionId}/submit`, { version });
    return { data: normalizeVersionSummaryResponse(raw), fromFixture: false };
  },

  async approveVersion(
    versionId: number,
    versionOrPayload: number | TimetableWorkflowPayload,
    _viewer?: Principal | null
  ): Promise<TimetableDataResult<TimetableVersionSummary>> {
    const version = extractWorkflowVersion(versionOrPayload);
    const raw = await apiClient.post<
      TimetableVersionSummary | { version: TimetableVersionSummary },
      TimetableWorkflowPayload
    >(`/timetable/versions/${versionId}/approve`, { version });
    return { data: normalizeVersionSummaryResponse(raw), fromFixture: false };
  },

  async publishVersion(
    versionId: number,
    versionOrPayload: number | TimetableWorkflowPayload,
    _viewer?: Principal | null
  ): Promise<TimetableDataResult<TimetableVersionSummary>> {
    const version = extractWorkflowVersion(versionOrPayload);
    const raw = await apiClient.post<
      TimetableVersionSummary | { version: TimetableVersionSummary },
      TimetableWorkflowPayload
    >(`/timetable/versions/${versionId}/publish`, { version });
    return { data: normalizeVersionSummaryResponse(raw), fromFixture: false };
  },

  async deleteVersion(
    versionId: number,
    _viewer?: Principal | null
  ): Promise<TimetableDataResult<{ deletedId: number }>> {
    const data = await apiClient.delete<{ deletedId: number }>(`/timetable/versions/${versionId}`);
    return { data: data ?? { deletedId: versionId }, fromFixture: false };
  },

  async getMyTimetable(
    params: MyTimetableParams = {},
    _viewer?: Principal | null
  ): Promise<TimetableDataResult<MyTimetableData>> {
    const data = await apiClient.get<MyTimetableData>('/timetable/me', {
      params: {
        termId: params.termId,
        studentId: params.studentId,
      },
    });
    return { data, fromFixture: false };
  },
};
