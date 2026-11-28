import { authApi } from '@/api/auth';
import { apiClient } from '@/api/client';
import type { PaginatedData } from '@/types/api';
import { sanitizeFacilityMessage } from './labels';
import type {
  AssetInventoryItemDto,
  AssetInventorySessionDto,
  AssignMaintenanceTicketPayload,
  BookingConflictType,
  BookingSession,
  CompleteMaintenanceTicketPayload,
  CreateFacilityBookingPayload,
  CreateInventorySessionPayload,
  CreateMaintenanceTicketPayload,
  FacilitiesOverviewDto,
  FacilityAssetCategory,
  FacilityAssetDto,
  FacilityAssetFilterParams,
  FacilityAssetStatus,
  FacilityBookingConflictDto,
  FacilityBookingDto,
  FacilityBookingFilterParams,
  FacilityBookingStatus,
  FacilityRoomDto,
  FacilityRoomStatus,
  FacilityRoomType,
  FinalizeInventorySessionPayload,
  InventoryReconciliationStatus,
  InventorySessionStatus,
  MaintenancePriority,
  MaintenanceTicketDto,
  MaintenanceTicketFilterParams,
  MaintenanceTicketStatus,
  UpdateInventoryItemsPayload,
  UpsertFacilityAssetPayload,
} from './types';

/**
 * Toàn bộ hằng đường dẫn REST khớp 100% `FacilityController` (`/api/v1/facilities/*`, M9-API.md).
 * Tuyệt đối KHÔNG tự chuyển sang dữ liệu giả (0 fallback) trong runtime thật.
 */
export const FACILITIES_ENDPOINTS = {
  OVERVIEW: '/facilities/stats',
  ROOMS: '/facilities/rooms',
  ASSETS: '/facilities/assets',
  ASSET_BY_ID: (id: number) => `/facilities/assets/${id}`,
  BOOKINGS: '/facilities/bookings',
  BOOKING_CANCEL: (id: number) => `/facilities/bookings/${id}/cancel`,
  TICKETS: '/facilities/maintenance',
  TICKET_ASSIGN: (id: number) => `/facilities/maintenance/${id}/assign`,
  TICKET_COMPLETE: (id: number) => `/facilities/maintenance/${id}/complete`,
  INVENTORIES: '/facilities/inventories',
  INVENTORY_BY_ID: (id: number) => `/facilities/inventories/${id}`,
  INVENTORY_ITEMS: (id: number) => `/facilities/inventories/${id}/items`,
  INVENTORY_FINALIZE: (id: number) => `/facilities/inventories/${id}/complete`,
} as const;

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null;
}

function asNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function asNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = asNumber(value, Number.NaN);
  return Number.isFinite(parsed) ? parsed : null;
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : value != null ? String(value) : fallback;
}

function asNullableString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const str = String(value).trim();
  return str.length > 0 ? str : null;
}

function asBoolean(value: unknown, fallback = false): boolean {
  if (typeof value === 'boolean') return value;
  if (value === 'true' || value === 1) return true;
  if (value === 'false' || value === 0) return false;
  return fallback;
}

function extractArray(raw: unknown): UnknownRecord[] {
  if (Array.isArray(raw)) {
    return raw.filter(isRecord);
  }
  if (isRecord(raw)) {
    if (Array.isArray(raw.items)) return raw.items.filter(isRecord);
    if (Array.isArray(raw.data)) return raw.data.filter(isRecord);
    if (Array.isArray(raw.content)) return raw.content.filter(isRecord);
  }
  return [];
}

function toBackendAssetCategory(cat: FacilityAssetCategory): string {
  switch (cat) {
    case 'COMPUTER_IT':
      return 'COMPUTER';
    case 'PROJECTOR_DISPLAY':
      return 'PROJECTOR';
    case 'LAB_KIT':
      return 'LAB_EQUIPMENT';
    case 'AUDIO_SOUND':
      return 'AUDIO_VISUAL';
    case 'FURNITURE':
      return 'FURNITURE';
    case 'SPORTS_GEAR':
      return 'SPORTS';
    default:
      return 'OTHER';
  }
}

function toBackendConditionStatus(st: FacilityAssetStatus | undefined): string | undefined {
  if (!st) return undefined;
  switch (st) {
    case 'GOOD':
      return 'GOOD';
    case 'MAINTENANCE_NEEDED':
    case 'UNDER_REPAIR':
      return 'NEEDS_REPAIR';
    case 'BROKEN_PENDING_DISPOSAL':
      return 'BROKEN';
    default:
      return 'GOOD';
  }
}

