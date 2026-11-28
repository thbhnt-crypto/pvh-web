import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App as AntdApp } from 'antd';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError } from '@/types/api';
import type { Principal } from '@/types/auth';
import { useAuth } from '@/context/useAuth';
import { diemApi } from './api';
import { ExcelImportModal, type NormalizedExcelPreview } from './ExcelImportModal';
import {
  confirmGradebookImportExcel,
  confirmLibraryBooksImportExcel,
  downloadExcelFile,
  parseContentDispositionFilename,
  previewGradebookImportExcel,
  previewLibraryBooksImportExcel,
} from './excelTransfer';
import { Tt22GradebookPanel } from './Tt22GradebookPanel';
import type { Tt22Gradebook } from './types';

vi.mock('@/context/useAuth', () => ({
  useAuth: vi.fn(),
}));

function makeAuthValue(user: Principal) {
  const roleSet = new Set(user.grants.map((g) => g.roleId));
  return {
    user,
    status: 'authenticated' as const,
    isLoading: false,
    isAuthenticated: true,
    mustChangePassword: false,
    error: null,
    login: vi.fn(),
    logout: vi.fn(),
    refreshSession: vi.fn(),
    hasRole: (r: string) => roleSet.has(r),
    hasAnyRole: (roles: string[]) => roles.some((r) => roleSet.has(r)),
    hasPermission: (perm: string) => user.permissions.includes(perm),
    isAdmin: roleSet.has('admin'),
    isStaff: true,
  };
}

function renderWithAntdAndQuery(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <AntdApp>{ui}</AntdApp>
    </QueryClientProvider>
  );
}

const sampleTeacher: Principal = {
  id: 301,
  username: 'demo_school_staff_0001',
  email: 'staff0001@thptphanvanhon.edu.vn',
  fullName: 'Đỗ Ngọc Anh',
  status: 'ACTIVE',
  mustChangePassword: false,
  grants: [{ roleId: 'gv_bomon', scopeType: 'SUBJECT', scopeId: 'TOAN' }],
  permissions: [],
};

function buildMockGradebook(overrides: Partial<Tt22Gradebook> = {}): Tt22Gradebook {
  return {
    classId: 225,
    className: '10A1',
    termId: 5,
    subjectId: 'TOAN',
    subjectName: 'Toán',
    evaluationMode: 'SCORE',
    periodsPerYear: 105,
    txCount: 4,
    status: 'OPEN',
    version: 3,
    lockedAt: null,
    publishedAt: null,
    columns: [
      {
        assessmentId: 11,
        key: 'TX1',
        kind: 'TX',
        ordinal: 1,
        title: 'TX1',
        scheduledDate: null,
        maxAttempts: 1,
      },
    ],
    students: [
      {
        studentId: 6301,
        studentCode: 'HS20260001',
        fullName: 'Nguyễn Minh An',
        scores: [
          {
            scoreId: 901,
            assessmentId: 11,
            attempt: 1,
            value: 8.5,
            absenceType: 'NONE',
            absenceReason: null,
            commentValue: null,
            version: 1,
          },
        ],
        result: { average: 8.5, commentValue: null, complete: false },
      },
    ],
    permissions: {
      canInitialize: false,
      canEditScores: true,
      canLock: true,
      canReopen: false,
      canPublish: false,
    },
    ...overrides,
  };
}

