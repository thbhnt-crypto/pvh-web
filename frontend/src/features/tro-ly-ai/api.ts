import { apiClient } from '@/api/client';
import { authApi } from '@/api/auth';
import { attendanceApi } from '@/api/attendance';
import { ApiError } from '@/types/api';
import type { Principal } from '@/types/auth';
import type {
  AiAnswerResponse,
  AiAttachmentInput,
  AiContentDraftDto,
  AiDraftActionRequest,
  AiDraftActionResponse,
  AiRoleGroup,
  AiSuggestionsResponse,
  AiToolMode,
} from './types';

export const AI_PRIVACY_DISCLAIMER = 'Trợ lý chỉ dùng dữ liệu bạn được phép xem';
export const AI_GEMINI_NOTICE = 'Trả lời do mô hình Gemini tạo, có thể chưa chính xác';

export const AI_STATUS_LABELS: Record<string, string> = {
  ANSWERED: 'Đã trả lời',
  WELCOME: 'Xin chào',
  CLARIFY: 'Gợi ý làm rõ câu hỏi',
  AUTH_REQUIRED: 'Cần đăng nhập tài khoản trường',
  FORBIDDEN_SCOPE: 'Ngoài phạm vi quyền được xem',
  OUT_OF_SCOPE: 'Ngoài phạm vi nhà trường',
  POLICY_REFUSAL: 'Từ chối theo quy định bảo mật',
  INSUFFICIENT_EVIDENCE: 'Chưa tìm thấy văn bản phù hợp',
  PERSONAL_TOOL_REQUIRED: 'Tra cứu dữ liệu cá nhân',
};

export const AI_ANSWER_MODE_LABELS: Record<string, string> = {
  PERSONAL_DATA: 'Dữ liệu cá nhân theo quyền',
  KNOWLEDGE_FTS: 'Tra cứu quy chế & bài viết trường',
  KNOWLEDGE_RAG: 'Kho tri thức nhà trường',
  LLM_GEMINI: 'Trợ lý thông minh (Gemini)',
  LLM_GENERATED: 'Tổng hợp có nguồn kiểm chứng',
  TEMPLATE_TOOL: 'Công cụ biên tập nhà trường',
  CONTENT_ASSISTANT: 'Trợ lý biên tập & đăng bài',
  DEMO_EXCERPT: 'Trích đoạn hướng dẫn nhà trường',
  SEARCH: 'Trích đoạn tài liệu nhà trường',
  POLICY: 'Quy tắc phân quyền & bảo mật',
};

export const AI_ROLE_GROUP_LABELS: Record<string, string> = {
  GUEST: 'Khách công khai',
  STUDENT: 'Học sinh',
  GUARDIAN: 'Phụ huynh',
  TEACHER: 'Giáo viên',
  LIBRARIAN: 'Thủ thư',
  REGISTRAR_BGH: 'Ban Giám hiệu / Giáo vụ',
  STAFF: 'Cán bộ nhân viên',
};

const FRIENDLY_ERROR_BY_CODE: Record<string, string> = {
  AI_UNAVAILABLE:
    'Trợ lý đang tạm bận xử lý. Vui lòng thử lại sau giây lát hoặc chọn một câu hỏi gợi ý bên trên.',
  AI_TOOL_FORBIDDEN:
    'Công cụ này chỉ dành cho Ban Giám hiệu, Giáo vụ hoặc Văn phòng nhà trường.',
  CMS_FORBIDDEN:
    'Tài khoản hiện tại không có quyền biên tập hoặc tự xuất bản bài viết lên cổng thông tin.',
  PUBLIC_ATTACHMENTS_FORBIDDEN:
    'Cổng công khai không hỗ trợ đính kèm hình ảnh hoặc đăng bài viết.',
  RATE_LIMITED:
    'Bạn gửi câu hỏi quá nhanh. Vui lòng chờ ít giây rồi gửi tiếp.',
  TOO_MANY_REQUESTS:
    'Bạn gửi câu hỏi quá nhanh. Vui lòng chờ ít giây rồi gửi tiếp.',
};

function stripRawUpperCode(text: string): string {
  return text
    .replace(/\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s:;-]+|[\s:;-]+$/g, '')
    .trim();
}

