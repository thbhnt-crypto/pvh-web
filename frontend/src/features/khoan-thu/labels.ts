import type {
  ExemptionApprovalStatus,
  FeeCategory,
  FeeExemptionType,
  FeeInvoiceLineItemDto,
  FeeInvoiceStatus,
  FeePaymentMethod,
  FeeTermScope,
} from './types';

/**
 * Banner quy chế bắt buộc hiển thị cố định trên đầu phân hệ Khoản thu (KH5 mục 1 #4 & mục 2, 3)
 */
export const SIMULATION_DISCLAIMER_BANNER_TEXT =
  'Học phí công lập năm học 2026–2027 được miễn (0 ₫) theo Nghị quyết 217/2025/QH15. Số tiền minh họa — hệ thống chỉ ghi nhận thủ công, không thực hiện thanh toán trực tuyến.';

export const ACCOUNTING_ONLY_MODAL_NOTICE =
  'Chỉ ghi nhận sổ sách kế toán nội bộ — Hệ thống không kết nối cổng thanh toán trực tuyến và không tự động trích nợ tài khoản ngân hàng.';

export const FEE_CATEGORY_LABELS: Record<FeeCategory, string> = {
  TUITION: 'Học phí (miễn theo NQ 217/2025/QH15)',
  INSURANCE: 'BHYT học sinh (bắt buộc — minh họa)',
  SHARED_SERVICE: 'Dịch vụ dùng chung / thỏa thuận (minh họa)',
  VOLUNTARY: 'Khoản thu tự nguyện (minh họa)',
  COMPULSORY: 'Bắt buộc',
  COLLECTION_AGREED: 'Thu hộ - Thỏa thuận',
};

export const FEE_CATEGORY_COLORS: Record<FeeCategory, string> = {
  TUITION: 'green',
  INSURANCE: 'blue',
  SHARED_SERVICE: 'cyan',
  VOLUNTARY: 'geekblue',
  COMPULSORY: 'blue',
  COLLECTION_AGREED: 'cyan',
};

export const FEE_TERM_SCOPE_LABELS: Record<FeeTermScope, string> = {
  HK1: 'Học kỳ I',
  HK2: 'Học kỳ II',
  FULL_YEAR: 'Cả năm học',
};

export const FEE_EXEMPTION_TYPE_LABELS: Record<FeeExemptionType, string> = {
  NONE: 'Không thuộc diện miễn giảm',
  EXEMPT_100: 'Miễn 100% (hộ nghèo / đối tượng chính sách)',
  REDUCE_70: 'Giảm 70% (hộ cận nghèo / đối tượng chính sách)',
  REDUCE_50: 'Giảm 50% (hoàn cảnh khó khăn)',
  POOR_HOUSEHOLD_100: 'Hộ nghèo 100%',
  NEAR_POOR_70: 'Cận nghèo 70%',
  MARTYR_INVALID_CHILD_100: 'Con thương binh/liệt sĩ 100%',
  ORPHAN_DISABILITY_100: 'Mồ côi / Khuyết tật 100%',
  ETHNIC_MINORITY_70: 'Dân tộc thiểu số vùng khó khăn 70%',
  SIBLING_SAME_SCHOOL_50: 'Anh chị em ruột học cùng trường 50%',
  OTHER_POLICY: 'Đối tượng chính sách khác',
};

export const FEE_EXEMPTION_DEFAULT_PERCENT: Record<FeeExemptionType, number> = {
  NONE: 0,
  EXEMPT_100: 100,
  REDUCE_70: 70,
  REDUCE_50: 50,
  POOR_HOUSEHOLD_100: 100,
  NEAR_POOR_70: 70,
  MARTYR_INVALID_CHILD_100: 100,
  ORPHAN_DISABILITY_100: 100,
  ETHNIC_MINORITY_70: 70,
  SIBLING_SAME_SCHOOL_50: 50,
  OTHER_POLICY: 30,
};

export const EXEMPTION_APPROVAL_STATUS_LABELS: Record<ExemptionApprovalStatus, string> = {
  PENDING: 'Chờ BGH duyệt',
  APPROVED: 'Đã áp dụng',
  REJECTED: 'Từ chối',
};

export const EXEMPTION_APPROVAL_STATUS_COLORS: Record<ExemptionApprovalStatus, string> = {
  PENDING: 'gold',
  APPROVED: 'green',
  REJECTED: 'red',
};

