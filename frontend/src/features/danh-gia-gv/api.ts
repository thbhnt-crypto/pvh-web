import { authApi } from '@/api/auth';
import { apiClient } from '@/api/client';
import type {
  CreateTrainingEntryRequest,
  StaffEvalDetailDto,
  StaffEvalListData,
  StaffEvalRowDto,
  StaffTrainingEntryDto,
  SubmitEvalReviewRequest,
} from './types';

export const STAFF_EVAL_ENDPOINTS = {
  LIST: '/staff-evaluations',
  DETAIL: (yearId: number, teacherId: number) =>
    `/staff-evaluations/years/${yearId}/teachers/${teacherId}`,
  SELF_REVIEW: (yearId: number, teacherId: number) =>
    `/staff-evaluations/years/${yearId}/teachers/${teacherId}/self-review`,
  PRINCIPAL_REVIEW: (yearId: number, teacherId: number) =>
    `/staff-evaluations/years/${yearId}/teachers/${teacherId}/principal-review`,
  TRAINING: (yearId: number, teacherId: number) =>
    `/staff-evaluations/years/${yearId}/teachers/${teacherId}/training`,
} as const;

export const staffEvaluationApi = {
  list(params: {
    yearId?: number;
    status?: string;
    page?: number;
    size?: number;
  }): Promise<StaffEvalListData> {
    return apiClient.get<StaffEvalListData>(STAFF_EVAL_ENDPOINTS.LIST, {
      params: {
        yearId: params.yearId,
        status: params.status || undefined,
        page: params.page ?? 1,
        size: params.size ?? 50,
      },
    });
  },

  detail(yearId: number, teacherId: number): Promise<StaffEvalDetailDto> {
    return apiClient.get<StaffEvalDetailDto>(STAFF_EVAL_ENDPOINTS.DETAIL(yearId, teacherId));
  },

  async submitSelfReview(
    yearId: number,
    teacherId: number,
    payload: SubmitEvalReviewRequest
  ): Promise<StaffEvalRowDto> {
    await authApi.getCsrf();
    return apiClient.put<StaffEvalRowDto, SubmitEvalReviewRequest>(
      STAFF_EVAL_ENDPOINTS.SELF_REVIEW(yearId, teacherId),
      payload
    );
  },

  async submitPrincipalReview(
    yearId: number,
    teacherId: number,
    payload: SubmitEvalReviewRequest
  ): Promise<StaffEvalRowDto> {
    await authApi.getCsrf();
    return apiClient.put<StaffEvalRowDto, SubmitEvalReviewRequest>(
      STAFF_EVAL_ENDPOINTS.PRINCIPAL_REVIEW(yearId, teacherId),
      payload
    );
  },

  async addTraining(
    yearId: number,
    teacherId: number,
    payload: CreateTrainingEntryRequest
  ): Promise<StaffTrainingEntryDto> {
    await authApi.getCsrf();
    return apiClient.post<StaffTrainingEntryDto, CreateTrainingEntryRequest>(
      STAFF_EVAL_ENDPOINTS.TRAINING(yearId, teacherId),
      payload
    );
  },
};
