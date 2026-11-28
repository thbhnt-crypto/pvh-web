import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { authApi } from '../api/auth';
import { subscribeUnauthorized } from '../api/client';
import type { Principal, LoginRequest, RoleId } from '../types/auth';
import { ApiError } from '../types/api';
import { AuthContext, type AuthStatus } from './authContextInstance';

const asError = (value: unknown) => value instanceof Error ? value : new Error(String(value));

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<Principal | null>(null);
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [error, setError] = useState<Error | null>(null);
  // Responses from an earlier account/session cannot restore that account.
  const generation = useRef(0);
  const fail = useCallback((err: unknown) => {
    setUser(null);
    if (err instanceof ApiError && err.status === 401) {
      setStatus('unauthenticated');
      setError(null);
    } else {
      setStatus('error');
      setError(asError(err));
    }
  }, []);

  const refreshSession = useCallback(async () => {
    const current = ++generation.current;
    try {
      await authApi.getCsrf();
      const principal = await authApi.getMe();
      if (current !== generation.current) return;
      queryClient.clear();
      setUser(principal);
      setStatus('authenticated');
      setError(null);
    } catch (err) {
      if (current === generation.current) {
        queryClient.clear();
        fail(err);
      }
      throw err;
    }
  }, [queryClient, fail]);

  useEffect(() => {
    const sessionGeneration = generation;
    void refreshSession().catch(() => {});
    return () => { ++sessionGeneration.current; };
  }, [refreshSession]);

  useEffect(() => {
    return subscribeUnauthorized(() => {
      if (status !== 'authenticated') return;
      ++generation.current;
      queryClient.clear();
      setUser(null);
      setStatus('unauthenticated');
      setError(null);
    });
  }, [status, queryClient]);

  const login = async (credentials: LoginRequest): Promise<Principal> => {
    const current = ++generation.current;
    queryClient.clear();
    setUser(null);
    try {
      await authApi.getCsrf();
      const principal = await authApi.login(credentials);
      await authApi.getCsrf();
      if (current !== generation.current) throw new Error('Phiên đăng nhập đã thay đổi.');
      setUser(principal);
      setStatus('authenticated');
      setError(null);
      return principal;
    } catch (err) {
      if (current === generation.current) fail(err);
      throw err;
    }
  };

  const logout = async (): Promise<void> => {
    const current = ++generation.current;
    queryClient.clear();
    setUser(null);
    try {
      await authApi.logout();
      if (current === generation.current) {
        setStatus('unauthenticated');
        setError(null);
      }
    } catch (err) {
      if (current === generation.current) fail(err);
      throw err;
    }
  };

  const hasRole = useCallback((role: RoleId | string) =>
    !!user?.grants?.some(g => g.roleId === role), [user]);
  const hasAnyRole = useCallback((roles: Array<RoleId | string>) =>
    !!user?.grants?.some(g => roles.includes(g.roleId)), [user]);
  const hasPermission = useCallback((permission: string) =>
    !!user?.permissions?.includes(permission), [user]);
  const isAdmin = hasRole('admin');
  const isStaff = hasAnyRole(['admin', 'principal', 'giao_vu', 'giam_thi', 'gv_chunhiem',
    'gv_bomon', 'teacher', 'doan_truong', 'van_phong', 'thu_thu']);

  return <AuthContext.Provider value={{ user, status, isLoading: status === 'loading',
    isAuthenticated: status === 'authenticated' && !!user, mustChangePassword: !!user?.mustChangePassword,
    error, login, logout, refreshSession, hasRole, hasAnyRole, hasPermission, isAdmin, isStaff }}>
    {children}
  </AuthContext.Provider>;
};
