import { authApi } from '@/api/auth';
import { apiClient } from '@/api/client';
import type {
  CreateEmulationEntryRequest,
  CriteriaDto,
  EmulationEntryDto,
  EmulationListData,
  WeeklyRankingData,
} from './types';

export const EMULATION_ENDPOINTS = {
  CRITERIA: '/emulation/criteria',
  ENTRIES: '/emulation/entries',
  DELETE_ENTRY: (id: number) => `/emulation/entries/${id}`,
  WEEKLY_RANKING: '/emulation/weekly-ranking',
} as const;

export const emulationApi = {
  listCriteria(): Promise<CriteriaDto[]> {
    return apiClient.get<CriteriaDto[]>(EMULATION_ENDPOINTS.CRITERIA);
  },

  listEntries(params: {
    yearId?: number;
    weekNumber?: number;
    classId?: number;
    criteriaCode?: string;
    page?: number;
    size?: number;
  }): Promise<EmulationListData> {
    return apiClient.get<EmulationListData>(EMULATION_ENDPOINTS.ENTRIES, {
      params: {
        yearId: params.yearId,
        weekNumber: params.weekNumber,
        classId: params.classId,
        criteriaCode: params.criteriaCode || undefined,
        page: params.page ?? 1,
        size: params.size ?? 50,
      },
    });
  },

  async createEntry(payload: CreateEmulationEntryRequest): Promise<EmulationEntryDto> {
    await authApi.getCsrf();
    return apiClient.post<EmulationEntryDto, CreateEmulationEntryRequest>(
      EMULATION_ENDPOINTS.ENTRIES,
      payload
    );
  },

  async deleteEntry(id: number, version?: number): Promise<{ deleted: boolean }> {
    await authApi.getCsrf();
    return apiClient.delete<{ deleted: boolean }>(EMULATION_ENDPOINTS.DELETE_ENTRY(id), {
      params: { version },
    });
  },

  getWeeklyRanking(params: { yearId?: number; weekNumber?: number }): Promise<WeeklyRankingData> {
    return apiClient.get<WeeklyRankingData>(EMULATION_ENDPOINTS.WEEKLY_RANKING, {
      params: {
        yearId: params.yearId,
        weekNumber: params.weekNumber,
      },
    });
  },
};
