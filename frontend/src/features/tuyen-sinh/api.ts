import { apiClient } from '@/api/client';
import type { NormalizedExcelPreview } from '@/features/diem/ExcelImportModal';
import { buildQueryUrl, downloadExcelFile, postExcelMultipart } from '@/features/diem/excelTransfer';
import { ApiError } from '@/types/api';
import type {
  AdmissionApplication,
  AdmissionCampaign,
  AdmissionImportConfirmDto,
  AdmissionImportPreviewDto,
  AdmissionNewsType,
  AdmissionSyncLog,
  AdmissionSyncResult,
  ApplicationListParams,
  ApprovePlacementPayload,
  ClassExportFormat,
  CloseEnrollmentResult,
  CompleteAdmissionPayload,
  CompleteAdmissionResult,
  CreateAdmissionCampaignPayload,
  DeleteCampaignResponse,
  MyPublishedClass,
  PlacementPlan,
  PublicAdmissionNewsItem,
  PublicChoicesPayload,
  PublicLookupResponse,
  PublicNewsSyncResult,
  QueueLookupNotificationsResult,
  UpdateApplicationChoicesPayload,
  UpdateEnrollmentPayload,
  UpdatePlacementConstraintsPayload,
  UpdatePlacementPayload,
} from './types';

// ============================================================================
// HẰNG ĐƯỜNG DẪN REST KHỚP 100% HỢP ĐỒNG `contracts/TUYENSINH-KETCHUYEN-API.md`
// ============================================================================

export const ADMISSION_API_ENDPOINTS = {
  campaigns: '/admission/campaigns',
  campaignDetail: (campaignId: number) => `/admission/campaigns/${campaignId}`,
  applications: (campaignId: number) => `/admission/campaigns/${campaignId}/applications`,
  excelTemplate: (campaignId: number) => `/admission/campaigns/${campaignId}/import/template`,
  excelPreview: (campaignId: number) => `/admission/campaigns/${campaignId}/import/preview`,
  excelConfirm: (campaignId: number) => `/admission/campaigns/${campaignId}/import/confirm`,
  syncSource: (campaignId: number) => `/admission/campaigns/${campaignId}/sync`,
  syncLogs: (campaignId: number) => `/admission/campaigns/${campaignId}/sync-logs`,
  lookupNotifications: (campaignId: number) =>
    `/admission/campaigns/${campaignId}/lookup-notifications`,
  applicationEnrollment: (campaignId: number, applicationId: number) =>
    `/admission/campaigns/${campaignId}/applications/${applicationId}/enrollment`,
  closeEnrollment: (campaignId: number) => `/admission/campaigns/${campaignId}/close-enrollment`,
  applicationChoices: (campaignId: number, applicationId: number) =>
    `/admission/campaigns/${campaignId}/applications/${applicationId}/choices`,
  applicationPlacementConstraints: (campaignId: number, applicationId: number) =>
    `/admission/campaigns/${campaignId}/applications/${applicationId}/placement-constraints`,
  placement: (campaignId: number) => `/admission/campaigns/${campaignId}/placement`,
  placementPreview: (campaignId: number) => `/admission/campaigns/${campaignId}/placement/preview`,
  placementApprove: (campaignId: number) => `/admission/campaigns/${campaignId}/placement/approve`,
  completeCampaign: (campaignId: number) => `/admission/campaigns/${campaignId}/complete`,
  classesExport: (campaignId: number) => `/admission/campaigns/${campaignId}/classes/export`,
  myClasses: '/admission/my-classes',
  newsSync: '/admission/news/sync',
} as const;

export const PUBLIC_ADMISSION_API_ENDPOINTS = {
  csrf: '/auth/csrf',
  lookup: '/public/admission/lookup',
  confirm: '/public/admission/confirm',
  choices: '/public/admission/choices',
  news: '/public/admission/news',
} as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Gỡ vỏ `{ data: ... }` theo quy ước `TUYENSINH-KETCHUYEN-API.md` (kể cả khi response không kèm `success`).
 */
