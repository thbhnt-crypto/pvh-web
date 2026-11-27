import { apiClient } from '@/api/client';
import type {
  CreateDeptMeetingPayload,
  CreateDeptPlanPayload,
  DepartmentAssignmentItem,
  DepartmentDetail,
  DepartmentSummaryItem,
  DeptMeetingItem,
  DeptPlanItem,
  DeptReportData,
  ReviewDeptPlanPayload,
  UpdateDepartmentInfoPayload,
  UpdateDepartmentMembersPayload,
  UpdateDeptMeetingPayload,
  UpdateDeptPlanPayload,
} from './types';

function unwrapArray<T>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (raw && typeof raw === 'object' && Array.isArray((raw as { items?: unknown }).items)) {
    return (raw as { items: T[] }).items;
  }
  return [];
}

/**
 * Lớp gọi API Tổ chuyên môn thật (`/api/v1/departments/*`) theo `contracts/DEPT-API.md`.
 * Mọi lỗi 400/403/404/409/mạng đều được truyền thẳng về giao diện, không fallback dữ liệu giả.
 */
export const deptApi = {
  async listDepartments(type?: string): Promise<DepartmentSummaryItem[]> {
    const raw = await apiClient.get<unknown>('/departments', {
      params: { type: type || undefined },
    });
    return unwrapArray<DepartmentSummaryItem>(raw);
  },

  async getDepartment(deptId: string): Promise<DepartmentDetail> {
    return apiClient.get<DepartmentDetail>(`/departments/${encodeURIComponent(deptId)}`);
  },

  async updateDepartmentInfo(
    deptId: string,
    payload: UpdateDepartmentInfoPayload
  ): Promise<DepartmentDetail> {
    return apiClient.put<DepartmentDetail, UpdateDepartmentInfoPayload>(
      `/departments/${encodeURIComponent(deptId)}`,
      payload
    );
  },

  async updateDepartmentMembers(
    deptId: string,
    payload: UpdateDepartmentMembersPayload
  ): Promise<DepartmentDetail> {
    return apiClient.put<DepartmentDetail, UpdateDepartmentMembersPayload>(
      `/departments/${encodeURIComponent(deptId)}/members`,
      payload
    );
  },

  async listAssignments(
    deptId: string,
    params: { academicYearId?: number; termId?: number } = {}
  ): Promise<DepartmentAssignmentItem[]> {
    const raw = await apiClient.get<unknown>(
      `/departments/${encodeURIComponent(deptId)}/assignments`,
      {
        params: {
          academicYearId: params.academicYearId,
          termId: params.termId,
        },
      }
    );
    return unwrapArray<DepartmentAssignmentItem>(raw);
  },

  async listPlans(
    deptId: string,
    params: { academicYearId?: number; planType?: string; status?: string } = {}
  ): Promise<DeptPlanItem[]> {
    const raw = await apiClient.get<unknown>(`/departments/${encodeURIComponent(deptId)}/plans`, {
      params: {
        academicYearId: params.academicYearId,
        planType: params.planType || undefined,
        status: params.status || undefined,
      },
    });
    return unwrapArray<DeptPlanItem>(raw);
  },

  async getPlan(deptId: string, planId: number): Promise<DeptPlanItem> {
    return apiClient.get<DeptPlanItem>(
      `/departments/${encodeURIComponent(deptId)}/plans/${planId}`
    );
  },

  async createPlan(deptId: string, payload: CreateDeptPlanPayload): Promise<DeptPlanItem> {
    return apiClient.post<DeptPlanItem, CreateDeptPlanPayload>(
      `/departments/${encodeURIComponent(deptId)}/plans`,
      payload
    );
  },

  async updatePlan(
    deptId: string,
    planId: number,
    payload: UpdateDeptPlanPayload
  ): Promise<DeptPlanItem> {
    return apiClient.put<DeptPlanItem, UpdateDeptPlanPayload>(
      `/departments/${encodeURIComponent(deptId)}/plans/${planId}`,
      payload
    );
  },

  async reviewPlan(
    deptId: string,
    planId: number,
    payload: ReviewDeptPlanPayload
  ): Promise<DeptPlanItem> {
    return apiClient.post<DeptPlanItem, ReviewDeptPlanPayload>(
      `/departments/${encodeURIComponent(deptId)}/plans/${planId}/review`,
      payload
    );
  },

  async listMeetings(deptId: string, status?: string): Promise<DeptMeetingItem[]> {
    const raw = await apiClient.get<unknown>(
      `/departments/${encodeURIComponent(deptId)}/meetings`,
      {
        params: { status: status || undefined },
      }
    );
    return unwrapArray<DeptMeetingItem>(raw);
  },

  async getMeeting(deptId: string, meetingId: number): Promise<DeptMeetingItem> {
    return apiClient.get<DeptMeetingItem>(
      `/departments/${encodeURIComponent(deptId)}/meetings/${meetingId}`
    );
  },

  async createMeeting(
    deptId: string,
    payload: CreateDeptMeetingPayload
  ): Promise<DeptMeetingItem> {
    return apiClient.post<DeptMeetingItem, CreateDeptMeetingPayload>(
      `/departments/${encodeURIComponent(deptId)}/meetings`,
      payload
    );
  },

  async updateMeeting(
    deptId: string,
    meetingId: number,
    payload: UpdateDeptMeetingPayload
  ): Promise<DeptMeetingItem> {
    return apiClient.put<DeptMeetingItem, UpdateDeptMeetingPayload>(
      `/departments/${encodeURIComponent(deptId)}/meetings/${meetingId}`,
      payload
    );
  },

  async getReport(deptId: string, academicYearId?: number): Promise<DeptReportData> {
    return apiClient.get<DeptReportData>(`/departments/${encodeURIComponent(deptId)}/report`, {
      params: { academicYearId },
    });
  },
};
