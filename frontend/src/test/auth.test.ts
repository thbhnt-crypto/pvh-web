import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { authApi } from '../api/auth';
import type { Principal } from '../types/auth';

describe('Auth API Adapter & Contract (M02)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('GET /auth/csrf fetches CSRF token with headerName', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        success: true,
        data: {
          token: 'csrf-secret-token-abc',
          headerName: 'X-XSRF-TOKEN',
          parameterName: '_csrf',
        },
      }),
    });

    const res = await authApi.getCsrf();
    expect(res.token).toBe('csrf-secret-token-abc');
    expect(res.headerName).toBe('X-XSRF-TOKEN');
    expect(globalThis.fetch).toHaveBeenCalledWith('/api/v1/auth/csrf', expect.anything());
  });

  it('POST /auth/login authenticates user and returns Principal', async () => {
    const mockPrincipal: Principal = {
      id: 1,
      username: 'admin',
      email: 'admin@thptphanvanhon.edu.vn',
      fullName: 'Quản trị viên Hệ thống',
      status: 'ACTIVE',
      mustChangePassword: false,
      grants: [{ roleId: 'admin', scopeType: 'GLOBAL', scopeId: '*' }],
      permissions: ['USER_MANAGE', 'ORG_MANAGE'],
    };

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        success: true,
        data: mockPrincipal,
      }),
    });

    const principal = await authApi.login({ username: 'admin', password: 'Password@123' });
    expect(principal.id).toBe(1);
    expect(principal.username).toBe('admin');
    expect(principal.grants).toHaveLength(1);
    expect(principal.grants[0].roleId).toBe('admin');

    const [calledUrl, calledOptions] = (globalThis.fetch as any).mock.calls[0];
    expect(calledUrl).toBe('/api/v1/auth/login');
    expect(calledOptions.method).toBe('POST');
    expect(JSON.parse(calledOptions.body)).toEqual({
      username: 'admin',
      password: 'Password@123',
    });
  });

  it('POST /auth/logout invalidates session and sends POST request', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 204,
      headers: new Headers(),
      text: async () => '',
    });

    await authApi.logout();
    const [calledUrl, calledOptions] = (globalThis.fetch as any).mock.calls[0];
    expect(calledUrl).toBe('/api/v1/auth/logout');
    expect(calledOptions.method).toBe('POST');
  });

  it('GET /auth/me returns current session principal', async () => {
    const mockPrincipal: Principal = {
      id: 2,
      username: 'gv_toan',
      email: 'toan@thptphanvanhon.edu.vn',
      fullName: 'Nguyễn Văn Toán',
      status: 'ACTIVE',
      mustChangePassword: true,
      grants: [{ roleId: 'teacher', scopeType: 'DEPARTMENT', scopeId: 'TOAN' }],
      permissions: ['LESSON_VIEW'],
    };

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        success: true,
        data: mockPrincipal,
      }),
    });

    const principal = await authApi.getMe();
    expect(principal.username).toBe('gv_toan');
    expect(principal.mustChangePassword).toBe(true);
  });

  it('POST /auth/change-password sends current and new passwords', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 204,
      headers: new Headers(),
      text: async () => '',
    });

    await authApi.changePassword({
      currentPassword: 'OldPassword123',
      newPassword: 'NewSecurePassword456',
    });

    const [calledUrl, calledOptions] = (globalThis.fetch as any).mock.calls[0];
    expect(calledUrl).toBe('/api/v1/auth/change-password');
    expect(calledOptions.method).toBe('POST');
    expect(JSON.parse(calledOptions.body)).toEqual({
      currentPassword: 'OldPassword123',
      newPassword: 'NewSecurePassword456',
    });
  });

  it('POST /auth/reset-password-request sends email payload and returns 204', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 204,
      headers: new Headers(),
      text: async () => '',
    });

    await authApi.requestPasswordReset({ email: 'user@thptphanvanhon.edu.vn' });
    const [calledUrl, calledOptions] = (globalThis.fetch as any).mock.calls[0];
    expect(calledUrl).toBe('/api/v1/auth/reset-password-request');
    expect(JSON.parse(calledOptions.body)).toEqual({ email: 'user@thptphanvanhon.edu.vn' });
  });

  it('POST /auth/reset-password confirms password reset with token and new password', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 204,
      headers: new Headers(),
      text: async () => '',
    });

    await authApi.confirmPasswordReset({
      token: 'reset-token-xyz',
      newPassword: 'ResetPassword123!',
    });

    const [calledUrl, calledOptions] = (globalThis.fetch as any).mock.calls[0];
    expect(calledUrl).toBe('/api/v1/auth/reset-password');
    expect(JSON.parse(calledOptions.body)).toEqual({
      token: 'reset-token-xyz',
      newPassword: 'ResetPassword123!',
    });
  });

  it('POST /auth/register registers guardian account with 202 generic acceptance', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 202,
      headers: new Headers(),
      text: async () => '',
    });

    await authApi.registerGuardian({
      username: 'ph_tranvanb',
      email: 'tranvanb@gmail.com',
      fullName: 'Trần Văn B',
      password: 'GuardianPassword123',
    });

    const [calledUrl, calledOptions] = (globalThis.fetch as any).mock.calls[0];
    expect(calledUrl).toBe('/api/v1/auth/register');
    expect(JSON.parse(calledOptions.body)).toEqual({
      username: 'ph_tranvanb',
      email: 'tranvanb@gmail.com',
      fullName: 'Trần Văn B',
      password: 'GuardianPassword123',
    });
  });

  it('POST /auth/verify-email activates pending account with single-use token', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 204,
      headers: new Headers(),
      text: async () => '',
    });

    await authApi.verifyEmail({ token: 'activation-token-999' });
    const [calledUrl, calledOptions] = (globalThis.fetch as any).mock.calls[0];
    expect(calledUrl).toBe('/api/v1/auth/verify-email');
    expect(JSON.parse(calledOptions.body)).toEqual({ token: 'activation-token-999' });
  });
});
