export interface CorrespondenceDocDto {
  id: number;
  direction: 'DEN' | 'DI' | string;
  directionLabel: string;
  registerYear: number;
  registerSeq: number;
  registerNo: string;
  documentCode: string;
  agency: string;
  summary: string;
  documentDate: string;
  receivedDate: string | null;
  dueDate: string | null;
  assigneeId: number | null;
  assigneeName: string | null;
  attachmentName: string | null;
  status: 'NEW' | 'IN_PROGRESS' | 'COMPLETED' | string;
  statusLabel: string;
  overdue: boolean;
  resolutionNote: string | null;
  completedAt: string | null;
  version: number;
  createdAt: string;
}

export interface CorrespondenceSummaryDto {
  total: number;
  incomingCount: number;
  outgoingCount: number;
  inProgressCount: number;
  overdueCount: number;
}

export interface CorrespondenceListData {
  items: CorrespondenceDocDto[];
  summary: CorrespondenceSummaryDto;
}

export interface CreateCorrespondenceRequest {
  direction: 'DEN' | 'DI';
  registerNo?: string;
  documentCode: string;
  agency: string;
  summary: string;
  documentDate: string;
  receivedDate?: string;
  dueDate?: string;
  assigneeId?: number;
  attachmentName?: string;
}

export interface WorkCalendarEventDto {
  id: number;
  weekStart: string;
  eventDate: string;
  startTime: string | null;
  endTime: string | null;
  title: string;
  location: string | null;
  leadUserId: number | null;
  leadName: string | null;
  participants: string | null;
  scope: 'BGH' | 'WHOLE_SCHOOL' | 'DEPARTMENT' | string;
  scopeLabel: string;
  notes: string | null;
  version: number;
}

export interface WorkCalendarSummaryDto {
  totalEvents: number;
  bghEvents: number;
  wholeSchoolEvents: number;
}

export interface WorkCalendarListData {
  items: WorkCalendarEventDto[];
  summary: WorkCalendarSummaryDto;
}

export interface UpsertWorkCalendarRequest {
  weekStart?: string;
  eventDate: string;
  startTime?: string;
  endTime?: string;
  title: string;
  location?: string;
  participants?: string;
  scope: 'BGH' | 'WHOLE_SCHOOL' | 'DEPARTMENT';
  notes?: string;
  version?: number;
}
