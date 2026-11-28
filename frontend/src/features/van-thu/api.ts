import { authApi } from '@/api/auth';
import { apiClient } from '@/api/client';
import type {
  CorrespondenceDocDto,
  CorrespondenceListData,
  CreateCorrespondenceRequest,
  UpsertWorkCalendarRequest,
  WorkCalendarEventDto,
  WorkCalendarListData,
} from './types';

export const CORRESPONDENCE_ENDPOINTS = {
  DOCS: '/correspondence',
  DOC_DETAIL: (id: number) => `/correspondence/${id}`,
  DOC_ASSIGN: (id: number) => `/correspondence/${id}/assign`,
  DOC_COMPLETE: (id: number) => `/correspondence/${id}/complete`,
  CALENDAR: '/work-calendar',
  CALENDAR_ITEM: (id: number) => `/work-calendar/${id}`,
} as const;

export const correspondenceApi = {
  listDocuments(params: {
    direction?: string;
    status?: string;
    overdueOnly?: boolean;
    q?: string;
    page?: number;
    size?: number;
  }): Promise<CorrespondenceListData> {
    return apiClient.get<CorrespondenceListData>(CORRESPONDENCE_ENDPOINTS.DOCS, {
      params: {
        direction: params.direction || undefined,
        status: params.status || undefined,
        overdueOnly: params.overdueOnly || undefined,
        q: params.q || undefined,
        page: params.page ?? 1,
        size: params.size ?? 50,
      },
    });
  },

  async createDocument(payload: CreateCorrespondenceRequest): Promise<CorrespondenceDocDto> {
    await authApi.getCsrf();
    return apiClient.post<CorrespondenceDocDto, CreateCorrespondenceRequest>(
      CORRESPONDENCE_ENDPOINTS.DOCS,
      payload
    );
  },

  async completeDocument(
    id: number,
    payload: { resolutionNote: string; version: number }
  ): Promise<CorrespondenceDocDto> {
    await authApi.getCsrf();
    return apiClient.put<CorrespondenceDocDto>(CORRESPONDENCE_ENDPOINTS.DOC_COMPLETE(id), payload);
  },

  listCalendar(params: {
    weekStart?: string;
    scope?: string;
    page?: number;
    size?: number;
  }): Promise<WorkCalendarListData> {
    return apiClient.get<WorkCalendarListData>(CORRESPONDENCE_ENDPOINTS.CALENDAR, {
      params: {
        weekStart: params.weekStart || undefined,
        scope: params.scope || undefined,
        page: params.page ?? 1,
        size: params.size ?? 50,
      },
    });
  },

  async createCalendarEvent(payload: UpsertWorkCalendarRequest): Promise<WorkCalendarEventDto> {
    await authApi.getCsrf();
    return apiClient.post<WorkCalendarEventDto, UpsertWorkCalendarRequest>(
      CORRESPONDENCE_ENDPOINTS.CALENDAR,
      payload
    );
  },

  async deleteCalendarEvent(id: number, version?: number): Promise<{ deleted: boolean }> {
    await authApi.getCsrf();
    return apiClient.delete<{ deleted: boolean }>(CORRESPONDENCE_ENDPOINTS.CALENDAR_ITEM(id), {
      params: { version },
    });
  },
};
