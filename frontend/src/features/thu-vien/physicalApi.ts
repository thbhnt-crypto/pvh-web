import { apiClient } from '@/api/client';
import { ApiError, type PaginatedData } from '@/types/api';

export type BookCopyCondition = 'NEW' | 'GOOD' | 'WORN' | 'DAMAGED';
export type BookCopyStatus = 'AVAILABLE' | 'RESERVED' | 'BORROWED' | 'LOST' | 'RETIRED';
export type LibraryCardType = 'STUDENT' | 'TEACHER' | 'STAFF';
export type LibraryCardStatus = 'PENDING' | 'ACTIVE' | 'EXPIRED' | 'LOCKED' | 'REPLACED';
export type LoanRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'FULFILLED' | 'CANCELLED';
export type PhysicalLoanStatus = 'BORROWED' | 'OVERDUE' | 'RETURNED' | 'LOST';

export interface ReadingProgressDto {
  targetKey: string;
  pageIndex: number;
  totalPages?: number;
  location: string | null;
  percent: number;
  updatedAt?: string;
}

export interface DigitalLoanDto {
  id: number;
  bookId: number;
  postId: number;
  title: string;
  coverUrl?: string | null;
  borrowedAt: string;
  dueAt: string;
  returnedAt: string | null;
  status: 'ACTIVE' | 'RETURNED' | 'EXPIRED' | string;
  progress?: ReadingProgressDto | null;
}

export interface BookCopyDto {
  id: number;
  titleId?: number;
  barcode: string;
  condition: BookCopyCondition | string;
  status: BookCopyStatus | string;
  acquiredAt?: string | null;
  notes?: string | null;
}

export interface BookTitleDto {
  id: number;
  externalId?: string | null;
  isbn: string | null;
  title: string;
  authors: string | null;
  publisher: string | null;
  publishYear: number | null;
  category: string | null;
  subjectId: string | null;
  grade: number | null;
  shelfLocation: string | null;
  coverUrl: string | null;
  description: string | null;
  totalCopies: number;
  availableCopies: number;
  borrowedCopies: number;
  reservedCopies: number;
  lostOrRetiredCopies: number;
  deletedAt: string | null;
  copies?: BookCopyDto[];
}

export interface SaveBookTitlePayload {
  isbn?: string | null;
  title: string;
  authors?: string | null;
  publisher?: string | null;
  publishYear?: number | null;
  category?: string | null;
  subjectId?: string | null;
  grade?: number | null;
  shelfLocation?: string | null;
  coverUrl?: string | null;
  description?: string | null;
  initialCopies?: number;
}

export interface AddBookCopiesPayload {
  barcode?: string;
  barcodes?: string[];
  count?: number;
  condition?: BookCopyCondition;
  notes?: string | null;
}

export interface UpdateBookCopyPayload {
  condition?: BookCopyCondition;
  status?: BookCopyStatus;
  notes?: string | null;
}

export interface LibraryCardDto {
  id: number;
  cardNo: string;
  userId: number;
  fullName: string;
  userCode: string | null;
  className: string | null;
  cardType: LibraryCardType | string;
  status: LibraryCardStatus | string;
  issuedAt: string;
  expiresAt: string;
  lockedAt: string | null;
  lockedReason: string | null;
  replacedCardId: number | null;
  maxLoans: number;
  loanDays: number;
  activeLoansCount: number;
  overdueLoansCount: number;
}

export interface LoanRequestDto {
  id: number;
  titleId: number;
  bookTitle?: string;
  title?: string;
  cardId?: number | null;
  cardNo?: string | null;
  userId?: number;
  requesterName?: string;
  fullName?: string;
  className?: string | null;
  status: LoanRequestStatus | string;
  notes: string | null;
  reviewNotes?: string | null;
  createdAt?: string;
  requestedAt?: string;
  reviewedAt?: string | null;
}

export interface PhysicalLoanDto {
  id: number;
  copyId?: number;
  barcode: string;
  titleId?: number;
  bookTitle?: string;
  title?: string;
  cardId?: number;
  cardNo: string;
  userId?: number;
  borrowerName?: string;
  fullName?: string;
  className?: string | null;
  borrowedAt: string;
  dueAt: string;
  returnedAt: string | null;
  returnCondition?: BookCopyCondition | string | null;
  renewalCount?: number;
  lateDays: number;
  status: PhysicalLoanStatus | string;
  notes?: string | null;
}

