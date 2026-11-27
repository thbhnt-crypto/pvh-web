import { apiClient } from './client';
export interface DocumentRule { scopeType: string; scopeId: string }
export interface LibraryDocument { id: number; title: string; category: string; description: string; fileId: string | null; authorId: number; status: string; revision: number; approvedRevision: number | null; publishedAt: string | null; expiresAt: string | null; rules: DocumentRule[]; version: number; reviewNotes: string | null }
export interface DocumentRevision { id: number; documentId: number; revision: number; title: string; description: string; fileId: string | null; accessSnapshot: string; actorId: number; createdAt: string }
export type DocumentInput = Pick<LibraryDocument, 'title' | 'category' | 'description' | 'fileId' | 'expiresAt' | 'rules' | 'version'>;
export interface Borrowing { id: number; documentId: number; title: string; requesterId: number; requesterName: string; requestedAt: string; status: string; notes: string; dueDate: string | null; version: number }
export const libraryApi = {
  upload: (file: File) => { const body = new FormData(); body.set('file', file); return apiClient.post<{ id: string }>('/files/library', body); },
  documents: (q: string, page: number, editing = false) => apiClient.getPaginated<LibraryDocument>(editing ? '/admin/documents' : '/public/documents', { params: { q, page } }),
  revisions: (id: number) => apiClient.get<DocumentRevision[]>(`/documents/${id}/revisions`),
  save: (r: DocumentInput, id?: number) => id ? apiClient.put<LibraryDocument>(`/documents/${id}`, r) : apiClient.post<LibraryDocument>('/documents', r),
  transition: (d: LibraryDocument, action: string, notes: string) => apiClient.put<LibraryDocument>(`/documents/${d.id}/${action}`, { version: d.version, notes }),
  review: (d: LibraryDocument, action: string, notes: string) => apiClient.put<LibraryDocument>(`/documents/${d.id}/review`, { version: d.version, action, notes }),
  borrow: (documentId: number, notes: string) => apiClient.post<Borrowing>('/borrowing-requests', { documentId, notes }),
  borrowings: (page: number) => apiClient.getPaginated<Borrowing>('/borrowing-requests', { params: { page } }),
  reviewBorrow: (b: Borrowing, status: string, notes: string, dueDate?: string) => apiClient.put<Borrowing>(`/borrowing-requests/${b.id}`, { version: b.version, status, notes, dueDate }),
};
