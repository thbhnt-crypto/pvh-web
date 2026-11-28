export type FeeCategory =
  | 'TUITION'
  | 'INSURANCE'
  | 'SHARED_SERVICE'
  | 'VOLUNTARY'
  | 'COMPULSORY'
  | 'COLLECTION_AGREED';

export type FeeTermScope = 'HK1' | 'HK2' | 'FULL_YEAR';

export type FeeExemptionType =
  | 'NONE'
  | 'EXEMPT_100'
  | 'REDUCE_70'
  | 'REDUCE_50'
  | 'POOR_HOUSEHOLD_100'
  | 'NEAR_POOR_70'
  | 'MARTYR_INVALID_CHILD_100'
  | 'ORPHAN_DISABILITY_100'
  | 'ETHNIC_MINORITY_70'
  | 'SIBLING_SAME_SCHOOL_50'
  | 'OTHER_POLICY';

export type ExemptionApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export type FeeInvoiceStatus = 'UNPAID' | 'PARTIAL' | 'PAID' | 'OVERDUE' | 'EXEMPT' | 'EXEMPT_100';

export type FeePaymentMethod = 'CASH' | 'BANK_TRANSFER_RECORDED' | 'BANK_TRANSFER';

export type ReceiptPaperSize = 'A5' | 'A4';

/**
 * Danh mục khoản thu theo năm học (KTHU-01)
 */
export interface FeeCatalogItemDto {
  id: number;
  version: number;
  academicYearId: number;
  academicYearName: string;
  code: string;
  name: string;
  category: FeeCategory;
  unitAmount: number;
  termScope: FeeTermScope;
  gradeScope: number | null;
  dueDate: string;
  allowExemption: boolean;
  legalBasis: string | null;
  isActive: boolean;
  notes: string | null;
}

export interface UpsertFeeCatalogItemPayload {
  academicYearId: number;
  code: string;
  name: string;
  category: FeeCategory;
  unitAmount: number;
  termScope: FeeTermScope;
  gradeScope?: number | null;
  dueDate: string;
  allowExemption: boolean;
  legalBasis?: string | null;
  isActive?: boolean;
  notes?: string | null;
  version?: number;
}

/**
 * Chính sách miễn/giảm theo quy định TP.HCM (minh họa, KTHU-02)
 */
export interface FeeExemptionPolicyDto {
  id: number;
  code: string;
  name: string;
  exemptionType: FeeExemptionType;
  discountPercent: number;
  appliesToCompulsoryOnly: boolean;
  legalBasis: string;
  requiresBghApproval: boolean;
  status: ExemptionApprovalStatus;
  approvedByName: string | null;
  approvedAt: string | null;
}

/**
 * Hồ sơ gán đối tượng miễn/giảm cho học sinh cụ thể
 */
export interface StudentFeeExemptionDto {
  id: number;
  version: number;
  studentId: number;
  studentCode: string;
  studentName: string;
  classId: number;
  className: string;
  academicYearId: number;
  policyId: number | null;
  policyCode: string;
  policyName: string;
  exemptionType: FeeExemptionType;
  discountPercent: number;
  evidenceNote: string;
  status: ExemptionApprovalStatus;
  approvedByName: string | null;
  approvedAt: string | null;
}

export interface AssignStudentExemptionPayload {
  academicYearId: number;
  studentId: number;
  policyId?: number | null;
  exemptionType: FeeExemptionType;
  discountPercent: number;
  evidenceNote: string;
}

export interface ApproveExemptionPayload {
  action: 'APPROVE' | 'REJECT';
  reviewNote?: string;
  version?: number;
}

/**
 * Dòng chi tiết khoản thu trong một phiếu báo thu
 */
export interface FeeInvoiceLineItemDto {
  id: number;
  catalogItemId: number;
  feeCode: string;
  feeName: string;
  category: FeeCategory;
  allowExemption: boolean;
  baseAmount: number;
  exemptionPercent: number;
  exemptionAmount: number;
  netAmount: number;
  paidAmount: number;
  remainingAmount: number;
}

/**
 * Chi tiết khoản thu trên biên lai thu tiền
 */
export interface FeeReceiptItemDto {
  feeCode: string;
  feeName: string;
  category: FeeCategory;
  amount: number;
}

/**
 * Biên lai thu tiền nội bộ (KTHU-04)
 */
export interface FeeReceiptDto {
  id: number;
  receiptNo: string;
  invoiceId: number;
  invoiceNo: string;
  studentId: number;
  studentCode: string;
  studentName: string;
  className: string;
  academicYearName: string;
  collectedAt: string;
  collectorId: number | null;
  collectorName: string;
  payerName: string;
  paymentMethod: FeePaymentMethod;
  referenceCode: string | null;
  amountCollected: number;
  notes: string | null;
  accountantSignatureLabel: string;
  payerSignatureLabel: string;
  items: FeeReceiptItemDto[];
}

/**
 * Phiếu báo thu theo học sinh (KTHU-02, KTHU-03, KTHU-05)
 */
export interface StudentFeeInvoiceDto {
  id: number;
  version: number;
  invoiceNo: string;
  academicYearId: number;
  academicYearName: string;
  termScope: FeeTermScope;
  studentId: number;
  studentCode: string;
  studentName: string;
  classId: number;
  className: string;
  gradeLevel: number;
  exemptionType: FeeExemptionType | null;
  exemptionPolicyName: string | null;
  exemptionPercent: number;
  totalBaseAmount: number;
  totalExemptionAmount: number;
  netPayableAmount: number;
  paidAmount: number;
  remainingAmount: number;
  status: FeeInvoiceStatus;
  dueDate: string;
  lastPaymentMethod: FeePaymentMethod | null;
  lastPaymentAt: string | null;
  issuedAt: string;
  notes: string | null;
  items: FeeInvoiceLineItemDto[];
  receipts: FeeReceiptDto[];
}

export interface GenerateInvoicesPayload {
  academicYearId: number;
  termScope: FeeTermScope;
  classId?: number | null;
  dueDate?: string;
}

export interface GenerateInvoicesResultDto {
  createdCount: number;
  updatedCount: number;
  totalInvoices: number;
}

export interface RecordFeePaymentPayload {
  amount: number;
  paymentMethod: FeePaymentMethod;
  payerName: string;
  referenceCode?: string | null;
  notes?: string | null;
  acknowledgedAccountingOnly: boolean;
  version?: number;
}

export interface RecordFeePaymentResultDto {
  invoice: StudentFeeInvoiceDto;
  receipt: FeeReceiptDto;
}

/**
 * Tổng hợp công nợ theo lớp (KTHU-04)
 */
export interface ClassFeeSummaryDto {
  classId: number;
  className: string;
  gradeLevel: number;
  homeroomTeacherName: string | null;
  totalStudents: number;
  paidCount: number;
  exemptCount: number;
  partialCount: number;
  unpaidCount: number;
  completionRatePercent: number;
  totalBaseAmount: number;
  totalExemptionAmount: number;
  totalNetPayable: number;
  totalCollected: number;
  totalOutstanding: number;
}

export interface SchoolFeeFilterParams {
  academicYearId?: number;
  termScope?: FeeTermScope | '';
  classId?: number;
  status?: FeeInvoiceStatus | '';
  q?: string;
  studentId?: number;
  page?: number;
  size?: number;
}
