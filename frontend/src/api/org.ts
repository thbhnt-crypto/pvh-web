import { apiClient } from './client';
import type {
  Department,
  DepartmentMember,
  SaveDepartmentRequest,
  UpdateDepartmentMembersRequest,
} from '../types/org';

/**
 * Organization & Department API Adapter
 * Strictly aligned with M02-SHARED-CONTRACT.md Section 'Organization'
 */
export const orgApi = {
  /**
   * Fetches list of all academic and administrative departments
   */
  async getDepartments(): Promise<Department[]> {
    return apiClient.get<Department[]>('/departments');
  },

  /**
   * Creates a new department
   */
  async createDepartment(data: SaveDepartmentRequest): Promise<Department> {
    return apiClient.post<Department>('/departments', { ...data, id: data.code.trim().toUpperCase() });
  },

  /**
   * Updates existing department details
   */
  async updateDepartment(id: string, data: SaveDepartmentRequest): Promise<Department> {
    return apiClient.put<Department, SaveDepartmentRequest>(`/departments/${id}`, data);
  },

  /**
   * Fetches list of members and roles within a department
   */
  async getDepartmentMembers(id: string): Promise<DepartmentMember[]> {
    return apiClient.get<DepartmentMember[]>(`/departments/${id}/members`);
  },

  /**
   * Updates department member assignments and leadership roles (HEAD, DEPUTY, MEMBER)
   */
  async updateDepartmentMembers(id: string, data: UpdateDepartmentMembersRequest): Promise<void> {
    return apiClient.put<void, UpdateDepartmentMembersRequest>(`/departments/${id}/members`, data);
  },
};
