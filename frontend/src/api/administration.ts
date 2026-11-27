import { apiClient } from './client';
export interface AdministrativeRequest { id: number; fullName: string; studentCode: string; studentClass: string; phone: string; email: string; procedureType: string; reason: string; status: string; submittedAt: string; assignedTo: number | null; note: string; attachmentIds: string[]; version: number; appointmentDate: string | null }
export interface RequestMessage { id: number; actorId: number; action: string; message: string; assignedTo: number | null; createdAt: string; appointmentDate: string | null }
export const administrationApi = {
  list: (status: string | undefined, page: number) => apiClient.getPaginated<AdministrativeRequest>('/admin/admin-requests', { params: { status, page } }),
  staff: () => apiClient.get<Array<{ id: number; fullName: string }>>('/admin/admin-requests/staff'),
  messages: (id: number) => apiClient.get<RequestMessage[]>(`/admin/admin-requests/${id}/messages`),
  update: (r: AdministrativeRequest, status: string, note: string, assignedTo?: number, appointmentDate: string | null = r.appointmentDate) => apiClient.put<AdministrativeRequest>(`/admin/admin-requests/${r.id}`, { version: r.version, status, note, assignedTo, appointmentDate }),
};
