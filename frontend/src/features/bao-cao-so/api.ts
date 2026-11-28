import { authApi } from '@/api/auth';
import { apiClient } from '@/api/client';
import { downloadExcelFile } from '@/features/diem/excelTransfer';
import type {
  CreateSdoPeriodRequest,
  SdoPeriodDetailDto,
  SdoPeriodDto,
  SdoPeriodListData,
} from './types';

export const SDO_REPORT_ENDPOINTS = {
  PERIODS: '/sdo-reports/periods',
  PERIOD_DETAIL: (id: number) => `/sdo-reports/periods/${id}`,
  LOCK_PERIOD: (id: number) => `/sdo-reports/periods/${id}/lock`,
  EXPORT_XLSX: (id: number) => `/sdo-reports/periods/${id}/export.xlsx`,
} as const;

export const sdoReportApi = {
  listPeriods(params: {
    yearId?: number;
    status?: string;
    page?: number;
    size?: number;
  }): Promise<SdoPeriodListData> {
    return apiClient.get<SdoPeriodListData>(SDO_REPORT_ENDPOINTS.PERIODS, {
      params: {
        yearId: params.yearId,
        status: params.status || undefined,
        page: params.page ?? 1,
        size: params.size ?? 50,
      },
    });
  },

  async createPeriod(payload: CreateSdoPeriodRequest): Promise<SdoPeriodDto> {
    await authApi.getCsrf();
    return apiClient.post<SdoPeriodDto, CreateSdoPeriodRequest>(
      SDO_REPORT_ENDPOINTS.PERIODS,
      payload
    );
  },

  getPeriodDetail(id: number): Promise<SdoPeriodDetailDto> {
    return apiClient.get<SdoPeriodDetailDto>(SDO_REPORT_ENDPOINTS.PERIOD_DETAIL(id));
  },

  async lockPeriod(id: number, version: number): Promise<SdoPeriodDetailDto> {
    await authApi.getCsrf();
    return apiClient.post<SdoPeriodDetailDto>(SDO_REPORT_ENDPOINTS.LOCK_PERIOD(id), { version });
  },

  exportXlsx(periodId: number, reportCode?: string): Promise<{ filename: string; sizeBytes: number }> {
    return downloadExcelFile(
      SDO_REPORT_ENDPOINTS.EXPORT_XLSX(periodId),
      reportCode ? { report: reportCode } : {},
      reportCode ? `bao-cao-so-${reportCode.toLowerCase()}.xlsx` : 'bao-cao-thong-ke-so.xlsx'
    );
  },
};
