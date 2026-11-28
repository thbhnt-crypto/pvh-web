import { authApi } from '@/api/auth';
import { apiClient } from '@/api/client';
import { downloadExcelFile } from '@/features/diem/excelTransfer';
import type { PaginatedData } from '@/types/api';
import type {
  AssignStudentExemptionPayload,
  ClassFeeSummaryDto,
  ExemptionApprovalStatus,
  FeeCatalogItemDto,
  FeeCategory,
  FeeInvoiceLineItemDto,
  FeeInvoiceStatus,
  FeePaymentMethod,
  FeeReceiptDto,
  FeeReceiptItemDto,
  FeeTermScope,
  GenerateInvoicesPayload,
  GenerateInvoicesResultDto,
  RecordFeePaymentPayload,
  RecordFeePaymentResultDto,
  SchoolFeeFilterParams,
  StudentFeeExemptionDto,
  StudentFeeInvoiceDto,
  UpsertFeeCatalogItemPayload,
} from './types';

/**
 * Hằng đường dẫn REST tập trung khớp 100% `FeeController` (`/api/v1/fees/*`, M9-API.md).
 * Tuyệt đối KHÔNG fallback sang dữ liệu giả trong runtime thật.
 */
export const SCHOOL_FEE_ENDPOINTS = {
  CATALOG: '/fees/categories',
  CATALOG_ITEM: (id: number) => `/fees/categories/${id}`,
  STUDENT_EXEMPTIONS: '/fees/exemptions',
  INVOICES: '/fees/invoices',
  INVOICE_DETAIL: (id: number) => `/fees/invoices/${id}`,
  GENERATE_INVOICES: '/fees/invoices/generate',
  RECORD_PAYMENT: (invoiceId: number) => `/fees/invoices/${invoiceId}/record-payment`,
  RECEIPT_HTML: (invoiceId: number) => `/fees/invoices/${invoiceId}/receipt`,
  CLASS_DEBT: (classId: number) => `/fees/classes/${classId}/debt`,
  STATS: '/fees/stats',
  EXPORT_DEBT_EXCEL: '/fees/export',
  MY_INVOICES: '/fees/me',
  REMIND_INVOICE: (invoiceId: number) => `/fees/invoices/${invoiceId}/remind`,
} as const;

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function extractArray(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (isRecord(raw)) {
    if (Array.isArray(raw.invoices)) return raw.invoices;
    if (Array.isArray(raw.byClass)) return raw.byClass;
    if (Array.isArray(raw.items)) return raw.items;
    if (Array.isArray(raw.data)) return raw.data;
    if (Array.isArray(raw.rows)) return raw.rows;
  }
  return [];
}

