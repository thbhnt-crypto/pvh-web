/**
 * Hợp đồng kiểu dữ liệu phân hệ Cơ sở vật chất & Thiết bị dạy học (M9-C: CSVC-01..CSVC-05)
 * Căn cứ: KE-HOACH-5-BO-SUNG.md mục 1 (#5), mục 3, mục 4 (V41), mục 5 (~400 thiết bị, ~150 lượt đặt, ~40 báo hỏng).
 */

export type FacilityRoomType =
  | 'CLASSROOM'
  | 'COMPUTER_LAB'
  | 'PHYSICS_LAB'
  | 'CHEMISTRY_LAB'
  | 'BIOLOGY_LAB'
  | 'LAB'
  | 'HALL'
  | 'SPORTS_FIELD'
  | 'GYM'
  | 'LIBRARY'
  | 'FUNCTIONAL';

export type FacilityRoomStatus = 'ACTIVE' | 'MAINTENANCE' | 'INACTIVE';

export type FacilityAssetCategory =
  | 'PROJECTOR_DISPLAY'
  | 'COMPUTER_IT'
  | 'LAB_KIT'
  | 'AUDIO_SOUND'
  | 'FURNITURE'
  | 'ELECTRICAL_AC'
  | 'SPORTS_GEAR'
  | 'OTHER';

export type FacilityAssetStatus =
  | 'GOOD'
  | 'MAINTENANCE_NEEDED'
  | 'UNDER_REPAIR'
  | 'BROKEN_PENDING_DISPOSAL';

export type BookingSession = 'MORNING' | 'AFTERNOON';

export type FacilityBookingStatus =
  | 'CONFIRMED'
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'RETURNED'
  | 'CANCELLED';

export type BookingConflictType =
  | 'TIMETABLE_CONFLICT'
  | 'BOOKING_CONFLICT'
  | 'ASSET_UNAVAILABLE'
  | 'ROOM_MAINTENANCE';

export type MaintenancePriority = 'LOW' | 'URGENT' | 'HIGH' | 'NORMAL';

export type MaintenanceTicketStatus =
  | 'REPORTED'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CLOSED';

export type InventoryReconciliationStatus = 'MATCHED' | 'MISSING' | 'NEW_DAMAGE';

export type InventorySessionStatus = 'IN_PROGRESS' | 'FINALIZED';

export interface FacilityRoomDto {
  id: number;
  code: string;
  name: string;
  roomType: FacilityRoomType;
  building: string | null;
  floor: number | null;
  capacity: number;
  isBookable: boolean;
  assetCount: number;
  status: FacilityRoomStatus;
  notes: string | null;
}

export interface FacilityAssetDto {
  id: number;
  assetCode: string;
  name: string;
  category: FacilityAssetCategory;
  roomId: number | null;
  roomCode: string | null;
  roomName: string | null;
  putIntoUseYear: number;
  /** Nguyên giá minh họa (VNĐ) — không phải chứng từ kế toán thật */
  illustrativeOriginalCost: number;
  quantity: number;
  unit: string;
  isBorrowable: boolean;
  status: FacilityAssetStatus;
  serialNumber: string | null;
  notes: string | null;
  version: number;
  updatedAt: string | null;
}

export interface UpsertFacilityAssetPayload {
  assetCode: string;
  name: string;
  category: FacilityAssetCategory;
  roomId: number | null;
  putIntoUseYear: number;
  illustrativeOriginalCost: number;
  quantity: number;
  unit: string;
  isBorrowable: boolean;
  status: FacilityAssetStatus;
  serialNumber?: string | null;
  notes?: string | null;
  version?: number;
}

export interface FacilityAssetFilterParams {
  roomId?: number;
  category?: FacilityAssetCategory;
  status?: FacilityAssetStatus;
  borrowableOnly?: boolean;
  q?: string;
  page?: number;
  size?: number;
}

export interface FacilityBookingConflictDto {
  conflictType: BookingConflictType;
  severity: 'BLOCKING' | 'WARNING';
  message: string;
  conflictingClassName: string | null;
  conflictingTeacherName: string | null;
  conflictingSubjectName: string | null;
  conflictingBookingCode: string | null;
}

export interface CheckBookingConflictPayload {
  bookingDate: string;
  session: BookingSession;
  periodNo: number;
  endPeriodNo?: number | null;
  roomId?: number | null;
  assetId?: number | null;
  classId?: number | null;
  excludeBookingId?: number | null;
}

export interface BookingConflictCheckResponse {
  hasConflict: boolean;
  canSubmit: boolean;
  conflicts: FacilityBookingConflictDto[];
}

export interface FacilityBookingDto {
  id: number;
  bookingCode: string;
  bookingDate: string;
  dayOfWeek: number;
  session: BookingSession;
  periodNo: number;
  endPeriodNo: number | null;
  roomId: number | null;
  roomCode: string | null;
  roomName: string | null;
  assetId: number | null;
  assetCode: string | null;
  assetName: string | null;
  classId: number | null;
  className: string;
  subjectName: string | null;
  lessonPurpose: string;
  requesterId: number;
  requesterName: string;
  status: FacilityBookingStatus;
  hasConflict: boolean;
  conflictWarnings: FacilityBookingConflictDto[];
  reviewerName: string | null;
  reviewNote: string | null;
  reviewedAt: string | null;
  returnedAt: string | null;
  returnConditionNote: string | null;
  createdAt: string;
  version: number;
}

