import { authApi } from '@/api/auth';
import { apiClient } from '@/api/client';
import type {
  AssignSubstitutionRequest,
  CreateStaffLeaveRequest,
  ImpactedLessonSuggestionDto,
  StaffLeaveDto,
  StaffLeaveListData,
  StaffSubstitutionDto,
} from './types';

export const STAFF_LEAVE_ENDPOINTS = {
  LIST: '/staff-leaves',
  DETAIL: (id: number) => `/staff-leaves/${id}`,
  REVIEW: (id: number) => `/staff-leaves/${id}/review`,
  SUGGEST_SUBSTITUTES: (id: number) => `/staff-leaves/${id}/suggest-substitutes`,
  SUBSTITUTIONS: (id: number) => `/staff-leaves/${id}/substitutions`,
} as const;

export const staffLeaveApi = {
  listLeaves(params: {
    status?: string;
    departmentId?: string;
    mine?: boolean;
    page?: number;
    size?: number;
  }): Promise<StaffLeaveListData> {
    return apiClient.get<StaffLeaveListData>(STAFF_LEAVE_ENDPOINTS.LIST, {
      params: {
        status: params.status || undefined,
        departmentId: params.departmentId || undefined,
        mine: params.mine || undefined,
        page: params.page ?? 1,
        size: params.size ?? 50,
      },
    });
  },

  getLeave(id: number): Promise<StaffLeaveDto> {
    return apiClient.get<StaffLeaveDto>(STAFF_LEAVE_ENDPOINTS.DETAIL(id));
  },

  async createLeave(payload: CreateStaffLeaveRequest): Promise<StaffLeaveDto> {
    await authApi.getCsrf();
    return apiClient.post<StaffLeaveDto, CreateStaffLeaveRequest>(
      STAFF_LEAVE_ENDPOINTS.LIST,
      payload
    );
  },

  async reviewLeave(
    id: number,
    payload: { decision: 'APPROVED' | 'REJECTED'; reviewNote?: string; version: number }
  ): Promise<StaffLeaveDto> {
    await authApi.getCsrf();
    return apiClient.put<StaffLeaveDto>(STAFF_LEAVE_ENDPOINTS.REVIEW(id), payload);
  },

  suggestSubstitutes(id: number): Promise<ImpactedLessonSuggestionDto[]> {
    return apiClient.get<ImpactedLessonSuggestionDto[]>(
      STAFF_LEAVE_ENDPOINTS.SUGGEST_SUBSTITUTES(id)
    );
  },

  async assignSubstitution(
    id: number,
    payload: AssignSubstitutionRequest
  ): Promise<StaffSubstitutionDto> {
    await authApi.getCsrf();
    return apiClient.post<StaffSubstitutionDto, AssignSubstitutionRequest>(
      STAFF_LEAVE_ENDPOINTS.SUBSTITUTIONS(id),
      payload
    );
  },
};
