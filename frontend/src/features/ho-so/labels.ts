/**
 * Bảng nhãn tiếng Việt chuẩn theo mục 3 của contracts/PROFILE-API.md.
 */

export const GENDER_LABELS: Record<string, string> = {
  MALE: 'Nam',
  NAM: 'Nam',
  FEMALE: 'Nữ',
  NU: 'Nữ',
  OTHER: 'Khác',
  KHAC: 'Khác',
};

export const STUDENT_STATUS_LABELS: Record<string, string> = {
  STUDYING: 'Đang học',
  RESERVED: 'Bảo lưu',
  TRANSFERRED_OUT: 'Chuyển trường',
  DROPPED: 'Thôi học',
  GRADUATED: 'Đã tốt nghiệp',
};

export const STUDENT_STATUS_COLORS: Record<string, string> = {
  STUDYING: 'success',
  RESERVED: 'warning',
  TRANSFERRED_OUT: 'processing',
  DROPPED: 'error',
  GRADUATED: 'blue',
};

export const FAMILY_RELATION_LABELS: Record<string, string> = {
  FATHER: 'Cha',
  MOTHER: 'Mẹ',
  GUARDIAN: 'Người giám hộ',
  OTHER: 'Khác',
};

export const STAFF_POSITION_LABELS: Record<string, string> = {
  HIEU_TRUONG: 'Hiệu trưởng',
  PHO_HIEU_TRUONG: 'Phó hiệu trưởng',
  TO_TRUONG: 'Tổ trưởng',
  TO_PHO: 'Tổ phó',
  GIAO_VIEN: 'Giáo viên',
  NHAN_VIEN: 'Nhân viên',
};

export const ROLE_IN_DEPT_LABELS: Record<string, string> = {
  HEAD: 'Tổ trưởng',
  DEPUTY: 'Tổ phó',
  MEMBER: 'Thành viên',
};

export const DEGREE_LABELS: Record<string, string> = {
  CU_NHAN: 'Cử nhân',
  THAC_SI: 'Thạc sĩ',
  TIEN_SI: 'Tiến sĩ',
};

export const PROFESSIONAL_RANK_LABELS: Record<string, string> = {
  HANG_I: 'GV THPT hạng I',
  HANG_II: 'GV THPT hạng II',
  HANG_III: 'GV THPT hạng III',
};

export const EMPLOYMENT_TYPE_LABELS: Record<string, string> = {
  BIEN_CHE: 'Biên chế',
  HOP_DONG: 'Hợp đồng',
};

export const POLICY_FLAG_LABELS: Record<string, string> = {
  CON_THUONG_BINH: 'Con thương binh',
  CON_LIET_SI: 'Con liệt sĩ',
  HO_NGHEO: 'Hộ nghèo',
  HO_CAN_NGHEO: 'Hộ cận nghèo',
  KHUYET_TAT: 'Khuyết tật',
  DAN_TOC_THIEU_SO: 'Dân tộc thiểu số',
};

export const ADMISSION_METHOD_LABELS: Record<string, string> = {
  THI_TUYEN: 'Thi tuyển',
  XET_TUYEN: 'Xét tuyển',
  TUYEN_THANG: 'Tuyển thẳng',
};

export const POLITICAL_THEORY_LABELS: Record<string, string> = {
  SO_CAP: 'Sơ cấp',
  TRUNG_CAP: 'Trung cấp',
  CAO_CAP: 'Cao cấp',
  KHONG: 'Chưa qua đào tạo',
};

export const REWARD_LEVEL_LABELS: Record<string, string> = {
  LOP: 'Cấp lớp',
  TRUONG: 'Cấp trường',
  PHUONG_XA: 'Cấp phường/xã',
  THANH_PHO: 'Cấp Thành phố',
  QUOC_GIA: 'Cấp Quốc gia',
};