export interface CreateFacilityBookingPayload {
  bookingDate: string;
  session: BookingSession;
  periodNo: number;
  endPeriodNo?: number | null;
  roomId?: number | null;
  assetId?: number | null;
  classId?: number | null;
  className: string;
  subjectName?: string | null;
  lessonPurpose: string;
}

export interface DecideFacilityBookingPayload {
  decision: 'APPROVE' | 'REJECT';
  reviewNote?: string | null;
  version?: number;
}

export interface ReturnFacilityBookingPayload {
  returnConditionNote: string;
  assetStatusAfterReturn?: FacilityAssetStatus;
  version?: number;
}

export interface FacilityBookingFilterParams {
  status?: FacilityBookingStatus;
  roomId?: number;
  session?: BookingSession;
  fromDate?: string;
  toDate?: string;
  mineOnly?: boolean;
  q?: string;
  page?: number;
  size?: number;
}

export interface MaintenanceTicketDto {
  id: number;
  ticketCode: string;
  roomId: number | null;
  roomCode: string | null;
  roomName: string | null;
  assetId: number | null;
  assetCode: string | null;
  assetName: string | null;
  issueDescription: string;
  priority: MaintenancePriority;
  status: MaintenanceTicketStatus;
  reporterId: number;
  reporterName: string;
  reportedAt: string;
  assigneeId: number | null;
  assigneeName: string | null;
  assignedAt: string | null;
  assignmentNote: string | null;
  startedAt: string | null;
  completionNote: string | null;
  acceptanceRecord: string | null;
  illustrativeRepairCost: number | null;
  assetStatusAfterRepair: FacilityAssetStatus | null;
  completedAt: string | null;
  completedByName: string | null;
  version: number;
}

export interface CreateMaintenanceTicketPayload {
  roomId?: number | null;
  assetId?: number | null;
  issueDescription: string;
  priority: MaintenancePriority;
}

export interface AssignMaintenanceTicketPayload {
  assigneeId?: number | null;
  assigneeName: string;
  assignmentNote?: string | null;
  startImmediately?: boolean;
  version?: number;
}

export interface StartMaintenanceRepairPayload {
  progressNote?: string | null;
  version?: number;
}

export interface CompleteMaintenanceTicketPayload {
  completionNote: string;
  acceptanceRecord: string;
  illustrativeRepairCost?: number | null;
  assetStatusAfterRepair: FacilityAssetStatus;
  version?: number;
}

export interface MaintenanceTicketFilterParams {
  status?: MaintenanceTicketStatus;
  priority?: MaintenancePriority;
  roomId?: number;
  mineOnly?: boolean;
  q?: string;
  page?: number;
  size?: number;
}

export interface AssetInventoryItemDto {
  id: number;
  assetId: number | null;
  assetCode: string;
  assetName: string;
  category: FacilityAssetCategory;
  roomId: number | null;
  roomName: string;
  bookQuantity: number;
  actualQuantity: number;
  damagedQuantity: number;
  reconciliationStatus: InventoryReconciliationStatus;
  note: string | null;
}

export interface AssetInventorySessionDto {
  id: number;
  sessionCode: string;
  academicYearName: string;
  title: string;
  inventoryDate: string;
  committeeMembers: string;
  status: InventorySessionStatus;
  totalBookItems: number;
  matchedCount: number;
  missingCount: number;
  newDamageCount: number;
  conclusionNote: string | null;
  finalizedByName: string | null;
  finalizedAt: string | null;
  items: AssetInventoryItemDto[];
  version: number;
}

export interface CreateInventorySessionPayload {
  academicYearName: string;
  title: string;
  inventoryDate: string;
  committeeMembers: string;
}

export interface UpdateInventoryItemInput {
  itemId: number;
  assetId?: number | null;
  actualQuantity: number;
  damagedQuantity: number;
  reconciliationStatus: InventoryReconciliationStatus;
  note?: string | null;
}

export interface UpdateInventoryItemsPayload {
  items: UpdateInventoryItemInput[];
  version?: number;
}

export interface FinalizeInventorySessionPayload {
  conclusionNote: string;
  version?: number;
}

export interface FacilitiesOverviewDto {
  totalRooms: number;
  bookableRooms: number;
  totalAssets: number;
  goodAssets: number;
  maintenanceNeededAssets: number;
  underRepairAssets: number;
  brokenPendingDisposalAssets: number;
  totalBookings: number;
  pendingBookings: number;
  approvedBookings: number;
  totalMaintenanceTickets: number;
  openMaintenanceTickets: number;
  completedMaintenanceTickets: number;
  latestInventoryCode: string | null;
  latestInventoryStatus: InventorySessionStatus | null;
}