export const FEE_INVOICE_STATUS_LABELS: Record<FeeInvoiceStatus, string> = {
  UNPAID: 'Chưa nộp',
  PARTIAL: 'Nộp một phần',
  PAID: 'Đã hoàn thành',
  OVERDUE: 'Quá hạn nộp',
  EXEMPT: 'Miễn 100%',
  EXEMPT_100: 'Miễn 100%',
};

export const FEE_INVOICE_STATUS_COLORS: Record<FeeInvoiceStatus, string> = {
  UNPAID: 'volcano',
  PARTIAL: 'gold',
  PAID: 'green',
  OVERDUE: 'red',
  EXEMPT: 'purple',
  EXEMPT_100: 'purple',
};

export const FEE_PAYMENT_METHOD_LABELS: Record<FeePaymentMethod, string> = {
  CASH: 'Tiền mặt tại quầy',
  BANK_TRANSFER_RECORDED: 'Chuyển khoản ngân hàng (đối soát thủ công)',
  BANK_TRANSFER: 'Chuyển khoản ngân hàng (đối soát thủ công)',
};

export const FEE_PAYMENT_METHOD_COLORS: Record<FeePaymentMethod, string> = {
  CASH: 'geekblue',
  BANK_TRANSFER_RECORDED: 'cyan',
  BANK_TRANSFER: 'cyan',
};

export function formatFeeCategory(cat: FeeCategory | string | null | undefined): string {
  if (!cat) return '—';
  return FEE_CATEGORY_LABELS[cat as FeeCategory] ?? 'Khoản thu khác';
}

export function formatFeeTermScope(scope: FeeTermScope | string | null | undefined): string {
  if (!scope) return 'Cả năm học';
  return FEE_TERM_SCOPE_LABELS[scope as FeeTermScope] ?? 'Theo kỳ học';
}

export function formatExemptionType(exType: FeeExemptionType | string | null | undefined): string {
  if (!exType) return 'Không thuộc diện miễn giảm';
  return FEE_EXEMPTION_TYPE_LABELS[exType as FeeExemptionType] ?? 'Chính sách miễn giảm';
}

export function formatExemptionApprovalStatus(
  status: ExemptionApprovalStatus | string | null | undefined
): string {
  if (!status) return 'Chờ BGH duyệt';
  return EXEMPTION_APPROVAL_STATUS_LABELS[status as ExemptionApprovalStatus] ?? 'Đang xử lý';
}

export function formatInvoiceStatus(status: FeeInvoiceStatus | string | null | undefined): string {
  if (!status) return 'Chưa nộp';
  return FEE_INVOICE_STATUS_LABELS[status as FeeInvoiceStatus] ?? 'Chưa nộp';
}

export function formatPaymentMethod(method: FeePaymentMethod | string | null | undefined): string {
  if (!method) return 'Chưa ghi nhận';
  return FEE_PAYMENT_METHOD_LABELS[method as FeePaymentMethod] ?? 'Đối soát nội bộ';
}

/**
 * Định dạng tiền tệ tiếng Việt chuẩn sạch: `1.250.000 ₫` (không phụ thuộc locale hệ điều hành)
 */