export function formatFriendlyAiError(err: unknown): string {
  if (err instanceof ApiError) {
    const combined = `${err.title ?? ''} ${err.detail ?? ''} ${err.message ?? ''}`;
    for (const [code, msg] of Object.entries(FRIENDLY_ERROR_BY_CODE)) {
      if (combined.includes(code)) {
        return msg;
      }
    }
    if (err.status === 401) {
      return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để tra cứu dữ liệu cá nhân.';
    }
    if (err.status === 403) {
      return 'Tài khoản hiện tại không có quyền thực hiện thao tác này.';
    }
    if (err.status === 429) {
      return 'Bạn đang gửi yêu cầu quá nhanh. Vui lòng đợi vài giây rồi thử lại.';
    }
    if (err.status >= 500) {
      return 'Hệ thống trợ lý đang bận xử lý. Vui lòng thử lại sau ít giây.';
    }
    const cleaned = stripRawUpperCode(err.detail || err.message || '');
    if (cleaned.length >= 6) {
      return cleaned;
    }
    return 'Chưa gửi được câu hỏi. Vui lòng kiểm tra nội dung và thử lại.';
  }
  if (err instanceof Error) {
    const cleaned = stripRawUpperCode(err.message);
    if (cleaned.length >= 6 && !/failed to fetch|networkerror/i.test(cleaned)) {
      return cleaned;
    }
  }
  return 'Không thể kết nối tới Trợ lý AI nhà trường. Vui lòng kiểm tra mạng và thử lại.';
}

export function resolveClientRoleProfile(
  user: Principal | null | undefined,
  publicView: boolean
): { roleGroup: AiRoleGroup; roleLabel: string; suggestions: string[] } {
  if (publicView || !user) {
    return {
      roleGroup: 'GUEST',
      roleLabel: 'Khách tham quan',
      suggestions: [
        'Thông tin tuyển sinh lớp 10 và các tổ hợp môn tự chọn?',
        'Địa chỉ và thông tin liên hệ của Trường THPT Phan Văn Hớn?',
        'Quy định mượn sách tại Thư viện nhà trường thế nào?',
        'Điều kiện xét danh hiệu Học sinh Xuất sắc theo Thông tư 22?',
      ],
    };
  }

  const roles = new Set((user.grants ?? []).map((g) => g.roleId));

  if (
    roles.has('principal') ||
    roles.has('hieu_truong') ||
    roles.has('pho_hieu_truong') ||
    roles.has('giao_vu')
  ) {
    return {
      roleGroup: 'REGISTRAR_BGH',
      roleLabel: roles.has('giao_vu') ? 'Giáo vụ' : 'Ban Giám hiệu',
      suggestions: [
        'Tỉ lệ chuyên cần toàn trường tuần này là bao nhiêu?',
        'Tổng sĩ số học sinh đang học theo từng khối?',
        'Phổ kết quả học tập và danh hiệu năm học trước?',
        'Thời khóa biểu học kỳ hiện tại đã công bố chưa?',
        'Có bao nhiêu sổ điểm đã khóa và chưa khóa?',
      ],
    };
  }

  if (roles.has('thu_thu')) {
    return {
      roleGroup: 'LIBRARIAN',
      roleLabel: 'Thủ thư',
      suggestions: [
        'Hiện có bao nhiêu sách mượn quá hạn và yêu cầu chờ duyệt?',
        'Thống kê tổng quan kho sách giấy và thẻ thư viện?',
        'Quy định thời hạn mượn và gia hạn sách giáo khoa?',
      ],
    };
  }

  if (
    roles.has('teacher') ||
    roles.has('gv_bomon') ||
    roles.has('gv_chunhiem') ||
    roles.has('to_truong') ||
    roles.has('to_pho')
  ) {
    return {
      roleGroup: 'TEACHER',
      roleLabel: roles.has('gv_chunhiem') ? 'Giáo viên chủ nhiệm' : 'Giáo viên',
      suggestions: [
        'Lịch dạy hôm nay và cả tuần của tôi thế nào?',
        'Lớp chủ nhiệm hôm nay có ai vắng và học sinh nào cần lưu ý?',
        'Các sổ điểm bộ môn của tôi đã nhập và công bố chưa?',
        'Tổ chuyên môn của tôi có kế hoạch nào đang chờ duyệt?',
        'Quy định nhập điểm thi bù lần 2 theo Thông tư 22?',
      ],
    };
  }

  if (roles.has('guardian')) {
    return {
      roleGroup: 'GUARDIAN',
      roleLabel: 'Phụ huynh',
      suggestions: [
        'Hôm nay con tôi học những môn gì?',
        'Điểm các môn đã công bố của con tôi trong học kỳ này?',
        'Kết quả học bạ năm học trước của con tôi?',
        'Con tôi vắng bao nhiêu buổi từ đầu năm học?',
        'Con tôi đang mượn sách thư viện nào, khi nào hết hạn?',
      ],
    };
  }

  if (roles.has('student')) {
    return {
      roleGroup: 'STUDENT',
      roleLabel: 'Học sinh',
      suggestions: [
        'Hôm nay em học gì?',
        'Điểm Toán và điểm trung bình các môn của em?',
        'Sách em mượn khi nào hết hạn?',
        'Em nghỉ bao nhiêu buổi trong năm học này?',
        'Lớp em đang có đề ôn tập trực tuyến nào được giao?',
        'Kết quả học bạ năm trước của em thế nào?',
      ],
    };
  }

  return {
    roleGroup: 'STAFF',
    roleLabel: 'Cán bộ nhân viên',
    suggestions: [
      'Nội quy giờ giấc học tập của trường thế nào?',
      'Quy định đánh giá xếp loại học sinh theo Thông tư 22?',
      'Hướng dẫn sử dụng cổng thông tin nhà trường?',
    ],
  };
}

