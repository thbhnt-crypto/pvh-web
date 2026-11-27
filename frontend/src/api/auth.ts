import { apiClient } from './client';
import type {
  Principal,
  LoginRequest,
  RegisterGuardianRequest,
  VerifyEmailRequest,
  ChangePasswordRequest,
  ResetPasswordRequestPayload,
  ResetPasswordConfirmPayload,
  CsrfTokenResponse,
} from '../types/auth';

/**
 * Authentication & Identity API Adapter
 * Strictly aligned with M02-SHARED-CONTRACT.md Section 'Session and auth'
 */
export const authApi = {
  /**
   * Bootstraps CSRF token and sets XSRF-TOKEN cookie
   */
  async getCsrf(): Promise<CsrfTokenResponse> {
    return apiClient.get<CsrfTokenResponse>('/auth/csrf');
  },

  /**
   * Logs in with username/email and password, establishes SESSIONID cookie
   */
  async login(credentials: LoginRequest): Promise<Principal> {
    return apiClient.post<Principal, LoginRequest>('/auth/login', credentials);
  },

  /**
   * Logs out, invalidates the JDBC session, and expires cookie
   */
  async logout(): Promise<void> {
    return apiClient.post<void>('/auth/logout');
  },

  /**
   * Queries currently authenticated principal from session
   */
  async getMe(): Promise<Principal> {
    return apiClient.get<Principal>('/auth/me');
  },

  /**
   * Changes password for current session, clears mustChangePassword
   */
  async changePassword(data: ChangePasswordRequest): Promise<void> {
    return apiClient.post<void, ChangePasswordRequest>('/auth/change-password', data);
  },

  /**
   * Requests password reset email via SMTP/Mailpit (generic 204 regardless of account existence)
   */
  async requestPasswordReset(data: ResetPasswordRequestPayload): Promise<void> {
    return apiClient.post<void, ResetPasswordRequestPayload>('/auth/reset-password-request', data);
  },

  /**
   * Confirms password reset with 15-minute single-use token
   */
  async confirmPasswordReset(data: ResetPasswordConfirmPayload): Promise<void> {
    return apiClient.post<void, ResetPasswordConfirmPayload>('/auth/reset-password', data);
  },

  /**
   * Public guardian self-registration (creates PENDING_VERIFICATION guardian only)
   */
  async registerGuardian(data: RegisterGuardianRequest): Promise<void> {
    return apiClient.post<void, RegisterGuardianRequest>('/auth/register', data);
  },

  /**
   * Verifies email with activation token, transitions account to ACTIVE
   */
  async verifyEmail(data: VerifyEmailRequest): Promise<void> {
    return apiClient.post<void, VerifyEmailRequest>('/auth/verify-email', data);
  },
};