export const DISCIPLINE_FORM_LABELS: Record<string, string> = {
  KHIEN_TRACH: 'Khiển trách',
  CANH_CAO: 'Cảnh cáo',
  TAM_DINH_CHI: 'Tạm dừng học ở trường có thời hạn',
};

export const DISCIPLINE_FORM_COLORS: Record<string, string> = {
  KHIEN_TRACH: 'warning',
  CANH_CAO: 'orange',
  TAM_DINH_CHI: 'error',
};

export const AFFAIR_STATUS_LABELS: Record<string, string> = {
  PROPOSED: 'Đề xuất chờ duyệt',
  APPROVED: 'Đã ra quyết định',
  ACTIVE: 'Đang hiệu lực',
  REVOKED: 'Đã thu hồi (tiến bộ)',
  REJECTED: 'Không thông qua',
};

export const AFFAIR_STATUS_COLORS: Record<string, string> = {
  PROPOSED: 'processing',
  APPROVED: 'success',
  ACTIVE: 'volcano',
  REVOKED: 'cyan',
  REJECTED: 'default',
};

function lookupLabel(map: Record<string, string>, code: string | null | undefined, fallback = '—'): string {
  if (!code) return fallback;
  const normalized = code.trim().toUpperCase();
  return map[normalized] ?? map[code] ?? code;
}

export function getGenderLabel(code: string | null | undefined): string {
  return lookupLabel(GENDER_LABELS, code);
}

export function getStudentStatusLabel(code: string | null | undefined): string {
  return lookupLabel(STUDENT_STATUS_LABELS, code);
}

export function getStudentStatusColor(code: string | null | undefined): string {
  if (!code) return 'default';
  return STUDENT_STATUS_COLORS[code.trim().toUpperCase()] ?? 'default';
}

export function getFamilyRelationLabel(code: string | null | undefined): string {
  return lookupLabel(FAMILY_RELATION_LABELS, code);
}

export function getStaffPositionLabel(code: string | null | undefined): string {
  return lookupLabel(STAFF_POSITION_LABELS, code);
}

export function getRoleInDeptLabel(code: string | null | undefined): string {
  return lookupLabel(ROLE_IN_DEPT_LABELS, code);
}

export function getDegreeLabel(code: string | null | undefined): string {
  return lookupLabel(DEGREE_LABELS, code);
}

export function getProfessionalRankLabel(code: string | null | undefined): string {
  return lookupLabel(PROFESSIONAL_RANK_LABELS, code);
}

export function getEmploymentTypeLabel(code: string | null | undefined): string {
  return lookupLabel(EMPLOYMENT_TYPE_LABELS, code);
}

export function getPolicyFlagLabel(code: string | null | undefined): string {
  return lookupLabel(POLICY_FLAG_LABELS, code);
}

export function getAdmissionMethodLabel(code: string | null | undefined): string {
  return lookupLabel(ADMISSION_METHOD_LABELS, code);
}

export function getPoliticalTheoryLabel(code: string | null | undefined): string {
  return lookupLabel(POLITICAL_THEORY_LABELS, code);
}

export function getRewardLevelLabel(code: string | null | undefined): string {
  return lookupLabel(REWARD_LEVEL_LABELS, code);
}

export function getDisciplineFormLabel(code: string | null | undefined): string {
  return lookupLabel(DISCIPLINE_FORM_LABELS, code);
}

export function getAffairStatusLabel(code: string | null | undefined): string {
  return lookupLabel(AFFAIR_STATUS_LABELS, code);
}

export function getAffairStatusColor(code: string | null | undefined): string {
  if (!code) return 'default';
  return AFFAIR_STATUS_COLORS[code.trim().toUpperCase()] ?? 'default';
}

/**
 * Định dạng chuỗi ngày ISO YYYY-MM-DD sang DD/MM/YYYY thuần chuỗi (không gọi new Date()).
 */
export function formatProfileDate(value: string | null | undefined): string {
  if (!value) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!match) return value;
  return `${match[3]}/${match[2]}/${match[1]}`;
}
