import { authApi } from '@/api/auth';
import { apiClient } from '@/api/client';
import { downloadExcelFile, postExcelMultipart } from '@/features/diem/excelTransfer';
import type { PaginatedData } from '@/types/api';
import type { AttendanceHistory, LeaveInput, LeaveRequest } from '@/types/attendance';
import type {
  ActivateAccountRequest,
  ActivateAccountResponseDto,
  ActivationInfoDto,
  ChildOverviewDto,
  ChildSummaryDto,
  GuardianAccountRowDto,
  GuardianLinkRequestPayload,
  M13GuardianLinkDto,
  ManualGuardianLinkRequest,
  ParentRegisterOtpRequest,
  ParentRegisterOtpResponseDto,
  ParentRegisterVerifyRequest,
  ParentRegisterVerifyResponseDto,
  ResendActivationResultDto,
  StudentAccountRowDto,
  StudentFamilyImportPreviewDto,
  StudentFamilyImportResultDto,
  UpsertGuardianAccountRequest,
  UpsertStudentWithFamilyRequest,
} from './types';

/**
 * Hằng đường dẫn REST tập trung cho M13 — Tài khoản Học sinh & Phụ huynh.
 * Khớp 100% docs/coordination/2026-11-27/contracts/TAI-KHOAN-HS-PH-API.md (v1.0).
 * Tuyệt đối KHÔNG fallback dữ liệu giả khi gọi máy chủ thất bại.
 */
export const M13_ENDPOINTS = {
  ACTIVATION_INFO: '/auth/activation-info',
  ACTIVATE: '/auth/activate',
  PARENT_REGISTER_REQUEST_OTP: '/auth/parent-register/request-otp',
  PARENT_REGISTER_VERIFY: '/auth/parent-register/verify',
  GUARDIAN_LINK_REQUESTS: '/guardians/link-requests',
  GUARDIAN_MY_LINKS: '/guardians/my-links',
  GUARDIAN_LINKS: '/guardians/links',
  GUARDIAN_VERIFY_LINK: '/guardians/verify-link',
  GUARDIAN_CHILDREN: '/guardians/children',
  GUARDIAN_CHILD_OVERVIEW: (studentId: number) => `/guardians/children/${studentId}/overview`,
  ACCOUNTS_STUDENTS: '/accounts/students',
  ACCOUNTS_STUDENT_ITEM: (studentId: number) => `/accounts/students/${studentId}`,
  ACCOUNTS_GUARDIANS: '/accounts/guardians',
  ACCOUNTS_GUARDIAN_ITEM: (userId: number) => `/accounts/guardians/${userId}`,
  ACCOUNTS_LINKS: '/accounts/links',
  ACCOUNTS_LINK_ITEM: (linkId: number) => `/accounts/links/${linkId}`,
  ACCOUNTS_RESEND_ACTIVATION: (userId: number) => `/accounts/${userId}/resend-activation`,
  EXCEL_TEMPLATE: '/accounts/students/excel/template',
  EXCEL_EXPORT: '/accounts/students/excel/export',
  EXCEL_IMPORT_PREVIEW: '/accounts/students/excel/import/preview',
  EXCEL_IMPORT_CONFIRM: '/accounts/students/excel/import/confirm',
  CLASS_HANDOVER_EXPORT: (classId: number) => `/accounts/classes/${classId}/handover-export`,
  LEAVE_REQUESTS: '/leave-requests',
  LEAVE_REQUEST_ITEM: (id: number) => `/leave-requests/${id}`,
  CHILD_GRADES: (studentId: number) => `/grading/students/${studentId}/results`,
  CHILD_ATTENDANCE: '/attendance-records',
  CHILD_TIMETABLE: '/timetable/me',
  CHILD_EXAMS: '/exam-sessions/me',
  CHILD_FEES: '/fees/me',
} as const;

type QueryParams = Record<string, string | number | boolean | undefined>;

function cleanParams(params?: QueryParams): QueryParams | undefined {
  if (!params) return undefined;
  const result: QueryParams = {};
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      result[k] = v;
    }
  }
  return result;
}

export interface StudentAccountsQuery {
  academicYearId?: number;
  classId?: number;
  gradeLevel?: number;
  q?: string;
  activationStatus?: string;
  page?: number;
  size?: number;
}

export interface GuardianAccountsQuery {
  q?: string;
  classId?: number;
  activationStatus?: string;
  onlyMultiChild?: boolean;
  page?: number;
  size?: number;
}

