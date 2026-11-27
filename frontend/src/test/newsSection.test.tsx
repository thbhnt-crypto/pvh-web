import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NewsSection } from '../components/public/NewsSection';
import { MemoryRouter } from 'react-router-dom';
import { publicApi } from '../api/public';
import { contentApi } from '../api/content';

vi.mock('../api/public', () => ({ publicApi: { getArticlesPaginated: vi.fn(), getArticleById: vi.fn() } }));
vi.mock('../api/content', () => ({ contentApi: { categories: vi.fn(async () => []), gallery: vi.fn(async () => []) } }));

function show(path = '/') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={client}>
        <NewsSection />
      </QueryClientProvider>
    </MemoryRouter>
  );
}

describe('Public news uses server states', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(contentApi.categories).mockResolvedValue([]);
    vi.mocked(contentApi.gallery).mockResolvedValue([]);
  });

  afterEach(() => {
    cleanup();
  });

  it('uses URL search and highlights literal punctuation without interpreting HTML', async () => {
    const post = {
      id: 93,
      title: 'Học bổng [2026] <script>demo</script>',
      summary: 'Đợt học bổng [2026]',
      category: 'TIN_TUC',
      publishedAt: '2026-11-01T00:00:00Z',
    };
    vi.mocked(publicApi.getArticlesPaginated).mockResolvedValue({
      data: [post],
      items: [post],
      meta: { page: 2, size: 9, totalElements: 12, totalPages: 2 },
    });
    const { container } = show('/tin-tuc?q=%5B2026%5D&page=2');
    await waitFor(() => expect(container.querySelectorAll('mark')).toHaveLength(2), { timeout: 5000 });
    expect([...container.querySelectorAll('mark')].every(mark => mark.textContent === '[2026]')).toBe(true);
    expect(container.querySelector('script')).toBeNull();
    expect(publicApi.getArticlesPaginated).toHaveBeenCalledWith(expect.objectContaining({ q: '[2026]', page: 2 }));
  });

  it('shows API failure instead of substituting sample articles', async () => {
    vi.mocked(publicApi.getArticlesPaginated).mockRejectedValue(new Error('Tin chưa tải được'));
    show();
    expect(await screen.findByText('Tin chưa tải được', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByText('Chưa có bài viết đã xuất bản.')).not.toBeInTheDocument();
  });

  it('keeps an empty published list empty', async () => {
    vi.mocked(publicApi.getArticlesPaginated).mockResolvedValue({
      data: [],
      items: [],
      meta: { page: 1, size: 9, totalElements: 0, totalPages: 0 },
    });
    show();
    expect(await screen.findByText('Chưa có bài viết đã xuất bản.', {}, { timeout: 5000 })).toBeInTheDocument();
  });

  it('loads full article from API only when opened', async () => {
    const post = {
      id: 91,
      title: 'Tin API đã duyệt',
      summary: 'Tóm tắt mới',
      category: 'TIN_TUC',
      publishedAt: '2026-11-01T00:00:00Z',
    };
    vi.mocked(publicApi.getArticlesPaginated).mockResolvedValue({
      data: [post],
      items: [post],
      meta: { page: 1, size: 9, totalElements: 1, totalPages: 1 },
    });
    vi.mocked(publicApi.getArticleById).mockResolvedValue({ ...post, content: 'Nội dung chi tiết từ API' });
    show();
    const articleButton = await screen.findByRole('button', { name: /Tin API đã duyệt/i }, { timeout: 5000 });
    fireEvent.click(articleButton);
    await waitFor(() => expect(publicApi.getArticleById).toHaveBeenCalledWith(91), { timeout: 5000 });
    expect(await screen.findByText('Nội dung chi tiết từ API', {}, { timeout: 5000 })).toBeInTheDocument();
  });
});
