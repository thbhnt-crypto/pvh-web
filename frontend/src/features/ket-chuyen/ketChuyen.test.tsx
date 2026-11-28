import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App as AntdApp } from 'antd';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { apiClient } from '@/api/client';
import type { Principal } from '@/types/auth';
import { useAuth } from '@/context/useAuth';
import { YEAR_ROLLOVER_ENDPOINTS } from './api';
import {
  createFixtureConfirmedRun,
  createFixtureUndoneRun,
  FIXTURE_HISTORY_SEED,
  FIXTURE_PREVIEW_BLOCKED_GRADEBOOKS,
  FIXTURE_PREVIEW_READY,
  FIXTURE_ROLLOVER_YEARS,
  FIXTURE_VIEWER_GIAO_VU,
  FIXTURE_VIEWER_GVBM,
  FIXTURE_VIEWER_PRINCIPAL,
  FIXTURE_VIEWER_STUDENT,
  FIXTURE_VIEWER_TECHNICAL_ADMIN,
} from './fixtures';
import { YearRolloverRoutes } from './YearRolloverRoutes';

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
    isStaff: !viewer.grants.some((g) => g.roleId === 'student' || g.roleId === 'guardian'),
  });
}

function renderRolloverPage(initialPath = '/portal/ket-chuyen') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <AntdApp>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[initialPath]}>
          <Routes>
            <Route path="/portal/ket-chuyen/*" element={<YearRolloverRoutes />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </AntdApp>
  );
}

const RAW_ENUM_REGEX =
  /\b(CONFIRMED|UNDONE|PROMOTED|RETAINED|GRADUATED|DRY_RUN|ROLLED_BACK|OPEN_GRADEBOOKS|UNFINALIZED_SUMMARY|GRADEBOOKS_LOCKED|YEAR_SUMMARY_FINALIZED|TRANSCRIPTS_SIGNED)\b/;

