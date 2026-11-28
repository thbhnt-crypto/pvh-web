import { useState } from 'react';
import { App, Button, Card, Empty, List, Pagination, Select, Space, Tag, Typography } from 'antd';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { AsyncStateView } from '@/components/common/AsyncStateView';
import { noticeDestination, thongBaoApi } from './api';
import {
  EVENT_TYPE_FILTER_OPTIONS,
  formatNotificationTime,
  getChannelColor,
  getChannelLabel,
  getEventTypeColor,
  getEventTypeLabel,
  inferEventTypeFromNotice,
} from './labels';
import type { InboxNotificationItem } from './types';

export interface InboxNoticeListProps {
  notices: InboxNotificationItem[];
  refresh: () => void;
  compact?: boolean;
}

/**
 * Danh sách thông báo dùng chung cho Chuông thông báo nhanh (`NotificationBell`) và Hộp thư cá nhân.
 */
export function InboxNoticeList({ notices, refresh, compact = false }: InboxNoticeListProps) {
  const { message } = App.useApp();
  const navigate = useNavigate();

  const handleOpen = async (notice: InboxNotificationItem) => {
    try {
      if (!notice.readAt) {
        await thongBaoApi.read(notice.id);
        refresh();
      }
      const target = noticeDestination(notice.targetPath);
      if (target) {
        navigate(target);
      }
    } catch (e) {
      void message.error((e as Error).message);
    }
  };

  return (
    <List
      locale={{ emptyText: <Empty description="Chưa có thông báo" /> }}
      dataSource={notices}
      renderItem={(n) => {
        const resolvedEvent = inferEventTypeFromNotice(n);
        const eventLabel = getEventTypeLabel(n.eventType ?? resolvedEvent);
        const eventColor = getEventTypeColor(n.eventType ?? resolvedEvent);

        return (
          <List.Item
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: 10,
              padding: compact ? '10px 4px' : '14px 8px',
              backgroundColor: n.readAt ? 'transparent' : '#F8FAFF',
              borderRadius: 8,
            }}
          >
            <div style={{ flex: '1 1 240px', minWidth: 0 }}>
              <Space size={[6, 6]} wrap style={{ marginBottom: 4 }}>
                {!n.readAt && <Tag color="blue">Mới</Tag>}
                <Tag color={eventColor}>{eventLabel}</Tag>
                {n.studentName && (
                  <Tag color="cyan">
                    Học sinh: {n.studentName}
                    {n.className ? ` (${n.className})` : ''}
                  </Tag>
                )}
                {!n.studentName && n.className && <Tag>Lớp {n.className}</Tag>}
              </Space>

              <div
                style={{
                  fontWeight: n.readAt ? 600 : 700,
                  color: '#173B5B',
                  fontSize: compact ? 13.5 : 14.5,
                  wordBreak: 'break-word',
                }}
              >
                {n.title}
              </div>

              <Typography.Paragraph
                style={{
                  margin: '4px 0 6px',
                  color: '#334155',
                  fontSize: compact ? 13 : 13.5,
                  wordBreak: 'break-word',
                }}
              >
                {n.body}
              </Typography.Paragraph>

              <Space size={[8, 4]} wrap>
                <time style={{ fontSize: 12, color: '#64748B' }}>
                  {formatNotificationTime(n.createdAt)}
                </time>
                {!compact &&
                  Array.isArray(n.channelsSent) &&
                  n.channelsSent.map((ch) => (
                    <Tag key={String(ch)} color={getChannelColor(String(ch))} style={{ fontSize: 11 }}>
                      {getChannelLabel(String(ch), true)}
                    </Tag>
                  ))}
              </Space>
            </div>

            <div style={{ flexShrink: 0, maxWidth: '100%' }}>
              <Button
                size={compact ? 'small' : 'middle'}
                type={n.readAt ? 'default' : 'primary'}
                ghost={!n.readAt}
                onClick={() => void handleOpen(n)}
              >
                {n.readAt ? 'Mở' : 'Đánh dấu đã đọc / Mở'}
              </Button>
            </div>
          </List.Item>
        );
      }}
    />
  );
}

/**
 * Tab 1: Hộp thông báo cá nhân trong hệ thống (`In-App`) dành cho mọi vai trò đã đăng nhập.
 */
export function InboxNotificationsPanel() {
  const [page, setPage] = useState(1);
  const [unread, setUnread] = useState<boolean | undefined>(undefined);
  const [eventFilter, setEventFilter] = useState<string>('ALL');
  const [busy, setBusy] = useState(false);
  const qc = useQueryClient();
  const { message } = App.useApp();

  const inboxQuery = useQuery({
    queryKey: ['notifications', 'inbox', page, unread, eventFilter],
    queryFn: () =>
      thongBaoApi.inbox(
        page,
        unread,
        20,
        eventFilter !== 'ALL' ? eventFilter : undefined
      ),
    refetchInterval: 30000,
  });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['notifications'] });
  };

  const rawItems = inboxQuery.data?.data ?? [];
  const visibleNotices =
    eventFilter === 'ALL'
      ? rawItems
      : rawItems.filter((item) => inferEventTypeFromNotice(item) === eventFilter);

  const handleMarkAllRead = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await thongBaoApi.readAll();
      refresh();
      void message.success('Đã đánh dấu tất cả thông báo là đã đọc.');
    } catch (e) {
      void message.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="Hộp thông báo cá nhân" style={{ minWidth: 0, maxWidth: '100%' }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 10,
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 14,
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, minWidth: 0, maxWidth: '100%' }}>
          <Select
            aria-label="Lọc thông báo"
            style={{ width: 'min(175px, 100%)' }}
            value={unread === undefined ? 'all' : String(unread)}
            options={[
              { value: 'all', label: 'Tất cả trạng thái' },
              { value: 'true', label: 'Chưa đọc' },
              { value: 'false', label: 'Đã đọc' },
            ]}
            onChange={(v) => {
              setUnread(v === 'all' ? undefined : v === 'true');
              setPage(1);
            }}
          />

          <Select
            aria-label="Lọc loại sự kiện thông báo"
            style={{ width: 'min(250px, 100%)' }}
            value={eventFilter}
            options={EVENT_TYPE_FILTER_OPTIONS}
            onChange={(v) => {
              setEventFilter(v);
              setPage(1);
            }}
          />
        </div>

        <Button loading={busy} onClick={() => void handleMarkAllRead()}>
          Đánh dấu tất cả đã đọc
        </Button>
      </div>

      <AsyncStateView
        loading={inboxQuery.isLoading}
        error={inboxQuery.error}
        onRetry={() => void inboxQuery.refetch()}
      >
        <InboxNoticeList notices={visibleNotices} refresh={refresh} />
        <div style={{ marginTop: 14, display: 'flex', justifyContent: 'flex-end' }}>
          <Pagination
            current={page}
            pageSize={20}
            total={inboxQuery.data?.meta.totalElements ?? visibleNotices.length}
            onChange={setPage}
            showSizeChanger={false}
          />
        </div>
      </AsyncStateView>
    </Card>
  );
}