export interface LibraryRuleDto {
  cardType: string;
  maxLoans: number;
  loanDays: number;
  maxRenewals: number;
  renewalDays: number;
  cardValidMonths: number;
}

export interface MyLibraryOverviewDto {
  card: LibraryCardDto | null;
  rules: LibraryRuleDto | null;
  activeLoans: PhysicalLoanDto[];
  loanHistory: PhysicalLoanDto[];
  loanRequests: LoanRequestDto[];
  digitalLoans: DigitalLoanDto[];
}

export interface LibraryCardDetailDto {
  card: LibraryCardDto;
  activeLoans: PhysicalLoanDto[];
  loanHistory: PhysicalLoanDto[];
}

export interface LibraryAdminDashboardDto {
  physicalTitlesCount?: number;
  totalTitles?: number;
  totalCopies?: number;
  availableCopies?: number;
  borrowedCopies?: number;
  lostOrRetiredCopies?: number;
  digitalBooksCount?: number;
  textbooksCount?: number;
  resourcesCount?: number;
  activeCardsCount?: number;
  lockedCardsCount?: number;
  expiredCardsCount?: number;
  pendingRequestsCount?: number;
  overdueLoansCount?: number;
  cardsByStatus?: Record<string, number>;
  [key: string]: unknown;
}

export interface DailyMaintenanceResult {
  overdueMarked: number;
  cardsExpired: number;
  remindersSent: number;
}

export const COPY_CONDITION_LABELS: Record<string, string> = {
  NEW: 'Mới (100%)',
  GOOD: 'Tốt',
  WORN: 'Cũ / Sờn bìa',
  DAMAGED: 'Hư hỏng',
};

export const COPY_STATUS_LABELS: Record<string, string> = {
  AVAILABLE: 'Sẵn sàng mượn',
  RESERVED: 'Đang giữ chỗ',
  BORROWED: 'Đang cho mượn',
  LOST: 'Mất sách',
  RETIRED: 'Đã thanh lý',
};

export const COPY_STATUS_COLORS: Record<string, string> = {
  AVAILABLE: 'success',
  RESERVED: 'gold',
  BORROWED: 'processing',
  LOST: 'error',
  RETIRED: 'default',
};

export const CARD_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Chờ kích hoạt',
  ACTIVE: 'Đang hoạt động',
  EXPIRED: 'Đã hết hạn',
  LOCKED: 'Đang bị khóa',
  REPLACED: 'Đã hủy (Cấp lại)',
};

export const CARD_STATUS_COLORS: Record<string, string> = {
  PENDING: 'gold',
  ACTIVE: 'success',
  EXPIRED: 'warning',
  LOCKED: 'error',
  REPLACED: 'default',
};

export const LOAN_STATUS_LABELS: Record<string, string> = {
  BORROWED: 'Đang mượn',
  OVERDUE: 'Quá hạn trả',
  RETURNED: 'Đã trả sách',
  LOST: 'Báo mất',
  PENDING: 'Chờ duyệt',
  APPROVED: 'Đã duyệt (Chờ nhận tại quầy)',
  REJECTED: 'Từ chối',
  FULFILLED: 'Đã giao sách',
  CANCELLED: 'Đã hủy',
};

export const LOAN_STATUS_COLORS: Record<string, string> = {
  BORROWED: 'processing',
  OVERDUE: 'error',
  RETURNED: 'success',
  LOST: 'volcano',
  PENDING: 'gold',
  APPROVED: 'cyan',
  REJECTED: 'error',
  FULFILLED: 'success',
  CANCELLED: 'default',
};

const BUSINESS_ERROR_HINTS: Record<string, string> = {
  LIBRARY_CARD_NOT_FOUND: 'Không tìm thấy mã thẻ thư viện hoặc bạn đọc chưa được cấp thẻ.',
  LIBRARY_CARD_LOCKED: 'Thẻ thư viện đang bị khóa — không thể đăng ký hoặc mượn sách mới.',
  LIBRARY_CARD_EXPIRED: 'Thẻ thư viện đã hết hạn sử dụng — vui lòng gia hạn thẻ trước khi mượn.',
  LIBRARY_CARD_REPLACED: 'Thẻ cũ đã bị vô hiệu hoàn toàn do cấp lại thẻ mới — vui lòng dùng mã thẻ mới.',
  LIBRARY_MAX_LOANS_EXCEEDED: 'Đã vượt quá số sách mượn tối đa theo quy định của loại thẻ.',
  LIBRARY_COPY_UNAVAILABLE: 'Bản sách này hiện đang có người mượn, đã mất hoặc đã thanh lý.',
  LIBRARY_RENEWAL_LIMIT_REACHED: 'Đã hết số lần gia hạn cho phép hoặc lượt mượn đã quá hạn.',
};

