import { authApi } from '@/api/auth';
import { apiClient } from '@/api/client';
import { noticeDestination } from '@/api/reporting';
import type { PaginatedData } from '@/types/api';
import {
  NOTIFICATION_CHANNEL_ORDER,
  NOTIFICATION_EVENT_ORDER,
  normalizeChannel,
  normalizeEventType,
} from './labels';
import type {
  ChannelDeliveryStatItem,
  ClassReadStatItem,
  DeliveryLogFilterParams,
  EventChannelPreferenceItem,
  EventDeliveryStatItem,
  InboxNotificationItem,
  MultiChannelDeliveryLogDto,
  NotificationClassOption,
  NotificationEventType,
  NotificationPreferenceDto,
  NotificationStatsDto,
  NotificationStatsFilterParams,
  SendClassAnnouncementPayload,
  SendClassAnnouncementResult,
  UpdateNotificationPreferencePayload,
} from './types';

/**
 * Toàn bộ đường dẫn REST khớp 100% `MultichannelNotificationController` (`/api/v1/notifications/*`, M9-API.md).
 * Tuyệt đối KHÔNG dùng dữ liệu giả fallback trong runtime thật.
 */
export const NOTIFICATION_ENDPOINTS = {
  INBOX: '/notifications',
  UNREAD_COUNT: '/notifications/unread-count',
  MARK_READ: (id: number) => `/notifications/${id}/read`,
  MARK_ALL_READ: '/notifications/read-all',
  PREFERENCES: '/notifications/preferences',
  DELIVERIES: '/notifications/deliveries',
  DELIVERY_READ: (id: number) => `/notifications/deliveries/${id}/read`,
  DISPATCH_EVENTS: '/notifications/dispatch-events',
  STATS: '/notifications/stats',
  ACADEMIC_YEARS: '/academic-years',
  CLASSES: '/classes',
} as const;

export { noticeDestination };

function isObj(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null;
}

