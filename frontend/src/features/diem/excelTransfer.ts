import { ApiError, type ProblemDetails } from '@/types/api';
import type { NormalizedExcelPreview } from './ExcelImportModal';

const API_BASE = '/api/v1';

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp('(^|;\\s*)(' + name + ')=([^;]*)'));
  return match ? decodeURIComponent(match[3]) : null;
}

async function ensureCsrfToken(): Promise<string | null> {
  const existing = readCookie('XSRF-TOKEN');
  if (existing) return existing;
  try {
    await fetch(`${API_BASE}/auth/csrf`, { method: 'GET', credentials: 'include' });
  } catch {
    // ignore prefetch error
  }
  return readCookie('XSRF-TOKEN');
}

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

export function parseContentDispositionFilename(header: string | null, fallback: string): string {
  if (!header) return fallback;
  const utf8Match = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(header);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim().replace(/^"|"$/g, ''));
    } catch {
      return utf8Match[1].trim();
    }
  }
  const plainMatch = /filename\s*=\s*"?([^";]+)"?/i.exec(header);
  if (plainMatch?.[1]) {
    return plainMatch[1].trim();
  }
  return fallback;
}

async function parseErrorResponse(res: Response, defaultMsg: string): Promise<ApiError> {
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('json')) {
    try {
      const payload: unknown = await res.json();
      if (isRecord(payload)) {
        const p = payload as ProblemDetails;
        const detail = typeof p.detail === 'string' ? p.detail : undefined;
        const title = typeof p.title === 'string' ? p.title : undefined;
        let msg =
          (typeof p.message === 'string' && p.message) ||
          detail ||
          title ||
          defaultMsg;
        if (isRecord(p.errors)) {
          const fieldMsgs = Object.values(p.errors)
            .flatMap((v) => (Array.isArray(v) ? v : [v]))
            .filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
          if (
            fieldMsgs.length > 0 &&
            (msg === 'Dữ liệu yêu cầu không hợp lệ' || msg === title || msg === defaultMsg)
          ) {
            msg = `${msg}: ${Array.from(new Set(fieldMsgs)).join('; ')}`;
          }
        }
        return new ApiError(res.status, msg, detail, undefined, title);
      }
    } catch {
      // fall through
    }
  }
  const fallback =
    res.status === 401
      ? 'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.'
      : res.status === 403
        ? 'Bạn không có quyền xuất hoặc nhập dữ liệu này.'
        : res.status === 404
          ? 'Không tìm thấy dữ liệu cần xuất/nhập.'
          : res.status === 409
            ? 'Dữ liệu trên máy chủ đã thay đổi hoặc đã được nhập trước đó. Vui lòng tải lại và kiểm tra lại.'
            : defaultMsg;
  return new ApiError(res.status, fallback);
}

