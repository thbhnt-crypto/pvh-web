import type { Notice } from '@/api/reporting';

/**
 * 6 nhóm sự kiện thông báo phụ huynh tự động & thông báo chung (KH5 mục 1 #6, TBPH-01..04).
 */
export type NotificationEventType =
  | 'GRADES_PUBLISHED'
  | 'STUDENT_ABSENT'
  | 'LIBRARY_OVERDUE'
  | 'FEE_DUE'
  | 'HEALTH_VISIT'
  | 'GENERAL_ANNOUNCEMENT';

/**
 * 4 kênh gửi thông báo đa kênh (trong hệ thống, Email Mailpit, SMS giả lập, Zalo OA giả lập).
 */
export type NotificationChannel =
  | 'IN_APP'
  | 'EMAIL'
  | 'SMS_SIMULATED'
  | 'ZALO_SIMULATED';

/**
 * Trạng thái xử lý trên hàng đợi & nhật ký gửi đa kênh.
 */
export type DeliveryStatus =
  | 'QUEUED'
  | 'SENT'
  | 'READ'
  | 'FAILED'
  | 'DEDUPED'
  | 'SKIPPED_PREFERENCE';

/**
 * Thông báo trong hộp thư cá nhân (tương thích ngược 100% với `Notice` hiện hữu).
 */
export interface InboxNotificationItem extends Notice {
  eventType?: NotificationEventType | string | null;
  studentId?: number | null;
  studentName?: string | null;
  className?: string | null;
  channelsSent?: Array<NotificationChannel | string>;
  priority?: 'NORMAL' | 'HIGH' | 'URGENT' | string | null;
}

/**
 * Cấu hình bật/tắt kênh nhận cho từng loại sự kiện của Phụ huynh.
 */
export interface EventChannelPreferenceItem {
  eventType: NotificationEventType;
  inAppEnabled: boolean;
  emailEnabled: boolean;
  smsSimulatedEnabled: boolean;
  zaloSimulatedEnabled: boolean;
}

/**
 * Hồ sơ cấu hình kênh nhận thông báo của Phụ huynh (`GET /notifications/preferences`).
 */
export interface NotificationPreferenceDto {
  userId?: number;
  emailAddress?: string | null;
  simulatedPhone?: string | null;
  simulatedZaloId?: string | null;
  linkedStudentNames?: string[];
  emailMasterEnabled: boolean;
  smsSimulatedMasterEnabled: boolean;
  zaloSimulatedMasterEnabled: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
  preferences: EventChannelPreferenceItem[];
  updatedAt?: string | null;
  version?: number;
}

/**
 * Dữ liệu cập nhật cấu hình kênh nhận của Phụ huynh (`PUT /notifications/preferences`).
 */
export interface UpdateNotificationPreferencePayload {
  emailMasterEnabled: boolean;
  smsSimulatedMasterEnabled: boolean;
  zaloSimulatedMasterEnabled: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string | null;
  quietHoursEnd: string | null;
  simulatedPhone?: string | null;
  simulatedZaloId?: string | null;
  preferences: EventChannelPreferenceItem[];
  version?: number;
}

/**
 * Bản ghi hàng đợi & nhật ký gửi thông báo đa kênh (`GET /notifications/deliveries`).
 */
export interface MultiChannelDeliveryLogDto {
  id: number;
  notificationId?: number | null;
  eventType: NotificationEventType | string;
  recipientUserId?: number | null;
  recipientName: string;
  recipientContact?: string | null;
  studentName?: string | null;
  className?: string | null;
  channel: NotificationChannel | string;
  status: DeliveryStatus | string;
  title: string;
  summary: string;
  dedupeKey?: string | null;
  errorMessage?: string | null;
  queuedAt?: string | null;
  sentAt?: string | null;
  readAt?: string | null;
}

export interface DeliveryLogFilterParams {
  page?: number;
  size?: number;
  channel?: NotificationChannel | string;
  status?: DeliveryStatus | string;
  eventType?: NotificationEventType | string;
  classId?: number;
  q?: string;
  mine?: boolean;
}

/**
 * Thống kê gửi & đọc theo từng kênh.
 */
export interface ChannelDeliveryStatItem {
  channel: NotificationChannel | string;
  totalCount: number;
  queuedCount: number;
  sentCount: number;
  readCount: number;
  failedCount: number;
  dedupedCount: number;
  sentRate: number;
  readRate: number;
}

/**
 * Thống kê gửi & đọc theo từng loại sự kiện.
 */
export interface EventDeliveryStatItem {
  eventType: NotificationEventType | string;
  totalCount: number;
  sentCount: number;
  readCount: number;
  dedupedCount: number;
  readRate: number;
}

/**
 * Thống kê tỉ lệ phụ huynh đã đọc theo lớp học.
 */
export interface ClassReadStatItem {
  classId: number;
  className: string;
  gradeLevel?: number | null;
  guardianCount: number;
  totalNotifications: number;
  sentCount: number;
  readCount: number;
  readRate: number;
}

/**
 * Tổng hợp thống kê thông báo đa kênh (`GET /notifications/stats`).
 */
export interface NotificationStatsDto {
  academicYearId?: number | null;
  academicYearName?: string | null;
  totalGenerated: number;
  totalDeliveries: number;
  totalSent: number;
  totalRead: number;
  totalQueued: number;
  totalFailed: number;
  totalDeduped: number;
  overallSentRate: number;
  overallReadRate: number;
  byChannel: ChannelDeliveryStatItem[];
  byEvent: EventDeliveryStatItem[];
  byClass: ClassReadStatItem[];
}

export interface NotificationStatsFilterParams {
  academicYearId?: number;
  classId?: number;
  from?: string;
  to?: string;
}

/**
 * Biểu mẫu GVCN / Giáo vụ / Văn phòng / BGH gửi thông báo lớp hoặc toàn trường cho Phụ huynh.
 */
export interface SendClassAnnouncementPayload {
  classId?: number | null;
  schoolWide?: boolean;
  eventType: NotificationEventType;
  title: string;
  body: string;
  channels: NotificationChannel[];
  respectQuietHours?: boolean;
}

export interface SendClassAnnouncementResult {
  announcementId?: number | null;
  recipientCount: number;
  queuedCount: number;
  sentCount: number;
  dedupedCount: number;
  message?: string;
}

export interface NotificationClassOption {
  id: number;
  name: string;
  gradeLevel?: number | null;
}
