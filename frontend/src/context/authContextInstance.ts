import { createContext } from 'react';
import type { Principal, LoginRequest, RoleId } from '../types/auth';

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated' | 'error';

export interface AuthContextType {
  user: Principal | null;
  status: AuthStatus;
  isLoading: boolean;
  isAuthenticated: boolean;
  mustChangePassword: boolean;
  error: Error | null;
  login: (credentials: LoginRequest) => Promise<Principal>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  hasRole: (roleId: RoleId | string) => boolean;
  hasAnyRole: (roleIds: Array<RoleId | string>) => boolean;
  hasPermission: (permission: string) => boolean;
  isAdmin: boolean;
  isStaff: boolean;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);
