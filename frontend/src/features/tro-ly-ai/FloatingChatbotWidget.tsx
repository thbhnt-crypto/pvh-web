import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { App } from 'antd';
import {
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  ImagePlus,
  Maximize2,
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
} from './types';
import './FloatingChatbotWidget.css';

const BLUE = '#1668FF';
const LAUNCHER = 64;
const MARGIN = 20;
const GAP = 14;
const WIN_W = 372;
const WIN_H = 580;
const DRAG_THRESHOLD = 5;
const STORAGE_KEY = 'pvh-chatbot-widget-pos';

type Pos = { x: number; y: number };

export interface FloatingChatbotWidgetProps {
  publicView?: boolean;
  snapToEdges?: boolean;
  openButtonLabel?: string;
  closeButtonLabel?: string;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(Math.max(v, min), Math.max(min, max));
}

function viewport(): { w: number; h: number } {
  if (typeof window === 'undefined') return { w: 1280, h: 800 };
  return { w: window.innerWidth, h: window.innerHeight };
}

function defaultPos(): Pos {
  const { w, h } = viewport();
  return clampPos({ x: w - LAUNCHER - MARGIN - 8, y: h - LAUNCHER - MARGIN - 8 });
}

function clampPos(p: Pos): Pos {
  const { w, h } = viewport();
  return {
    x: clamp(p.x, MARGIN, w - LAUNCHER - MARGIN),
    y: clamp(p.y, MARGIN, h - LAUNCHER - MARGIN),
  };
}

function snapPos(p: Pos): Pos {
  const { w } = viewport();
  const centerX = p.x + LAUNCHER / 2;
  return clampPos({ x: centerX < w / 2 ? MARGIN : w - LAUNCHER - MARGIN, y: p.y });
}

function readSavedPos(snap: boolean): Pos {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed: unknown = JSON.parse(saved);
      if (
        parsed &&
        typeof parsed === 'object' &&
        'x' in parsed &&
        'y' in parsed &&
        typeof (parsed as Pos).x === 'number' &&
        typeof (parsed as Pos).y === 'number' &&
        Number.isFinite((parsed as Pos).x) &&
        Number.isFinite((parsed as Pos).y)
      ) {
        return snap ? snapPos(parsed as Pos) : clampPos(parsed as Pos);
      }
    }
  } catch {
    // Bỏ qua lỗi đọc localStorage (chế độ riêng tư / sandbox)
  }
  const initial = defaultPos();
  return snap ? snapPos(initial) : initial;
}

function BubbleIcon({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <path
        d="M16 4C9.37 4 4 8.92 4 15c0 3.13 1.43 5.95 3.72 7.95L6.6 27.4a.8.8 0 0 0 1.13.9l5.03-2.5c1.03.2 2.11.3 3.24.3 6.63 0 12-4.92 12-11S22.63 4 16 4Z"
        fill="white"
      />
      <circle cx="11.6" cy="13.4" r="1.6" fill={BLUE} />
      <circle cx="20.4" cy="13.4" r="1.6" fill={BLUE} />
      <path
        d="M11 17.6c1.2 1.7 3 2.6 5 2.6s3.8-.9 5-2.6"
        stroke={BLUE}
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function SendIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4.4 11.1 19.2 4.3c.7-.3 1.4.4 1.1 1.1l-6.8 14.8c-.3.7-1.3.6-1.5-.1l-1.6-5.4a1 1 0 0 0-.6-.6L4.4 12.6c-.7-.2-.8-1.2 0-1.5Z"
        fill="currentColor"
      />
    </svg>
  );
}

function CloseIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M6 6l12 12M18 6 6 18"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function Avatar({ size = 40 }: { size?: number }) {
  return (
    <div className="pvh-chat-avatar" style={{ width: size, height: size }}>
      <BubbleIcon size={size * 0.55} />
    </div>
  );
}

