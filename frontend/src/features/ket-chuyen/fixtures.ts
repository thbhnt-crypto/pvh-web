/**
 * @internal Dữ liệu mẫu CHỈ DÙNG TRONG KIỂM THỬ ĐƠN VỊ (ketChuyen.test.tsx).
 * Tuyệt đối không import tệp này vào api.ts hoặc bất kỳ component runtime nào.
 */

import type { Principal } from '@/types/auth';
import type {
  RolloverAcademicYearItem,
  RolloverPreviewResponse,
  RolloverRunEntry,
} from './types';

export const FIXTURE_VIEWER_PRINCIPAL: Principal = {
  id: 43,
  username: 'demo_school_staff_0043',
  email: 'hieutruong@demo.example.test',
  fullName: 'Đỗ Khánh Chi',
  status: 'ACTIVE',
  mustChangePassword: false,
  grants: [{ roleId: 'principal', scopeType: 'GLOBAL', scopeId: '*' }],
  permissions: [],
};

export const FIXTURE_VIEWER_GIAO_VU: Principal = {
  id: 46,
  username: 'demo_school_staff_0046',
  email: 'giaovu@demo.example.test',
  fullName: 'Huỳnh Hữu Bảo',
  status: 'ACTIVE',
  mustChangePassword: false,
  grants: [{ roleId: 'giao_vu', scopeType: 'GLOBAL', scopeId: '*' }],
  permissions: [],
};

export const FIXTURE_VIEWER_GVBM: Principal = {
  id: 1,
  username: 'demo_school_staff_0001',
  email: 'gvbomon@demo.example.test',
  fullName: 'Đỗ Ngọc Anh',
  status: 'ACTIVE',
  mustChangePassword: false,
  grants: [{ roleId: 'gv_bomon', scopeType: 'DEPARTMENT', scopeId: 'TO_TOAN' }],
  permissions: [],
};

export const FIXTURE_VIEWER_STUDENT: Principal = {
  id: 338,
  username: 'demo_school_student_0338',
  email: 'hocsinh@demo.example.test',
  fullName: 'Mai Khánh My',
  status: 'ACTIVE',
  mustChangePassword: false,
  grants: [{ roleId: 'student', scopeType: 'STUDENT', scopeId: '338' }],
  permissions: [],
};

export const FIXTURE_VIEWER_TECHNICAL_ADMIN: Principal = {
  id: 999,
  username: 'admin',
  email: 'admin@demo.example.test',
  fullName: 'Quản Trị Hệ Thống',
  status: 'ACTIVE',
  mustChangePassword: false,
  grants: [{ roleId: 'admin', scopeType: 'GLOBAL', scopeId: '*' }],
  permissions: ['USER_READ', 'DEPT_READ'],
};

export const FIXTURE_ROLLOVER_YEARS: RolloverAcademicYearItem[] = [
  {
    id: 1,
    name: '2024–2025',
    startDate: '2024-09-01',
    endDate: '2025-05-31',
    isCurrent: false,
    isReadOnly: true,
  },
  {
    id: 2,
    name: '2025–2026',
    startDate: '2025-09-01',
    endDate: '2026-05-31',
    isCurrent: false,
    isReadOnly: true,
  },
  {
    id: 3,
    name: '2026–2027',
    startDate: '2026-09-01',
    endDate: '2027-05-31',
    isCurrent: true,
    isReadOnly: false,
  },
];

