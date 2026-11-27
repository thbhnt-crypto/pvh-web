/**
 * Lớp gọi API tập trung cho Thư viện số React (/thu-vien-moi/*).
 * Tạm thời đọc dữ liệu thật từ API thư viện cũ qua cùng origin (/thu-vien-so/api/*).
 * Khi backend Java tiếp quản, chỉ cần đổi đường dẫn và ánh xạ dữ liệu tại file này.
 */

const LIBRARY_API_PREFIX = '/thu-vien-so/api';

export interface BookCredit {
  name: string;
  role: string;
}

export interface OpenBook {
  postId: number;
  h5pId: number;
  bookId: string;
  title: string;
  description: string;
  cover: string;
  source: string;
  level: string;
  publisher: string;
  language: string;
  readerType: string;
  licenseName: string;
  licenseUrl: string;
  licenseSlug: string;
  licenseSource: string;
  updated: string;
  credits: BookCredit[];
  epub: string;
}

export interface OpenBookBlock {
  type: 'text' | 'image' | 'audio';
  value?: string;
  src?: string;
  alt?: string;
  mime?: string;
}

export interface OpenBookPage {
  title?: string;
  position: number;
  blocks: OpenBookBlock[];
}

export interface LibraryCatalogResponse {
  books: OpenBook[];
  fetchedAt: string;
  cached: boolean;
}

export interface LibrarySearchResponse {
  books: OpenBook[];
  meta: {
    count: number;
    skip: number;
    limit: number;
  };
  cached: boolean;
}

export interface LibraryBookDetailResponse {
  book: OpenBook;
  pages: OpenBookPage[];
  credits: BookCredit[];
  publisher: string;
  licenseEvidence?: string;
  cached?: boolean;
}

export interface TextbookItem {
  id: string;
  title: string;
  grade: number;
  subject: string;
  cover: string;
  coverSource?: string;
  source: string;
  sourcePath: string;
  publisher: string;
  language: string;
  collection: 'thong-nhat' | 'khac' | string;
  collectionName: string;
}

export interface TextbooksCatalogResponse {
  books: TextbookItem[];
  grade: number;
  collection: string;
  checkedAt: number;
  source: string;
  cached: boolean;
  delivery: string;
}

export interface TextbookDetailResponse {
  book: TextbookItem;
}

export interface TextbookContentResponse {
  book: TextbookItem;
  pages: string[];
  count: number;
  source: string;
  checkedAt: number;
  usage: string;
  cached: boolean;
}

export interface ThptResourceItem {
  id: string;
  title: string;
  originalTitle: string;
  subject: string;
  description: string;
  language: string;
  source: string;
  publisher: string;
  licenseName: string;
  licenseUrl: string;
  pdf: string;
  updated?: string;
  authors: string[];
  cover: string;
  onlineReader?: string;
  pages?: number;
}

export interface ResourcesCatalogResponse {
  books: ThptResourceItem[];
  delivery: string;
}

export interface LibraryNewsItem {
  id: string;
  title: string;
  url: string;
  sourceName: string;
  sourceOrigin: string;
  photo: string;
  timestamp: number;
  date: string;
  summary: string;
}

export interface LibraryNewsResponse {
  items: LibraryNewsItem[];
  homeItems: LibraryNewsItem[];
  checkedAt: number;
  failures: string[];
}

export class LibraryApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'LibraryApiError';
    this.status = status;
  }
}

async function fetchJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`${LIBRARY_API_PREFIX}${path}`, {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    signal,
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message =
      typeof (payload as { error?: unknown }).error === 'string'
        ? (payload as { error: string }).error
        : 'Thư viện đang gián đoạn. Vui lòng thử lại.';
    throw new LibraryApiError(message, response.status);
  }
  return payload as T;
}

export function getLibraryApiPrefix(): string {
  return LIBRARY_API_PREFIX;
}

export function getBookCoverUrl(postId: number | string): string {
  return `${LIBRARY_API_PREFIX}/library/books/${postId}/cover`;
}

export function getBookEpubUrl(postId: number | string): string {
  return `${LIBRARY_API_PREFIX}/library/books/${postId}/epub`;
}

export function getResourceCoverUrl(resourceId: string): string {
  return `${LIBRARY_API_PREFIX}/resources/${encodeURIComponent(resourceId)}/cover`;
}

export function getResourcePdfUrl(resourceId: string, download = false): string {
  const base = `${LIBRARY_API_PREFIX}/resources/${encodeURIComponent(resourceId)}/pdf`;
  return download ? `${base}?download=1` : `${base}#page=1`;
}

export function getNewsImageUrl(newsId: string): string {
  return `${LIBRARY_API_PREFIX}/news/${encodeURIComponent(newsId)}/image`;
}

export function fetchLibraryCatalog(signal?: AbortSignal): Promise<LibraryCatalogResponse> {
  return fetchJson<LibraryCatalogResponse>('/library/catalog', signal);
}

export function searchLibraryBooks(
  query: string,
  skip = 0,
  signal?: AbortSignal,
): Promise<LibrarySearchResponse> {
  const params = new URLSearchParams({
    query: query.trim().slice(0, 120),
    _skip: String(Math.max(0, skip)),
  });
  return fetchJson<LibrarySearchResponse>(`/library/search?${params.toString()}`, signal);
}

export function fetchBookDetail(
  postId: number | string,
  signal?: AbortSignal,
): Promise<LibraryBookDetailResponse> {
  return fetchJson<LibraryBookDetailResponse>(`/library/books/${postId}`, signal);
}

export function fetchTextbooksCatalog(
  grade: 10 | 11 | 12 = 10,
  collection: 'thong-nhat' | 'khac' = 'thong-nhat',
  signal?: AbortSignal,
): Promise<TextbooksCatalogResponse> {
  const params = new URLSearchParams({
    grade: String(grade),
    collection,
  });
  return fetchJson<TextbooksCatalogResponse>(`/textbooks/catalog?${params.toString()}`, signal);
}

export function fetchTextbookDetail(
  bookId: string,
  signal?: AbortSignal,
): Promise<TextbookDetailResponse> {
  return fetchJson<TextbookDetailResponse>(
    `/textbooks/books/${encodeURIComponent(bookId)}`,
    signal,
  );
}

export function fetchTextbookContent(
  bookId: string,
  signal?: AbortSignal,
): Promise<TextbookContentResponse> {
  return fetchJson<TextbookContentResponse>(
    `/textbooks/books/${encodeURIComponent(bookId)}/content`,
    signal,
  );
}

export function fetchResourcesCatalog(signal?: AbortSignal): Promise<ResourcesCatalogResponse> {
  return fetchJson<ResourcesCatalogResponse>('/resources/catalog', signal);
}

export function fetchLibraryNews(signal?: AbortSignal): Promise<LibraryNewsResponse> {
  return fetchJson<LibraryNewsResponse>('/news', signal);
}

/** Chuẩn hóa chuỗi tiếng Việt không dấu để lọc và tìm kiếm client-side khớp backend cũ. */
export function foldVietnamese(value: string): string {
  return String(value || '')
    .toLowerCase()
    .replaceAll('đ', 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function getBookAuthor(book: Pick<OpenBook, 'credits'>, role = 'Author'): string {
  const names = (book.credits || [])
    .filter(person => person.role?.toLowerCase() === role.toLowerCase() && person.name)
    .map(person => person.name);
  return names.length > 0 ? names.join(', ') : 'Chưa có thông tin';
}

export function getBookCategory(book: Pick<OpenBook, 'level'>): string {
  return book.level?.trim() || 'Sách tiếng Việt';
}