export function formatVnd(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) {
    return '0 ₫';
  }
  const rounded = Math.round(amount);
  const sign = rounded < 0 ? '-' : '';
  const digits = Math.abs(rounded).toString();
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}${grouped} ₫`;
}

export function formatDateVn(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const trimmed = isoDate.trim();
  const ymd = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (ymd) {
    return `${ymd[3]}/${ymd[2]}/${ymd[1]}`;
  }
  return trimmed;
}

export function formatDateTimeVn(isoDateTime: string | null | undefined): string {
  if (!isoDateTime) return '—';
  const trimmed = isoDateTime.trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})/.exec(trimmed);
  if (m) {
    return `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}`;
  }
  return formatDateVn(trimmed);
}

const VN_DIGITS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];

function readThreeDigits(num: number, readFullHundred: boolean): string {
  const hundred = Math.floor(num / 100);
  const ten = Math.floor((num % 100) / 10);
  const unit = num % 10;
  const parts: string[] = [];

  if (hundred > 0 || readFullHundred) {
    parts.push(`${VN_DIGITS[hundred]} trăm`);
  }

  if (ten > 1) {
    parts.push(`${VN_DIGITS[ten]} mươi`);
    if (unit === 1) {
      parts.push('mốt');
    } else if (unit === 4) {
      parts.push('tư');
    } else if (unit === 5) {
      parts.push('lăm');
    } else if (unit > 0) {
      parts.push(VN_DIGITS[unit]);
    }
  } else if (ten === 1) {
    parts.push('mười');
    if (unit === 5) {
      parts.push('lăm');
    } else if (unit > 0) {
      parts.push(VN_DIGITS[unit]);
    }
  } else if (unit > 0) {
    if (hundred > 0 || readFullHundred) {
      parts.push('lẻ');
    }
    parts.push(VN_DIGITS[unit]);
  }

  return parts.join(' ');
}

/**
 * Đọc số tiền VNĐ bằng chữ tiếng Việt phục vụ mẫu biên lai thu tiền A5/A4
 */
export function formatVndInWords(amount: number): string {
  const n = Math.max(0, Math.round(Number.isFinite(amount) ? amount : 0));
  if (n === 0) return 'Không đồng';

  const units = ['', 'nghìn', 'triệu', 'tỷ'];
  const groups: number[] = [];
  let temp = n;
  while (temp > 0) {
    groups.push(temp % 1000);
    temp = Math.floor(temp / 1000);
  }

  const segments: string[] = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const grp = groups[i];
    if (grp === 0) continue;
    const readFull = i < groups.length - 1;
    const text = readThreeDigits(grp, readFull);
    const unitLabel = units[i] ?? '';
    segments.push(unitLabel ? `${text} ${unitLabel}` : text);
  }

  const joined = segments.join(' ').trim();
  const capitalized = joined.charAt(0).toUpperCase() + joined.slice(1);
  return `${capitalized} đồng chẵn`;
}

export interface CalculatedInvoiceTotals {
  items: FeeInvoiceLineItemDto[];
  totalBaseAmount: number;
  totalExemptionAmount: number;
  netPayableAmount: number;
  paidAmount: number;
  remainingAmount: number;
  status: FeeInvoiceStatus;
}

/**
 * Tính toán chuẩn xác tổng phải thu, mức miễn giảm, thực thu, còn nợ và trạng thái phiếu báo thu
 */
export function calculateInvoiceAmounts(
  rawItems: Array<{
    id: number;
    catalogItemId: number;
    feeCode: string;
    feeName: string;
    category: FeeCategory;
    allowExemption: boolean;
    baseAmount: number;
    paidAmount?: number;
  }>,
  exemptionPercent: number,
  alreadyPaidTotal = 0
): CalculatedInvoiceTotals {
  const clampedPercent = Math.min(100, Math.max(0, Math.round(exemptionPercent)));
  let remainingPaymentPool = Math.max(0, Math.round(alreadyPaidTotal));

  const items: FeeInvoiceLineItemDto[] = rawItems.map((item) => {
    const base = Math.max(0, Math.round(item.baseAmount));
    const appliedPercent = item.allowExemption ? clampedPercent : 0;
    const exAmt = Math.round((base * appliedPercent) / 100);
    const net = Math.max(0, base - exAmt);
    const itemPaid =
      item.paidAmount !== undefined
        ? Math.min(net, Math.max(0, Math.round(item.paidAmount)))
        : Math.min(net, remainingPaymentPool);

    if (item.paidAmount === undefined) {
      remainingPaymentPool = Math.max(0, remainingPaymentPool - itemPaid);
    }

    return {
      id: item.id,
      catalogItemId: item.catalogItemId,
      feeCode: item.feeCode,
      feeName: item.feeName,
      category: item.category,
      allowExemption: item.allowExemption,
      baseAmount: base,
      exemptionPercent: appliedPercent,
      exemptionAmount: exAmt,
      netAmount: net,
      paidAmount: itemPaid,
      remainingAmount: Math.max(0, net - itemPaid),
    };
  });

  const totalBaseAmount = items.reduce((sum, r) => sum + r.baseAmount, 0);
  const totalExemptionAmount = items.reduce((sum, r) => sum + r.exemptionAmount, 0);
  const netPayableAmount = items.reduce((sum, r) => sum + r.netAmount, 0);
  const paidAmount = Math.min(
    netPayableAmount,
    alreadyPaidTotal > 0 ? Math.round(alreadyPaidTotal) : items.reduce((sum, r) => sum + r.paidAmount, 0)
  );
  const remainingAmount = Math.max(0, netPayableAmount - paidAmount);

  let status: FeeInvoiceStatus;
  if (netPayableAmount === 0 && totalBaseAmount > 0) {
    status = 'EXEMPT_100';
  } else if (remainingAmount === 0 && netPayableAmount > 0) {
    status = 'PAID';
  } else if (paidAmount > 0 && remainingAmount > 0) {
    status = 'PARTIAL';
  } else {
    status = 'UNPAID';
  }

  return {
    items,
    totalBaseAmount,
    totalExemptionAmount,
    netPayableAmount,
    paidAmount,
    remainingAmount,
    status,
  };
}
