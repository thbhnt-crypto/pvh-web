export interface Article {
  id: number;
  title: string;
  slug?: string;
  summary: string;
  content?: string;
  category: string;
  categoryLabel?: string;
  publishedAt: string;
  author?: string;
  imageUrl?: string;
  isFeatured?: boolean;
  sourceUrl?: string;
}

export interface Announcement {
  id: number;
  title: string;
  content: string;
  urgency: 'NORMAL' | 'URGENT' | 'CRITICAL';
  publishedAt: string;
  isPinned?: boolean;
}

export interface PublicProcedureFormData {
  fullName: string;
  studentCode?: string;
  studentClass?: string;
  phone: string;
  email?: string;
  procedureType: 'XIN_CHUYEN_TRUONG' | 'XIN_CAP_BAN_SAO' | 'XIN_XAC_NHAN' | 'XIN_NGHI_HOC_TAM_THOI' | 'CONTACT';
  reason: string;
  attachmentIds?: string[];
}

export interface PublicProcedureResponse {
  requestCode: string;
  fullName?: string;
  procedureType: string;
  status: 'PENDING' | 'PROCESSING' | 'APPROVED' | 'REJECTED';
  submittedAt: string;
  estimatedCompletionDate?: string;
  note?: string;
  appointmentDate?: string | null;
  assignedToName?: string | null;
  history?: Array<{ status: string; note: string; createdAt: string; appointmentDate: string | null }>;
}
