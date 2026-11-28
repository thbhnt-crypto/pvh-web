import type {
  BookingConflictType,
  BookingSession,
  FacilityAssetCategory,
  FacilityAssetStatus,
  FacilityBookingStatus,
  FacilityRoomStatus,
  FacilityRoomType,
  InventoryReconciliationStatus,
  InventorySessionStatus,
  MaintenancePriority,
  MaintenanceTicketStatus,
} from './types';

/**
 * Nhãn hiển thị 100% tiếng Việt có dấu cho phân hệ Cơ sở vật chất & Thiết bị dạy học (M9-C).
 * Tuyệt đối không để lọt mã hằng tiếng Anh thô (GOOD, BROKEN, PENDING, ASSIGNED, COMPLETED, ROOM_CONFLICT...) ra giao diện.
 */

export const FACILITY_ROOM_TYPE_LABELS: Record<FacilityRoomType, string> = {
  CLASSROOM: 'Phòng học chuẩn',
  COMPUTER_LAB: 'Phòng máy tính',
  PHYSICS_LAB: 'Phòng thí nghiệm Vật lý',
  CHEMISTRY_LAB: 'Phòng thí nghiệm Hóa học',
  BIOLOGY_LAB: 'Phòng thí nghiệm Sinh học',
  LAB: 'Phòng thí nghiệm bộ môn',
  HALL: 'Hội trường đa năng',
  SPORTS_FIELD: 'Sân bãi thể chất',
  GYM: 'Nhà tập đa năng',
  LIBRARY: 'Phòng đọc Thư viện',
  FUNCTIONAL: 'Phòng chức năng',
};

export const FACILITY_ROOM_STATUS_LABELS: Record<FacilityRoomStatus, string> = {
  ACTIVE: 'Đang sử dụng tốt',
  MAINTENANCE: 'Đang bảo trì / sửa chữa',
  INACTIVE: 'Tạm ngưng sử dụng',
};

export const FACILITY_ROOM_STATUS_COLORS: Record<FacilityRoomStatus, string> = {
  ACTIVE: 'success',
  MAINTENANCE: 'warning',
  INACTIVE: 'default',
};

export const FACILITY_ASSET_CATEGORY_LABELS: Record<FacilityAssetCategory, string> = {
  PROJECTOR_DISPLAY: 'Máy chiếu & Màn hình tương tác',
  COMPUTER_IT: 'Máy tính & Thiết bị CNTT',
  LAB_KIT: 'Bộ thiết bị thí nghiệm (Lý/Hóa/Sinh)',
  AUDIO_SOUND: 'Âm thanh & Loa trợ giảng',
  FURNITURE: 'Bàn ghế & Nội thất phòng học',
  ELECTRICAL_AC: 'Điện chiếu sáng, Quạt & Điều hòa',
  SPORTS_GEAR: 'Dụng cụ Thể chất & Quốc phòng',
  OTHER: 'Thiết bị dạy học khác',
};

export const FACILITY_ASSET_STATUS_LABELS: Record<FacilityAssetStatus, string> = {
  GOOD: 'Đang hoạt động tốt',
  MAINTENANCE_NEEDED: 'Cần bảo trì',
  UNDER_REPAIR: 'Đang sửa chữa',
  BROKEN_PENDING_DISPOSAL: 'Hỏng chờ thanh lý',
};

export const FACILITY_ASSET_STATUS_COLORS: Record<FacilityAssetStatus, string> = {
  GOOD: 'success',
  MAINTENANCE_NEEDED: 'gold',
  UNDER_REPAIR: 'processing',
  BROKEN_PENDING_DISPOSAL: 'error',
};

export const BOOKING_SESSION_LABELS: Record<BookingSession, string> = {
  MORNING: 'Buổi sáng',
  AFTERNOON: 'Buổi chiều',
};

export const FACILITY_BOOKING_STATUS_LABELS: Record<FacilityBookingStatus, string> = {
  CONFIRMED: 'Đã xác nhận',
  PENDING: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Từ chối',
  RETURNED: 'Đã hoàn trả',
  CANCELLED: 'Đã hủy đăng ký',
};

export const FACILITY_BOOKING_STATUS_COLORS: Record<FacilityBookingStatus, string> = {
  CONFIRMED: 'success',
  PENDING: 'gold',
  APPROVED: 'success',
  REJECTED: 'error',
  RETURNED: 'cyan',
  CANCELLED: 'default',
};