export function formatLibraryBusinessError(err: unknown): string {
  if (err instanceof ApiError) {
    const rawDetail = `${err.message || ''} ${err.detail || ''} ${err.title || ''}`;
    for (const [code, vnMessage] of Object.entries(BUSINESS_ERROR_HINTS)) {
      if (rawDetail.includes(code)) {
        return err.message && !err.message.includes(code)
          ? `${vnMessage} (${err.message})`
          : vnMessage;
      }
    }
    return err.message || err.detail || 'Thao tác thư viện không thành công.';
  }
  if (err instanceof Error) return err.message;
  return 'Thao tác thư viện không thành công.';
}

export function formatLibraryShortDate(value: string | null | undefined): string {
  if (!value) return '—';
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (isoMatch) return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  const ts = Date.parse(value);
  if (!Number.isFinite(ts)) return value;
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(ts));
}

async function getFlexiblePage<T>(
  path: string,
  params: Record<string, string | number | boolean | undefined | null>,
  page = 1,
  size = 20
): Promise<PaginatedData<T>> {
  const apiPage = Math.max(0, page - 1);
  const res = await apiClient.getPaginated<T>(path, {
    params: { ...params, page: apiPage, size },
  });
  return {
    ...res,
    meta: { ...res.meta, page },
  };
}

