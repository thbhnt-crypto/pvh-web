import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App as AntdApp } from 'antd';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ApiError } from '@/types/api';
import type { Principal } from '@/types/auth';
import { useAuth } from '@/context/useAuth';
import { computeAdmissionAccess } from './access';
import { ADMISSION_API_ENDPOINTS, PUBLIC_ADMISSION_API_ENDPOINTS, admissionApi } from './api';
import { AdmissionFinalizePanel } from './AdmissionFinalizePanel';
import { AdmissionManagementPage } from './AdmissionManagementPage';
import { AdmissionSourcePanel } from './AdmissionSourcePanel';
import { AutoClassPlacementPanel } from './AutoClassPlacementPanel';
import { EnrollmentChecklistPanel } from './EnrollmentChecklistPanel';
import { buildClassRosterPrintHtml, buildStudentCardsPrintHtml } from './labels';
import { PublicAdmissionLookupPage } from './PublicAdmissionLookupPage';
import { SubjectCombinationSurveyPanel } from './SubjectCombinationSurveyPanel';
import {
  completedCampaign2026,
  mockApplications,
  mockGiaoVuUser,
  mockGvcnUser,
  mockInvalidExcelPreviewDto,
  mockMyClasses,
  mockPlacementPlanDraft,
  mockPrincipalUser,
  mockPublicLookupValid,
  mockPublicNewsList,
  mockStudentUser,
  mockSyncLogs,
  mockXssApplication,
  simulationCampaign2027,
} from './fixtures';

vi.mock('@/context/useAuth', () => ({
  useAuth: vi.fn(),
}));

function mockUserAuth(user: Principal) {
  const roleSet = new Set(user.grants.map((g) => g.roleId));
  vi.mocked(useAuth).mockReturnValue({
    user,
    status: 'authenticated',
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
    isStaff: !roleSet.has('student') && !roleSet.has('guardian'),
  });
}

function renderUi(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <AntdApp>
        <MemoryRouter>{ui}</MemoryRouter>
      </AntdApp>
    </QueryClientProvider>
  );
}

const RAW_ENGLISH_ENUMS = [
  'TRUNG_TUYEN',
  'DA_NHAP_HOC',
  'KHONG_NHAP_HOC',
  'ADMISSION_MOCK_API',
];

function assertNoRawEnglishEnums(container: HTMLElement) {
  const visibleText = container.textContent ?? '';
  for (const rawEnum of RAW_ENGLISH_ENUMS) {
    expect(visibleText).not.toContain(rawEnum);
  }
}