export const BOOKING_CONFLICT_TYPE_LABELS: Record<BookingConflictType, string> = {
  TIMETABLE_CONFLICT: 'Trùng tiết Thời khóa biểu chính khóa',
  BOOKING_CONFLICT: 'Trùng lượt đặt phòng/thiết bị đã đăng ký',
  ASSET_UNAVAILABLE: 'Thiết bị đang hỏng hoặc đang sửa chữa',
  ROOM_MAINTENANCE: 'Phòng chức năng đang bảo trì',
};

export const MAINTENANCE_PRIORITY_LABELS: Record<MaintenancePriority, string> = {
  URGENT: 'Khẩn cấp',
  HIGH: 'Cao',
  NORMAL: 'Bình thường',
  LOW: 'Thấp',
};

export const MAINTENANCE_PRIORITY_COLORS: Record<MaintenancePriority, string> = {
  URGENT: 'error',
  HIGH: 'warning',
  NORMAL: 'blue',
  LOW: 'default',
};

export const MAINTENANCE_TICKET_STATUS_LABELS: Record<MaintenanceTicketStatus, string> = {
  REPORTED: 'Mới báo hỏng',
  ASSIGNED: 'Đã giao kỹ thuật',
  IN_PROGRESS: 'Đang sửa chữa',
  COMPLETED: 'Đã hoàn thành',
  CLOSED: 'Đã đóng',
};

export const MAINTENANCE_TICKET_STATUS_COLORS: Record<MaintenanceTicketStatus, string> = {
  REPORTED: 'volcano',
  ASSIGNED: 'gold',
  IN_PROGRESS: 'processing',
  COMPLETED: 'success',
  CLOSED: 'default',
};

export const INVENTORY_RECONCILIATION_LABELS: Record<InventoryReconciliationStatus, string> = {
  MATCHED: 'Đủ',
  MISSING: 'Thiếu',
  NEW_DAMAGE: 'Hỏng phát sinh',
};

export const INVENTORY_RECONCILIATION_COLORS: Record<InventoryReconciliationStatus, string> = {
  MATCHED: 'success',
  MISSING: 'error',
  NEW_DAMAGE: 'warning',
};

export const INVENTORY_SESSION_STATUS_LABELS: Record<InventorySessionStatus, string> = {
  IN_PROGRESS: 'Đang kiểm kê đối chiếu',
  FINALIZED: 'Đã chốt biên bản kiểm kê',
};

export const INVENTORY_SESSION_STATUS_COLORS: Record<InventorySessionStatus, string> = {
  IN_PROGRESS: 'processing',
  FINALIZED: 'success',
};

export const DAY_OF_WEEK_LABELS: Record<number, string> = {
  2: 'Thứ Hai',
  3: 'Thứ Ba',
  4: 'Thứ Tư',
  5: 'Thứ Năm',
  6: 'Thứ Sáu',
  7: 'Thứ Bảy',
  8: 'Chủ Nhật',
};

export function getRoomTypeLabel(roomType: string | null | undefined): string {
  if (!roomType) return 'Phòng học / chức năng';
  const upper = roomType.toUpperCase() as FacilityRoomType;
  return FACILITY_ROOM_TYPE_LABELS[upper] ?? 'Phòng chức năng';
}

export function getRoomStatusLabel(status: string | null | undefined): string {
  if (!status) return FACILITY_ROOM_STATUS_LABELS.ACTIVE;
  const upper = status.toUpperCase() as FacilityRoomStatus;
  return FACILITY_ROOM_STATUS_LABELS[upper] ?? 'Đang sử dụng tốt';
}

export function getRoomStatusColor(status: string | null | undefined): string {
  if (!status) return FACILITY_ROOM_STATUS_COLORS.ACTIVE;
  const upper = status.toUpperCase() as FacilityRoomStatus;
  return FACILITY_ROOM_STATUS_COLORS[upper] ?? 'default';
}

export function getAssetCategoryLabel(category: string | null | undefined): string {
  if (!category) return FACILITY_ASSET_CATEGORY_LABELS.OTHER;
  const upper = category.toUpperCase() as FacilityAssetCategory;
  return FACILITY_ASSET_CATEGORY_LABELS[upper] ?? FACILITY_ASSET_CATEGORY_LABELS.OTHER;
}