export const FIXTURE_PREVIEW_BLOCKED_GRADEBOOKS: RolloverPreviewResponse = {
  previewToken: 'pv-blocked-2027-2028',
  canConfirm: false,
  blockers: [
    {
      code: 'OPEN_GRADEBOOKS',
      message: 'Còn 4 sổ điểm bộ môn năm học 2026–2027 chưa khóa (Toán 10A2, Ngữ văn 11A3...).',
      count: 4,
    },
    {
      code: 'UNFINALIZED_SUMMARY',
      message: 'Còn 2 lớp chưa chốt tổng kết học lực và rèn luyện cuối năm.',
      count: 2,
    },
  ],
  classes: [
    {
      rowKey: '11-11A1-0',
      className: '11A1',
      gradeLevel: 11,
      combinationCode: 'DS-KHTN-1',
      promoted: 41,
      retained: 1,
      teacherId: 201,
      expectedSize: 42,
    },
    {
      rowKey: '12-12A1-1',
      className: '12A1',
      gradeLevel: 12,
      combinationCode: 'DS-KHTN-1',
      promoted: 41,
      retained: 1,
      teacherId: 205,
      expectedSize: 42,
    },
  ],
  counts: {
    promoted: 329,
    retained: 9,
    graduated: 166,
  },
  assignmentCount: 96,
  sourceYearId: 3,
  targetYearName: '2027–2028',
  startDate: '2027-09-01',
  endDate: '2028-05-31',
};

export const FIXTURE_PREVIEW_READY: RolloverPreviewResponse = {
  previewToken: 'pv-2027-2028-chk01',
  canConfirm: true,
  blockers: [],
  classes: [
    {
      rowKey: '11-11A1-0',
      className: '11A1',
      gradeLevel: 11,
      combinationCode: 'DS-KHTN-1',
      promoted: 41,
      retained: 1,
      teacherId: 201,
      expectedSize: 42,
    },
    {
      rowKey: '11-11A2-1',
      className: '11A2',
      gradeLevel: 11,
      combinationCode: 'DS-KHTN-2',
      promoted: 41,
      retained: 1,
      teacherId: 202,
      expectedSize: 42,
    },
    {
      rowKey: '12-12A1-2',
      className: '12A1',
      gradeLevel: 12,
      combinationCode: 'DS-KHTN-1',
      promoted: 41,
      retained: 1,
      teacherId: 205,
      expectedSize: 42,
    },
  ],
  counts: {
    promoted: 329,
    retained: 9,
    graduated: 166,
  },
  assignmentCount: 96,
  sourceYearId: 3,
  targetYearName: '2027–2028',
  startDate: '2027-09-01',
  endDate: '2028-05-31',
};

export const FIXTURE_HISTORY_SEED: RolloverRunEntry[] = [
  {
    id: 2,
    sourceYearId: 2,
    targetYearId: 3,
    status: 'CONFIRMED',
    statusLabel: 'Đã xác nhận kết chuyển',
    counts: {
      promoted: 330,
      retained: 6,
      graduated: 168,
    },
    assignmentCount: 96,
    confirmedAt: '2026-08-26T09:00:00+07:00',
    undoDeadline: '2026-08-26T23:59:59+07:00',
    undoneAt: null,
    undoReason: null,
  },
  {
    id: 1,
    sourceYearId: 1,
    targetYearId: 2,
    status: 'CONFIRMED',
    statusLabel: 'Đã xác nhận kết chuyển',
    counts: {
      promoted: 328,
      retained: 8,
      graduated: 164,
    },
    assignmentCount: 96,
    confirmedAt: '2025-08-25T08:30:00+07:00',
    undoDeadline: '2025-08-25T23:59:59+07:00',
    undoneAt: null,
    undoReason: null,
  },
];

export function createFixtureConfirmedRun(): RolloverRunEntry {
  const now = new Date();
  const deadline = new Date(now.getTime() + 6 * 3600 * 1000);
  return {
    id: 3,
    sourceYearId: 3,
    targetYearId: 4,
    targetYearName: '2027–2028',
    status: 'CONFIRMED',
    statusLabel: 'Đã xác nhận kết chuyển',
    counts: {
      promoted: 329,
      retained: 9,
      graduated: 166,
    },
    assignmentCount: 96,
    confirmedAt: now.toISOString(),
    undoDeadline: deadline.toISOString(),
    undoneAt: null,
    undoReason: null,
  };
}

export function createFixtureUndoneRun(
  entry: RolloverRunEntry,
  reason: string
): RolloverRunEntry {
  return {
    ...entry,
    status: 'UNDONE',
    statusLabel: 'Đã hoàn tác trong ngày',
    undoneAt: new Date().toISOString(),
    undoReason: reason,
  };
}
