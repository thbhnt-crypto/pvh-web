import type {
  DeliveryStatus,
  InboxNotificationItem,
  NotificationChannel,
  NotificationEventType,
} from './types';

/**
 * Ghi chú minh bạch bắt buộc hiển thị trên giao diện đối với kênh SMS & Zalo OA giả lập (KH5 mục 1 #6 & mục 2).
 */
export const SIMULATED_CHANNEL_DISCLAIMER =
  'Kênh SMS / Zalo OA đang chạy ở chế độ giả lập nội bộ có hàng đợi & nhật ký gửi đầy đủ (chưa đấu nối nhà mạng viễn thông thật).';

/**
 * Danh sách thứ tự chuẩn 6 loại sự kiện thông báo phụ huynh.
 */
export const NOTIFICATION_EVENT_ORDER: readonly NotificationEventType[] = [
  'GRADES_PUBLISHED',
  'STUDENT_ABSENT',
  'LIBRARY_OVERDUE',
  'FEE_DUE',
  'HEALTH_VISIT',
  'GENERAL_ANNOUNCEMENT',
] as const;

/**
 * Danh sách thứ tự chuẩn 4 kênh thông báo.
 */
export const NOTIFICATION_CHANNEL_ORDER: readonly NotificationChannel[] = [
  'IN_APP',
  'EMAIL',
  'SMS_SIMULATED',
  'ZALO_SIMULATED',
] as const;

/**
 * Nhãn tiếng Việt 100% cho các loại sự kiện thông báo tự động & thông báo chung.
 */
export const NOTIFICATION_EVENT_LABELS: Record<NotificationEventType, string> = {
  GRADES_PUBLISHED: 'Công bố điểm học tập',
  STUDENT_ABSENT: 'Điểm danh vắng học',
  LIBRARY_OVERDUE: 'Sách thư viện quá hạn',
  FEE_DUE: 'Khoản thu đến hạn',
  HEALTH_VISIT: 'Lượt đến phòng y tế',
  GENERAL_ANNOUNCEMENT: 'Thông báo chung nhà trường/lớp',
};

const EVENT_LABEL_ALIASES: Record<string, string> = {
  ...NOTIFICATION_EVENT_LABELS,
  GRADE_PUBLISHED: 'Công bố điểm học tập',
  GRADING: 'Công bố điểm học tập',
  SCORE_PUBLISHED: 'Công bố điểm học tập',
  ABSENCE_ALERT: 'Điểm danh vắng học',
  ATTENDANCE_ABSENT: 'Điểm danh vắng học',
  ATTENDANCE: 'Điểm danh vắng học',
  ABSENCE: 'Điểm danh vắng học',
  OVERDUE_LOAN: 'Sách thư viện quá hạn',
  LIBRARY: 'Sách thư viện quá hạn',
  TUITION_DUE: 'Khoản thu đến hạn',
  INVOICE_DUE: 'Khoản thu đến hạn',
  FINANCE: 'Khoản thu đến hạn',
  MEDICAL_VISIT: 'Lượt đến phòng y tế',
  HEALTH: 'Lượt đến phòng y tế',
  SCHOOL_NOTICE: 'Thông báo chung nhà trường/lớp',
  CLASS_ANNOUNCEMENT: 'Thông báo chung nhà trường/lớp',
  SCHOOL_ANNOUNCEMENT: 'Thông báo chung nhà trường/lớp',
  ANNOUNCEMENT: 'Thông báo chung nhà trường/lớp',
  SYSTEM: 'Thông báo chung nhà trường/lớp',
};

export const NOTIFICATION_EVENT_COLORS: Record<NotificationEventType, string> = {
  GRADES_PUBLISHED: 'blue',
  STUDENT_ABSENT: 'volcano',
  LIBRARY_OVERDUE: 'orange',
  FEE_DUE: 'gold',
  HEALTH_VISIT: 'magenta',
  GENERAL_ANNOUNCEMENT: 'geekblue',
};