export function getAssetStatusLabel(status: string | null | undefined): string {
  if (!status) return FACILITY_ASSET_STATUS_LABELS.GOOD;
  const upper = status.toUpperCase() as FacilityAssetStatus;
  return FACILITY_ASSET_STATUS_LABELS[upper] ?? FACILITY_ASSET_STATUS_LABELS.GOOD;
}

export function getAssetStatusColor(status: string | null | undefined): string {
  if (!status) return FACILITY_ASSET_STATUS_COLORS.GOOD;
  const upper = status.toUpperCase() as FacilityAssetStatus;
  return FACILITY_ASSET_STATUS_COLORS[upper] ?? 'default';
}

export function getBookingSessionLabel(session: string | null | undefined): string {
  if (!session) return BOOKING_SESSION_LABELS.MORNING;
  const upper = session.toUpperCase() as BookingSession;
  return BOOKING_SESSION_LABELS[upper] ?? BOOKING_SESSION_LABELS.MORNING;
}

export function getBookingStatusLabel(status: string | null | undefined): string {
  if (!status) return FACILITY_BOOKING_STATUS_LABELS.PENDING;
  const upper = status.toUpperCase() as FacilityBookingStatus;
  return FACILITY_BOOKING_STATUS_LABELS[upper] ?? FACILITY_BOOKING_STATUS_LABELS.PENDING;
}

export function getBookingStatusColor(status: string | null | undefined): string {
  if (!status) return FACILITY_BOOKING_STATUS_COLORS.PENDING;
  const upper = status.toUpperCase() as FacilityBookingStatus;
  return FACILITY_BOOKING_STATUS_COLORS[upper] ?? 'default';
}

export function getBookingConflictTypeLabel(conflictType: string | null | undefined): string {
  if (!conflictType) return BOOKING_CONFLICT_TYPE_LABELS.BOOKING_CONFLICT;
  const upper = conflictType.toUpperCase() as BookingConflictType;
  if (upper in BOOKING_CONFLICT_TYPE_LABELS) {
    return BOOKING_CONFLICT_TYPE_LABELS[upper];
  }
  if (upper.includes('TIMETABLE') || upper.includes('TKB')) {
    return BOOKING_CONFLICT_TYPE_LABELS.TIMETABLE_CONFLICT;
  }
  if (upper.includes('MAINTENANCE') || upper.includes('REPAIR')) {
    return BOOKING_CONFLICT_TYPE_LABELS.ROOM_MAINTENANCE;
  }
  return BOOKING_CONFLICT_TYPE_LABELS.BOOKING_CONFLICT;
}

export function getMaintenancePriorityLabel(priority: string | null | undefined): string {
  if (!priority) return MAINTENANCE_PRIORITY_LABELS.NORMAL;
  const upper = priority.toUpperCase() as MaintenancePriority;
  return MAINTENANCE_PRIORITY_LABELS[upper] ?? MAINTENANCE_PRIORITY_LABELS.NORMAL;
}

export function getMaintenancePriorityColor(priority: string | null | undefined): string {
  if (!priority) return MAINTENANCE_PRIORITY_COLORS.NORMAL;
  const upper = priority.toUpperCase() as MaintenancePriority;
  return MAINTENANCE_PRIORITY_COLORS[upper] ?? 'blue';
}

export function getMaintenanceStatusLabel(status: string | null | undefined): string {
  if (!status) return MAINTENANCE_TICKET_STATUS_LABELS.REPORTED;
  const upper = status.toUpperCase() as MaintenanceTicketStatus;
  return MAINTENANCE_TICKET_STATUS_LABELS[upper] ?? MAINTENANCE_TICKET_STATUS_LABELS.REPORTED;
}

export function getMaintenanceStatusColor(status: string | null | undefined): string {
  if (!status) return MAINTENANCE_TICKET_STATUS_COLORS.REPORTED;
  const upper = status.toUpperCase() as MaintenanceTicketStatus;
  return MAINTENANCE_TICKET_STATUS_COLORS[upper] ?? 'default';
}

export function getMaintenanceStepIndex(status: MaintenanceTicketStatus): number {
  if (status === 'REPORTED') return 0;
  if (status === 'ASSIGNED' || status === 'IN_PROGRESS') return 1;
  return 2;
}

