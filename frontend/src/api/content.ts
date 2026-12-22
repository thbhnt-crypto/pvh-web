import { apiClient } from './client';
export interface Category { id: string; name: string; active: boolean }
export interface ContentPost { id: number; title: string; slug: string; summary: string; content: string; category: string; categoryLabel: string; channel: string; author: string; imageUrl: string | null; imageFileId: string | null; isFeatured: boolean; urgency: string; sourceUrl: string | null; status: string; revision: number; approvedRevision: number | null; scheduledAt: string | null; publishedAt: string | null; version: number }
export type PostInput = Pick<ContentPost, 'title' | 'slug' | 'summary' | 'content' | 'category' | 'channel' | 'imageFileId' | 'isFeatured' | 'urgency' | 'sourceUrl' | 'version'>;
export interface GalleryItem { id: number; postId: number; imageUrl: string | null; videoUrl: string | null; caption: string }
export interface ContentRevision { revision: number; actorId: number; title: string; summary: string; content: string; createdAt: string }
export interface ContentApproval { revision: number; actorId: number; action: string; notes: string; createdAt: string }
export interface ExternalNewsItem {
  id: number;
  sourceKey: string;
  sourceName: string;
  externalUrl: string;
  title: string;
  summary: string | null;
  publishedAt: string | null;
  listedDateText: string | null;
  coverUrl: string | null;
  hidden: boolean;
  hiddenBy: number | null;
  hiddenReason: string | null;
  version: number;
}
export interface NewsSourceStatus {
  key: string;
  name: string;
  url: string;
  kind: 'RSS' | 'HTML' | string;
  consumer: 'PORTAL' | 'LIBRARY' | string;
  enabled: boolean;
  refreshSeconds: number;
  lastCheckedAt: string | null;
  lastSuccessAt: string | null;
  lastStatus: 'OK' | 'FAILED' | null;
  lastError: string | null;
  failureCount: number;
  itemCount: number;
  version: number;
}
export interface SourceSyncResult {
  sourceKey: string;
  status: 'OK' | 'FAILED' | 'SKIPPED' | string;
  itemsFound: number;
  itemsNew: number;
  error: string | null;
  skipped: boolean;
}
export interface BatchSyncResult {
  totalSources: number;
  okCount: number;
  failedCount: number;
  skippedCount: number;
  totalItemsFound: number;
  totalItemsNew: number;
  results: SourceSyncResult[];
}
const CMS_PORTAL_ID_OFFSET = 900_000_000;

function safePortalSlug(raw: string): string {
  const cleaned = (raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || 'bai-viet';
}

function primaryPortalSectionId(category: string, channel: string): string {
  const cat = (category || '').toUpperCase();
  const ch = (channel || '').toUpperCase();
  if (ch === 'CULTURE' || cat === 'KHONG_GIAN_VAN_HOA') return '99809';
  switch (cat) {
    case 'TUYEN_SINH': return '99766';
    case 'DOAN_THE': return '99755';
    case 'VAN_BAN': return '99751';
    case 'GIOI_THIEU': return '99749';
    case 'HOC_TAP':
    case 'CHUYEN_MON': return '99754';
    case 'LICH_CONG_TAC': return '99753';
    case 'THONG_BAO': return '99765';
    default: return ch === 'ANNOUNCEMENT' ? '99765' : '99750';
  }
}

export function buildPublicArticlePath(post: Pick<ContentPost, 'id' | 'slug' | 'category' | 'channel'>): string {
  return `/ban-tin-truong/${safePortalSlug(post.slug)}/ct/${primaryPortalSectionId(post.category, post.channel)}/${CMS_PORTAL_ID_OFFSET + post.id}`;
}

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
  externalNews: (params: { sourceKey?: string; hidden?: boolean; q?: string; page?: number; size?: number }) =>
    apiClient.getPaginated<ExternalNewsItem>('/admin/external-news', { params }),
  setExternalNewsVisibility: (id: number, version: number, hidden: boolean, reason?: string) =>
    apiClient.put<ExternalNewsItem>(`/admin/external-news/${id}/visibility`, { version, hidden, reason }),
  newsSources: () => apiClient.get<NewsSourceStatus[]>('/admin/external-news/sources'),
  updateNewsSource: (key: string, payload: { version: number; enabled: boolean; refreshSeconds?: number }) =>
    apiClient.put<NewsSourceStatus>(`/admin/external-news/sources/${key}`, payload),
  syncNewsSource: (key: string) =>
    apiClient.post<SourceSyncResult>(`/admin/external-news/sources/${key}/sync`),
  syncAllNewsSources: () =>
    apiClient.post<BatchSyncResult>('/admin/external-news/sync'),
};