function unwrapData<T>(raw: unknown): T {
  if (
    isRecord(raw) &&
    'data' in raw &&
    raw.data !== undefined &&
    Object.keys(raw).every(
      (k) => k === 'data' || k === 'meta' || k === 'message' || k === 'timestamp' || k === 'success'
    )
  ) {
    return raw.data as T;
  }
  return raw as T;
}

function unwrapArray<T>(raw: unknown): T[] {
  const inner = unwrapData<unknown>(raw);
  if (Array.isArray(inner)) return inner as T[];
  if (isRecord(inner) && Array.isArray(inner.items)) return inner.items as T[];
  return [];
}

function normalizeOffer<T extends { remaining?: number; remainingQuota?: number | null }>(o: T): T {
  if (typeof o.remainingQuota !== 'number' && typeof o.remaining === 'number') {
    return { ...o, remainingQuota: o.remaining };
  }
  return o;
}

function normalizeCampaign(c: AdmissionCampaign): AdmissionCampaign {
  return {
    ...c,
    offers: Array.isArray(c.offers)
      ? c.offers.map((o) =>
          normalizeOffer(o as AdmissionCampaign['offers'][number] & { remaining?: number })
        )
      : [],
  };
}

function normalizePublicLookup(r: PublicLookupResponse): PublicLookupResponse {
  return {
    ...r,
    offers: Array.isArray(r.offers)
      ? r.offers.map((o) =>
          normalizeOffer(o as PublicLookupResponse['offers'][number] & { remaining?: number })
        )
      : [],
  };
}

/**
 * Đảm bảo đã có cookie `XSRF-TOKEN` trước khi gọi 3 thao tác công khai POST (lookup/confirm/choices).
 * Không bao giờ đưa `lookupCode` vào URL.
 */
async function ensurePublicCsrfCookie(): Promise<void> {
  if (typeof document === 'undefined' || document.cookie.includes('XSRF-TOKEN=')) {
    return;
  }
  try {
    await fetch(`/api/v1${PUBLIC_ADMISSION_API_ENDPOINTS.csrf}`, {
      method: 'GET',
      credentials: 'include',
    });
  } catch {
    // Bỏ qua lỗi mạng prefetch CSRF để request chính báo lỗi chuẩn
  }
}

/**
 * Lớp gọi API Tuyển sinh lớp 10 thật (`/api/v1/admission/*` & `/api/v1/public/admission/*`).
 * TUYỆT ĐỐI KHÔNG tự chuyển sang dữ liệu giả trong runtime thật: mọi lỗi HTTP / kết nối đều ném nguyên vẹn.
 */
