import { ApiError } from '@/types/api';
import type { BmiCategoryCode } from './types';

/**
 * Chuỗi cảnh báo kiểm toán bắt buộc khi truy cập dữ liệu sức khỏe nhạy cảm (YT-01).
 */
export const SENSITIVE_HEALTH_AUDIT_BANNER =
  'Dữ liệu sức khỏe nhạy cảm — mọi lượt truy cập bệnh án chi tiết đều được ghi nhật ký kiểm toán';

export const BHYT_SIMULATION_DISCLAIMER =
  'Số thẻ BHYT trên hệ thống là dữ liệu mô phỏng phục vụ quản lý y tế trường học, không kết nối cổng giám định BHXH.';

export const HOMEROOM_SCOPE_NOTICE =
  'Chế độ cảnh báo an toàn cho GVCN: chỉ hiển thị dị ứng, lưu ý chăm sóc đặc biệt do cán bộ y tế chọn lọc và liên hệ khẩn cấp; ẩn toàn bộ chẩn đoán bệnh mãn tính, khám định kỳ và lượt điều trị.';

export const BMI_CATEGORY_LABELS: Record<string, string> = {
  UNDERWEIGHT: 'Gầy',
  THIN: 'Gầy',
  MALNOURISHED: 'Gầy',
  GAY: 'Gầy',
  THIEU_CAN: 'Gầy',
  SUY_DINH_DUONG: 'Gầy',
  NORMAL: 'Bình thường',
  HEALTHY: 'Bình thường',
  BINH_THUONG: 'Bình thường',
  OVERWEIGHT: 'Thừa cân',
  THUA_CAN: 'Thừa cân',
  OBESE: 'Béo phì',
  OBESITY: 'Béo phì',
  BEO_PHI: 'Béo phì',
};

export const BMI_CATEGORY_COLORS: Record<string, string> = {
  UNDERWEIGHT: 'gold',
  GAY: 'gold',
  THIEU_CAN: 'gold',
  NORMAL: 'success',
  BINH_THUONG: 'success',
  OVERWEIGHT: 'orange',
  THUA_CAN: 'orange',
  OBESE: 'error',
  BEO_PHI: 'error',
};

export const VISION_CATEGORY_LABELS: Record<string, string> = {
  NORMAL: 'Bình thường',
  BINH_THUONG: 'Bình thường',
  MILD_MYOPIA: 'Cận thị nhẹ',
  CAN_THI_NHE: 'Cận thị nhẹ',
  MYOPIA_MILD: 'Cận thị nhẹ',
  MODERATE_MYOPIA: 'Cận thị trung bình',
  CAN_THI_TRUNG_BINH: 'Cận thị trung bình',
  MYOPIA_MODERATE: 'Cận thị trung bình',
  MYOPIA: 'Cận thị trung bình',
  CAN_THI: 'Cận thị trung bình',
  SEVERE_MYOPIA: 'Cận thị nặng',
  HIGH_MYOPIA: 'Cận thị nặng',
  CAN_THI_NANG: 'Cận thị nặng',
  MYOPIA_SEVERE: 'Cận thị nặng',
  ASTIGMATISM: 'Loạn thị',
  LOAN_THI: 'Loạn thị',
  HYPEROPIA: 'Viễn thị',
  VIEN_THI: 'Viễn thị',
  REFRACTIVE_ERROR: 'Tật khúc xạ phối hợp',
  TAT_KHUC_XA: 'Tật khúc xạ phối hợp',
};

export const VISION_CATEGORY_COLORS: Record<string, string> = {
  NORMAL: 'success',
  BINH_THUONG: 'success',
  MILD_MYOPIA: 'processing',
  CAN_THI_NHE: 'processing',
  MODERATE_MYOPIA: 'warning',
  CAN_THI_TRUNG_BINH: 'warning',
  MYOPIA: 'warning',
  SEVERE_MYOPIA: 'error',
  CAN_THI_NANG: 'error',
  ASTIGMATISM: 'purple',
  LOAN_THI: 'purple',
  HYPEROPIA: 'cyan',
  REFRACTIVE_ERROR: 'volcano',
};

