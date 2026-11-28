import {
  ApiError,
  type ApiResponse,
  type ProblemDetails,
  type PaginationMeta,
  type PaginatedData,
} from '../types/api';

/**
 * Standard Cookie Reader for CSRF tokens
 */
function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp('(^|;\\s*)(' + name + ')=([^;]*)'));
  return match ? decodeURIComponent(match[3]) : null;
}

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  params?: Record<string, string | number | boolean | undefined>;
  body?: unknown;
  paginated?: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/**
 * Extracts and normalizes pagination metadata from backend envelope
 */
function extractPaginationMeta(metaUnknown: unknown, fallbackCount = 0): PaginationMeta {
  if (!isRecord(metaUnknown)) {
    return {
      page: 1,
      size: fallbackCount,
      totalElements: fallbackCount,
      totalPages: fallbackCount > 0 ? 1 : 0,
    };
  }

  const page = typeof metaUnknown.page === 'number' ? metaUnknown.page : Number(metaUnknown.page) || 1;
  const size = typeof metaUnknown.size === 'number' ? metaUnknown.size : Number(metaUnknown.size) || fallbackCount;
  const totalElements =
    typeof metaUnknown.totalElements === 'number'
      ? metaUnknown.totalElements
      : Number(metaUnknown.totalElements) || fallbackCount;
  const totalPages =
    typeof metaUnknown.totalPages === 'number'
      ? metaUnknown.totalPages
      : Number(metaUnknown.totalPages) || (size > 0 ? Math.ceil(totalElements / size) : 1);

  return { page, size, totalElements, totalPages };
}

/**
 * Validates and narrows error field mappings into string or string[]
 */