function normalizeRoomType(raw: unknown): FacilityRoomType {
  const upper = asString(raw, 'CLASSROOM').trim().toUpperCase();
  const valid: FacilityRoomType[] = [
    'CLASSROOM',
    'COMPUTER_LAB',
    'PHYSICS_LAB',
    'CHEMISTRY_LAB',
    'BIOLOGY_LAB',
    'LAB',
    'HALL',
    'SPORTS_FIELD',
    'GYM',
    'LIBRARY',
    'FUNCTIONAL',
  ];
  if (valid.includes(upper as FacilityRoomType)) return upper as FacilityRoomType;
  if (upper.includes('COMP') || upper.includes('IT')) return 'COMPUTER_LAB';
  if (upper.includes('LAB')) return 'LAB';
  if (upper.includes('GYM')) return 'GYM';
  return 'FUNCTIONAL';
}

function normalizeRoomStatus(raw: unknown): FacilityRoomStatus {
  const upper = asString(raw, 'ACTIVE').trim().toUpperCase();
  if (upper === 'MAINTENANCE' || upper === 'UNDER_REPAIR') return 'MAINTENANCE';
  if (upper === 'INACTIVE' || upper === 'CLOSED') return 'INACTIVE';
  return 'ACTIVE';
}

function normalizeAssetCategory(raw: unknown): FacilityAssetCategory {
  const upper = asString(raw, 'OTHER').trim().toUpperCase();
  const valid: FacilityAssetCategory[] = [
    'PROJECTOR_DISPLAY',
    'COMPUTER_IT',
    'LAB_KIT',
    'AUDIO_SOUND',
    'FURNITURE',
    'ELECTRICAL_AC',
    'SPORTS_GEAR',
    'OTHER',
  ];
  if (valid.includes(upper as FacilityAssetCategory)) return upper as FacilityAssetCategory;
  if (upper.includes('PROJECTOR') || upper.includes('SCREEN') || upper.includes('DISPLAY')) {
    return 'PROJECTOR_DISPLAY';
  }
  if (upper.includes('COMPUTER') || upper.includes('PC') || upper.includes('IT')) {
    return 'COMPUTER_IT';
  }
  if (upper.includes('LAB') || upper.includes('EXPERIMENT')) return 'LAB_KIT';
  if (upper.includes('AUDIO') || upper.includes('VISUAL') || upper.includes('SOUND')) {
    return 'AUDIO_SOUND';
  }
  if (upper.includes('FURNITURE')) return 'FURNITURE';
  if (upper.includes('ELECTRIC') || upper.includes('AC')) return 'ELECTRICAL_AC';
  if (upper.includes('SPORT')) return 'SPORTS_GEAR';
  return 'OTHER';
}

export function normalizeAssetStatus(raw: unknown): FacilityAssetStatus {
  const upper = asString(raw, 'GOOD').trim().toUpperCase();
  if (upper === 'GOOD' || upper === 'FAIR' || upper === 'ACTIVE' || upper === 'WORKING') {
    return 'GOOD';
  }
  if (upper === 'NEEDS_REPAIR' || upper === 'MAINTENANCE_NEEDED' || upper === 'MAINTENANCE') {
    return 'MAINTENANCE_NEEDED';
  }
  if (upper === 'UNDER_REPAIR' || upper === 'REPAIRING') {
    return 'UNDER_REPAIR';
  }
  if (upper === 'BROKEN' || upper === 'DISPOSED' || upper === 'BROKEN_PENDING_DISPOSAL') {
    return 'BROKEN_PENDING_DISPOSAL';
  }
  return 'GOOD';
}

function normalizeSession(raw: unknown): BookingSession {
  const upper = asString(raw, 'MORNING').trim().toUpperCase();
  if (upper === 'AFTERNOON' || upper === 'CHIEU' || upper === 'PM') return 'AFTERNOON';
  return 'MORNING';
}

function normalizeBookingStatus(raw: unknown): FacilityBookingStatus {
  const upper = asString(raw, 'CONFIRMED').trim().toUpperCase();
  if (upper === 'CONFIRMED') return 'CONFIRMED';
  if (upper === 'APPROVED') return 'APPROVED';
  if (upper === 'REJECTED') return 'REJECTED';
  if (upper === 'RETURNED' || upper === 'COMPLETED') return 'RETURNED';
  if (upper === 'CANCELLED' || upper === 'CANCELED') return 'CANCELLED';
  return 'PENDING';
}

function normalizeConflictType(raw: unknown): BookingConflictType {
  const upper = asString(raw, 'BOOKING_CONFLICT').trim().toUpperCase();
  if (upper === 'TIMETABLE_CONFLICT' || upper.includes('TIMETABLE') || upper.includes('TKB')) {
    return 'TIMETABLE_CONFLICT';
  }
  if (upper === 'ASSET_UNAVAILABLE' || upper.includes('ASSET_BROKEN')) {
    return 'ASSET_UNAVAILABLE';
  }
  if (upper === 'ROOM_MAINTENANCE' || upper.includes('MAINTENANCE')) {
    return 'ROOM_MAINTENANCE';
  }
  return 'BOOKING_CONFLICT';
}

