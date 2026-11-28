import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App as AntdApp } from 'antd';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { authApi } from '@/api/auth';
import { apiClient } from '@/api/client';
import { ApiError } from '@/types/api';
import type { Principal } from '@/types/auth';
import { useAuth } from '@/context/useAuth';
import {
  GUARDIAN_VIEWER,
  GVCN_12A1_VIEWER,
  PRINCIPAL_VIEWER,
  SAMPLE_CLASSES,
  SAMPLE_GUARDIAN_PREFERENCES,
  SAMPLE_INBOX_NOTICES,
  SAMPLE_NOTIFICATION_STATS,
  SAMPLE_STAFF_DELIVERIES,
  STUDENT_VIEWER,
} from './fixtures';
import { SIMULATED_CHANNEL_DISCLAIMER } from './labels';
import { NotificationBell, NotificationsPage } from './NotificationsWorkspace';
import type { UpdateNotificationPreferencePayload } from './types';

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
    isStaff: viewer.grants.some((g) =>
      ['principal', 'giao_vu', 'van_phong', 'gv_chunhiem'].includes(g.roleId)
    ),
  });
}

function renderWithProviders(ui: React.ReactNode, initialPath = '/portal/thong-bao') {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <AntdApp>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[initialPath]}>
          <Routes>
            <Route path="/portal/thong-bao" element={ui} />
            <Route path="/portal/*" element={<div>Trang đích điều hướng</div>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </AntdApp>
  );
}