function toNumber(val: unknown, fallback = 0): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const parsed = Number(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function toFeeCategory(val: unknown): FeeCategory {
  const upper = typeof val === 'string' ? val.trim().toUpperCase() : '';
  if (
    upper === 'TUITION' ||
    upper === 'INSURANCE' ||
    upper === 'SHARED_SERVICE' ||
    upper === 'VOLUNTARY' ||
    upper === 'COMPULSORY' ||
    upper === 'COLLECTION_AGREED'
  ) {
    return upper as FeeCategory;
  }
  return 'SHARED_SERVICE';
}

function toBackendFeeGroup(cat: FeeCategory): string {
  if (cat === 'COMPULSORY') return 'INSURANCE';
  if (cat === 'COLLECTION_AGREED') return 'SHARED_SERVICE';
  return cat;
}

function toFeeTermScope(val: unknown): FeeTermScope {
  if (val === 'HK1' || val === 'HK2' || val === 'FULL_YEAR') return val;
  return 'FULL_YEAR';
}

function toBackendExemptionType(exType: string): 'NONE' | 'EXEMPT_100' | 'REDUCE_70' | 'REDUCE_50' {
  const upper = exType.trim().toUpperCase();
  if (upper === 'EXEMPT_100' || upper.includes('100')) return 'EXEMPT_100';
  if (upper === 'REDUCE_70' || upper.includes('70')) return 'REDUCE_70';
  if (upper === 'REDUCE_50' || upper.includes('50')) return 'REDUCE_50';
  if (upper === 'NONE') return 'NONE';
  return 'REDUCE_50';
}

function toExemptionType(val: unknown): StudentFeeExemptionDto['exemptionType'] {
  const upper = typeof val === 'string' ? val.trim().toUpperCase() : '';
  const valid: Array<StudentFeeExemptionDto['exemptionType']> = [
    'NONE',
    'EXEMPT_100',
    'REDUCE_70',
    'REDUCE_50',
    'POOR_HOUSEHOLD_100',
    'NEAR_POOR_70',
    'MARTYR_INVALID_CHILD_100',
    'ORPHAN_DISABILITY_100',
    'ETHNIC_MINORITY_70',
    'SIBLING_SAME_SCHOOL_50',
    'OTHER_POLICY',
  ];
  return valid.includes(upper as StudentFeeExemptionDto['exemptionType'])
    ? (upper as StudentFeeExemptionDto['exemptionType'])
    : 'NONE';
}

function toApprovalStatus(val: unknown): ExemptionApprovalStatus {
  if (val === 'APPROVED' || val === 'REJECTED' || val === 'PENDING') return val;
  return 'APPROVED';
}

function toInvoiceStatus(val: unknown): FeeInvoiceStatus {
  const upper = typeof val === 'string' ? val.trim().toUpperCase() : '';
  if (
    upper === 'UNPAID' ||
    upper === 'PARTIAL' ||
    upper === 'PAID' ||
    upper === 'OVERDUE' ||
    upper === 'EXEMPT' ||
    upper === 'EXEMPT_100'
  ) {
    return upper as FeeInvoiceStatus;
  }
  return 'UNPAID';
}

function toPaymentMethod(val: unknown): FeePaymentMethod | null {
  const upper = typeof val === 'string' ? val.trim().toUpperCase() : '';
  if (upper === 'CASH') return 'CASH';
  if (upper === 'BANK_TRANSFER_RECORDED' || upper === 'BANK_TRANSFER') {
    return 'BANK_TRANSFER_RECORDED';
  }
  return null;
}

export function normalizeCatalogItem(raw: unknown): FeeCatalogItemDto {
  const r = isRecord(raw) ? raw : {};
  const feeGroup = toFeeCategory(r.feeGroup ?? r.category ?? r.feeType);
  return {
    id: toNumber(r.id),
    version: toNumber(r.version, 0),
    academicYearId: toNumber(r.academicYearId, 1),
    academicYearName: typeof r.academicYearName === 'string' ? r.academicYearName : '2026–2027',
    code: String(r.code ?? r.feeCode ?? ''),
    name: String(r.name ?? r.feeName ?? ''),
    category: feeGroup,
    unitAmount: toNumber(r.amountVnd ?? r.unitAmount ?? r.amount),
    termScope: toFeeTermScope(r.termScope ?? r.period),
    gradeScope: r.gradeScope != null ? toNumber(r.gradeScope) : null,
    dueDate: String(r.dueDate ?? ''),
    allowExemption:
      r.allowExemption !== undefined
        ? Boolean(r.allowExemption)
        : feeGroup === 'INSURANCE' || feeGroup === 'SHARED_SERVICE',
    legalBasis:
      typeof r.description === 'string' && r.description.trim()
        ? r.description
        : typeof r.legalBasis === 'string'
          ? r.legalBasis
          : typeof r.illustrativeNote === 'string'
            ? r.illustrativeNote
            : null,
    isActive: r.status !== 'INACTIVE' && (r.isActive !== undefined ? Boolean(r.isActive) : true),
    notes: typeof r.description === 'string' ? r.description : typeof r.notes === 'string' ? r.notes : null,
  };
}

export function normalizeStudentExemption(raw: unknown): StudentFeeExemptionDto {
  const r = isRecord(raw) ? raw : {};
  const exType = toExemptionType(r.exemptionType);
  return {
    id: toNumber(r.id),
    version: toNumber(r.version, 1),
    studentId: toNumber(r.studentId),
    studentCode: String(r.studentCode ?? ''),
    studentName: String(r.studentName ?? r.fullName ?? ''),
    classId: toNumber(r.classId),
    className: String(r.className ?? ''),
    academicYearId: toNumber(r.academicYearId, 1),
    policyId: r.policyId != null ? toNumber(r.policyId) : null,
    policyCode: String(r.decisionNo ?? r.policyCode ?? ''),
    policyName: String(r.exemptionTypeLabel ?? r.policyName ?? ''),
    exemptionType: exType,
    discountPercent: toNumber(r.discountPercent ?? r.exemptionPercent),
    evidenceNote: [r.reason, r.decisionNo ? `QĐ: ${String(r.decisionNo)}` : null]
      .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      .join(' · ') || String(r.evidenceNote ?? r.notes ?? ''),
    status: toApprovalStatus(r.status),
    approvedByName: typeof r.approvedByName === 'string' ? r.approvedByName : null,
    approvedAt: typeof r.approvedAt === 'string' ? r.approvedAt : null,
  };
}

export function normalizeReceipt(raw: unknown): FeeReceiptDto {
  const r = isRecord(raw) ? raw : {};
  const rawItems = extractArray(r.items);
  const items: FeeReceiptItemDto[] = rawItems.map((it) => {
    const ir = isRecord(it) ? it : {};
    return {
      feeCode: String(ir.feeCode ?? ir.code ?? ir.categoryId ?? ''),
      feeName: String(ir.feeName ?? ir.categoryName ?? ir.name ?? ''),
      category: toFeeCategory(ir.feeGroup ?? ir.category),
      amount: toNumber(ir.amount ?? ir.payableAmountVnd ?? ir.paidAmount ?? ir.netAmount),
    };
  });

  return {
    id: toNumber(r.id),
    receiptNo: String(r.receiptNo ?? r.code ?? ''),
    invoiceId: toNumber(r.invoiceId),
    invoiceNo: String(r.invoiceNo ?? ''),
    studentId: toNumber(r.studentId),
    studentCode: String(r.studentCode ?? ''),
    studentName: String(r.studentName ?? ''),
    className: String(r.className ?? ''),
    academicYearName: String(r.academicYearName ?? '2026–2027'),
    collectedAt: String(r.collectedAt ?? r.paidAt ?? r.createdAt ?? ''),
    collectorId: r.collectorId != null ? toNumber(r.collectorId) : null,
    collectorName: String(r.collectorName ?? r.recordedByName ?? 'Phòng Kế toán — THPT Phan Văn Hớn'),
    payerName: String(r.payerName ?? `Phụ huynh em ${String(r.studentName ?? '')}`),
    paymentMethod: toPaymentMethod(r.paymentMethod) ?? 'CASH',
    referenceCode: typeof r.referenceCode === 'string' ? r.referenceCode : null,
    amountCollected: toNumber(r.amountCollected ?? r.paidAmountVnd ?? r.amount),
    notes: typeof r.notes === 'string' ? r.notes : typeof r.paymentNote === 'string' ? r.paymentNote : null,
    accountantSignatureLabel: String(
      r.accountantSignatureLabel ?? r.collectorName ?? r.recordedByName ?? 'Kế toán nhà trường'
    ),
    payerSignatureLabel: String(r.payerSignatureLabel ?? r.payerName ?? 'Người nộp tiền'),
    items,
  };
}

export function normalizeInvoice(raw: unknown): StudentFeeInvoiceDto {
  const r = isRecord(raw) ? raw : {};
  const rawItems = extractArray(r.items);
  const items: FeeInvoiceLineItemDto[] = rawItems.map((it, idx) => {
    const ir = isRecord(it) ? it : {};
    const base = toNumber(ir.originalAmountVnd ?? ir.baseAmount ?? ir.unitAmount);
    const exAmt = toNumber(ir.discountAmountVnd ?? ir.exemptionAmount);
    const net = toNumber(ir.payableAmountVnd ?? ir.netAmount, Math.max(0, base - exAmt));
    return {
      id: toNumber(ir.id, idx + 1),
      catalogItemId: toNumber(ir.categoryId ?? ir.catalogItemId),
      feeCode: String(ir.feeCode ?? ir.code ?? (ir.categoryId ? `KT-${String(ir.categoryId)}` : '')),
      feeName: String(ir.categoryName ?? ir.feeName ?? ir.name ?? ''),
      category: toFeeCategory(ir.feeGroup ?? ir.category),
      allowExemption: ir.allowExemption !== undefined ? Boolean(ir.allowExemption) : exAmt > 0,
      baseAmount: base,
      exemptionPercent:
        ir.exemptionPercent != null
          ? toNumber(ir.exemptionPercent)
          : base > 0 && exAmt > 0
            ? Math.round((exAmt * 100) / base)
            : 0,
      exemptionAmount: exAmt,
      netAmount: net,
      paidAmount: toNumber(ir.paidAmount),
      remainingAmount: toNumber(ir.remainingAmount, net),
    };
  });

  const totalBaseAmount = toNumber(r.totalAmountVnd ?? r.totalBaseAmount ?? r.baseAmount);
  const totalExemptionAmount = toNumber(
    r.discountAmountVnd ?? r.totalExemptionAmount ?? r.exemptionAmount
  );
  const netPayableAmount = toNumber(r.payableAmountVnd ?? r.netPayableAmount ?? r.netAmount);
  const paidAmount = toNumber(r.paidAmountVnd ?? r.paidAmount);
  const remainingAmount = toNumber(r.remainingAmountVnd ?? r.remainingAmount);
  const paymentMethod = toPaymentMethod(r.paymentMethod ?? r.lastPaymentMethod);
  const paidAt =
    typeof r.paidAt === 'string'
      ? r.paidAt
      : typeof r.lastPaymentAt === 'string'
        ? r.lastPaymentAt
        : null;

  let receipts = extractArray(r.receipts).map(normalizeReceipt);
  if (receipts.length === 0 && paidAmount > 0) {
    const invoiceId = toNumber(r.id);
    const invoiceNo = String(r.invoiceNo ?? r.code ?? `PT-${invoiceId}`);
    receipts = [
      normalizeReceipt({
        id: invoiceId,
        receiptNo: `BL-${invoiceNo}`,
        invoiceId,
        invoiceNo,
        studentId: toNumber(r.studentId),
        studentCode: String(r.studentCode ?? ''),
        studentName: String(r.studentName ?? r.fullName ?? ''),
        className: String(r.className ?? ''),
        academicYearName: String(r.academicYearName ?? '2026–2027'),
        collectedAt: paidAt ?? '',
        collectorName: String(r.recordedByName ?? 'Phòng Kế toán — THPT Phan Văn Hớn'),
        payerName: `Phụ huynh em ${String(r.studentName ?? r.fullName ?? '')}`,
        paymentMethod: paymentMethod ?? 'CASH',
        amountCollected: paidAmount,
        notes: typeof r.paymentNote === 'string' ? r.paymentNote : null,
        items: items.map((it) => ({
          feeCode: it.feeCode,
          feeName: it.feeName,
          category: it.category,
          amount: it.netAmount,
        })),
      }),
    ];
  }

  return {
    id: toNumber(r.id),
    version: toNumber(r.version, 0),
    invoiceNo: String(r.invoiceNo ?? r.code ?? ''),
    academicYearId: toNumber(r.academicYearId, 1),
    academicYearName: String(r.academicYearName ?? '2026–2027'),
    termScope: toFeeTermScope(r.termScope),
    studentId: toNumber(r.studentId),
    studentCode: String(r.studentCode ?? ''),
    studentName: String(r.studentName ?? r.fullName ?? ''),
    classId: toNumber(r.classId),
    className: String(r.className ?? ''),
    gradeLevel: toNumber(r.gradeLevel, 10),
    exemptionType: r.exemptionType ? toExemptionType(r.exemptionType) : null,
    exemptionPolicyName:
      typeof r.exemptionPolicyName === 'string'
        ? r.exemptionPolicyName
        : totalExemptionAmount > 0 && totalBaseAmount > 0
          ? `Miễn/giảm ${Math.round((totalExemptionAmount * 100) / totalBaseAmount)}%`
          : null,
    exemptionPercent:
      r.exemptionPercent != null
        ? toNumber(r.exemptionPercent)
        : totalBaseAmount > 0 && totalExemptionAmount > 0
          ? Math.round((totalExemptionAmount * 100) / totalBaseAmount)
          : 0,
    totalBaseAmount,
    totalExemptionAmount,
    netPayableAmount,
    paidAmount,
    remainingAmount,
    status: toInvoiceStatus(r.status),
    dueDate: String(r.dueDate ?? ''),
    lastPaymentMethod: paymentMethod,
    lastPaymentAt: paidAt,
    issuedAt: String(r.issuedAt ?? r.createdAt ?? ''),
    notes: typeof r.paymentNote === 'string' ? r.paymentNote : typeof r.notes === 'string' ? r.notes : null,
    items,
    receipts,
  };
}

export function normalizeClassSummary(raw: unknown): ClassFeeSummaryDto {
  const r = isRecord(raw) ? raw : {};
  const totalStudents = toNumber(r.totalStudents ?? r.invoiceCount);
  const paidCount = toNumber(r.paidCount ?? r.paidStudents);
  const exemptCount = toNumber(r.exemptCount ?? r.exemptStudents);
  const partialCount = toNumber(r.partialCount ?? r.partialStudents);
  const unpaidCount = toNumber(
    r.unpaidCount ?? r.unpaidOrOverdueStudents ?? r.debtCount
  );
  const completed = paidCount + exemptCount;
  const fallbackRate =
    totalStudents > 0 ? Math.round((completed * 1000) / totalStudents) / 10 : 0;

  return {
    classId: toNumber(r.classId),
    className: String(r.className ?? ''),
    gradeLevel: toNumber(r.gradeLevel, 10),
    homeroomTeacherName:
      typeof r.homeroomTeacherName === 'string' ? r.homeroomTeacherName : null,
    totalStudents,
    paidCount,
    exemptCount,
    partialCount,
    unpaidCount,
    completionRatePercent: toNumber(r.completionRatePercent, fallbackRate),
    totalBaseAmount: toNumber(r.totalBaseAmount ?? r.payableVnd ?? r.totalPayableVnd),
    totalExemptionAmount: toNumber(r.totalExemptionAmount),
    totalNetPayable: toNumber(r.totalNetPayable ?? r.payableVnd ?? r.totalPayableVnd),
    totalCollected: toNumber(r.totalCollected ?? r.paidVnd ?? r.totalPaidVnd),
    totalOutstanding: toNumber(r.totalOutstanding ?? r.remainingVnd ?? r.totalRemainingVnd),
  };
}

async function ensureCsrfToken(): Promise<void> {
  await authApi.getCsrf().catch(() => undefined);
}

export const schoolFeeApi = {
  async listCatalog(academicYearId?: number): Promise<FeeCatalogItemDto[]> {
    const raw = await apiClient.get<unknown>(SCHOOL_FEE_ENDPOINTS.CATALOG, {
      params: { academicYearId },
    });
    return extractArray(raw).map(normalizeCatalogItem);
  },

  async createCatalogItem(payload: UpsertFeeCatalogItemPayload): Promise<FeeCatalogItemDto> {
    await ensureCsrfToken();
    const body = {
      code: payload.code,
      academicYearId: payload.academicYearId,
      name: payload.name,
      feeGroup: toBackendFeeGroup(payload.category),
      amountVnd: payload.unitAmount,
      dueDate: payload.dueDate || '2026-10-31',
      isMandatory: payload.category !== 'VOLUNTARY',
      description: payload.legalBasis ?? payload.notes ?? null,
    };
    const raw = await apiClient.post<unknown, typeof body>(SCHOOL_FEE_ENDPOINTS.CATALOG, body);
    return normalizeCatalogItem(raw);
  },

  async updateCatalogItem(
    id: number,
    payload: UpsertFeeCatalogItemPayload
  ): Promise<FeeCatalogItemDto> {
    await ensureCsrfToken();
    const body = {
      name: payload.name,
      feeGroup: toBackendFeeGroup(payload.category),
      amountVnd: payload.unitAmount,
      dueDate: payload.dueDate || '2026-10-31',
      isMandatory: payload.category !== 'VOLUNTARY',
      description: payload.legalBasis ?? payload.notes ?? null,
      status: payload.isActive === false ? 'INACTIVE' : 'ACTIVE',
      version: payload.version,
    };
    const raw = await apiClient.put<unknown, typeof body>(
      SCHOOL_FEE_ENDPOINTS.CATALOG_ITEM(id),
      body
    );
    return normalizeCatalogItem(raw);
  },

  async listStudentExemptions(params?: {
    academicYearId?: number;
    classId?: number;
  }): Promise<StudentFeeExemptionDto[]> {
    const raw = await apiClient.get<unknown>(SCHOOL_FEE_ENDPOINTS.STUDENT_EXEMPTIONS, {
      params: {
        academicYearId: params?.academicYearId,
        classId: params?.classId,
      },
    });
    return extractArray(raw).map(normalizeStudentExemption);
  },

  async assignStudentExemption(
    payload: AssignStudentExemptionPayload
  ): Promise<StudentFeeExemptionDto> {
    await ensureCsrfToken();
    const body = {
      studentId: payload.studentId,
      academicYearId: payload.academicYearId,
      exemptionType: toBackendExemptionType(payload.exemptionType),
      reason: payload.evidenceNote,
      decisionNo: null,
    };
    const raw = await apiClient.put<unknown, typeof body>(
      SCHOOL_FEE_ENDPOINTS.STUDENT_EXEMPTIONS,
      body
    );
    return normalizeStudentExemption(raw);
  },

  async listInvoices(
    params: SchoolFeeFilterParams = {}
  ): Promise<PaginatedData<StudentFeeInvoiceDto>> {
    const statusParam =
      params.status === 'EXEMPT_100' ? 'EXEMPT' : params.status || undefined;
    const res = await apiClient.getPaginated<unknown>(SCHOOL_FEE_ENDPOINTS.INVOICES, {
      params: {
        academicYearId: params.academicYearId,
        classId: params.classId,
        status: statusParam,
        search: params.q?.trim() || undefined,
        page: params.page ?? 1,
        size: params.size ?? 30,
      },
    });
    const items = (res.items ?? res.data ?? []).map(normalizeInvoice);
    return {
      data: items,
      items,
      meta: res.meta,
    };
  },

  async getInvoiceDetail(id: number): Promise<StudentFeeInvoiceDto> {
    const raw = await apiClient.get<unknown>(SCHOOL_FEE_ENDPOINTS.INVOICE_DETAIL(id));
    return normalizeInvoice(raw);
  },

  async generateInvoices(payload: GenerateInvoicesPayload): Promise<GenerateInvoicesResultDto> {
    await ensureCsrfToken();
    const body = {
      academicYearId: payload.academicYearId,
      classId: payload.classId ?? null,
      includeVoluntary: true,
    };
    const raw = await apiClient.post<unknown, typeof body>(
      SCHOOL_FEE_ENDPOINTS.GENERATE_INVOICES,
      body
    );
    const r = isRecord(raw) ? raw : {};
    return {
      createdCount: toNumber(r.createdCount),
      updatedCount: toNumber(r.updatedCount),
      totalInvoices: toNumber(r.totalInvoices),
    };
  },

  async recordPayment(
    invoiceId: number,
    payload: RecordFeePaymentPayload
  ): Promise<RecordFeePaymentResultDto> {
    await ensureCsrfToken();
    const backendMethod =
      payload.paymentMethod === 'CASH' ? 'CASH' : 'BANK_TRANSFER_RECORDED';
    const noteParts = [
      payload.payerName ? `Người nộp: ${payload.payerName}` : null,
      payload.referenceCode ? `Chứng từ: ${payload.referenceCode}` : null,
      payload.notes || null,
    ].filter(Boolean);
    const body = {
      amountVnd: Math.round(payload.amount),
      paymentMethod: backendMethod,
      paymentNote: noteParts.join(' · ') || null,
      version: payload.version,
    };
    const raw = await apiClient.post<unknown, typeof body>(
      SCHOOL_FEE_ENDPOINTS.RECORD_PAYMENT(invoiceId),
      body
    );
    const invoice = normalizeInvoice(raw);
    const latestReceipt =
      invoice.receipts[invoice.receipts.length - 1] ??
      normalizeReceipt({
        id: invoice.id,
        receiptNo: `BL-${invoice.invoiceNo}`,
        invoiceId: invoice.id,
        invoiceNo: invoice.invoiceNo,
        studentId: invoice.studentId,
        studentCode: invoice.studentCode,
        studentName: invoice.studentName,
        className: invoice.className,
        academicYearName: invoice.academicYearName,
        amountCollected: payload.amount,
        paymentMethod: backendMethod,
        payerName: payload.payerName,
        referenceCode: payload.referenceCode,
        notes: payload.notes,
      });
    return { invoice, receipt: latestReceipt };
  },

  async listClassSummaries(params?: {
    academicYearId?: number;
    classId?: number;
    homeroomOnly?: boolean;
  }): Promise<ClassFeeSummaryDto[]> {
    if (params?.homeroomOnly && params.classId != null) {
      const raw = await apiClient.get<unknown>(SCHOOL_FEE_ENDPOINTS.CLASS_DEBT(params.classId), {
        params: { academicYearId: params.academicYearId },
      });
      return [normalizeClassSummary(raw)];
    }
    const raw = await apiClient.get<unknown>(SCHOOL_FEE_ENDPOINTS.STATS, {
      params: { academicYearId: params?.academicYearId },
    });
    const list = extractArray(raw).map(normalizeClassSummary);
    return params?.classId != null
      ? list.filter((row) => row.classId === params.classId)
      : list;
  },

  async listMyInvoices(params?: {
    academicYearId?: number;
    studentId?: number;
  }): Promise<StudentFeeInvoiceDto[]> {
    const raw = await apiClient.get<unknown>(SCHOOL_FEE_ENDPOINTS.MY_INVOICES, {
      params: {
        academicYearId: params?.academicYearId,
        studentId: params?.studentId,
      },
    });
    return extractArray(raw).map(normalizeInvoice);
  },

  exportDebtSummaryExcel(params?: {
    academicYearId?: number;
    classId?: number;
  }): Promise<{ filename: string; sizeBytes: number }> {
    return downloadExcelFile(
      SCHOOL_FEE_ENDPOINTS.EXPORT_DEBT_EXCEL,
      {
        academicYearId: params?.academicYearId,
        classId: params?.classId,
      },
      `cong-no-khoan-thu-${params?.academicYearId ?? '2026-2027'}.xlsx`
    );
  },
};