function normalizePriority(raw: unknown): MaintenancePriority {
  const upper = asString(raw, 'NORMAL').trim().toUpperCase();
  if (upper === 'URGENT' || upper === 'CRITICAL') return 'URGENT';
  if (upper === 'HIGH') return 'HIGH';
  if (upper === 'LOW') return 'LOW';
  return 'NORMAL';
}

function normalizeTicketStatus(raw: unknown): MaintenanceTicketStatus {
  const upper = asString(raw, 'REPORTED').trim().toUpperCase();
  if (upper === 'ASSIGNED') return 'ASSIGNED';
  if (upper === 'IN_PROGRESS' || upper === 'REPAIRING') return 'IN_PROGRESS';
  if (upper === 'COMPLETED' || upper === 'RESOLVED' || upper === 'DONE') return 'COMPLETED';
  if (upper === 'CLOSED') return 'CLOSED';
  return 'REPORTED';
}

function normalizeReconciliationStatus(raw: unknown): InventoryReconciliationStatus {
  const upper = asString(raw, 'MATCHED').trim().toUpperCase();
  if (upper === 'MISSING' || upper === 'SHORTAGE' || upper === 'LOST') return 'MISSING';
  if (
    upper === 'NEW_DAMAGE' ||
    upper === 'DAMAGED' ||
    upper === 'BROKEN' ||
    upper === 'NEEDS_REPAIR'
  ) {
    return 'NEW_DAMAGE';
  }
  return 'MATCHED';
}

function normalizeInventorySessionStatus(raw: unknown): InventorySessionStatus {
  const upper = asString(raw, 'IN_PROGRESS').trim().toUpperCase();
  if (upper === 'FINALIZED' || upper === 'LOCKED' || upper === 'COMPLETED' || upper === 'CLOSED') {
    return 'FINALIZED';
  }
  return 'IN_PROGRESS';
}

export function normalizeRoomDto(raw: UnknownRecord): FacilityRoomDto {
  const roomType = normalizeRoomType(raw.roomType ?? raw.type);
  return {
    id: asNumber(raw.id),
    code: asString(raw.code, `P-${asNumber(raw.id)}`),
    name: asString(raw.name, `Phòng ${asString(raw.code)}`),
    roomType,
    building: asNullableString(raw.building ?? raw.blockName),
    floor: asNullableNumber(raw.floor),
    capacity: asNumber(raw.capacity, 42),
    isBookable: asBoolean(raw.isBookable ?? raw.bookable, true),
    assetCount: asNumber(raw.assetCount, 0),
    status: normalizeRoomStatus(raw.status),
    notes: asNullableString(raw.notes ?? raw.description),
  };
}

export function normalizeAssetDto(raw: UnknownRecord): FacilityAssetDto {
  return {
    id: asNumber(raw.id),
    assetCode: asString(raw.assetCode ?? raw.code, `TS-${asNumber(raw.id)}`),
    name: asString(raw.name ?? raw.assetName),
    category: normalizeAssetCategory(raw.category ?? raw.assetType ?? raw.groupCode),
    roomId: asNullableNumber(raw.roomId),
    roomCode: asNullableString(raw.roomCode),
    roomName: asNullableString(raw.roomName),
    putIntoUseYear: asNumber(raw.yearInUse ?? raw.putIntoUseYear ?? raw.inUseYear, 2024),
    illustrativeOriginalCost: asNumber(
      raw.unitValueVnd ?? raw.illustrativeOriginalCost ?? raw.originalCost,
      0
    ),
    quantity: asNumber(raw.quantity, 1),
    unit: asString(raw.unit, 'Cái'),
    isBorrowable: asBoolean(raw.bookable ?? raw.isBorrowable ?? raw.borrowable, false),
    status: normalizeAssetStatus(raw.conditionStatus ?? raw.status ?? raw.condition),
    serialNumber: asNullableString(raw.serialNumber),
    notes: asNullableString(raw.notes),
    version: asNumber(raw.version, 0),
    updatedAt: asNullableString(raw.updatedAt),
  };
}

