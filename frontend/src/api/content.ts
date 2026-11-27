import { apiClient } from './client';
export interface Category { id: string; name: string; active: boolean }
export interface ContentPost { id: number; title: string; slug: string; summary: string; content: string; category: string; categoryLabel: string; channel: string; author: string; imageUrl: string | null; imageFileId: string | null; isFeatured: boolean; urgency: string; sourceUrl: string | null; status: string; revision: number; approvedRevision: number | null; scheduledAt: string | null; publishedAt: string | null; version: number }
export type PostInput = Pick<ContentPost, 'title' | 'slug' | 'summary' | 'content' | 'category' | 'channel' | 'imageFileId' | 'isFeatured' | 'urgency' | 'sourceUrl' | 'version'>;
export interface GalleryItem { id: number; postId: number; imageUrl: string | null; videoUrl: string | null; caption: string }
export interface ContentRevision { revision: number; actorId: number; title: string; summary: string; content: string; createdAt: string }
export interface ContentApproval { revision: number; actorId: number; action: string; notes: string; createdAt: string }
export const contentApi = {
  categories: (admin = false) => apiClient.get<Category[]>(admin ? '/admin/categories' : '/public/categories'),
  saveCategory: (value: Category) => apiClient.post<Category>('/admin/categories', value),
  posts: (status: string | undefined, page: number) => apiClient.getPaginated<ContentPost>('/admin/articles', { params: { status, page } }),
  post: (id: number) => apiClient.get<ContentPost>(`/admin/articles/${id}`),
  save: (data: PostInput, id?: number) => id ? apiClient.put<ContentPost>(`/admin/articles/${id}`, data) : apiClient.post<ContentPost>('/admin/articles', data),
  submit: (id: number, version: number, notes: string) => apiClient.put<ContentPost>(`/admin/articles/${id}/submit`, { version, notes }),
  withdraw: (id: number, version: number, notes: string) => apiClient.put<ContentPost>(`/admin/articles/${id}/withdraw`, { version, notes }),
  review: (id: number, version: number, action: string, notes: string, scheduledAt?: string) => apiClient.put<ContentPost>(`/principal/articles/${id}/review`, { version, action, notes, scheduledAt }),
  revisions: (id: number) => apiClient.get<ContentRevision[]>(`/admin/articles/${id}/revisions`),
  approvals: (id: number) => apiClient.get<ContentApproval[]>(`/admin/articles/${id}/approvals`),
  gallery: (postId?: number) => apiClient.get<GalleryItem[]>('/public/gallery', { params: { postId } }),
  addGallery: (postId: number, version: number, caption: string, fileId?: string, videoUrl?: string) => apiClient.post<GalleryItem>('/admin/gallery', { postId, version, caption, fileId, videoUrl }),
};
