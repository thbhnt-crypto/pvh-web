import { apiClient } from './client';
import type { PaginatedData } from '../types/api';
import type { ScopeType } from '../types/auth';
import type {
  AdminUser,
  AdminUserFilterParams,
  CreateUserRequest,
  UpdateUserRequest,
  UpdateUserRoleRequest,
  AdminResetPasswordRequest,
  RoleInfo,
} from '../types/admin';

/**
 * Admin User & Role Management API Adapter
 * Strictly aligned with M02-SHARED-CONTRACT.md Section 'Users and grants'
 */
export const adminApi = {
  grantTargets: (scopeType: ScopeType, q = '') =>
    apiClient.get<Array<{ id: string; label: string }>>('/admin/users/grant-targets', { params: { scopeType, q } }),
  /**
   * Fetches paginated user list with filters (q, role, status)
   */
  async getUsers(params: AdminUserFilterParams = {}): Promise<PaginatedData<AdminUser>> {
    return apiClient.getPaginated<AdminUser>('/admin/users', {
      params: {
        page: params.page || 1,
        size: params.size || 20,
        q: params.q || undefined,
        role: params.role || undefined,
        status: params.status || undefined,
      },
    });
  },

  /**
   * Admin creates new staff/teacher/user account with initial grants
   */
  async createUser(data: CreateUserRequest): Promise<AdminUser> {
    return apiClient.post<AdminUser, CreateUserRequest>('/admin/users', data);
  },

  /**
   * Updates user basic profile or status (ACTIVE/DISABLED)
   */
  async updateUser(id: number, data: UpdateUserRequest): Promise<AdminUser> {
    return apiClient.request<AdminUser>(`/admin/users/${id}`, {
      method: 'PATCH',
      body: data,
    });
  },

  /**
   * Updates user role and scope grants atomically
   */
  async updateUserRoles(id: number, data: UpdateUserRoleRequest): Promise<AdminUser> {
    return apiClient.put<AdminUser, UpdateUserRoleRequest>(`/admin/users/${id}/role`, data);
  },

  /**
   * Admin resets user password with temporary password (mustChangePassword=true)
   */
  async resetUserPassword(id: number, data: AdminResetPasswordRequest): Promise<void> {
    return apiClient.post<void, AdminResetPasswordRequest>(`/admin/users/${id}/reset-password`, data);
  },

  /**
   * Deactivates/deletes user account (preserves audit history, rejects self-deletion)
   */
  async deleteUser(id: number): Promise<void> {
    return apiClient.delete<void>(`/admin/users/${id}`);
  },

  /**
   * Fetches list of all system roles with descriptions and permission tags
   */
  async getRoles(): Promise<RoleInfo[]> {
    return apiClient.get<RoleInfo[]>('/roles');
  },
};