describe('YearRolloverPage — Phân hệ Kết chuyển năm học mới (M10-B: KC-01..KC-05)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('KC-01: chỉ cho phép BGH & Giáo vụ truy cập; chặn lịch sự GVBM, Học sinh và Admin kỹ thuật; chỉ BGH được xác nhận & hoàn tác', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === YEAR_ROLLOVER_ENDPOINTS.ACADEMIC_YEARS) return FIXTURE_ROLLOVER_YEARS;
      if (path === YEAR_ROLLOVER_ENDPOINTS.RUNS) return FIXTURE_HISTORY_SEED;
      return [];
    });
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue(FIXTURE_PREVIEW_READY);

    for (const blockedViewer of [
      FIXTURE_VIEWER_GVBM,
      FIXTURE_VIEWER_STUDENT,
      FIXTURE_VIEWER_TECHNICAL_ADMIN,
    ]) {
      mockViewer(blockedViewer);
      const { unmount } = renderRolloverPage();
      expect(
        screen.getByText(/403 — Không có quyền truy cập phân hệ Kết chuyển năm học/i)
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: /Chạy thử \(Không ghi dữ liệu thật\)/i })
      ).not.toBeInTheDocument();
      unmount();
    }

    expect(getSpy).not.toHaveBeenCalled();
    expect(postSpy).not.toHaveBeenCalled();

    // Giáo vụ mở trang hợp lệ, xem trước được nhưng không được bấm Xác nhận chính thức
    mockViewer(FIXTURE_VIEWER_GIAO_VU);
    renderRolloverPage();
    expect(
      await screen.findByText(
        /Bước 1 — Kiểm tra điều kiện tiên quyết cuối năm học/i,
        {},
        { timeout: 5000 }
      )
    ).toBeInTheDocument();
    expect(screen.getByText(/Thẩm quyền: Cán bộ Giáo vụ/i)).toBeInTheDocument();

    const dryRunBtn = await screen.findByRole(
      'button',
      { name: /Chạy thử \(Không ghi dữ liệu thật\)/i },
      { timeout: 5000 }
    );
    await waitFor(() => expect(dryRunBtn).toBeEnabled(), { timeout: 5000 });
    fireEvent.click(dryRunBtn);

    expect(
      await screen.findByText(
        /Chỉ Ban Giám hiệu có quyền xác nhận kết chuyển chính thức/i,
        {},
        { timeout: 5000 }
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText('Xác nhận kết chuyển chính thức').closest('button')
    ).toBeDisabled();
  }, 15000);

  it('KC-02: hiển thị blockers tiếng Việt từ POST /rollover/preview và khóa cứng nút Xác nhận kết chuyển chính thức', async () => {
    mockViewer(FIXTURE_VIEWER_PRINCIPAL);

    vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === YEAR_ROLLOVER_ENDPOINTS.ACADEMIC_YEARS) return FIXTURE_ROLLOVER_YEARS;
      if (path === YEAR_ROLLOVER_ENDPOINTS.RUNS) return FIXTURE_HISTORY_SEED;
      return [];
    });
    vi.spyOn(apiClient, 'post').mockResolvedValue(FIXTURE_PREVIEW_BLOCKED_GRADEBOOKS);

    renderRolloverPage();

    expect(
      await screen.findByText(
        /Còn 4 sổ điểm bộ môn năm học 2026–2027 chưa khóa/i,
        {},
        { timeout: 5000 }
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Còn 2 lớp chưa chốt tổng kết học lực và rèn luyện cuối năm/i)
    ).toBeInTheDocument();
    expect(screen.getByText('Chưa đạt (2 hạng mục chặn)')).toBeInTheDocument();

    // Bấm Chạy thử xem trước vẫn xem được sĩ số nhưng nút Xác nhận chính thức bị khóa
    fireEvent.click(
      screen.getByText('Chạy thử (Không ghi dữ liệu thật)').closest('button')!
    );

    expect(
      await screen.findByText(
        /Đang bị chặn: Vui lòng hoàn tất tất cả hạng mục điều kiện ở Bước 1/i,
        {},
        { timeout: 5000 }
      )
    ).toBeInTheDocument();
    const officialConfirmBtn = screen
      .getByText('Xác nhận kết chuyển chính thức')
      .closest('button')!;
    expect(officialConfirmBtn).toBeDisabled();
    expect(document.body.textContent ?? '').not.toMatch(RAW_ENUM_REGEX);
  }, 15000);

  it('KC-03: chạy thử xem trước POST /rollover/preview gửi đúng payload kèm 2 học kỳ và hiển thị counts + classes (0 mã thô)', async () => {
    mockViewer(FIXTURE_VIEWER_GIAO_VU);

    vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === YEAR_ROLLOVER_ENDPOINTS.ACADEMIC_YEARS) return FIXTURE_ROLLOVER_YEARS;
      if (path === YEAR_ROLLOVER_ENDPOINTS.RUNS) return FIXTURE_HISTORY_SEED;
      return [];
    });

    const postSpy = vi
      .spyOn(apiClient, 'post')
      .mockResolvedValue(FIXTURE_PREVIEW_READY);

    renderRolloverPage();

    const dryRunBtn = await screen.findByRole(
      'button',
      { name: /Chạy thử \(Không ghi dữ liệu thật\)/i },
      { timeout: 5000 }
    );
    await waitFor(() => expect(dryRunBtn).toBeEnabled(), { timeout: 5000 });
    fireEvent.click(dryRunBtn);

    await waitFor(
      () => {
        expect(postSpy).toHaveBeenCalledWith(YEAR_ROLLOVER_ENDPOINTS.PREVIEW, {
          sourceYearId: 3,
          targetYearName: '2027–2028',
          startDate: '2027-09-01',
          endDate: '2028-05-31',
          terms: [
            { name: 'Học kỳ 1', startDate: '2027-09-01', endDate: '2028-01-15' },
            { name: 'Học kỳ 2', startDate: '2028-01-16', endDate: '2028-05-31' },
          ],
        });
      },
      { timeout: 5000 }
    );

    expect(
      await screen.findByText(
        /Bản xem trước chạy thử: 2026–2027 → 2027–2028 \(Không ghi dữ liệu thật\)/i,
        {},
        { timeout: 5000 }
      )
    ).toBeInTheDocument();

    expect(screen.getByText('329 HS')).toBeInTheDocument();
    expect(screen.getByText('9 HS')).toBeInTheDocument();
    expect(screen.getByText('166 HS')).toBeInTheDocument();
    expect(screen.getByText('96')).toBeInTheDocument();
    expect(screen.getByText('11A1')).toBeInTheDocument();
    expect(screen.getByText('12A1')).toBeInTheDocument();
    expect(screen.getAllByText('42 HS').length).toBeGreaterThanOrEqual(2);

    expect(document.body.textContent ?? '').not.toMatch(RAW_ENUM_REGEX);
  }, 20000);

  it('KC-04: BGH xác nhận 2 lớp gọi POST /rollover/confirm kèm previewToken và cập nhật nhật ký lịch sử', async () => {
    mockViewer(FIXTURE_VIEWER_PRINCIPAL);

    let historyData = [...FIXTURE_HISTORY_SEED];
    vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === YEAR_ROLLOVER_ENDPOINTS.ACADEMIC_YEARS) return FIXTURE_ROLLOVER_YEARS;
      if (path === YEAR_ROLLOVER_ENDPOINTS.RUNS) return historyData;
      return [];
    });

    const postSpy = vi
      .spyOn(apiClient, 'post')
      .mockImplementation(async (path: string) => {
        if (path === YEAR_ROLLOVER_ENDPOINTS.PREVIEW) {
          return FIXTURE_PREVIEW_READY;
        }
        if (path === YEAR_ROLLOVER_ENDPOINTS.CONFIRM) {
          const created = createFixtureConfirmedRun();
          historyData = [created, ...historyData];
          return created;
        }
        return {};
      });

    renderRolloverPage();

    expect(
      await screen.findByText(
        /Năm học 2026–2027 đã hoàn tất đầy đủ điều kiện tiên quyết/i,
        {},
        { timeout: 5000 }
      )
    ).toBeInTheDocument();

    const dryRunBtn = screen
      .getByText('Chạy thử (Không ghi dữ liệu thật)')
      .closest('button')!;
    expect(dryRunBtn).toBeEnabled();
    fireEvent.click(dryRunBtn);

    expect(
      await screen.findByText(
        /Bản xem trước chạy thử: 2026–2027 → 2027–2028 \(Không ghi dữ liệu thật\)/i,
        {},
        { timeout: 5000 }
      )
    ).toBeInTheDocument();

    const openConfirmBtn = screen
      .getByText('Xác nhận kết chuyển chính thức')
      .closest('button')!;
    expect(openConfirmBtn).toBeEnabled();
    fireEvent.click(openConfirmBtn);

    expect(
      await screen.findByText(
        /Bước 3 — Xác nhận 2 lớp kết chuyển năm học chính thức/i,
        {},
        { timeout: 5000 }
      )
    ).toBeInTheDocument();

    const executeBtn = screen
      .getByText('Thực hiện kết chuyển chính thức')
      .closest('button')!;
    expect(executeBtn).toBeDisabled();

    fireEvent.click(
      screen.getByText(/Tôi đã kiểm tra kỹ bảng chạy thử sĩ số từng lớp/i)
    );
    fireEvent.click(
      screen.getByText(/Tôi đồng ý đóng năm học 2026–2027 sang chế độ chỉ đọc/i)
    );

    const phraseInput = screen.getByLabelText('Nhập lại năm học đích để xác nhận');
    fireEvent.change(phraseInput, { target: { value: '2028-2029' } });
    expect(executeBtn).toBeDisabled();

    fireEvent.change(phraseInput, { target: { value: '2027-2028' } });
    expect(executeBtn).toBeEnabled();

    fireEvent.click(executeBtn);

    await waitFor(() => {
      expect(postSpy).toHaveBeenCalledWith(YEAR_ROLLOVER_ENDPOINTS.CONFIRM, {
        sourceYearId: 3,
        targetYearName: '2027–2028',
        startDate: '2027-09-01',
        endDate: '2028-05-31',
        terms: [
          { name: 'Học kỳ 1', startDate: '2027-09-01', endDate: '2028-01-15' },
          { name: 'Học kỳ 2', startDate: '2028-01-16', endDate: '2028-05-31' },
        ],
        previewToken: 'pv-2027-2028-chk01',
      });
    });

    expect(
      await screen.findByText('Hoàn tác kết chuyển trong ngày', {}, { timeout: 5000 })
    ).toBeInTheDocument();
  }, 25000);

  it('KC-05: hiển thị nhật ký 2024–2025 → 2025–2026 → 2026–2027 (statusLabel tiếng Việt), xem chi tiết GET /runs/{id} và hoàn tác POST /runs/{id}/undo', async () => {
    mockViewer(FIXTURE_VIEWER_PRINCIPAL);

    const activeSameDayRun = createFixtureConfirmedRun();
    let historyData = [activeSameDayRun, ...FIXTURE_HISTORY_SEED];

    const getSpy = vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === YEAR_ROLLOVER_ENDPOINTS.ACADEMIC_YEARS) return FIXTURE_ROLLOVER_YEARS;
      if (path === YEAR_ROLLOVER_ENDPOINTS.RUNS) return historyData;
      if (path === YEAR_ROLLOVER_ENDPOINTS.runById(2)) return FIXTURE_HISTORY_SEED[0];
      return [];
    });

    const postSpy = vi
      .spyOn(apiClient, 'post')
      .mockImplementation(async (path: string, body?: unknown) => {
        if (path === YEAR_ROLLOVER_ENDPOINTS.PREVIEW) {
          return FIXTURE_PREVIEW_READY;
        }
        if (path === YEAR_ROLLOVER_ENDPOINTS.undoById(activeSameDayRun.id)) {
          const reason = (body as { reason: string }).reason;
          const undone = createFixtureUndoneRun(activeSameDayRun, reason);
          historyData = [undone, ...FIXTURE_HISTORY_SEED];
          return undone;
        }
        return {};
      });

    renderRolloverPage();

    expect(
      await screen.findByText('2024–2025 → 2025–2026', {}, { timeout: 5000 })
    ).toBeInTheDocument();
    expect(screen.getByText('2025–2026 → 2026–2027')).toBeInTheDocument();
    expect(screen.getAllByText('2026–2027 → 2027–2028').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Đã xác nhận kết chuyển').length).toBeGreaterThanOrEqual(2);

    // Mở chi tiết GET /rollover/runs/{id}
    const detailBtns = screen
      .getAllByText('Chi tiết')
      .map((el) => el.closest('button'))
      .filter((btn): btn is HTMLButtonElement => btn !== null);
    fireEvent.click(detailBtns[1]);
    await waitFor(() => {
      expect(getSpy).toHaveBeenCalledWith(YEAR_ROLLOVER_ENDPOINTS.runById(2));
    });
    expect(
      await screen.findByText('Chi tiết phiên kết chuyển năm học', {}, { timeout: 5000 })
    ).toBeInTheDocument();
    const closeDetailBtn = screen
      .getAllByText('Đóng')
      .map((el) => el.closest('button'))
      .find((btn): btn is HTMLButtonElement => btn !== null);
    fireEvent.click(closeDetailBtn!);

    // Chỉ có đúng 01 nút Hoàn tác kết chuyển trong ngày
    const rollbackBtns = screen
      .getAllByText('Hoàn tác kết chuyển trong ngày')
      .map((el) => el.closest('button'))
      .filter((btn): btn is HTMLButtonElement => btn !== null);
    expect(rollbackBtns).toHaveLength(1);
    fireEvent.click(rollbackBtns[0]);

    expect(
      await screen.findByText(
        'Xác nhận hoàn tác kết chuyển trong ngày',
        {},
        { timeout: 5000 }
      )
    ).toBeInTheDocument();

    const confirmRollbackBtn = screen
      .getAllByText('Xác nhận hoàn tác')
      .map((el) => el.closest('button'))
      .find((btn): btn is HTMLButtonElement => btn !== null)!;
    fireEvent.click(confirmRollbackBtn);
    expect(
      await screen.findByText(/Vui lòng nhập lý do hoàn tác cụ thể/i, {}, { timeout: 5000 })
    ).toBeInTheDocument();
    expect(postSpy).not.toHaveBeenCalledWith(
      YEAR_ROLLOVER_ENDPOINTS.undoById(activeSameDayRun.id),
      expect.anything()
    );

    const reasonBox = screen.getByLabelText('Lý do hoàn tác kết chuyển');
    fireEvent.change(reasonBox, {
      target: { value: 'Cập nhật bổ sung kết quả phúc khảo lớp 11A2 trước khi chốt năm mới' },
    });
    fireEvent.click(confirmRollbackBtn);

    await waitFor(
      () => {
        expect(postSpy).toHaveBeenCalledWith(YEAR_ROLLOVER_ENDPOINTS.undoById(3), {
          reason: 'Cập nhật bổ sung kết quả phúc khảo lớp 11A2 trước khi chốt năm mới',
        });
      },
      { timeout: 5000 }
    );

    expect(
      await screen.findByText('Đã hoàn tác trong ngày', {}, { timeout: 5000 })
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Lý do hoàn tác: Cập nhật bổ sung kết quả phúc khảo lớp 11A2/i)
    ).toBeInTheDocument();
    expect(document.body.textContent ?? '').not.toMatch(RAW_ENUM_REGEX);
  }, 30000);
});
