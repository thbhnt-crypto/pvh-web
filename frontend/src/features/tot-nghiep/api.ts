import { authApi } from '@/api/auth';
import { apiClient } from '@/api/client';
import { downloadExcelFile } from '@/features/diem/excelTransfer';
import { ApiError } from '@/types/api';
import type {
  CreateGraduationExamPayload,
  GraduationCandidateDto,
  GraduationCountsDto,
  GraduationExamDto,
  MyGraduationRegistrationDto,
  RecordDecisionsPayload,
  RecordExamResultPayload,
  RegisterElectivesPayload,
  VerifyCandidatePayload,
} from './types';

export const GRADUATION_ENDPOINTS = {
  EXAMS: '/graduation/exams',
  MY_REGISTRATIONS: '/graduation/my-registrations',
  GENERATE_CANDIDATES: (examId: number) => `/graduation/exams/${examId}/candidates/generate`,
  CANDIDATES: (examId: number) => `/graduation/exams/${examId}/candidates`,
  CANDIDATE_DETAIL: (examId: number, studentId: number) =>
    `/graduation/exams/${examId}/candidates/${studentId}`,
  REGISTER: (examId: number, studentId: number) =>
    `/graduation/exams/${examId}/candidates/${studentId}/registration`,
  VERIFY: (examId: number, studentId: number) =>
    `/graduation/exams/${examId}/candidates/${studentId}/verify`,
  EXPORT_XLSX: (examId: number) => `/graduation/exams/${examId}/export.xlsx`,
  RESULT: (examId: number, studentId: number) =>
    `/graduation/exams/${examId}/candidates/${studentId}/result`,
  DECISIONS: (examId: number) => `/graduation/exams/${examId}/decisions`,
  CERTIFICATE_HTML: (examId: number, studentId: number) =>
    `/graduation/exams/${examId}/candidates/${studentId}/certificate.html`,
} as const;

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function unwrapArray<T>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (isRecord(raw)) {
    if (Array.isArray(raw.items)) return raw.items as T[];
    if (Array.isArray(raw.data)) return raw.data as T[];
  }
  return [];
}

/**
 * Lớp gọi API Xét tốt nghiệp & Đăng ký dự thi TN THPT thật (`/api/v1/graduation/*`).
 * Tuyệt đối KHÔNG fallback sang dữ liệu giả khi máy chủ lỗi.
 */
export const totNghiepApi = {
  async listExams(yearId?: number): Promise<GraduationExamDto[]> {
    const raw = await apiClient.get<unknown>(GRADUATION_ENDPOINTS.EXAMS, {
      params: { yearId },
    });
    return unwrapArray<GraduationExamDto>(raw);
  },

  async createExam(payload: CreateGraduationExamPayload): Promise<GraduationExamDto> {
    await authApi.getCsrf();
    return apiClient.post<GraduationExamDto, CreateGraduationExamPayload>(
      GRADUATION_ENDPOINTS.EXAMS,
      payload
    );
  },

  async getMyRegistrations(): Promise<MyGraduationRegistrationDto[]> {
    const raw = await apiClient.get<unknown>(GRADUATION_ENDPOINTS.MY_REGISTRATIONS);
    return unwrapArray<MyGraduationRegistrationDto>(raw);
  },

  async generateCandidates(examId: number): Promise<GraduationCountsDto> {
    await authApi.getCsrf();
    return apiClient.post<GraduationCountsDto>(GRADUATION_ENDPOINTS.GENERATE_CANDIDATES(examId), {});
  },

  async listCandidates(
    examId: number,
    params: { classId?: number; status?: string } = {}
  ): Promise<GraduationCandidateDto[]> {
    const raw = await apiClient.get<unknown>(GRADUATION_ENDPOINTS.CANDIDATES(examId), {
      params: {
        classId: params.classId,
        status: params.status || undefined,
      },
    });
    return unwrapArray<GraduationCandidateDto>(raw);
  },

  async getCandidateDetail(examId: number, studentId: number): Promise<GraduationCandidateDto> {
    return apiClient.get<GraduationCandidateDto>(
      GRADUATION_ENDPOINTS.CANDIDATE_DETAIL(examId, studentId)
    );
  },

  async registerElectives(
    examId: number,
    studentId: number,
    payload: RegisterElectivesPayload
  ): Promise<GraduationCandidateDto> {
    await authApi.getCsrf();
    return apiClient.put<GraduationCandidateDto, RegisterElectivesPayload>(
      GRADUATION_ENDPOINTS.REGISTER(examId, studentId),
      payload
    );
  },

  async verifyCandidate(
    examId: number,
    studentId: number,
    payload: VerifyCandidatePayload
  ): Promise<GraduationCandidateDto> {
    await authApi.getCsrf();
    return apiClient.post<GraduationCandidateDto, VerifyCandidatePayload>(
      GRADUATION_ENDPOINTS.VERIFY(examId, studentId),
      payload
    );
  },

  exportRegistrationsXlsx(examId: number, examYearLabel?: string) {
    const suffix = examYearLabel ? examYearLabel.replace(/[^0-9]/g, '') : String(examId);
    return downloadExcelFile(
      GRADUATION_ENDPOINTS.EXPORT_XLSX(examId),
      {},
      `danh-sach-du-thi-tot-nghiep-${suffix || examId}.xlsx`
    );
  },

  async recordResult(
    examId: number,
    studentId: number,
    payload: RecordExamResultPayload
  ): Promise<GraduationCandidateDto> {
    await authApi.getCsrf();
    return apiClient.put<GraduationCandidateDto, RecordExamResultPayload>(
      GRADUATION_ENDPOINTS.RESULT(examId, studentId),
      payload
    );
  },

  async recordDecisions(
    examId: number,
    payload: RecordDecisionsPayload
  ): Promise<{ recorded: number }> {
    await authApi.getCsrf();
    return apiClient.post<{ recorded: number }, RecordDecisionsPayload>(
      GRADUATION_ENDPOINTS.DECISIONS(examId),
      payload
    );
  },

  async getCertificateHtml(examId: number, studentId: number): Promise<string> {
    const res = await fetch(
      `/api/v1${GRADUATION_ENDPOINTS.CERTIFICATE_HTML(examId, studentId)}`,
      {
        method: 'GET',
        credentials: 'same-origin',
        headers: { Accept: 'text/html, application/problem+json' },
      }
    );
    if (!res.ok) {
      let detail = 'Không thể tải Giấy chứng nhận tốt nghiệp THPT tạm thời.';
      try {
        const body = (await res.json()) as { detail?: string; message?: string };
        detail = body.detail || body.message || detail;
      } catch {
        // Giữ thông báo mặc định
      }
      throw new ApiError(res.status, detail);
    }
    return res.text();
  },
};

export const graduationApi = totNghiepApi;