export const BHYT_STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Còn hạn sử dụng',
  VALID: 'Còn hạn sử dụng',
  CON_HAN: 'Còn hạn sử dụng',
  EXPIRING_SOON: 'Sắp hết hạn',
  EXPIRING: 'Sắp hết hạn',
  SAP_HET_HAN: 'Sắp hết hạn',
  EXPIRED: 'Đã hết hạn',
  HET_HAN: 'Đã hết hạn',
  MISSING: 'Chưa cập nhật thẻ',
  CHUA_CO: 'Chưa cập nhật thẻ',
  UNREGISTERED: 'Chưa tham gia',
  CHUA_THAM_GIA: 'Chưa tham gia',
};

export const BHYT_STATUS_COLORS: Record<string, string> = {
  ACTIVE: 'success',
  VALID: 'success',
  CON_HAN: 'success',
  EXPIRING_SOON: 'warning',
  EXPIRING: 'warning',
  SAP_HET_HAN: 'warning',
  EXPIRED: 'error',
  HET_HAN: 'error',
  MISSING: 'default',
  UNREGISTERED: 'volcano',
};

export const CLINIC_DISPOSITION_LABELS: Record<string, string> = {
  TREATED: 'Đã xử trí — trở lại lớp',
  RETURN_TO_CLASS: 'Đã xử trí — trở lại lớp',
  BACK_TO_CLASS: 'Đã xử trí — trở lại lớp',
  RETURNED: 'Đã xử trí — trở lại lớp',
  TRO_LAI_LOP: 'Đã xử trí — trở lại lớp',
  MONITORING: 'Nghỉ theo dõi tại phòng y tế',
  REST_AT_CLINIC: 'Nghỉ theo dõi tại phòng y tế',
  STAY_AT_CLINIC: 'Nghỉ theo dõi tại phòng y tế',
  STAY_IN_CLINIC: 'Nghỉ theo dõi tại phòng y tế',
  NGHI_TAI_PHONG_Y_TE: 'Nghỉ theo dõi tại phòng y tế',
  SENT_HOME: 'Cho về nhà có người đón',
  GO_HOME: 'Cho về nhà có người đón',
  SENT_HOME_WITH_GUARDIAN: 'Cho về nhà có người đón',
  CHO_VE: 'Cho về nhà có người đón',
  REFERRED: 'Chuyển cơ sở y tế',
  TRANSFERRED_HOSPITAL: 'Chuyển cơ sở y tế',
  HOSPITAL_TRANSFER: 'Chuyển cơ sở y tế',
  CHUYEN_VIEN: 'Chuyển cơ sở y tế',
};

export const CLINIC_DISPOSITION_COLORS: Record<string, string> = {
  TREATED: 'success',
  RETURN_TO_CLASS: 'success',
  BACK_TO_CLASS: 'success',
  TRO_LAI_LOP: 'success',
  MONITORING: 'processing',
  REST_AT_CLINIC: 'processing',
  STAY_AT_CLINIC: 'processing',
  NGHI_TAI_PHONG_Y_TE: 'processing',
  SENT_HOME: 'warning',
  GO_HOME: 'warning',
  CHO_VE: 'warning',
  REFERRED: 'error',
  TRANSFERRED_HOSPITAL: 'error',
  HOSPITAL_TRANSFER: 'error',
};

export const GUARDIAN_NOTIFY_STATUS_LABELS: Record<string, string> = {
  NOT_REQUIRED: 'Chưa cần báo phụ huynh',
  NONE: 'Chưa cần báo phụ huynh',
  PENDING: 'Chờ liên hệ phụ huynh',
  NOTIFIED: 'Đã báo phụ huynh',
  SENT: 'Đã báo phụ huynh',
  DA_BAO: 'Đã báo phụ huynh',
  CONFIRMED: 'Phụ huynh đã xác nhận đón',
  DA_XAC_NHAN: 'Phụ huynh đã xác nhận đón',
};

