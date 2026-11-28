import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App as AntdApp } from 'antd';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { authApi } from '@/api/auth';
import { apiClient } from '@/api/client';
import { useAuth } from '@/context/useAuth';
import * as excelTransfer from '@/features/diem/excelTransfer';
import { ApiError } from '@/types/api';
import type { Principal } from '@/types/auth';
import { computeSchoolFeeAccess } from './access';
import { SCHOOL_FEE_ENDPOINTS, schoolFeeApi } from './api';
import { FeeReceiptPrintModal } from './FeeReceiptPrintModal';
import {
  bghViewer,
  fixtureAcademicYears,
  fixtureCatalogItems,
  fixtureClasses,
  fixtureClassSummaries,
  fixtureInvoices,
  fixtureReceiptSample,
  fixtureStudentExemptions,
  fixtureStudents,
  fixtureVerifiedLinks,
  guardianVerifiedViewer,
  gvcn10A1Viewer,
  keToanViewer,
} from './fixtures';
import {
  calculateInvoiceAmounts,
  formatVnd,
  SIMULATION_DISCLAIMER_BANNER_TEXT,
} from './labels';
import { SchoolFeeRoutes } from './SchoolFeeRoutes';
import type { FeeReceiptDto } from './types';

vi.mock('@/context/useAuth', () => ({
  useAuth: vi.fn(),
}));

function mockViewer(viewer: Principal) {
  vi.mocked(useAuth).mockReturnValue({
    user: viewer,
    status: 'authenticated',
    isLoading: false,
    isAuthenticated: true,
    mustChangePassword: false,
    error: null,
    login: vi.fn(),
    logout: vi.fn(),
    refreshSession: vi.fn(),
    hasRole: (r) => viewer.grants.some((g) => g.roleId === r),
    hasAnyRole: (roles) => viewer.grants.some((g) => roles.includes(g.roleId)),
    hasPermission: (p) => viewer.permissions.includes(p),
    isAdmin: viewer.grants.some((g) => g.roleId === 'admin'),
    isStaff: viewer.grants.some((g) => !['student', 'guardian', 'guest'].includes(g.roleId)),
  });
}

function setupDefaultApiMocks() {
  vi.spyOn(authApi, 'getCsrf').mockResolvedValue({
    token: 'csrf-fee-token',
    headerName: 'X-XSRF-TOKEN',
  });

  vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
    if (path === '/academic-years') return fixtureAcademicYears;
    if (path === SCHOOL_FEE_ENDPOINTS.STATS) return { byClass: fixtureClassSummaries };
    if (path === SCHOOL_FEE_ENDPOINTS.CLASS_DEBT(101)) return fixtureClassSummaries[0];
    if (path === SCHOOL_FEE_ENDPOINTS.CATALOG) return fixtureCatalogItems;
    if (path === SCHOOL_FEE_ENDPOINTS.STUDENT_EXEMPTIONS) return fixtureStudentExemptions;
    if (path === '/guardians/my-links') return fixtureVerifiedLinks;
    if (path === SCHOOL_FEE_ENDPOINTS.MY_INVOICES) return { invoices: [fixtureInvoices[0]] };
    return [];
  });

  vi.spyOn(apiClient, 'getPaginated').mockImplementation(async (path: string) => {
    if (path === '/classes') {
      return {
        data: fixtureClasses,
        items: fixtureClasses,
        meta: { page: 1, size: 100, totalElements: fixtureClasses.length, totalPages: 1 },
      };
    }
    if (path === '/students') {
      return {
        data: fixtureStudents,
        items: fixtureStudents,
        meta: { page: 1, size: 200, totalElements: fixtureStudents.length, totalPages: 1 },
      };
    }
    if (path === SCHOOL_FEE_ENDPOINTS.INVOICES) {
      return {
        data: fixtureInvoices,
        items: fixtureInvoices,
        meta: { page: 1, size: 20, totalElements: fixtureInvoices.length, totalPages: 1 },
      };
    }
    return {
      data: [],
      items: [],
      meta: { page: 1, size: 20, totalElements: 0, totalPages: 0 },
    };
  });
}

