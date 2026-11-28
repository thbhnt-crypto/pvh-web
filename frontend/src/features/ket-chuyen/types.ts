/**
 * Phân hệ Kết chuyển năm học mới (M10-B: KC-01..KC-05)
 * Khớp 100% hợp đồng `contracts/TUYENSINH-KETCHUYEN-API.md` + 8 điều kiện duyệt.
 */

export type RolloverRunStatusCode = 'CONFIRMED' | 'UNDONE';

export interface RolloverAcademicYearItem {
  id: number;
  name: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  isReadOnly?: boolean;
}

export interface RolloverTermInput {
  name: string;
  startDate: string;
  endDate: string;
}

export interface RolloverPreviewPayload {
  sourceYearId: number;
  targetYearName: string;
  startDate: string;
  endDate: string;
  terms: RolloverTermInput[];
}

export interface RolloverConfirmPayload extends RolloverPreviewPayload {
  previewToken: string;
}

export interface RolloverUndoPayload {
  reason: string;
}

export interface RolloverBlockerItem {
  code: string;
  message: string;
  count: number;
}

export interface RolloverCounts {
  promoted: number;
  retained: number;
  graduated: number;
}

export interface RolloverClassPreviewItem {
  rowKey: string;
  className: string;
  gradeLevel: number;
  combinationCode: string | null;
  combinationName?: string | null;
  promoted: number;
  retained: number;
  teacherId: number | null;
  teacherName?: string | null;
  expectedSize: number;
}

export interface RolloverPreviewResponse {
  previewToken: string;
  canConfirm: boolean;
  blockers: RolloverBlockerItem[];
  classes: RolloverClassPreviewItem[];
  counts: RolloverCounts;
  assignmentCount: number;
  statusLabel?: string | null;
  sourceYearId?: number;
  targetYearName?: string;
  startDate?: string;
  endDate?: string;
  terms?: RolloverTermInput[];
  generatedAt?: string | null;
}

export interface RolloverRunEntry {
  id: number;
  sourceYearId: number;
  targetYearId: number | null;
  sourceYearName?: string | null;
  targetYearName?: string | null;
  status: RolloverRunStatusCode;
  statusLabel?: string | null;
  counts: RolloverCounts;
  assignmentCount?: number | null;
  confirmedAt: string;
  undoDeadline: string | null;
  undoneAt: string | null;
  undoReason: string | null;
  confirmedByName?: string | null;
  confirmedByRole?: string | null;
  undoneByName?: string | null;
  canUndo?: boolean;
}