export function normalizeCitationHref(rawUrl: string | null | undefined): string {
  if (!rawUrl || !rawUrl.trim()) return '/';
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('/')) {
    return trimmed;
  }
  return `/${trimmed}`;
}

const CMS_AUTHOR_ROLES = [
  'admin',
  'principal',
  'hieu_truong',
  'pho_hieu_truong',
  'giao_vu',
  'doan_truong',
  'van_phong',
];
const CMS_PUBLISHER_ROLES = ['principal', 'hieu_truong', 'pho_hieu_truong'];

export function hasCmsAutoPostPermission(
  user: Principal | null | undefined,
  publicView = false
): boolean {
  if (publicView || !user) return false;
  return (user.grants ?? []).some(
    (g) => g.scopeType === 'GLOBAL' && g.scopeId === '*' && CMS_AUTHOR_ROLES.includes(g.roleId)
  );
}

export function hasCmsDirectPublishPermission(
  user: Principal | null | undefined,
  publicView = false
): boolean {
  if (publicView || !user) return false;
  return (user.grants ?? []).some(
    (g) => g.scopeType === 'GLOBAL' && g.scopeId === '*' && CMS_PUBLISHER_ROLES.includes(g.roleId)
  );
}

export function formatTurnBadgeLabel(ans: AiAnswerResponse): { text: string; color: string } {
  if (ans.refused) {
    const statusText = (ans.status && AI_STATUS_LABELS[ans.status]) || 'Lưu ý phạm vi hỗ trợ';
    return { text: statusText, color: 'orange' };
  }
  if (ans.answerMode && AI_ANSWER_MODE_LABELS[ans.answerMode]) {
    const color =
      ans.answerMode === 'PERSONAL_DATA'
        ? 'green'
        : ans.answerMode === 'CONTENT_ASSISTANT'
          ? 'geekblue'
          : ans.answerMode === 'LLM_GEMINI' || ans.answerMode === 'LLM_GENERATED'
            ? 'purple'
            : 'blue';
    return { text: AI_ANSWER_MODE_LABELS[ans.answerMode], color };
  }
  if (ans.tier === 1) {
    return { text: 'Dữ liệu cá nhân theo quyền', color: 'green' };
  }
  if (ans.tier === 3) {
    return { text: 'Trợ lý thông minh (Gemini)', color: 'purple' };
  }
  return { text: 'Tra cứu có nguồn tham khảo', color: 'blue' };
}

