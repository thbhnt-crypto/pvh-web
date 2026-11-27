import { apiClient } from '@/api/client';
import { ApiError } from '@/types/api';
import type { Principal } from '@/types/auth';
import type {
  MeProfileResponse,
  ProfileDataResult,
  ProfileListResult,
  RevokeStudentDisciplinePayload,
  SaveStudentDisciplinePayload,
  SaveStudentRewardPayload,
  StaffListParams,
  StaffProfileDetail,
  StaffProfileSummary,
  StudentAffairsData,
  StudentAttendanceSummaryItem,
  StudentDisciplineRecord,
  StudentLibraryItem,
  StudentListParams,
  StudentProfileDetail,
  StudentProfileSummary,
  StudentRewardDisciplineItem,
  StudentRewardRecord,
  UpdateStudentContactPayload,
  UpdateStudentFamilyPayload,
} from './types';

/**
 * Lớp gọi API Hồ sơ thật (`/api/v1/profiles/*`).
 * Tuyệt đối KHÔNG tự chuyển sang dữ liệu mẫu khi gặp lỗi 404, 403 hay mất mạng:
 * mọi lỗi HTTP / kết nối đều được ném nguyên vẹn để giao diện hiển thị đúng ngữ cảnh.
 */
export const profileApi = {
  async listStudents(
    params: StudentListParams = {},
    _viewer: Principal | null = null
  ): Promise<ProfileListResult<StudentProfileSummary>> {
    const apiPage = Math.max(0, (params.page ?? 1) - 1);
    const res = await apiClient.getPaginated<StudentProfileSummary>('/profiles/students', {
      params: {
        classId: params.classId,
        grade: params.grade,
        q: params.q?.trim() || undefined,
        status: params.status || undefined,
        page: apiPage,
        size: params.size ?? 20,
      },
    });
    return {
      ...res,
      meta: { ...res.meta, page: params.page ?? 1 },
      fromFixture: false,
    };
  },

  async getStudentDetail(
    id: number,
    _viewer: Principal | null = null
  ): Promise<ProfileDataResult<StudentProfileDetail>> {
    const data = await apiClient.get<StudentProfileDetail>(`/profiles/students/${id}`);
    return { data, fromFixture: false };
  },

  async updateStudentContact(
    id: number,
    payload: UpdateStudentContactPayload,
    _viewer: Principal | null = null
  ): Promise<ProfileDataResult<StudentProfileDetail>> {
    const data = await apiClient.put<StudentProfileDetail, UpdateStudentContactPayload>(
      `/profiles/students/${id}/contact`,
      payload
    );
    return { data, fromFixture: false };
  },

  async updateStudentFamily(
    id: number,
    payload: UpdateStudentFamilyPayload,
    _viewer: Principal | null = null
  ): Promise<ProfileDataResult<StudentProfileDetail>> {
    const data = await apiClient.put<StudentProfileDetail, UpdateStudentFamilyPayload>(
      `/profiles/students/${id}/family`,
      payload
    );
    return { data, fromFixture: false };
  },

  async getStudentAttendanceSummary(
    id: number,
    _viewer: Principal | null = null
  ): Promise<ProfileDataResult<StudentAttendanceSummaryItem[]>> {
    const data = await apiClient.get<StudentAttendanceSummaryItem[]>(
      `/profiles/students/${id}/attendance-summary`
    );
    return { data: Array.isArray(data) ? data : [], fromFixture: false };
  },

  async getStudentRewards(
    id: number,
    _viewer: Principal | null = null
  ): Promise<ProfileDataResult<StudentRewardDisciplineItem[]>> {
    const data = await apiClient.get<StudentRewardDisciplineItem[]>(
      `/profiles/students/${id}/rewards`
    );
    return { data: Array.isArray(data) ? data : [], fromFixture: false };
  },

  async getStudentAffairs(
    id: number,
    academicYearId?: number
  ): Promise<ProfileDataResult<StudentAffairsData>> {
    const data = await apiClient.get<StudentAffairsData>(`/profiles/students/${id}/affairs`, {
      params: { academicYearId },
    });
    return {
      data: {
        studentId: data?.studentId ?? id,
        rewards: Array.isArray(data?.rewards) ? data.rewards : [],
        disciplines: Array.isArray(data?.disciplines) ? data.disciplines : [],
        permissions: {
          canPropose: Boolean(data?.permissions?.canPropose),
          canDecide: Boolean(data?.permissions?.canDecide),
          canRevoke: Boolean(data?.permissions?.canRevoke),
        },
      },
      fromFixture: false,
    };
  },

  async createStudentReward(
    studentId: number,
    payload: SaveStudentRewardPayload
  ): Promise<StudentRewardRecord> {
    return apiClient.post<StudentRewardRecord, SaveStudentRewardPayload>(
      `/profiles/students/${studentId}/rewards`,
      payload
    );
  },

  async updateStudentReward(
    studentId: number,
    rewardId: number,
    payload: SaveStudentRewardPayload
  ): Promise<StudentRewardRecord> {
    return apiClient.put<StudentRewardRecord, SaveStudentRewardPayload>(
      `/profiles/students/${studentId}/rewards/${rewardId}`,
      payload
    );
  },

  async deleteStudentReward(studentId: number, rewardId: number): Promise<void> {
    await apiClient.delete(`/profiles/students/${studentId}/rewards/${rewardId}`);
  },

  async createStudentDiscipline(
    studentId: number,
    payload: SaveStudentDisciplinePayload
  ): Promise<StudentDisciplineRecord> {
    return apiClient.post<StudentDisciplineRecord, SaveStudentDisciplinePayload>(
      `/profiles/students/${studentId}/disciplines`,
      payload
    );
  },

  async updateStudentDiscipline(
    studentId: number,
    disciplineId: number,
    payload: SaveStudentDisciplinePayload
  ): Promise<StudentDisciplineRecord> {
    return apiClient.put<StudentDisciplineRecord, SaveStudentDisciplinePayload>(
      `/profiles/students/${studentId}/disciplines/${disciplineId}`,
      payload
    );
  },

  async revokeStudentDiscipline(
    studentId: number,
    disciplineId: number,
    revokeReason: string
  ): Promise<StudentDisciplineRecord> {
    const trimmed = revokeReason.trim();
    return apiClient.post<StudentDisciplineRecord, RevokeStudentDisciplinePayload>(
      `/profiles/students/${studentId}/disciplines/${disciplineId}/revoke`,
      { revokeReason: trimmed, reason: trimmed }
    );
  },

  async getStudentLibrary(
    id: number,
    _viewer: Principal | null = null
  ): Promise<ProfileDataResult<StudentLibraryItem[]>> {
    const data = await apiClient.get<StudentLibraryItem[]>(`/profiles/students/${id}/library`);
    return { data: Array.isArray(data) ? data : [], fromFixture: false };
  },

  async listStaff(
    params: StaffListParams = {},
    _viewer: Principal | null = null
  ): Promise<ProfileListResult<StaffProfileSummary>> {
    const apiPage = Math.max(0, (params.page ?? 1) - 1);
    const res = await apiClient.getPaginated<StaffProfileSummary>('/profiles/staff', {
      params: {
        departmentId: params.departmentId || undefined,
        position: params.position || undefined,
        q: params.q?.trim() || undefined,
        page: apiPage,
        size: params.size ?? 20,
      },
    });
    return {
      ...res,
      meta: { ...res.meta, page: params.page ?? 1 },
      fromFixture: false,
    };
  },

  async getStaffDetail(
    userId: number,
    _viewer: Principal | null = null
  ): Promise<ProfileDataResult<StaffProfileDetail>> {
    const data = await apiClient.get<StaffProfileDetail>(`/profiles/staff/${userId}`);
    return { data, fromFixture: false };
  },

  async getMyProfile(
    viewer: Principal | null = null
  ): Promise<ProfileDataResult<MeProfileResponse | null>> {
    try {
      const data = await apiClient.get<MeProfileResponse | null>('/profiles/me');
      return { data: data ?? null, fromFixture: false };
    } catch (err) {
      // Riêng tài khoản quản trị kỹ thuật (`admin` không có hồ sơ học sinh/cán bộ/phụ huynh)
      // nhận 403 từ ProfileService.me() → trả null để hiển thị thông báo rõ trên /ho-so.
      const isPureTechAdmin =
        viewer?.grants?.some((g) => g.roleId === 'admin') &&
        !viewer?.grants?.some((g) => g.roleId !== 'admin');
      if (isPureTechAdmin && err instanceof ApiError && err.status === 403) {
        return { data: null, fromFixture: false };
      }
      throw err;
    }
  },
};
