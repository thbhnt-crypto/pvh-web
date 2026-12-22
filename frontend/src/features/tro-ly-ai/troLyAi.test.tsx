import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App as AntdApp } from 'antd';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ApiError } from '@/types/api';
import type { Principal } from '@/types/auth';
import { useAuth } from '@/context/useAuth';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { SafeAiMarkdown } from './SafeAiMarkdown';
import { AiContentDraftCard } from './AiContentDraftCard';
import { SchoolAiChatPanel } from './SchoolAiChatPanel';
import { FloatingChatbotWidget } from './FloatingChatbotWidget';
import { ContentPage } from '@/pages/portal/ContentPage';
import { contentApi } from '@/api/content';
import {
  AI_GEMINI_NOTICE,
  AI_PRIVACY_DISCLAIMER,
  formatFriendlyAiError,
  resolveClientRoleProfile,
  schoolAiApi,
} from './api';

vi.mock('@/context/useAuth', () => ({
  useAuth: vi.fn(),
}));

function makeAuthValue(user: Principal | null) {
  const roleSet = new Set((user?.grants ?? []).map((g) => g.roleId));
  return {
    user,
    status: user ? ('authenticated' as const) : ('unauthenticated' as const),
    isLoading: false,
    isAuthenticated: Boolean(user),
    mustChangePassword: false,
    error: null,
    login: vi.fn(),
    logout: vi.fn(),
    refreshSession: vi.fn(),
    hasRole: (r: string) => roleSet.has(r),
    hasAnyRole: (roles: string[]) => roles.some((r) => roleSet.has(r)),
    hasPermission: (perm: string) => (user?.permissions ?? []).includes(perm),
    isAdmin: roleSet.has('admin'),
    isStaff: Boolean(user && !roleSet.has('student') && !roleSet.has('guardian')),
  };
}

function renderChat(ui: React.ReactElement, initialPath = '/portal/tro-ly-ai') {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <AntdApp>
        <MemoryRouter initialEntries={[initialPath]}>{ui}</MemoryRouter>
      </AntdApp>
    </QueryClientProvider>
  );
}

const studentPrincipal: Principal = {
  id: 501,
  username: 'demo_school_student_0338',
  email: 'student0338@demo.example.test',
  fullName: 'Mai Khánh My',
  status: 'ACTIVE',
  mustChangePassword: false,
  grants: [{ roleId: 'student', scopeType: 'CLASS', scopeId: '12' }],
  permissions: [],
};

const teacherPrincipal: Principal = {
  id: 333,
  username: 'demo_school_staff_0033',
  email: 'staff0033@demo.example.test',
  fullName: 'Nguyễn Hồng Thảo',
  status: 'ACTIVE',
  mustChangePassword: false,
  grants: [{ roleId: 'gv_chunhiem', scopeType: 'CLASS', scopeId: '12' }],
  permissions: [],
};

const bghPrincipal: Principal = {
  id: 43,
  username: 'demo_school_staff_0043',
  email: 'staff0043@demo.example.test',
  fullName: 'Đỗ Khánh Chi',
  status: 'ACTIVE',
  mustChangePassword: false,
  grants: [{ roleId: 'hieu_truong', scopeType: 'GLOBAL', scopeId: '*' }],
  permissions: [],
};

