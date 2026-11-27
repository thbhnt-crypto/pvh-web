import { apiClient } from './client';
export interface PublicLeadership { displayName: string; title: string; publicEmail: string | null; publicPhone: string | null; officeHours: string | null }
export interface LeadershipProfile extends PublicLeadership { published: boolean; version: number }
export const leadershipApi = {
  own: () => apiClient.get<LeadershipProfile>('/principal/public-profile'),
  save: (profile: LeadershipProfile) => apiClient.put<LeadershipProfile>('/principal/public-profile', profile),
  published: () => apiClient.get<PublicLeadership[]>('/public/leadership', { cache: 'no-store' }),
};