export const NOTIFICATION_EVENT_DESCRIPTIONS: Record<NotificationEventType, string> = {
  GRADES_PUBLISHED: 'Tự động báo khi giáo viên/nhà trường công bố điểm kiểm tra hoặc tổng kết học kỳ của học sinh.',
  STUDENT_ABSENT: 'Tự động báo ngay khi học sinh vắng học có phép hoặc không phép trong buổi điểm danh.',
  LIBRARY_OVERDUE: 'Nhắc hạn trả sách giấy thư viện khi phiếu mượn sắp hết hạn hoặc quá hạn trả.',
  FEE_DUE: 'Nhắc các khoản thu năm học, BHYT học sinh hoặc phiếu thu đến hạn nộp (số liệu minh họa).',
  HEALTH_VISIT: 'Thông báo khi học sinh xuống phòng y tế kiểm tra sức khỏe, sơ cứu hoặc cần phụ huynh đón về.',
  GENERAL_ANNOUNCEMENT: 'Thông báo sinh hoạt lớp từ Giáo viên chủ nhiệm hoặc thông báo chung từ Ban Giám hiệu.',
};

/**
 * Nhãn tiếng Việt 100% cho các kênh gửi thông báo.
 */
export const NOTIFICATION_CHANNEL_LABELS: Record<NotificationChannel, string> = {
  IN_APP: 'Hộp thư trong hệ thống',
  EMAIL: 'Thư điện tử (Email / Mailpit)',
  SMS_SIMULATED: 'Tin nhắn SMS (Kênh giả lập có nhật ký)',
  ZALO_SIMULATED: 'Zalo OA Nhà trường (Kênh giả lập có nhật ký)',
};

export const NOTIFICATION_CHANNEL_SHORT_LABELS: Record<NotificationChannel, string> = {
  IN_APP: 'Trong hệ thống',
  EMAIL: 'Email (Mailpit)',
  SMS_SIMULATED: 'SMS giả lập',
  ZALO_SIMULATED: 'Zalo OA giả lập',
};

const CHANNEL_LABEL_ALIASES: Record<string, string> = {
  ...NOTIFICATION_CHANNEL_LABELS,
  WEB: 'Hộp thư trong hệ thống',
  PORTAL: 'Hộp thư trong hệ thống',
  MAIL: 'Thư điện tử (Email / Mailpit)',
  MAILPIT: 'Thư điện tử (Email / Mailpit)',
  SMS: 'Tin nhắn SMS (Kênh giả lập có nhật ký)',
  ZALO: 'Zalo OA Nhà trường (Kênh giả lập có nhật ký)',
  ZALO_OA: 'Zalo OA Nhà trường (Kênh giả lập có nhật ký)',
};

export const NOTIFICATION_CHANNEL_COLORS: Record<NotificationChannel, string> = {
  IN_APP: 'blue',
  EMAIL: 'cyan',
  SMS_SIMULATED: 'purple',
  ZALO_SIMULATED: 'geekblue',
};

/**
 * Nhãn tiếng Việt 100% cho trạng thái gửi trên hàng đợi & nhật ký đa kênh.
 */
export const DELIVERY_STATUS_LABELS: Record<DeliveryStatus, string> = {
  QUEUED: 'Đang xếp hàng',
  SENT: 'Đã gửi thành công',
  READ: 'Đã đọc',
  FAILED: 'Lỗi gửi',
  DEDUPED: 'Chống gửi trùng',
  SKIPPED_PREFERENCE: 'Phụ huynh tắt kênh / Giờ yên tĩnh',
};

const STATUS_LABEL_ALIASES: Record<string, string> = {
  ...DELIVERY_STATUS_LABELS,
  PENDING: 'Đang xếp hàng',
  PROCESSING: 'Đang xếp hàng',
  DELIVERED: 'Đã gửi thành công',
  DELIVERED_SIMULATED: 'Đã ghi nhật ký giả lập',
  SUCCESS: 'Đã gửi thành công',
  SEEN: 'Đã đọc',
  ERROR: 'Lỗi gửi',
  REJECTED: 'Lỗi gửi',
  DUPLICATE: 'Chống gửi trùng',
  SKIPPED_DUPLICATE: 'Chống gửi trùng',
  DUPLICATE_SUPPRESSED: 'Chống gửi trùng',
  SKIPPED_OPT_OUT: 'Bỏ qua theo tùy chọn phụ huynh',
  OPTED_OUT: 'Phụ huynh tắt kênh / Giờ yên tĩnh',
  QUIET_HOURS: 'Tạm hoãn theo khung giờ yên tĩnh',
};

