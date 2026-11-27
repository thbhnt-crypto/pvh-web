/**
 * M02 Authentication & Identity Types
 * Strictly aligned with M02-SHARED-CONTRACT.md
 */

export type RoleId =
  | 'admin'
  | 'principal'
  | 'giao_vu'
  | 'giam_thi'
  | 'gv_chunhiem'
  | 'gv_bomon'
  | 'teacher'
  | 'doan_truong'
  | 'thu_thu'
  | 'van_phong'
  | 'student'
  | 'guardian'
  | 'guest';

export type ScopeType = 'GLOBAL' | 'DEPARTMENT' | 'CLASS' | 'SUBJECT' | 'STUDENT';

export interface Grant {
  roleId: string;
  scopeType: ScopeType;
  scopeId: string; // '*' for GLOBAL
}

export type UserStatus = 'ACTIVE' | 'PENDING_VERIFICATION' | 'DISABLED' | 'LOCKED';

export interface Principal {
  id: number;
  username: string;
  email: string;
  fullName: string;
  status: UserStatus;
  mustChangePassword: boolean;
  grants: Grant[];
  permissions: string[];
  createdAt?: string;
}

export interface LoginRequest {
  username: string; // username or email
  password: string;
}

export interface RegisterGuardianRequest {
  username: string;
  email: string;
  fullName: string;
  password: string;
}

export interface VerifyEmailRequest {
  token: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

export interface ResetPasswordRequestPayload {
  email: string;
}

export interface ResetPasswordConfirmPayload {
  token: string;
  newPassword: string;
}

export interface CsrfTokenResponse {
  token: string;
  headerName: string;
  parameterName?: string;
}