export function getInventoryReconciliationLabel(status: string | null | undefined): string {
  if (!status) return INVENTORY_RECONCILIATION_LABELS.MATCHED;
  const upper = status.toUpperCase() as InventoryReconciliationStatus;
  return INVENTORY_RECONCILIATION_LABELS[upper] ?? INVENTORY_RECONCILIATION_LABELS.MATCHED;
}

export function getInventoryReconciliationColor(status: string | null | undefined): string {
  if (!status) return INVENTORY_RECONCILIATION_COLORS.MATCHED;
  const upper = status.toUpperCase() as InventoryReconciliationStatus;
  return INVENTORY_RECONCILIATION_COLORS[upper] ?? 'default';
}

export function getInventorySessionStatusLabel(status: string | null | undefined): string {
  if (!status) return INVENTORY_SESSION_STATUS_LABELS.IN_PROGRESS;
  const upper = status.toUpperCase() as InventorySessionStatus;
  return INVENTORY_SESSION_STATUS_LABELS[upper] ?? INVENTORY_SESSION_STATUS_LABELS.IN_PROGRESS;
}

export function getInventorySessionStatusColor(status: string | null | undefined): string {
  if (!status) return INVENTORY_SESSION_STATUS_COLORS.IN_PROGRESS;
  const upper = status.toUpperCase() as InventorySessionStatus;
  return INVENTORY_SESSION_STATUS_COLORS[upper] ?? 'default';
}

export function formatPeriodRange(
  session: BookingSession,
  periodNo: number,
  endPeriodNo?: number | null
): string {
  const sessionLabel = getBookingSessionLabel(session);
  if (endPeriodNo && endPeriodNo > periodNo) {
    return `${sessionLabel} · Tiết ${periodNo}–${endPeriodNo}`;
  }
  return `${sessionLabel} · Tiết ${periodNo}`;
}