function renderSchoolFeePage(initialPath = '/portal/khoan-thu') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <AntdApp>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[initialPath]}>
          <Routes>
            <Route path="/portal/khoan-thu/*" element={<SchoolFeeRoutes />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </AntdApp>
  );
}

describe('Khoản thu mô phỏng — SchoolFeePage (AGY-M9 Part B: KTHU-01..KTHU-05)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(authApi, 'getCsrf').mockResolvedValue({
      token: 'csrf-fee-token',
      headerName: 'X-XSRF-TOKEN',
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('1. Hiển thị cố định banner minh họa không thanh toán trực tuyến, định dạng VNĐ sạch và 0 mã thô tiếng Anh', async () => {
    expect(formatVnd(1250000)).toBe('1.250.000 ₫');

    mockViewer(keToanViewer);
    setupDefaultApiMocks();
    renderSchoolFeePage();

    const banner = await screen.findByTestId('school-fee-simulation-banner');
    expect(banner).toHaveTextContent(SIMULATION_DISCLAIMER_BANNER_TEXT);

    // Chuyển sang tab Phiếu báo thu để kiểm tra nhãn trạng thái & tiền tệ tiếng Việt
    fireEvent.click(await screen.findByRole('tab', { name: /Phiếu báo thu học sinh/i }));

    expect(await screen.findByText('Trần Minh Khang')).toBeInTheDocument();
    expect(screen.getAllByText('1.250.000 ₫').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Nộp một phần').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Đã hoàn thành').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Miễn 100%').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Chưa nộp').length).toBeGreaterThanOrEqual(1);

    const bodyText = document.body.textContent ?? '';
    expect(bodyText).not.toMatch(
      /\b(UNPAID|PARTIAL|PAID|EXEMPT_100|CASH|BANK_TRANSFER|COMPULSORY|COLLECTION_AGREED)\b/
    );
  }, 20000);

  it('2. Phân quyền chặt chẽ giữa Kế toán (toàn quyền), GVCN (chỉ xem lớp chủ nhiệm) và Phụ huynh VERIFIED (0 nút quản trị)', async () => {
    expect(computeSchoolFeeAccess(keToanViewer).canRecordPayment).toBe(true);
    expect(computeSchoolFeeAccess(bghViewer).canApproveExemptionPolicy).toBe(true);
    expect(computeSchoolFeeAccess(bghViewer).canRecordPayment).toBe(false);
    expect(computeSchoolFeeAccess(gvcn10A1Viewer).canRecordPayment).toBe(false);
    expect(computeSchoolFeeAccess(gvcn10A1Viewer).canExportDebtExcel).toBe(false);
    expect(computeSchoolFeeAccess(guardianVerifiedViewer).isPersonalLookupOnly).toBe(true);

    // 2A. GVCN chỉ xem tình hình lớp chủ nhiệm, không có nút Xuất Excel hay Ghi nhận đã thu
    mockViewer(gvcn10A1Viewer);
    setupDefaultApiMocks();
    renderSchoolFeePage();

    expect(
      await screen.findByText(/Tình hình hoàn thành khoản thu của lớp chủ nhiệm/i)
    ).toBeInTheDocument();
    expect(screen.queryByTestId('export-fee-debt-excel-btn')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('tab', { name: /Danh mục khoản thu & Miễn giảm/i })
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Phiếu báo thu học sinh/i }));
    expect(await screen.findByText('Trần Minh Khang')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Ghi nhận đã thu/i })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Phát hành phiếu báo thu/i })
    ).not.toBeInTheDocument();

    cleanup();

    // 2B. Phụ huynh chỉ xem con đã VERIFIED (HS26-0001), không lộ con PENDING, 0 nút quản trị
    mockViewer(guardianVerifiedViewer);
    setupDefaultApiMocks();
    renderSchoolFeePage();

    expect(await screen.findByTestId('guardian-invoice-card-501')).toBeInTheDocument();
    expect(screen.getByTestId('school-fee-simulation-banner')).toHaveTextContent(
      SIMULATION_DISCLAIMER_BANNER_TEXT
    );
    expect(screen.getByText(/Học sinh thuộc hộ cận nghèo \(Giảm 70%\)/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Xem & In biên lai/i })).toBeInTheDocument();
    expect(screen.queryByText(/Học sinh Chưa Xác Minh/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Ghi nhận đã thu/i })).not.toBeInTheDocument();
    expect(screen.queryByTestId('export-fee-debt-excel-btn')).not.toBeInTheDocument();
  }, 20000);

  it('3. Tính chuẩn định mức miễn/giảm và Kế toán ghi nhận đã nộp chuyển khoản đối soát thủ công', async () => {
    // Kiểm tra hàm tính toán miễn giảm Cận nghèo 70% & Hộ nghèo 100%
    const nearPoorCalc = calculateInvoiceAmounts(
      [
        {
          id: 1,
          catalogItemId: 1,
          feeCode: 'KTHU-HP-HK1',
          feeName: 'Học phí HK1',
          category: 'COMPULSORY',
          allowExemption: true,
          baseAmount: 900000,
        },
        {
          id: 2,
          catalogItemId: 2,
          feeCode: 'KTHU-BHYT-2026',
          feeName: 'BHYT học sinh',
          category: 'COMPULSORY',
          allowExemption: false,
          baseAmount: 680000,
        },
      ],
      70,
      0
    );
    expect(nearPoorCalc.totalBaseAmount).toBe(1580000);
    expect(nearPoorCalc.totalExemptionAmount).toBe(630000);
    expect(nearPoorCalc.netPayableAmount).toBe(950000);
    expect(nearPoorCalc.status).toBe('UNPAID');

    const fullExemptCalc = calculateInvoiceAmounts(
      [
        {
          id: 1,
          catalogItemId: 1,
          feeCode: 'KTHU-HP-HK1',
          feeName: 'Học phí HK1',
          category: 'COMPULSORY',
          allowExemption: true,
          baseAmount: 900000,
        },
      ],
      100,
      0
    );
    expect(fullExemptCalc.netPayableAmount).toBe(0);
    expect(fullExemptCalc.status).toBe('EXEMPT_100');

    // Kiểm tra luồng Kế toán ghi nhận đã thu trên giao diện
    mockViewer(keToanViewer);
    setupDefaultApiMocks();

    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      invoice: {
        ...fixtureInvoices[0],
        version: 2,
        paidAmount: 1040000,
        remainingAmount: 0,
        status: 'PAID',
        lastPaymentMethod: 'BANK_TRANSFER',
      },
      receipt: {
        ...fixtureReceiptSample,
        id: 9099,
        receiptNo: 'BL-PVH-2026-00999',
        invoiceId: 501,
        invoiceNo: 'PBT-2026-0501',
        studentName: 'Trần Minh Khang',
        studentCode: 'HS26-0001',
        paymentMethod: 'BANK_TRANSFER',
        referenceCode: 'FT2633299881',
        amountCollected: 910000,
      },
    });

    renderSchoolFeePage();
    fireEvent.click(await screen.findByRole('tab', { name: /Phiếu báo thu học sinh/i }));

    const collectBtns = await screen.findAllByRole('button', { name: /Ghi nhận đã thu/i });
    fireEvent.click(collectBtns[0]);

    expect(
      await screen.findByTestId('record-payment-accounting-notice')
    ).toHaveTextContent(/Chỉ ghi nhận sổ sách kế toán nội bộ/i);

    fireEvent.click(
      screen.getByRole('radio', { name: /Chuyển khoản ngân hàng \(đối soát thủ công\)/i })
    );
    fireEvent.change(screen.getByLabelText('Mã chứng từ đối soát ngân hàng'), {
      target: { value: 'FT2633299881' },
    });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận ghi sổ đã thu/i }));

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(SCHOOL_FEE_ENDPOINTS.RECORD_PAYMENT(501), {
        amountVnd: 910000,
        paymentMethod: 'BANK_TRANSFER_RECORDED',
        paymentNote: 'Người nộp: Phụ huynh em Trần Minh Khang · Chứng từ: FT2633299881',
        version: 1,
      });
    });
  }, 30000);

  it('4. Mở bản in biên lai HTML trên <iframe srcDoc> chống XSS tuyệt đối và có chữ Số liệu minh họa', async () => {
    const xssReceipt: FeeReceiptDto = {
      ...fixtureReceiptSample,
      receiptNo: 'BL-XSS-<script>alert(1)</script>',
      studentName: 'Nguyễn Văn A <script>window.__xss=1</script>',
      payerName: 'Trần B"><img src=x onerror="alert(2)">',
      notes: 'Ghi chú <svg onload=alert(3)>',
      items: [
        {
          feeCode: 'KTHU-HP',
          feeName: 'Học phí <b>HK1</b> <script>evil()</script>',
          category: 'COMPULSORY',
          amount: 1250000,
        },
      ],
    };

    render(
      <AntdApp>
        <FeeReceiptPrintModal open={true} receipt={xssReceipt} onClose={() => {}} />
      </AntdApp>
    );

    const iframe = (await screen.findByTestId(
      'fee-receipt-preview-iframe'
    )) as HTMLIFrameElement;
    expect(iframe).toBeInTheDocument();
    expect(iframe.getAttribute('sandbox')).toBe('allow-same-origin');

    const srcDoc = iframe.getAttribute('srcDoc') ?? '';
    expect(srcDoc).toContain('TRƯỜNG THPT PHAN VĂN HỚN');
    expect(srcDoc).toContain('BIÊN LAI THU TIỀN NỘI BỘ (SỐ LIỆU MINH HỌA)');
    expect(srcDoc).toContain(SIMULATION_DISCLAIMER_BANNER_TEXT);
    expect(srcDoc).toContain('1.250.000 ₫');
    expect(srcDoc).toContain('Một triệu hai trăm năm mươi nghìn đồng chẵn');

    // Khẳng định mọi payload độc hại đã bị escape 100%, không còn thẻ <script> hay thuộc tính sự kiện sống
    expect(srcDoc).toContain('&lt;script&gt;window.__xss=1&lt;/script&gt;');
    expect(srcDoc).toContain('&quot;&gt;&lt;img src=x onerror=&quot;alert(2)&quot;&gt;');
    expect(srcDoc).not.toContain('<script>');
    expect(srcDoc).not.toContain('<img src=x');
    expect(srcDoc).not.toContain('<svg onload=');
  }, 20000);

  it('5. Xuất Excel công nợ theo lớp và truyền tải trung thực lỗi máy chủ (0 fallback dữ liệu giả)', async () => {
    mockViewer(bghViewer);
    setupDefaultApiMocks();

    const excelSpy = vi
      .spyOn(excelTransfer, 'downloadExcelFile')
      .mockResolvedValue({ filename: 'cong-no-khoan-thu-3.xlsx', sizeBytes: 18432 });

    renderSchoolFeePage();

    expect(await screen.findByText('10A1')).toBeInTheDocument();
    const exportBtn = await screen.findByTestId('export-fee-debt-excel-btn');
    fireEvent.click(exportBtn);

    await waitFor(() => {
      expect(excelSpy).toHaveBeenCalledWith(
        SCHOOL_FEE_ENDPOINTS.EXPORT_DEBT_EXCEL,
        {
          academicYearId: 3,
          classId: undefined,
        },
        'cong-no-khoan-thu-3.xlsx'
      );
    });

    // Đảm bảo API không bao giờ bịa dữ liệu giả khi máy chủ báo lỗi 500/403
    vi.spyOn(apiClient, 'get').mockRejectedValueOnce(
      new ApiError(500, 'Không thể truy vấn bảng công nợ khoản thu.')
    );
    await expect(schoolFeeApi.listClassSummaries({ academicYearId: 3 })).rejects.toMatchObject({
      status: 500,
      message: 'Không thể truy vấn bảng công nợ khoản thu.',
    });
  }, 20000);
});
