import type { Grant } from '@/types/auth';

const ROLE_LABELS: Record<string, string> = {
  admin: 'Quản trị',
  principal: 'Ban giám hiệu',
  hieu_truong: 'Hiệu trưởng',
  pho_hieu_truong: 'Phó hiệu trưởng',
  to_truong: 'Tổ trưởng',
  to_pho: 'Tổ phó',
  giao_vu: 'Giáo vụ',
  giam_thi: 'Giám thị',
  gv_chunhiem: 'GV chủ nhiệm',
  gv_bomon: 'GV bộ môn',
  teacher: 'Giáo viên',
  doan_truong: 'Đoàn trường',
  thu_thu: 'Thủ thư',
  van_phong: 'Văn phòng',
  ke_toan: 'Kế toán',
  y_te: 'Y tế',
  student: 'Học sinh',
  guardian: 'Phụ huynh',
  guest: 'Khách',
};

export function getPrimaryRoleLabel(grants?: Grant[]): string {
  if (!grants || grants.length === 0) return '';
  const primary = grants[0].roleId;
  return ROLE_LABELS[primary] || primary;
}
