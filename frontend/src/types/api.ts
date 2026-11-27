/**
 * Standard API contracts matching Java Spring Boot backend & RFC 7807/9457 Problem Details
 */

export interface PaginationMeta {
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface PaginatedData<T = unknown> {
  data: T[];
  items: T[];
  meta: PaginationMeta;
}

export type PaginatedResponse<T = unknown> = PaginatedData<T>;
export type PaginatedResult<T = unknown> = PaginatedData<T>;

export interface ApiResponse<T = unknown> {
  success: boolean;
  data: T;
  message?: string;
  meta?: PaginationMeta;
  timestamp?: string;
  errors?: Record<string, string[] | string>;
}

/**
 * Standard RFC 7807 / RFC 9457 Problem Details
 */
export interface ProblemDetails {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  message?: string;
  timestamp?: string;
  errors?: Record<string, string[] | string>;
  [key: string]: unknown;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly title?: string;
  public readonly detail?: string;
  public readonly errors?: Record<string, string[] | string>;

  constructor(
    status: number,
    message: string,
    detail?: string,
    errors?: Record<string, string[] | string>,
    title?: string
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
    this.errors = errors;
    this.title = title;
  }
}

export interface HealthResponse {
  status: 'UP' | 'DOWN' | 'OUT_OF_SERVICE' | 'UNKNOWN';
  components?: {
    db?: { status: string; details?: { database?: string; validationQuery?: string } };
    diskSpace?: { status: string; details?: { total?: number; free?: number; threshold?: number } };
    ping?: { status: string };
  };
}

export interface CsrfInfo {
  token: string;
  headerName: string;
  parameterName: string;
}