export const GUARDIAN_NOTIFY_STATUS_COLORS: Record<string, string> = {
  NOT_REQUIRED: 'default',
  NONE: 'default',
  PENDING: 'gold',
  NOTIFIED: 'success',
  SENT: 'success',
  CONFIRMED: 'cyan',
};

export const CHECKUP_CAMPAIGN_STATUS_LABELS: Record<string, string> = {
  PLANNED: 'Đã lên kế hoạch',
  DRAFT: 'Đã lên kế hoạch',
  SCHEDULED: 'Đã lên kế hoạch',
  IN_PROGRESS: 'Đang tổ chức khám',
  OPEN: 'Đang tổ chức khám',
  ACTIVE: 'Đang tổ chức khám',
  COMPLETED: 'Đã hoàn thành',
  CLOSED: 'Đã hoàn thành',
  DONE: 'Đã hoàn thành',
};

export const CHECKUP_CAMPAIGN_STATUS_COLORS: Record<string, string> = {
  PLANNED: 'default',
  DRAFT: 'default',
  SCHEDULED: 'blue',
  IN_PROGRESS: 'processing',
  OPEN: 'processing',
  ACTIVE: 'processing',
  COMPLETED: 'success',
  CLOSED: 'success',
  DONE: 'success',
};

export const HEALTH_CLASSIFICATION_LABELS: Record<string, string> = {
  TYPE_1: 'Loại I (Rất tốt)',
  LOAI_1: 'Loại I (Rất tốt)',
  I: 'Loại I (Rất tốt)',
  TYPE_2: 'Loại II (Khá)',
  LOAI_2: 'Loại II (Khá)',
  II: 'Loại II (Khá)',
  TYPE_3: 'Loại III (Trung bình)',
  LOAI_3: 'Loại III (Trung bình)',
  III: 'Loại III (Trung bình)',
  TYPE_4: 'Loại IV (Yếu)',
  LOAI_4: 'Loại IV (Yếu)',
  IV: 'Loại IV (Yếu)',
  TYPE_5: 'Loại V (Cần theo dõi đặc biệt)',
  LOAI_5: 'Loại V (Cần theo dõi đặc biệt)',
  V: 'Loại V (Cần theo dõi đặc biệt)',
};

export const BLOOD_TYPE_LABELS: Record<string, string> = {
  A: 'Nhóm máu A',
  'A+': 'Nhóm máu A (Rh+)',
  'A-': 'Nhóm máu A (Rh-)',
  B: 'Nhóm máu B',
  'B+': 'Nhóm máu B (Rh+)',
  'B-': 'Nhóm máu B (Rh-)',
  AB: 'Nhóm máu AB',
  'AB+': 'Nhóm máu AB (Rh+)',
  'AB-': 'Nhóm máu AB (Rh-)',
  O: 'Nhóm máu O',
  'O+': 'Nhóm máu O (Rh+)',
  'O-': 'Nhóm máu O (Rh-)',
  UNKNOWN: 'Chưa xác định',
  CHUA_RO: 'Chưa xác định',
};

export const HEALTH_GENDER_LABELS: Record<string, string> = {
  MALE: 'Nam',
  NAM: 'Nam',
  M: 'Nam',
  FEMALE: 'Nữ',
  NU: 'Nữ',
  F: 'Nữ',
  OTHER: 'Khác',
  KHAC: 'Khác',
};

function isRawEnglishCode(value: string): boolean {
  return /^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/.test(value.trim());
}

function lookupVietnameseLabel(
  map: Record<string, string>,
  code: string | null | undefined,
  fallback = 'Chưa cập nhật'
): string {
  if (!code || !code.trim()) return fallback;
  const trimmed = code.trim();
  const upper = trimmed.toUpperCase();
  if (map[upper]) return map[upper];
  if (map[trimmed]) return map[trimmed];
  if (isRawEnglishCode(trimmed)) return fallback;
  return trimmed;
}