function extractFieldErrors(errorsUnknown: unknown): Record<string, string[] | string> | undefined {
  if (!isRecord(errorsUnknown)) return undefined;
  const result: Record<string, string[] | string> = {};
  for (const [key, val] of Object.entries(errorsUnknown)) {
    if (typeof val === 'string') {
      result[key] = val;
    } else if (Array.isArray(val) && val.every((item) => typeof item === 'string')) {
      result[key] = val as string[];
    }
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

type UnauthorizedListener = (path: string) => void;
const unauthorizedListeners = new Set<UnauthorizedListener>();

export function subscribeUnauthorized(listener: UnauthorizedListener): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

export class ApiClient {
  private readonly baseUrl: string;

  constructor(baseUrl: string = '/api/v1') {
    this.baseUrl = baseUrl;
  }

  /**
   * Builds full URL with search query parameters
   */
  private buildUrl(path: string, params?: Record<string, string | number | boolean | undefined>): string {
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    const url = `${this.baseUrl}${cleanPath}`;

    if (!params) return url;

    const query = new URLSearchParams();
    for (const [key, val] of Object.entries(params)) {
      if (val !== undefined && val !== null) {
        query.append(key, String(val));
      }
    }

    const queryString = query.toString();
    return queryString ? `${url}?${queryString}` : url;
  }

  /**
   * Prepares standard headers including CSRF token for mutating requests
   */
  private getHeaders(method: string, customHeaders?: HeadersInit): Headers {
    const headers = new Headers(customHeaders);

    if (!headers.has('Accept')) {
      headers.set('Accept', 'application/json, application/problem+json');
    }

    // Attach CSRF token on mutating requests if available in cookies
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method.toUpperCase())) {
      const xsrfToken = getCookie('XSRF-TOKEN');
      if (xsrfToken && !headers.has('X-XSRF-TOKEN')) {
        headers.set('X-XSRF-TOKEN', xsrfToken);
      }
    }

    return headers;
  }

  /**
   * Core request execution with credentials: 'include', Problem Details parsing, and honest error handling
   */
  async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const method = options.method || 'GET';
    const url = this.buildUrl(path, options.params);
    const headers = this.getHeaders(method, options.headers);

    let bodyData = options.body;
    let bodyInit: BodyInit | undefined = undefined;

    if (bodyData !== undefined) {
      if (bodyData instanceof FormData || bodyData instanceof Blob || typeof bodyData === 'string') {
        bodyInit = bodyData as BodyInit;
      } else {
        if (!headers.has('Content-Type')) {
          headers.set('Content-Type', 'application/json');
        }
        bodyInit = JSON.stringify(bodyData);
      }
    }

    let response: Response;
    try {
      response = await fetch(url, {
        ...options,
        method,
        headers,
        body: bodyInit,
        credentials: 'include', // Always include HttpOnly session cookies
      });
    } catch (networkErr: unknown) {
      const message = networkErr instanceof Error ? networkErr.message : String(networkErr);
      throw new ApiError(
        0,
        `Không thể kết nối đến máy chủ (${message}). Vui lòng kiểm tra lại kết nối mạng hoặc thử lại sau.`
      );
    }

    // Check content-type for standard JSON and RFC Problem Details JSON
    const contentType = response.headers.get('content-type') || '';

    // Explicit support for legitimate 204 No Content, 205 Reset Content, and empty 202 Accepted
    if (response.status === 204 || response.status === 205 || (response.status === 202 && !contentType)) {
      return undefined as unknown as T;
    }

    const isJson = contentType.includes('application/json') || contentType.includes('application/problem+json');

    // Reject non-JSON response on 2xx (such as Nginx falling back to index.html with 200)
    if (!isJson) {
      throw new ApiError(
        response.status,
        `Máy chủ phản hồi nội dung không hợp lệ (Content-Type: ${contentType || 'không xác định'}). Yêu cầu định dạng JSON.`
      );
    }

    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch {
      throw new ApiError(
        response.status,
        'Phản hồi từ máy chủ không đúng định dạng JSON hợp lệ.'
      );
    }

    // If HTTP status is not ok (4xx, 5xx)
    if (!response.ok) {
      let message = '';
      let detail: string | undefined = undefined;
      let title: string | undefined = undefined;
      let errors: Record<string, string[] | string> | undefined = undefined;

      if (isRecord(payload)) {
        const problem = payload as ProblemDetails;
        detail = typeof problem.detail === 'string' ? problem.detail : undefined;
        title = typeof problem.title === 'string' ? problem.title : undefined;
        errors = extractFieldErrors(problem.errors);

        if (typeof problem.message === 'string' && problem.message) {
          message = problem.message;
        } else if (detail) {
          message = detail;
        } else if (title) {
          message = title;
        }

        if (errors) {
          const fieldMessages = Array.from(
            new Set(
              Object.values(errors)
                .flatMap((v) => (Array.isArray(v) ? v : [v]))
                .map((s) => s.trim())
                .filter(Boolean)
            )
          );
          if (
            fieldMessages.length > 0 &&
            (!message ||
              message === 'Dữ liệu yêu cầu không hợp lệ' ||
              message === 'Validation failed' ||
              message === title)
          ) {
            const detailSummary = fieldMessages.join('; ');
            message = message ? `${message}: ${detailSummary}` : detailSummary;
          }
        }
      }

      if (!message) {
        message =
          response.status === 400
            ? 'Yêu cầu không hợp lệ. Vui lòng kiểm tra lại thông tin.'
            : response.status === 401
            ? 'Phiên làm việc đã hết hạn hoặc chưa được xác thực.'
            : response.status === 403
            ? 'Bạn không có quyền thực hiện thao tác này.'
            : response.status === 404
            ? 'Không tìm thấy tài nguyên yêu cầu.'
            : response.status >= 500
            ? 'Lỗi máy chủ nội bộ. Vui lòng thử lại sau.'
            : `Yêu cầu thất bại với mã lỗi HTTP ${response.status}`;
      }

      const cleanPath = (path.startsWith('/') ? path : `/${path}`).split('?')[0];
      if (
        response.status === 401 &&
        !cleanPath.startsWith('/auth/') &&
        !(method.toUpperCase() === 'GET' && cleanPath.startsWith('/library/reading-progress/'))
      ) {
        unauthorizedListeners.forEach((fn) => {
          try {
            fn(cleanPath);
          } catch {
            // ignore listener errors
          }
        });
      }

      throw new ApiError(response.status, message, detail, errors, title);
    }

    // For 2xx responses with business envelope: reject success: false
    if (isRecord(payload) && 'success' in payload) {
      if (payload.success === false) {
        const message =
          typeof payload.message === 'string' && payload.message
            ? payload.message
            : 'Yêu cầu nghiệp vụ không thành công.';
        const errors = extractFieldErrors(payload.errors);
        throw new ApiError(response.status, message, undefined, errors);
      }

      if (payload.success === true && 'data' in payload) {
        if (options.paginated) {
          const rawData = (payload as unknown as ApiResponse<unknown>).data;
          const items = (Array.isArray(rawData) ? rawData : []) as unknown[];
          const meta = extractPaginationMeta(payload.meta, items.length);
          return {
            data: items,
            items,
            meta,
          } as unknown as T;
        }

        return (payload as unknown as ApiResponse<T>).data;
      }
    }

    return payload as unknown as T;
  }

  get<T>(path: string, options?: RequestOptions): Promise<T> {
    return this.request<T>(path, { ...options, method: 'GET' });
  }

  getPaginated<T>(path: string, options?: RequestOptions): Promise<PaginatedData<T>> {
    return this.requestPaginated<T>(path, { ...options, method: 'GET' });
  }

  post<T, B = unknown>(path: string, body?: B, options?: RequestOptions): Promise<T> {
    return this.request<T>(path, { ...options, method: 'POST', body });
  }

  postPaginated<T, B = unknown>(path: string, body?: B, options?: RequestOptions): Promise<PaginatedData<T>> {
    return this.requestPaginated<T>(path, { ...options, method: 'POST', body });
  }

  put<T, B = unknown>(path: string, body?: B, options?: RequestOptions): Promise<T> {
    return this.request<T>(path, { ...options, method: 'PUT', body });
  }

  delete<T>(path: string, options?: RequestOptions): Promise<T> {
    return this.request<T>(path, { ...options, method: 'DELETE' });
  }

  requestPaginated<T>(path: string, options: RequestOptions = {}): Promise<PaginatedData<T>> {
    return this.request<PaginatedData<T>>(path, { ...options, paginated: true });
  }
}

export const apiClient = new ApiClient('/api/v1');
