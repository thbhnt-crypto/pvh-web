import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthContext, type AuthContextType } from '@/context/authContextInstance';
import { HeroSlideshow } from './components/HeroSlideshow';
import {
  LIBRARY_BASE,
  LIBRARY_CANONICAL_BASE,
  libraryPath,
  resolveLegacyLibraryNextPath,
} from './constants';
import { LibraryLegacyBaseRedirect, LibraryRoutes } from './LibraryRoutes';
import {
  foldVietnamese,
  getBookAuthor,
  getBookCategory,
  type OpenBook,
  type TextbookItem,
  type ThptResourceItem,
} from './api';
import * as libraryApi from './api';
import { formatLibraryBusinessError, schoolLibraryApi } from './physicalApi';
import { ApiError } from '@/types/api';
import { mountOpenBookReader } from './legacy/openBookReader';
import { mountTextbookReader } from './legacy/textbookReader';
import { getPrimaryRoleLabel } from './utils/roles';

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

const sampleTextbooks: TextbookItem[] = Array.from({ length: 18 }, (_, index) => ({
  id: String(939855100 + index),
  title: index === 0 ? 'Ngữ văn 10, tập một' : `Toán 10, quyển ${index + 1}`,
  grade: 10,
  subject: index === 0 ? 'Ngữ văn' : 'Toán',
  cover: `https://cdn3.olm.vn/upload/img/cover-${index}.jpg`,
  source: `https://taphuan.nxbgd.vn/tap-huan/chi-tiet-sach/book.${939855100 + index}`,
  sourcePath: `/tap-huan/chi-tiet-sach/book.${939855100 + index}`,
  publisher: 'Nhà xuất bản Giáo dục Việt Nam',
  language: 'Tiếng Việt',
  collection: 'thong-nhat',
  collectionName: 'Bộ SGK thống nhất',
}));

