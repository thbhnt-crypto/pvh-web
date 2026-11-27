import { apiClient } from './client';
import { authApi } from './auth';
import type { UploadedFile } from '../types/attendance';
import type { PaginatedData } from '../types/api';
import type {
  Article,
  Announcement,
  PublicProcedureFormData,
  PublicProcedureResponse,
} from '../types/content';

export const publicApi = {
  /**
   * Fetch published public articles (unwrapped array for nonpaginated callers)
   */
  async getArticles(params?: { category?: string; page?: number; size?: number }): Promise<Article[]> {
    return apiClient.get<Article[]>('/public/articles', { params });
  },

  /**
   * Fetch published public articles with pagination metadata (page, size, totalElements, totalPages)
   */
  async getArticlesPaginated(params?: { category?: string; channel?: string; q?: string; page?: number; size?: number }): Promise<PaginatedData<Article>> {
    return apiClient.getPaginated<Article>('/public/articles', { params });
  },

  /**
   * Fetch single article details
   */
  async getArticleById(id: number): Promise<Article> {
    return apiClient.get<Article>(`/public/articles/${id}`);
  },

  /**
   * Fetch school urgent & public announcements
   */
  async getAnnouncements(): Promise<Announcement[]> {
    return apiClient.get<Announcement[]>('/public/announcements');
  },

  /**
   * Submit online administrative procedure (one-stop public services)
   */
  async submitProcedure(data: PublicProcedureFormData): Promise<PublicProcedureResponse> {
    await authApi.getCsrf();
    return apiClient.post<PublicProcedureResponse>('/public/admin-requests', data);
  },
  async uploadProcedureFile(file: File): Promise<UploadedFile> {
    await authApi.getCsrf(); const form = new FormData(); form.set('file', file);
    return apiClient.post<UploadedFile>('/public/admin-request-files', form);
  },

  /**
   * Look up procedure status by secret code (no listing of others!)
   */
  async lookupProcedure(code: string): Promise<PublicProcedureResponse> {
    return apiClient.get<PublicProcedureResponse>('/public/admin-requests', {
      params: { code },
    });
  },
};