export function buildQueryUrl(
  path: string,
  params?: Record<string, string | number | boolean | undefined | null>
): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${API_BASE}${cleanPath}`;
  if (!params) return url;
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      sp.append(k, String(v));
    }
  }
  const qs = sp.toString();
  return qs ? `${url}?${qs}` : url;
}

export async function downloadExcelFile(
  path: string,
  params?: Record<string, string | number | boolean | undefined | null>,
  fallbackFilename = 'du-lieu-nha-truong.xlsx'
): Promise<{ filename: string; sizeBytes: number }> {
  const url = buildQueryUrl(path, params);
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'GET',
      credentials: 'include',
      headers: {
        Accept:
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/octet-stream, application/json',
      },
    });
  } catch {
    throw new ApiError(0, 'Không thể kết nối tới máy chủ để tải tệp Excel.');
  }

  if (!res.ok) {
    throw await parseErrorResponse(res, 'Không thể tải tệp Excel từ máy chủ.');
  }

  const blob = await res.blob();
  const filename = parseContentDispositionFilename(
    res.headers.get('content-disposition'),
    fallbackFilename
  );

  const objectUrl = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  }

  return { filename, sizeBytes: blob.size };
}

export async function postExcelMultipart<T>(
  path: string,
  formData: FormData,
  params?: Record<string, string | number | boolean | undefined | null>
): Promise<T> {
  const url = buildQueryUrl(path, params);
  const csrfToken = await ensureCsrfToken();
  const headers = new Headers({ Accept: 'application/json' });
  if (csrfToken) {
    headers.set('X-XSRF-TOKEN', csrfToken);
  }

  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      credentials: 'include',
      headers,
      body: formData,
    });
  } catch {
    throw new ApiError(0, 'Không thể kết nối tới máy chủ để tải lên tệp Excel.');
  }

  if (!res.ok) {
    throw await parseErrorResponse(res, 'Không thể xử lý tệp Excel tải lên.');
  }

  const json: unknown = await res.json();
  if (isRecord(json) && 'data' in json && json.data !== undefined) {
    if (typeof json.success === 'boolean' && !json.success) {
      throw new ApiError(
        res.status,
        typeof json.message === 'string' ? json.message : 'Xử lý tệp Excel thất bại.'
      );
    }
    return json.data as T;
  }
  return json as T;
}

// ============================================================================
// 1. SỔ ĐIỂM & TỔNG KẾT LỚP (IMPORT-EXPORT-API §2)
// ============================================================================

export interface GradebookPreviewRowDto {
  rowNumber: number;
  studentId?: number | null;
  studentCode?: string | null;
  fullName?: string | null;
  cells?: Record<string, string | null>;
  valid: boolean;
  changed?: boolean;
  errors?: string[];
}

export interface GradebookImportPreviewDto {
  classId: number;
  className?: string;
  termId: number;
  subjectId: string;
  subjectName?: string;
  evaluationMode?: string;
  gradebookStatus?: string;
  version: number;
  previewToken?: string;
  valid: boolean;
  canImport?: boolean;
  totalRows: number;
  validRowCount?: number;
  errorRowCount?: number;
  changedCellCount?: number;
  columns?: string[];
  fileErrors?: string[];
  rows: GradebookPreviewRowDto[];
}

export interface GradebookImportConfirmDto {
  importedRows: number;
  updatedCells: number;
}

export function exportGradebookExcel(classId: number, subjectId: string, termId: number) {
  return downloadExcelFile(
    `/grading/gradebooks/${classId}/${encodeURIComponent(subjectId)}/export`,
    { termId },
    `so-diem-${classId}-${subjectId.toLowerCase()}.xlsx`
  );
}

export function downloadGradebookTemplateExcel(classId: number, subjectId: string, termId: number) {
  return downloadExcelFile(
    `/grading/gradebooks/${classId}/${encodeURIComponent(subjectId)}/template`,
    { termId },
    `mau-nhap-diem-${classId}-${subjectId.toLowerCase()}.xlsx`
  );
}

export async function previewGradebookImportExcel(
  classId: number,
  subjectId: string,
  termId: number,
  file: File
): Promise<NormalizedExcelPreview<GradebookImportPreviewDto>> {
  const fd = new FormData();
  fd.append('file', file);
  fd.append('termId', String(termId));

  const dto = await postExcelMultipart<GradebookImportPreviewDto>(
    `/grading/gradebooks/${classId}/${encodeURIComponent(subjectId)}/import/preview`,
    fd
  );

  const rows = (dto.rows ?? []).map((r, idx) => {
    const cellEntries = Object.entries(r.cells ?? {}).filter(
      ([, v]) => v !== null && v !== undefined && String(v).trim() !== ''
    );
    return {
      key: `${r.rowNumber ?? idx}-${r.studentCode ?? idx}`,
      rowNumber: r.rowNumber ?? idx + 8,
      identifier: r.studentCode ?? '',
      label: r.fullName ?? '',
      actionLabel: r.changed ? 'Có cập nhật điểm' : undefined,
      summary:
        cellEntries.length > 0
          ? cellEntries.map(([col, val]) => `${col}: ${val}`).join(' · ')
          : 'Không có ô điểm',
      valid: Boolean(r.valid),
      errors: r.errors ?? [],
    };
  });

  const errorCount = dto.errorRowCount ?? rows.filter((r) => !r.valid).length;
  const totalRows = dto.totalRows ?? rows.length;
  const validCount = dto.validRowCount ?? rows.filter((r) => r.valid).length;
  const globalErrors = dto.fileErrors ?? [];

  return {
    valid: Boolean(dto.valid && dto.canImport !== false && errorCount === 0 && globalErrors.length === 0),
    totalRows,
    validCount,
    errorCount,
    globalErrors,
    rows,
    version: dto.version,
    previewToken: dto.previewToken,
    raw: dto,
  };
}

export async function confirmGradebookImportExcel(
  classId: number,
  subjectId: string,
  termId: number,
  file: File,
  preview: NormalizedExcelPreview<GradebookImportPreviewDto>
): Promise<{ summaryMessage: string }> {
  const fd = new FormData();
  fd.append('file', file);
  fd.append('termId', String(termId));
  if (preview.version !== undefined) {
    fd.append('version', String(preview.version));
  }
  if (preview.previewToken) {
    fd.append('previewToken', preview.previewToken);
  }

  const res = await postExcelMultipart<GradebookImportConfirmDto>(
    `/grading/gradebooks/${classId}/${encodeURIComponent(subjectId)}/import/confirm`,
    fd
  );

  return {
    summaryMessage: `Đã nhập sổ điểm từ Excel thành công (${res.importedRows ?? preview.validCount} học sinh, cập nhật ${res.updatedCells ?? 0} ô điểm).`,
  };
}

export type ClassSummaryExportScope = 'HK1' | 'HK2' | 'YEAR';

export function exportClassSummaryExcel(
  classId: number,
  scope: ClassSummaryExportScope,
  termId?: number
) {
  return downloadExcelFile(
    `/grading/classes/${classId}/results/export`,
    { scope, termId: scope === 'YEAR' ? undefined : termId },
    `tong-ket-lop-${classId}-${scope === 'YEAR' ? 'ca-nam' : scope.toLowerCase()}.xlsx`
  );
}

// ============================================================================
// 2. THỜI KHÓA BIỂU (IMPORT-EXPORT-API §3)
// ============================================================================

export type TimetableExportMode = 'CLASS' | 'TEACHER' | 'SCHOOL';

export function exportTimetableVersionExcel(
  versionId: number,
  mode: TimetableExportMode,
  opts?: { classId?: number; teacherId?: number }
) {
  return downloadExcelFile(
    `/timetable/versions/${versionId}/export`,
    { mode, classId: opts?.classId, teacherId: opts?.teacherId },
    `tkb-${mode === 'CLASS' ? 'theo-lop' : mode === 'TEACHER' ? 'theo-giao-vien' : 'toan-truong'}.xlsx`
  );
}

export function exportPublishedTimetableExcel(
  termId: number,
  mode: TimetableExportMode,
  opts?: { classId?: number; teacherId?: number }
) {
  return downloadExcelFile(
    '/timetable/export',
    { termId, mode, classId: opts?.classId, teacherId: opts?.teacherId },
    `tkb-${mode === 'CLASS' ? 'theo-lop' : mode === 'TEACHER' ? 'theo-giao-vien' : 'toan-truong'}.xlsx`
  );
}

// ============================================================================
// 3. THƯ VIỆN NHÀ TRƯỜNG (IMPORT-EXPORT-API §4)
// ============================================================================

export interface LibraryBookPreviewRowDto {
  rowNumber: number;
  title?: string | null;
  authors?: string | null;
  publisher?: string | null;
  publishYear?: number | null;
  isbn?: string | null;
  category?: string | null;
  categoryLabel?: string | null;
  subjectId?: string | null;
  grade?: number | null;
  shelfLocation?: string | null;
  copiesCount?: number | null;
  source?: string | null;
  action?: 'CREATE_TITLE' | 'ADD_COPIES' | string;
  actionLabel?: string | null;
  existingTitleId?: number | null;
  valid: boolean;
  errors?: string[];
}

export interface LibraryBooksImportPreviewDto {
  valid: boolean;
  canImport?: boolean;
  previewToken?: string;
  totalRows: number;
  validRowCount?: number;
  errorRowCount?: number;
  newTitlesCount?: number;
  matchedExistingTitlesCount?: number;
  totalCopiesToCreate?: number;
  fileErrors?: string[];
  rows: LibraryBookPreviewRowDto[];
}

export interface LibraryBooksImportConfirmDto {
  createdTitles: number;
  updatedTitles: number;
  createdCopies: number;
  titleIds?: number[];
}

export function downloadLibraryBooksTemplateExcel() {
  return downloadExcelFile(
    '/library/excel/books/template',
    undefined,
    'mau-nhap-sach-thu-vien.xlsx'
  );
}

export async function previewLibraryBooksImportExcel(
  file: File
): Promise<NormalizedExcelPreview<LibraryBooksImportPreviewDto>> {
  const fd = new FormData();
  fd.append('file', file);

  const dto = await postExcelMultipart<LibraryBooksImportPreviewDto>(
    '/library/excel/books/import/preview',
    fd
  );

  const rows = (dto.rows ?? []).map((r, idx) => ({
    key: `${r.rowNumber ?? idx}-${r.isbn ?? r.title ?? idx}`,
    rowNumber: r.rowNumber ?? idx + 7,
    identifier: r.isbn || (r.subjectId ? `Môn ${r.subjectId}` : '—'),
    label: r.title ?? '',
    actionLabel:
      r.actionLabel ||
      (r.action === 'ADD_COPIES'
        ? 'Cộng thêm bản sách vào đầu sách đã có'
        : r.action === 'CREATE_TITLE'
          ? 'Tạo đầu sách mới'
          : undefined),
    summary: [
      r.authors,
      r.publisher,
      r.publishYear ? `XB ${r.publishYear}` : null,
      r.categoryLabel || r.category,
      r.copiesCount != null ? `${r.copiesCount} bản` : null,
      r.shelfLocation,
    ]
      .filter(Boolean)
      .join(' · '),
    valid: Boolean(r.valid),
    errors: r.errors ?? [],
  }));

  const errorCount = dto.errorRowCount ?? rows.filter((r) => !r.valid).length;
  const totalRows = dto.totalRows ?? rows.length;
  const validCount = dto.validRowCount ?? rows.filter((r) => r.valid).length;
  const globalErrors = dto.fileErrors ?? [];

  return {
    valid: Boolean(dto.valid && dto.canImport !== false && errorCount === 0 && globalErrors.length === 0),
    totalRows,
    validCount,
    errorCount,
    globalErrors,
    rows,
    previewToken: dto.previewToken,
    raw: dto,
  };
}

export async function confirmLibraryBooksImportExcel(
  file: File,
  preview: NormalizedExcelPreview<LibraryBooksImportPreviewDto>
): Promise<{ summaryMessage: string }> {
  const fd = new FormData();
  fd.append('file', file);
  if (preview.previewToken) {
    fd.append('previewToken', preview.previewToken);
  }

  const res = await postExcelMultipart<LibraryBooksImportConfirmDto>(
    '/library/excel/books/import/confirm',
    fd
  );

  return {
    summaryMessage: `Đã nhập danh mục sách thành công: ${res.createdTitles ?? 0} đầu sách mới, ${res.updatedTitles ?? 0} đầu sách bổ sung, thêm +${res.createdCopies ?? 0} bản sách vật lý.`,
  };
}

export function exportLibraryOverdueExcel() {
  return downloadExcelFile(
    '/library/excel/overdue/export',
    undefined,
    'danh-sach-muon-qua-han.xlsx'
  );
}

export function exportLibraryStatisticsExcel() {
  return downloadExcelFile(
    '/library/excel/statistics/export',
    undefined,
    'thong-ke-thu-vien.xlsx'
  );
}

export async function downloadPdfFile(
  path: string,
  params?: Record<string, string | number | boolean | undefined | null>,
  fallbackFilename = 'phieu-bao-diem.pdf'
): Promise<{ filename: string; sizeBytes: number }> {
  const url = buildQueryUrl(path, params);
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'GET',
      credentials: 'include',
      headers: {
        Accept: 'application/pdf, application/octet-stream, application/json',
      },
    });
  } catch {
    throw new ApiError(0, 'Không thể kết nối tới máy chủ để tải tệp PDF.');
  }

  if (!res.ok) {
    throw await parseErrorResponse(res, 'Không thể tải tệp PDF từ máy chủ.');
  }

  const blob = await res.blob();
  const filename = parseContentDispositionFilename(
    res.headers.get('content-disposition'),
    fallbackFilename
  );

  const objectUrl = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  }

  return { filename, sizeBytes: blob.size };
}

export function exportStudentReportCardPdf(studentId: number, termId?: number) {
  return downloadPdfFile(
    `/grading/students/${studentId}/report-card/pdf`,
    termId != null ? { termId } : undefined,
    `Phieu-bao-diem-HS-${studentId}.pdf`
  );
}

export function exportClassReportCardsPdf(classId: number, termId?: number) {
  return downloadPdfFile(
    `/grading/classes/${classId}/report-cards/pdf`,
    termId != null ? { termId } : undefined,
    `Phieu-bao-diem-lop-${classId}.pdf`
  );
}