export const schoolAiApi = {
  async getSuggestions(
    user: Principal | null | undefined,
    publicView = false
  ): Promise<AiSuggestionsResponse> {
    const fallback = resolveClientRoleProfile(user, publicView);
    try {
      const endpoint = publicView || !user ? '/public/ai/suggestions' : '/ai/suggestions';
      const data = await apiClient.get<Partial<AiSuggestionsResponse>>(endpoint);
      const serverList = Array.isArray(data?.suggestions)
        ? data.suggestions.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        : [];
      // Ưu tiên danh sách câu gợi ý chuẩn đã kiểm chứng từ máy chủ theo đúng vai trò
      const resolvedSuggestions = serverList.length > 0 ? serverList : fallback.suggestions;
      return {
        roleGroup: data?.roleGroup || fallback.roleGroup,
        roleLabel:
          data?.roleLabel ||
          (data?.roleGroup ? AI_ROLE_GROUP_LABELS[data.roleGroup] : undefined) ||
          fallback.roleLabel,
        disclaimer: data?.disclaimer || AI_PRIVACY_DISCLAIMER,
        suggestions: resolvedSuggestions,
        capabilities: data?.capabilities,
        sessionTurns: Array.isArray(data?.sessionTurns) ? data.sessionTurns : [],
        contentDraft: data?.contentDraft ?? null,
      };
    } catch {
      return {
        roleGroup: fallback.roleGroup,
        roleLabel: fallback.roleLabel,
        disclaimer: AI_PRIVACY_DISCLAIMER,
        suggestions: fallback.suggestions,
        sessionTurns: [],
        contentDraft: null,
      };
    }
  },

  async ask(
    params: {
      question: string;
      studentId?: number | null;
      resetSession?: boolean;
      mode?: AiToolMode;
      attachments?: AiAttachmentInput[];
      forceContentDraft?: boolean;
    },
    opts: { publicView?: boolean; isAuthenticated?: boolean } = {}
  ): Promise<AiAnswerResponse> {
    try {
      await authApi.getCsrf();
    } catch {
      // Bỏ qua nếu prefetch CSRF lỗi tạm thời
    }

    const mode = params.mode ?? 'ask';
    const usePublic = Boolean(opts.publicView || !opts.isAuthenticated);
    const isDraftPostMode = mode === 'draft-post' && !usePublic;
    const effectiveMode = isDraftPostMode ? 'ask' : mode;
    const endpoint = usePublic ? `/public/ai/${effectiveMode}` : `/ai/${effectiveMode}`;

    const body: Record<string, unknown> = {
      question: params.question.trim(),
    };
    if (effectiveMode === 'ask') {
      if (params.studentId != null) {
        body.studentId = params.studentId;
      }
      if (params.resetSession) {
        body.resetSession = true;
      }
      if (!usePublic && Array.isArray(params.attachments) && params.attachments.length > 0) {
        body.attachments = params.attachments;
      }
      if (!usePublic && (isDraftPostMode || params.forceContentDraft)) {
        body.forceContentDraft = true;
      }
    }

    const raw = await apiClient.post<Partial<AiAnswerResponse>>(endpoint, body);
    return {
      receiptId: raw?.receiptId ?? null,
      answer: typeof raw?.answer === 'string' ? raw.answer : '',
      citations: Array.isArray(raw?.citations) ? raw.citations : [],
      refused: Boolean(raw?.refused),
      draft: Boolean(raw?.draft),
      status: raw?.status,
      answerMode: raw?.answerMode,
      policyVersion: raw?.policyVersion,
      tier: raw?.tier,
      llmUsed:
        typeof raw?.llmUsed === 'boolean'
          ? raw.llmUsed
          : raw?.answerMode === 'LLM_GEMINI' || raw?.answerMode === 'LLM_GENERATED',
      llmModel: raw?.llmModel ?? null,
      disclaimer: raw?.disclaimer || AI_PRIVACY_DISCLAIMER,
      structuredData: raw?.structuredData ?? null,
      suggestedQuestions: Array.isArray(raw?.suggestedQuestions) ? raw.suggestedQuestions : [],
      contentDraft: raw?.contentDraft ?? null,
    };
  },

  async getContentDraft(): Promise<AiContentDraftDto | null> {
    return apiClient.get<AiContentDraftDto | null>('/ai/content-draft');
  },

  async runContentDraftAction(req: AiDraftActionRequest): Promise<AiDraftActionResponse> {
    try {
      await authApi.getCsrf();
    } catch {
      // ignore prefetch failure
    }
    return apiClient.post<AiDraftActionResponse>('/ai/content-draft/action', req);
  },

  async uploadChatImage(file: File): Promise<{ id: string; originalName: string; contentType: string }> {
    const allowed = ['image/png', 'image/jpeg'];
    if (!allowed.includes(file.type)) {
      throw new Error('Chỉ hỗ trợ ảnh định dạng PNG hoặc JPEG.');
    }
    if (file.size <= 0 || file.size > 10 * 1024 * 1024) {
      throw new Error('Dung lượng ảnh tối đa 10 MB.');
    }
    try {
      await authApi.getCsrf();
    } catch {
      // ignore prefetch failure
    }
    const uploaded = await attendanceApi.upload(file);
    return {
      id: uploaded.id,
      originalName: uploaded.name || file.name || 'image.png',
      contentType: uploaded.contentType || file.type,
    };
  },

  async clearConversation(isAuthenticated: boolean): Promise<void> {
    if (!isAuthenticated) return;
    try {
      await authApi.getCsrf();
    } catch {
      // ignore
    }
    try {
      await apiClient.delete('/ai/conversation');
    } catch {
      // Nếu khách hoặc phiên hết hạn, chỉ xóa trên giao diện
    }
  },

  async sendFeedback(receiptId: string, helpful: boolean): Promise<void> {
    await apiClient.post('/ai/feedback', { receiptId, helpful });
  },
};