const sampleResources: ThptResourceItem[] = [
  {
    id: 'physics',
    title: 'Vật lý THPT',
    originalTitle: 'Physics',
    subject: 'Vật lý',
    description: 'Nội dung về chuyển động, lực, năng lượng.',
    language: 'Tiếng Anh',
    source: 'https://openstax.org/details/books/physics',
    publisher: 'OpenStax',
    licenseName: 'Creative Commons Attribution License 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    pdf: 'https://assets.openstax.org/oscms-prodcms/media/documents/Physics_-_WEB.pdf',
    authors: ['Paul Peter Urone'],
    cover: 'https://assets.openstax.org/cover.svg',
    pages: 750,
  },
  {
    id: 'chemistry-2e',
    title: 'Hóa học THPT',
    originalTitle: 'Chemistry 2e',
    subject: 'Hóa học',
    description: 'Giáo trình hóa học đại cương.',
    language: 'Tiếng Anh',
    source: 'https://openstax.org/details/books/chemistry-2e',
    publisher: 'OpenStax',
    licenseName: 'Creative Commons Attribution License 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    pdf: 'https://assets.openstax.org/oscms-prodcms/media/documents/Chemistry2e-WEB.pdf',
    authors: ['Paul Flowers'],
    cover: 'https://assets.openstax.org/chem.svg',
    pages: 1200,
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
            <Route path={`${LIBRARY_BASE}/*`} element={<LibraryRoutes />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

describe(`Thư viện số React — AGY-M1..M5 (${LIBRARY_BASE}/*)`, () => {
  beforeEach(() => {
    cleanup();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('chuẩn hóa tiếng Việt không dấu, tách tác giả/danh mục và nhãn vai trò đúng', () => {
    expect(foldVietnamese('Đọc Sách Giáo Khoa Tiếng Việt')).toBe('doc sach giao khoa tieng viet');
    expect(getBookAuthor(sampleBooks[0], 'Author')).toBe('Sejal Mehta');
    expect(getBookAuthor(sampleBooks[0], 'Illustrator')).toBe('Rohan Chakravarty');
    expect(getBookAuthor(sampleBooks[1], 'Author')).toBe('Chưa có thông tin');
    expect(getBookCategory({ level: '' })).toBe('Sách tiếng Việt');
    expect(getBookCategory(sampleBooks[0])).toBe('Cấp độ 1');
    expect(
      getPrimaryRoleLabel([{ roleId: 'student', scopeType: 'CLASS', scopeId: '10A1' }]),
    ).toBe('Học sinh');
    expect(
      getPrimaryRoleLabel([{ roleId: 'thu_thu', scopeType: 'GLOBAL', scopeId: '*' }]),
    ).toBe('Thủ thư');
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

  it('header dùng /login?redirect= khi chưa đăng nhập và hiện tên + vai trò khi đã đăng nhập', () => {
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

    renderLibrary(libraryPath('/'));
    expect(screen.getByRole('link', { name: /Đăng nhập/i })).toHaveAttribute(
      'href',
      `/login?redirect=${encodeURIComponent(libraryPath('/'))}`,
    );
    expect(screen.getByRole('link', { name: 'Cổng trường' })).toHaveAttribute('href', '/');

    cleanup();
    renderLibrary(libraryPath('/'), {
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
    expect(screen.getByText('Nguyễn Minh Học Sinh (Học sinh)')).toBeInTheDocument();
  });

  it('trang tra cứu hiển thị danh mục và lọc theo danh mục', async () => {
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

    renderLibrary(libraryPath('tra-cuu-truc-tuyen'));

    await waitFor(() => {
      expect(screen.getByText('2 sách')).toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: 'Ong Mật và Voi Con' })).toHaveAttribute(
      'href',
      libraryPath('sach/43445'),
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

    renderLibrary(libraryPath('sach/17727'));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Hãy coi chừng !! Hổ đang ở đây !!' }),
      ).toBeInTheDocument();
    });
    expect(screen.getAllByText('gdl-3933').length).toBeGreaterThan(0);
    expect(screen.getByText('Sẵn sàng đọc')).toBeInTheDocument();
  });

  it('trang Hướng dẫn chuyển 4 bước và lọc chủ đề tiếng Việt không dấu', () => {
    renderLibrary(libraryPath('huong-dan'));

    const step2Tab = screen.getByRole('tab', { name: /Mượn và mở/i });
    fireEvent.click(step2Tab);
    expect(step2Tab).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Bắt đầu hành trình đọc')).toBeInTheDocument();

    const searchInput = screen.getByLabelText('Tìm hướng dẫn');
    fireEvent.change(searchInput, { target: { value: 'mat khau' } });
    expect(screen.getByText('1 chủ đề phù hợp')).toBeInTheDocument();
    expect(screen.getByText('Tài khoản và mật khẩu')).toBeInTheDocument();
  });

  it('trang SGK lọc môn học và phân trang 16 cuốn/trang', async () => {
    vi.spyOn(libraryApi, 'fetchTextbooksCatalog').mockResolvedValue({
      books: sampleTextbooks,
      grade: 10,
      collection: 'thong-nhat',
      checkedAt: 1795795481,
      source: 'https://taphuan.nxbgd.vn/tap-huan?grade=10',
      cached: false,
      delivery: 'metadata-and-page-images-on-demand',
    });

    renderLibrary(libraryPath('sach-giao-khoa'));

    await waitFor(() => {
      expect(screen.getByText(/18 sách lớp 10/)).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Trang 2' })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Môn học'), { target: { value: 'Ngữ văn' } });
    await waitFor(() => {
      expect(screen.getByText(/1 sách lớp 10/)).toBeInTheDocument();
    });
  });

  it('trang Học liệu THPT lọc theo môn học và từ khóa', async () => {
    vi.spyOn(libraryApi, 'fetchResourcesCatalog').mockResolvedValue({
      books: sampleResources,
      delivery: 'on-demand-streaming',
    });

    renderLibrary(libraryPath('tai-lieu-thpt'));

    await waitFor(() => {
      expect(screen.getByText('2 học liệu')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Môn học'), { target: { value: 'Vật lý' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tìm kiếm' }));
    await waitFor(() => {
      expect(screen.getByText('1 học liệu')).toBeInTheDocument();
    });
  });

  it('trang Sách của tôi hiển thị đúng trạng thái chưa đăng nhập và Thẻ & sách của tôi khi đã đăng nhập (AGY-M4 Part D)', async () => {
    expect(libraryApi.getLibraryApiPrefix()).toBe('/api/v1/library');

    renderLibrary(libraryPath('app'));
    expect(
      screen.getByRole('link', { name: 'Đăng nhập bằng tài khoản trường' }),
    ).toHaveAttribute('href', `/login?redirect=${encodeURIComponent(libraryPath('app'))}`);

    cleanup();
    vi.spyOn(schoolLibraryApi, 'getMyOverview').mockResolvedValue({
      card: {
        id: 210,
        cardNo: 'TV-HS-0337',
        userId: 10,
        fullName: 'Trần Gia Huy',
        userCode: 'HS-0337',
        className: '10A1',
        cardType: 'STUDENT',
        status: 'ACTIVE',
        issuedAt: '2026-09-05T07:30:00Z',
        expiresAt: '2027-08-31T23:59:59Z',
        lockedAt: null,
        lockedReason: null,
        replacedCardId: null,
        maxLoans: 3,
        loanDays: 14,
        activeLoansCount: 1,
        overdueLoansCount: 0,
      },
      rules: null,
      activeLoans: [
        {
          id: 501,
          barcode: 'BC-000125',
          bookTitle: 'Toán 10 – Tập một',
          cardNo: 'TV-HS-0337',
          borrowedAt: '2026-11-20',
          dueAt: '2026-12-04',
          returnedAt: null,
          lateDays: 0,
          status: 'BORROWED',
        },
      ],
      loanHistory: [],
      loanRequests: [],
      digitalLoans: [],
    });

    renderLibrary(libraryPath('app'), {
      isAuthenticated: true,
      status: 'authenticated',
      user: {
        id: 10,
        username: 'student',
        email: 'student@demo.example.test',
        fullName: 'Trần Gia Huy',
        status: 'ACTIVE',
        mustChangePassword: false,
        grants: [{ roleId: 'student', scopeType: 'CLASS', scopeId: '10A1' }],
        permissions: [],
      },
    });
    expect(screen.getByText(/Tài khoản · Trần Gia Huy/)).toBeInTheDocument();
    expect(screen.getByText('Học sinh')).toBeInTheDocument();
    expect(await screen.findByText('TV-HS-0337')).toBeInTheDocument();
    expect(screen.getByText('Toán 10 – Tập một')).toBeInTheDocument();
  });

  it('trình đọc sách mở (bọc open-library.js) chuyển trang và lưu vị trí vào localStorage', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          book: sampleBooks[0],
          credits: sampleBooks[0].credits,
          publisher: 'StoryWeaver',
          pages: [
            { position: 0, blocks: [{ type: 'text', value: 'Nội dung trang 1' }] },
            { position: 1, blocks: [{ type: 'text', value: 'Nội dung trang 2' }] },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const container = document.createElement('div');
    container.innerHTML = `
      <button id="read-prev" disabled></button>
      <select id="read-page"></select>
      <span id="read-count"></span>
      <button id="read-next" disabled></button>
      <p id="read-status"></p>
      <article id="read-sheet"></article>
    `;
    document.body.appendChild(container);

    const cleanupReader = mountOpenBookReader(container, {
      bookId: 17727,
      apiPrefix: '/api/v1/library',
    });

    await waitFor(() => {
      expect(container.querySelector('#read-sheet')?.textContent).toContain('Nội dung trang 1');
    });
    expect(container.querySelector('#read-count')?.textContent).toBe('1 / 2');

    fireEvent.click(container.querySelector('#read-next')!);
    expect(container.querySelector('#read-sheet')?.textContent).toContain('Nội dung trang 2');
    expect(localStorage.getItem('pvh-open-book-page:17727')).toBe('1');

    cleanupReader();
    container.remove();
  });

  it('trình đọc SGK (bọc textbooks.js) hỗ trợ phóng to/thu nhỏ và chuyển trang', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          book: sampleTextbooks[0],
          pages: ['https://cdn3.olm.vn/p1.png', 'https://cdn3.olm.vn/p2.png'],
          count: 2,
          source: 'https://taphuan.nxbgd.vn/tap-huan/doc-sach/demo',
          checkedAt: 1795795481,
          usage: 'Sử dụng miễn phí cho học tập.',
          cached: false,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const root = document.createElement('div');
    root.innerHTML = `
      <h1 id="textbook-reader-title"></h1>
      <p id="textbook-reader-status"></p>
      <button id="textbook-prev" disabled></button>
      <input id="textbook-page" type="number" value="1" disabled />
      <span id="textbook-total"></span>
      <button id="textbook-zoom-out"></button>
      <span id="textbook-zoom-value">100%</span>
      <button id="textbook-zoom-in"></button>
      <button id="textbook-next" disabled></button>
      <div id="textbook-page-stage">
        <img id="textbook-page-image" hidden />
        <p id="textbook-page-error" hidden><button id="textbook-retry"></button></p>
      </div>
      <p id="textbook-reader-source"></p>
    `;
    document.body.appendChild(root);

    const cleanupReader = mountTextbookReader(root, {
      bookId: '939855100',
      apiPrefix: '/api/v1/library',
    });

    await waitFor(() => {
      expect(root.querySelector('#textbook-total')?.textContent).toBe(' / 2');
    });

    fireEvent.click(root.querySelector('#textbook-zoom-in')!);
    expect(root.querySelector('#textbook-zoom-value')?.textContent).toBe('115%');
    fireEvent.click(root.querySelector('#textbook-next')!);
    expect((root.querySelector('#textbook-page') as HTMLInputElement).value).toBe('2');

    cleanupReader();
    root.remove();
  });

  it('ánh xạ mã lỗi nghiệp vụ thư viện sang tiếng Việt rõ ràng và đồng bộ tiến độ đọc server khi đăng nhập (AGY-M4 Part D)', async () => {
    expect(
      formatLibraryBusinessError(
        new ApiError(409, 'LIBRARY_CARD_LOCKED', 'Thẻ bị khóa do quá hạn'),
      ),
    ).toContain('Thẻ thư viện đang bị khóa');
    expect(
      formatLibraryBusinessError(new ApiError(409, 'LIBRARY_MAX_LOANS_EXCEEDED')),
    ).toContain('tối đa');
    expect(
      formatLibraryBusinessError(new ApiError(409, 'LIBRARY_COPY_UNAVAILABLE')),
    ).toContain('đang có người mượn');
    expect(
      formatLibraryBusinessError(new ApiError(409, 'LIBRARY_CARD_REPLACED')),
    ).toContain('vô hiệu');

    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          book: sampleBooks[0],
          credits: sampleBooks[0].credits,
          publisher: 'StoryWeaver',
          pages: [
            { position: 0, blocks: [{ type: 'text', value: 'Trang 1' }] },
            { position: 1, blocks: [{ type: 'text', value: 'Trang 2' }] },
            { position: 2, blocks: [{ type: 'text', value: 'Trang 3' }] },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    vi.spyOn(schoolLibraryApi, 'getReadingProgress').mockResolvedValue({
      targetKey: '17727',
      pageIndex: 1,
      location: 'page:2',
      percent: 66.7,
    });
    const saveSpy = vi.spyOn(schoolLibraryApi, 'saveReadingProgress').mockResolvedValue({
      targetKey: '17727',
      pageIndex: 2,
      location: 'page:3',
      percent: 100,
    });

    const container = document.createElement('div');
    container.innerHTML = `
      <button id="read-prev" disabled></button>
      <select id="read-page"></select>
      <span id="read-count"></span>
      <button id="read-next" disabled></button>
      <p id="read-status"></p>
      <article id="read-sheet"></article>
    `;
    document.body.appendChild(container);

    const cleanupReader = mountOpenBookReader(container, {
      bookId: 17727,
      apiPrefix: '/api/v1/library',
      syncServerProgress: true,
    });

    await waitFor(() => {
      expect(container.querySelector('#read-sheet')?.textContent).toContain('Trang 2');
    });
    expect(container.querySelector('#read-count')?.textContent).toBe('2 / 3');

    fireEvent.click(container.querySelector('#read-next')!);
    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalledWith('17727', {
        pageIndex: 2,
        totalPages: 3,
        location: 'page:3',
      });
    });

    cleanupReader();
    container.remove();
  });

  it('chuyển hướng /thu-vien-moi/* sang LIBRARY_CANONICAL_BASE giữ nguyên query/hash và ánh xạ đủ alias cũ (AGY-M5 Part A)', () => {
    function Probe() {
      const loc = useLocation();
      return <div data-testid="loc">{`${loc.pathname}${loc.search}${loc.hash}`}</div>;
    }

    render(
      <MemoryRouter initialEntries={['/thu-vien-moi/sach/43445?keyword=toan#top']}>
        <Routes>
          <Route
            path="/thu-vien-moi/*"
            element={<LibraryLegacyBaseRedirect targetBase={LIBRARY_CANONICAL_BASE} />}
          />
          <Route path="*" element={<Probe />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByTestId('loc')).toHaveTextContent(
      '/thu-vien-so/sach/43445?keyword=toan#top',
    );

    expect(
      resolveLegacyLibraryNextPath('?tiep=%2Fthu-vien-so%2Fdoc%2F17727', LIBRARY_CANONICAL_BASE),
    ).toBe('/thu-vien-so/doc-sach/17727');
    expect(
      resolveLegacyLibraryNextPath('?next=%2Fthu-vien-so%2Ftai-khoan', LIBRARY_CANONICAL_BASE),
    ).toBe('/thu-vien-so/app');
  });
});