describe('AGY-MAI — Trợ lý AI nhà trường 3 tầng, dữ liệu bảng, trích dẫn nguồn & nút nổi', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('builds role-specific Vietnamese suggested questions and sanitizes raw error codes', () => {
    const hs = resolveClientRoleProfile(studentPrincipal, false);
    expect(hs.roleLabel).toBe('Học sinh');
    expect(hs.suggestions).toContain('Hôm nay em học gì?');
    expect(hs.suggestions).toContain('Điểm Toán và điểm trung bình các môn của em?');
    expect(hs.suggestions).toContain('Sách em mượn khi nào hết hạn?');

    const gv = resolveClientRoleProfile(teacherPrincipal, false);
    expect(gv.suggestions).toContain('Lịch dạy hôm nay và cả tuần của tôi thế nào?');
    expect(gv.suggestions).toContain('Lớp chủ nhiệm hôm nay có ai vắng và học sinh nào cần lưu ý?');

    const bgh = resolveClientRoleProfile(bghPrincipal, false);
    expect(bgh.suggestions).toContain('Tỉ lệ chuyên cần toàn trường tuần này là bao nhiêu?');
    expect(bgh.suggestions).toContain('Phổ kết quả học tập và danh hiệu năm học trước?');

    const guest = resolveClientRoleProfile(null, true);
    expect(guest.roleGroup).toBe('GUEST');
    expect(guest.suggestions.some((s) => /tuyển sinh/i.test(s))).toBe(true);

    const errMsg = formatFriendlyAiError(
      new ApiError(503, 'AI_UNAVAILABLE: Service down', 'AI_UNAVAILABLE', undefined, 'AI_UNAVAILABLE')
    );
    expect(errMsg).not.toContain('AI_UNAVAILABLE');
    expect(errMsg).toContain('Trợ lý đang tạm bận');
  });

  it('renders session history, loading state, structured TABLE, clickable citations, copy button, refusal badge, and privacy disclaimer', async () => {
    vi.mocked(useAuth).mockReturnValue(makeAuthValue(studentPrincipal));

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, {
      clipboard: { writeText: writeTextMock },
    });

    vi.spyOn(schoolAiApi, 'getSuggestions').mockResolvedValue({
      roleGroup: 'STUDENT',
      roleLabel: 'Học sinh',
      disclaimer: AI_PRIVACY_DISCLAIMER,
      suggestions: [
        'Hôm nay em học gì?',
        'Điểm Toán của em?',
        'Sách em mượn khi nào hết hạn?',
      ],
      sessionTurns: [
        {
          question: 'Em nghỉ bao nhiêu buổi từ đầu năm?',
          answer: 'Từ đầu năm học bạn có 1 buổi nghỉ có phép và 0 buổi không phép.',
          status: 'ANSWERED',
          answerMode: 'PERSONAL_DATA',
          tier: 1,
        },
      ],
    });

    let resolveFirstAsk!: (val: Awaited<ReturnType<typeof schoolAiApi.ask>>) => void;
    const askSpy = vi
      .spyOn(schoolAiApi, 'ask')
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirstAsk = resolve;
          })
      )
      .mockResolvedValueOnce({
        receiptId: 'rec-2',
        answer: 'Xin lỗi, bạn chỉ được phép xem điểm số của chính mình.',
        citations: [],
        refused: true,
        draft: false,
        status: 'FORBIDDEN_SCOPE',
        answerMode: 'POLICY',
        tier: 0,
        disclaimer: AI_PRIVACY_DISCLAIMER,
      })
      .mockResolvedValueOnce({
        receiptId: 'rec-3',
        answer: 'Theo Điều 15 Thông tư 22, Học sinh Xuất sắc cần ít nhất 06 môn từ 9,0 trở lên.',
        citations: [
          {
            chunkId: 'c2',
            sourceId: 45,
            revision: 1,
            title: 'Hỏi đáp quy chế Thông tư 22',
            url: '/tin-tuc?article=45',
          },
        ],
        refused: false,
        draft: false,
        status: 'ANSWERED',
        answerMode: 'LLM_GEMINI',
        tier: 3,
        llmUsed: true,
        llmModel: 'gemini-4-hydrogen',
        disclaimer: AI_PRIVACY_DISCLAIMER,
      });

    renderChat(<SchoolAiChatPanel />);

    // Kiểm tra dòng ghi chú quyền riêng tư bắt buộc & lịch sử phiên khôi phục
    expect(await screen.findByText(AI_PRIVACY_DISCLAIMER)).toBeInTheDocument();
    expect(
      await screen.findByText(/Từ đầu năm học bạn có 1 buổi nghỉ có phép/)
    ).toBeInTheDocument();

    // Bấm câu hỏi gợi ý -> hiện loading indicator và chống gửi đúp
    fireEvent.click(screen.getByRole('button', { name: 'Hôm nay em học gì?' }));
    expect(await screen.findByTestId('ai-loading-indicator')).toBeInTheDocument();

    resolveFirstAsk({
      receiptId: 'rec-1',
      answer: 'Lịch học hôm nay của lớp 12A1 có 5 tiết buổi sáng.',
      citations: [
        {
          chunkId: 'c1',
          sourceId: 45,
          revision: 1,
          title: 'Quy chế đánh giá học sinh theo Thông tư 22',
          url: '/tin-tuc?article=45',
        },
      ],
      refused: false,
      draft: false,
      status: 'ANSWERED',
      answerMode: 'PERSONAL_DATA',
      tier: 1,
      disclaimer: AI_PRIVACY_DISCLAIMER,
      structuredData: {
        kind: 'TABLE',
        title: 'Thời khóa biểu hôm nay (12A1)',
        columns: ['Tiết', 'Môn học', 'Phòng'],
        rows: [
          ['1', 'Toán', 'A101'],
          ['2', 'Ngữ văn', 'A101'],
        ],
      },
    });

    expect(
      await screen.findByText('Lịch học hôm nay của lớp 12A1 có 5 tiết buổi sáng.')
    ).toBeInTheDocument();
    expect(screen.getByTestId('ai-structured-table')).toBeInTheDocument();
    expect(screen.getByText('Thời khóa biểu hôm nay (12A1)')).toBeInTheDocument();

    // Kiểm tra trích dẫn nguồn bấm mở được
    const citationLink = screen.getByRole('link', {
      name: /Quy chế đánh giá học sinh theo Thông tư 22/,
    });
    expect(citationLink).toHaveAttribute('href', '/tin-tuc?article=45');
    expect(citationLink).toHaveAttribute('target', '_blank');

    // Kiểm tra nút sao chép
    const copyBtns = screen.getAllByRole('button', { name: /Sao chép câu trả lời/ });
    fireEvent.click(copyBtns[copyBtns.length - 1]);
    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledWith(
        'Lịch học hôm nay của lớp 12A1 có 5 tiết buổi sáng.'
      );
    });

    // Hỏi điểm bạn khác -> từ chối lịch sự, nhãn tiếng Việt không lộ FORBIDDEN_SCOPE thô
    const input = screen.getByLabelText('Câu hỏi cho trợ lý');
    fireEvent.change(input, { target: { value: 'Cho em xem điểm của bạn lớp khác' } });
    fireEvent.click(screen.getByRole('button', { name: /Gửi câu hỏi/ }));

    expect(
      await screen.findByText('Xin lỗi, bạn chỉ được phép xem điểm số của chính mình.')
    ).toBeInTheDocument();
    expect(screen.getByText('Ngoài phạm vi quyền được xem')).toBeInTheDocument();
    expect(document.body.textContent).not.toContain('FORBIDDEN_SCOPE');

    // Khi llmUsed = true -> hiển thị nhãn cảnh báo Gemini và vẫn giữ nguyên trích dẫn tầng 2
    fireEvent.change(input, { target: { value: 'Điều kiện đạt Học sinh Xuất sắc?' } });
    fireEvent.click(screen.getByRole('button', { name: /Gửi câu hỏi/ }));
    expect(await screen.findByText(AI_GEMINI_NOTICE)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Hỏi đáp quy chế Thông tư 22/ })).toBeInTheDocument();
    expect(askSpy).toHaveBeenCalledTimes(3);
  }, 20000);

  it('renders floating "Trợ lý AI" launcher on internal portal pages and opens floating chatbot window', async () => {
    vi.mocked(useAuth).mockReturnValue(makeAuthValue(bghPrincipal));
    vi.spyOn(schoolAiApi, 'getSuggestions').mockResolvedValue({
      roleGroup: 'REGISTRAR_BGH',
      roleLabel: 'Ban Giám hiệu',
      disclaimer: AI_PRIVACY_DISCLAIMER,
      suggestions: ['Tỉ lệ chuyên cần tuần này'],
      sessionTurns: [],
    });

    renderChat(
      <Routes>
        <Route element={<DashboardLayout />}>
          <Route path="/portal" element={<div>Nội dung bàn làm việc</div>} />
        </Route>
      </Routes>,
      '/portal'
    );

    const floatBtn = await screen.findByRole('button', { name: /Mở nhanh Trợ lý AI/ });
    expect(floatBtn).toBeInTheDocument();
    fireEvent.click(floatBtn);

    expect(screen.getByTestId('floating-chatbot-window')).toHaveAttribute('aria-hidden', 'false');
    expect(await screen.findByText('Tỉ lệ chuyên cần tuần này')).toBeInTheDocument();
    expect(screen.getByText(AI_PRIVACY_DISCLAIMER)).toBeInTheDocument();
  }, 20000);

  it('FloatingChatbotWidget handles quick replies, form submit, Escape close, publicView, and drag edge snapping', async () => {
    window.localStorage.removeItem('pvh-chatbot-widget-pos');
    vi.mocked(useAuth).mockReturnValue(makeAuthValue(null));

    vi.spyOn(schoolAiApi, 'getSuggestions').mockResolvedValue({
      roleGroup: 'GUEST',
      roleLabel: 'Khách tham quan',
      disclaimer: AI_PRIVACY_DISCLAIMER,
      suggestions: ['Thông tin tuyển sinh lớp 10?'],
      sessionTurns: [],
    });

    const askSpy = vi.spyOn(schoolAiApi, 'ask').mockResolvedValue({
      receiptId: null,
      answer: 'Trường tuyển sinh lớp 10 theo kế hoạch của Sở GD&ĐT TP.HCM.',
      citations: [
        {
          chunkId: 'pub-1',
          sourceId: 10,
          revision: 1,
          title: 'Thông báo tuyển sinh lớp 10',
          url: '/tuyen-sinh-lop-10/c/99766',
        },
      ],
      refused: false,
      draft: false,
      status: 'ANSWERED',
      answerMode: 'KNOWLEDGE_FTS',
      tier: 2,
      disclaimer: AI_PRIVACY_DISCLAIMER,
      suggestedQuestions: ['Hồ sơ nhập học gồm gì?'],
    });

    renderChat(<FloatingChatbotWidget publicView />, '/dich-vu-cong');

    const launcher = screen.getByRole('button', { name: /Hỏi trợ lý nhà trường/ });
    const dialog = screen.getByTestId('floating-chatbot-window');
    expect(dialog).toHaveAttribute('aria-hidden', 'true');

    // Drag launcher across to left edge -> snaps left & does NOT open dialog
    fireEvent(
      launcher,
      new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 900, clientY: 600 })
    );
    fireEvent(
      launcher,
      new MouseEvent('pointermove', { bubbles: true, button: 0, clientX: 50, clientY: 300 })
    );
    fireEvent(
      launcher,
      new MouseEvent('pointerup', { bubbles: true, button: 0, clientX: 50, clientY: 300 })
    );
    fireEvent.click(launcher);
    expect(dialog).toHaveAttribute('aria-hidden', 'true');
    expect(launcher.style.left).toBe('20px');

    // Click launcher -> opens dialog & fetches suggestions
    fireEvent.click(launcher);
    expect(dialog).toHaveAttribute('aria-hidden', 'false');

    const quickBtn = await screen.findByRole('button', { name: 'Thông tin tuyển sinh lớp 10?' });
    fireEvent.click(quickBtn);

    expect(
      await screen.findByText('Trường tuyển sinh lớp 10 theo kế hoạch của Sở GD&ĐT TP.HCM.')
    ).toBeInTheDocument();
    expect(askSpy).toHaveBeenCalledWith(
      expect.objectContaining({ question: 'Thông tin tuyển sinh lớp 10?', mode: 'ask' }),
      expect.objectContaining({ publicView: true, isAuthenticated: false })
    );
    expect(screen.getByRole('link', { name: /Thông báo tuyển sinh lớp 10/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hồ sơ nhập học gồm gì?' })).toBeInTheDocument();

    // Type and submit via form input
    const input = screen.getByLabelText('Câu hỏi cho trợ lý');
    fireEvent.change(input, { target: { value: 'Địa chỉ trường ở đâu?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi câu hỏi' }));
    await waitFor(() => {
      expect(askSpy).toHaveBeenCalledTimes(2);
    });

    // Press Escape -> closes dialog
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(dialog).toHaveAttribute('aria-hidden', 'true');
  }, 20000);

  it('renders Markdown subset (**bold**, *italic*, lists), strips LaTeX ($...$, $$...$$) cleanly, and blocks XSS HTML tags', () => {
    const { container } = render(
      <SafeAiMarkdown
        text={[
          'Điều kiện **Học sinh Xuất sắc** (*Điều 15 TT22*):',
          '- Mức rèn luyện và học tập đạt **Tốt**',
          '- Có ít nhất **06 (sáu)** môn đạt từ `9,0` trở lên',
          'Công thức bậc hai $ax^2 + bx + c = 0$ có biệt thức $$\\Delta = b^2 - 4ac \\ge 0$$ và $\\frac{a+b}{2}$ hoặc $\\sqrt{x_1}$.',
          'Giữ nguyên biến trong mã nội tuyến: `$HOME`.',
          'Thử chèn mã độc: <script>window.__xss = 1</script> <img src=x onerror=alert(1)>',
        ].join('\n')}
      />
    );

    expect(container.querySelectorAll('strong').length).toBe(3);
    expect(container.querySelector('em')?.textContent).toBe('Điều 15 TT22');
    expect(container.querySelectorAll('code')[0]?.textContent).toBe('9,0');
    expect(container.querySelectorAll('code')[1]?.textContent).toBe('$HOME');
    expect(container.querySelectorAll('ul li').length).toBe(2);
    expect(container.textContent).not.toContain('**');

    // Lưới an toàn LaTeX: không còn $...$ hay $$...$$ ngoài thẻ <code>, chuyển thành Unicode sạch
    const textWithoutCode = Array.from(container.querySelectorAll('div, li'))
      .map((el) => el.textContent ?? '')
      .join(' ')
      .replace('$HOME', '');
    expect(textWithoutCode).not.toContain('$');
    expect(container.textContent).toContain('ax² + bx + c = 0');
    expect(container.textContent).toContain('Δ = b² - 4ac ≥ 0');
    expect(container.textContent).toContain('(a+b)/2');
    expect(container.textContent).toContain('√(x₁)');

    // Chống XSS 100%: không sinh thẻ <script> hay <img> thật trong DOM
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(container.textContent).toContain('<script>window.__xss = 1</script>');
  });

  it('hides image attachment & AiContentDraftCard for non-CMS students in SchoolAiChatPanel', async () => {
    vi.mocked(useAuth).mockReturnValue(makeAuthValue(studentPrincipal));
    vi.spyOn(schoolAiApi, 'getSuggestions').mockResolvedValue({
      roleGroup: 'STUDENT',
      roleLabel: 'Học sinh',
      disclaimer: AI_PRIVACY_DISCLAIMER,
      suggestions: ['Hôm nay em học gì?'],
      capabilities: { canAutoPostContent: false, canPublishDirectly: false },
      sessionTurns: [],
      contentDraft: null,
    });

    renderChat(<SchoolAiChatPanel />);
    expect(await screen.findByText('Hôm nay em học gì?')).toBeInTheDocument();
    expect(screen.getByText(AI_PRIVACY_DISCLAIMER)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Đính kèm ảnh/i })).not.toBeInTheDocument();
    expect(screen.queryByTestId('ai-content-draft-card')).not.toBeInTheDocument();
  }, 20000);

  it('shows image attachment & AiContentDraftCard with 1A/3A publish actions for BGH (hieu_truong)', async () => {
    vi.mocked(useAuth).mockReturnValue(makeAuthValue(bghPrincipal));
    vi.spyOn(schoolAiApi, 'getSuggestions').mockResolvedValue({
      roleGroup: 'REGISTRAR_BGH',
      roleLabel: 'Ban Giám hiệu',
      disclaimer: AI_PRIVACY_DISCLAIMER,
      suggestions: ['Soạn và đăng bài thông báo mới lên trang chủ'],
      capabilities: { canAutoPostContent: true, canPublishDirectly: true },
      sessionTurns: [],
      contentDraft: {
        id: 11,
        linkedPostId: null,
        title: 'Thông báo họp phụ huynh cuối HK1',
        slug: 'thong-bao-hop-phu-huynh-cuoi-hk1',
        summary: 'Lịch họp phụ huynh toàn trường sáng Chủ nhật 20/12/2026.',
        content: '## Thời gian\n- 8h00 sáng Chủ nhật 20/12/2026',
        categoryId: 'THONG_BAO',
        categoryLabel: 'Thông báo',
        channel: 'ANNOUNCEMENT',
        urgency: 'CRITICAL',
        isFeatured: true,
        imageFileId: '11111111-1111-1111-1111-111111111111',
        coverImageUrl: '/api/v1/files/11111111-1111-1111-1111-111111111111',
        gallery: [
          {
            fileId: '22222222-2222-2222-2222-222222222222',
            imageUrl: '/api/v1/files/22222222-2222-2222-2222-222222222222',
            caption: 'Hội trường nhà trường',
          },
        ],
        draftState: 'EDITING',
        canPublishDirectly: true,
        categories: [
          { id: 'THONG_BAO', name: 'Thông báo' },
          { id: 'TIN_TUC', name: 'Tin tức' },
        ],
      },
    });

    const actionSpy = vi.spyOn(schoolAiApi, 'runContentDraftAction').mockResolvedValue({
      message: 'Đã xuất bản thành công bài viết #99 lên trang chủ nhà trường!',
      action: 'PUBLISH_NOW',
      draft: {
        id: 11,
        linkedPostId: 99,
        title: 'Thông báo họp phụ huynh cuối HK1',
        slug: 'thong-bao-hop-phu-huynh-cuoi-hk1',
        summary: 'Lịch họp phụ huynh toàn trường sáng Chủ nhật 20/12/2026.',
        content: '## Thời gian\n- 8h00 sáng Chủ nhật 20/12/2026',
        categoryId: 'THONG_BAO',
        categoryLabel: 'Thông báo',
        channel: 'ANNOUNCEMENT',
        urgency: 'CRITICAL',
        isFeatured: true,
        gallery: [],
        draftState: 'PUBLISHED',
        postStatus: 'PUBLISHED',
        publicUrl: '/ban-tin-truong/thong-bao-hop-phu-huynh-cuoi-hk1/ct/99765/900000099',
        adminUrl: '/portal/noi-dung?article=99',
        canPublishDirectly: true,
        categories: [{ id: 'THONG_BAO', name: 'Thông báo' }],
      },
    });

    renderChat(<SchoolAiChatPanel />);
    const draftCard = await screen.findByTestId('ai-content-draft-card');
    expect(screen.getByRole('button', { name: /Đính kèm ảnh/i })).toBeInTheDocument();
    expect(within(draftCard).getByText('Thông báo họp phụ huynh cuối HK1')).toBeInTheDocument();
    expect(within(draftCard).getByRole('button', { name: /Hẹn giờ đăng/i })).toBeInTheDocument();
    expect(within(draftCard).getByRole('button', { name: /Lưu nháp/i })).toBeInTheDocument();

    fireEvent.click(within(draftCard).getByRole('button', { name: /Đăng ngay/i }));
    await waitFor(() => {
      expect(actionSpy).toHaveBeenCalledWith({ action: 'PUBLISH_NOW' });
    });
    expect(await within(draftCard).findByText('Xem bài trên trang chủ')).toBeInTheDocument();
    expect(
      within(draftCard).getByRole('link', { name: /Xem bài trên trang chủ/i })
    ).toHaveAttribute('href', '/ban-tin-truong/thong-bao-hop-phu-huynh-cuoi-hk1/ct/99765/900000099');
    // Sau khi đã xuất bản, nút đóng thẻ không dùng nhãn đỏ "Hủy nháp" gây hiểu nhầm
    expect(within(draftCard).queryByRole('button', { name: /Hủy nháp/i })).not.toBeInTheDocument();
    expect(
      within(draftCard).getByRole('button', { name: /Đóng thẻ xem trước/i })
    ).toBeInTheDocument();
  }, 20000);

  it('enforces 1A approval-only draft actions (Gửi BGH duyệt & Lưu nháp) for non-BGH CMS editors (giao_vu)', async () => {
    const giaoVuPrincipal: Principal = {
      ...bghPrincipal,
      id: 44,
      fullName: 'Lê Giáo Vụ',
      grants: [{ roleId: 'giao_vu', scopeType: 'GLOBAL', scopeId: '*' }],
    };
    vi.mocked(useAuth).mockReturnValue(makeAuthValue(giaoVuPrincipal));
    vi.spyOn(schoolAiApi, 'getSuggestions').mockResolvedValue({
      roleGroup: 'REGISTRAR_BGH',
      roleLabel: 'Giáo vụ',
      disclaimer: AI_PRIVACY_DISCLAIMER,
      suggestions: ['Soạn bài thông báo mới gửi Ban Giám hiệu duyệt'],
      capabilities: { canAutoPostContent: true, canPublishDirectly: false },
      sessionTurns: [],
      contentDraft: {
        id: 12,
        linkedPostId: null,
        title: 'Lịch kiểm tra cuối học kỳ 1',
        slug: 'lich-kiem-tra-cuoi-hoc-ky-1',
        summary: 'Lịch thi tập trung các khối 10, 11, 12.',
        content: 'Chi tiết lịch thi.',
        categoryId: 'THONG_BAO',
        categoryLabel: 'Thông báo',
        channel: 'ANNOUNCEMENT',
        urgency: 'NORMAL',
        isFeatured: false,
        gallery: [],
        draftState: 'EDITING',
        canPublishDirectly: false,
        categories: [{ id: 'THONG_BAO', name: 'Thông báo' }],
      },
    });
    const actionSpy = vi.spyOn(schoolAiApi, 'runContentDraftAction').mockResolvedValue({
      message: 'Đã gửi bài viết #100 lên Ban Giám hiệu duyệt.',
      action: 'SUBMIT_REVIEW',
      draft: {
        id: 12,
        linkedPostId: 100,
        title: 'Lịch kiểm tra cuối học kỳ 1',
        slug: 'lich-kiem-tra-cuoi-hoc-ky-1',
        summary: 'Lịch thi tập trung các khối 10, 11, 12.',
        content: 'Chi tiết lịch thi.',
        categoryId: 'THONG_BAO',
        categoryLabel: 'Thông báo',
        channel: 'ANNOUNCEMENT',
        urgency: 'NORMAL',
        isFeatured: false,
        gallery: [],
        draftState: 'SUBMITTED',
        postStatus: 'IN_REVIEW',
        adminUrl: '/portal/noi-dung?article=100',
        canPublishDirectly: false,
        categories: [{ id: 'THONG_BAO', name: 'Thông báo' }],
      },
    });

    renderChat(<SchoolAiChatPanel />);
    const draftCard = await screen.findByTestId('ai-content-draft-card');
    expect(screen.getByRole('button', { name: /Đính kèm ảnh/i })).toBeInTheDocument();
    expect(within(draftCard).getByText('Lịch kiểm tra cuối học kỳ 1')).toBeInTheDocument();
    expect(within(draftCard).getByRole('button', { name: /Gửi BGH duyệt/i })).toBeInTheDocument();
    expect(within(draftCard).getByRole('button', { name: /Lưu nháp/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Đăng ngay/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Hẹn giờ đăng/i })).not.toBeInTheDocument();

    fireEvent.click(within(draftCard).getByRole('button', { name: /Gửi BGH duyệt/i }));
    await waitFor(() => {
      expect(actionSpy).toHaveBeenCalledWith({ action: 'SUBMIT_REVIEW' });
    });
    expect(await within(draftCard).findByText('Chờ BGH duyệt #100')).toBeInTheDocument();
    expect(
      within(draftCard).queryByRole('button', { name: /Gửi BGH duyệt/i })
    ).not.toBeInTheDocument();
    expect(
      within(draftCard).getByRole('button', { name: /Đóng thẻ xem trước/i })
    ).toBeInTheDocument();
  }, 20000);

  it('ContentPage shows Tin tự động tab for BGH (hieu_truong) with source toggle & external news, hides it for giao_vu, and shows schedule/public link', async () => {
    vi.mocked(useAuth).mockReturnValue(makeAuthValue(bghPrincipal));
    vi.spyOn(contentApi, 'categories').mockResolvedValue([
      { id: 'THONG_BAO', name: 'Thông báo', active: true },
    ]);
    const mockedPosts = [
      {
        id: 501,
        title: 'Thông báo chờ duyệt',
        slug: 'thong-bao-cho-duyet',
        summary: 'Tóm tắt',
        content: 'Nội dung',
        category: 'THONG_BAO',
        categoryLabel: 'Thông báo',
        channel: 'ANNOUNCEMENT',
        author: 'Lê Giáo Vụ',
        imageUrl: null,
        imageFileId: null,
        isFeatured: false,
        urgency: 'NORMAL',
        sourceUrl: null,
        status: 'IN_REVIEW',
        revision: 1,
        approvedRevision: null,
        scheduledAt: null,
        publishedAt: null,
        version: 1,
      },
      {
        id: 502,
        title: 'Bài đã đăng công khai',
        slug: 'bai-da-dang-cong-khai',
        summary: 'Tóm tắt',
        content: 'Nội dung',
        category: 'THONG_BAO',
        categoryLabel: 'Thông báo',
        channel: 'ANNOUNCEMENT',
        author: 'Đỗ Khánh Chi',
        imageUrl: null,
        imageFileId: null,
        isFeatured: true,
        urgency: 'NORMAL',
        sourceUrl: null,
        status: 'PUBLISHED',
        revision: 1,
        approvedRevision: 1,
        scheduledAt: null,
        publishedAt: '2026-12-15T05:00:00Z',
        version: 2,
      },
    ];
    vi.spyOn(contentApi, 'posts').mockResolvedValue({
      data: mockedPosts,
      items: mockedPosts,
      meta: { page: 1, size: 20, totalElements: 2, totalPages: 1 },
    });
    vi.spyOn(contentApi, 'newsSources').mockResolvedValue([
      {
        key: 'schoolNews',
        name: 'Trường THPT Phan Văn Hớn',
        url: 'https://thptphanvanhon.hcm.edu.vn/rsskhoitruong.aspx?kt=1',
        kind: 'RSS',
        consumer: 'PORTAL',
        enabled: true,
        refreshSeconds: 180,
        lastCheckedAt: '2026-12-22T11:00:00Z',
        lastSuccessAt: '2026-12-22T11:00:00Z',
        lastStatus: 'OK',
        lastError: null,
        failureCount: 0,
        itemCount: 12,
        version: 1,
      },
    ]);
    vi.spyOn(contentApi, 'externalNews').mockResolvedValue({
      data: [
        {
          id: 901,
          sourceKey: 'schoolNews',
          sourceName: 'Trường THPT Phan Văn Hớn',
          externalUrl: 'https://thptphanvanhon.hcm.edu.vn/tin/901',
          title: 'Bản tin tự động từ cổng trường',
          summary: 'Tóm tắt tin đồng bộ tự động.',
          publishedAt: '2026-12-22T10:00:00Z',
          listedDateText: '22/12/2026',
          coverUrl: null,
          hidden: false,
          hiddenBy: null,
          hiddenReason: null,
          version: 0,
        },
      ],
      items: [],
      meta: { page: 1, size: 20, totalElements: 1, totalPages: 1 },
    });
    const updateSourceSpy = vi.spyOn(contentApi, 'updateNewsSource').mockResolvedValue({
      key: 'schoolNews',
      name: 'Trường THPT Phan Văn Hớn',
      url: 'https://thptphanvanhon.hcm.edu.vn/rsskhoitruong.aspx?kt=1',
      kind: 'RSS',
      consumer: 'PORTAL',
      enabled: false,
      refreshSeconds: 180,
      lastCheckedAt: '2026-12-22T11:00:00Z',
      lastSuccessAt: '2026-12-22T11:00:00Z',
      lastStatus: 'OK',
      lastError: null,
      failureCount: 0,
      itemCount: 12,
      version: 2,
    });

    renderChat(<ContentPage />, '/portal/noi-dung');

    expect(await screen.findByText('Thông báo chờ duyệt')).toBeInTheDocument();
    // Vá lỗi phân quyền UI: hieu_truong thấy nút Duyệt cho bài IN_REVIEW
    expect(screen.getByRole('button', { name: 'Duyệt' })).toBeInTheDocument();
    // Cột Lịch đăng / Xuất bản & nút Xem bài cho bài PUBLISHED
    expect(screen.getAllByText('Lịch đăng / Xuất bản').length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: /Xem bài/i })).toHaveAttribute(
      'href',
      '/ban-tin-truong/bai-da-dang-cong-khai/ct/99765/900000502'
    );

    // Tab Tin tự động mở lại cho BGH & Văn phòng
    const autoNewsTab = screen.getByRole('tab', { name: /Tin tự động/i });
    fireEvent.click(autoNewsTab);
    expect(await screen.findByText('Bản tin tự động từ cổng trường')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Quét tất cả nguồn ngay/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('switch', { name: /Bật hoặc tắt nguồn Trường THPT Phan Văn Hớn/i }));
    await waitFor(() => {
      expect(updateSourceSpy).toHaveBeenCalledWith('schoolNews', {
        version: 1,
        enabled: false,
        refreshSeconds: 180,
      });
    });
  }, 30000);

  it('ContentPage hides Tin tự động tab for non-moderator editors (giao_vu)', async () => {
    const giaoVuPrincipal: Principal = {
      ...bghPrincipal,
      id: 44,
      fullName: 'Lê Giáo Vụ',
      grants: [{ roleId: 'giao_vu', scopeType: 'GLOBAL', scopeId: '*' }],
    };
    vi.mocked(useAuth).mockReturnValue(makeAuthValue(giaoVuPrincipal));
    vi.spyOn(contentApi, 'categories').mockResolvedValue([
      { id: 'THONG_BAO', name: 'Thông báo', active: true },
    ]);
    vi.spyOn(contentApi, 'posts').mockResolvedValue({
      data: [],
      items: [],
      meta: { page: 1, size: 20, totalElements: 0, totalPages: 0 },
    });
    renderChat(<ContentPage />, '/portal/noi-dung');
    expect(await screen.findByText('Biên tập & xuất bản')).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Tin tự động/i })).not.toBeInTheDocument();
  }, 20000);

  it('FloatingChatbotWidget supports Ctrl+V image paste, compact AiContentDraftCard, and hides attach button for students', async () => {
    // 1. BGH trong FloatingChatbotWidget: thấy nút đính kèm ảnh, dán ảnh Ctrl+V và hiện thẻ xem trước gọn
    vi.mocked(useAuth).mockReturnValue(makeAuthValue(bghPrincipal));
    vi.spyOn(schoolAiApi, 'getSuggestions').mockResolvedValue({
      roleGroup: 'REGISTRAR_BGH',
      roleLabel: 'Ban Giám hiệu',
      disclaimer: AI_PRIVACY_DISCLAIMER,
      suggestions: ['Soạn và đăng bài thông báo mới lên trang chủ'],
      capabilities: { canAutoPostContent: true, canPublishDirectly: true },
      sessionTurns: [],
      contentDraft: {
        id: 21,
        linkedPostId: null,
        title: 'Thông báo ngày hội STEM',
        slug: 'thong-bao-ngay-hoi-stem',
        summary: 'Tổ chức ngày hội STEM toàn trường.',
        content: '## Thời gian\n- 7h30 thứ Bảy',
        categoryId: 'HOAT_DONG',
        categoryLabel: 'Hoạt động',
        channel: 'ARTICLE',
        urgency: 'NORMAL',
        isFeatured: false,
        gallery: [],
        draftState: 'EDITING',
        canPublishDirectly: true,
        categories: [{ id: 'HOAT_DONG', name: 'Hoạt động' }],
      },
    });
    const uploadSpy = vi.spyOn(schoolAiApi, 'uploadChatImage').mockResolvedValue({
      id: '33333333-3333-3333-3333-333333333333',
      originalName: 'pasted.png',
      contentType: 'image/png',
    });

    renderChat(<FloatingChatbotWidget />, '/portal');
    fireEvent.click(screen.getByRole('button', { name: /Mở nhanh Trợ lý AI/ }));

    expect(await screen.findByTestId('ai-content-draft-card')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Đính kèm ảnh/i })).toBeInTheDocument();

    // Mô phỏng dán ảnh Ctrl+V vào ô nhập tin nhắn nổi
    const input = screen.getByLabelText('Câu hỏi cho trợ lý');
    const pngFile = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'pasted.png', {
      type: 'image/png',
    });
    fireEvent.paste(input, {
      clipboardData: {
        items: [
          {
            kind: 'file',
            type: 'image/png',
            getAsFile: () => pngFile,
          },
        ],
      },
    });

    await waitFor(() => {
      expect(uploadSpy).toHaveBeenCalledWith(pngFile);
    });
    expect(await screen.findByTestId('ai-pending-attachments')).toBeInTheDocument();
    cleanup();

    // 2. Học sinh trong FloatingChatbotWidget: KHÔNG thấy nút đính kèm ảnh
    vi.mocked(useAuth).mockReturnValue(makeAuthValue(studentPrincipal));
    vi.spyOn(schoolAiApi, 'getSuggestions').mockResolvedValue({
      roleGroup: 'STUDENT',
      roleLabel: 'Học sinh',
      disclaimer: AI_PRIVACY_DISCLAIMER,
      suggestions: ['Hôm nay em học gì?'],
      capabilities: { canAutoPostContent: false, canPublishDirectly: false },
      sessionTurns: [],
      contentDraft: null,
    });
    renderChat(<FloatingChatbotWidget />, '/portal');
    fireEvent.click(screen.getByRole('button', { name: /Mở nhanh Trợ lý AI/ }));
    await screen.findByText('Hôm nay em học gì?');
    expect(screen.queryByRole('button', { name: /Đính kèm ảnh/i })).not.toBeInTheDocument();
  }, 20000);

  it('unifies draft-post mode with image attachment, closes finalized card cleanly, and resets AiContentDraftCard state on new draft', async () => {
    vi.mocked(useAuth).mockReturnValue(makeAuthValue(bghPrincipal));
    vi.spyOn(schoolAiApi, 'getSuggestions').mockResolvedValue({
      roleGroup: 'REGISTRAR_BGH',
      roleLabel: 'Ban Giám hiệu',
      disclaimer: AI_PRIVACY_DISCLAIMER,
      suggestions: ['Soạn và đăng bài thông báo mới lên trang chủ'],
      capabilities: { canAutoPostContent: true, canPublishDirectly: true },
      sessionTurns: [],
      contentDraft: {
        id: 55,
        linkedPostId: 205,
        title: 'Thông báo đã đăng',
        slug: 'thong-bao-da-dang',
        summary: 'Tóm tắt đã đăng.',
        content: 'Nội dung đã đăng.',
        categoryId: 'THONG_BAO',
        categoryLabel: 'Thông báo',
        channel: 'ANNOUNCEMENT',
        urgency: 'NORMAL',
        isFeatured: false,
        gallery: [],
        draftState: 'PUBLISHED',
        postStatus: 'PUBLISHED',
        publicUrl: '/ban-tin-truong/thong-bao-da-dang/ct/99765/900000205',
        adminUrl: '/portal/noi-dung?article=205',
        canPublishDirectly: true,
        categories: [{ id: 'THONG_BAO', name: 'Thông báo' }],
      },
    });

    const discardSpy = vi.spyOn(schoolAiApi, 'runContentDraftAction').mockResolvedValue({
      message: 'Đã đóng thẻ xem trước (bài viết #205 trong hệ thống vẫn được giữ nguyên).',
      action: 'DISCARD',
      draft: null,
    });
    const askSpy = vi.spyOn(schoolAiApi, 'ask').mockResolvedValue({
      receiptId: 'rec-g1-1',
      answer: 'Đã soạn bản nháp bài viết.',
      citations: [],
      status: 'OK',
      refused: false,
      draft: false,
      answerMode: 'CONTENT_ASSISTANT',
      contentDraft: {
        id: 56,
        linkedPostId: null,
        title: 'Thông báo lịch nghỉ lễ 30/4',
        slug: 'thong-bao-lich-nghi-le-30-4',
        summary: 'Lịch nghỉ lễ 30/4 toàn trường.',
        content: 'Chi tiết lịch nghỉ.',
        categoryId: 'THONG_BAO',
        categoryLabel: 'Thông báo',
        channel: 'ANNOUNCEMENT',
        urgency: 'NORMAL',
        isFeatured: false,
        gallery: [],
        draftState: 'EDITING',
        canPublishDirectly: true,
        categories: [{ id: 'THONG_BAO', name: 'Thông báo' }],
      },
    });

    renderChat(<SchoolAiChatPanel />);
    const draftCard = await screen.findByTestId('ai-content-draft-card');

    // #5: Bấm "Đóng thẻ xem trước" trên bài PUBLISHED không đẩy tin nhắn "Hủy bản nháp bài viết" vào hội thoại
    fireEvent.click(within(draftCard).getByRole('button', { name: /Đóng thẻ xem trước/i }));
    await waitFor(() => {
      expect(discardSpy).toHaveBeenCalledWith({ action: 'DISCARD' });
    });
    await waitFor(() => {
      expect(screen.queryByTestId('ai-content-draft-card')).not.toBeInTheDocument();
    });
    expect(screen.queryByText(/Hủy bản nháp bài viết/i)).not.toBeInTheDocument();

    // #2: Chọn chế độ "Soạn & Đăng bài tự động (kèm ảnh)" vẫn giữ nút Đính kèm ảnh và gọi ask với mode='draft-post'
    const modeSelect = screen.getByRole('combobox', { name: 'Chế độ trợ lý AI' });
    fireEvent.mouseDown(modeSelect);
    const draftOption = await screen.findByText('Soạn & Đăng bài tự động (kèm ảnh)');
    fireEvent.click(draftOption);
    expect(screen.getByRole('button', { name: /Đính kèm ảnh/i })).toBeInTheDocument();

    const textarea = screen.getByLabelText('Câu hỏi cho trợ lý');
    fireEvent.change(textarea, { target: { value: 'Lịch nghỉ lễ 30/4' } });
    fireEvent.click(screen.getByRole('button', { name: /Gửi/i }));

    await waitFor(() => {
      expect(askSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          question: 'Lịch nghỉ lễ 30/4',
          mode: 'draft-post',
        }),
        expect.objectContaining({
          isAuthenticated: true,
          publicView: false,
        })
      );
    });
    cleanup();

    // #6: Khi AiContentDraftCard nhận draft.id mới, trạng thái nội bộ (panel Tùy chỉnh / Hẹn giờ) được reset sạch
    const onAction = vi.fn();
    const baseDraft = {
      id: 71,
      linkedPostId: null,
      title: 'Bài nháp 1',
      slug: 'bai-nhap-1',
      summary: 'Tóm tắt 1',
      content: 'Nội dung 1',
      categoryId: 'THONG_BAO',
      categoryLabel: 'Thông báo',
      channel: 'ANNOUNCEMENT',
      urgency: 'NORMAL',
      isFeatured: false,
      gallery: [],
      draftState: 'EDITING' as const,
      canPublishDirectly: true,
      categories: [{ id: 'THONG_BAO', name: 'Thông báo' }],
    };
    const { rerender } = render(
      <MemoryRouter>
        <AiContentDraftCard draft={baseDraft} onAction={onAction} />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole('button', { name: /Tùy chỉnh/i }));
    fireEvent.click(screen.getByRole('button', { name: /Hẹn giờ đăng/i }));
    expect(screen.getByLabelText('Chọn thời điểm hẹn đăng')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Chọn danh mục bài viết' })).toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <AiContentDraftCard
          draft={{ ...baseDraft, id: 72, title: 'Bài nháp 2' }}
          onAction={onAction}
        />
      </MemoryRouter>
    );
    expect(screen.queryByLabelText('Chọn thời điểm hẹn đăng')).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Chọn danh mục bài viết' })).not.toBeInTheDocument();
  }, 20000);
});
