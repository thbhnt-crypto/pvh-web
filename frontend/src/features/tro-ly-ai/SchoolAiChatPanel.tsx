import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Card,
  Input,
  Select,
  Space,
  Spin,
  Tag,
  Typography,
} from 'antd';
import {
  Bot,
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  ImagePlus,
  Send,
  ShieldCheck,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import { academicApi } from '@/api/academic';
import { useAuth } from '@/context/useAuth';
import { AiContentDraftCard } from './AiContentDraftCard';
import { SafeAiMarkdown } from './SafeAiMarkdown';
import { StructuredAnswerBlock } from './StructuredAnswerBlock';
import {
  AI_GEMINI_NOTICE,
  AI_PRIVACY_DISCLAIMER,
  formatFriendlyAiError,
  formatTurnBadgeLabel,
  hasCmsAutoPostPermission,
  normalizeCitationHref,
  schoolAiApi,
} from './api';
import type {
  AiAttachmentRole,
  AiChatTurn,
  AiContentDraftDto,
  AiDraftActionRequest,
  AiPendingAttachment,
  AiSuggestionsResponse,
  AiToolMode,
} from './types';

export interface SchoolAiChatPanelProps {
  publicView?: boolean;
  compact?: boolean;
}

export const SchoolAiChatPanel: React.FC<SchoolAiChatPanelProps> = ({
  publicView = false,
  compact = false,
}) => {
  const { user } = useAuth();
  const { message } = App.useApp();
  const queryClient = useQueryClient();

  const isAuthenticated = !publicView && Boolean(user);
  const isGuardian =
    isAuthenticated && (user?.grants ?? []).some((g) => g.roleId === 'guardian');
  const canUseEditorialTools =
    isAuthenticated &&
    (user?.grants ?? []).some(
      (g) =>
        g.scopeType === 'GLOBAL' &&
        g.scopeId === '*' &&
        ['principal', 'hieu_truong', 'pho_hieu_truong', 'giao_vu', 'van_phong'].includes(g.roleId)
    );

  const [liveTurns, setLiveTurns] = useState<AiChatTurn[]>([]);
  const [clearedHistory, setClearedHistory] = useState(false);
  const [inputText, setInputText] = useState('');
  const [mode, setMode] = useState<AiToolMode>('ask');
  const [busy, setBusy] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [draftActionBusy, setDraftActionBusy] = useState(false);
  const [pendingAttachments, setPendingAttachments] = useState<AiPendingAttachment[]>([]);
  const [unhydratedDraft, setUnhydratedDraft] = useState<AiContentDraftDto | null | undefined>(undefined);
  const [pendingQuestion, setPendingQuestion] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [ratedReceipts, setRatedReceipts] = useState<Record<string, boolean>>({});
  const [selectedChildId, setSelectedChildId] = useState<number | undefined>(undefined);

  const submitLockRef = useRef(false);
  const turnSeqRef = useRef(1);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const suggestionsKey = useMemo(
    () => ['school-ai', 'suggestions', publicView ? 'public' : (user?.id ?? 'guest')] as const,
    [publicView, user?.id]
  );

  const suggestionsQuery = useQuery({
    queryKey: suggestionsKey,
    queryFn: () => schoolAiApi.getSuggestions(user, publicView),
    staleTime: 30000,
    retry: false,
  });

  const canAutoPostContent =
    !publicView &&
    isAuthenticated &&
    (suggestionsQuery.data?.capabilities?.canAutoPostContent ?? hasCmsAutoPostPermission(user, publicView));

  const syncActiveDraft = (nextDraft: AiContentDraftDto | null) => {
    setUnhydratedDraft(nextDraft);
    queryClient.setQueryData<AiSuggestionsResponse>(suggestionsKey, (prev) =>
      prev ? { ...prev, contentDraft: nextDraft } : prev
    );
  };

  const activeDraft: AiContentDraftDto | null =
    suggestionsQuery.data !== undefined
      ? clearedHistory && unhydratedDraft === null
        ? null
        : (suggestionsQuery.data.contentDraft ?? null)
      : (unhydratedDraft ?? null);

  const invalidatePortalContentCaches = () => {
    void Promise.all(
      ['cms', 'public-articles', 'public-announcements', 'principal-summary'].map((key) =>
        queryClient.invalidateQueries({ queryKey: [key] })
      )
    );
  };

  const guardianLinksQuery = useQuery({
    queryKey: ['school-ai', 'guardian-links', user?.id],
    queryFn: () => academicApi.links(true),
    enabled: isGuardian,
    retry: false,
  });

  const verifiedChildren = (guardianLinksQuery.data ?? []).filter((l) => l.status === 'VERIFIED');
  const effectiveStudentId = selectedChildId ?? verifiedChildren[0]?.studentId;

  const turns = useMemo<AiChatTurn[]>(() => {
    const serverHistory = clearedHistory ? [] : (suggestionsQuery.data?.sessionTurns ?? []);
    const mappedHistory: AiChatTurn[] = serverHistory.map((h, idx) => ({
      id: `hist-${idx}-${h.askedAt ?? idx}`,
      question: h.question,
      askedAt: h.askedAt,
      isHistorical: true,
      response: {
        receiptId: null,
        answer: h.answer,
        citations: [],
        refused: h.status ? h.status !== 'ANSWERED' && h.status !== 'WELCOME' : false,
        draft: false,
        status: h.status,
        answerMode: h.answerMode,
        tier: h.tier,
        llmUsed:
          typeof h.llmUsed === 'boolean'
            ? h.llmUsed
            : h.answerMode === 'LLM_GEMINI' || h.answerMode === 'LLM_GENERATED',
        llmModel: h.llmModel ?? null,
        disclaimer: AI_PRIVACY_DISCLAIMER,
      },
    }));
    // Tránh nhân đôi lượt vừa hỏi nếu suggestionsQuery refetch lại sessionTurns
    const liveQuestions = new Set(liveTurns.map((t) => `${t.question}::${t.response.answer}`));
    const dedupedHistory = mappedHistory.filter(
      (h) => !liveQuestions.has(`${h.question}::${h.response.answer}`)
    );
    return [...dedupedHistory, ...liveTurns].slice(-10);
  }, [clearedHistory, liveTurns, suggestionsQuery.data?.sessionTurns]);

  useEffect(() => {
    if (typeof chatEndRef.current?.scrollIntoView === 'function') {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [turns.length, busy, activeDraft?.updatedAt]);

  const handleUploadFiles = async (files: FileList | File[]) => {
    if (!canAutoPostContent || uploadingImage || busy) return;
    const list = Array.from(files);
    if (list.length === 0) return;
    const remainingSlots = Math.max(0, 10 - pendingAttachments.length);
    if (remainingSlots === 0) {
      void message.warning('Mỗi lượt chat chỉ đính kèm tối đa 10 ảnh.');
      return;
    }
    setUploadingImage(true);
    setErrorMsg(null);
    try {
      const added: AiPendingAttachment[] = [];
      for (const file of list.slice(0, remainingSlots)) {
        const uploaded = await schoolAiApi.uploadChatImage(file);
        added.push({
          fileId: uploaded.id,
          fileName: uploaded.originalName,
          previewUrl: `/api/v1/files/${uploaded.id}`,
          role: 'AUTO',
        });
      }
      if (added.length > 0) {
        setPendingAttachments((prev) => [...prev, ...added]);
        void message.success(`Đã tải lên ${added.length} ảnh sẵn sàng gửi cùng yêu cầu.`);
      }
    } catch (err) {
      void message.error(formatFriendlyAiError(err));
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const isContentChatMode = mode === 'ask' || mode === 'draft-post';

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (!canAutoPostContent || !isContentChatMode) return;
    const items = e.clipboardData?.items;
    if (!items) return;
    const imageFiles: File[] = [];
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item.kind === 'file' && (item.type === 'image/png' || item.type === 'image/jpeg')) {
        const f = item.getAsFile();
        if (f) imageFiles.push(f);
      }
    }
    if (imageFiles.length > 0) {
      e.preventDefault();
      void handleUploadFiles(imageFiles);
    }
  };

  const handleDraftAction = async (req: AiDraftActionRequest) => {
    if (draftActionBusy || busy) return;
    const closingFinalizedCard =
      req.action === 'DISCARD' &&
      Boolean(
        activeDraft &&
          ['PUBLISHED', 'SCHEDULED', 'SUBMITTED'].includes(activeDraft.draftState)
      );
    setDraftActionBusy(true);
    setErrorMsg(null);
    try {
      const res = await schoolAiApi.runContentDraftAction(req);
      syncActiveDraft(res.draft ?? null);
      if (closingFinalizedCard) {
        void message.info(res.message.replace(/\*\*/g, ''));
      } else {
        void message.success(res.message.replace(/\*\*/g, ''));
      }
      if (
        !closingFinalizedCard &&
        ['SAVE_DRAFT', 'SUBMIT_REVIEW', 'PUBLISH_NOW', 'SCHEDULE_PUBLISH', 'DISCARD'].includes(req.action)
      ) {
        invalidatePortalContentCaches();
        const seq = turnSeqRef.current++;
        setLiveTurns((prev) => [
          ...prev.slice(-9),
          {
            id: `turn-${seq}`,
            question:
              req.action === 'PUBLISH_NOW'
                ? 'Đăng ngay bài viết'
                : req.action === 'SCHEDULE_PUBLISH'
                  ? 'Hẹn giờ đăng bài viết'
                  : req.action === 'SUBMIT_REVIEW'
                    ? 'Gửi Ban Giám hiệu duyệt bài viết'
                    : req.action === 'SAVE_DRAFT'
                      ? 'Lưu bản nháp bài viết'
                      : 'Hủy bản nháp bài viết',
            response: {
              receiptId: null,
              answer: res.message,
              citations: [],
              refused: false,
              draft: res.draft != null && res.draft.draftState !== 'PUBLISHED',
              status: 'ANSWERED',
              answerMode: 'CONTENT_ASSISTANT',
              tier: 2,
              disclaimer: AI_PRIVACY_DISCLAIMER,
              contentDraft: res.draft,
            },
          },
        ]);
      }
    } catch (err) {
      const friendly = formatFriendlyAiError(err);
      setErrorMsg(friendly);
      void message.error(friendly);
    } finally {
      setDraftActionBusy(false);
    }
  };

  const sendQuestion = async (rawQuestion?: string) => {
    const attached =
      rawQuestion === undefined && canAutoPostContent && isContentChatMode ? pendingAttachments : [];
    const typed = (rawQuestion ?? inputText).trim();
    const q = typed || (attached.length > 0 ? 'Đính kèm hình ảnh cho bài viết' : '');
    if (!q || submitLockRef.current || busy || uploadingImage) return;

    submitLockRef.current = true;
    setBusy(true);
    setPendingQuestion(q);
    setErrorMsg(null);
    if (rawQuestion === undefined) {
      setInputText('');
      if (attached.length > 0) {
        setPendingAttachments([]);
      }
    }

    try {
      const res = await schoolAiApi.ask(
        {
          question: q,
          studentId: isGuardian ? effectiveStudentId : undefined,
          mode,
          attachments:
            attached.length > 0
              ? attached.map((a) => ({
                  fileId: a.fileId,
                  fileName: a.fileName,
                  role: a.role,
                  caption: a.caption,
                }))
              : undefined,
        },
        {
          publicView,
          isAuthenticated,
        }
      );
      const seq = turnSeqRef.current++;
      const nextTurn: AiChatTurn = {
        id: `turn-${seq}`,
        question: q,
        response: res,
        attachments:
          attached.length > 0
            ? attached.map((a) => ({
                fileId: a.fileId,
                fileName: a.fileName,
                previewUrl: a.previewUrl,
                role: a.role,
              }))
            : undefined,
      };
      setLiveTurns((prev) => [...prev.slice(-9), nextTurn]);
      if (res.answerMode === 'CONTENT_ASSISTANT') {
        syncActiveDraft(res.contentDraft ?? null);
        if (
          res.contentDraft &&
          ['SAVED_DRAFT', 'SUBMITTED', 'SCHEDULED', 'PUBLISHED'].includes(res.contentDraft.draftState)
        ) {
          invalidatePortalContentCaches();
        }
      }
      if (rawQuestion !== undefined) {
        setInputText('');
      }
    } catch (err) {
      setErrorMsg(formatFriendlyAiError(err));
      if (rawQuestion === undefined) {
        setInputText(typed);
        if (attached.length > 0) {
          setPendingAttachments(attached);
        }
      }
    } finally {
      submitLockRef.current = false;
      setBusy(false);
      setPendingQuestion(null);
    }
  };

  const handleCopyAnswer = async (turnId: string, text: string) => {
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedId(turnId);
      void message.success('Đã sao chép câu trả lời vào bộ nhớ tạm.');
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === turnId ? null : cur));
      }, 2000);
    } catch {
      void message.error('Trình duyệt không cho phép sao chép tự động.');
    }
  };

  const handleFeedback = async (receiptId: string, helpful: boolean) => {
    if (ratedReceipts[receiptId]) return;
    setRatedReceipts((prev) => ({ ...prev, [receiptId]: true }));
    try {
      await schoolAiApi.sendFeedback(receiptId, helpful);
      void message.success('Cảm ơn bạn đã đánh giá câu trả lời.');
    } catch (err) {
      setRatedReceipts((prev) => ({ ...prev, [receiptId]: false }));
      void message.error(formatFriendlyAiError(err));
    }
  };

  const handleClearSession = async () => {
    if (busy || draftActionBusy) return;
    await schoolAiApi.clearConversation(isAuthenticated);
    setClearedHistory(true);
    setLiveTurns([]);
    syncActiveDraft(null);
    queryClient.setQueryData<AiSuggestionsResponse>(suggestionsKey, (prev) =>
      prev ? { ...prev, sessionTurns: [], contentDraft: null } : prev
    );
    setPendingAttachments([]);
    setErrorMsg(null);
    void message.success('Đã xóa lịch sử hội thoại trong phiên hiện tại.');
  };

  const info = suggestionsQuery.data;
  const suggestions = info?.suggestions ?? [];
  const disclaimerText = info?.disclaimer || AI_PRIVACY_DISCLAIMER;

  return (
    <Card
      className="pvh-school-ai-card"
      size={compact ? 'small' : 'default'}
      style={{
        borderRadius: 10,
        border: '1px solid #D9E1EA',
        width: '100%',
        maxWidth: '100%',
        minWidth: 0,
      }}
      title={
        <Space wrap size={8}>
          <Bot size={20} color="#173B5B" />
          <span style={{ fontWeight: 700, color: '#173B5B' }}>
            {publicView ? 'Trợ lý AI Cổng thông tin Nhà trường' : 'Trợ lý AI Trường THPT Phan Văn Hớn'}
          </span>
          {info?.roleLabel && <Tag color="geekblue">{info.roleLabel}</Tag>}
          {info?.capabilities?.llmConfigured && (
            <Tag color="purple" icon={<Sparkles size={12} style={{ marginRight: 4 }} />}>
              Tăng cường AI
            </Tag>
          )}
        </Space>
      }
      extra={
        turns.length > 0 ? (
          <Button
            size="small"
            icon={<Trash2 size={14} />}
            disabled={busy}
            onClick={() => void handleClearSession()}
          >
            Xóa hội thoại
          </Button>
        ) : null
      }
    >
      <Space direction="vertical" size="middle" style={{ width: '100%', minWidth: 0 }}>
        {/* Lựa chọn con cho Phụ huynh có nhiều con */}
        {isGuardian && verifiedChildren.length > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Typography.Text strong style={{ fontSize: 13 }}>
              Tra cứu cho học sinh:
            </Typography.Text>
            <Select
              aria-label="Chọn con cần hỏi trợ lý"
              size="small"
              style={{ width: 250, maxWidth: '100%' }}
              value={effectiveStudentId}
              onChange={setSelectedChildId}
              options={verifiedChildren.map((c) => ({
                value: c.studentId,
                label: `${c.studentCode ?? ''} — ${c.studentName ?? `Học sinh #${c.studentId}`}`,
              }))}
            />
          </div>
        )}

        {/* Câu hỏi gợi ý theo đúng vai trò */}
        <div>
          <Typography.Text
            type="secondary"
            style={{ fontSize: 12.5, display: 'block', marginBottom: 6 }}
          >
            Câu hỏi gợi ý nhanh theo vai trò của bạn:
          </Typography.Text>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {suggestions.map((qText) => (
              <Button
                key={qText}
                size="small"
                disabled={busy}
                onClick={() => void sendQuestion(qText)}
                style={{
                  whiteSpace: 'normal',
                  height: 'auto',
                  textAlign: 'left',
                  padding: '4px 10px',
                  borderRadius: 16,
                  background: '#F8FAFC',
                  borderColor: '#CBD5E1',
                  fontSize: 12.5,
                  maxWidth: '100%',
                }}
              >
                {qText}
              </Button>
            ))}
          </div>
        </div>

        {/* Khung lịch sử hội thoại trong phiên */}
        <div
          aria-live="polite"
          data-testid="ai-chat-history"
          style={{
            background: '#F8FAFC',
            border: '1px solid #E2E8F0',
            borderRadius: 8,
            padding: compact ? 10 : 14,
            minHeight: compact ? 220 : 260,
            maxHeight: compact ? '52vh' : 520,
            overflowY: 'auto',
            overflowX: 'hidden',
          }}
        >
          {turns.length === 0 && !busy && !activeDraft ? (
            <div style={{ textAlign: 'center', padding: '28px 12px', color: '#64748B' }}>
              <Bot size={32} color="#173B5B" style={{ opacity: 0.75, marginBottom: 8 }} />
              <div style={{ fontWeight: 600, color: '#334155', marginBottom: 4 }}>
                Xin chào{user?.fullName ? `, ${user.fullName}` : ''}! Bạn cần hỗ trợ thông tin gì hôm nay?
              </div>
              <div style={{ fontSize: 13 }}>
                Chọn một câu hỏi gợi ý phía trên hoặc gõ câu hỏi tiếng Việt (có dấu hoặc không dấu, ví dụ:{' '}
                <code>tkb hôm nay</code>, <code>điểm toán</code>, <code>quy chế TT22</code>).
              </div>
            </div>
          ) : (
            <Space direction="vertical" size="middle" style={{ width: '100%', minWidth: 0 }}>
              {turns.map((turn) => {
                const badge = formatTurnBadgeLabel(turn.response);
                const isCopied = copiedId === turn.id;
                return (
                  <div
                    key={turn.id}
                    data-testid="ai-chat-turn"
                    style={{ width: '100%', minWidth: 0 }}
                  >
                    {/* Câu hỏi của người dùng */}
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'flex-end',
                        marginBottom: 8,
                      }}
                    >
                      <div
                        style={{
                          background: '#173B5B',
                          color: '#FFFFFF',
                          padding: '8px 12px',
                          borderRadius: '12px 12px 2px 12px',
                          maxWidth: '88%',
                          overflowWrap: 'anywhere',
                          fontSize: 13.5,
                        }}
                      >
                        {turn.question}
                        {turn.attachments && turn.attachments.length > 0 && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                            {turn.attachments.map((att) => (
                              <span
                                key={att.fileId}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 5,
                                  background: 'rgba(255,255,255,0.16)',
                                  padding: '2px 7px',
                                  borderRadius: 6,
                                  fontSize: 11.5,
                                }}
                              >
                                {att.previewUrl && (
                                  <img
                                    src={att.previewUrl}
                                    alt={att.fileName}
                                    style={{ width: 20, height: 20, objectFit: 'cover', borderRadius: 3 }}
                                  />
                                )}
                                <span>{att.fileName}</span>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Phản hồi của Trợ lý AI */}
                    <div
                      style={{
                        background: '#FFFFFF',
                        border: turn.response.refused
                          ? '1px solid #FDBA74'
                          : '1px solid #E2E8F0',
                        borderRadius: '12px 12px 12px 2px',
                        padding: '10px 12px',
                        maxWidth: '100%',
                        minWidth: 0,
                        overflowWrap: 'anywhere',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: 6,
                          marginBottom: 6,
                        }}
                      >
                        <Space wrap size={4}>
                          <Tag color={badge.color} style={{ margin: 0 }}>
                            {badge.text}
                          </Tag>
                          {turn.response.llmUsed && (
                            <Tag color="purple" style={{ margin: 0, whiteSpace: 'normal' }}>
                              {AI_GEMINI_NOTICE}
                            </Tag>
                          )}
                          {turn.response.draft && (
                            <Tag color="gold" style={{ margin: 0 }}>
                              Dự thảo cần duyệt trước khi ban hành
                            </Tag>
                          )}
                        </Space>

                        <Button
                          size="small"
                          type="text"
                          aria-label="Sao chép câu trả lời"
                          icon={isCopied ? <Check size={13} /> : <Copy size={13} />}
                          onClick={() => void handleCopyAnswer(turn.id, turn.response.answer)}
                          style={{ fontSize: 12, paddingInline: 6, height: 24 }}
                        >
                          {isCopied ? 'Đã chép' : 'Sao chép'}
                        </Button>
                      </div>

                      <div
                        data-testid="ai-answer-body"
                        style={{
                          lineHeight: 1.55,
                          color: '#0F172A',
                          fontSize: 13.5,
                        }}
                      >
                        <SafeAiMarkdown text={turn.response.answer} />
                      </div>

                      {/* Bảng / Thẻ số liệu / Danh sách cấu trúc */}
                      <StructuredAnswerBlock data={turn.response.structuredData} />

                      {/* Trích dẫn nguồn bấm mở được */}
                      {turn.response.citations.length > 0 && (
                        <div
                          data-testid="ai-citations"
                          style={{
                            marginTop: 10,
                            paddingTop: 8,
                            borderTop: '1px dashed #CBD5E1',
                          }}
                        >
                          <Typography.Text
                            strong
                            style={{ fontSize: 12, color: '#334155', display: 'block', marginBottom: 4 }}
                          >
                            <BookOpen
                              size={13}
                              style={{ verticalAlign: 'text-bottom', marginRight: 4 }}
                            />
                            Nguồn trích dẫn tham khảo:
                          </Typography.Text>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            {turn.response.citations.map((cit, cIdx) => {
                              const href = normalizeCitationHref(cit.url);
                              return (
                                <a
                                  key={cit.chunkId || `${cit.sourceId ?? cIdx}-${cIdx}`}
                                  href={href}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 5,
                                    fontSize: 12.5,
                                    color: '#0B57D0',
                                    textDecoration: 'none',
                                    fontWeight: 500,
                                  }}
                                >
                                  <ExternalLink size={12} style={{ flexShrink: 0 }} />
                                  <span>
                                    {cit.title}
                                    {cit.revision ? ` (bản ${cit.revision})` : ''}
                                  </span>
                                </a>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Điều hướng khi cổng công khai từ chối dữ liệu cá nhân */}
                      {(turn.response.status === 'AUTH_REQUIRED' ||
                        turn.response.status === 'PERSONAL_TOOL_REQUIRED') && (
                        <div style={{ marginTop: 8 }}>
                          {user ? (
                            <Link to="/portal/tro-ly-ai">
                              <Button size="small" type="primary" ghost>
                                Mở Trợ lý AI cổng nội bộ để xem dữ liệu cá nhân
                              </Button>
                            </Link>
                          ) : (
                            <Link to="/login">
                              <Button size="small" type="primary" ghost>
                                Đăng nhập cổng nội bộ để xem dữ liệu cá nhân
                              </Button>
                            </Link>
                          )}
                        </div>
                      )}

                      {/* Gợi ý câu hỏi tiếp theo */}
                      {Array.isArray(turn.response.suggestedQuestions) &&
                        turn.response.suggestedQuestions.length > 0 && (
                          <div
                            style={{
                              marginTop: 8,
                              display: 'flex',
                              flexWrap: 'wrap',
                              gap: 6,
                            }}
                          >
                            {turn.response.suggestedQuestions.slice(0, 3).map((sq) => (
                              <Button
                                key={sq}
                                size="small"
                                disabled={busy}
                                onClick={() => void sendQuestion(sq)}
                                style={{
                                  fontSize: 12,
                                  height: 'auto',
                                  whiteSpace: 'normal',
                                  textAlign: 'left',
                                  padding: '2px 8px',
                                }}
                              >
                                {sq}
                              </Button>
                            ))}
                          </div>
                        )}

                      {/* Đánh giá câu trả lời */}
                      {isAuthenticated && turn.response.receiptId && (
                        <div style={{ marginTop: 8, display: 'flex', gap: 6 }}>
                          <Button
                            size="small"
                            type="text"
                            icon={<ThumbsUp size={12} />}
                            disabled={Boolean(ratedReceipts[turn.response.receiptId])}
                            onClick={() => void handleFeedback(turn.response.receiptId!, true)}
                            style={{ fontSize: 12, height: 24, paddingInline: 6 }}
                          >
                            Hữu ích
                          </Button>
                          <Button
                            size="small"
                            type="text"
                            icon={<ThumbsDown size={12} />}
                            disabled={Boolean(ratedReceipts[turn.response.receiptId])}
                            onClick={() => void handleFeedback(turn.response.receiptId!, false)}
                            style={{ fontSize: 12, height: 24, paddingInline: 6 }}
                          >
                            Chưa sát ý
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Thẻ xem trước bài viết đang soạn / vừa đăng (đồng bộ từ DB qua phiên) */}
              {canAutoPostContent && activeDraft && (
                <AiContentDraftCard
                  key={`draft-${activeDraft.id ?? 'active'}`}
                  draft={activeDraft}
                  compact={compact}
                  busy={busy || draftActionBusy}
                  onAction={handleDraftAction}
                />
              )}

              {/* Trạng thái đang trả lời (loading) */}
              {busy && (
                <div role="status" data-testid="ai-loading-indicator">
                  {pendingQuestion && (
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'flex-end',
                        marginBottom: 8,
                      }}
                    >
                      <div
                        style={{
                          background: '#173B5B',
                          color: '#FFFFFF',
                          padding: '8px 12px',
                          borderRadius: '12px 12px 2px 12px',
                          maxWidth: '88%',
                          overflowWrap: 'anywhere',
                          fontSize: 13.5,
                        }}
                      >
                        {pendingQuestion}
                      </div>
                    </div>
                  )}
                  <div
                    style={{
                      background: '#FFFFFF',
                      border: '1px solid #CBD5E1',
                      borderRadius: '12px 12px 12px 2px',
                      padding: '10px 14px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <Spin size="small" />
                    <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                      Trợ lý đang tra cứu dữ liệu và tổng hợp câu trả lời...
                    </Typography.Text>
                  </div>
                </div>
              )}

              <div ref={chatEndRef} />
            </Space>
          )}
        </div>

        {/* Thông báo lỗi thân thiện tiếng Việt (không lộ mã thô) */}
        {errorMsg && (
          <Alert
            type="error"
            showIcon
            closable
            onClose={() => setErrorMsg(null)}
            message="Chưa thể hoàn tất yêu cầu"
            description={errorMsg}
          />
        )}

        {/* Bộ nhập câu hỏi */}
        <div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 8,
              marginBottom: 8,
            }}
          >
            <Select<AiToolMode>
              aria-label="Chế độ trợ lý AI"
              size="small"
              disabled={busy}
              value={mode}
              onChange={setMode}
              style={{ width: 290, maxWidth: '100%' }}
              options={[
                { value: 'ask', label: 'Hỏi đáp thông minh (dữ liệu & quy chế)' },
                { value: 'search', label: 'Tra cứu trích đoạn văn bản nhà trường' },
                ...(canAutoPostContent
                  ? [{ value: 'draft-post' as const, label: 'Soạn & Đăng bài tự động (kèm ảnh)' }]
                  : []),
                ...(canUseEditorialTools
                  ? [{ value: 'summarize' as const, label: 'Tóm tắt văn bản hành chính' }]
                  : []),
              ]}
            />

            {canAutoPostContent && isContentChatMode && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg"
                  multiple
                  aria-label="Chọn ảnh đính kèm bài viết"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    if (e.target.files) {
                      void handleUploadFiles(e.target.files);
                    }
                  }}
                />
                <Button
                  size="small"
                  icon={<ImagePlus size={14} />}
                  loading={uploadingImage}
                  disabled={busy || draftActionBusy}
                  onClick={() => fileInputRef.current?.click()}
                >
                  Đính kèm ảnh (PNG/JPG)
                </Button>
              </>
            )}
          </div>

          {/* Danh sách ảnh đang chờ gửi kèm tin nhắn */}
          {canAutoPostContent && pendingAttachments.length > 0 && (
            <div
              data-testid="ai-pending-attachments"
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 8,
                marginBottom: 8,
                padding: 8,
                borderRadius: 8,
                background: '#F1F5F9',
                border: '1px solid #CBD5E1',
              }}
            >
              {pendingAttachments.map((att) => (
                <div
                  key={att.fileId}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    background: '#FFFFFF',
                    border: '1px solid #CBD5E1',
                    borderRadius: 8,
                    padding: '4px 6px',
                  }}
                >
                  <img
                    src={att.previewUrl}
                    alt={att.fileName}
                    style={{ width: 32, height: 32, objectFit: 'cover', borderRadius: 4 }}
                  />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <span
                      style={{
                        fontSize: 11.5,
                        maxWidth: 120,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        fontWeight: 500,
                      }}
                      title={att.fileName}
                    >
                      {att.fileName}
                    </span>
                    <Select<AiAttachmentRole>
                      size="small"
                      aria-label={`Vai trò ảnh ${att.fileName}`}
                      value={att.role}
                      style={{ width: 108, fontSize: 11 }}
                      options={[
                        { value: 'AUTO', label: 'Tự động' },
                        { value: 'COVER', label: 'Ảnh bìa' },
                        { value: 'GALLERY', label: 'Ảnh minh họa' },
                      ]}
                      onChange={(role) =>
                        setPendingAttachments((prev) =>
                          prev.map((item) => (item.fileId === att.fileId ? { ...item, role } : item))
                        )
                      }
                    />
                  </div>
                  <Button
                    size="small"
                    type="text"
                    aria-label={`Gỡ ảnh ${att.fileName}`}
                    icon={<X size={13} />}
                    onClick={() =>
                      setPendingAttachments((prev) => prev.filter((item) => item.fileId !== att.fileId))
                    }
                  />
                </div>
              ))}
            </div>
          )}

          <Input.TextArea
            aria-label="Câu hỏi cho trợ lý"
            value={inputText}
            disabled={busy}
            rows={compact ? 2 : 3}
            maxLength={4000}
            placeholder={
              mode === 'summarize'
                ? 'Dán nội dung văn bản cần tóm tắt ý chính...'
                : mode === 'draft-post'
                  ? 'Nhập chủ đề hoặc nội dung bài viết cần soạn & đăng (hỗ trợ đính kèm / dán ảnh Ctrl+V)...'
                  : mode === 'draft-announcement'
                    ? 'Nhập nội dung chính cần soạn dự thảo thông báo...'
                    : canAutoPostContent
                      ? 'Nhập câu hỏi hoặc yêu cầu soạn/sửa/đăng bài (có thể dán ảnh Ctrl+V hoặc đính kèm ảnh PNG/JPG)...'
                      : 'Nhập câu hỏi tiếng Việt (Enter để gửi, Shift+Enter để xuống dòng)...'
            }
            onChange={(e) => setInputText(e.target.value)}
            onPaste={handlePaste}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void sendQuestion();
              }
            }}
          />

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 8,
              marginTop: 8,
            }}
          >
            <Typography.Text
              type="secondary"
              data-testid="ai-privacy-disclaimer"
              style={{
                fontSize: 12.5,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                color: '#475569',
              }}
            >
              <ShieldCheck size={14} color="#15803D" style={{ flexShrink: 0 }} />
              <span>{disclaimerText}</span>
            </Typography.Text>

            <Button
              type="primary"
              icon={<Send size={14} />}
              loading={busy}
              disabled={(!inputText.trim() && pendingAttachments.length === 0) || uploadingImage}
              onClick={() => void sendQuestion()}
            >
              Gửi câu hỏi
            </Button>
          </div>
        </div>
      </Space>
    </Card>
  );
};
