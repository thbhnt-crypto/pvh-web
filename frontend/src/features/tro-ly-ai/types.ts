export type AiRoleGroup =
  | 'GUEST'
  | 'STUDENT'
  | 'GUARDIAN'
  | 'TEACHER'
  | 'LIBRARIAN'
  | 'REGISTRAR_BGH'
  | 'STAFF'
  | (string & {});

export type AiToolMode = 'ask' | 'search' | 'summarize' | 'draft-announcement' | 'draft-post';

export type AiAttachmentRole = 'AUTO' | 'COVER' | 'GALLERY';

export interface AiAttachmentInput {
  fileId: string;
  fileName?: string;
  role?: AiAttachmentRole;
  caption?: string;
}

export interface AiPendingAttachment {
  fileId: string;
  fileName: string;
  previewUrl: string;
  role: AiAttachmentRole;
  caption?: string;
}

export interface AiDraftGalleryItem {
  fileId: string;
  imageUrl: string;
  caption: string;
}

export interface AiCategoryOption {
  id: string;
  name: string;
}

export type AiContentDraftState =
  | 'EDITING'
  | 'SAVED_DRAFT'
  | 'SUBMITTED'
  | 'SCHEDULED'
  | 'PUBLISHED'
  | (string & {});

export interface AiContentDraftDto {
  id: number | null;
  linkedPostId: number | null;
  title: string;
  slug: string;
  summary: string;
  content: string;
  categoryId: string;
  categoryLabel: string;
  channel: string;
  urgency: string;
  isFeatured: boolean;
  sourceUrl?: string | null;
  imageFileId?: string | null;
  coverImageUrl?: string | null;
  gallery: AiDraftGalleryItem[];
  scheduledAt?: string | null;
  scheduledAtDisplay?: string | null;
  draftState: AiContentDraftState;
  postStatus?: string | null;
  publicUrl?: string | null;
  adminUrl?: string | null;
  canPublishDirectly: boolean;
  categories: AiCategoryOption[];
  updatedAt?: string | null;
}

export type AiDraftActionType =
  | 'SAVE_DRAFT'
  | 'SUBMIT_REVIEW'
  | 'PUBLISH_NOW'
  | 'SCHEDULE_PUBLISH'
  | 'DISCARD'
  | 'SET_COVER'
  | 'REMOVE_IMAGE'
  | 'UPDATE_META';

export interface AiDraftActionRequest {
  action: AiDraftActionType;
  scheduledAt?: string | null;
  fileId?: string | null;
  caption?: string | null;
  categoryId?: string | null;
  channel?: string | null;
  urgency?: string | null;
  isFeatured?: boolean | null;
  title?: string | null;
  summary?: string | null;
  content?: string | null;
  notes?: string | null;
}

export interface AiDraftActionResponse {
  message: string;
  action: AiDraftActionType | string;
  draft: AiContentDraftDto | null;
}

export interface AiCapabilities {
  personalData?: boolean;
  knowledgeSearch?: boolean;
  llmConfigured?: boolean;
  llmProvider?: string | null;
  llmModel?: string | null;
  canSummarizeAndDraft?: boolean;
  canAutoPostContent?: boolean;
  canPublishDirectly?: boolean;
}

export interface AiCitation {
  chunkId?: string;
  sourceId?: number;
  revision?: number;
  title: string;
  url: string;
  excerpt?: string | null;
}

export interface AiStructuredItem {
  label: string;
  value: string;
  badge?: string | null;
}

export interface AiStructuredData {
  kind: 'TABLE' | 'METRICS' | 'LIST' | (string & {});
  title?: string | null;
  columns?: string[];
  rows?: string[][];
  items?: AiStructuredItem[];
}

export interface AiSessionTurnDto {
  question: string;
  answer: string;
  status?: string;
  answerMode?: string;
  tier?: number;
  llmUsed?: boolean;
  llmModel?: string | null;
  askedAt?: string;
}

export interface AiSuggestionsResponse {
  roleGroup: AiRoleGroup;
  roleLabel: string;
  disclaimer: string;
  suggestions: string[];
  capabilities?: AiCapabilities;
  sessionTurns?: AiSessionTurnDto[];
  contentDraft?: AiContentDraftDto | null;
}

export interface AiAnswerResponse {
  receiptId: string | null;
  answer: string;
  citations: AiCitation[];
  refused: boolean;
  draft: boolean;
  status?: string;
  answerMode?: string;
  policyVersion?: string;
  tier?: number;
  llmUsed?: boolean;
  llmModel?: string | null;
  disclaimer?: string;
  structuredData?: AiStructuredData | null;
  suggestedQuestions?: string[];
  contentDraft?: AiContentDraftDto | null;
}

export interface AiChatTurn {
  id: string;
  question: string;
  response: AiAnswerResponse;
  askedAt?: string;
  isHistorical?: boolean;
  attachments?: Array<{
    fileId: string;
    fileName: string;
    previewUrl?: string;
    role?: AiAttachmentRole;
  }>;
}
