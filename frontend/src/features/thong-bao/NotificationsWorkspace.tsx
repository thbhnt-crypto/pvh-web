import { useState } from 'react';
import { Badge, Button, Popover, Space, Tabs, Typography } from 'antd';
import type { TabsProps } from 'antd';
import { Bell } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { AsyncStateView } from '@/components/common/AsyncStateView';
import { useAuth } from '@/context/useAuth';
import { computeNotificationAccess } from './access';
import { thongBaoApi } from './api';
import { GuardianChannelPreferencesPanel } from './GuardianChannelPreferencesPanel';
import { InboxNoticeList, InboxNotificationsPanel } from './InboxNotificationsPanel';
import { MultiChannelDeliveryPanel } from './MultiChannelDeliveryPanel';
import { NotificationStatsPanel } from './NotificationStatsPanel';

/**
 * Chuông thông báo nhanh trên thanh Header (`DashboardLayout.tsx` lazy-import `NotificationBell`).
 * Giữ tương thích ngược 100% về props, aria-label và liên kết `/portal/thong-bao`.
 */
export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();

  const count = useQuery({
    queryKey: ['notifications', 'count'],
    queryFn: thongBaoApi.unread,
    refetchInterval: 30000,
  });

  const recent = useQuery({
    queryKey: ['notifications', 'recent'],
    queryFn: () => thongBaoApi.inbox(1, undefined, 5),
    enabled: open,
  });

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      trigger="click"
      title="Thông báo"
      content={
        <div style={{ width: 'min(440px, 82vw)', maxWidth: '100%' }}>
          <AsyncStateView loading={recent.isLoading} error={recent.error}>
            <InboxNoticeList
              notices={recent.data?.data ?? []}
              refresh={() => void qc.invalidateQueries({ queryKey: ['notifications'] })}
              compact
            />
          </AsyncStateView>
          <div style={{ marginTop: 8, textAlign: 'right' }}>
            <Link to="/portal/thong-bao" onClick={() => setOpen(false)}>
              Xem toàn bộ thông báo
            </Link>
          </div>
        </div>
      }
    >
      <Badge count={count.data?.count} overflowCount={99}>
        <Button
          aria-label={count.error ? 'Thông báo: chưa tải được số chưa đọc' : 'Mở thông báo'}
          icon={<Bell size={19} />}
          style={{ minWidth: 40, minHeight: 40 }}
        />
      </Badge>
    </Popover>
  );
}

/**
 * Trang Không gian Thông báo & Liên lạc Phụ huynh Đa kênh (`/portal/thong-bao`).
 * Giữ nguyên named export `NotificationsPage` cho `App.tsx`.
 */
export function NotificationsPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const access = computeNotificationAccess(user);

  const tabItems: NonNullable<TabsProps['items']> = [
    {
      key: 'inbox',
      label: 'Hộp thư trong hệ thống',
      children: <InboxNotificationsPanel />,
    },
    ...(access.canManageGuardianPreferences
      ? [
          {
            key: 'preferences',
            label: 'Cài đặt kênh nhận thông báo',
            children: <GuardianChannelPreferencesPanel />,
          },
        ]
      : []),
    ...(access.canSendAndViewMultiChannel
      ? [
          {
            key: 'deliveries',
            label: 'Gửi thông báo & Nhật ký đa kênh',
            children: <MultiChannelDeliveryPanel access={access} />,
          },
        ]
      : []),
    ...(access.canViewStats
      ? [
          {
            key: 'stats',
            label: 'Thống kê đã gửi / đã đọc',
            children: <NotificationStatsPanel access={access} />,
          },
        ]
      : []),
  ];

  const requestedTab = searchParams.get('tab') ?? 'inbox';
  const validKeys = new Set(tabItems.map((item) => String(item.key)));
  const activeTabKey = validKeys.has(requestedTab) ? requestedTab : 'inbox';

  const handleTabChange = (nextKey: string) => {
    const nextParams = new URLSearchParams(searchParams);
    if (nextKey === 'inbox') {
      nextParams.delete('tab');
    } else {
      nextParams.set('tab', nextKey);
    }
    setSearchParams(nextParams, { replace: true });
  };

  return (
    <Space
      direction="vertical"
      size="middle"
      className="pvh-thong-bao-workspace"
      style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'hidden' }}
    >
      <div>
        <Typography.Title level={3} style={{ margin: 0, color: '#173B5B' }}>
          Thông báo & Liên lạc Phụ huynh Đa kênh
        </Typography.Title>
        <Typography.Text type="secondary">
          Theo dõi thông báo học tập, chuyên cần, thư viện, khoản thu, y tế học đường qua hộp thư nội bộ, Email và kênh SMS / Zalo OA giả lập có nhật ký.
        </Typography.Text>
      </div>

      <Tabs
        activeKey={activeTabKey}
        onChange={handleTabChange}
        items={tabItems}
      />
    </Space>
  );
}