export const DELIVERY_STATUS_COLORS: Record<string, string> = {
  QUEUED: 'gold',
  PENDING: 'gold',
  SENT: 'green',
  DELIVERED: 'green',
  DELIVERED_SIMULATED: 'purple',
  SUCCESS: 'green',
  READ: 'blue',
  SEEN: 'blue',
  FAILED: 'red',
  ERROR: 'red',
  DEDUPED: 'purple',
  DUPLICATE: 'purple',
  SKIPPED_DUPLICATE: 'purple',
  SKIPPED_PREFERENCE: 'default',
  SKIPPED_OPT_OUT: 'default',
  OPTED_OUT: 'default',
  QUIET_HOURS: 'orange',
};

/**
 * Chuẩn hóa mã sự kiện sang khóa chuẩn nếu khớp alias.
 */
export function normalizeEventType(raw?: string | null): NotificationEventType | undefined {
  if (!raw) return undefined;
  const upper = raw.trim().toUpperCase();
  if (upper in NOTIFICATION_EVENT_LABELS) {
    return upper as NotificationEventType;
  }
  if (upper === 'GRADE_PUBLISHED' || upper === 'GRADING' || upper === 'SCORE_PUBLISHED') {
    return 'GRADES_PUBLISHED';
  }
  if (
    upper === 'ABSENCE_ALERT' ||
    upper === 'ATTENDANCE_ABSENT' ||
    upper === 'ATTENDANCE' ||
    upper === 'ABSENCE'
  ) {
    return 'STUDENT_ABSENT';
  }
  if (upper === 'OVERDUE_LOAN' || upper === 'LIBRARY') {
    return 'LIBRARY_OVERDUE';
  }
  if (upper === 'TUITION_DUE' || upper === 'INVOICE_DUE' || upper === 'FINANCE') {
    return 'FEE_DUE';
  }
  if (upper === 'MEDICAL_VISIT' || upper === 'HEALTH') {
    return 'HEALTH_VISIT';
  }
  if (
    upper === 'CLASS_ANNOUNCEMENT' ||
    upper === 'SCHOOL_ANNOUNCEMENT' ||
    upper === 'ANNOUNCEMENT' ||
    upper === 'SYSTEM'
  ) {
    return 'GENERAL_ANNOUNCEMENT';
  }
  return undefined;
}

/**
 * Suy luận loại sự kiện từ nội dung/đường dẫn đích cho thông báo cũ chưa gắn trường `eventType`.
 */
export function inferEventTypeFromNotice(
  notice: Pick<InboxNotificationItem, 'eventType' | 'title' | 'body' | 'targetPath'>
): NotificationEventType {
  const direct = normalizeEventType(notice.eventType);
  if (direct) return direct;

  const path = (notice.targetPath ?? '').toLowerCase();
  const text = `${notice.title ?? ''} ${notice.body ?? ''}`.toLowerCase();

  if (path.includes('so-diem') || path.includes('hoc-ba') || /công bố điểm|điểm kiểm tra|bảng điểm|học bạ/.test(text)) {
    return 'GRADES_PUBLISHED';
  }
  if (path.includes('diem-danh') || /vắng học|nghỉ học|điểm danh|chuyên cần/.test(text)) {
    return 'STUDENT_ABSENT';
  }
  if (path.includes('thu-vien') || /quá hạn|trả sách|mượn sách|thư viện/.test(text)) {
    return 'LIBRARY_OVERDUE';
  }
  if (path.includes('khoan-thu') || /khoản thu|học phí|đến hạn nộp|phiếu thu|bhyt/.test(text)) {
    return 'FEE_DUE';
  }
  if (path.includes('y-te') || /phòng y tế|sức khỏe|sơ cứu|khám/.test(text)) {
    return 'HEALTH_VISIT';
  }
  return 'GENERAL_ANNOUNCEMENT';
}

/**
 * Trả về nhãn tiếng Việt cho loại sự kiện — tuyệt đối không để lọt mã UPPER_SNAKE_CASE ra giao diện.
 */