describe('M10-A (`tuyen-sinh`) — Khớp 100% hợp đồng TUYENSINH-KETCHUYEN-API + 8 điều kiện duyệt', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    cleanup();
  });

  it('kiểm tra hằng đường dẫn REST khớp chính xác hợp đồng TUYENSINH-KETCHUYEN-API.md', () => {
    expect(ADMISSION_API_ENDPOINTS.campaigns).toBe('/admission/campaigns');
    expect(ADMISSION_API_ENDPOINTS.applications(2)).toBe('/admission/campaigns/2/applications');
    expect(ADMISSION_API_ENDPOINTS.syncSource(2)).toBe('/admission/campaigns/2/sync');
    expect(ADMISSION_API_ENDPOINTS.lookupNotifications(2)).toBe(
      '/admission/campaigns/2/lookup-notifications'
    );
    expect(ADMISSION_API_ENDPOINTS.applicationEnrollment(2, 9001)).toBe(
      '/admission/campaigns/2/applications/9001/enrollment'
    );
    expect(ADMISSION_API_ENDPOINTS.closeEnrollment(2)).toBe(
      '/admission/campaigns/2/close-enrollment'
    );
    expect(ADMISSION_API_ENDPOINTS.applicationChoices(2, 9001)).toBe(
      '/admission/campaigns/2/applications/9001/choices'
    );
    expect(ADMISSION_API_ENDPOINTS.applicationPlacementConstraints(2, 9001)).toBe(
      '/admission/campaigns/2/applications/9001/placement-constraints'
    );
    expect(ADMISSION_API_ENDPOINTS.placementPreview(2)).toBe(
      '/admission/campaigns/2/placement/preview'
    );
    expect(ADMISSION_API_ENDPOINTS.placementApprove(2)).toBe(
      '/admission/campaigns/2/placement/approve'
    );
    expect(ADMISSION_API_ENDPOINTS.completeCampaign(2)).toBe('/admission/campaigns/2/complete');
    expect(ADMISSION_API_ENDPOINTS.classesExport(2)).toBe('/admission/campaigns/2/classes/export');
    expect(ADMISSION_API_ENDPOINTS.myClasses).toBe('/admission/my-classes');
    expect(ADMISSION_API_ENDPOINTS.newsSync).toBe('/admission/news/sync');

    expect(PUBLIC_ADMISSION_API_ENDPOINTS.lookup).toBe('/public/admission/lookup');
    expect(PUBLIC_ADMISSION_API_ENDPOINTS.confirm).toBe('/public/admission/confirm');
    expect(PUBLIC_ADMISSION_API_ENDPOINTS.choices).toBe('/public/admission/choices');
    expect(PUBLIC_ADMISSION_API_ENDPOINTS.news).toBe('/public/admission/news');
  });

  it('kiểm tra ma trận phân quyền Giáo vụ / BGH / GVCN / Học sinh đúng chuẩn KH6 mục 3', () => {
    const giaoVuAccess = computeAdmissionAccess(mockGiaoVuUser);
    expect(giaoVuAccess.canViewModule).toBe(true);
    expect(giaoVuAccess.canManageCampaign).toBe(true);
    expect(giaoVuAccess.canEditPlacement).toBe(true);
    expect(giaoVuAccess.canApprovePlacement).toBe(false);

    const bghAccess = computeAdmissionAccess(mockPrincipalUser);
    expect(bghAccess.canViewModule).toBe(true);
    expect(bghAccess.canApprovePlacement).toBe(true);
    expect(bghAccess.canManageCampaign).toBe(false);

    const gvcnAccess = computeAdmissionAccess(mockGvcnUser);
    expect(gvcnAccess.canViewModule).toBe(true);
    expect(gvcnAccess.isHomeroomViewerOnly).toBe(true);
    expect(gvcnAccess.canEditPlacement).toBe(false);
    expect(gvcnAccess.canApprovePlacement).toBe(false);

    const studentAccess = computeAdmissionAccess(mockStudentUser);
    expect(studentAccess.canViewModule).toBe(false);
  });

  it('Bước 1 & Khung 6 bước: hiển thị đợt 2026 (168 HS), đợt mô phỏng 2027 (nút xóa) & ưu tiên statusLabel từ backend', async () => {
    mockUserAuth(mockStudentUser);
    const { unmount } = renderUi(<AdmissionManagementPage />);
    expect(
      screen.getByText(/Bạn không có quyền truy cập phân hệ Quản lý Tuyển sinh lớp 10/i)
    ).toBeInTheDocument();
    unmount();

    mockUserAuth(mockGiaoVuUser);
    vi.spyOn(admissionApi, 'listCampaigns').mockResolvedValue([
      { ...simulationCampaign2027, statusLabel: 'Đang tiếp nhận theo nhãn backend' },
      completedCampaign2026,
    ]);
    vi.spyOn(admissionApi, 'listApplications').mockResolvedValue(mockApplications);
    vi.spyOn(admissionApi, 'listSyncLogs').mockResolvedValue(mockSyncLogs);

    const { container } = renderUi(<AdmissionManagementPage />);
    await waitFor(() => {
      expect(screen.getByText(/Đang tiếp nhận theo nhãn backend/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Xóa đợt mô phỏng/i })).toBeInTheDocument();
    expect(screen.getAllByText(/168/).length).toBeGreaterThan(0);
    assertNoRawEnglishEnums(container);
  }, 25000);

  it('Bước 2 (TS-01 & TS-10): xem trước lỗi Excel từng dòng (chặn nút Xác nhận nhập), đồng bộ K2 /sync & xếp hàng đợi thông báo mã tra cứu', async () => {
    vi.spyOn(admissionApi, 'listSyncLogs').mockResolvedValue(mockSyncLogs);
    vi.spyOn(admissionApi, 'listApplications').mockResolvedValue(mockApplications);

    globalThis.fetch = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/auth/csrf')) {
        return {
          ok: true,
          status: 204,
          headers: new Headers(),
        };
      }
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ data: mockInvalidExcelPreviewDto }),
      };
    });

    const syncSpy = vi.spyOn(admissionApi, 'syncFromDepartmentApi').mockResolvedValue({
      inserted: 0,
      duplicates: 180,
    });
    const notifySpy = vi.spyOn(admissionApi, 'queueLookupNotifications').mockResolvedValue({
      queued: 180,
    });

    const { container } = renderUi(
      <AdmissionSourcePanel
        campaign={simulationCampaign2027}
        canImportOrSync={true}
        onCampaignChanged={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Nguyễn Hoàng Khôi')).toBeInTheDocument();
    });

    const importBtnText = await screen.findByText(/Nhập danh sách trúng tuyển từ Excel/i);
    fireEvent.click(importBtnText.closest('button') ?? importBtnText);
    const fileInput = await screen.findByLabelText('Chọn tệp Excel để nhập');
    const sampleFile = new File([new Uint8Array([80, 75, 3, 4])], 'ds-loi.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    fireEvent.change(fileInput, { target: { files: [sampleFile] } });

    await waitFor(
      () => {
        expect(
          screen.getByText(/Năm sinh 2018 không thuộc độ tuổi tuyển sinh lớp 10/i)
        ).toBeInTheDocument();
      },
      { timeout: 8000 }
    );
    const confirmBtn = screen
      .getAllByText(/Xác nhận nhập/i)
      .map((el) => el.closest('button'))
      .find((btn): btn is HTMLButtonElement => btn !== null);
    expect(confirmBtn).toBeDisabled();
    const closeBtn = screen
      .getAllByText('Đóng')
      .map((el) => el.closest('button'))
      .find((btn): btn is HTMLButtonElement => btn !== null);
    fireEvent.click(closeBtn!);

    fireEvent.click(screen.getByText('Chế độ 2: API Máy chủ Sở (K2)'));
    const syncBtnText = await screen.findByText(/Đồng bộ từ Máy chủ Sở/i);
    fireEvent.click(syncBtnText.closest('button') ?? syncBtnText);
    await waitFor(() => {
      expect(syncSpy).toHaveBeenCalledWith(simulationCampaign2027.id);
    });

    const notifyBtnText = screen.getByText(/Gửi thông báo mã tra cứu/i);
    fireEvent.click(notifyBtnText.closest('button') ?? notifyBtnText);
    await waitFor(() => {
      expect(notifySpy).toHaveBeenCalledWith(simulationCampaign2027.id);
    });
    expect(screen.getByText(/180 trùng/i)).toBeInTheDocument();
    assertNoRawEnglishEnums(container);
  }, 25000);

  it('Bước 3 (TS-03): chỉ chuyển DA_NHAP_HOC khi đủ 4/4 giấy tờ & bắt buộc ghi lý do khi chọn Không nhập học', async () => {
    vi.spyOn(admissionApi, 'listApplications').mockResolvedValue(mockApplications);
    const updateSpy = vi
      .spyOn(admissionApi, 'updateApplicationEnrollment')
      .mockResolvedValue({
        ...mockApplications[1],
        status: 'KHONG_NHAP_HOC',
        statusLabel: 'Không nhập học / Rút hồ sơ',
        reason: 'Gia đình chuyển nơi cư trú sang tỉnh khác',
      });

    const { container } = renderUi(
      <EnrollmentChecklistPanel
        campaign={simulationCampaign2027}
        canVerifyChecklist={true}
        onCampaignChanged={vi.fn()}
      />
    );

    const checkBtnTexts = await screen.findAllByText(/Kiểm hồ sơ/i, {}, { timeout: 8000 });
    fireEvent.click(checkBtnTexts[1].closest('button') ?? checkBtnTexts[1]);

    // Chưa đánh dấu đủ 4 giấy tờ nhưng chọn Đã nhập học -> chặn
    const saveBtnText1 = await screen.findByText(/Lưu kết quả tiếp nhận/i, {}, { timeout: 5000 });
    fireEvent.click(saveBtnText1.closest('button') ?? saveBtnText1);
    expect(
      await screen.findByText(/Đủ 4 loại giấy tờ bắt buộc mới được chuyển sang trạng thái Đã nhập học/i)
    ).toBeInTheDocument();
    expect(updateSpy).not.toHaveBeenCalled();

    // Chọn Không nhập học nhưng để trống lý do -> chặn
    fireEvent.click(screen.getByText(/Ghi nhận Không nhập học/i));
    fireEvent.click(saveBtnText1.closest('button') ?? saveBtnText1);
    expect(
      await screen.findByText(/Bắt buộc ghi rõ lý do không nhập học/i)
    ).toBeInTheDocument();

    // Điền lý do hợp lệ -> gửi API thành công
    fireEvent.change(screen.getByLabelText('Chi tiết lý do không nhập học'), {
      target: { value: 'Gia đình chuyển nơi cư trú sang tỉnh khác' },
    });
    fireEvent.click(saveBtnText1.closest('button') ?? saveBtnText1);

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        simulationCampaign2027.id,
        mockApplications[1].id,
        expect.objectContaining({
          status: 'KHONG_NHAP_HOC',
          reason: 'Gia đình chuyển nơi cư trú sang tỉnh khác',
        })
      );
    });
    assertNoRawEnglishEnums(container);
  }, 25000);

  it('Bước 4 & Bước 5 (Điều kiện duyệt #3): chặn duyệt khi lớp vượt 45 HS hoặc chênh > 2; cho phép BGH duyệt khi đạt chuẩn', async () => {
    vi.spyOn(admissionApi, 'listApplications').mockResolvedValue(mockApplications);
    const choicesSpy = vi
      .spyOn(admissionApi, 'updateApplicationChoices')
      .mockResolvedValue(mockApplications[0]);

    const { unmount: unmountSurvey } = renderUi(
      <SubjectCombinationSurveyPanel
        campaign={simulationCampaign2027}
        canManageSurvey={true}
        onCampaignChanged={vi.fn()}
      />
    );
    const editChoiceTexts = await screen.findAllByText(/Chọn hộ/i, {}, { timeout: 8000 });
    fireEvent.click(editChoiceTexts[0].closest('button') ?? editChoiceTexts[0]);
    const saveChoiceText = await screen.findByText(/Lưu nguyện vọng/i, {}, { timeout: 5000 });
    fireEvent.click(saveChoiceText.closest('button') ?? saveChoiceText);
    await waitFor(() => expect(choicesSpy).toHaveBeenCalledTimes(1));
    unmountSurvey();

    // Điều kiện #3: Lớp có 46 HS (> 45) -> hiển thị blockers & khóa nút Phê duyệt
    vi.spyOn(admissionApi, 'getPlacementPlan').mockResolvedValue({
      ...mockPlacementPlanDraft,
      classes: [
        { ...mockPlacementPlanDraft.classes[0], size: 46 },
        { ...mockPlacementPlanDraft.classes[1], size: 45 },
      ],
    });
    const { unmount: unmountBlocked } = renderUi(
      <AutoClassPlacementPanel
        campaign={simulationCampaign2027}
        canEditPlacement={false}
        canApprovePlacement={true}
        onCampaignChanged={vi.fn()}
      />
    );
    expect(
      await screen.findByText(/vượt trần 45 HS\/lớp/i, {}, { timeout: 8000 })
    ).toBeInTheDocument();
    const blockedApproveText = screen.getByText(/Phê duyệt & Công bố xếp lớp/i);
    expect(blockedApproveText.closest('button')).toBeDisabled();
    unmountBlocked();

    // Bản xếp lớp đạt chuẩn (<= 45 HS, chênh <= 2) -> BGH phê duyệt thành công
    vi.spyOn(admissionApi, 'getPlacementPlan').mockResolvedValue(mockPlacementPlanDraft);
    const approveSpy = vi.spyOn(admissionApi, 'approvePlacement').mockResolvedValue({
      ...mockPlacementPlanDraft,
      status: 'APPROVED',
      statusLabel: 'Ban Giám hiệu đã phê duyệt công bố',
    });

    const { container: bghContainer } = renderUi(
      <AutoClassPlacementPanel
        campaign={simulationCampaign2027}
        canEditPlacement={false}
        canApprovePlacement={true}
        onCampaignChanged={vi.fn()}
      />
    );
    const approveBtnText = await screen.findByText(
      /Phê duyệt & Công bố xếp lớp/i,
      {},
      { timeout: 8000 }
    );
    fireEvent.click(approveBtnText.closest('button') ?? approveBtnText);
    const confirmApproveText = await screen.findByText('Xác nhận Phê duyệt', {}, { timeout: 5000 });
    fireEvent.click(confirmApproveText.closest('button') ?? confirmApproveText);
    await waitFor(() =>
      expect(approveSpy).toHaveBeenCalledWith(simulationCampaign2027.id, { version: 1 })
    );
    assertNoRawEnglishEnums(bghContainer);
  }, 25000);

  it('Bước 6 (Điều kiện #4 & TS-07, TS-08): không lộ mật khẩu dạng rõ; thẻ HS chỉ có mã HS + họ tên + lớp; GVCN gọi /my-classes', async () => {
    const appMap = new Map([[mockXssApplication.id, mockXssApplication]]);
    const rosterHtml = buildClassRosterPrintHtml(
      [
        {
          className: '10A1',
          combinationCode: 'TH1-KHTN',
          combinationName: 'KHTN',
          teacherName: 'Trần Quốc Bảo',
          size: 1,
          maleCount: 1,
          femaleCount: 0,
          averageScore: 24.75,
          applicationIds: [mockXssApplication.id],
        },
      ],
      appMap,
      'Đợt 2026 <script>evil()</script>',
      2026
    );
    expect(rosterHtml).not.toContain('<script>');
    expect(rosterHtml).not.toContain('password');
    expect(rosterHtml).toContain('&lt;script&gt;window.__xss=1&lt;/script&gt;');

    const cardsHtml = buildStudentCardsPrintHtml(
      [
        {
          className: '10A1',
          combinationCode: 'TH1-KHTN',
          size: 1,
          maleCount: 1,
          femaleCount: 0,
          averageScore: 24.75,
          applicationIds: [mockXssApplication.id],
        },
      ],
      appMap,
      'Đợt 2026'
    );
    expect(cardsHtml).toContain('HS20260001');
    expect(cardsHtml).toContain('10A1');
    expect(cardsHtml).not.toContain('mật khẩu');
    expect(cardsHtml).not.toContain('24,75');
    expect(cardsHtml).not.toContain('12/05/2011');

    // GVCN xem /admission/my-classes
    vi.spyOn(admissionApi, 'getMyClasses').mockResolvedValue(mockMyClasses);
    const { unmount: unmountGvcn } = renderUi(
      <AdmissionFinalizePanel
        campaign={completedCampaign2026}
        canFinalizeAdmission={false}
        canPrintAndExportRoster={true}
        isHomeroomViewerOnly={true}
        onCampaignChanged={vi.fn()}
      />
    );
    expect(await screen.findByText('Phạm Gia Huy')).toBeInTheDocument();
    expect(screen.getByText('HS20260001')).toBeInTheDocument();
    unmountGvcn();

    // Giáo vụ xem trước bản in A4 & thẻ HS
    vi.spyOn(admissionApi, 'getPlacementPlan').mockResolvedValue({
      ...mockPlacementPlanDraft,
      status: 'COMPLETED',
      classes: [{ ...mockPlacementPlanDraft.classes[0], applicationIds: [mockXssApplication.id] }],
    });
    vi.spyOn(admissionApi, 'listApplications').mockResolvedValue([mockXssApplication]);

    renderUi(
      <AdmissionFinalizePanel
        campaign={completedCampaign2026}
        canFinalizeAdmission={true}
        canPrintAndExportRoster={true}
        isHomeroomViewerOnly={false}
        onCampaignChanged={vi.fn()}
      />
    );

    const previewBtn = await screen.findByRole('button', {
      name: /Xem trước & In danh sách lớp \(A4\)/i,
    });
    fireEvent.click(previewBtn);

    const iframe = (await screen.findByTitle(
      'Xem trước bản in danh sách lớp 10 chuẩn A4'
    )) as HTMLIFrameElement;
    expect(iframe.getAttribute('srcdoc')).toContain('&lt;script&gt;');
    expect(iframe.getAttribute('srcdoc')).not.toContain('<script>window.__xss=1</script>');
  }, 25000);

  it('Cổng tra cứu công khai (Điều kiện #2 & TS-02): không đưa mã lên URL, không lộ họ tên/SBD, tách confirm và choices', async () => {
    const lookupSpy = vi
      .spyOn(admissionApi, 'lookupPublicByCode')
      .mockRejectedValueOnce(new ApiError(404, 'Mã tra cứu không tồn tại trong hệ thống.'))
      .mockResolvedValueOnce(mockPublicLookupValid);

    const confirmSpy = vi.spyOn(admissionApi, 'confirmPublicAdmission').mockResolvedValue({
      ...mockPublicLookupValid,
      confirmed: true,
      canConfirm: false,
      confirmedAt: '2027-07-06T08:00:00+07:00',
    });

    const choicesSpy = vi.spyOn(admissionApi, 'submitPublicChoices').mockResolvedValue({
      ...mockPublicLookupValid,
      confirmed: true,
      canConfirm: false,
      firstChoice: 'TH1-KHTN',
      secondChoice: 'TH3-KHXH',
    });

    const { container } = renderUi(<PublicAdmissionLookupPage />);

    // 1. Nhập sai mã -> báo lỗi
    fireEvent.change(screen.getByLabelText('Mã tra cứu xác nhận nhập học'), {
      target: { value: 'SAI-MA-9999' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Tra cứu hồ sơ/i }));
    expect(await screen.findByText(/Mã tra cứu không tồn tại trong hệ thống/i)).toBeInTheDocument();

    // 2. Nhập đúng mã (>= 10 ký tự) -> POST body, KHÔNG đưa vào URL
    fireEvent.change(screen.getByLabelText('Mã tra cứu xác nhận nhập học'), {
      target: { value: 'PVH-2027-9X7K2M' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Tra cứu hồ sơ/i }));

    expect(await screen.findByText(/Trạng thái hồ sơ theo Mã tra cứu/i)).toBeInTheDocument();
    expect(window.location.search).toBe('');
    expect(container.textContent).not.toContain('79010002');

    // 3. Xác nhận ý định nhập học & lưu nguyện vọng tổ hợp
    fireEvent.click(screen.getByRole('button', { name: /Xác nhận ý định nhập học/i }));
    await waitFor(() => expect(confirmSpy).toHaveBeenCalledWith('PVH-2027-9X7K2M'));

    fireEvent.click(screen.getByRole('button', { name: /Lưu nguyện vọng tổ hợp/i }));
    await waitFor(() =>
      expect(choicesSpy).toHaveBeenCalledWith({
        lookupCode: 'PVH-2027-9X7K2M',
        firstChoice: 'TH1-KHTN',
        secondChoice: 'TH3-KHXH',
        specializationCode: null,
      })
    );
    expect(lookupSpy).toHaveBeenCalledTimes(2);
    assertNoRawEnglishEnums(container);
  }, 25000);

  it('Widget K1 trang chủ công khai (TS-09): gọi /api/v1/public/admission/news, hiện nguồn/thời điểm & dùng bản lưu khi mất mạng', async () => {
    const widgetScriptPath = path.resolve(
      process.cwd(),
      '../phan-van-hon-local/web-chinh/public/k1-public-widget.js'
    );
    const scriptSource = fs.readFileSync(widgetScriptPath, 'utf8');

    const win = window as unknown as Record<string, unknown>;
    win.__PVH_DISABLE_K1_AUTOBOOT__ = true;
    new Function(scriptSource)();

    const widget = win.PvhK1AdmissionsWidget as {
      DEFAULT_API_URL: string;
      mount: (opts: { container: HTMLElement; apiUrl?: string }) => Promise<{ source: string }>;
    };
    expect(widget.DEFAULT_API_URL).toBe('/api/v1/public/admission/news');

    const hostDiv = document.createElement('section');
    document.body.appendChild(hostDiv);

    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ data: mockPublicNewsList }),
    });

    const liveRes = await widget.mount({ container: hostDiv });
    expect(liveRes.source).toBe('network');
    expect(hostDiv.textContent).toContain('Tuyển sinh lớp 10');
    expect(hostDiv.textContent).toContain('185 học sinh');
    expect(hostDiv.textContent).toContain('Sở GD&ĐT TP.HCM');

    globalThis.fetch = vi.fn().mockRejectedValueOnce(new Error('Network offline'));
    const offlineContainer = document.createElement('section');
    document.body.appendChild(offlineContainer);

    const cachedRes = await widget.mount({ container: offlineContainer });
    expect(cachedRes.source).toBe('cache');
    expect(offlineContainer.textContent).toContain('Đang hiển thị bản lưu gần nhất (ngoại tuyến)');
    expect(offlineContainer.textContent).toContain('19,75');

    document.body.removeChild(hostDiv);
    document.body.removeChild(offlineContainer);
  });
});