export function getBmiCategoryLabel(code: string | null | undefined): string {
  return lookupVietnameseLabel(BMI_CATEGORY_LABELS, code, 'Chưa phân loại');
}

export function getBmiCategoryColor(code: string | null | undefined): string {
  if (!code) return 'default';
  return BMI_CATEGORY_COLORS[code.trim().toUpperCase()] ?? 'default';
}

export function getVisionCategoryLabel(code: string | null | undefined): string {
  return lookupVietnameseLabel(VISION_CATEGORY_LABELS, code, 'Chưa khám thị lực');
}

export function getVisionCategoryColor(code: string | null | undefined): string {
  if (!code) return 'default';
  return VISION_CATEGORY_COLORS[code.trim().toUpperCase()] ?? 'default';
}

export function getBhytStatusLabel(code: string | null | undefined): string {
  return lookupVietnameseLabel(BHYT_STATUS_LABELS, code, 'Chưa cập nhật thẻ');
}

export function getBhytStatusColor(code: string | null | undefined): string {
  if (!code) return 'default';
  return BHYT_STATUS_COLORS[code.trim().toUpperCase()] ?? 'default';
}

export function getClinicDispositionLabel(code: string | null | undefined): string {
  return lookupVietnameseLabel(CLINIC_DISPOSITION_LABELS, code, 'Đang theo dõi');
}

export function getClinicDispositionColor(code: string | null | undefined): string {
  if (!code) return 'default';
  return CLINIC_DISPOSITION_COLORS[code.trim().toUpperCase()] ?? 'default';
}

export function getGuardianNotifyLabel(
  status: string | null | undefined,
  notified?: boolean
): string {
  if (status && status.trim()) {
    const mapped = GUARDIAN_NOTIFY_STATUS_LABELS[status.trim().toUpperCase()];
    if (mapped) return mapped;
    if (!isRawEnglishCode(status)) return status.trim();
  }
  return notified ? 'Đã báo phụ huynh' : 'Chưa báo phụ huynh';
}

export function getGuardianNotifyColor(
  status: string | null | undefined,
  notified?: boolean
): string {
  if (status && status.trim()) {
    const mapped = GUARDIAN_NOTIFY_STATUS_COLORS[status.trim().toUpperCase()];
    if (mapped) return mapped;
  }
  return notified ? 'success' : 'default';
}

export function getCheckupStatusLabel(code: string | null | undefined): string {
  return lookupVietnameseLabel(CHECKUP_CAMPAIGN_STATUS_LABELS, code, 'Đang triển khai');
}

export function getCheckupStatusColor(code: string | null | undefined): string {
  if (!code) return 'default';
  return CHECKUP_CAMPAIGN_STATUS_COLORS[code.trim().toUpperCase()] ?? 'default';
}

export function getHealthClassificationLabel(code: string | null | undefined): string {
  return lookupVietnameseLabel(HEALTH_CLASSIFICATION_LABELS, code, 'Chưa phân loại');
}

export function getBloodTypeLabel(code: string | null | undefined): string {
  return lookupVietnameseLabel(BLOOD_TYPE_LABELS, code, 'Chưa xác định');
}

export function getHealthGenderLabel(code: string | null | undefined): string {
  return lookupVietnameseLabel(HEALTH_GENDER_LABELS, code, '—');
}

/**
 * Tính chỉ số BMI từ chiều cao (cm) và cân nặng (kg), làm tròn 1 chữ số thập phân.
 */
export function computeBmiValue(
  heightCm: number | null | undefined,
  weightKg: number | null | undefined
): number | null {
  if (
    typeof heightCm !== 'number' ||
    typeof weightKg !== 'number' ||
    !Number.isFinite(heightCm) ||
    !Number.isFinite(weightKg) ||
    heightCm <= 50 ||
    weightKg <= 10
  ) {
    return null;
  }
  const meters = heightCm / 100;
  return Math.round((weightKg / (meters * meters)) * 10) / 10;
}