export function getEventTypeLabel(raw?: string | null): string {
  if (!raw) return NOTIFICATION_EVENT_LABELS.GENERAL_ANNOUNCEMENT;
  const upper = raw.trim().toUpperCase();
  if (EVENT_LABEL_ALIASES[upper]) {
    return EVENT_LABEL_ALIASES[upper];
  }
  return 'Thông báo hệ thống nhà trường';
}

export function getEventTypeColor(raw?: string | null): string {
  const normalized = normalizeEventType(raw);
  return normalized ? NOTIFICATION_EVENT_COLORS[normalized] : 'geekblue';
}

/**
 * Chuẩn hóa mã kênh gửi sang 1 trong 4 kênh chuẩn.
 */
export function normalizeChannel(raw?: string | null): NotificationChannel {
  const upper = (raw ?? '').trim().toUpperCase();
  if (upper === 'EMAIL' || upper === 'MAIL' || upper === 'MAILPIT') return 'EMAIL';
  if (upper === 'SMS_SIMULATED' || upper === 'SMS') return 'SMS_SIMULATED';
  if (upper === 'ZALO_SIMULATED' || upper === 'ZALO' || upper === 'ZALO_OA') return 'ZALO_SIMULATED';
  return 'IN_APP';
}

/**
 * Trả về nhãn tiếng Việt cho kênh gửi — tuyệt đối không để lọt `IN_APP`, `SMS_SIMULATED`, `ZALO_SIMULATED`.
 */
export function getChannelLabel(raw?: string | null, short = false): string {
  if (!raw) return short ? NOTIFICATION_CHANNEL_SHORT_LABELS.IN_APP : NOTIFICATION_CHANNEL_LABELS.IN_APP;
  const upper = raw.trim().toUpperCase();
  if (short) {
    const ch = normalizeChannel(upper);
    return NOTIFICATION_CHANNEL_SHORT_LABELS[ch];
  }
  return CHANNEL_LABEL_ALIASES[upper] ?? 'Kênh thông báo nội bộ';
}

export function getChannelColor(raw?: string | null): string {
  return NOTIFICATION_CHANNEL_COLORS[normalizeChannel(raw)];
}

/**
 * Trả về nhãn tiếng Việt cho trạng thái gửi — tuyệt đối không để lọt `QUEUED`, `SENT`, `DEDUPED`...
 */
export function getDeliveryStatusLabel(raw?: string | null): string {
  if (!raw) return DELIVERY_STATUS_LABELS.QUEUED;
  const upper = raw.trim().toUpperCase();
  return STATUS_LABEL_ALIASES[upper] ?? 'Đang xử lý';
}

export function getDeliveryStatusColor(raw?: string | null): string {
  if (!raw) return 'default';
  const upper = raw.trim().toUpperCase();
  return DELIVERY_STATUS_COLORS[upper] ?? 'default';
}

/**
 * Định dạng thời gian tiếng Việt an toàn, thuần khiết (không gọi Date.now()).
 */
export function formatNotificationTime(iso?: string | null): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleString('vi-VN');
}

export const EVENT_TYPE_FILTER_OPTIONS = [
  { value: 'ALL', label: 'Tất cả loại sự kiện' },
  ...NOTIFICATION_EVENT_ORDER.map((code) => ({
    value: code,
    label: NOTIFICATION_EVENT_LABELS[code],
  })),
];

export const CHANNEL_FILTER_OPTIONS = [
  { value: 'ALL', label: 'Tất cả kênh gửi' },
  ...NOTIFICATION_CHANNEL_ORDER.map((code) => ({
    value: code,
    label: NOTIFICATION_CHANNEL_LABELS[code],
  })),
];

export const DELIVERY_STATUS_FILTER_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'ALL', label: 'Tất cả trạng thái gửi' },
  { value: 'QUEUED', label: DELIVERY_STATUS_LABELS.QUEUED },
  { value: 'SENT', label: DELIVERY_STATUS_LABELS.SENT },
  { value: 'READ', label: DELIVERY_STATUS_LABELS.READ },
  { value: 'FAILED', label: DELIVERY_STATUS_LABELS.FAILED },
  { value: 'DEDUPED', label: DELIVERY_STATUS_LABELS.DEDUPED },
  { value: 'SKIPPED_PREFERENCE', label: DELIVERY_STATUS_LABELS.SKIPPED_PREFERENCE },
];
