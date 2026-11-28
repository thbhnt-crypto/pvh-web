import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { AuthProvider } from '../context/AuthContext';
import { useAuth } from '../context/useAuth';
import { authApi } from '../api/auth';
import { apiClient } from '../api/client';
import type { Principal } from '../types/auth';

vi.mock('../api/auth', () => ({ authApi: { getCsrf: vi.fn(), getMe: vi.fn(), login: vi.fn(), logout: vi.fn() } }));
const admin: Principal = { id: 1, username: 'admin', email: 'admin@example.test', fullName: 'Admin', status: 'ACTIVE', mustChangePassword: false,
  grants: [{ roleId: 'admin', scopeType: 'GLOBAL', scopeId: '*' }], permissions: ['USER_READ'] };
function setup() {
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={cache}><AuthProvider>{children}</AuthProvider></QueryClientProvider>;
  return { ...renderHook(() => useAuth(), { wrapper }), cache };
}
describe('Session state isolation', () => {
  beforeEach(() => { cleanup(); vi.resetAllMocks(); vi.mocked(authApi.getCsrf).mockResolvedValue({ token: 'csrf', headerName: 'X-XSRF-TOKEN', parameterName: '_csrf' }); });
  it('technical admin does not receive academic permissions from its role', async () => {
    vi.mocked(authApi.getMe).mockResolvedValue(admin);
    const { result } = setup();
    await waitFor(() => expect(result.current.isAuthenticated).toBe(true));
    expect(result.current.hasPermission('USER_READ')).toBe(true);
    expect(result.current.hasPermission('STUDENT_RECORD_READ')).toBe(false);
  });
  it('late bootstrap response cannot restore a logged out account', async () => {
    let finish!: (p: Principal) => void;
    vi.mocked(authApi.getMe).mockReturnValue(new Promise(resolve => { finish = resolve; }));
    vi.mocked(authApi.logout).mockResolvedValue(undefined);
    const { result, cache } = setup();
    await waitFor(() => expect(authApi.getMe).toHaveBeenCalled());
    cache.setQueryData(['student', 3], { private: true });
    await act(async () => { await result.current.logout(); finish(admin); });
    expect(result.current.user).toBeNull(); expect(result.current.status).toBe('unauthenticated');
    expect(cache.getQueryData(['student', 3])).toBeUndefined();
  });
  it('failed server logout clears cached private data and exposes the failure', async () => {
    vi.mocked(authApi.getMe).mockResolvedValue(admin);
    vi.mocked(authApi.logout).mockRejectedValue(new Error('Mất kết nối khi đăng xuất'));
    const { result, cache } = setup();
    await waitFor(() => expect(result.current.isAuthenticated).toBe(true));
    cache.setQueryData(['private'], 'secret');
    await act(async () => { await expect(result.current.logout()).rejects.toThrow('Mất kết nối'); });
    expect(result.current.status).toBe('error'); expect(result.current.user).toBeNull(); expect(cache.getQueryData(['private'])).toBeUndefined();
  });
  it('CSRF bootstrap failures are not treated as a successful anonymous session', async () => {
    vi.mocked(authApi.getCsrf).mockRejectedValue(new Error('CSRF unavailable'));
    const { result } = setup();
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(authApi.getMe).not.toHaveBeenCalled();
  });
  it('mid-session 401 on protected API clears session to unauthenticated so PrivateRoute redirects to login', async () => {
    vi.mocked(authApi.getMe).mockResolvedValue(admin);
    const { result, cache } = setup();
    await waitFor(() => expect(result.current.isAuthenticated).toBe(true));
    cache.setQueryData(['grades'], [10]);
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ detail: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/problem+json' },
      })
    );
    await act(async () => {
      await expect(apiClient.get('/classes')).rejects.toThrow();
    });
    expect(result.current.isAuthenticated).toBe(false);
    expect(result.current.status).toBe('unauthenticated');
    expect(cache.getQueryData(['grades'])).toBeUndefined();
    fetchSpy.mockRestore();
  });
});