function asNum(val: unknown, fallback = 0): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const parsed = Number(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function asStr(val: unknown, fallback = ''): string {
  return typeof val === 'string' ? val : fallback;
}

function asOptStr(val: unknown): string | null {
  return typeof val === 'string' && val.trim() !== '' ? val : null;
}

function asBool(val: unknown, fallback: boolean): boolean {
  if (typeof val === 'boolean') return val;
  return fallback;
}

function computeRate(numerator: number, denominator: number, explicit?: unknown): number {
  if (typeof explicit === 'number' && Number.isFinite(explicit)) {
    return Math.round(explicit * 10) / 10;
  }
  if (denominator <= 0) return 0;
  return Math.round((numerator / denominator) * 1000) / 10;
}

function toBackendEventType(ev?: string): string | undefined {
  if (!ev || ev === 'ALL') return undefined;
  switch (ev) {
    case 'GRADES_PUBLISHED':
      return 'GRADE_PUBLISHED';
    case 'STUDENT_ABSENT':
      return 'ABSENCE_ALERT';
    case 'HEALTH_VISIT':
      return 'MEDICAL_VISIT';
    case 'LIBRARY_OVERDUE':
      return 'LIBRARY_OVERDUE';
    case 'FEE_DUE':
      return 'FEE_DUE';
    default:
      return undefined;
  }
}

function normalizePreferenceItems(
  rawList: unknown,
  flatDefaults?: {
    emailEnabled: boolean;
    smsEnabled: boolean;
    zaloEnabled: boolean;
    notifyGrades: boolean;
    notifyAttendance: boolean;
    notifyLibrary: boolean;
    notifyFees: boolean;
    notifyHealth: boolean;
  }
): EventChannelPreferenceItem[] {
  const byEvent = new Map<NotificationEventType, EventChannelPreferenceItem>();

  if (Array.isArray(rawList) && rawList.length > 0) {
    for (const item of rawList) {
      if (!isObj(item)) continue;
      const ev = normalizeEventType(asStr(item.eventType ?? item.event_type ?? item.type));
      if (!ev) continue;
      const channelsArr = Array.isArray(item.channels)
        ? item.channels.map((c) => normalizeChannel(String(c)))
        : null;
      byEvent.set(ev, {
        eventType: ev,
        inAppEnabled: true,
        emailEnabled: channelsArr
          ? channelsArr.includes('EMAIL')
          : asBool(item.emailEnabled ?? item.email_enabled ?? item.email, true),
        smsSimulatedEnabled: channelsArr
          ? channelsArr.includes('SMS_SIMULATED')
          : asBool(
              item.smsSimulatedEnabled ??
                item.sms_simulated_enabled ??
                item.smsEnabled ??
                item.sms_enabled ??
                item.sms,
              false
            ),
        zaloSimulatedEnabled: channelsArr
          ? channelsArr.includes('ZALO_SIMULATED')
          : asBool(
              item.zaloSimulatedEnabled ??
                item.zalo_simulated_enabled ??
                item.zaloEnabled ??
                item.zalo_enabled ??
                item.zalo,
              true
            ),
      });
    }
  } else if (isObj(rawList) && Object.keys(rawList).length > 0) {
    for (const [key, val] of Object.entries(rawList)) {
      const ev = normalizeEventType(key);
      if (!ev || !isObj(val)) continue;
      byEvent.set(ev, {
        eventType: ev,
        inAppEnabled: true,
        emailEnabled: asBool(val.emailEnabled ?? val.email_enabled ?? val.email, true),
        smsSimulatedEnabled: asBool(
          val.smsSimulatedEnabled ?? val.sms_simulated_enabled ?? val.smsEnabled ?? val.sms,
          false
        ),
        zaloSimulatedEnabled: asBool(
          val.zaloSimulatedEnabled ?? val.zalo_simulated_enabled ?? val.zaloEnabled ?? val.zalo,
          true
        ),
      });
    }
  }

  const eventFlagMap: Record<NotificationEventType, boolean> = {
    GRADES_PUBLISHED: flatDefaults?.notifyGrades ?? true,
    STUDENT_ABSENT: flatDefaults?.notifyAttendance ?? true,
    LIBRARY_OVERDUE: flatDefaults?.notifyLibrary ?? true,
    FEE_DUE: flatDefaults?.notifyFees ?? true,
    HEALTH_VISIT: flatDefaults?.notifyHealth ?? true,
    GENERAL_ANNOUNCEMENT: true,
  };

  return NOTIFICATION_EVENT_ORDER.map(
    (ev) =>
      byEvent.get(ev) ?? {
        eventType: ev,
        inAppEnabled: true,
        emailEnabled: (flatDefaults?.emailEnabled ?? true) && eventFlagMap[ev],
        smsSimulatedEnabled: (flatDefaults?.smsEnabled ?? false) && eventFlagMap[ev],
        zaloSimulatedEnabled: (flatDefaults?.zaloEnabled ?? true) && eventFlagMap[ev],
      }
  );
}

function normalizePreferencesDto(raw: unknown): NotificationPreferenceDto {
  const obj = isObj(raw) ? raw : {};
  const emailMaster = asBool(
    obj.emailEnabled ?? obj.emailMasterEnabled ?? obj.email_enabled,
    true
  );
  const smsMaster = asBool(
    obj.smsEnabled ?? obj.smsSimulatedMasterEnabled ?? obj.sms_simulated_enabled,
    false
  );
  const zaloMaster = asBool(
    obj.zaloEnabled ?? obj.zaloSimulatedMasterEnabled ?? obj.zalo_simulated_enabled,
    true
  );
  const flatDefaults = {
    emailEnabled: emailMaster,
    smsEnabled: smsMaster,
    zaloEnabled: zaloMaster,
    notifyGrades: asBool(obj.notifyGrades, true),
    notifyAttendance: asBool(obj.notifyAttendance, true),
    notifyLibrary: asBool(obj.notifyLibrary, true),
    notifyFees: asBool(obj.notifyFees, true),
    notifyHealth: asBool(obj.notifyHealth, true),
  };

  const itemsSource = obj.preferences ?? obj.items ?? obj.eventPreferences ?? obj.events ?? null;
  const items = normalizePreferenceItems(itemsSource, flatDefaults);
  const quietStart = asOptStr(obj.quietHoursStart ?? obj.quiet_hours_start);
  const quietEnd = asOptStr(obj.quietHoursEnd ?? obj.quiet_hours_end);

  return {
    userId: typeof obj.userId === 'number' ? obj.userId : undefined,
    emailAddress: asOptStr(obj.emailAddress ?? obj.email),
    simulatedPhone: asOptStr(obj.phoneForSms ?? obj.simulatedPhone ?? obj.phoneNumber ?? obj.phone),
    simulatedZaloId: asOptStr(
      obj.zaloContact ?? obj.simulatedZaloId ?? obj.zaloId ?? obj.zaloOaFollowerId
    ),
    linkedStudentNames: Array.isArray(obj.linkedStudentNames)
      ? obj.linkedStudentNames.filter((s): s is string => typeof s === 'string')
      : undefined,
    emailMasterEnabled: emailMaster,
    smsSimulatedMasterEnabled: smsMaster,
    zaloSimulatedMasterEnabled: zaloMaster,
    quietHoursEnabled: asBool(
      obj.quietHoursEnabled ?? obj.quiet_hours_enabled,
      Boolean(quietStart && quietEnd)
    ),
    quietHoursStart: quietStart ?? '21:30',
    quietHoursEnd: quietEnd ?? '06:30',
    preferences: items,
    updatedAt: asOptStr(obj.updatedAt ?? obj.updated_at),
    version: typeof obj.version === 'number' ? obj.version : undefined,
  };
}

function normalizeDeliveryItem(raw: unknown, idx: number): MultiChannelDeliveryLogDto {
  const obj = isObj(raw) ? raw : {};
  return {
    id: asNum(obj.id ?? obj.deliveryId, idx + 1),
    notificationId:
      obj.notificationId !== undefined ? asNum(obj.notificationId) : null,
    eventType: asStr(obj.eventType ?? obj.event_type ?? obj.category, 'GENERAL_ANNOUNCEMENT'),
    recipientUserId:
      obj.recipientUserId !== undefined ? asNum(obj.recipientUserId) : null,
    recipientName: asStr(
      obj.recipientName ?? obj.guardianName ?? obj.recipientFullName ?? obj.recipientUsername,
      'Phụ huynh học sinh'
    ),
    recipientContact: asOptStr(
      obj.destination ?? obj.recipientContact ?? obj.contactAddress ?? obj.recipientAddress
    ),
    studentName: asOptStr(obj.studentName ?? obj.studentFullName),
    className: asOptStr(obj.className),
    channel: asStr(obj.channel ?? obj.deliveryChannel, 'IN_APP'),
    status: asStr(obj.status ?? obj.deliveryStatus, 'QUEUED'),
    title: asStr(obj.title ?? obj.subject, 'Thông báo nhà trường'),
    summary: asStr(obj.body ?? obj.summary ?? obj.bodyPreview ?? obj.content, ''),
    dedupeKey: asOptStr(obj.dedupKey ?? obj.dedupeKey ?? obj.idempotencyKey),
    errorMessage: asOptStr(obj.errorMessage ?? obj.failureReason),
    queuedAt: asOptStr(obj.createdAt ?? obj.queuedAt ?? obj.queued_at),
    sentAt: asOptStr(obj.sentAt ?? obj.deliveredAt ?? obj.sent_at),
    readAt: asOptStr(obj.readAt ?? obj.seenAt ?? obj.read_at),
  };
}

function normalizeStatsDto(raw: unknown): NotificationStatsDto {
  const obj = isObj(raw) ? raw : {};

  const rawChannels = Array.isArray(obj.byChannel ?? obj.channels)
    ? ((obj.byChannel ?? obj.channels) as unknown[])
    : [];
  const channelMap = new Map<string, ChannelDeliveryStatItem>();

  for (const item of rawChannels) {
    if (!isObj(item)) continue;
    const ch = normalizeChannel(asStr(item.channel));
    const totalCount = asNum(item.totalCount ?? item.total);
    const queuedCount = asNum(item.queuedCount ?? item.queued);
    const sentCount = asNum(item.sentCount ?? item.sent ?? item.deliveredCount, totalCount);
    const readCount = asNum(item.readCount ?? item.read);
    const failedCount = asNum(item.failedCount ?? item.failed);
    const dedupedCount = asNum(item.dedupedCount ?? item.deduped);
    channelMap.set(ch, {
      channel: ch,
      totalCount,
      queuedCount,
      sentCount,
      readCount,
      failedCount,
      dedupedCount,
      sentRate: computeRate(sentCount, totalCount, item.sentRate),
      readRate: computeRate(readCount, sentCount || totalCount, item.readRatePercent ?? item.readRate),
    });
  }

  const byChannel: ChannelDeliveryStatItem[] = NOTIFICATION_CHANNEL_ORDER.map(
    (ch) =>
      channelMap.get(ch) ?? {
        channel: ch,
        totalCount: 0,
        queuedCount: 0,
        sentCount: 0,
        readCount: 0,
        failedCount: 0,
        dedupedCount: 0,
        sentRate: 0,
        readRate: 0,
      }
  );

  const rawEvents = Array.isArray(obj.byEventType ?? obj.byEvent ?? obj.events)
    ? ((obj.byEventType ?? obj.byEvent ?? obj.events) as unknown[])
    : [];
  const eventMap = new Map<string, EventDeliveryStatItem>();
  for (const item of rawEvents) {
    if (!isObj(item)) continue;
    const ev = normalizeEventType(asStr(item.eventType ?? item.event)) ?? 'GENERAL_ANNOUNCEMENT';
    const totalCount = asNum(item.totalCount ?? item.total);
    const sentCount = asNum(item.sentCount ?? item.sent, totalCount);
    const readCount = asNum(item.readCount ?? item.read);
    const dedupedCount = asNum(item.dedupedCount ?? item.deduped);
    eventMap.set(ev, {
      eventType: ev,
      totalCount,
      sentCount,
      readCount,
      dedupedCount,
      readRate: computeRate(readCount, sentCount || totalCount, item.readRatePercent ?? item.readRate),
    });
  }

  const byEvent: EventDeliveryStatItem[] = NOTIFICATION_EVENT_ORDER.map(
    (ev) =>
      eventMap.get(ev) ?? {
        eventType: ev,
        totalCount: 0,
        sentCount: 0,
        readCount: 0,
        dedupedCount: 0,
        readRate: 0,
      }
  );

  const rawClasses = Array.isArray(obj.byClass ?? obj.classes)
    ? ((obj.byClass ?? obj.classes) as unknown[])
    : [];
  const byClass: ClassReadStatItem[] = rawClasses.filter(isObj).map((c, idx) => {
    const totalNotifications = asNum(c.totalNotifications ?? c.totalCount ?? c.total);
    const sentCount = asNum(c.sentCount ?? c.sent, totalNotifications);
    const readCount = asNum(c.readCount ?? c.read);
    return {
      classId: asNum(c.classId ?? c.id, idx + 1),
      className: asStr(c.className ?? c.name, `Lớp #${idx + 1}`),
      gradeLevel: typeof c.gradeLevel === 'number' ? c.gradeLevel : null,
      guardianCount: asNum(c.guardianCount ?? c.recipientCount),
      totalNotifications,
      sentCount,
      readCount,
      readRate: computeRate(readCount, sentCount || totalNotifications, c.readRatePercent ?? c.readRate),
    };
  });

  const sumChannelTotal = byChannel.reduce((acc, c) => acc + c.totalCount, 0);
  const sumChannelSent = byChannel.reduce((acc, c) => acc + c.sentCount, 0);
  const sumChannelRead = byChannel.reduce((acc, c) => acc + c.readCount, 0);
  const sumChannelQueued = byChannel.reduce((acc, c) => acc + c.queuedCount, 0);
  const sumChannelFailed = byChannel.reduce((acc, c) => acc + c.failedCount, 0);
  const sumChannelDeduped = byChannel.reduce((acc, c) => acc + c.dedupedCount, 0);

  const totalDeliveries = asNum(obj.totalDeliveries ?? obj.totalSent, sumChannelTotal);
  const totalSent = asNum(obj.totalSent ?? obj.totalDelivered, sumChannelSent);
  const totalGenerated = asNum(
    obj.totalGenerated ?? obj.totalNotifications ?? obj.totalEvents,
    totalSent || byEvent.reduce((acc, e) => acc + e.totalCount, 0)
  );
  const totalRead = asNum(obj.totalRead, sumChannelRead);
  const totalQueued = asNum(obj.totalQueued, sumChannelQueued);
  const totalFailed = asNum(obj.totalFailed, sumChannelFailed);
  const totalDeduped = asNum(obj.totalDeduped ?? obj.dedupedCount, sumChannelDeduped);

  return {
    academicYearId: typeof obj.academicYearId === 'number' ? obj.academicYearId : null,
    academicYearName: asOptStr(obj.academicYearName),
    totalGenerated,
    totalDeliveries,
    totalSent,
    totalRead,
    totalQueued,
    totalFailed,
    totalDeduped,
    overallSentRate: computeRate(totalSent, totalDeliveries, obj.overallSentRate),
    overallReadRate: computeRate(
      totalRead,
      totalSent || totalGenerated,
      obj.readRatePercent ?? obj.overallReadRate
    ),
    byChannel,
    byEvent,
    byClass,
  };
}

async function ensureCsrfToken(): Promise<void> {
  await authApi.getCsrf().catch(() => undefined);
}

/**
 * Lớp gọi API Thông báo phụ huynh đa kênh thật (`/api/v1/notifications/*`).
 * Mọi lỗi HTTP / mạng đều truyền thẳng về UI, 0 dữ liệu giả trong runtime thật.
 */
export const thongBaoApi = {
  inbox(
    page = 1,
    unread?: boolean,
    size = 20,
    eventType?: NotificationEventType | string
  ): Promise<PaginatedData<InboxNotificationItem>> {
    return apiClient.getPaginated<InboxNotificationItem>(NOTIFICATION_ENDPOINTS.INBOX, {
      params: {
        page,
        size,
        unread,
        eventType: toBackendEventType(eventType),
      },
    });
  },

  unread(): Promise<{ count: number }> {
    return apiClient.get<{ count: number }>(NOTIFICATION_ENDPOINTS.UNREAD_COUNT);
  },

  async read(id: number): Promise<InboxNotificationItem> {
    await ensureCsrfToken();
    return apiClient.put<InboxNotificationItem>(NOTIFICATION_ENDPOINTS.MARK_READ(id));
  },

  async readAll(): Promise<unknown> {
    await ensureCsrfToken();
    return apiClient.put(NOTIFICATION_ENDPOINTS.MARK_ALL_READ);
  },

  async getPreferences(): Promise<NotificationPreferenceDto> {
    const raw = await apiClient.get<unknown>(NOTIFICATION_ENDPOINTS.PREFERENCES);
    return normalizePreferencesDto(raw);
  },

  async updatePreferences(
    payload: UpdateNotificationPreferencePayload
  ): Promise<NotificationPreferenceDto> {
    await ensureCsrfToken();
    const isEventEnabled = (ev: NotificationEventType) => {
      const row = payload.preferences.find((p) => p.eventType === ev);
      if (!row) return true;
      return row.emailEnabled || row.smsSimulatedEnabled || row.zaloSimulatedEnabled;
    };
    const backendBody = {
      inAppEnabled: true,
      emailEnabled: payload.emailMasterEnabled,
      smsEnabled: payload.smsSimulatedMasterEnabled,
      zaloEnabled: payload.zaloSimulatedMasterEnabled,
      notifyGrades: isEventEnabled('GRADES_PUBLISHED'),
      notifyAttendance: isEventEnabled('STUDENT_ABSENT'),
      notifyLibrary: isEventEnabled('LIBRARY_OVERDUE'),
      notifyFees: isEventEnabled('FEE_DUE'),
      notifyHealth: isEventEnabled('HEALTH_VISIT'),
      phoneForSms: payload.simulatedPhone ?? null,
      zaloContact: payload.simulatedZaloId ?? null,
    };
    const raw = await apiClient.put<unknown, typeof backendBody>(
      NOTIFICATION_ENDPOINTS.PREFERENCES,
      backendBody
    );
    return normalizePreferencesDto(raw);
  },

  async listDeliveries(
    params: DeliveryLogFilterParams = {}
  ): Promise<PaginatedData<MultiChannelDeliveryLogDto>> {
    const res = await apiClient.getPaginated<unknown>(NOTIFICATION_ENDPOINTS.DELIVERIES, {
      params: {
        page: params.page ?? 1,
        size: params.size ?? 15,
        channel: params.channel && params.channel !== 'ALL' ? params.channel : undefined,
        status: params.status && params.status !== 'ALL' ? params.status : undefined,
        eventType: toBackendEventType(params.eventType),
      },
    });
    let normalizedItems = (res.data ?? res.items ?? []).map((item, idx) =>
      normalizeDeliveryItem(item, idx)
    );
    if (params.q?.trim()) {
      const kw = params.q.trim().toLowerCase();
      normalizedItems = normalizedItems.filter(
        (d) =>
          d.title.toLowerCase().includes(kw) ||
          d.summary.toLowerCase().includes(kw) ||
          d.recipientName.toLowerCase().includes(kw) ||
          (d.studentName ?? '').toLowerCase().includes(kw)
      );
    }
    return {
      data: normalizedItems,
      items: normalizedItems,
      meta: res.meta,
    };
  },

  async getStats(params: NotificationStatsFilterParams = {}): Promise<NotificationStatsDto> {
    const raw = await apiClient.get<unknown>(NOTIFICATION_ENDPOINTS.STATS, {
      params: {
        classId: params.classId,
      },
    });
    return normalizeStatsDto(raw);
  },

  async sendClassAnnouncement(
    payload: SendClassAnnouncementPayload
  ): Promise<SendClassAnnouncementResult> {
    await ensureCsrfToken();
    const mappedEvent = toBackendEventType(payload.eventType);
    const body = {
      eventTypes: mappedEvent ? [mappedEvent] : undefined,
      classId: payload.schoolWide ? null : (payload.classId ?? null),
    };
    const raw = await apiClient.post<unknown, typeof body>(
      NOTIFICATION_ENDPOINTS.DISPATCH_EVENTS,
      body
    );
    const obj = isObj(raw) ? raw : {};
    const createdCount = asNum(obj.createdCount ?? obj.sentCount);
    const skippedDuplicateCount = asNum(obj.skippedDuplicateCount ?? obj.dedupedCount);
    return {
      announcementId: typeof obj.announcementId === 'number' ? obj.announcementId : null,
      recipientCount: asNum(obj.recipientCount ?? obj.recipients, createdCount),
      queuedCount: asNum(obj.queuedCount, 0),
      sentCount: createdCount,
      dedupedCount: skippedDuplicateCount,
      message:
        asOptStr(obj.message) ??
        `Đã quét & phát ${createdCount} lượt thông báo đa kênh (chống trùng ${skippedDuplicateCount} lượt).`,
    };
  },

  async listCurrentYearClasses(): Promise<NotificationClassOption[]> {
    const years = await apiClient.get<Array<{ id: number; isCurrent?: boolean }>>(
      NOTIFICATION_ENDPOINTS.ACADEMIC_YEARS
    );
    const yearList = Array.isArray(years) ? years : [];
    const currentYear = yearList.find((y) => y.isCurrent) ?? yearList[0];
    const page = await apiClient.getPaginated<{
      id: number;
      name: string;
      gradeLevel?: number;
    }>(NOTIFICATION_ENDPOINTS.CLASSES, {
      params: {
        academicYearId: currentYear?.id,
        page: 1,
        size: 50,
      },
    });
    return (page.data ?? []).map((c) => ({
      id: c.id,
      name: c.name,
      gradeLevel: c.gradeLevel ?? null,
    }));
  },
};
