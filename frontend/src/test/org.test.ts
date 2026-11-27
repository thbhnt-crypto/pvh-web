import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { orgApi } from '../api/org';
import type { Department, DepartmentMember } from '../types/org';

describe('Organization & Department API Adapter (M02)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('GET /departments fetches list of departments', async () => {
    const mockDepts: Department[] = [
      {
        id: 'dept-1',
        code: 'TOAN',
        name: 'Tổ Toán - Tin học',
        type: 'ACADEMIC',
        leaderId: 10,
        contactEmail: 'toan@pvh.edu.vn',
      },
      {
        id: 'dept-2',
        code: 'BGH',
        name: 'Ban Giám hiệu',
        type: 'ADMINISTRATIVE',
        leaderId: 1,
        contactEmail: 'bgh@pvh.edu.vn',
      },
    ];

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        success: true,
        data: mockDepts,
      }),
    });

    const res = await orgApi.getDepartments();
    expect(res).toHaveLength(2);
    expect(res[0].code).toBe('TOAN');
    expect(res[1].type).toBe('ADMINISTRATIVE');
    expect(globalThis.fetch).toHaveBeenCalledWith('/api/v1/departments', expect.anything());
  });

  it('POST /departments creates new department with 201', async () => {
    const createdDept: Department = {
      id: 'dept-3',
      code: 'LY',
      name: 'Tổ Vật lý - Công nghệ',
      type: 'ACADEMIC',
      leaderId: 15,
      description: 'Phụ trách môn Vật lý',
    };

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        success: true,
        data: createdDept,
      }),
    });

    const res = await orgApi.createDepartment({
      code: 'LY',
      name: 'Tổ Vật lý - Công nghệ',
      type: 'ACADEMIC',
      leaderId: 15,
      description: 'Phụ trách môn Vật lý',
    });

    expect(res.id).toBe('dept-3');
    const [calledUrl, calledOptions] = (globalThis.fetch as any).mock.calls[0];
    expect(calledUrl).toBe('/api/v1/departments');
    expect(calledOptions.method).toBe('POST');
  });

  it('PUT /departments/{id} updates department details', async () => {
    const updatedDept: Department = {
      id: 'dept-1',
      code: 'TOAN',
      name: 'Tổ Toán - Tin học Nâng cao',
      type: 'ACADEMIC',
      leaderId: 12,
    };

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        success: true,
        data: updatedDept,
      }),
    });

    const res = await orgApi.updateDepartment('dept-1', {
      code: 'TOAN',
      name: 'Tổ Toán - Tin học Nâng cao',
      type: 'ACADEMIC',
      leaderId: 12,
    });

    expect(res.name).toBe('Tổ Toán - Tin học Nâng cao');
    const [calledUrl, calledOptions] = (globalThis.fetch as any).mock.calls[0];
    expect(calledUrl).toBe('/api/v1/departments/dept-1');
    expect(calledOptions.method).toBe('PUT');
  });

  it('GET /departments/{id}/members fetches members with roles', async () => {
    const mockMembers: DepartmentMember[] = [
      { userId: 10, fullName: 'Nguyễn Văn Toán', roleInDept: 'HEAD' },
      { userId: 11, fullName: 'Lê Văn Tin', roleInDept: 'DEPUTY' },
      { userId: 12, fullName: 'Trần Thị Hình', roleInDept: 'MEMBER' },
    ];

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        success: true,
        data: mockMembers,
      }),
    });

    const members = await orgApi.getDepartmentMembers('dept-1');
    expect(members).toHaveLength(3);
    expect(members[0].roleInDept).toBe('HEAD');
    expect(members[1].roleInDept).toBe('DEPUTY');
    expect(members[2].roleInDept).toBe('MEMBER');

    const [calledUrl] = (globalThis.fetch as any).mock.calls[0];
    expect(calledUrl).toBe('/api/v1/departments/dept-1/members');
  });

  it('PUT /departments/{id}/members updates member assignments with 204', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 204,
      headers: new Headers(),
      text: async () => '',
    });

    await orgApi.updateDepartmentMembers('dept-1', {
      members: [
        { userId: 10, roleInDept: 'HEAD' },
        { userId: 15, roleInDept: 'MEMBER' },
      ],
    });

    const [calledUrl, calledOptions] = (globalThis.fetch as any).mock.calls[0];
    expect(calledUrl).toBe('/api/v1/departments/dept-1/members');
    expect(calledOptions.method).toBe('PUT');
    expect(JSON.parse(calledOptions.body)).toEqual({
      members: [
        { userId: 10, roleInDept: 'HEAD' },
        { userId: 15, roleInDept: 'MEMBER' },
      ],
    });
  });
});