describe('Phân hệ Thông báo phụ huynh đa kênh (AGY-M9 / TBPH-01..04)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(authApi, 'getCsrf').mockResolvedValue({
      token: 'csrf-tb-token',
      headerName: 'X-XSRF-TOKEN',
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('1. NotificationBell hiển thị đúng số chưa đọc và mở danh sách rút gọn tương thích ngược 100%', async () => {
    mockViewer(GUARDIAN_VIEWER);

    vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === '/notifications/unread-count') {
        return { count: 3 };
      }
      return {};
    });

    vi.spyOn(apiClient, 'getPaginated').mockImplementation(async (path: string) => {
      if (path === '/notifications') {
        return {
          data: SAMPLE_INBOX_NOTICES.slice(0, 2),
          items: SAMPLE_INBOX_NOTICES.slice(0, 2),
          meta: { page: 1, size: 5, totalElements: 2, totalPages: 1 },
        };
      }
      return {
        data: [],
        items: [],
        meta: { page: 1, size: 5, totalElements: 0, totalPages: 0 },
      };
    });

    renderWithProviders(<NotificationBell />);

    const bellBtn = await screen.findByRole('button', { name: 'Mở thông báo' });
    expect(bellBtn).toBeInTheDocument();
    expect(await screen.findByText('3')).toBeInTheDocument();

    fireEvent.click(bellBtn);

    expect(
      await screen.findByText('Đã công bố điểm Giữa kỳ I môn Toán lớp 12A1')
    ).toBeInTheDocument();
    expect(screen.getByText('Công bố điểm học tập')).toBeInTheDocument();
    expect(screen.getByText('Điểm danh vắng học')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Xem toàn bộ thông báo' })).toHaveAttribute(
      'href',
      '/portal/thong-bao'
    );
  });

  it('2. Hộp thông báo cá nhân phân loại đủ 6 sự kiện tiếng Việt, không lọt mã thô và đánh dấu tất cả đã đọc', async () => {
    mockViewer(STUDENT_VIEWER);

    vi.spyOn(apiClient, 'getPaginated').mockResolvedValue({
      data: SAMPLE_INBOX_NOTICES,
      items: SAMPLE_INBOX_NOTICES,
      meta: { page: 1, size: 20, totalElements: SAMPLE_INBOX_NOTICES.length, totalPages: 1 },
    });

    const putSpy = vi.spyOn(apiClient, 'put').mockResolvedValue({});

    const { container } = renderWithProviders(<NotificationsPage />);

    expect(await screen.findByText('Hộp thông báo cá nhân')).toBeInTheDocument();

    // Kiểm tra đủ 6 nhãn sự kiện tiếng Việt chuẩn (chờ truy vấn bất đồng bộ tải xong)
    expect(await screen.findByText('Công bố điểm học tập')).toBeInTheDocument();
    expect(screen.getByText('Điểm danh vắng học')).toBeInTheDocument();
    expect(screen.getByText('Sách thư viện quá hạn')).toBeInTheDocument();
    expect(screen.getByText('Khoản thu đến hạn')).toBeInTheDocument();
    expect(screen.getByText('Lượt đến phòng y tế')).toBeInTheDocument();
    expect(screen.getByText('Thông báo chung nhà trường/lớp')).toBeInTheDocument();

    // Học sinh chỉ thấy hộp thư trong hệ thống, không thấy tab phụ huynh hay quản trị đa kênh
    expect(screen.queryByRole('tab', { name: 'Cài đặt kênh nhận thông báo' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Gửi thông báo & Nhật ký đa kênh' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Thống kê đã gửi / đã đọc' })).toBeNull();

    // Tuyệt đối không lọt mã enum thô ra giao diện
    const fullText = container.textContent ?? '';
    for (const rawCode of [
      'GRADES_PUBLISHED',
      'STUDENT_ABSENT',
      'LIBRARY_OVERDUE',
      'FEE_DUE',
      'HEALTH_VISIT',
      'GENERAL_ANNOUNCEMENT',
      'IN_APP',
      'SMS_SIMULATED',
      'ZALO_SIMULATED',
    ]) {
      expect(fullText).not.toContain(rawCode);
    }

    fireEvent.click(screen.getByRole('button', { name: 'Đánh dấu tất cả đã đọc' }));
    await waitFor(() => {
      expect(putSpy).toHaveBeenCalledWith('/notifications/read-all');
    });
  }, 20000);

  it('3. Phụ huynh đổi cài đặt kênh nhận Email / SMS giả lập / Zalo OA giả lập theo sự kiện và lưu thành công (TBPH-02)', async () => {
    mockViewer(GUARDIAN_VIEWER);

    vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === '/notifications/preferences') {
        return SAMPLE_GUARDIAN_PREFERENCES;
      }
      return {};
    });

    vi.spyOn(apiClient, 'getPaginated').mockImplementation(async (path: string) => {
      if (path === '/notifications/deliveries') {
        return {
          data: SAMPLE_STAFF_DELIVERIES.slice(0, 2),
          items: SAMPLE_STAFF_DELIVERIES.slice(0, 2),
          meta: { page: 1, size: 10, totalElements: 2, totalPages: 1 },
        };
      }
      return {
        data: SAMPLE_INBOX_NOTICES.slice(0, 2),
        items: SAMPLE_INBOX_NOTICES.slice(0, 2),
        meta: { page: 1, size: 20, totalElements: 2, totalPages: 1 },
      };
    });

    const updatePrefsSpy = vi
      .spyOn(apiClient, 'put')
      .mockImplementation(async (_path: string, body?: unknown) => ({
        ...SAMPLE_GUARDIAN_PREFERENCES,
        ...(body as UpdateNotificationPreferencePayload),
        version: 3,
      }));

    renderWithProviders(<NotificationsPage />, '/portal/thong-bao?tab=preferences');

    expect(
      await screen.findByText('Cài đặt kênh nhận thông báo của Phụ huynh')
    ).toBeInTheDocument();
    expect(screen.getByTestId('guardian-simulated-disclaimer')).toHaveTextContent(
      SIMULATED_CHANNEL_DISCLAIMER
    );

    // Công tắc IN_APP phải luôn bật và bị khóa (disabled)
    const inAppLockedSwitch = await screen.findByRole('switch', {
      name: /Hộp thư trong hệ thống/i,
    });
    expect(inAppLockedSwitch).toHaveAttribute('aria-checked', 'true');
    expect(inAppLockedSwitch).toBeDisabled();

    // Bật nhận Zalo OA giả lập cho sự kiện "Công bố điểm học tập" và bật SMS giả lập cho "Khoản thu đến hạn"
    const gradesRow = await screen.findByTestId('pref-row-GRADES_PUBLISHED');
    const zaloGradesSwitch = within(gradesRow).getByRole('switch', {
      name: 'Nhận Zalo giả lập cho Công bố điểm học tập',
    });
    expect(zaloGradesSwitch).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(zaloGradesSwitch);
    expect(zaloGradesSwitch).toHaveAttribute('aria-checked', 'true');

    const feeRow = screen.getByTestId('pref-row-FEE_DUE');
    const smsFeeSwitch = within(feeRow).getByRole('switch', {
      name: 'Nhận SMS giả lập cho Khoản thu đến hạn',
    });
    fireEvent.click(smsFeeSwitch);
    expect(smsFeeSwitch).toHaveAttribute('aria-checked', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Lưu cài đặt kênh nhận' }));

    await waitFor(() => {
      expect(updatePrefsSpy).toHaveBeenCalledTimes(1);
    });

    const [calledPath, sentPayload] = updatePrefsSpy.mock.calls[0] as [
      string,
      Record<string, unknown>,
    ];
    expect(calledPath).toBe('/notifications/preferences');
    expect(sentPayload.inAppEnabled).toBe(true);
    expect(sentPayload.zaloEnabled).toBe(true);
    expect(sentPayload.smsEnabled).toBe(true);
    expect(sentPayload.notifyGrades).toBe(true);
    expect(sentPayload.notifyFees).toBe(true);
  }, 20000);

  it('4. GVCN / BGH xem nhật ký hàng đợi SMS/Zalo giả lập kèm ghi chú minh bạch và phát hành thông báo lớp (TBPH-03)', async () => {
    mockViewer(GVCN_12A1_VIEWER);

    vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === '/academic-years') {
        return [{ id: 3, name: '2026–2027', isCurrent: true }];
      }
      return {};
    });

    vi.spyOn(apiClient, 'getPaginated').mockImplementation(async (path: string) => {
      if (path === '/classes') {
        return {
          data: SAMPLE_CLASSES,
          items: SAMPLE_CLASSES,
          meta: { page: 1, size: 50, totalElements: SAMPLE_CLASSES.length, totalPages: 1 },
        };
      }
      if (path === '/notifications/deliveries') {
        return {
          data: SAMPLE_STAFF_DELIVERIES,
          items: SAMPLE_STAFF_DELIVERIES,
          meta: {
            page: 1,
            size: 15,
            totalElements: SAMPLE_STAFF_DELIVERIES.length,
            totalPages: 1,
          },
        };
      }
      return {
        data: [],
        items: [],
        meta: { page: 1, size: 20, totalElements: 0, totalPages: 0 },
      };
    });

    const sendClassSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      announcementId: 777,
      recipientCount: 42,
      queuedCount: 84,
      sentCount: 42,
      dedupedCount: 2,
    });

    const { container } = renderWithProviders(
      <NotificationsPage />,
      '/portal/thong-bao?tab=deliveries'
    );

    expect(await screen.findByText('Hàng đợi & Nhật ký gửi đa kênh')).toBeInTheDocument();
    expect(screen.getByTestId('delivery-simulated-disclaimer')).toHaveTextContent(
      SIMULATED_CHANNEL_DISCLAIMER
    );

    // Hiển thị đúng nhãn trạng thái tiếng Việt trên bảng nhật ký, không lộ mã thô
    expect(await screen.findByText('Đã gửi thành công')).toBeInTheDocument();
    expect(screen.getByText('Đang xếp hàng')).toBeInTheDocument();
    expect(screen.getByText('Chống gửi trùng')).toBeInTheDocument();
    expect(screen.getByText('Đã đọc')).toBeInTheDocument();

    const text = container.textContent ?? '';
    for (const rawStatus of ['QUEUED', 'SENT', 'DEDUPED', 'SMS_SIMULATED', 'ZALO_SIMULATED']) {
      expect(text).not.toContain(rawStatus);
    }

    // GVCN lớp 12A1 nhập tiêu đề + nội dung và phát hành thông báo lớp
    fireEvent.change(screen.getByLabelText('Tiêu đề thông báo gửi phụ huynh'), {
      target: { value: 'Nhắc lịch họp phụ huynh lớp 12A1 cuối tuần' },
    });
    fireEvent.change(screen.getByLabelText('Nội dung chi tiết gửi phụ huynh'), {
      target: { value: 'Kính mời Quý phụ huynh có mặt đúng 08:00 sáng Chủ nhật tại phòng B201.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Phát hành thông báo đa kênh' }));

    await waitFor(() => {
      expect(sendClassSpy).toHaveBeenCalledWith(
        '/notifications/dispatch-events',
        expect.objectContaining({
          classId: 12,
        })
      );
    });

    expect(await screen.findByTestId('dispatch-result-banner')).toHaveTextContent(
      '42 phụ huynh trong phạm vi'
    );
  }, 20000);

  it('5. BGH xem thống kê đã gửi / đã đọc theo kênh, sự kiện, lớp học và hiển thị lỗi trung thực khi API sự cố (TBPH-04)', async () => {
    mockViewer(PRINCIPAL_VIEWER);

    vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === '/academic-years') {
        return [{ id: 3, name: '2026–2027', isCurrent: true }];
      }
      if (path === '/notifications/stats') {
        return SAMPLE_NOTIFICATION_STATS;
      }
      return {};
    });

    vi.spyOn(apiClient, 'getPaginated').mockImplementation(async (path: string) => {
      if (path === '/classes') {
        return {
          data: SAMPLE_CLASSES,
          items: SAMPLE_CLASSES,
          meta: { page: 1, size: 50, totalElements: SAMPLE_CLASSES.length, totalPages: 1 },
        };
      }
      return {
        data: [],
        items: [],
        meta: { page: 1, size: 20, totalElements: 0, totalPages: 0 },
      };
    });

    renderWithProviders(<NotificationsPage />, '/portal/thong-bao?tab=stats');

    expect(
      await screen.findByText('Tỉ lệ đã gửi & đã đọc theo từng kênh liên lạc')
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Tổng quan gửi & đọc thông báo phụ huynh/i)
    ).toBeInTheDocument();
    expect(screen.getByText('Tỉ lệ phụ huynh đã đọc theo loại sự kiện tự động')).toBeInTheDocument();
    expect(screen.getByText('Tỉ lệ phụ huynh đã đọc theo lớp học')).toBeInTheDocument();

    // Hiển thị đủ 4 kênh tiếng Việt và lớp 12A1
    expect(screen.getAllByText('Hộp thư trong hệ thống').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Thư điện tử (Email / Mailpit)')).toBeInTheDocument();
    expect(screen.getByText('Tin nhắn SMS (Kênh giả lập có nhật ký)')).toBeInTheDocument();
    expect(screen.getByText('Zalo OA Nhà trường (Kênh giả lập có nhật ký)')).toBeInTheDocument();
    expect(screen.getByText('12A1')).toBeInTheDocument();

    cleanup();

    // Kiểm chứng 0 fallback dữ liệu giả khi API trả lỗi 500
    vi.spyOn(apiClient, 'get').mockImplementation(async (path: string) => {
      if (path === '/notifications/stats') {
        throw new ApiError(500, 'Dịch vụ thống kê thông báo tạm thời gián đoạn.');
      }
      return [];
    });

    renderWithProviders(<NotificationsPage />, '/portal/thong-bao?tab=stats');
    expect(
      await screen.findByText(/Dịch vụ thống kê thông báo tạm thời gián đoạn/i)
    ).toBeInTheDocument();
  }, 20000);
});
