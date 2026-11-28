export type AiRoleGroup =
  | 'GUEST'
  | 'STUDENT'
  | 'GUARDIAN'
  | 'TEACHER'
  | 'LIBRARIAN'
  | 'REGISTRAR_BGH'
  | 'STAFF'
  | (string & {});

export type AiToolMode = 'ask' | 'search' | 'summarize' | 'draft-announcement';

export interface AiCapabilities {
  personalData?: boolean;
  knowledgeSearch?: boolean;
  llmConfigured?: boolean;
  llmProvider?: string | null;
  llmModel?: string | null;
  canSummarizeAndDraft?: boolean;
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
}

export interface AiChatTurn {
  id: string;
  question: string;
  response: AiAnswerResponse;
  askedAt?: string;
  isHistorical?: boolean;
}
