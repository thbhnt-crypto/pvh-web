import { apiClient } from '@/api/client';
import { ApiError } from '@/types/api';
import type { Principal } from '@/types/auth';
import {
  approveFixtureVersion,
  DEFAULT_TIMETABLE_TERM_ID,
  generateFixtureTimetable,
  getFixtureMyTimetable,
  getFixtureTimetableConfig,
  getFixtureVersionDetail,
  listFixtureVersions,
  moveFixtureEntry,
  publishFixtureVersion,
  refreshFixtureRequirements,
  resetTimetableFixtures,
  submitFixtureVersion,
  updateFixtureConstraints,
  updateFixtureRequirements,
  updateFixtureUnavailability,
} from './fixtures';
import type {
  GenerateTimetablePayload,
  GenerateTimetableResponse,
  MoveTimetableEntryPayload,
  MoveTimetableEntryResponse,
  MyTimetableData,
  MyTimetableParams,
  TeacherUnavailabilitySlot,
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

let liveTimetableApiDetected = false;

export function isLiveTimetableApiDetected(): boolean {
  return liveTimetableApiDetected;
}

export function resetTimetableApiDetection(): void {
  liveTimetableApiDetected = false;
  resetTimetableFixtures();
}

/**
 * Kiểm tra lỗi khi nhánh backend `/api/v1/timetable/*` chưa được gộp:
 * - CHỈ fallback sang fixture khi nhận `404` hoặc `status === 0` trước lúc `liveTimetableApiDetected === true`.
 * - Tuyệt đối KHÔNG nuốt lỗi `400`, `401`, `403`, `409` hay `500`.
 */
export function isTimetableApiUnavailable(err: unknown): boolean {
  if (!(err instanceof ApiError)) {
    return false;
  }
  if (liveTimetableApiDetected) {
    return false;
  }
  return err.status === 404 || err.status === 0;
}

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

export const timetableApi = {
  async getConfig(
    termId: number = DEFAULT_TIMETABLE_TERM_ID,
    viewer?: Principal | null
  ): Promise<TimetableDataResult<TimetableConfig>> {
    try {
      const data = await apiClient.get<TimetableConfig>('/timetable/config', {
        params: { termId },
      });
      liveTimetableApiDetected = true;
      return { data, fromFixture: false };
    } catch (err) {
      if (isTimetableApiUnavailable(err)) {
        return { data: getFixtureTimetableConfig(termId, viewer), fromFixture: true };
      }
      throw err;
    }
  },

  async refreshRequirements(
    termId: number = DEFAULT_TIMETABLE_TERM_ID,
    viewer?: Principal | null
  ): Promise<TimetableDataResult<TimetableRequirementItem[]>> {
    try {
      const data = await apiClient.post<TimetableRequirementItem[], { termId: number }>(
        '/timetable/requirements/refresh',
        { termId }
      );
      liveTimetableApiDetected = true;
      return { data: Array.isArray(data) ? data : [], fromFixture: false };
    } catch (err) {
      if (isTimetableApiUnavailable(err)) {
        return { data: refreshFixtureRequirements(termId, viewer), fromFixture: true };
      }
      throw err;
    }
  },

  async updateRequirements(
    payload: UpdateTimetableRequirementsPayload,
    viewer?: Principal | null
  ): Promise<TimetableDataResult<TimetableRequirementItem[]>> {
    try {
      const data = await apiClient.put<
        TimetableRequirementItem[],
        UpdateTimetableRequirementsPayload
      >('/timetable/requirements', payload);
      liveTimetableApiDetected = true;
      return { data: Array.isArray(data) ? data : [], fromFixture: false };
    } catch (err) {
      if (isTimetableApiUnavailable(err)) {
        return { data: updateFixtureRequirements(payload, viewer), fromFixture: true };
      }
      throw err;
    }
  },

  async updateUnavailability(
    teacherId: number,
    payload: UpdateTeacherUnavailabilityPayload,
    viewer?: Principal | null
  ): Promise<TimetableDataResult<TeacherUnavailabilitySlot[]>> {
    try {
      const data = await apiClient.put<
        TeacherUnavailabilitySlot[],
        UpdateTeacherUnavailabilityPayload
      >(`/timetable/unavailability/${teacherId}`, payload);
      liveTimetableApiDetected = true;
      return { data: Array.isArray(data) ? data : [], fromFixture: false };
    } catch (err) {
      if (isTimetableApiUnavailable(err)) {
        return {
          data: updateFixtureUnavailability(teacherId, payload, viewer),
          fromFixture: true,
        };
      }
      throw err;
    }
  },

  async updateConstraints(
    payload: UpdateTimetableConstraintsPayload,
    viewer?: Principal | null
  ): Promise<TimetableDataResult<TimetableConstraintItem[]>> {
    try {
      const data = await apiClient.put<
        TimetableConstraintItem[],
        UpdateTimetableConstraintsPayload
      >('/timetable/constraints', payload);
      liveTimetableApiDetected = true;
      return { data: Array.isArray(data) ? data : [], fromFixture: false };
    } catch (err) {
      if (isTimetableApiUnavailable(err)) {
        return { data: updateFixtureConstraints(payload, viewer), fromFixture: true };
      }
      throw err;
    }
  },

  async listVersions(
    termId: number = DEFAULT_TIMETABLE_TERM_ID,
    viewer?: Principal | null
  ): Promise<TimetableDataResult<TimetableVersionSummary[]>> {
    try {
      const data = await apiClient.get<TimetableVersionSummary[]>('/timetable/versions', {
        params: { termId },
      });
      liveTimetableApiDetected = true;
      return { data: Array.isArray(data) ? data : [], fromFixture: false };
    } catch (err) {
      if (isTimetableApiUnavailable(err)) {
        return { data: listFixtureVersions(termId, viewer), fromFixture: true };
      }
      throw err;
    }
  },

  async generate(
    payload: GenerateTimetablePayload,
    viewer?: Principal | null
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

    try {
      const data = await apiClient.post<GenerateTimetableResponse, typeof requestBody>(
        '/timetable/generate',
        requestBody
      );
      liveTimetableApiDetected = true;
      return { data, fromFixture: false };
    } catch (err) {
      if (isTimetableApiUnavailable(err)) {
        return {
          data: generateFixtureTimetable({ ...payload, seed: normalizedSeed }, viewer),
          fromFixture: true,
        };
      }
      throw err;
    }
  },

  async getVersionDetail(
    versionId: number,
    params: TimetableVersionFilterParams = {},
    viewer?: Principal | null
  ): Promise<TimetableDataResult<TimetableVersionDetail>> {
    try {
      const data = await apiClient.get<TimetableVersionDetail>(
        `/timetable/versions/${versionId}`,
        {
          params: {
            classId: params.classId,
            teacherId: params.teacherId,
            roomId: params.roomId,
          },
        }
      );
      liveTimetableApiDetected = true;
      return { data, fromFixture: false };
    } catch (err) {
      if (isTimetableApiUnavailable(err)) {
        return {
          data: getFixtureVersionDetail(versionId, params, viewer),
          fromFixture: true,
        };
      }
      throw err;
    }
  },

  async moveEntry(
    versionId: number,
    entryId: number,
    payload: MoveTimetableEntryPayload,
    viewer?: Principal | null
  ): Promise<TimetableDataResult<MoveTimetableEntryResponse>> {
    try {
      const data = await apiClient.put<MoveTimetableEntryResponse, MoveTimetableEntryPayload>(
        `/timetable/versions/${versionId}/entries/${entryId}`,
        payload
      );
      liveTimetableApiDetected = true;
      return { data, fromFixture: false };
    } catch (err) {
      if (isTimetableApiUnavailable(err)) {
        return {
          data: moveFixtureEntry(versionId, entryId, payload, viewer),
          fromFixture: true,
        };
      }
      throw err;
    }
  },

  async submitVersion(
    versionId: number,
    versionOrPayload: number | TimetableWorkflowPayload,
    viewer?: Principal | null
  ): Promise<TimetableDataResult<TimetableVersionSummary>> {
    const version = extractWorkflowVersion(versionOrPayload);
    try {
      const raw = await apiClient.post<
        TimetableVersionSummary | { version: TimetableVersionSummary },
        TimetableWorkflowPayload
      >(`/timetable/versions/${versionId}/submit`, { version });
      liveTimetableApiDetected = true;
      return { data: normalizeVersionSummaryResponse(raw), fromFixture: false };
    } catch (err) {
      if (isTimetableApiUnavailable(err)) {
        return {
          data: submitFixtureVersion(versionId, version, viewer),
          fromFixture: true,
        };
      }
      throw err;
    }
  },

  async approveVersion(
    versionId: number,
    versionOrPayload: number | TimetableWorkflowPayload,
    viewer?: Principal | null
  ): Promise<TimetableDataResult<TimetableVersionSummary>> {
    const version = extractWorkflowVersion(versionOrPayload);
    try {
      const raw = await apiClient.post<
        TimetableVersionSummary | { version: TimetableVersionSummary },
        TimetableWorkflowPayload
      >(`/timetable/versions/${versionId}/approve`, { version });
      liveTimetableApiDetected = true;
      return { data: normalizeVersionSummaryResponse(raw), fromFixture: false };
    } catch (err) {
      if (isTimetableApiUnavailable(err)) {
        return {
          data: approveFixtureVersion(versionId, version, viewer),
          fromFixture: true,
        };
      }
      throw err;
    }
  },

  async publishVersion(
    versionId: number,
    versionOrPayload: number | TimetableWorkflowPayload,
    viewer?: Principal | null
  ): Promise<TimetableDataResult<TimetableVersionSummary>> {
    const version = extractWorkflowVersion(versionOrPayload);
    try {
      const raw = await apiClient.post<
        TimetableVersionSummary | { version: TimetableVersionSummary },
        TimetableWorkflowPayload
      >(`/timetable/versions/${versionId}/publish`, { version });
      liveTimetableApiDetected = true;
      return { data: normalizeVersionSummaryResponse(raw), fromFixture: false };
    } catch (err) {
      if (isTimetableApiUnavailable(err)) {
        return {
          data: publishFixtureVersion(versionId, version, viewer),
          fromFixture: true,
        };
      }
      throw err;
    }
  },

  async getMyTimetable(
    params: MyTimetableParams = {},
    viewer?: Principal | null
  ): Promise<TimetableDataResult<MyTimetableData>> {
    try {
      const data = await apiClient.get<MyTimetableData>('/timetable/me', {
        params: {
          termId: params.termId,
          studentId: params.studentId,
        },
      });
      liveTimetableApiDetected = true;
      return { data, fromFixture: false };
    } catch (err) {
      if (isTimetableApiUnavailable(err)) {
        return {
          data: getFixtureMyTimetable(viewer, params.termId, params.studentId),
          fromFixture: true,
        };
      }
      throw err;
    }
  },
};
