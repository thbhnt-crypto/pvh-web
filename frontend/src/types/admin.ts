import type { Grant, Principal, UserStatus } from './auth';

/**
 * Admin User Management Types
 * Strictly aligned with M02-SHARED-CONTRACT.md Section 'Users and grants'
 */

export type AdminUser = Principal;

export interface AdminUserFilterParams {
  page?: number;
  size?: number;
  q?: string;
  role?: string;
  status?: string;
}

export interface CreateUserRequest {
  username: string;
  email: string;
  fullName: string;
  password?: string;
  grants?: Grant[];
}

export interface UpdateUserRequest {
  fullName?: string;
  email?: string;
  status?: UserStatus;
}

export interface UpdateUserRoleRequest {
  grants: Grant[];
}

export interface AdminResetPasswordRequest {
  temporaryPassword: string;
}

export interface RoleInfo {
  id: string;
  name: string;
  permissions: string[];
}
