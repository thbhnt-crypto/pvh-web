import { getSubjectLabel } from '@/features/tkb/labels';
import type {
  DeptAttendanceStatusCode,
  DeptMeetingStatusCode,
  DeptMemberRoleCode,
  DeptPlanPeriodCode,
  DeptPlanStatusCode,
  DeptPlanTypeCode,
} from './types';

export const DEPT_TYPE_LABELS: Record<string, string> = {
  SUBJECT: 'Tổ chuyên môn',
  ACADEMIC: 'Tổ chuyên môn',
  ADMIN: 'Bộ phận hành chính',
  ADMINISTRATIVE: 'Bộ phận hành chính',
  LEADERSHIP: 'Ban Giám hiệu',
};

export const DEPT_CODE_LABELS: Record<string, string> = {
  TO_TOAN: 'Tổ Toán',
  TO_VAN: 'Tổ Ngữ văn',
  TO_NGOAI_NGU: 'Tổ Ngoại ngữ',
  TO_TIN_HOC: 'Tổ Tin học',
  TO_LY_CONG_NGHE: 'Tổ Vật lí – Công nghệ',
  TO_HOA_SINH: 'Tổ Hóa – Sinh',
  TO_SU_DIA_KTPL: 'Tổ Sử – Địa – GDKT&PL',
  TO_GDTC_GDQP: 'Tổ GDTC – GDQP-AN',
  TO_TOAN_TIN: 'Tổ Toán – Tin',
  TO_LY_HOA_SINH: 'Tổ Lý – Hóa – Sinh',
  TO_SU_DIA_CD: 'Tổ Sử – Địa – GDKT&PL',
  VAN_PHONG: 'Văn phòng',
  VANPHONG: 'Văn phòng',
  GIAM_THI: 'Giám thị',
  BGH: 'Ban Giám hiệu',
  GIAO_VU: 'Giáo vụ',
  THU_VIEN: 'Thư viện',
  DOAN_TRUONG: 'Đoàn trường',
};

export function getDepartmentLabel(value: string | null | undefined): string {
  if (!value) return '—';
  const trimmed = value.trim();
  if (!trimmed) return '—';
  const upper = trimmed.toUpperCase();
  if (DEPT_CODE_LABELS[upper]) return DEPT_CODE_LABELS[upper];
  return getSubjectLabel(trimmed);
}

export { getSubjectLabel };

export const DEPT_MEMBER_ROLE_LABELS: Record<DeptMemberRoleCode, string> = {
  HEAD: 'Tổ trưởng',
  DEPUTY: 'Tổ phó',
  MEMBER: 'Giáo viên / Thành viên',
};

export const DEPT_MEMBER_ROLE_COLORS: Record<DeptMemberRoleCode, string> = {
  HEAD: 'gold',
  DEPUTY: 'geekblue',
  MEMBER: 'default',
};

export const DEPT_PLAN_TYPE_LABELS: Record<DeptPlanTypeCode, string> = {
  TEACHING: 'Kế hoạch dạy học / giáo dục',
  MEETING: 'Kế hoạch sinh hoạt chuyên môn',
};

export const DEPT_PLAN_PERIOD_LABELS: Record<DeptPlanPeriodCode, string> = {
  YEAR: 'Cả năm học',
  MONTH: 'Theo tháng',
  WEEK: 'Theo tuần',
};

export const DEPT_PLAN_STATUS_LABELS: Record<DeptPlanStatusCode, string> = {
  DRAFT: 'Bản nháp',
  SUBMITTED: 'Chờ Tổ trưởng duyệt',
  APPROVED_BY_HEAD: 'Tổ trưởng đã duyệt · Chờ BGH',
  APPROVED_BY_VP: 'BGH đã phê duyệt',
  REJECTED: 'Cần chỉnh sửa (Từ chối)',
};

export const DEPT_PLAN_STATUS_COLORS: Record<DeptPlanStatusCode, string> = {
  DRAFT: 'default',
  SUBMITTED: 'processing',
  APPROVED_BY_HEAD: 'cyan',
  APPROVED_BY_VP: 'success',
  REJECTED: 'error',
};

export const DEPT_MEETING_STATUS_LABELS: Record<DeptMeetingStatusCode, string> = {
  SCHEDULED: 'Đã lên lịch',
  DONE: 'Đã họp & có biên bản',
  CANCELLED: 'Đã hủy',
};

export const DEPT_MEETING_STATUS_COLORS: Record<DeptMeetingStatusCode, string> = {
  SCHEDULED: 'processing',
  DONE: 'success',
  CANCELLED: 'default',
};

export const DEPT_ATTENDANCE_LABELS: Record<DeptAttendanceStatusCode, string> = {
  PRESENT: 'Có mặt',
  EXCUSED: 'Vắng có phép',
  ABSENT: 'Vắng không phép',
};

export const DEPT_ATTENDANCE_COLORS: Record<DeptAttendanceStatusCode, string> = {
  PRESENT: 'success',
  EXCUSED: 'warning',
  ABSENT: 'error',
};

export function formatDeptDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return iso;
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(parsed));
}

export function toLocalDateTimeInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return '';
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
    .format(new Date(parsed))
    .replace(' ', 'T');
}