export interface ChildGradeResultRow {
  subjectId?: string;
  subjectName?: string;
  evaluationMode?: string;
  termName?: string;
  termNumber?: number;
  txScores?: Array<number | string | null>;
  gkScore?: number | string | null;
  ckScore?: number | string | null;
  termAverage?: number | string | null;
  yearAverage?: number | string | null;
  average?: number | string | null;
}

export interface ChildExamItem {
  examSessionId?: number;
  sessionName?: string;
  subjectName?: string;
  subjectId?: string;
  examDate?: string;
  startTime?: string;
  endTime?: string;
  roomName?: string;
  roomCode?: string;
  seatNo?: number | string | null;
  registrationNo?: string | null;
}

export interface ChildFeeInvoiceItem {
  id?: number;
  invoiceCode?: string;
  termScope?: string;
  totalAmountVnd?: number;
  totalPayableVnd?: number;
  paidAmountVnd?: number;
  remainingVnd?: number;
  status?: string;
  dueDate?: string | null;
}

export interface ChildTimetableSlotItem {
  dayOfWeek?: number;
  periodNumber?: number;
  period?: number;
  subjectName?: string;
  subjectId?: string;
  teacherName?: string;
  roomName?: string;
}

function asArray<T>(raw: unknown, keys: string[] = []): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (raw && typeof raw === 'object') {
    const rec = raw as Record<string, unknown>;
    for (const key of keys) {
      if (Array.isArray(rec[key])) return rec[key] as T[];
    }
  }
  return [];
}

