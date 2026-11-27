import { apiClient } from '@/api/client';
import { ApiError } from '@/types/api';
import type { Principal } from '@/types/auth';
import {
  getFixtureMyProfile,
  getFixtureStaffDetail,
  getFixtureStudentAttendanceSummary,
  getFixtureStudentDetail,
  getFixtureStudentLibrary,
  getFixtureStudentRewards,
  listFixtureStaff,
  listFixtureStudents,
  resetProfileFixtures,
  updateFixtureStudentContact,
  updateFixtureStudentFamily,
} from './fixtures';
import type {
  MeProfileResponse,
  ProfileDataResult,
  ProfileListResult,
  StaffListParams,
  StaffProfileDetail,
  StaffProfileSummary,
  StudentAttendanceSummaryItem,
  StudentLibraryItem,
  StudentListParams,
  StudentProfileDetail,
  StudentProfileSummary,
  StudentRewardDisciplineItem,
  UpdateStudentContactPayload,
  UpdateStudentFamilyPayload,
} from './types';

let liveApiDetected = false;

export function isLiveProfileApiDetected(): boolean {
  return liveApiDetected;
}

export function resetProfileApiDetection(): void {
  liveApiDetected = false;
  resetProfileFixtures();
}

/**
 * Kiểm tra lỗi khi endpoint `/api/v1/profiles/*` chưa được gộp trên backend.
 * - Tuyệt đối KHÔNG fallback khi API thật trả 401 / 403 / 400 / 409.
 * - Khi bất kỳ lệnh gọi `/profiles/*` nào đã trả 200 (`liveApiDetected === true`),
 *   giữ nguyên mọi lỗi 404 / 403 / 500 từ API thật.
 */
export function isProfileApiUnavailable(err: unknown): boolean {
  if (!(err instanceof ApiError)) {
    return false;
  }
  if (err.status === 0) {
    return !liveApiDetected;
  }
  if (!liveApiDetected && (err.status === 404 || err.status === 500)) {
    return true;
  }
  return false;
}