/**
 * Phân loại BMI tham khảo lứa tuổi học sinh THPT khi máy chủ chưa trả sẵn mã phân loại.
 */
export function classifyBmiCode(bmi: number | null | undefined): BmiCategoryCode | null {
  if (typeof bmi !== 'number' || !Number.isFinite(bmi) || bmi <= 0) return null;
  if (bmi < 18.5) return 'UNDERWEIGHT';
  if (bmi < 23) return 'NORMAL';
  if (bmi < 25) return 'OVERWEIGHT';
  return 'OBESE';
}

/**
 * Định dạng chuỗi ngày ISO YYYY-MM-DD sang DD/MM/YYYY thuần chuỗi (không gọi Date.now / new Date).
 */
export function formatHealthDate(value: string | null | undefined): string {
  if (!value || !value.trim()) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!match) return value.trim();
  return `${match[3]}/${match[2]}/${match[1]}`;
}

/**
 * Định dạng chuỗi ngày giờ ISO YYYY-MM-DDTHH:mm[:ss] sang HH:mm — DD/MM/YYYY thuần chuỗi.
 */
export function formatHealthDateTime(value: string | null | undefined): string {
  if (!value || !value.trim()) return '—';
  const trimmed = value.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})/.exec(trimmed);
  if (!match) return formatHealthDate(trimmed);
  return `${match[4]}:${match[5]} — ${match[3]}/${match[2]}/${match[1]}`;
}

/**
 * Định dạng nhãn tháng YYYY-MM sang "Tháng MM/YYYY".
 */
export function formatHealthMonth(value: string | null | undefined): string {
  if (!value || !value.trim()) return '—';
  const match = /^(\d{4})-(\d{1,2})$/.exec(value.trim());
  if (!match) return value.trim();
  return `Tháng ${match[2].padStart(2, '0')}/${match[1]}`;
}

/**
 * Làm sạch thông báo lỗi từ API để tuyệt đối không lọt mã lỗi tiếng Anh thô (FORBIDDEN, NOT_FOUND...).
 */
export function formatSchoolHealthError(
  err: unknown,
  fallback = 'Không thể thực hiện thao tác trên phân hệ Y tế học đường. Vui lòng thử lại.'
): string {
  if (err instanceof ApiError) {
    if (err.status === 401) {
      return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để tiếp tục.';
    }
    if (err.status === 403) {
      const cleaned403 = stripRawUpperTokens(err.detail || err.message || '');
      if (cleaned403.length >= 10 && !/forbidden|access denied/i.test(cleaned403)) {
        return cleaned403;
      }
      return 'Tài khoản hiện tại không có quyền truy cập dữ liệu sức khỏe ngoài phạm vi được phân công.';
    }
    if (err.status === 404) {
      const cleaned404 = stripRawUpperTokens(err.detail || err.message || '');
      if (cleaned404.length >= 10 && !/not found/i.test(cleaned404)) {
        return cleaned404;
      }
      return 'Không tìm thấy hồ sơ sức khỏe hoặc lượt khám yêu cầu.';
    }
    const cleaned = stripRawUpperTokens(err.detail || err.message || '');
    if (cleaned.length >= 6) return cleaned;
    return fallback;
  }

  if (err instanceof Error) {
    const cleaned = stripRawUpperTokens(err.message);
    if (cleaned.length >= 6 && !/failed to fetch|networkerror/i.test(cleaned)) {
      return cleaned;
    }
    return 'Không thể kết nối đến máy chủ Y tế học đường. Vui lòng kiểm tra kết nối mạng.';
  }

  return fallback;
}

function stripRawUpperTokens(raw: string): string {
  return raw
    .replace(/\b(?:FORBIDDEN|UNAUTHORIZED|NOT_FOUND|BAD_REQUEST|ACCESS_DENIED|INTERNAL_SERVER_ERROR)\b/gi, '')
    .replace(/\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s:;-]+|[\s:;-]+$/g, '')
    .trim();
}