export function normalizeBookingConflictDto(raw: UnknownRecord): FacilityBookingConflictDto {
  const conflictType = normalizeConflictType(raw.conflictType ?? raw.type ?? raw.code);
  const rawMessage = asString(
    raw.message ?? raw.detail,
    conflictType === 'TIMETABLE_CONFLICT'
      ? 'Khung tiết đăng ký bị trùng với Thời khóa biểu chính khóa đã công bố.'
      : 'Khung tiết đăng ký bị trùng với một lượt đặt phòng/thiết bị khác.'
  );
  return {
    conflictType,
    severity: asString(raw.severity, 'BLOCKING').toUpperCase() === 'WARNING' ? 'WARNING' : 'BLOCKING',
    message: sanitizeFacilityMessage(rawMessage),
    conflictingClassName: asNullableString(raw.conflictingClassName ?? raw.className),
    conflictingTeacherName: asNullableString(raw.conflictingTeacherName ?? raw.teacherName),
    conflictingSubjectName: asNullableString(raw.conflictingSubjectName ?? raw.subjectName),
    conflictingBookingCode: asNullableString(raw.conflictingBookingCode ?? raw.bookingCode),
  };
}

export function normalizeBookingDto(raw: UnknownRecord): FacilityBookingDto {
  const warningsRaw = Array.isArray(raw.conflictWarnings)
    ? raw.conflictWarnings
    : Array.isArray(raw.conflicts)
      ? raw.conflicts
      : [];
  const conflictWarnings = warningsRaw.filter(isRecord).map(normalizeBookingConflictDto);
  return {
    id: asNumber(raw.id),
    bookingCode: asString(raw.bookingCode ?? raw.code, `DP-${asNumber(raw.id)}`),
    bookingDate: asString(raw.bookingDate ?? raw.usageDate),
    dayOfWeek: asNumber(raw.dayOfWeek, 2),
    session: normalizeSession(raw.session),
    periodNo: asNumber(raw.startPeriod ?? raw.periodNo, 1),
    endPeriodNo: asNullableNumber(raw.endPeriod ?? raw.endPeriodNo),
    roomId: asNullableNumber(raw.roomId),
    roomCode: asNullableString(raw.roomCode),
    roomName: asNullableString(raw.roomName),
    assetId: asNullableNumber(raw.assetId),
    assetCode: asNullableString(raw.assetCode),
    assetName: asNullableString(raw.assetName),
    classId: asNullableNumber(raw.classId),
    className: asString(raw.className, '—'),
    subjectName: asNullableString(raw.subjectName),
    lessonPurpose: asString(raw.purpose ?? raw.lessonPurpose),
    requesterId: asNumber(raw.bookedBy ?? raw.requesterId ?? raw.teacherId),
    requesterName: asString(raw.bookedByName ?? raw.requesterName ?? raw.teacherName, 'Cán bộ / GV'),
    status: normalizeBookingStatus(raw.status),
    hasConflict: asBoolean(raw.hasConflict, conflictWarnings.length > 0),
    conflictWarnings,
    reviewerName: asNullableString(raw.reviewerName ?? raw.approvedByName),
    reviewNote: asNullableString(raw.reviewNote ?? raw.decisionNote),
    reviewedAt: asNullableString(raw.reviewedAt ?? raw.approvedAt),
    returnedAt: asNullableString(raw.returnedAt),
    returnConditionNote: asNullableString(raw.returnConditionNote),
    createdAt: asString(raw.createdAt),
    version: asNumber(raw.version, 0),
  };
}

export function normalizeMaintenanceTicketDto(raw: UnknownRecord): MaintenanceTicketDto {
  const title = asNullableString(raw.title);
  const desc = asNullableString(raw.description ?? raw.issueDescription);
  const combinedDesc =
    title && desc && !desc.includes(title) ? `${title}: ${desc}` : desc ?? title ?? '';
  const resolution = asNullableString(raw.resolutionNote ?? raw.acceptanceRecord ?? raw.completionNote);
  return {
    id: asNumber(raw.id),
    ticketCode: asString(raw.ticketCode ?? raw.code, `BH-${asNumber(raw.id)}`),
    roomId: asNullableNumber(raw.roomId),
    roomCode: asNullableString(raw.roomCode),
    roomName: asNullableString(raw.roomName),
    assetId: asNullableNumber(raw.assetId),
    assetCode: asNullableString(raw.assetCode),
    assetName: asNullableString(raw.assetName),
    issueDescription: combinedDesc,
    priority: normalizePriority(raw.priority),
    status: normalizeTicketStatus(raw.status),
    reporterId: asNumber(raw.reportedBy ?? raw.reporterId),
    reporterName: asString(raw.reportedByName ?? raw.reporterName, 'Giáo viên nhà trường'),
    reportedAt: asString(raw.reportedAt ?? raw.createdAt),
    assigneeId: asNullableNumber(raw.assignedTo ?? raw.assigneeId),
    assigneeName: asNullableString(raw.assignedToName ?? raw.assigneeName ?? raw.technicianName),
    assignedAt: asNullableString(raw.assignedAt),
    assignmentNote: asNullableString(raw.assignmentNote),
    startedAt: asNullableString(raw.startedAt),
    completionNote: resolution,
    acceptanceRecord: resolution,
    illustrativeRepairCost: asNullableNumber(raw.illustrativeRepairCost ?? raw.repairCost),
    assetStatusAfterRepair:
      raw.assetStatusAfterRepair != null ? normalizeAssetStatus(raw.assetStatusAfterRepair) : null,
    completedAt: asNullableString(raw.completedAt),
    completedByName: asNullableString(raw.completedByName),
    version: asNumber(raw.version, 0),
  };
}

