import { authApi } from '@/api/auth';
import { apiClient } from '@/api/client';
import type {
  BookCounselingRequest,
  CounselingAppointmentDto,
  CounselingListData,
  CounselingSessionRecordDto,
  CounselorDto,
  SaveCounselingRecordRequest,
} from './types';

export const COUNSELING_ENDPOINTS = {
  APPOINTMENTS: '/counseling/appointments',
  COUNSELORS: '/counseling/counselors',
  DETAIL: (id: number) => `/counseling/appointments/${id}`,
  RECORD: (id: number) => `/counseling/appointments/${id}/record`,
  CANCEL: (id: number) => `/counseling/appointments/${id}/cancel`,
} as const;

export const counselingApi = {
  listAppointments(params: {
    yearId?: number;
    status?: string;
    page?: number;
    size?: number;
  }): Promise<CounselingListData> {
    return apiClient.get<CounselingListData>(COUNSELING_ENDPOINTS.APPOINTMENTS, {
      params: {
        yearId: params.yearId,
        status: params.status || undefined,
        page: params.page ?? 1,
        size: params.size ?? 50,
      },
    });
  },

  listCounselors(): Promise<CounselorDto[]> {
    return apiClient.get<CounselorDto[]>(COUNSELING_ENDPOINTS.COUNSELORS);
  },

  async bookAppointment(payload: BookCounselingRequest): Promise<CounselingAppointmentDto> {
    await authApi.getCsrf();
    return apiClient.post<CounselingAppointmentDto, BookCounselingRequest>(
      COUNSELING_ENDPOINTS.APPOINTMENTS,
      payload
    );
  },

  getRecord(id: number): Promise<CounselingSessionRecordDto> {
    return apiClient.get<CounselingSessionRecordDto>(COUNSELING_ENDPOINTS.RECORD(id));
  },

  async saveRecord(
    id: number,
    payload: SaveCounselingRecordRequest
  ): Promise<CounselingAppointmentDto> {
    await authApi.getCsrf();
    return apiClient.put<CounselingAppointmentDto, SaveCounselingRecordRequest>(
      COUNSELING_ENDPOINTS.RECORD(id),
      payload
    );
  },

  async cancelAppointment(id: number, version: number): Promise<CounselingAppointmentDto> {
    await authApi.getCsrf();
    return apiClient.post<CounselingAppointmentDto>(COUNSELING_ENDPOINTS.CANCEL(id), { version });
  },
};