export const admissionApi = {
  // --- Bước 1: Đợt tuyển sinh & chỉ tiêu ---
  async listCampaigns(): Promise<AdmissionCampaign[]> {
    const raw = await apiClient.get<unknown>(ADMISSION_API_ENDPOINTS.campaigns);
    return unwrapArray<AdmissionCampaign>(raw).map(normalizeCampaign);
  },

  async getCampaign(campaignId: number): Promise<AdmissionCampaign> {
    const raw = await apiClient.get<unknown>(ADMISSION_API_ENDPOINTS.campaignDetail(campaignId));
    return normalizeCampaign(unwrapData<AdmissionCampaign>(raw));
  },

  async createCampaign(payload: CreateAdmissionCampaignPayload): Promise<AdmissionCampaign> {
    const raw = await apiClient.post<unknown, CreateAdmissionCampaignPayload>(
      ADMISSION_API_ENDPOINTS.campaigns,
      payload
    );
    return normalizeCampaign(unwrapData<AdmissionCampaign>(raw));
  },

  async deleteSimulationCampaign(campaignId: number): Promise<DeleteCampaignResponse> {
    const raw = await apiClient.delete<unknown>(ADMISSION_API_ENDPOINTS.campaignDetail(campaignId));
    return unwrapData<DeleteCampaignResponse>(raw);
  },

  // --- Bước 2: Nguồn dữ liệu trúng tuyển (Excel + K2 AdmissionSource API + Thông báo mã tra cứu) ---
  downloadImportTemplateExcel(campaignId: number, sample = false) {
    return downloadExcelFile(
      ADMISSION_API_ENDPOINTS.excelTemplate(campaignId),
      { sample },
      `mau-danh-sach-trung-tuyen-lop-10-dot-${campaignId}${sample ? '-mau-2027' : ''}.xlsx`
    );
  },

  async previewImportExcel(
    campaignId: number,
    file: File
  ): Promise<NormalizedExcelPreview<AdmissionImportPreviewDto>> {
    const fd = new FormData();
    fd.append('file', file);

    const dto = await postExcelMultipart<AdmissionImportPreviewDto>(
      ADMISSION_API_ENDPOINTS.excelPreview(campaignId),
      fd
    );

    const rows = (dto.rows ?? []).map((r, idx) => {
      const identifier =
        [r.applicationCode, r.examNumber ? `SBD ${r.examNumber}` : null]
          .filter(Boolean)
          .join(' · ') || '—';

      return {
        key: `${r.rowNumber ?? idx}-${r.applicationCode ?? r.examNumber ?? idx}`,
        rowNumber: r.rowNumber ?? idx + 2,
        identifier,
        label: r.fullName ?? '',
        summary: r.valid ? 'Hồ sơ hợp lệ theo định dạng Sở GD&ĐT' : 'Có lỗi dữ liệu cần kiểm tra',
        valid: Boolean(r.valid),
        errors: r.errors ?? [],
      };
    });

    const errorCount = dto.errorRowCount ?? rows.filter((r) => !r.valid).length;
    const totalRows = dto.totalRows ?? rows.length;
    const validCount = dto.validRowCount ?? rows.filter((r) => r.valid).length;
    const globalErrors = dto.fileErrors ?? [];

    return {
      valid: Boolean(
        dto.valid && dto.canImport !== false && errorCount === 0 && globalErrors.length === 0
      ),
      totalRows,
      validCount,
      errorCount,
      globalErrors,
      rows,
      previewToken: dto.previewToken,
      raw: dto,
    };
  },

  async confirmImportExcel(
    campaignId: number,
    file: File,
    preview: NormalizedExcelPreview<AdmissionImportPreviewDto>
  ): Promise<{ summaryMessage: string }> {
    const fd = new FormData();
    fd.append('file', file);
    if (preview.previewToken) {
      fd.append('previewToken', preview.previewToken);
    }

    const res = await postExcelMultipart<AdmissionImportConfirmDto>(
      ADMISSION_API_ENDPOINTS.excelConfirm(campaignId),
      fd
    );

    const inserted = res.inserted ?? preview.validCount;
    const duplicates = res.duplicates ?? 0;
    const dupNote = duplicates > 0 ? ` (bỏ qua ${duplicates} hồ sơ trùng mã/SBD)` : '';

    return {
      summaryMessage: `Đã nhập danh sách trúng tuyển thành công: +${inserted} hồ sơ${dupNote}.`,
    };
  },

  async syncFromDepartmentApi(campaignId: number): Promise<AdmissionSyncResult> {
    const raw = await apiClient.post<unknown>(ADMISSION_API_ENDPOINTS.syncSource(campaignId));
    return unwrapData<AdmissionSyncResult>(raw);
  },

  async listSyncLogs(campaignId: number): Promise<AdmissionSyncLog[]> {
    const raw = await apiClient.get<unknown>(ADMISSION_API_ENDPOINTS.syncLogs(campaignId));
    return unwrapArray<AdmissionSyncLog>(raw);
  },

  async queueLookupNotifications(campaignId: number): Promise<QueueLookupNotificationsResult> {
    const raw = await apiClient.post<unknown>(
      ADMISSION_API_ENDPOINTS.lookupNotifications(campaignId)
    );
    return unwrapData<QueueLookupNotificationsResult>(raw);
  },

  // --- Bước 2, 3 & 4: Danh sách hồ sơ, Tiếp nhận hồ sơ giấy, Đóng hạn, Nguyện vọng & Ràng buộc ---
  async listApplications(
    campaignId: number,
    params: ApplicationListParams = {}
  ): Promise<AdmissionApplication[]> {
    const raw = await apiClient.get<unknown>(ADMISSION_API_ENDPOINTS.applications(campaignId), {
      params: {
        status: params.status || undefined,
      },
    });
    const list = unwrapArray<AdmissionApplication>(raw);
    const keyword = params.q?.trim().toLowerCase();
    if (!keyword) return list;
    return list.filter(
      (item) =>
        item.fullName.toLowerCase().includes(keyword) ||
        item.applicationCode.toLowerCase().includes(keyword) ||
        item.examNumber.toLowerCase().includes(keyword) ||
        item.middleSchool.toLowerCase().includes(keyword)
    );
  },

  async updateApplicationEnrollment(
    campaignId: number,
    applicationId: number,
    payload: UpdateEnrollmentPayload
  ): Promise<AdmissionApplication> {
    const raw = await apiClient.put<unknown, UpdateEnrollmentPayload>(
      ADMISSION_API_ENDPOINTS.applicationEnrollment(campaignId, applicationId),
      payload
    );
    return unwrapData<AdmissionApplication>(raw);
  },

  async closeEnrollment(campaignId: number): Promise<CloseEnrollmentResult> {
    const raw = await apiClient.post<unknown>(ADMISSION_API_ENDPOINTS.closeEnrollment(campaignId));
    return unwrapData<CloseEnrollmentResult>(raw);
  },

  async updateApplicationChoices(
    campaignId: number,
    applicationId: number,
    payload: UpdateApplicationChoicesPayload
  ): Promise<AdmissionApplication> {
    const raw = await apiClient.put<unknown, UpdateApplicationChoicesPayload>(
      ADMISSION_API_ENDPOINTS.applicationChoices(campaignId, applicationId),
      payload
    );
    return unwrapData<AdmissionApplication>(raw);
  },

  async updatePlacementConstraints(
    campaignId: number,
    applicationId: number,
    payload: UpdatePlacementConstraintsPayload
  ): Promise<AdmissionApplication> {
    const raw = await apiClient.put<unknown, UpdatePlacementConstraintsPayload>(
      ADMISSION_API_ENDPOINTS.applicationPlacementConstraints(campaignId, applicationId),
      payload
    );
    return unwrapData<AdmissionApplication>(raw);
  },

  // --- Bước 5: Xếp lớp tự động, chỉnh tay & Ban Giám hiệu phê duyệt ---
  async getPlacementPlan(campaignId: number): Promise<PlacementPlan | null> {
    const raw = await apiClient.get<unknown>(ADMISSION_API_ENDPOINTS.placement(campaignId));
    const plan = unwrapData<PlacementPlan | null>(raw);
    return plan ?? null;
  },

  async previewPlacement(campaignId: number): Promise<PlacementPlan> {
    const raw = await apiClient.post<unknown>(
      ADMISSION_API_ENDPOINTS.placementPreview(campaignId)
    );
    return unwrapData<PlacementPlan>(raw);
  },

  async updatePlacement(
    campaignId: number,
    payload: UpdatePlacementPayload
  ): Promise<PlacementPlan> {
    const raw = await apiClient.put<unknown, UpdatePlacementPayload>(
      ADMISSION_API_ENDPOINTS.placement(campaignId),
      payload
    );
    return unwrapData<PlacementPlan>(raw);
  },

  async approvePlacement(
    campaignId: number,
    payload: ApprovePlacementPayload
  ): Promise<PlacementPlan> {
    const raw = await apiClient.post<unknown, ApprovePlacementPayload>(
      ADMISSION_API_ENDPOINTS.placementApprove(campaignId),
      payload
    );
    return unwrapData<PlacementPlan>(raw);
  },

  // --- Bước 6: Hoàn tất sinh mã HS, Xuất Excel / In A4 / In thẻ HS & GVCN xem lớp ---
  async completeCampaign(
    campaignId: number,
    payload: CompleteAdmissionPayload
  ): Promise<CompleteAdmissionResult> {
    const raw = await apiClient.post<unknown, CompleteAdmissionPayload>(
      ADMISSION_API_ENDPOINTS.completeCampaign(campaignId),
      payload
    );
    return unwrapData<CompleteAdmissionResult>(raw);
  },

  exportClassesExcel(campaignId: number) {
    return downloadExcelFile(
      ADMISSION_API_ENDPOINTS.classesExport(campaignId),
      { format: 'xlsx' },
      `danh-sach-lop-10-dot-${campaignId}.xlsx`
    );
  },

  async fetchClassesExportHtml(
    campaignId: number,
    format: Extract<ClassExportFormat, 'print' | 'cards'>
  ): Promise<string> {
    const url = buildQueryUrl(ADMISSION_API_ENDPOINTS.classesExport(campaignId), { format });
    const res = await fetch(url, {
      method: 'GET',
      credentials: 'include',
      headers: { Accept: 'text/html, application/xhtml+xml' },
    });
    if (!res.ok) {
      throw new ApiError(res.status, 'Không thể tải bản in danh sách lớp từ máy chủ.');
    }
    return res.text();
  },

  async getMyClasses(): Promise<MyPublishedClass[]> {
    const raw = await apiClient.get<unknown>(ADMISSION_API_ENDPOINTS.myClasses);
    return unwrapArray<MyPublishedClass>(raw);
  },

  // --- Cổng công khai & Tin Sở GD&ĐT (K1) ---
  async lookupPublicByCode(lookupCode: string): Promise<PublicLookupResponse> {
    await ensurePublicCsrfCookie();
    const raw = await apiClient.post<unknown, { lookupCode: string }>(
      PUBLIC_ADMISSION_API_ENDPOINTS.lookup,
      { lookupCode: lookupCode.trim() }
    );
    return normalizePublicLookup(unwrapData<PublicLookupResponse>(raw));
  },

  async confirmPublicAdmission(lookupCode: string): Promise<PublicLookupResponse> {
    await ensurePublicCsrfCookie();
    const raw = await apiClient.post<unknown, { lookupCode: string }>(
      PUBLIC_ADMISSION_API_ENDPOINTS.confirm,
      { lookupCode: lookupCode.trim() }
    );
    return normalizePublicLookup(unwrapData<PublicLookupResponse>(raw));
  },

  async submitPublicChoices(payload: PublicChoicesPayload): Promise<PublicLookupResponse> {
    await ensurePublicCsrfCookie();
    const raw = await apiClient.post<unknown, PublicChoicesPayload>(
      PUBLIC_ADMISSION_API_ENDPOINTS.choices,
      {
        ...payload,
        lookupCode: payload.lookupCode.trim(),
      }
    );
    return normalizePublicLookup(unwrapData<PublicLookupResponse>(raw));
  },

  async getPublicNews(params?: {
    year?: number;
    type?: AdmissionNewsType;
  }): Promise<PublicAdmissionNewsItem[]> {
    const raw = await apiClient.get<unknown>(PUBLIC_ADMISSION_API_ENDPOINTS.news, {
      params: {
        year: params?.year,
        type: params?.type,
      },
    });
    return unwrapArray<PublicAdmissionNewsItem>(raw);
  },

  async syncPublicNews(): Promise<PublicNewsSyncResult> {
    const raw = await apiClient.post<unknown>(ADMISSION_API_ENDPOINTS.newsSync);
    return unwrapData<PublicNewsSyncResult>(raw);
  },
};