export function normalizeInventoryItemDto(raw: UnknownRecord): AssetInventoryItemDto {
  const bookQuantity = asNumber(raw.expectedQty ?? raw.bookQuantity ?? raw.expectedQuantity, 1);
  const actualQuantity = asNumber(raw.actualQty ?? raw.actualQuantity ?? raw.countedQuantity, bookQuantity);
  const observed = asString(raw.observedCondition ?? '').toUpperCase();
  const damagedQuantity =
    raw.damagedQuantity != null
      ? asNumber(raw.damagedQuantity)
      : observed === 'NEEDS_REPAIR' || observed === 'BROKEN'
        ? Math.max(1, actualQuantity)
        : 0;
  const defaultReconciliation: InventoryReconciliationStatus =
    actualQuantity < bookQuantity
      ? 'MISSING'
      : damagedQuantity > 0
        ? 'NEW_DAMAGE'
        : 'MATCHED';

  return {
    id: asNumber(raw.id),
    assetId: asNullableNumber(raw.assetId),
    assetCode: asString(raw.assetCode),
    assetName: asString(raw.assetName ?? raw.name),
    category: normalizeAssetCategory(raw.category),
    roomId: asNullableNumber(raw.roomId),
    roomName: asString(raw.roomName ?? raw.roomCode, 'Kho thiết bị chung'),
    bookQuantity,
    actualQuantity,
    damagedQuantity,
    reconciliationStatus: raw.reconciliationStatus
      ? normalizeReconciliationStatus(raw.reconciliationStatus)
      : defaultReconciliation,
    note: asNullableString(raw.discrepancyNote ?? raw.note),
  };
}

export function normalizeInventorySessionDto(raw: UnknownRecord): AssetInventorySessionDto {
  const summary = isRecord(raw.summary) ? raw.summary : raw;
  const items = extractArray(raw.items).map(normalizeInventoryItemDto);
  const matchedCount =
    summary.matchedCount !== undefined
      ? asNumber(summary.matchedCount)
      : items.length > 0
        ? items.filter((i) => i.reconciliationStatus === 'MATCHED').length
        : Math.max(0, asNumber(summary.itemCount) - asNumber(summary.discrepancyCount));
  const missingCount =
    summary.missingCount !== undefined
      ? asNumber(summary.missingCount)
      : items.filter((i) => i.reconciliationStatus === 'MISSING').length;
  const newDamageCount =
    summary.newDamageCount !== undefined
      ? asNumber(summary.newDamageCount)
      : items.filter((i) => i.reconciliationStatus === 'NEW_DAMAGE').length;

  return {
    id: asNumber(summary.id),
    sessionCode: asString(summary.code ?? summary.sessionCode, `KK-${asNumber(summary.id)}`),
    academicYearName: asString(summary.academicYearName ?? summary.academicYear, '2026–2027'),
    title: asString(summary.title, 'Kiểm kê tài sản & thiết bị dạy học cuối năm'),
    inventoryDate: asString(summary.inventoryDate),
    committeeMembers: asString(
      summary.committeeMembers ?? summary.conductedByName,
      'Ban Giám hiệu · Văn phòng · Giáo vụ'
    ),
    status: normalizeInventorySessionStatus(summary.status),
    totalBookItems: asNumber(summary.itemCount ?? summary.totalBookItems, items.length),
    matchedCount,
    missingCount,
    newDamageCount,
    conclusionNote: asNullableString(summary.conclusionNote ?? summary.notes),
    finalizedByName: asNullableString(summary.finalizedByName ?? summary.conductedByName),
    finalizedAt: asNullableString(summary.completedAt ?? summary.finalizedAt),
    items,
    version: asNumber(summary.version, 0),
  };
}

