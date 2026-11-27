import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthContext, type AuthContextType } from '@/context/authContextInstance';
import { HeroSlideshow } from './components/HeroSlideshow';
import { LibraryRoutes } from './LibraryRoutes';
import { foldVietnamese, getBookAuthor, getBookCategory, type OpenBook } from './api';
import * as libraryApi from './api';

const sampleBooks: OpenBook[] = [
  {
    postId: 17727,
    h5pId: 8024,
    bookId: 'gdl-3933',
    title: 'Hãy coi chừng !! Hổ đang ở đây !!',
    description: 'Câu chuyện trong khu rừng.',
    cover: 'https://content.digitallibrary.io/cover-1.jpg',
    source: 'https://content.digitallibrary.io/vi/book/hay-coi-chung/',
    level: 'Cấp độ 1',
    publisher: 'StoryWeaver',
    language: 'vi',
    readerType: 'H5P.InteractiveBookSimple',
    licenseName: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    licenseSlug: 'cc-by-4-0',
    licenseSource: 'catalog',
    updated: '2024-07-02 09:35:01',
    credits: [
      { name: 'Sejal Mehta', role: 'Author' },
      { name: 'Rohan Chakravarty', role: 'Illustrator' },
    ],
    epub: '',
  },
  {
    postId: 43445,
    h5pId: 17001,
    bookId: 'gdl-43445',
    title: 'Ong Mật và Voi Con',
    description: 'Chuyện về ong mật và voi con.',
    cover: 'https://content.digitallibrary.io/cover-2.jpg',
    source: 'https://content.digitallibrary.io/vi/book/ong-mat-va-voi-con/',
    level: 'Family and Friends',
    publisher: '',
    language: 'vi',
    readerType: 'H5P.CuriousReader',
    licenseName: 'CC BY-NC 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-nc/4.0/',
    licenseSlug: 'cc-by-nc-4-0',
    licenseSource: 'catalog',
    updated: '2025-01-28 12:03:21',
    credits: [],
    epub: '',
  },
];

function createAuthValue(overrides: Partial<AuthContextType> = {}): AuthContextType {
  return {
    user: null,
    status: 'unauthenticated',
    isLoading: false,
    isAuthenticated: false,
    mustChangePassword: false,
    error: null,
    login: vi.fn(),
    logout: vi.fn(),
    refreshSession: vi.fn(),
    hasRole: () => false,
    hasAnyRole: () => false,
    hasPermission: () => false,
    isAdmin: false,
    isStaff: false,
    ...overrides,
  };
}