export const profileApi = {
  async listStudents(
    params: StudentListParams = {},
    viewer: Principal | null = null
  ): Promise<ProfileListResult<StudentProfileSummary>> {
    try {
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
      liveApiDetected = true;
      return {
        ...res,
        meta: { ...res.meta, page: params.page ?? 1 },
        fromFixture: false,
      };
    } catch (err) {
      if (isProfileApiUnavailable(err)) {
        const fallback = listFixtureStudents(params, viewer);
        return { ...fallback, fromFixture: true };
      }
      throw err;
    }
  },

  async getStudentDetail(
    id: number,
    viewer: Principal | null = null
  ): Promise<ProfileDataResult<StudentProfileDetail>> {
    try {
      const data = await apiClient.get<StudentProfileDetail>(`/profiles/students/${id}`);
      liveApiDetected = true;
      return { data, fromFixture: false };
    } catch (err) {
      if (isProfileApiUnavailable(err)) {
        return { data: getFixtureStudentDetail(id, viewer), fromFixture: true };
      }
      throw err;
    }
  },

  async updateStudentContact(
    id: number,
    payload: UpdateStudentContactPayload,
    viewer: Principal | null = null
  ): Promise<ProfileDataResult<StudentProfileDetail>> {
    try {
      const data = await apiClient.put<StudentProfileDetail, UpdateStudentContactPayload>(
        `/profiles/students/${id}/contact`,
        payload
      );
      liveApiDetected = true;
      return { data, fromFixture: false };
    } catch (err) {
      if (isProfileApiUnavailable(err)) {
        return { data: updateFixtureStudentContact(id, payload, viewer), fromFixture: true };
      }
      throw err;
    }
  },

  async updateStudentFamily(
    id: number,
    payload: UpdateStudentFamilyPayload,
    viewer: Principal | null = null
  ): Promise<ProfileDataResult<StudentProfileDetail>> {
    try {
      const data = await apiClient.put<StudentProfileDetail, UpdateStudentFamilyPayload>(
        `/profiles/students/${id}/family`,
        payload
      );
      liveApiDetected = true;
      return { data, fromFixture: false };
    } catch (err) {
      if (isProfileApiUnavailable(err)) {
        return { data: updateFixtureStudentFamily(id, payload, viewer), fromFixture: true };
      }
      throw err;
    }
  },

  async getStudentAttendanceSummary(
    id: number,
    viewer: Principal | null = null
  ): Promise<ProfileDataResult<StudentAttendanceSummaryItem[]>> {
    try {
      const data = await apiClient.get<StudentAttendanceSummaryItem[]>(
        `/profiles/students/${id}/attendance-summary`
      );
      liveApiDetected = true;
      return { data: Array.isArray(data) ? data : [], fromFixture: false };
    } catch (err) {
      if (isProfileApiUnavailable(err)) {
        return { data: getFixtureStudentAttendanceSummary(id, viewer), fromFixture: true };
      }
      throw err;
    }
  },

  async getStudentRewards(
    id: number,
    viewer: Principal | null = null
  ): Promise<ProfileDataResult<StudentRewardDisciplineItem[]>> {
    try {
      const data = await apiClient.get<StudentRewardDisciplineItem[]>(
        `/profiles/students/${id}/rewards`
      );
      liveApiDetected = true;
      return { data: Array.isArray(data) ? data : [], fromFixture: false };
    } catch (err) {
      if (isProfileApiUnavailable(err)) {
        return { data: getFixtureStudentRewards(id, viewer), fromFixture: true };
      }
      throw err;
    }
  },

  async getStudentLibrary(
    id: number,
    viewer: Principal | null = null
  ): Promise<ProfileDataResult<StudentLibraryItem[]>> {
    try {
      const data = await apiClient.get<StudentLibraryItem[]>(`/profiles/students/${id}/library`);
      liveApiDetected = true;
      return { data: Array.isArray(data) ? data : [], fromFixture: false };
    } catch (err) {
      if (isProfileApiUnavailable(err)) {
        return { data: getFixtureStudentLibrary(id, viewer), fromFixture: true };
      }
      throw err;
    }
  },

  async listStaff(
    params: StaffListParams = {},
    viewer: Principal | null = null
  ): Promise<ProfileListResult<StaffProfileSummary>> {
    try {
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
      liveApiDetected = true;
      return {
        ...res,
        meta: { ...res.meta, page: params.page ?? 1 },
        fromFixture: false,
      };
    } catch (err) {
      if (isProfileApiUnavailable(err)) {
        const fallback = listFixtureStaff(params, viewer);
        return { ...fallback, fromFixture: true };
      }
      throw err;
    }
  },

  async getStaffDetail(
    userId: number,
    viewer: Principal | null = null
  ): Promise<ProfileDataResult<StaffProfileDetail>> {
    try {
      const data = await apiClient.get<StaffProfileDetail>(`/profiles/staff/${userId}`);
      liveApiDetected = true;
      return { data, fromFixture: false };
    } catch (err) {
      if (isProfileApiUnavailable(err)) {
        return { data: getFixtureStaffDetail(userId, viewer), fromFixture: true };
      }
      throw err;
    }
  },

  async getMyProfile(
    viewer: Principal | null = null
  ): Promise<ProfileDataResult<MeProfileResponse | null>> {
    try {
      const data = await apiClient.get<MeProfileResponse | null>('/profiles/me');
      liveApiDetected = true;
      return { data: data ?? null, fromFixture: false };
    } catch (err) {
      if (isProfileApiUnavailable(err)) {
        return { data: getFixtureMyProfile(viewer), fromFixture: true };
      }
      // Tài khoản quản trị kỹ thuật hoặc tài khoản chưa gắn bản ghi hồ sơ nhận 403/404 → trả null gọn gàng
      if (err instanceof ApiError && (err.status === 404 || err.status === 403)) {
        return { data: null, fromFixture: false };
      }
      throw err;
    }
  },
};
