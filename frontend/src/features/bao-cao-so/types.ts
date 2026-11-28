export interface SdoPeriodDto {
  id: number;
  yearId: number;
  academicYearName: string;
  title: string;
  kind: 'START_YEAR' | 'MID_YEAR' | 'END_YEAR' | string;
  kindLabel: string;
  asOfDate: string;
  status: 'OPEN' | 'LOCKED' | string;
  statusLabel: string;
  version: number;
  lockedAt: string | null;
}

export interface SdoColumnDto {
  key: string;
  label: string;
}

export interface SdoReportFormDto {
  code: 'ENROLLMENT' | 'LEARNING_CONDUCT' | 'STAFF_QUALIFICATIONS' | 'FACILITIES' | string;
  label: string;
  asOfDate: string;
  source: string;
  columns: SdoColumnDto[];
  rows: Array<Record<string, unknown>>;
  notes: string[];
}

export interface SdoPeriodDetailDto {
  period: SdoPeriodDto;
  reports: SdoReportFormDto[];
}

export interface SdoPeriodSummaryDto {
  periods: number;
  open: number;
  locked: number;
  forms: number;
}

export interface SdoPeriodListData {
  items: SdoPeriodDto[];
  summary: SdoPeriodSummaryDto;
}

export interface CreateSdoPeriodRequest {
  yearId: number;
  title: string;
  kind: 'START_YEAR' | 'MID_YEAR' | 'END_YEAR';
  asOfDate: string;
}
