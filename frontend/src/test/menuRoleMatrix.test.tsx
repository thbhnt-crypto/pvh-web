import { describe, expect, it } from 'vitest';
import { computePortalMenuAccess } from '../features/ho-so/portalMenuAccess';
import type { Principal } from '../types/auth';

function buildPrincipal(
  username: string,
  grants: Principal['grants'],
  permissions: string[] = []
): Principal {
  return {
    id: 100,
    username,
    email: `${username}@demo.example.test`,
    fullName: `DEMO — ${username}`,
    status: 'ACTIVE',
    mustChangePassword: false,
    grants,
    permissions,
  };
}

describe('DashboardLayout role-based menu matrix (KH1 §2.3, PQ-01, PQ-04)', () => {
  it('technical admin sees system/admin items and never sees student academic/grade/attendance items', () => {
    const admin = buildPrincipal(
      'admin',
      [{ roleId: 'admin', scopeType: 'GLOBAL', scopeId: '*' }],
      ['USER_READ', 'USER_WRITE', 'ROLE_READ', 'DEPT_READ', 'DEPT_WRITE']
    );
    const access = computePortalMenuAccess(admin);
    expect(access.visibleMenuKeys).toContain('/admin/nguoi-dung');
    expect(access.visibleMenuKeys).toContain('/admin/phong-ban');
    expect(access.visibleMenuKeys).toContain('/portal/bao-cao');
    expect(access.visibleMenuKeys).toContain('/portal/nghien-cuu-ai');
    expect(access.visibleMenuKeys).not.toContain('/portal/ho-so-hoc-sinh');
    expect(access.visibleMenuKeys).not.toContain('/portal/ho-so-can-bo');
    expect(access.visibleMenuKeys).not.toContain('/portal/hoc-vu');
    expect(access.visibleMenuKeys).not.toContain('/portal/diem-danh');
    expect(access.visibleMenuKeys).not.toContain('/portal/so-diem');
    expect(access.visibleMenuKeys).not.toContain('/portal/bai-tap');
  });

  it('principal sees full leadership oversight menu including student and staff profiles', () => {
    const principal = buildPrincipal(
      'principal',
      [{ roleId: 'principal', scopeType: 'GLOBAL', scopeId: '*' }],
      ['USER_READ', 'DEPT_READ', 'STUDENT_RECORD_READ', 'ATTENDANCE_READ', 'AI_CHAT']
    );
    const access = computePortalMenuAccess(principal);
    expect(access.visibleMenuKeys).toEqual([
      '/portal',
      '/admin/nguoi-dung',
      '/admin/phong-ban',
      '/portal/ho-so-hoc-sinh',
      '/portal/ho-so-can-bo',
      '/portal/noi-dung',
      '/portal/thu-vien',
      '/portal/ho-so-hanh-chinh',
      '/portal/hoc-vu',
      '/portal/diem-danh',
      '/portal/so-diem',
      '/portal/bai-tap',
      '/portal/doan-truong',
      '/portal/bao-cao',
      '/portal/tro-ly-ai',
      '/portal/nghien-cuu-ai',
      '/ho-so',
    ]);
  });

  it('student and guardian do NOT see BGH reports, staff profiles, or admin pages', () => {
    const student = buildPrincipal('student', [{ roleId: 'student', scopeType: 'GLOBAL', scopeId: '*' }]);
    const guardian = buildPrincipal('guardian', [{ roleId: 'guardian', scopeType: 'GLOBAL', scopeId: '*' }]);

    for (const user of [student, guardian]) {
      const access = computePortalMenuAccess(user);
      expect(access.visibleMenuKeys).toContain('/portal/ho-so-hoc-sinh');
      expect(access.visibleMenuKeys).toContain('/portal/hoc-vu');
      expect(access.visibleMenuKeys).toContain('/portal/diem-danh');
      expect(access.visibleMenuKeys).toContain('/portal/so-diem');
      expect(access.visibleMenuKeys).not.toContain('/portal/bao-cao');
      expect(access.visibleMenuKeys).not.toContain('/portal/ho-so-can-bo');
      expect(access.visibleMenuKeys).not.toContain('/admin/nguoi-dung');
      expect(access.visibleMenuKeys).not.toContain('/admin/phong-ban');
      expect(access.visibleMenuKeys).not.toContain('/portal/ho-so-hanh-chinh');
      expect(access.visibleMenuKeys).not.toContain('/portal/noi-dung');
    }
  });

  it('librarian (thu_thu) sees library and AI assistant, NOT academic/attendance/grades', () => {
    const thuThu = buildPrincipal('thu_thu', [{ roleId: 'thu_thu', scopeType: 'GLOBAL', scopeId: '*' }]);
    const access = computePortalMenuAccess(thuThu);
    expect(access.visibleMenuKeys).toEqual([
      '/portal',
      '/portal/thu-vien',
      '/portal/tro-ly-ai',
      '/ho-so',
    ]);
  });

  it('gv_chunhiem sees attendance & youth while pure gv_bomon does not see attendance or BGH reports', () => {
    const gvcn = buildPrincipal(
      'gv_chunhiem',
      [
        { roleId: 'teacher', scopeType: 'GLOBAL', scopeId: '*' },
        { roleId: 'gv_chunhiem', scopeType: 'CLASS', scopeId: '1' },
      ],
      ['STUDENT_RECORD_READ', 'ATTENDANCE_READ', 'ATTENDANCE_WRITE']
    );
    const gvbm = buildPrincipal(
      'gv_bomon',
      [
        { roleId: 'teacher', scopeType: 'GLOBAL', scopeId: '*' },
        { roleId: 'gv_bomon', scopeType: 'SUBJECT', scopeId: 'TOAN' },
      ],
      ['STUDENT_RECORD_READ']
    );

    const gvcnAccess = computePortalMenuAccess(gvcn);
    const gvbmAccess = computePortalMenuAccess(gvbm);

    expect(gvcnAccess.visibleMenuKeys).toContain('/portal/diem-danh');
    expect(gvcnAccess.visibleMenuKeys).toContain('/portal/doan-truong');
    expect(gvcnAccess.visibleMenuKeys).not.toContain('/portal/bao-cao');

    expect(gvbmAccess.visibleMenuKeys).toContain('/portal/so-diem');
    expect(gvbmAccess.visibleMenuKeys).toContain('/portal/ho-so-hoc-sinh');
    expect(gvbmAccess.visibleMenuKeys).toContain('/portal/ho-so-can-bo');
    expect(gvbmAccess.visibleMenuKeys).not.toContain('/portal/diem-danh');
    expect(gvbmAccess.visibleMenuKeys).not.toContain('/portal/bao-cao');
  });
});
