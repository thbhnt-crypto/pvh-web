import { authApi } from '@/api/auth';
import { apiClient } from '@/api/client';
import type {
  CreateParentMeetingRequest,
  MeetingParticipantDto,
  ParentMeetingDto,
  ParentMeetingListData,
  SendInvitationsResultDto,
} from './types';

export const PARENT_MEETING_ENDPOINTS = {
  LIST: '/parent-meetings',
  DETAIL: (id: number) => `/parent-meetings/${id}`,
  SEND_INVITATIONS: (id: number) => `/parent-meetings/${id}/send-invitations`,
  RSVP: (id: number) => `/parent-meetings/${id}/rsvp`,
  ATTENDANCE: (id: number) => `/parent-meetings/${id}/attendance`,
  MINUTES: (id: number) => `/parent-meetings/${id}/minutes`,
} as const;

export const parentMeetingApi = {
  listMeetings(params: {
    yearId?: number;
    classId?: number;
    phase?: string;
    status?: string;
    page?: number;
    size?: number;
  }): Promise<ParentMeetingListData> {
    return apiClient.get<ParentMeetingListData>(PARENT_MEETING_ENDPOINTS.LIST, {
      params: {
        yearId: params.yearId,
        classId: params.classId,
        phase: params.phase || undefined,
        status: params.status || undefined,
        page: params.page ?? 1,
        size: params.size ?? 50,
      },
    });
  },

  getMeeting(id: number): Promise<ParentMeetingDto> {
    return apiClient.get<ParentMeetingDto>(PARENT_MEETING_ENDPOINTS.DETAIL(id));
  },

  async createMeeting(payload: CreateParentMeetingRequest): Promise<ParentMeetingDto> {
    await authApi.getCsrf();
    return apiClient.post<ParentMeetingDto, CreateParentMeetingRequest>(
      PARENT_MEETING_ENDPOINTS.LIST,
      payload
    );
  },

  async sendInvitations(id: number): Promise<SendInvitationsResultDto> {
    await authApi.getCsrf();
    return apiClient.post<SendInvitationsResultDto>(
      PARENT_MEETING_ENDPOINTS.SEND_INVITATIONS(id),
      {}
    );
  },

  async submitRsvp(
    id: number,
    payload: { studentId: number; rsvpStatus: 'ATTENDING' | 'NOT_ATTENDING' | 'DELEGATED'; note?: string }
  ): Promise<MeetingParticipantDto> {
    await authApi.getCsrf();
    return apiClient.put<MeetingParticipantDto>(PARENT_MEETING_ENDPOINTS.RSVP(id), payload);
  },

  async saveMinutes(
    id: number,
    payload: { version: number; minutes: string; status: 'COMPLETED' | 'SCHEDULED' }
  ): Promise<ParentMeetingDto> {
    await authApi.getCsrf();
    return apiClient.put<ParentMeetingDto>(PARENT_MEETING_ENDPOINTS.MINUTES(id), payload);
  },
};