describe('AGY-M7 — Nhập/Xuất Excel Sổ điểm, TKB & Thư viện', () => {
  const originalFetch = globalThis.fetch;
  const originalCreateObjectUrl = URL.createObjectURL;
  const originalRevokeObjectUrl = URL.revokeObjectURL;

  beforeEach(() => {
    vi.restoreAllMocks();
    URL.createObjectURL = vi.fn(() => 'blob:http://localhost/test-xlsx');
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    URL.createObjectURL = originalCreateObjectUrl;
    URL.revokeObjectURL = originalRevokeObjectUrl;
    cleanup();
  });

  it('parses Content-Disposition filenames (ASCII & UTF-8 RFC5987) and falls back cleanly', () => {
    expect(
      parseContentDispositionFilename(
        'attachment; filename="so-diem-10a1-toan-hk1-20261128.xlsx"',
        'fallback.xlsx'
      )
    ).toBe('so-diem-10a1-toan-hk1-20261128.xlsx');

    expect(
      parseContentDispositionFilename(
        "attachment; filename*=UTF-8''tong-ket-lop-12a1-ca-nam-20261128.xlsx",
        'fallback.xlsx'
      )
    ).toBe('tong-ket-lop-12a1-ca-nam-20261128.xlsx');

    expect(parseContentDispositionFilename(null, 'fallback.xlsx')).toBe('fallback.xlsx');
  });

  it('downloads Excel via fetch + Blob and surfaces Vietnamese ProblemDetails on HTTP error', async () => {
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers({
        'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'content-disposition': 'attachment; filename="tkb-toan-truong-hk1-20261128.xlsx"',
      }),
      blob: async () => new Blob([new Uint8Array([80, 75, 3, 4])]),
    });

    const okRes = await downloadExcelFile('/timetable/export', { termId: 5, mode: 'SCHOOL' });
    expect(okRes.filename).toBe('tkb-toan-truong-hk1-20261128.xlsx');
    expect(okRes.sizeBytes).toBe(4);
    expect(clickSpy).toHaveBeenCalledTimes(1);

    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 403,
      headers: new Headers({ 'content-type': 'application/problem+json' }),
      json: async () => ({
        title: 'FORBIDDEN',
        status: 403,
        detail: 'Học sinh không có quyền xuất thời khóa biểu ra Excel.',
      }),
    });

    await expect(
      downloadExcelFile('/timetable/export', { termId: 5, mode: 'CLASS' })
    ).rejects.toMatchObject({
      status: 403,
      message: 'Học sinh không có quyền xuất thời khóa biểu ra Excel.',
    });
  });

  it('forwards previewToken and version in FormData for both gradebook and library book confirms', async () => {
    document.cookie = 'XSRF-TOKEN=csrf-m7-token';
    const fetchMock = vi
      .fn()
      // 1. Gradebook preview
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          data: {
            classId: 225,
            termId: 5,
            subjectId: 'TOAN',
            version: 7,
            previewToken: 'sha256-gradebook-token-123',
            valid: true,
            canImport: true,
            totalRows: 1,
            validRowCount: 1,
            errorRowCount: 0,
            fileErrors: [],
            rows: [
              {
                rowNumber: 8,
                studentCode: 'HS20260001',
                fullName: 'Nguyễn Minh An',
                cells: { TX1: '9.0' },
                valid: true,
                changed: true,
                errors: [],
              },
            ],
          },
        }),
      })
      // 2. Gradebook confirm
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          data: { importedRows: 1, updatedCells: 1 },
        }),
      })
      // 3. Library preview
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          data: {
            valid: true,
            canImport: true,
            previewToken: 'sha256-library-token-999',
            totalRows: 1,
            validRowCount: 1,
            errorRowCount: 0,
            fileErrors: [],
            rows: [
              {
                rowNumber: 7,
                title: 'Chuyên đề Toán 10',
                authors: 'Trần Nam Dũng',
                categoryLabel: 'Sách tham khảo',
                copiesCount: 5,
                action: 'CREATE_TITLE',
                valid: true,
                errors: [],
              },
            ],
          },
        }),
      })
      // 4. Library confirm
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          data: { createdTitles: 1, updatedTitles: 0, createdCopies: 5, titleIds: [301] },
        }),
      });

    globalThis.fetch = fetchMock;

    const xlsxFile = new File([new Uint8Array([80, 75, 3, 4])], 'test.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    const gbPreview = await previewGradebookImportExcel(225, 'TOAN', 5, xlsxFile);
    expect(gbPreview.valid).toBe(true);
    expect(gbPreview.previewToken).toBe('sha256-gradebook-token-123');
    expect(gbPreview.version).toBe(7);

    const gbConfirm = await confirmGradebookImportExcel(225, 'TOAN', 5, xlsxFile, gbPreview);
    expect(gbConfirm.summaryMessage).toContain('cập nhật 1 ô điểm');

    const gbConfirmBody = fetchMock.mock.calls[1][1]?.body as FormData;
    expect(gbConfirmBody.get('previewToken')).toBe('sha256-gradebook-token-123');
    expect(gbConfirmBody.get('version')).toBe('7');
    expect(gbConfirmBody.get('termId')).toBe('5');

    const libPreview = await previewLibraryBooksImportExcel(xlsxFile);
    expect(libPreview.previewToken).toBe('sha256-library-token-999');
    expect(libPreview.rows[0].actionLabel).toBe('Tạo đầu sách mới');

    const libConfirm = await confirmLibraryBooksImportExcel(xlsxFile, libPreview);
    expect(libConfirm.summaryMessage).toContain('+5 bản sách vật lý');

    const libConfirmBody = fetchMock.mock.calls[3][1]?.body as FormData;
    expect(libConfirmBody.get('previewToken')).toBe('sha256-library-token-999');
  });

  it('disables "Xác nhận nhập" and highlights invalid rows in red when preview has errors, then locks double-click on valid confirm', async () => {
    const invalidPreview: NormalizedExcelPreview = {
      valid: false,
      totalRows: 2,
      validCount: 1,
      errorCount: 1,
      globalErrors: ['Tệp Excel thuộc lớp 10A2, không khớp lớp đang chọn 10A1'],
      rows: [
        {
          key: '8-HS1',
          rowNumber: 8,
          identifier: 'HS20260001',
          label: 'Nguyễn Minh An',
          summary: 'TX1: 8.5',
          valid: true,
          errors: [],
        },
        {
          key: '9-HS2',
          rowNumber: 9,
          identifier: 'HS20260002',
          label: 'Trần Bảo Ngọc',
          summary: 'TX1: 11',
          valid: false,
          errors: ['Cột TX1: điểm 11 vượt ngoài khoảng [0, 10]'],
        },
      ],
      raw: {},
    };

    const validPreview: NormalizedExcelPreview = {
      valid: true,
      totalRows: 1,
      validCount: 1,
      errorCount: 0,
      globalErrors: [],
      previewToken: 'tok-ok',
      version: 3,
      rows: [
        {
          key: '8-HS1',
          rowNumber: 8,
          identifier: 'HS20260001',
          label: 'Nguyễn Minh An',
          summary: 'TX1: 9.5',
          valid: true,
          errors: [],
        },
      ],
      raw: {},
    };

    const onPreview = vi
      .fn()
      .mockResolvedValueOnce(invalidPreview)
      .mockResolvedValueOnce(validPreview);

    let resolveConfirm!: (v: { summaryMessage: string }) => void;
    const onConfirm = vi
      .fn()
      .mockRejectedValueOnce(new ApiError(409, 'Phiên bản sổ điểm đã thay đổi trên máy chủ'))
      .mockImplementationOnce(
        () =>
          new Promise<{ summaryMessage: string }>((resolve) => {
            resolveConfirm = resolve;
          })
      );
    const onReload = vi.fn();
    const onClose = vi.fn();

    renderWithAntdAndQuery(
      <ExcelImportModal
        open
        title="Nhập điểm từ tệp Excel"
        onPreview={onPreview}
        onConfirm={onConfirm}
        onClose={onClose}
        onSuccessReload={onReload}
      />
    );

    const input = screen.getByLabelText('Chọn tệp Excel để nhập') as HTMLInputElement;
    const badFile = new File([new Uint8Array([1, 2, 3])], 'diem-loi.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    fireEvent.change(input, { target: { files: [badFile] } });

    expect(
      await screen.findByText(/Cột TX1: điểm 11 vượt ngoài khoảng \[0, 10\]/)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Tệp Excel thuộc lớp 10A2, không khớp lớp đang chọn 10A1/)
    ).toBeInTheDocument();

    const invalidRowEl = document.querySelector('tr.pvh-excel-row-invalid');
    expect(invalidRowEl).not.toBeNull();

    const confirmBtnAfterBad = screen.getByRole('button', { name: /Xác nhận nhập/ });
    expect(confirmBtnAfterBad).toBeDisabled();

    // Tải lại tệp hợp lệ
    const goodFile = new File([new Uint8Array([4, 5, 6])], 'diem-hop-le.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    fireEvent.change(input, { target: { files: [goodFile] } });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Xác nhận nhập \(1 dòng\)/ })).not.toBeDisabled();
    });

    const confirmBtnGood = screen.getByRole('button', { name: /Xác nhận nhập \(1 dòng\)/ });
    // Lần 1: giả lập lỗi 409 Conflict -> hiển thị cảnh báo xung đột phiên bản kèm nút Tải lại
    fireEvent.click(confirmBtnGood);
    expect(
      await screen.findByText(/Dữ liệu trên máy chủ vừa thay đổi \(xung đột phiên bản\)/)
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tải lại & Xem trước lại/ })).toBeInTheDocument();

    // Lần 2: bấm liên tiếp 2 lần -> chỉ gọi thêm đúng 1 lần POST confirm
    fireEvent.click(confirmBtnGood);
    fireEvent.click(confirmBtnGood);
    expect(onConfirm).toHaveBeenCalledTimes(2);

    resolveConfirm({ summaryMessage: 'Đã nhập thành công 1 dòng.' });
    await waitFor(() => {
      expect(onReload).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  }, 20000);

  it('shows Excel buttons for editable OPEN gradebook and hides "Nhập từ Excel" with explanation when LOCKED', async () => {
    vi.mocked(useAuth).mockReturnValue(makeAuthValue(sampleTeacher));

    const getBookSpy = vi
      .spyOn(diemApi, 'getGradebook')
      .mockResolvedValueOnce({ data: buildMockGradebook({ status: 'OPEN' }), fromFixture: false })
      .mockResolvedValueOnce({
        data: buildMockGradebook({
          status: 'LOCKED',
          permissions: {
            canInitialize: false,
            canEditScores: false,
            canLock: false,
            canReopen: false,
            canPublish: false,
          },
        }),
        fromFixture: false,
      });

    const { unmount } = renderWithAntdAndQuery(
      <Tt22GradebookPanel classId={225} subjectId="TOAN" termId={5} />
    );

    expect(await screen.findByRole('button', { name: /Xuất Excel/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tải file mẫu/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Nhập từ Excel/ })).toBeInTheDocument();
    unmount();

    renderWithAntdAndQuery(<Tt22GradebookPanel classId={225} subjectId="TOAN" termId={5} />);
    expect(await screen.findByRole('button', { name: /Xuất Excel/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Nhập từ Excel/ })).toBeNull();
    expect(
      screen.getByText(/Sổ đã khóa — ẩn Nhập từ Excel \(điều chỉnh qua Yêu cầu sửa điểm\)/)
    ).toBeInTheDocument();
    expect(getBookSpy).toHaveBeenCalledTimes(2);
  }, 20000);
});