const FloatingChatbotWidgetInner: React.FC<FloatingChatbotWidgetProps> = ({
  publicView = false,
  snapToEdges = true,
  openButtonLabel,
  closeButtonLabel,
}) => {
  const { user } = useAuth();
  const { message } = App.useApp();
  const queryClient = useQueryClient();

  const isAuthenticated = !publicView && Boolean(user);
  const isGuardian =
    isAuthenticated && (user?.grants ?? []).some((g) => g.roleId === 'guardian');

  const [pos, setPos] = useState<Pos>(() => readSavedPos(snapToEdges));
  const [open, setOpen] = useState(false);
  const [hasOpened, setHasOpened] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [vp, setVp] = useState(viewport);

  const [liveTurns, setLiveTurns] = useState<AiChatTurn[]>([]);
  const [clearedHistory, setClearedHistory] = useState(false);
  const [draft, setDraft] = useState('');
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

  const dragRef = useRef<{
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);
  const submitLockRef = useRef(false);
  const turnSeqRef = useRef(1);
  const bodyRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const suggestionsKey = useMemo(
    () => ['school-ai', 'suggestions', publicView ? 'public' : (user?.id ?? 'guest')] as const,
    [publicView, user?.id]
  );

  const suggestionsQuery = useQuery({
    queryKey: suggestionsKey,
    queryFn: () => schoolAiApi.getSuggestions(user, publicView),
    enabled: hasOpened,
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
    enabled: hasOpened && isGuardian,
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
    const liveKeys = new Set(liveTurns.map((t) => `${t.question}::${t.response.answer}`));
    const dedupedHistory = mappedHistory.filter(
      (h) => !liveKeys.has(`${h.question}::${h.response.answer}`)
    );
    return [...dedupedHistory, ...liveTurns].slice(-10);
  }, [clearedHistory, liveTurns, suggestionsQuery.data?.sessionTurns]);

  const effectivePos = snapToEdges && !dragging ? snapPos(pos) : pos;

  useEffect(() => {
    const onResize = () => {
      setVp(viewport());
      setPos((p) => (snapToEdges ? snapPos(p) : clampPos(p)));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [snapToEdges]);

  useEffect(() => {
    if (!dragging) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(effectivePos));
      } catch {
        // Bỏ qua lỗi ghi localStorage
      }
    }
  }, [effectivePos, dragging]);

  useLayoutEffect(() => {
    if (!open) return;
    const el = bodyRef.current;
    if (el && typeof el.scrollTo === 'function') {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }
  }, [turns.length, busy, open, errorMsg, activeDraft?.updatedAt]);

  useEffect(() => {
    if (!open) return;
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 260);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const toggleOpen = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next) setHasOpened(true);
      return next;
    });
  };

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    if (typeof e.currentTarget.setPointerCapture === 'function') {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Bỏ qua nếu trình duyệt/jsdom không hỗ trợ pointer capture
      }
    }
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: effectivePos.x,
      originY: effectivePos.y,
      moved: false,
    };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    if (!d.moved) {
      d.moved = true;
      setDragging(true);
    }
    setPos(clampPos({ x: d.originX + dx, y: d.originY + dy }));
  };

  const onPointerUp = () => {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d) return;
    if (d.moved) {
      suppressClickRef.current = true;
      setDragging(false);
      if (snapToEdges) {
        setPos((p) => snapPos(p));
      }
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 0);
    }
  };

  const onLauncherClick = () => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    toggleOpen();
  };

  const handleUploadFiles = async (files: FileList | File[]) => {
    if (!canAutoPostContent || uploadingImage || busy) return;
    const list = Array.from(files);
    if (list.length === 0) return;
    const remaining = Math.max(0, 10 - pendingAttachments.length);
    if (remaining === 0) {
      void message.warning('Mỗi lượt chat chỉ đính kèm tối đa 10 ảnh.');
      return;
    }
    setUploadingImage(true);
    setErrorMsg(null);
    try {
      const added: AiPendingAttachment[] = [];
      for (const file of list.slice(0, remaining)) {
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
        void message.success(`Đã tải lên ${added.length} ảnh.`);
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

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    if (!canAutoPostContent) return;
    const items = e.clipboardData?.items;
    if (!items) return;
    const files: File[] = [];
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item.kind === 'file' && (item.type === 'image/png' || item.type === 'image/jpeg')) {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
    if (files.length > 0) {
      e.preventDefault();
      void handleUploadFiles(files);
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
                    ? 'Gửi Ban Giám hiệu duyệt'
                    : req.action === 'SAVE_DRAFT'
                      ? 'Lưu bản nháp'
                      : 'Hủy bản nháp',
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

  const sendQuestion = async (rawText?: string) => {
    const attached = rawText === undefined && canAutoPostContent ? pendingAttachments : [];
    const typed = (rawText ?? draft).trim();
    const q = typed || (attached.length > 0 ? 'Đính kèm hình ảnh cho bài viết' : '');
    if (!q || submitLockRef.current || busy || uploadingImage) return;

    submitLockRef.current = true;
    setBusy(true);
    setPendingQuestion(q);
    setErrorMsg(null);
    if (rawText === undefined) {
      setDraft('');
      if (attached.length > 0) {
        setPendingAttachments([]);
      }
    }

    try {
      const res = await schoolAiApi.ask(
        {
          question: q,
          studentId: isGuardian ? effectiveStudentId : undefined,
          mode: 'ask',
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
      setLiveTurns((prev) => [
        ...prev.slice(-9),
        {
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
        },
      ]);
      if (res.answerMode === 'CONTENT_ASSISTANT') {
        syncActiveDraft(res.contentDraft ?? null);
        if (
          res.contentDraft &&
          ['SAVED_DRAFT', 'SUBMITTED', 'SCHEDULED', 'PUBLISHED'].includes(res.contentDraft.draftState)
        ) {
          invalidatePortalContentCaches();
        }
      }
      if (rawText !== undefined) {
        setDraft('');
      }
    } catch (err) {
      setErrorMsg(formatFriendlyAiError(err));
      if (rawText === undefined) {
        setDraft(typed);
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

  const welcomeGreeting = publicView
    ? 'Xin chào! 👋 Chào mừng bạn đến với Trợ lý AI Trường THPT Phan Văn Hớn.'
    : `Xin chào${user?.fullName ? `, ${user.fullName}` : ''}! 👋 Chào mừng bạn đến với Trợ lý AI Nhà trường.`;
  const welcomeSubtext = publicView
    ? 'Mình có thể hỗ trợ tra cứu tuyển sinh lớp 10, quy chế Thông tư 22, thư viện và thủ tục nhà trường. Bạn cần tìm hiểu gì hôm nay?'
    : 'Mình có thể hỗ trợ tra cứu lịch học, lịch dạy, điểm số, chuyên cần và quy chế nhà trường theo đúng quyền của bạn.';

  // Neo cửa sổ chat theo vị trí nút nổi, mở về phía có không gian rộng hơn.
  const winW = Math.min(WIN_W, Math.max(280, vp.w - MARGIN * 2));
  const centerX = effectivePos.x + LAUNCHER / 2;
  const centerY = effectivePos.y + LAUNCHER / 2;
  const openLeft = centerX > vp.w / 2;
  const openUp = centerY > vp.h / 2;
  const spaceV = openUp
    ? effectivePos.y - GAP - MARGIN
    : vp.h - (effectivePos.y + LAUNCHER + GAP) - MARGIN;
  const maxSafeH = Math.max(260, vp.h - MARGIN * 2);
  const winH = Math.min(maxSafeH, Math.max(320, Math.min(WIN_H, spaceV)));
  const winLeft = clamp(
    openLeft ? effectivePos.x + LAUNCHER - winW : effectivePos.x,
    MARGIN,
    vp.w - winW - MARGIN
  );
  const winTop = clamp(
    openUp ? effectivePos.y - GAP - winH : effectivePos.y + LAUNCHER + GAP,
    MARGIN,
    vp.h - winH - MARGIN
  );
  const originX = clamp(centerX - winLeft, 0, winW);
  const originY = clamp(centerY - winTop, 0, winH);

  const resolvedOpenLabel =
    openButtonLabel ?? (publicView ? 'Hỏi trợ lý nhà trường' : 'Mở nhanh Trợ lý AI');
  const resolvedCloseLabel =
    closeButtonLabel ?? (publicView ? 'Đóng trợ lý nhà trường' : 'Đóng Trợ lý AI');

  const lastTurn = turns[turns.length - 1];
  const followUpSuggestions =
    !busy && Array.isArray(lastTurn?.response.suggestedQuestions)
      ? lastTurn.response.suggestedQuestions.slice(0, 3)
      : [];

  return (
    <>
      {/* Cửa sổ chatbot nổi */}
      <div
        role="dialog"
        data-testid="floating-chatbot-window"
        aria-label={publicView ? 'Trợ lý AI Cổng thông tin' : 'Trợ lý AI Nhà trường'}
        aria-hidden={!open}
        className="pvh-chat-window"
        style={{
          left: winLeft,
          top: winTop,
          width: winW,
          height: winH,
          transformOrigin: `${originX}px ${originY}px`,
          transform: open ? 'scale(1)' : 'scale(0.4)',
          opacity: open ? 1 : 0,
          pointerEvents: open ? 'auto' : 'none',
          visibility: open ? 'visible' : 'hidden',
          transition: dragging
            ? 'none'
            : open
              ? 'transform 340ms cubic-bezier(0.2, 0.9, 0.25, 1.15), opacity 220ms ease-out, visibility 0s'
              : 'transform 220ms cubic-bezier(0.4, 0, 1, 1), opacity 180ms ease-in, visibility 0s 220ms',
        }}
      >
        {/* Header */}
        <header className="pvh-chat-header">
          <div className="pvh-chat-header-avatar-wrap">
            <Avatar size={42} />
            <span className="pvh-chat-header-online-dot" aria-hidden="true" />
          </div>
          <div className="pvh-chat-header-info">
            <p className="pvh-chat-header-title">Trợ lý AI Nhà trường</p>
            <p className="pvh-chat-header-status">
              Trực tuyến · {info?.roleLabel ? info.roleLabel : 'Phản hồi tức thì'}
            </p>
          </div>
          <div className="pvh-chat-header-actions">
            {turns.length > 0 && (
              <button
                type="button"
                className="pvh-chat-icon-btn"
                onClick={() => void handleClearSession()}
                disabled={busy}
                aria-label="Xóa hội thoại"
                title="Xóa hội thoại"
              >
                <Trash2 size={16} />
              </button>
            )}
            {isAuthenticated && (
              <Link
                to="/portal/tro-ly-ai"
                className="pvh-chat-icon-btn"
                onClick={() => setOpen(false)}
                aria-label="Mở trang Trợ lý AI đầy đủ"
                title="Mở toàn màn hình"
              >
                <Maximize2 size={15} />
              </Link>
            )}
            <button
              type="button"
              className="pvh-chat-icon-btn"
              onClick={() => setOpen(false)}
              aria-label="Thu gọn khung chat"
              title="Thu gọn"
            >
              <CloseIcon />
            </button>
          </div>
        </header>

        {/* Thanh chọn con dành cho phụ huynh có nhiều con */}
        {isGuardian && verifiedChildren.length > 1 && (
          <div className="pvh-chat-subbar">
            <label htmlFor="pvh-chat-child-select" className="pvh-chat-subbar-label">
              Học sinh:
            </label>
            <select
              id="pvh-chat-child-select"
              aria-label="Chọn con cần hỏi trợ lý"
              className="pvh-chat-subbar-select"
              value={effectiveStudentId ?? ''}
              onChange={(e) => setSelectedChildId(Number(e.target.value))}
            >
              {verifiedChildren.map((c) => (
                <option key={c.studentId} value={c.studentId}>
                  {c.studentCode ? `${c.studentCode} — ` : ''}
                  {c.studentName ?? `Học sinh #${c.studentId}`}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Nội dung hội thoại */}
        <div ref={bodyRef} className="pvh-chat-body" aria-live="polite" data-testid="ai-chat-history">
          <p className="pvh-chat-date-label">Hôm nay</p>

          <div className="pvh-chat-messages">
            {/* Bong bóng chào mừng ban đầu */}
            <div className="pvh-chat-row-bot">
              <div className="pvh-chat-avatar-slot" />
              <div className="pvh-chat-bubble-bot">{welcomeGreeting}</div>
            </div>
            <div className="pvh-chat-row-bot">
              <div className="pvh-chat-avatar-slot">
                <Avatar size={28} />
              </div>
              <div className="pvh-chat-bubble-bot pvh-chat-bubble-bot--grouped-top pvh-chat-bubble-bot--tail">
                {welcomeSubtext}
              </div>
            </div>

            {/* Các lượt hội thoại thật với backend */}
            {turns.map((turn) => {
              const badge = formatTurnBadgeLabel(turn.response);
              const isCopied = copiedId === turn.id;
              return (
                <div key={turn.id} className="pvh-chat-turn" data-testid="ai-chat-turn">
                  {/* Tin nhắn người dùng */}
                  <div className="pvh-chat-row-user">
                    <div className="pvh-chat-bubble-user">
                      {turn.question}
                      {turn.attachments && turn.attachments.length > 0 && (
                        <div className="pvh-chat-sent-attachments">
                          {turn.attachments.map((att) => (
                            <span key={att.fileId} className="pvh-chat-sent-chip">
                              {att.fileName}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Phản hồi của bot */}
                  <div className="pvh-chat-row-bot">
                    <div className="pvh-chat-avatar-slot">
                      <Avatar size={28} />
                    </div>
                    <div
                      className={`pvh-chat-bubble-bot pvh-chat-bubble-bot--tail${
                        turn.response.refused ? ' pvh-chat-bubble-bot--refused' : ''
                      }`}
                    >
                      {(turn.response.refused || turn.response.llmUsed || turn.response.draft) && (
                        <div className="pvh-chat-badges">
                          {turn.response.refused && (
                            <span className={`pvh-chat-badge pvh-chat-badge--${badge.color}`}>
                              {badge.text}
                            </span>
                          )}
                          {turn.response.llmUsed && (
                            <span className="pvh-chat-badge pvh-chat-badge--purple">
                              {AI_GEMINI_NOTICE}
                            </span>
                          )}
                          {turn.response.draft && (
                            <span className="pvh-chat-badge pvh-chat-badge--gold">
                              Dự thảo cần duyệt trước khi ban hành
                            </span>
                          )}
                        </div>
                      )}

                      <div data-testid="ai-answer-body">
                        <SafeAiMarkdown text={turn.response.answer} />
                      </div>

                      <StructuredAnswerBlock data={turn.response.structuredData} />

                      {turn.response.citations.length > 0 && (
                        <div className="pvh-chat-citations" data-testid="ai-citations">
                          <div className="pvh-chat-citations-title">
                            <BookOpen size={12} />
                            <span>Nguồn trích dẫn tham khảo</span>
                          </div>
                          <div className="pvh-chat-citations-list">
                            {turn.response.citations.map((cit, cIdx) => (
                              <a
                                key={cit.chunkId || `${cit.sourceId ?? cIdx}-${cIdx}`}
                                href={normalizeCitationHref(cit.url)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="pvh-chat-citation-link"
                              >
                                <ExternalLink size={11} style={{ flexShrink: 0 }} />
                                <span>
                                  {cit.title}
                                  {cit.revision ? ` (bản ${cit.revision})` : ''}
                                </span>
                              </a>
                            ))}
                          </div>
                        </div>
                      )}

                      {(turn.response.status === 'AUTH_REQUIRED' ||
                        turn.response.status === 'PERSONAL_TOOL_REQUIRED') && (
                        <div>
                          <Link
                            to={user ? '/portal/tro-ly-ai' : '/login'}
                            onClick={() => setOpen(false)}
                            className="pvh-chat-auth-cta"
                          >
                            {user ? 'Mở Trợ lý AI cổng nội bộ' : 'Đăng nhập cổng nội bộ'}
                          </Link>
                        </div>
                      )}

                      <div className="pvh-chat-bubble-tools">
                        <button
                          type="button"
                          className="pvh-chat-tool-btn"
                          aria-label="Sao chép câu trả lời"
                          onClick={() => void handleCopyAnswer(turn.id, turn.response.answer)}
                        >
                          {isCopied ? <Check size={12} /> : <Copy size={12} />}
                          <span>{isCopied ? 'Đã chép' : 'Sao chép'}</span>
                        </button>

                        {isAuthenticated && turn.response.receiptId && (
                          <>
                            <button
                              type="button"
                              className="pvh-chat-tool-btn"
                              disabled={Boolean(ratedReceipts[turn.response.receiptId])}
                              onClick={() => void handleFeedback(turn.response.receiptId!, true)}
                            >
                              <ThumbsUp size={12} />
                              <span>Hữu ích</span>
                            </button>
                            <button
                              type="button"
                              className="pvh-chat-tool-btn"
                              disabled={Boolean(ratedReceipts[turn.response.receiptId])}
                              onClick={() => void handleFeedback(turn.response.receiptId!, false)}
                            >
                              <ThumbsDown size={12} />
                              <span>Chưa sát ý</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Thẻ xem trước bài viết đang soạn / vừa đăng */}
            {canAutoPostContent && activeDraft && (
              <div className="pvh-chat-draft-wrap">
                <AiContentDraftCard
                  key={`draft-${activeDraft.id ?? 'active'}`}
                  draft={activeDraft}
                  compact
                  busy={busy || draftActionBusy}
                  onAction={handleDraftAction}
                />
              </div>
            )}

            {/* Đang gõ / đang tra cứu */}
            {busy && (
              <div className="pvh-chat-turn" role="status" data-testid="ai-loading-indicator">
                {pendingQuestion && (
                  <div className="pvh-chat-row-user">
                    <div className="pvh-chat-bubble-user">{pendingQuestion}</div>
                  </div>
                )}
                <div className="pvh-chat-row-bot">
                  <div className="pvh-chat-avatar-slot">
                    <Avatar size={28} />
                  </div>
                  <div className="pvh-chat-typing-bubble" aria-label="Trợ lý đang trả lời">
                    {[0, 1, 2].map((d) => (
                      <span
                        key={d}
                        className="pvh-chat-typing-dot"
                        style={{ animationDelay: `${d * 140}ms` }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Lỗi thân thiện tiếng Việt */}
            {errorMsg && (
              <div className="pvh-chat-row-bot" role="alert">
                <div className="pvh-chat-avatar-slot">
                  <Avatar size={28} />
                </div>
                <div className="pvh-chat-bubble-bot pvh-chat-bubble-bot--tail pvh-chat-bubble-bot--error">
                  {errorMsg}
                </div>
              </div>
            )}
          </div>

          {/* Gợi ý câu hỏi nhanh theo vai trò (khi chưa có hội thoại) */}
          {turns.length === 0 && !busy && suggestions.length > 0 && (
            <div className="pvh-chat-quick-replies">
              {suggestions.slice(0, 4).map((qText) => (
                <button
                  key={qText}
                  type="button"
                  disabled={busy}
                  onClick={() => void sendQuestion(qText)}
                  className="pvh-chat-quick-btn"
                >
                  {qText}
                </button>
              ))}
            </div>
          )}

          {/* Gợi ý câu hỏi tiếp theo sau phản hồi */}
          {followUpSuggestions.length > 0 && (
            <div className="pvh-chat-quick-replies">
              {followUpSuggestions.map((sq) => (
                <button
                  key={sq}
                  type="button"
                  disabled={busy}
                  onClick={() => void sendQuestion(sq)}
                  className="pvh-chat-quick-btn"
                >
                  {sq}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Footer nhập tin nhắn */}
        <footer className="pvh-chat-footer">
          {canAutoPostContent && pendingAttachments.length > 0 && (
            <div className="pvh-chat-pending-files" data-testid="ai-pending-attachments">
              {pendingAttachments.map((att) => (
                <div key={att.fileId} className="pvh-chat-pending-chip">
                  <img src={att.previewUrl} alt={att.fileName} className="pvh-chat-pending-thumb" />
                  <select
                    aria-label={`Vai trò ảnh ${att.fileName}`}
                    className="pvh-chat-pending-role"
                    value={att.role}
                    onChange={(e) => {
                      const role = e.target.value as AiAttachmentRole;
                      setPendingAttachments((prev) =>
                        prev.map((item) => (item.fileId === att.fileId ? { ...item, role } : item))
                      );
                    }}
                  >
                    <option value="AUTO">Tự động</option>
                    <option value="COVER">Ảnh bìa</option>
                    <option value="GALLERY">Minh họa</option>
                  </select>
                  <button
                    type="button"
                    className="pvh-chat-pending-remove"
                    aria-label={`Gỡ ảnh ${att.fileName}`}
                    onClick={() =>
                      setPendingAttachments((prev) => prev.filter((item) => item.fileId !== att.fileId))
                    }
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <form
            className="pvh-chat-form"
            onSubmit={(e) => {
              e.preventDefault();
              void sendQuestion();
            }}
          >
            {canAutoPostContent && (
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
                <button
                  type="button"
                  className="pvh-chat-attach-btn"
                  disabled={busy || uploadingImage || draftActionBusy}
                  aria-label="Đính kèm ảnh (PNG/JPG)"
                  title="Đính kèm ảnh (PNG/JPG)"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <ImagePlus size={17} />
                </button>
              </>
            )}
            <input
              ref={inputRef}
              type="text"
              value={draft}
              disabled={busy}
              maxLength={4000}
              onChange={(e) => setDraft(e.target.value)}
              onPaste={handlePaste}
              placeholder={
                canAutoPostContent
                  ? 'Hỏi trợ lý hoặc soạn/đăng bài (dán ảnh Ctrl+V)...'
                  : 'Nhập câu hỏi của bạn...'
              }
              aria-label="Câu hỏi cho trợ lý"
              className="pvh-chat-input"
            />
            <button
              type="submit"
              aria-label="Gửi câu hỏi"
              disabled={busy || uploadingImage || (!draft.trim() && pendingAttachments.length === 0)}
              className="pvh-chat-send-btn"
            >
              <SendIcon />
            </button>
          </form>
          <p className="pvh-chat-disclaimer" data-testid="ai-privacy-disclaimer">
            {disclaimerText}
          </p>
        </footer>
      </div>

      {/* Nút launcher nổi có thể kéo thả & tự hít cạnh màn hình */}
      <button
        type="button"
        data-testid="floating-chatbot-launcher"
        aria-label={open ? resolvedCloseLabel : resolvedOpenLabel}
        aria-expanded={open}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClick={onLauncherClick}
        className="pvh-chat-launcher"
        style={{
          left: effectivePos.x,
          top: effectivePos.y,
          width: LAUNCHER,
          height: LAUNCHER,
          cursor: dragging ? 'grabbing' : 'grab',
          transform: dragging ? 'scale(1.08)' : 'scale(1)',
          transition: dragging
            ? 'transform 150ms ease, box-shadow 150ms ease'
            : 'left 380ms cubic-bezier(0.2, 0.9, 0.3, 1.1), top 380ms cubic-bezier(0.2, 0.9, 0.3, 1.1), transform 150ms ease, box-shadow 150ms ease',
          boxShadow: dragging
            ? '0 22px 40px -8px rgba(22, 104, 255, 0.6), 0 10px 18px -6px rgba(15, 33, 77, 0.35)'
            : '0 14px 30px -6px rgba(22, 104, 255, 0.55), 0 6px 14px -4px rgba(15, 33, 77, 0.3)',
        }}
      >
        <span
          className="pvh-chat-launcher-icon"
          style={{
            opacity: open ? 0 : 1,
            transform: open ? 'rotate(-90deg) scale(0.5)' : 'none',
          }}
        >
          <BubbleIcon />
        </span>
        <span
          className="pvh-chat-launcher-icon"
          style={{
            opacity: open ? 1 : 0,
            transform: open ? 'none' : 'rotate(90deg) scale(0.5)',
          }}
        >
          <CloseIcon size={26} />
        </span>
        <span className="pvh-chat-launcher-dot" aria-hidden="true" />
      </button>
    </>
  );
};

export const FloatingChatbotWidget: React.FC<FloatingChatbotWidgetProps> = (props) => {
  const { user } = useAuth();
  return <FloatingChatbotWidgetInner key={props.publicView ? 'public' : (user?.id ?? 'guest')} {...props} />;
};

export default FloatingChatbotWidget;
