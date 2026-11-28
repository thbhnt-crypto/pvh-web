import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App as AntdApp } from 'antd';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { authApi } from '@/api/auth';
import { apiClient, type RequestOptions } from '@/api/client';
import { useAuth } from '@/context/useAuth';
import { ApiError, type PaginatedData } from '@/types/api';
import type { Principal } from '@/types/auth';
import { FACILITIES_ENDPOINTS, facilitiesApi } from './api';
import { FacilitiesRoutes } from './FacilitiesRoutes';
import {
  FIXTURE_ASSETS,
  FIXTURE_BOOKINGS,
  FIXTURE_INVENTORY_SESSION,
  FIXTURE_OVERVIEW,
  FIXTURE_PURE_ACCOUNTANT_PRINCIPAL,
  FIXTURE_ROOMS,
  FIXTURE_STUDENT_PRINCIPAL,
  FIXTURE_TEACHER_PRINCIPAL,
  FIXTURE_TICKETS,
  FIXTURE_VAN_PHONG_PRINCIPAL,
} from './fixtures';
import type { FacilityAssetDto, MaintenanceTicketDto } from './types';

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
    isAdmin: false,
    isStaff: viewer.grants.some((g) => g.roleId !== 'student' && g.roleId !== 'guardian'),
  });
}

function makePaginated<T>(items: T[]): PaginatedData<T> {
  return {
    data: items,
    items,
    meta: {
      page: 1,
      size: items.length || 12,
      totalElements: items.length,
      totalPages: items.length > 0 ? 1 : 0,
    },
  };
}

function renderFacilitiesApp(initialPath = '/portal/co-so-vat-chat') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <AntdApp>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[initialPath]}>
          <Routes>
            <Route path="/portal" element={<div>Bàn làm việc cổng nội bộ</div>} />
            <Route path="/portal/co-so-vat-chat/*" element={<FacilitiesRoutes />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </AntdApp>
  );
}

function setupDefaultGetMocks(options?: {
  assets?: FacilityAssetDto[];
  tickets?: MaintenanceTicketDto[];
}) {
  const assetPool = options?.assets ?? FIXTURE_ASSETS;
  const ticketPool = options?.tickets ?? FIXTURE_TICKETS;

  vi.spyOn(authApi, 'getCsrf').mockResolvedValue({
    token: 'csrf-csvc-token',
    headerName: 'X-XSRF-TOKEN',
  });

  const getSpy = vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
    if (path === FACILITIES_ENDPOINTS.OVERVIEW) return FIXTURE_OVERVIEW;
    if (path === FACILITIES_ENDPOINTS.ROOMS) return FIXTURE_ROOMS;
    if (path === FACILITIES_ENDPOINTS.BOOKINGS) return FIXTURE_BOOKINGS;
    if (path === FACILITIES_ENDPOINTS.TICKETS) return ticketPool;
    if (path === FACILITIES_ENDPOINTS.INVENTORIES) return [FIXTURE_INVENTORY_SESSION];
    if (path === FACILITIES_ENDPOINTS.INVENTORY_BY_ID(FIXTURE_INVENTORY_SESSION.id)) {
      return FIXTURE_INVENTORY_SESSION;
    }
    if (path === '/academic-years') {
      return [{ id: 3, name: '2026–2027', startDate: '2026-09-01', endDate: '2027-05-31', isCurrent: true }];
    }
    return [];
  });

  const getPaginatedSpy = vi
    .spyOn(apiClient, 'getPaginated')
    .mockImplementation(async <T,>(path: string, reqOpts?: RequestOptions) => {
      if (path === FACILITIES_ENDPOINTS.ASSETS) {
        let filtered = [...assetPool];
        const statusParam = reqOpts?.params?.conditionStatus;
        const roomParam = reqOpts?.params?.roomId;
        const qParam = reqOpts?.params?.search;
        if (typeof statusParam === 'string' && statusParam) {
          filtered = filtered.filter((a) => a.status === statusParam);
        }
        if (typeof roomParam === 'number') {
          filtered = filtered.filter((a) => a.roomId === roomParam);
        }
        if (typeof qParam === 'string' && qParam.trim()) {
          const kw = qParam.trim().toLowerCase();
          filtered = filtered.filter(
            (a) =>
              a.assetCode.toLowerCase().includes(kw) || a.name.toLowerCase().includes(kw)
          );
        }
        return makePaginated(filtered) as unknown as PaginatedData<T>;
      }
      if (path === '/classes') {
        return makePaginated([
          { id: 12, name: '12A1', gradeLevel: 12, academicYearId: 3 },
          { id: 13, name: '11A2', gradeLevel: 11, academicYearId: 3 },
        ]) as unknown as PaginatedData<T>;
      }
      return makePaginated([]) as unknown as PaginatedData<T>;
    });

  return { getSpy, getPaginatedSpy };
}