export function normalizeOverviewDto(raw: UnknownRecord): FacilitiesOverviewDto {
  const byCond = Array.isArray(raw.byCondition) ? raw.byCondition.filter(isRecord) : [];
  const condCount = (codes: string[]) =>
    byCond
      .filter((c) => codes.includes(asString(c.code).toUpperCase()))
      .reduce((acc, c) => acc + asNumber(c.count), 0);

  const maintByStatus = Array.isArray(raw.maintenanceByStatus)
    ? raw.maintenanceByStatus.filter(isRecord)
    : [];
  const totalTicketsFromBreakdown = maintByStatus.reduce((acc, m) => acc + asNumber(m.count), 0);
  const completedFromBreakdown = maintByStatus
    .filter((m) => ['COMPLETED', 'CLOSED'].includes(asString(m.code).toUpperCase()))
    .reduce((acc, m) => acc + asNumber(m.count), 0);

  const openMaintenanceTickets = asNumber(
    raw.openMaintenanceCount ?? raw.openMaintenanceTickets
  );

  return {
    totalRooms: asNumber(raw.totalRooms),
    bookableRooms: asNumber(raw.bookableRooms, asNumber(raw.totalRooms)),
    totalAssets: asNumber(raw.totalAssets),
    goodAssets: asNumber(raw.goodAssets, condCount(['GOOD', 'FAIR'])),
    maintenanceNeededAssets: asNumber(raw.maintenanceNeededAssets, condCount(['NEEDS_REPAIR'])),
    underRepairAssets: asNumber(raw.underRepairAssets, 0),
    brokenPendingDisposalAssets: asNumber(
      raw.brokenPendingDisposalAssets,
      condCount(['BROKEN', 'DISPOSED'])
    ),
    totalBookings: asNumber(raw.upcomingBookingsCount ?? raw.totalBookings),
    pendingBookings: asNumber(raw.pendingBookings, 0),
    approvedBookings: asNumber(raw.upcomingBookingsCount ?? raw.approvedBookings),
    totalMaintenanceTickets: asNumber(
      raw.totalMaintenanceTickets,
      Math.max(openMaintenanceTickets, totalTicketsFromBreakdown)
    ),
    openMaintenanceTickets,
    completedMaintenanceTickets: asNumber(raw.completedMaintenanceTickets, completedFromBreakdown),
    latestInventoryCode: asNullableString(raw.latestInventoryCode),
    latestInventoryStatus: raw.latestInventoryStatus
      ? normalizeInventorySessionStatus(raw.latestInventoryStatus)
      : null,
  };
}

function normalizePaginated<T>(
  raw: PaginatedData<unknown> | unknown,
  mapper: (item: UnknownRecord) => T
): PaginatedData<T> {
  if (isRecord(raw) && Array.isArray(raw.items) && isRecord(raw.meta)) {
    const mapped = raw.items.filter(isRecord).map(mapper);
    return {
      data: mapped,
      items: mapped,
      meta: {
        page: asNumber(raw.meta.page, 1),
        size: asNumber(raw.meta.size, mapped.length),
        totalElements: asNumber(raw.meta.totalElements, mapped.length),
        totalPages: asNumber(raw.meta.totalPages, mapped.length > 0 ? 1 : 0),
      },
    };
  }
  const items = extractArray(raw).map(mapper);
  return {
    data: items,
    items,
    meta: {
      page: 1,
      size: items.length,
      totalElements: items.length,
      totalPages: items.length > 0 ? 1 : 0,
    },
  };
}

async function ensureCsrf(): Promise<void> {
  await authApi.getCsrf().catch(() => undefined);
}

