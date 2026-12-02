import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App as AntdApp } from 'antd';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ApiError } from '@/types/api';
import type { Principal } from '@/types/auth';
import { useAuth } from '@/context/useAuth';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { SafeAiMarkdown } from './SafeAiMarkdown';
import { SchoolAiChatPanel } from './SchoolAiChatPanel';
import { FloatingChatbotWidget } from './FloatingChatbotWidget';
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
});
