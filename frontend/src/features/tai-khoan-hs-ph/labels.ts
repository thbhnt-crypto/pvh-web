/**
 * Nhãn tiếng Việt đầy đủ dấu và định dạng ngày/tiền cho phân hệ M13 — Tài khoản HS & Phụ huynh.
 * Không hiển thị mã enum thô trên giao diện.
 */

export const ACTIVATION_STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Đã kích hoạt',
  PENDING_ACTIVATION: 'Chưa kích hoạt',
  PENDING_VERIFICATION: 'Chưa kích hoạt',
  LOCKED: 'Đang khóa',
  DISABLED: 'Vô hiệu hóa',
};

export const ACTIVATION_STATUS_COLORS: Record<string, string> = {
  ACTIVE: 'green',
  PENDING_ACTIVATION: 'gold',
  PENDING_VERIFICATION: 'gold',
  LOCKED: 'red',
  DISABLED: 'default',
};

export const RELATIONSHIP_LABELS: Record<string, string> = {
  FATHER: 'Cha',
  MOTHER: 'Mẹ',
  GUARDIAN: 'Người giám hộ',
  SPONSOR: 'Người bảo trợ',
  GRANDPARENT: 'Ông / Bà',
  OTHER: 'Người thân khác',
};

export const RELATIONSHIP_OPTIONS = [
  { value: 'MOTHER', label: 'Mẹ' },
  { value: 'FATHER', label: 'Cha' },
  { value: 'GUARDIAN', label: 'Người giám hộ' },
  { value: 'OTHER', label: 'Người thân khác' },
] as const;

export const LINK_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Chờ xác nhận',
  VERIFIED: 'Đã xác nhận',
  REJECTED: 'Từ chối',
};

export const LINK_STATUS_COLORS: Record<string, string> = {
  PENDING: 'gold',
  VERIFIED: 'green',
  REJECTED: 'red',
};

export const LINK_SOURCE_LABELS: Record<string, string> = {
  AUTO_FAMILY_RECORD: 'Hồ sơ gia đình',
  FAMILY_RECORD: 'Hồ sơ gia đình',
  EXCEL_IMPORT: 'Nhập Excel hàng loạt',
  PHONE_REGISTRATION: 'Phụ huynh tự đăng ký',
  MANUAL_STAFF: 'Giáo vụ gắn thủ công',
  MANUAL: 'Giáo vụ gắn thủ công',
  SELF_REQUEST: 'Phụ huynh gửi yêu cầu',
};

export const ENROLLMENT_STATUS_LABELS: Record<string, string> = {
  STUDYING: 'Đang học',
  RESERVED: 'Bảo lưu',
  TRANSFERRED: 'Chuyển trường',
  TRANSFERRED_OUT: 'Chuyển trường',
  GRADUATED: 'Đã tốt nghiệp',
  DROPPED: 'Nghỉ học',
  DROPPED_OUT: 'Thôi học',
};

export const GENDER_LABELS: Record<string, string> = {
  NAM: 'Nam',
  NU: 'Nữ',
  MALE: 'Nam',
  FEMALE: 'Nữ',
};

export const TT22_LEVEL_LABELS: Record<string, string> = {
  TOT: 'Tốt',
  KHA: 'Khá',
  DAT: 'Đạt',
  CHUA_DAT: 'Chưa đạt',
};

export const TT22_LEVEL_COLORS: Record<string, string> = {
  TOT: 'green',
  KHA: 'blue',
  DAT: 'cyan',
  CHUA_DAT: 'red',
};

export const IMPORT_ACTION_LABELS: Record<string, string> = {
  CREATE: 'Tạo mới',
  UPDATE: 'Cập nhật',
};

export const CHANNEL_LABELS: Record<string, string> = {
  EMAIL: 'Email (Mailpit)',
  SMS_SIMULATED: 'SMS mô phỏng',
  IN_APP: 'Thông báo nội bộ',
};

export const LEAVE_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Chờ GVCN duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Từ chối',
};

export const LEAVE_STATUS_COLORS: Record<string, string> = {
  PENDING: 'gold',
  APPROVED: 'green',
  REJECTED: 'red',
};

export const LEAVE_TYPE_LABELS: Record<string, string> = {
  ABSENCE: 'Xin nghỉ học',
  LATE: 'Xin đi trễ',
};

export const SESSION_TYPE_LABELS: Record<string, string> = {
  MORNING: 'Buổi sáng',
  AFTERNOON: 'Buổi chiều',
  ALL_DAY: 'Cả ngày',
};

export const ATTENDANCE_STATUS_LABELS: Record<string, string> = {
  PRESENT: 'Có mặt',
  EXCUSED_ABSENCE: 'Vắng có phép',
  UNEXCUSED_ABSENCE: 'Vắng không phép',
  LATE: 'Đi trễ',
  UNRECORDED: 'Chưa ghi nhận',
};

export function formatActivationStatus(status?: string | null): string {
  if (!status) return '—';
  return ACTIVATION_STATUS_LABELS[status.toUpperCase()] ?? status;
}

export function formatRelationship(rel?: string | null): string {
  if (!rel) return '—';
  return RELATIONSHIP_LABELS[rel.toUpperCase()] ?? rel;
}

export function formatLinkStatus(status?: string | null): string {
  if (!status) return '—';
  return LINK_STATUS_LABELS[status.toUpperCase()] ?? status;
}

export function formatLinkSource(source?: string | null): string {
  if (!source) return '—';
  return LINK_SOURCE_LABELS[source.toUpperCase()] ?? source;
}

export function formatGender(gender?: string | null): string {
  if (!gender) return '—';
  return GENDER_LABELS[gender.toUpperCase()] ?? gender;
}

export function formatTt22LevelLabel(level?: string | null): string {
  if (!level) return 'Chưa xếp loại';
  return TT22_LEVEL_LABELS[level.toUpperCase()] ?? level;
}

export function formatDateVn(iso?: string | null): string {
  if (!iso) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

export function formatDateTimeVn(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatCurrencyVnd(amount?: number | null): string {
  if (amount == null || !Number.isFinite(amount)) return '0 đ';
  return `${Math.round(amount).toLocaleString('vi-VN')} đ`;
}

export function todayIsoVietnam(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function normalizeVietnamPhoneInput(raw: string): string {
  const cleaned = raw.replace(/[\s.-]/g, '');
  if (cleaned.startsWith('+84') && cleaned.length === 12) {
    return `0${cleaned.slice(3)}`;
  }
  if (cleaned.startsWith('84') && cleaned.length === 11) {
    return `0${cleaned.slice(2)}`;
  }
  return cleaned;
}

export function isValidVietnamPhone(raw: string): boolean {
  return /^0\d{9}$/.test(normalizeVietnamPhoneInput(raw));
}