export const facilitiesApi = {
  async getOverview(): Promise<FacilitiesOverviewDto> {
    const raw = await apiClient.get<unknown>(FACILITIES_ENDPOINTS.OVERVIEW);
    return normalizeOverviewDto(isRecord(raw) ? raw : {});
  },

  async listRooms(): Promise<FacilityRoomDto[]> {
    const raw = await apiClient.get<unknown>(FACILITIES_ENDPOINTS.ROOMS);
    return extractArray(raw).map(normalizeRoomDto);
  },

  async listAssets(params: FacilityAssetFilterParams = {}): Promise<PaginatedData<FacilityAssetDto>> {
    const raw = await apiClient.getPaginated<unknown>(FACILITIES_ENDPOINTS.ASSETS, {
      params: {
        roomId: params.roomId,
        category: params.category ? toBackendAssetCategory(params.category) : undefined,
        conditionStatus: toBackendConditionStatus(params.status),
        bookable: params.borrowableOnly || undefined,
        search: params.q?.trim() || undefined,
        page: params.page ?? 1,
        size: params.size ?? 30,
      },
    });
    return normalizePaginated(raw, normalizeAssetDto);
  },

  async createAsset(payload: UpsertFacilityAssetPayload): Promise<FacilityAssetDto> {
    await ensureCsrf();
    const body = {
      assetCode: payload.assetCode,
      name: payload.name,
      category: toBackendAssetCategory(payload.category),
      roomId: payload.roomId,
      quantity: payload.quantity,
      yearInUse: payload.putIntoUseYear,
      unitValueVnd: payload.illustrativeOriginalCost,
      conditionStatus: toBackendConditionStatus(payload.status) ?? 'GOOD',
      bookable: payload.isBorrowable,
      notes: payload.notes ?? null,
    };
    const raw = await apiClient.post<unknown, typeof body>(FACILITIES_ENDPOINTS.ASSETS, body);
    return normalizeAssetDto(isRecord(raw) ? raw : {});
  },

  async updateAsset(id: number, payload: UpsertFacilityAssetPayload): Promise<FacilityAssetDto> {
    await ensureCsrf();
    const body = {
      name: payload.name,
      category: toBackendAssetCategory(payload.category),
      roomId: payload.roomId,
      quantity: payload.quantity,
      yearInUse: payload.putIntoUseYear,
      unitValueVnd: payload.illustrativeOriginalCost,
      conditionStatus: toBackendConditionStatus(payload.status) ?? 'GOOD',
      bookable: payload.isBorrowable,
      notes: payload.notes ?? null,
      version: payload.version,
    };
    const raw = await apiClient.put<unknown, typeof body>(
      FACILITIES_ENDPOINTS.ASSET_BY_ID(id),
      body
    );
    return normalizeAssetDto(isRecord(raw) ? raw : {});
  },

  async listBookings(
    params: FacilityBookingFilterParams = {}
  ): Promise<PaginatedData<FacilityBookingDto>> {
    const raw = await apiClient.get<unknown>(FACILITIES_ENDPOINTS.BOOKINGS, {
      params: {
        roomId: params.roomId,
        fromDate: params.fromDate,
        toDate: params.toDate,
        status: params.status,
        mine: params.mineOnly || undefined,
      },
    });
    let items = extractArray(raw).map(normalizeBookingDto);
    if (params.session) {
      items = items.filter((b) => b.session === params.session);
    }
    if (params.q?.trim()) {
      const kw = params.q.trim().toLowerCase();
      items = items.filter(
        (b) =>
          b.bookingCode.toLowerCase().includes(kw) ||
          b.lessonPurpose.toLowerCase().includes(kw) ||
          b.requesterName.toLowerCase().includes(kw) ||
          (b.roomName ?? '').toLowerCase().includes(kw) ||
          b.className.toLowerCase().includes(kw)
      );
    }
    return {
      data: items,
      items,
      meta: {
        page: params.page ?? 1,
        size: params.size ?? 12,
        totalElements: items.length,
        totalPages: items.length > 0 ? Math.ceil(items.length / (params.size ?? 12)) : 0,
      },
    };
  },

  async createBooking(payload: CreateFacilityBookingPayload): Promise<FacilityBookingDto> {
    await ensureCsrf();
    const body = {
      roomId: payload.roomId ?? null,
      assetId: payload.assetId ?? null,
      bookingDate: payload.bookingDate,
      session: payload.session,
      startPeriod: payload.periodNo,
      endPeriod: payload.endPeriodNo ?? payload.periodNo,
      purpose: [payload.subjectName, payload.lessonPurpose].filter(Boolean).join(' — '),
      classId: payload.classId ?? null,
    };
    const raw = await apiClient.post<unknown, typeof body>(FACILITIES_ENDPOINTS.BOOKINGS, body);
    return normalizeBookingDto(isRecord(raw) ? raw : {});
  },

  async cancelBooking(id: number): Promise<FacilityBookingDto> {
    await ensureCsrf();
    const raw = await apiClient.post<unknown, Record<string, never>>(
      FACILITIES_ENDPOINTS.BOOKING_CANCEL(id),
      {}
    );
    return normalizeBookingDto(isRecord(raw) ? raw : {});
  },

  async listMaintenanceTickets(
    params: MaintenanceTicketFilterParams = {}
  ): Promise<PaginatedData<MaintenanceTicketDto>> {
    const raw = await apiClient.get<unknown>(FACILITIES_ENDPOINTS.TICKETS, {
      params: {
        status: params.status,
        priority: params.priority,
        roomId: params.roomId,
      },
    });
    let items = extractArray(raw).map(normalizeMaintenanceTicketDto);
    if (params.q?.trim()) {
      const kw = params.q.trim().toLowerCase();
      items = items.filter(
        (t) =>
          t.ticketCode.toLowerCase().includes(kw) ||
          t.issueDescription.toLowerCase().includes(kw) ||
          (t.assetName ?? '').toLowerCase().includes(kw) ||
          (t.roomName ?? '').toLowerCase().includes(kw)
      );
    }
    return {
      data: items,
      items,
      meta: {
        page: params.page ?? 1,
        size: params.size ?? 12,
        totalElements: items.length,
        totalPages: items.length > 0 ? Math.ceil(items.length / (params.size ?? 12)) : 0,
      },
    };
  },

  async createMaintenanceTicket(
    payload: CreateMaintenanceTicketPayload
  ): Promise<MaintenanceTicketDto> {
    await ensureCsrf();
    const title = payload.issueDescription.trim().slice(0, 80) || 'Báo hỏng thiết bị';
    const body = {
      roomId: payload.roomId ?? null,
      assetId: payload.assetId ?? null,
      title,
      description: payload.issueDescription.trim(),
      priority: payload.priority,
    };
    const raw = await apiClient.post<unknown, typeof body>(FACILITIES_ENDPOINTS.TICKETS, body);
    return normalizeMaintenanceTicketDto(isRecord(raw) ? raw : {});
  },

  async assignMaintenanceTicket(
    id: number,
    payload: AssignMaintenanceTicketPayload
  ): Promise<MaintenanceTicketDto> {
    await ensureCsrf();
    const note = [
      payload.assigneeName ? `Phụ trách: ${payload.assigneeName}` : null,
      payload.assignmentNote || null,
    ]
      .filter(Boolean)
      .join(' — ');
    const body = {
      assignedTo: payload.assigneeId ?? 1,
      note: note || null,
    };
    const raw = await apiClient.put<unknown, typeof body>(
      FACILITIES_ENDPOINTS.TICKET_ASSIGN(id),
      body
    );
    return normalizeMaintenanceTicketDto(isRecord(raw) ? raw : {});
  },

  async completeMaintenanceTicket(
    id: number,
    payload: CompleteMaintenanceTicketPayload
  ): Promise<MaintenanceTicketDto> {
    await ensureCsrf();
    const resNote = [payload.completionNote, payload.acceptanceRecord]
      .filter(Boolean)
      .join(' · ');
    const body = {
      resolutionNote: resNote,
      assetConditionAfter: toBackendConditionStatus(payload.assetStatusAfterRepair) ?? 'GOOD',
    };
    const raw = await apiClient.put<unknown, typeof body>(
      FACILITIES_ENDPOINTS.TICKET_COMPLETE(id),
      body
    );
    return normalizeMaintenanceTicketDto(isRecord(raw) ? raw : {});
  },

  async listInventorySessions(academicYearId?: number): Promise<AssetInventorySessionDto[]> {
    const raw = await apiClient.get<unknown>(FACILITIES_ENDPOINTS.INVENTORIES, {
      params: academicYearId != null ? { academicYearId } : undefined,
    });
    return extractArray(raw).map(normalizeInventorySessionDto);
  },

  async getInventorySession(id: number): Promise<AssetInventorySessionDto> {
    const raw = await apiClient.get<unknown>(FACILITIES_ENDPOINTS.INVENTORY_BY_ID(id));
    return normalizeInventorySessionDto(isRecord(raw) ? raw : {});
  },

  async createInventorySession(
    payload: CreateInventorySessionPayload
  ): Promise<AssetInventorySessionDto> {
    await ensureCsrf();
    const body = {
      title: payload.title,
      inventoryDate: payload.inventoryDate,
      notes: payload.committeeMembers ? `Hội đồng kiểm kê: ${payload.committeeMembers}` : null,
    };
    const raw = await apiClient.post<unknown, typeof body>(FACILITIES_ENDPOINTS.INVENTORIES, body);
    return normalizeInventorySessionDto(isRecord(raw) ? raw : {});
  },

  async updateInventoryItems(
    sessionId: number,
    payload: UpdateInventoryItemsPayload
  ): Promise<AssetInventorySessionDto> {
    await ensureCsrf();
    const body = {
      items: payload.items
        .filter((it) => it.assetId != null)
        .map((it) => ({
          assetId: it.assetId!,
          actualQty: it.actualQuantity,
          observedCondition:
            it.reconciliationStatus === 'NEW_DAMAGE'
              ? 'NEEDS_REPAIR'
              : it.reconciliationStatus === 'MISSING'
                ? 'BROKEN'
                : 'GOOD',
          discrepancyNote: it.note ?? null,
        })),
    };
    const raw = await apiClient.put<unknown, typeof body>(
      FACILITIES_ENDPOINTS.INVENTORY_ITEMS(sessionId),
      body
    );
    return normalizeInventorySessionDto(isRecord(raw) ? raw : {});
  },

  async finalizeInventorySession(
    sessionId: number,
    _payload: FinalizeInventorySessionPayload
  ): Promise<AssetInventorySessionDto> {
    await ensureCsrf();
    const raw = await apiClient.post<unknown, Record<string, never>>(
      FACILITIES_ENDPOINTS.INVENTORY_FINALIZE(sessionId),
      {}
    );
    return normalizeInventorySessionDto(isRecord(raw) ? raw : {});
  },
};
