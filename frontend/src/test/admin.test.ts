import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { adminApi } from '../api/admin';
import type { AdminUser, RoleInfo } from '../types/admin';

describe('Admin User & Role API Adapter (M02)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('GET /admin/users fetches paginated users with meta and query params', async () => {
    const mockUsers: AdminUser[] = [
      {
        id: 1,
        username: 'admin',
        email: 'admin@pvh.edu.vn',
        fullName: 'Admin',
        status: 'ACTIVE',
        mustChangePassword: false,
        grants: [{ roleId: 'admin', scopeType: 'GLOBAL', scopeId: '*' }],
        permissions: ['ALL'],
      },
      {
        id: 2,
        username: 'gv_van',
        email: 'van@pvh.edu.vn',
        fullName: 'Trần Thị Văn',
        status: 'ACTIVE',
        mustChangePassword: false,
        grants: [{ roleId: 'teacher', scopeType: 'DEPARTMENT', scopeId: 'VAN' }],
        permissions: ['LESSON_VIEW'],
      },
    ];

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        success: true,
        data: mockUsers,
        meta: {
          page: 1,
          size: 20,
          totalElements: 42,
          totalPages: 3,
        },
      }),
    });

    const res = await adminApi.getUsers({ page: 1, size: 20, q: 'van', role: 'teacher', status: 'ACTIVE' });

    expect(res.data).toHaveLength(2);
    expect(res.data[0].username).toBe('admin');
    expect(res.meta.totalElements).toBe(42);
    expect(res.meta.page).toBe(1);

    const [calledUrl] = (globalThis.fetch as any).mock.calls[0];
    expect(calledUrl).toContain('/api/v1/admin/users?');
    expect(calledUrl).toContain('page=1');
    expect(calledUrl).toContain('size=20');
    expect(calledUrl).toContain('q=van');
    expect(calledUrl).toContain('role=teacher');
    expect(calledUrl).toContain('status=ACTIVE');
  });

  it('POST /admin/users creates new staff account with initial grants', async () => {
    const newUser: AdminUser = {
      id: 10,
      username: 'gv_ly',
      email: 'ly@pvh.edu.vn',
      fullName: 'Lê Văn Lý',
      status: 'ACTIVE',
      mustChangePassword: true,
      grants: [{ roleId: 'teacher', scopeType: 'DEPARTMENT', scopeId: 'VATLY' }],
      permissions: [],
    };

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        success: true,
        data: newUser,
      }),
    });

    const created = await adminApi.createUser({
      username: 'gv_ly',
      email: 'ly@pvh.edu.vn',
      fullName: 'Lê Văn Lý',
      password: 'TempPassword123',
      grants: [{ roleId: 'teacher', scopeType: 'DEPARTMENT', scopeId: 'VATLY' }],
    });

    expect(created.id).toBe(10);
    expect(created.mustChangePassword).toBe(true);
    const [calledUrl, calledOptions] = (globalThis.fetch as any).mock.calls[0];
    expect(calledUrl).toBe('/api/v1/admin/users');
    expect(calledOptions.method).toBe('POST');
  });

  it('PATCH /admin/users/{id} updates user status or profile', async () => {
    const updatedUser: AdminUser = {
      id: 10,
      username: 'gv_ly',
      email: 'ly@pvh.edu.vn',
      fullName: 'Lê Văn Lý',
      status: 'DISABLED',
      mustChangePassword: true,
      grants: [],
      permissions: [],
    };

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        success: true,
        data: updatedUser,
      }),
    });

    const res = await adminApi.updateUser(10, { status: 'DISABLED' });
    expect(res.status).toBe('DISABLED');

    const [calledUrl, calledOptions] = (globalThis.fetch as any).mock.calls[0];
    expect(calledUrl).toBe('/api/v1/admin/users/10');
    expect(calledOptions.method).toBe('PATCH');
    expect(JSON.parse(calledOptions.body)).toEqual({ status: 'DISABLED' });
  });

  it('PUT /admin/users/{id}/role updates grants atomically', async () => {
    const updatedUser: AdminUser = {
      id: 5,
      username: 'gv_hoa',
      email: 'hoa@pvh.edu.vn',
      fullName: 'Phạm Văn Hóa',
      status: 'ACTIVE',
      mustChangePassword: false,
      grants: [
        { roleId: 'teacher', scopeType: 'DEPARTMENT', scopeId: 'HOA' },
        { roleId: 'gv_chunhiem', scopeType: 'CLASS', scopeId: '11B2' },
      ],
      permissions: [],
    };

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        success: true,
        data: updatedUser,
      }),
    });

    const res = await adminApi.updateUserRoles(5, {
      grants: [
        { roleId: 'teacher', scopeType: 'DEPARTMENT', scopeId: 'HOA' },
        { roleId: 'gv_chunhiem', scopeType: 'CLASS', scopeId: '11B2' },
      ],
    });

    expect(res.grants).toHaveLength(2);
    const [calledUrl, calledOptions] = (globalThis.fetch as any).mock.calls[0];
    expect(calledUrl).toBe('/api/v1/admin/users/5/role');
    expect(calledOptions.method).toBe('PUT');
  });

  it('POST /admin/users/{id}/reset-password sets temporary password with 204', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 204,
      headers: new Headers(),
      text: async () => '',
    });

    await adminApi.resetUserPassword(5, { temporaryPassword: 'AdminSetTemp123!' });
    const [calledUrl, calledOptions] = (globalThis.fetch as any).mock.calls[0];
    expect(calledUrl).toBe('/api/v1/admin/users/5/reset-password');
    expect(calledOptions.method).toBe('POST');
    expect(JSON.parse(calledOptions.body)).toEqual({ temporaryPassword: 'AdminSetTemp123!' });
  });

  it('DELETE /admin/users/{id} deactivates user with 204', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 204,
      headers: new Headers(),
      text: async () => '',
    });

    await adminApi.deleteUser(8);
    const [calledUrl, calledOptions] = (globalThis.fetch as any).mock.calls[0];
    expect(calledUrl).toBe('/api/v1/admin/users/8');
    expect(calledOptions.method).toBe('DELETE');
  });

  it('GET /roles fetches system roles with permissions', async () => {
    const mockRoles: RoleInfo[] = [
      { id: 'admin', name: 'Quản trị viên kỹ thuật', permissions: ['ALL'] },
      { id: 'teacher', name: 'Giáo viên', permissions: ['LESSON_VIEW', 'STUDENT_LIST'] },
    ];

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        success: true,
        data: mockRoles,
      }),
    });

    const roles = await adminApi.getRoles();
    expect(roles).toHaveLength(2);
    expect(roles[0].id).toBe('admin');
  });
});