export function formatVietnameseDate(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const trimmed = isoDate.trim();
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (dateMatch) {
    return `${dateMatch[3]}/${dateMatch[2]}/${dateMatch[1]}`;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  return parsed.toLocaleDateString('vi-VN');
}

export function formatVietnameseDateTime(isoDateTime: string | null | undefined): string {
  if (!isoDateTime) return '—';
  const parsed = new Date(isoDateTime);
  if (Number.isNaN(parsed.getTime())) return formatVietnameseDate(isoDateTime);
  return parsed.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatIllustrativeVnd(amount: number | null | undefined): string {
  if (amount == null || !Number.isFinite(amount)) return '—';
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(amount))} ₫`;
}

const RAW_CODE_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\bFACILITY_BOOKING_CONFLICT\b/g, 'trùng lịch sử dụng phòng/thiết bị'],
  [/\bTIMETABLE_CONFLICT\b/g, 'trùng tiết Thời khóa biểu'],
  [/\bROOM_CONFLICT\b/g, 'trùng lịch phòng chức năng'],
  [/\bBOOKING_CONFLICT\b/g, 'trùng lượt đặt phòng/thiết bị'],
  [/\bASSET_CONFLICT\b/g, 'trùng lượt mượn thiết bị'],
  [/\bASSET_UNAVAILABLE\b/g, 'thiết bị tạm ngưng phục vụ'],
  [/\bROOM_MAINTENANCE\b/g, 'phòng đang bảo trì'],
  [/\bBROKEN_PENDING_DISPOSAL\b/g, 'Hỏng chờ thanh lý'],
  [/\bMAINTENANCE_NEEDED\b/g, 'Cần bảo trì'],
  [/\bNEEDS_REPAIR\b/g, 'Cần bảo trì'],
  [/\bUNDER_REPAIR\b/g, 'Đang sửa chữa'],
  [/\bNEW_DAMAGE\b/g, 'Hỏng phát sinh'],
  [/\bIN_PROGRESS\b/g, 'Đang xử lý'],
  [/\bMORNING\b/g, 'Buổi sáng'],
  [/\bAFTERNOON\b/g, 'Buổi chiều'],
  [/\bCONFIRMED\b/g, 'Đã xác nhận'],
  [/\bCANCELLED\b/g, 'Đã hủy'],
  [/\bREPORTED\b/g, 'Mới báo hỏng'],
  [/\bASSIGNED\b/g, 'Đã giao kỹ thuật'],
  [/\bCOMPLETED\b/g, 'Đã hoàn thành'],
  [/\bAPPROVED\b/g, 'Đã duyệt'],
  [/\bREJECTED\b/g, 'Từ chối'],
  [/\bRETURNED\b/g, 'Đã hoàn trả'],
  [/\bPENDING\b/g, 'Chờ duyệt'],
  [/\bBROKEN\b/g, 'Hỏng chờ thanh lý'],
  [/\bDISPOSED\b/g, 'Đã thanh lý'],
  [/\bGOOD\b/g, 'Đang hoạt động tốt'],
  [/\bFAIR\b/g, 'Bình thường'],
  [/\bMATCHED\b/g, 'Đủ'],
  [/\bMISSING\b/g, 'Thiếu'],
];

/**
 * Làm sạch chuỗi thông báo từ máy chủ để bảo đảm không bao giờ hiện mã enum tiếng Anh thô cho người dùng.
 */
export function sanitizeFacilityMessage(raw: string | null | undefined): string {
  if (!raw) return '';
  let result = raw.trim();
  for (const [pattern, replacement] of RAW_CODE_REPLACEMENTS) {
    result = result.replace(pattern, replacement);
  }
  return result;
}

export const ROOM_TYPE_SELECT_OPTIONS: Array<{ value: FacilityRoomType; label: string }> = (
  Object.entries(FACILITY_ROOM_TYPE_LABELS) as Array<[FacilityRoomType, string]>
).map(([value, label]) => ({ value, label }));

export const ASSET_CATEGORY_SELECT_OPTIONS: Array<{ value: FacilityAssetCategory; label: string }> = (
  Object.entries(FACILITY_ASSET_CATEGORY_LABELS) as Array<[FacilityAssetCategory, string]>
).map(([value, label]) => ({ value, label }));

export const ASSET_STATUS_SELECT_OPTIONS: Array<{ value: FacilityAssetStatus; label: string }> = (
  Object.entries(FACILITY_ASSET_STATUS_LABELS) as Array<[FacilityAssetStatus, string]>
).map(([value, label]) => ({ value, label }));

export const BOOKING_SESSION_SELECT_OPTIONS: Array<{ value: BookingSession; label: string }> = [
  { value: 'MORNING', label: BOOKING_SESSION_LABELS.MORNING },
  { value: 'AFTERNOON', label: BOOKING_SESSION_LABELS.AFTERNOON },
];

export const PERIOD_SELECT_OPTIONS: Array<{ value: number; label: string }> = [1, 2, 3, 4, 5].map(
  (p) => ({
    value: p,
    label: `Tiết ${p}`,
  })
);

export const BOOKING_STATUS_SELECT_OPTIONS: Array<{ value: FacilityBookingStatus; label: string }> = [
  { value: 'CONFIRMED', label: FACILITY_BOOKING_STATUS_LABELS.CONFIRMED },
  { value: 'CANCELLED', label: FACILITY_BOOKING_STATUS_LABELS.CANCELLED },
  { value: 'RETURNED', label: FACILITY_BOOKING_STATUS_LABELS.RETURNED },
];

export const MAINTENANCE_PRIORITY_SELECT_OPTIONS: Array<{
  value: MaintenancePriority;
  label: string;
}> = [
  { value: 'URGENT', label: MAINTENANCE_PRIORITY_LABELS.URGENT },
  { value: 'HIGH', label: MAINTENANCE_PRIORITY_LABELS.HIGH },
  { value: 'NORMAL', label: MAINTENANCE_PRIORITY_LABELS.NORMAL },
];

export const MAINTENANCE_STATUS_SELECT_OPTIONS: Array<{
  value: MaintenanceTicketStatus;
  label: string;
}> = [
  { value: 'REPORTED', label: MAINTENANCE_TICKET_STATUS_LABELS.REPORTED },
  { value: 'ASSIGNED', label: MAINTENANCE_TICKET_STATUS_LABELS.ASSIGNED },
  { value: 'IN_PROGRESS', label: MAINTENANCE_TICKET_STATUS_LABELS.IN_PROGRESS },
  { value: 'COMPLETED', label: MAINTENANCE_TICKET_STATUS_LABELS.COMPLETED },
];

export const INVENTORY_RECONCILIATION_OPTIONS: Array<{
  value: InventoryReconciliationStatus;
  label: string;
}> = [
  { value: 'MATCHED', label: 'Đủ (khớp sổ sách)' },
  { value: 'MISSING', label: 'Thiếu so với sổ sách' },
  { value: 'NEW_DAMAGE', label: 'Hỏng phát sinh' },
];