export const schoolLibraryApi = {
  // Phần 2: Mượn sách số & Tiến độ đọc theo tài khoản trường
  async listMyDigitalLoans(): Promise<DigitalLoanDto[]> {
    const data = await apiClient.get<DigitalLoanDto[]>('/library/digital-loans');
    return Array.isArray(data) ? data : [];
  },

  async borrowDigitalBook(postId: number): Promise<DigitalLoanDto> {
    return apiClient.post<DigitalLoanDto, { postId: number }>('/library/digital-loans', {
      postId,
    });
  },

  async returnDigitalLoan(loanId: number): Promise<DigitalLoanDto> {
    return apiClient.post<DigitalLoanDto>(`/library/digital-loans/${loanId}/return`);
  },

  async getReadingProgress(targetKey: string): Promise<ReadingProgressDto | null> {
    try {
      return await apiClient.get<ReadingProgressDto>(
        `/library/reading-progress/${encodeURIComponent(targetKey)}`
      );
    } catch (err) {
      if (err instanceof ApiError && (err.status === 404 || err.status === 401)) {
        return null;
      }
      throw err;
    }
  },

  async saveReadingProgress(
    targetKey: string,
    payload: { pageIndex: number; totalPages: number; location: string }
  ): Promise<ReadingProgressDto> {
    return apiClient.put<
      ReadingProgressDto,
      { pageIndex: number; totalPages: number; location: string }
    >(`/library/reading-progress/${encodeURIComponent(targetKey)}`, payload);
  },

  // Phần 3.1: Đầu sách giấy & Bản sách vật lý
  async listPhysicalTitles(params: {
    q?: string;
    category?: string;
    grade?: number;
    subjectId?: string;
    availableOnly?: boolean;
    includeDeleted?: boolean;
    page?: number;
    size?: number;
  } = {}): Promise<PaginatedData<BookTitleDto>> {
    return getFlexiblePage<BookTitleDto>(
      '/library/physical/titles',
      {
        q: params.q?.trim() || undefined,
        category: params.category || undefined,
        grade: params.grade,
        subjectId: params.subjectId || undefined,
        availableOnly: params.availableOnly,
        includeDeleted: params.includeDeleted,
      },
      params.page ?? 1,
      params.size ?? 20
    );
  },

  async getPhysicalTitleDetail(titleId: number): Promise<BookTitleDto> {
    return apiClient.get<BookTitleDto>(`/library/physical/titles/${titleId}`);
  },

  async createPhysicalTitle(payload: SaveBookTitlePayload): Promise<BookTitleDto> {
    return apiClient.post<BookTitleDto, SaveBookTitlePayload>('/library/physical/titles', payload);
  },

  async updatePhysicalTitle(titleId: number, payload: SaveBookTitlePayload): Promise<BookTitleDto> {
    return apiClient.put<BookTitleDto, SaveBookTitlePayload>(
      `/library/physical/titles/${titleId}`,
      payload
    );
  },

  async deletePhysicalTitle(titleId: number): Promise<void> {
    await apiClient.delete(`/library/physical/titles/${titleId}`);
  },

  async addPhysicalCopies(
    titleId: number,
    payload: AddBookCopiesPayload
  ): Promise<BookCopyDto[] | BookTitleDto> {
    return apiClient.post<BookCopyDto[] | BookTitleDto, AddBookCopiesPayload>(
      `/library/physical/titles/${titleId}/copies`,
      payload
    );
  },

  async updatePhysicalCopy(copyId: number, payload: UpdateBookCopyPayload): Promise<BookCopyDto> {
    return apiClient.put<BookCopyDto, UpdateBookCopyPayload>(
      `/library/physical/copies/${copyId}`,
      payload
    );
  },

  // Phần 3.2: Thẻ thư viện & "Thẻ & sách của tôi"
  async getMyOverview(): Promise<MyLibraryOverviewDto> {
    const raw = await apiClient.get<Partial<MyLibraryOverviewDto>>('/library/me/overview');
    return {
      card: raw?.card ?? null,
      rules: raw?.rules ?? null,
      activeLoans: Array.isArray(raw?.activeLoans) ? raw.activeLoans : [],
      loanHistory: Array.isArray(raw?.loanHistory) ? raw.loanHistory : [],
      loanRequests: Array.isArray(raw?.loanRequests) ? raw.loanRequests : [],
      digitalLoans: Array.isArray(raw?.digitalLoans) ? raw.digitalLoans : [],
    };
  },

  async listCards(params: {
    q?: string;
    status?: string;
    cardType?: string;
    classId?: number;
    page?: number;
    size?: number;
  } = {}): Promise<PaginatedData<LibraryCardDto>> {
    return getFlexiblePage<LibraryCardDto>(
      '/library/cards',
      {
        q: params.q?.trim() || undefined,
        status: params.status || undefined,
        cardType: params.cardType || undefined,
        classId: params.classId,
      },
      params.page ?? 1,
      params.size ?? 20
    );
  },

  async getCardDetail(cardId: number): Promise<LibraryCardDetailDto> {
    const raw = await apiClient.get<LibraryCardDetailDto | LibraryCardDto>(
      `/library/cards/${cardId}`
    );
    if (raw && 'card' in raw) {
      return {
        card: raw.card,
        activeLoans: Array.isArray(raw.activeLoans) ? raw.activeLoans : [],
        loanHistory: Array.isArray(raw.loanHistory) ? raw.loanHistory : [],
      };
    }
    return {
      card: raw as LibraryCardDto,
      activeLoans: [],
      loanHistory: [],
    };
  },

  async issueCard(payload: {
    userId: number;
    cardType?: LibraryCardType;
    cardNo?: string;
  }): Promise<LibraryCardDto> {
    return apiClient.post<LibraryCardDto, typeof payload>('/library/cards', payload);
  },

  async renewCard(cardId: number): Promise<LibraryCardDto> {
    return apiClient.post<LibraryCardDto>(`/library/cards/${cardId}/renew`);
  },

  async lockCard(cardId: number, reason: string): Promise<LibraryCardDto> {
    return apiClient.post<LibraryCardDto, { reason: string }>(`/library/cards/${cardId}/lock`, {
      reason: reason.trim(),
    });
  },

  async unlockCard(cardId: number): Promise<LibraryCardDto> {
    return apiClient.post<LibraryCardDto>(`/library/cards/${cardId}/unlock`);
  },

  async reissueCard(cardId: number, reason: string): Promise<LibraryCardDto> {
    return apiClient.post<LibraryCardDto, { reason: string }>(`/library/cards/${cardId}/reissue`, {
      reason: reason.trim(),
    });
  },

  // Phần 3.3: Đăng ký mượn, Quầy mượn/trả, Quá hạn & Tác vụ hằng ngày
  async createLoanRequest(titleId: number, notes?: string): Promise<LoanRequestDto> {
    return apiClient.post<LoanRequestDto, { titleId: number; notes?: string }>(
      '/library/loan-requests',
      {
        titleId,
        notes: notes?.trim() || undefined,
      }
    );
  },

  async cancelLoanRequest(requestId: number): Promise<LoanRequestDto> {
    return apiClient.post<LoanRequestDto>(`/library/loan-requests/${requestId}/cancel`);
  },

  async listLoanRequests(params: {
    status?: string;
    q?: string;
    page?: number;
    size?: number;
  } = {}): Promise<PaginatedData<LoanRequestDto>> {
    return getFlexiblePage<LoanRequestDto>(
      '/library/loan-requests',
      {
        status: params.status || undefined,
        q: params.q?.trim() || undefined,
      },
      params.page ?? 1,
      params.size ?? 20
    );
  },

  async reviewLoanRequest(
    requestId: number,
    action: 'APPROVE' | 'REJECT',
    notes?: string
  ): Promise<LoanRequestDto> {
    return apiClient.put<LoanRequestDto, { action: 'APPROVE' | 'REJECT'; notes?: string }>(
      `/library/loan-requests/${requestId}/review`,
      {
        action,
        notes: notes?.trim() || undefined,
      }
    );
  },

  async checkoutAtDesk(payload: {
    cardNo: string;
    barcode: string;
    requestId?: number;
  }): Promise<PhysicalLoanDto> {
    return apiClient.post<PhysicalLoanDto, typeof payload>('/library/circulation/checkout', {
      cardNo: payload.cardNo.trim(),
      barcode: payload.barcode.trim(),
      requestId: payload.requestId,
    });
  },

  async returnAtDesk(payload: {
    barcode: string;
    returnCondition: BookCopyCondition;
    returnedAt?: string;
    notes?: string;
  }): Promise<PhysicalLoanDto> {
    return apiClient.post<PhysicalLoanDto, typeof payload>('/library/circulation/return', {
      barcode: payload.barcode.trim(),
      returnCondition: payload.returnCondition,
      returnedAt: payload.returnedAt || undefined,
      notes: payload.notes?.trim() || undefined,
    });
  },

  async renewPhysicalLoan(loanId: number): Promise<PhysicalLoanDto> {
    return apiClient.post<PhysicalLoanDto>(`/library/loans/${loanId}/renew`);
  },

  async reportLostLoan(loanId: number, notes?: string): Promise<PhysicalLoanDto> {
    return apiClient.post<PhysicalLoanDto, { notes?: string }>(
      `/library/loans/${loanId}/report-lost`,
      {
        notes: notes?.trim() || undefined,
      }
    );
  },

  async listLoans(params: {
    status?: string;
    overdueOnly?: boolean;
    cardNo?: string;
    userId?: number;
    studentId?: number;
    q?: string;
    page?: number;
    size?: number;
  } = {}): Promise<PaginatedData<PhysicalLoanDto>> {
    return getFlexiblePage<PhysicalLoanDto>(
      '/library/loans',
      {
        status: params.status || undefined,
        overdueOnly: params.overdueOnly,
        cardNo: params.cardNo?.trim() || undefined,
        userId: params.userId,
        studentId: params.studentId,
        q: params.q?.trim() || undefined,
      },
      params.page ?? 1,
      params.size ?? 20
    );
  },

  async getAdminDashboard(): Promise<LibraryAdminDashboardDto> {
    const raw = await apiClient.get<LibraryAdminDashboardDto>('/library/admin/dashboard');
    const phys = (raw?.physical as Record<string, number | undefined> | undefined) ?? {};
    return {
      ...raw,
      totalCopies: raw?.totalCopies ?? phys.total_copies ?? phys.totalCopies ?? 0,
      availableCopies: raw?.availableCopies ?? phys.available_copies ?? phys.availableCopies ?? 0,
      borrowedCopies: raw?.borrowedCopies ?? phys.borrowed_copies ?? phys.borrowedCopies ?? 0,
      pendingRequestsCount:
        raw?.pendingRequestsCount ??
        (typeof raw?.pendingRequests === 'number' ? raw.pendingRequests : 0),
      overdueLoansCount:
        raw?.overdueLoansCount ??
        (typeof raw?.overdueLoans === 'number' ? raw.overdueLoans : 0),
    };
  },

  async runDailyMaintenance(): Promise<DailyMaintenanceResult> {
    return apiClient.post<DailyMaintenanceResult>('/library/maintenance/run-daily');
  },
};