describe('Phân hệ Cơ sở vật chất & Thiết bị dạy học (M9-C: CSVC-01..CSVC-05)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('1. Phân quyền: Văn phòng thấy quản trị tài sản & kiểm kê; Giáo viên chỉ đặt phòng/báo hỏng; Học sinh & Kế toán thuần bị chặn lịch sự kèm nút về /portal', async () => {
    setupDefaultGetMocks();

    // 1A. Cán bộ Văn phòng / Thiết bị
    mockViewer(FIXTURE_VAN_PHONG_PRINCIPAL);
    const vpView = renderFacilitiesApp();
    expect(
      await screen.findByRole('button', { name: /Thêm thiết bị \/ tài sản/i })
    ).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Kiểm kê cuối năm/i })).toBeInTheDocument();
    vpView.unmount();

    // 1B. Giáo viên bộ môn / Tổ trưởng
    mockViewer(FIXTURE_TEACHER_PRINCIPAL);
    const gvView = renderFacilitiesApp();
    expect(await screen.findByText('TS-MC-001')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Thêm thiết bị \/ tài sản/i })).toBeNull();
    expect(screen.queryByRole('tab', { name: /Kiểm kê cuối năm/i })).toBeNull();
    expect(screen.getByRole('tab', { name: /Đặt phòng & Mượn thiết bị/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Báo hỏng & Sửa chữa/i })).toBeInTheDocument();
    gvView.unmount();

    // 1C. Học sinh bị chặn lịch sự bằng Alert warning tiếng Việt, không gọi API /facilities/*
    vi.restoreAllMocks();
    const forbiddenGetSpy = vi.spyOn(apiClient, 'get');
    mockViewer(FIXTURE_STUDENT_PRINCIPAL);
    const hsView = renderFacilitiesApp();
    const deniedAlert = await screen.findByTestId('facilities-access-denied');
    expect(deniedAlert).toHaveTextContent(
      /Bạn không có quyền truy cập phân hệ Cơ sở vật chất & Thiết bị dạy học/i
    );
    expect(forbiddenGetSpy).not.toHaveBeenCalled();

    fireEvent.click(within(deniedAlert).getByRole('button', { name: /Về trang tổng quan/i }));
    expect(await screen.findByText('Bàn làm việc cổng nội bộ')).toBeInTheDocument();
    hsView.unmount();

    // 1D. Kế toán thuần cũng bị chặn lịch sự
    mockViewer(FIXTURE_PURE_ACCOUNTANT_PRINCIPAL);
    renderFacilitiesApp();
    expect(await screen.findByTestId('facilities-access-denied')).toHaveTextContent(/Kế toán/i);
  }, 30000);

  it('2. Tra cứu & lọc thiết bị dạy học theo từ khóa và tình trạng, hiển thị 100% nhãn tiếng Việt, 0 mã thô (CSVC-01)', async () => {
    const { getPaginatedSpy } = setupDefaultGetMocks();
    mockViewer(FIXTURE_VAN_PHONG_PRINCIPAL);

    renderFacilitiesApp();

    expect(await screen.findByText('Máy chiếu gần Epson EB-L210SW')).toBeInTheDocument();
    expect(screen.getByText('Đang hoạt động tốt')).toBeInTheDocument();
    expect(screen.getByText('Cần bảo trì')).toBeInTheDocument();
    expect(screen.getByText('Đang sửa chữa')).toBeInTheDocument();
    expect(screen.getByText('Hỏng chờ thanh lý')).toBeInTheDocument();

    // Không có bất kỳ mã enum tiếng Anh thô nào lọt ra DOM
    const fullText = document.body.textContent ?? '';
    expect(fullText).not.toMatch(/\bGOOD\b|\bBROKEN\b|\bUNDER_REPAIR\b|\bMAINTENANCE_NEEDED\b/);

    // Lọc theo từ khóa mã thiết bị Vật lý
    const searchInput = screen.getByLabelText('Tìm kiếm mã hoặc tên thiết bị');
    fireEvent.change(searchInput, { target: { value: 'TS-LY-014' } });

    await waitFor(() => {
      expect(getPaginatedSpy).toHaveBeenCalledWith(
        FACILITIES_ENDPOINTS.ASSETS,
        expect.objectContaining({
          params: expect.objectContaining({ search: 'TS-LY-014' }),
        })
      );
    });
    expect(
      await screen.findByText(/Bộ thí nghiệm giao thoa sóng cơ/i)
    ).toBeInTheDocument();
    expect(screen.queryByText('Máy chiếu gần Epson EB-L210SW')).toBeNull();
  }, 15000);

  it('3. Đặt phòng chức năng bị trùng tiết Thời khóa biểu hiện cảnh báo tiếng Việt rõ ràng từ 409 FACILITY_BOOKING_CONFLICT (CSVC-02)', async () => {
    setupDefaultGetMocks();
    mockViewer(FIXTURE_TEACHER_PRINCIPAL);

    const postSpy = vi.spyOn(apiClient, 'post').mockImplementation(async (path: string) => {
      if (path === FACILITIES_ENDPOINTS.BOOKINGS) {
        throw new ApiError(
          409,
          'Phòng đã có lịch Thời khóa biểu chính thức lớp 11A2 (môn Tin học, tiết 2 buổi Sáng ngày 02/12/2026).'
        );
      }
      throw new Error(`Unexpected POST to ${path}`);
    });

    renderFacilitiesApp('/portal/co-so-vat-chat?tab=bookings');

    const openBookingBtn = await screen.findByText(/Đăng ký đặt phòng \/ mượn thiết bị/i);
    fireEvent.click(openBookingBtn.closest('button')!);

    const purposeBox = await screen.findByLabelText('Mục đích bài dạy');
    fireEvent.change(purposeBox, {
      target: { value: 'Thực hành lập trình Python lớp 12A1 trên phòng máy' },
    });

    fireEvent.click(screen.getByText(/Gửi đăng ký sử dụng/i).closest('button')!);

    const conflictAlert = await screen.findByTestId('booking-conflict-alert');
    expect(conflictAlert).toHaveTextContent(/Thời khóa biểu chính thức lớp 11A2/i);
    expect(conflictAlert).toHaveTextContent(/Tin học/);
    expect(conflictAlert.textContent ?? '').not.toMatch(
      /\bTIMETABLE_CONFLICT\b|\bFACILITY_BOOKING_CONFLICT\b|\bBOOKING_CONFLICT\b/
    );

    expect(postSpy).toHaveBeenCalledWith(
      FACILITIES_ENDPOINTS.BOOKINGS,
      expect.objectContaining({
        bookingDate: '2026-12-02',
        session: 'MORNING',
        startPeriod: 2,
      })
    );
  }, 15000);

  it('4. Hoàn tất quy trình 3 bước Báo hỏng → Giao xử lý (PUT) → Hoàn thành (PUT) kèm biên bản nghiệm thu (CSVC-03 & CSVC-04)', async () => {
    const liveTickets: MaintenanceTicketDto[] = [...FIXTURE_TICKETS];
    setupDefaultGetMocks({ tickets: liveTickets });

    vi.spyOn(apiClient, 'post').mockImplementation(async (path: string, body?: unknown) => {
      if (path === FACILITIES_ENDPOINTS.TICKETS) {
        const payload = body as { description: string; priority: 'URGENT' | 'HIGH' | 'NORMAL' };
        const created: MaintenanceTicketDto = {
          ...FIXTURE_TICKETS[0],
          id: 799,
          ticketCode: 'BH-2026-0042',
          issueDescription: payload.description,
          priority: payload.priority,
          status: 'REPORTED',
        };
        liveTickets.unshift(created);
        return created;
      }
      return {};
    });

    const putSpy = vi
      .spyOn(apiClient, 'put')
      .mockImplementation(async (path: string, body?: unknown) => {
        if (path === FACILITIES_ENDPOINTS.TICKET_ASSIGN(799)) {
          const payload = body as { assignedTo: number; note?: string };
          const idx = liveTickets.findIndex((t) => t.id === 799);
          liveTickets[idx] = {
            ...liveTickets[idx],
            status: 'ASSIGNED',
            assigneeId: payload.assignedTo,
            assigneeName: 'Nguyễn Văn Hùng — Kỹ thuật điện & CNTT',
            assignmentNote: payload.note ?? null,
            version: 2,
          };
          return liveTickets[idx];
        }
        if (path === FACILITIES_ENDPOINTS.TICKET_COMPLETE(799)) {
          const payload = body as { resolutionNote: string };
          const idx = liveTickets.findIndex((t) => t.id === 799);
          liveTickets[idx] = {
            ...liveTickets[idx],
            status: 'COMPLETED',
            completionNote: payload.resolutionNote,
            acceptanceRecord: payload.resolutionNote,
            assetStatusAfterRepair: 'GOOD',
            version: 3,
          };
          return liveTickets[idx];
        }
        return {};
      });

    // Bước 1: Giáo viên gửi phiếu báo hỏng mới
    mockViewer(FIXTURE_TEACHER_PRINCIPAL);
    const gvRender = renderFacilitiesApp('/portal/co-so-vat-chat?tab=maintenance');

    fireEvent.click((await screen.findByText(/Gửi phiếu báo hỏng/i)).closest('button')!);
    const descInput = await screen.findByLabelText('Mô tả sự cố báo hỏng');
    fireEvent.change(descInput, {
      target: { value: 'Máy chiếu phòng máy nhòe hình và tự ngắt sau 5 phút.' },
    });
    const modalSubmitBtn = screen
      .getAllByText(/Gửi phiếu báo hỏng/i)
      .map((el) => el.closest('button'))
      .filter(Boolean)
      .at(-1)!;
    fireEvent.click(modalSubmitBtn);

    expect(await screen.findByText('BH-2026-0042')).toBeInTheDocument();
    expect(screen.getAllByText('Mới báo hỏng').length).toBeGreaterThanOrEqual(1);
    gvRender.unmount();

    // Bước 2 & 3: Cán bộ Văn phòng giao kỹ thuật -> nghiệm thu hoàn thành
    mockViewer(FIXTURE_VAN_PHONG_PRINCIPAL);
    renderFacilitiesApp('/portal/co-so-vat-chat?tab=maintenance');

    const newTicketRow = (await screen.findByText('BH-2026-0042')).closest('tr')!;
    fireEvent.click(within(newTicketRow).getByText(/Giao xử lý/i).closest('button')!);

    const assigneeInput = await screen.findByLabelText('Người xử lý kỹ thuật');
    fireEvent.change(assigneeInput, {
      target: { value: 'Nguyễn Văn Hùng — Kỹ thuật điện & CNTT' },
    });
    fireEvent.click(screen.getByText(/Xác nhận giao xử lý/i).closest('button')!);

    await waitFor(() => {
      expect(putSpy).toHaveBeenCalledWith(
        FACILITIES_ENDPOINTS.TICKET_ASSIGN(799),
        expect.objectContaining({
          assignedTo: expect.any(Number),
        })
      );
    });
    expect(await screen.findByText('Đã giao kỹ thuật')).toBeInTheDocument();

    const assignedRow = screen.getByText('BH-2026-0042').closest('tr')!;
    fireEvent.click(within(assignedRow).getByText(/^Hoàn thành$/i).closest('button')!);

    const acceptanceInput = await screen.findByLabelText('Biên bản nghiệm thu sửa chữa');
    fireEvent.change(acceptanceInput, {
      target: {
        value: 'BB-NT-042: Đã vệ sinh quạt tản nhiệt và thay cáp HDMI, hình ảnh rõ nét.',
      },
    });
    fireEvent.click(
      screen.getByText(/Xác nhận hoàn thành & Nghiệm thu/i).closest('button')!
    );

    await waitFor(() => {
      expect(putSpy).toHaveBeenCalledWith(
        FACILITIES_ENDPOINTS.TICKET_COMPLETE(799),
        expect.objectContaining({
          resolutionNote: expect.stringContaining('BB-NT-042: Đã vệ sinh quạt tản nhiệt'),
        })
      );
    });

    await waitFor(() => {
      const completedRow = screen.getByText('BH-2026-0042').closest('tr')!;
      expect(within(completedRow).getByText(/BB-NT-042: Đã vệ sinh quạt tản nhiệt/i)).toBeInTheDocument();
      expect(within(completedRow).getByText('Đã hoàn thành')).toBeInTheDocument();
    });
  }, 20000);

  it('5. Kiểm kê tài sản cuối năm: đối chiếu Đủ / Thiếu / Hỏng phát sinh, chốt biên bản & không fallback dữ liệu giả khi API lỗi (CSVC-05)', async () => {
    let sessionState = { ...FIXTURE_INVENTORY_SESSION };
    setupDefaultGetMocks();

    vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === '/academic-years') {
        return [{ id: 3, name: '2026–2027', startDate: '2026-09-01', endDate: '2027-05-31', isCurrent: true }];
      }
      if (path === FACILITIES_ENDPOINTS.OVERVIEW) return FIXTURE_OVERVIEW;
      if (path === FACILITIES_ENDPOINTS.ROOMS) return FIXTURE_ROOMS;
      if (path === FACILITIES_ENDPOINTS.INVENTORIES) return [sessionState];
      if (path === FACILITIES_ENDPOINTS.INVENTORY_BY_ID(sessionState.id)) return sessionState;
      return [];
    });

    const putSpy = vi.spyOn(apiClient, 'put').mockImplementation(async () => {
      sessionState = {
        ...sessionState,
        version: sessionState.version + 1,
      };
      return sessionState;
    });

    const finalizeSpy = vi.spyOn(apiClient, 'post').mockImplementation(async (path: string) => {
      if (path === FACILITIES_ENDPOINTS.INVENTORY_FINALIZE(sessionState.id)) {
        sessionState = {
          ...sessionState,
          status: 'FINALIZED',
          conclusionNote: 'Đã chốt kiểm kê cuối năm học 2026–2027, thống nhất đề xuất bảo trì.',
          finalizedByName: 'Lê Minh Quang',
          finalizedAt: '2026-11-28T16:30:00Z',
          version: sessionState.version + 1,
        };
        return sessionState;
      }
      return {};
    });

    mockViewer(FIXTURE_VAN_PHONG_PRINCIPAL);
    renderFacilitiesApp('/portal/co-so-vat-chat?tab=inventory');

    expect(
      await screen.findByText(/Bảng đối chiếu sổ sách vs kiểm đếm thực tế tại phòng/i)
    ).toBeInTheDocument();
    expect(screen.getAllByText('Đủ (khớp sổ sách)').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Thiếu so với sổ sách').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Hỏng phát sinh').length).toBeGreaterThanOrEqual(1);

    // Cập nhật ghi chú kiểm kê trên 1 dòng, bấm Lưu đối chiếu rồi bấm Chốt biên bản kiểm kê
    const noteInput = screen.getByLabelText('Ghi chú kiểm kê TS-LY-014');
    fireEvent.change(noteInput, {
      target: { value: 'Tổ Vật lý xác nhận đang lưu 01 hộp tại tủ phụ phòng chuẩn bị' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Lưu đối chiếu/i }));
    await waitFor(() => {
      expect(putSpy).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(screen.getByRole('button', { name: /Chốt biên bản kiểm kê/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Xác nhận chốt biên bản/i }));

    await waitFor(() => {
      expect(finalizeSpy).toHaveBeenCalledWith(
        FACILITIES_ENDPOINTS.INVENTORY_FINALIZE(FIXTURE_INVENTORY_SESSION.id),
        {}
      );
    });

    expect(await screen.findByText('Đã chốt biên bản kiểm kê')).toBeInTheDocument();

    // Xác nhận 0 fallback dữ liệu giả khi máy chủ lỗi 500
    vi.spyOn(apiClient, 'getPaginated').mockRejectedValueOnce(
      new ApiError(500, 'Lỗi kết nối cơ sở dữ liệu tài sản')
    );
    await expect(facilitiesApi.listAssets({ page: 1 })).rejects.toMatchObject({
      status: 500,
      message: 'Lỗi kết nối cơ sở dữ liệu tài sản',
    });
  }, 20000);
});