function renderLibrary(initialPath: string, authOverrides: Partial<AuthContextType> = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AuthContext.Provider value={createAuthValue(authOverrides)}>
        <MemoryRouter initialEntries={[initialPath]}>
          <Routes>
            <Route path="/thu-vien-moi/*" element={<LibraryRoutes />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

describe('Thư viện số React (/thu-vien-moi/*)', () => {
  beforeEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('chuẩn hóa tiếng Việt không dấu và tách tác giả / danh mục đúng', () => {
    expect(foldVietnamese('Đọc Sách Giáo Khoa Tiếng Việt')).toBe('doc sach giao khoa tieng viet');
    expect(getBookAuthor(sampleBooks[0], 'Author')).toBe('Sejal Mehta');
    expect(getBookAuthor(sampleBooks[0], 'Illustrator')).toBe('Rohan Chakravarty');
    expect(getBookAuthor(sampleBooks[1], 'Author')).toBe('Chưa có thông tin');
    expect(getBookCategory({ level: '' })).toBe('Sách tiếng Việt');
    expect(getBookCategory(sampleBooks[0])).toBe('Cấp độ 1');
  });

  it('banner 5 ảnh chuyển slide trước/sau, chấm vị trí, phím mũi tên và nút tạm dừng', () => {
    render(
      <MemoryRouter>
        <HeroSlideshow />
      </MemoryRouter>,
    );

    const dot1 = screen.getByRole('button', { name: 'Banner 1' });
    const dot2 = screen.getByRole('button', { name: 'Banner 2' });
    expect(dot1).toHaveAttribute('aria-pressed', 'true');
    expect(dot2).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(screen.getByRole('button', { name: 'Banner sau' }));
    expect(dot2).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Banner trước' }));
    expect(dot1).toHaveAttribute('aria-pressed', 'true');

    const pauseBtn = screen.getByRole('button', { name: 'Tạm dừng' });
    fireEvent.click(pauseBtn);
    expect(pauseBtn).toHaveTextContent('Tiếp tục');
    expect(pauseBtn).toHaveAttribute('aria-pressed', 'true');

    const section = screen.getByLabelText('Thông điệp thư viện');
    fireEvent.keyDown(section, { key: 'ArrowRight' });
    expect(dot2).toHaveAttribute('aria-pressed', 'true');
  });

  it('header hiển thị nút Đăng nhập khi chưa đăng nhập và tên người dùng khi đã đăng nhập', async () => {
    vi.spyOn(libraryApi, 'fetchLibraryCatalog').mockResolvedValue({
      books: sampleBooks,
      fetchedAt: '2026-11-27T00:00:00Z',
      cached: false,
    });
    vi.spyOn(libraryApi, 'fetchTextbooksCatalog').mockResolvedValue({
      books: [],
      grade: 10,
      collection: 'thong-nhat',
      checkedAt: 1795795481,
      source: 'https://taphuan.nxbgd.vn',
      cached: false,
      delivery: 'metadata-and-page-images-on-demand',
    });
    vi.spyOn(libraryApi, 'fetchResourcesCatalog').mockResolvedValue({
      books: [],
      delivery: 'on-demand-streaming',
    });
    vi.spyOn(libraryApi, 'fetchLibraryNews').mockResolvedValue({
      items: [],
      homeItems: [],
      checkedAt: 1795795481,
      failures: [],
    });

    renderLibrary('/thu-vien-moi/');
    expect(screen.getByRole('link', { name: /Đăng nhập/i })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: 'Cổng trường' })).toHaveAttribute('href', '/');

    cleanup();
    renderLibrary('/thu-vien-moi/', {
      isAuthenticated: true,
      status: 'authenticated',
      user: {
        id: 10,
        username: 'student',
        email: 'student@demo.example.test',
        fullName: 'Nguyễn Minh Học Sinh',
        status: 'ACTIVE',
        mustChangePassword: false,
        grants: [{ roleId: 'student', scopeType: 'CLASS', scopeId: '10A1' }],
        permissions: [],
      },
    });
    expect(screen.getAllByText('Nguyễn Minh Học Sinh').length).toBeGreaterThan(0);
  });

  it('trang tra cứu hiển thị danh mục và lọc theo danh mục / từ khóa', async () => {
    vi.spyOn(libraryApi, 'fetchLibraryCatalog').mockResolvedValue({
      books: sampleBooks,
      fetchedAt: '2026-11-27T00:00:00Z',
      cached: false,
    });
    vi.spyOn(libraryApi, 'searchLibraryBooks').mockResolvedValue({
      books: [sampleBooks[1]],
      meta: { count: 1, skip: 0, limit: 20 },
      cached: false,
    });

    renderLibrary('/thu-vien-moi/tra-cuu-truc-tuyen');

    await waitFor(() => {
      expect(screen.getByText('2 sách')).toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: 'Ong Mật và Voi Con' })).toHaveAttribute(
      'href',
      '/thu-vien-moi/sach/43445',
    );

    fireEvent.click(screen.getByRole('button', { name: /Family and Friends/i }));
    await waitFor(() => {
      expect(screen.getByText('1 sách')).toBeInTheDocument();
    });
    expect(screen.queryByRole('link', { name: 'Hãy coi chừng !! Hổ đang ở đây !!' })).toBeNull();
  });

  it('trang chi tiết sách hiển thị thông tin, ghi công và bảng tình trạng', async () => {
    vi.spyOn(libraryApi, 'fetchBookDetail').mockResolvedValue({
      book: sampleBooks[0],
      pages: [{ position: 0, blocks: [{ type: 'text', value: 'Trang 1' }] }],
      credits: sampleBooks[0].credits,
      publisher: 'StoryWeaver',
    });

    renderLibrary('/thu-vien-moi/sach/17727');

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Hãy coi chừng !! Hổ đang ở đây !!' }),
      ).toBeInTheDocument();
    });
    expect(screen.getAllByText('gdl-3933').length).toBeGreaterThan(0);
    expect(screen.getByText('Sẵn sàng đọc')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Global Digital Library' })).toHaveAttribute(
      'href',
      sampleBooks[0].source,
    );
  });
});