export const taiKhoanHsPhApi = {
  // === 1. Kích hoạt tài khoản ===
  getActivationInfo(code: string): Promise<ActivationInfoDto> {
    return apiClient.get<ActivationInfoDto>(M13_ENDPOINTS.ACTIVATION_INFO, {
      params: { code: code.trim() },
    });
  },

  async activateAccount(payload: ActivateAccountRequest): Promise<ActivateAccountResponseDto> {
    await authApi.getCsrf();
    return apiClient.post<ActivateAccountResponseDto, ActivateAccountRequest>(
      M13_ENDPOINTS.ACTIVATE,
      { code: payload.code.trim(), newPassword: payload.newPassword }
    );
  },

  // === 2. Tự đăng ký Phụ huynh bằng SĐT + OTP mô phỏng ===
  async requestParentRegisterOtp(
    payload: ParentRegisterOtpRequest
  ): Promise<ParentRegisterOtpResponseDto> {
    await authApi.getCsrf();
    return apiClient.post<ParentRegisterOtpResponseDto, ParentRegisterOtpRequest>(
      M13_ENDPOINTS.PARENT_REGISTER_REQUEST_OTP,
      { phone: payload.phone.trim() }
    );
  },

  async verifyParentRegister(
    payload: ParentRegisterVerifyRequest
  ): Promise<ParentRegisterVerifyResponseDto> {
    await authApi.getCsrf();
    return apiClient.post<ParentRegisterVerifyResponseDto, ParentRegisterVerifyRequest>(
      M13_ENDPOINTS.PARENT_REGISTER_VERIFY,
      payload
    );
  },

  // === 3. Liên kết Phụ huynh — Học sinh ===
  requestGuardianLink(payload: GuardianLinkRequestPayload): Promise<M13GuardianLinkDto> {
    return apiClient.post<M13GuardianLinkDto, GuardianLinkRequestPayload>(
      M13_ENDPOINTS.GUARDIAN_LINK_REQUESTS,
      payload
    );
  },

  getMyGuardianLinks(): Promise<M13GuardianLinkDto[]> {
    return apiClient.get<M13GuardianLinkDto[]>(M13_ENDPOINTS.GUARDIAN_MY_LINKS);
  },

  listGuardianLinks(params?: {
    status?: string;
    classId?: number;
  }): Promise<M13GuardianLinkDto[]> {
    return apiClient.get<M13GuardianLinkDto[]>(M13_ENDPOINTS.GUARDIAN_LINKS, {
      params: cleanParams(params),
    });
  },

  verifyGuardianLink(
    linkId: number,
    status: 'VERIFIED' | 'REJECTED',
    verificationNotes: string
  ): Promise<M13GuardianLinkDto> {
    return apiClient.post<M13GuardianLinkDto>(M13_ENDPOINTS.GUARDIAN_VERIFY_LINK, {
      linkId,
      status,
      verificationNotes: verificationNotes.trim(),
    });
  },

  // === 4. Quản lý thủ công Học sinh, Phụ huynh & Liên kết (Giáo vụ / BGH) ===
  listStudentAccounts(
    params: StudentAccountsQuery = {}
  ): Promise<PaginatedData<StudentAccountRowDto>> {
    return apiClient.getPaginated<StudentAccountRowDto>(M13_ENDPOINTS.ACCOUNTS_STUDENTS, {
      params: cleanParams({
        academicYearId: params.academicYearId,
        classId: params.classId,
        gradeLevel: params.gradeLevel,
        q: params.q?.trim(),
        activationStatus:
          params.activationStatus && params.activationStatus !== 'ALL'
            ? params.activationStatus
            : undefined,
        page: params.page ?? 1,
        size: params.size ?? 20,
      }),
    });
  },

  createStudentAccount(
    payload: UpsertStudentWithFamilyRequest
  ): Promise<StudentAccountRowDto> {
    return apiClient.post<StudentAccountRowDto, UpsertStudentWithFamilyRequest>(
      M13_ENDPOINTS.ACCOUNTS_STUDENTS,
      payload
    );
  },

  updateStudentAccount(
    studentId: number,
    payload: UpsertStudentWithFamilyRequest
  ): Promise<StudentAccountRowDto> {
    return apiClient.put<StudentAccountRowDto, UpsertStudentWithFamilyRequest>(
      M13_ENDPOINTS.ACCOUNTS_STUDENT_ITEM(studentId),
      payload
    );
  },

  listGuardianAccounts(
    params: GuardianAccountsQuery = {}
  ): Promise<PaginatedData<GuardianAccountRowDto>> {
    return apiClient.getPaginated<GuardianAccountRowDto>(M13_ENDPOINTS.ACCOUNTS_GUARDIANS, {
      params: cleanParams({
        q: params.q?.trim(),
        classId: params.classId,
        activationStatus:
          params.activationStatus && params.activationStatus !== 'ALL'
            ? params.activationStatus
            : undefined,
        onlyMultiChild: params.onlyMultiChild ? true : undefined,
        page: params.page ?? 1,
        size: params.size ?? 20,
      }),
    });
  },

  createGuardianAccount(
    payload: UpsertGuardianAccountRequest
  ): Promise<GuardianAccountRowDto> {
    return apiClient.post<GuardianAccountRowDto, UpsertGuardianAccountRequest>(
      M13_ENDPOINTS.ACCOUNTS_GUARDIANS,
      payload
    );
  },

  updateGuardianAccount(
    userId: number,
    payload: UpsertGuardianAccountRequest
  ): Promise<GuardianAccountRowDto> {
    return apiClient.put<GuardianAccountRowDto, UpsertGuardianAccountRequest>(
      M13_ENDPOINTS.ACCOUNTS_GUARDIAN_ITEM(userId),
      payload
    );
  },

  createManualLink(payload: ManualGuardianLinkRequest): Promise<M13GuardianLinkDto> {
    return apiClient.post<M13GuardianLinkDto, ManualGuardianLinkRequest>(
      M13_ENDPOINTS.ACCOUNTS_LINKS,
      payload
    );
  },

  removeManualLink(linkId: number, reason?: string): Promise<void> {
    return apiClient.delete<void>(M13_ENDPOINTS.ACCOUNTS_LINK_ITEM(linkId), {
      params: cleanParams({ reason: reason?.trim() }),
    });
  },

  resendActivation(userId: number): Promise<ResendActivationResultDto> {
    return apiClient.post<ResendActivationResultDto>(
      M13_ENDPOINTS.ACCOUNTS_RESEND_ACTIVATION(userId)
    );
  },

  // === 5. Nhập / Xuất Excel hàng loạt & Bảng bàn giao GVCN ===
  downloadStudentFamilyTemplate(classId?: number) {
    return downloadExcelFile(
      M13_ENDPOINTS.EXCEL_TEMPLATE,
      classId ? { classId } : undefined,
      'mau-nhap-hoc-sinh-gia-dinh.xlsx'
    );
  },

  exportStudentFamilyExcel(academicYearId: number, classId?: number) {
    return downloadExcelFile(
      M13_ENDPOINTS.EXCEL_EXPORT,
      { academicYearId, classId },
      'danh-sach-hoc-sinh-gia-dinh.xlsx'
    );
  },

  previewStudentFamilyImport(
    file: File,
    academicYearId: number,
    classId: number
  ): Promise<StudentFamilyImportPreviewDto> {
    const fd = new FormData();
    fd.set('file', file);
    fd.set('academicYearId', String(academicYearId));
    fd.set('classId', String(classId));
    return postExcelMultipart<StudentFamilyImportPreviewDto>(
      M13_ENDPOINTS.EXCEL_IMPORT_PREVIEW,
      fd
    );
  },

  confirmStudentFamilyImport(
    file: File,
    academicYearId: number,
    classId: number,
    previewToken: string
  ): Promise<StudentFamilyImportResultDto> {
    const fd = new FormData();
    fd.set('file', file);
    fd.set('academicYearId', String(academicYearId));
    fd.set('classId', String(classId));
    fd.set('previewToken', previewToken);
    return postExcelMultipart<StudentFamilyImportResultDto>(
      M13_ENDPOINTS.EXCEL_IMPORT_CONFIRM,
      fd
    );
  },

  exportClassHandoverExcel(classId: number, academicYearId?: number) {
    return downloadExcelFile(
      M13_ENDPOINTS.CLASS_HANDOVER_EXPORT(classId),
      academicYearId ? { academicYearId } : undefined,
      `ban-giao-tai-khoan-lop-${classId}.xlsx`
    );
  },

  // === 6. Cổng "Con tôi" của Phụ huynh ===
  getMyChildren(): Promise<ChildSummaryDto[]> {
    return apiClient.get<ChildSummaryDto[]>(M13_ENDPOINTS.GUARDIAN_CHILDREN);
  },

  getChildOverview(studentId: number): Promise<ChildOverviewDto> {
    return apiClient.get<ChildOverviewDto>(M13_ENDPOINTS.GUARDIAN_CHILD_OVERVIEW(studentId));
  },

  async getChildPublishedGrades(studentId: number): Promise<ChildGradeResultRow[]> {
    const raw = await apiClient.get<unknown>(M13_ENDPOINTS.CHILD_GRADES(studentId));
    return asArray<ChildGradeResultRow>(raw, ['subjects', 'items', 'results', 'rows']);
  },

  getChildAttendanceRecords(
    studentId: number,
    page = 1,
    size = 20
  ): Promise<PaginatedData<AttendanceHistory>> {
    return apiClient.getPaginated<AttendanceHistory>(M13_ENDPOINTS.CHILD_ATTENDANCE, {
      params: { studentId, page, size },
    });
  },

  async getChildTimetable(
    studentId: number,
    termId?: number | null
  ): Promise<ChildTimetableSlotItem[]> {
    const raw = await apiClient.get<unknown>(M13_ENDPOINTS.CHILD_TIMETABLE, {
      params: cleanParams({ studentId, termId: termId ?? undefined }),
    });
    return asArray<ChildTimetableSlotItem>(raw, ['entries', 'slots', 'items']);
  },

  async getChildExams(studentId: number): Promise<ChildExamItem[]> {
    const raw = await apiClient.get<unknown>(M13_ENDPOINTS.CHILD_EXAMS, {
      params: { studentId },
    });
    return asArray<ChildExamItem>(raw, ['schedules', 'slots', 'items', 'exams']);
  },

  async getChildFees(studentId: number): Promise<ChildFeeInvoiceItem[]> {
    const raw = await apiClient.get<unknown>(M13_ENDPOINTS.CHILD_FEES, {
      params: { studentId },
    });
    return asArray<ChildFeeInvoiceItem>(raw, ['invoices', 'items']);
  },

  getChildLeaveRequests(
    studentId: number,
    page = 1,
    size = 20
  ): Promise<PaginatedData<LeaveRequest>> {
    return apiClient.getPaginated<LeaveRequest>(M13_ENDPOINTS.LEAVE_REQUESTS, {
      params: { studentId, page, size },
    });
  },

  createLeaveRequest(payload: LeaveInput): Promise<LeaveRequest> {
    return apiClient.post<LeaveRequest, LeaveInput>(M13_ENDPOINTS.LEAVE_REQUESTS, payload);
  },

  cancelLeaveRequest(id: number): Promise<void> {
    return apiClient.delete<void>(M13_ENDPOINTS.LEAVE_REQUEST_ITEM(id));
  },
};
