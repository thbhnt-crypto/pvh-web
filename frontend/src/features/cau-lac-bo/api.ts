import { authApi } from '@/api/auth';
import { apiClient } from '@/api/client';
import type {
  ClubAttendanceDto,
  ClubDetailDto,
  ClubDto,
  ClubListData,
  ClubMeetingDto,
  CreateClubMeetingRequest,
  CreateClubRequest,
  PupilClubsDto,
} from './types';

export const CLUBS_ENDPOINTS = {
  LIST: '/clubs',
  DETAIL: (id: number) => `/clubs/${id}`,
  MEMBERSHIP: (id: number) => `/clubs/${id}/membership`,
  MEETINGS: (id: number) => `/clubs/${id}/meetings`,
  ATTENDANCE: (clubId: number, meetingId: number) =>
    `/clubs/${clubId}/meetings/${meetingId}/attendance`,
  CLASS_MEMBERSHIPS: (classId: number) => `/clubs/classes/${classId}/memberships`,
} as const;

export const clubsApi = {
  listClubs(params: {
    yearId?: number;
    status?: string;
    q?: string;
    page?: number;
    size?: number;
  }): Promise<ClubListData> {
    return apiClient.get<ClubListData>(CLUBS_ENDPOINTS.LIST, {
      params: {
        yearId: params.yearId,
        status: params.status || undefined,
        q: params.q || undefined,
        page: params.page ?? 1,
        size: params.size ?? 50,
      },
    });
  },

  getClubDetail(id: number): Promise<ClubDetailDto> {
    return apiClient.get<ClubDetailDto>(CLUBS_ENDPOINTS.DETAIL(id));
  },

  async createClub(payload: CreateClubRequest): Promise<ClubDto> {
    await authApi.getCsrf();
    return apiClient.post<ClubDto, CreateClubRequest>(CLUBS_ENDPOINTS.LIST, payload);
  },

  async setMembership(id: number, joined: boolean): Promise<ClubDto> {
    await authApi.getCsrf();
    return apiClient.put<ClubDto>(CLUBS_ENDPOINTS.MEMBERSHIP(id), { joined });
  },

  async createMeeting(id: number, payload: CreateClubMeetingRequest): Promise<ClubMeetingDto> {
    await authApi.getCsrf();
    return apiClient.post<ClubMeetingDto, CreateClubMeetingRequest>(
      CLUBS_ENDPOINTS.MEETINGS(id),
      payload
    );
  },

  getAttendance(clubId: number, meetingId: number): Promise<ClubAttendanceDto> {
    return apiClient.get<ClubAttendanceDto>(CLUBS_ENDPOINTS.ATTENDANCE(clubId, meetingId));
  },

  async saveAttendance(
    clubId: number,
    meetingId: number,
    payload: { version: number; items: Array<{ studentId: number; status: 'PRESENT' | 'ABSENT' | 'EXCUSED' }> }
  ): Promise<ClubAttendanceDto> {
    await authApi.getCsrf();
    return apiClient.put<ClubAttendanceDto>(CLUBS_ENDPOINTS.ATTENDANCE(clubId, meetingId), payload);
  },

  listClassMemberships(classId: number): Promise<PupilClubsDto[]> {
    return apiClient.get<PupilClubsDto[]>(CLUBS_ENDPOINTS.CLASS_MEMBERSHIPS(classId));
  },
};
