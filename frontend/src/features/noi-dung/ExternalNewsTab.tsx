import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Card,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import { ExternalLink, Eye, EyeOff, RefreshCw } from 'lucide-react';
import {
  contentApi,
  type ExternalNewsItem,
  type NewsSourceStatus,
} from '../../api/content';

function formatVnTimestamp(iso: string | null | undefined): string {
  if (!iso) return 'Chưa quét';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(d);
}

function formatRefreshInterval(seconds: number): string {
  if (seconds < 60) return `${seconds} giây`;
  if (seconds % 3600 === 0) return `${seconds / 3600} giờ`;
  if (seconds % 60 === 0) return `${seconds / 60} phút`;
  return `${seconds} giây`;
}

export function ExternalNewsTab() {
  const { message } = App.useApp();
  const cache = useQueryClient();

  const [sourceFilter, setSourceFilter] = useState<string | undefined>();
  const [visibilityFilter, setVisibilityFilter] = useState<'visible' | 'hidden' | undefined>();
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);

  const [syncingKey, setSyncingKey] = useState<string | null>(null);
  const [syncingAll, setSyncingAll] = useState(false);
  const [togglingKey, setTogglingKey] = useState<string | null>(null);
  const [hidingItem, setHidingItem] = useState<ExternalNewsItem | null>(null);
  const [updatingVisibilityId, setUpdatingVisibilityId] = useState<number | null>(null);
  const [hideForm] = Form.useForm<{ reason: string }>();

  const sourcesQuery = useQuery({
    queryKey: ['external-news-sources'],
    queryFn: () => contentApi.newsSources(),
  });

  const hiddenParam =
    visibilityFilter === 'hidden' ? true : visibilityFilter === 'visible' ? false : undefined;

  const itemsQuery = useQuery({
    queryKey: ['external-news-items', sourceFilter, hiddenParam, searchQuery, page],
    queryFn: () =>
      contentApi.externalNews({
        sourceKey: sourceFilter,
        hidden: hiddenParam,
        q: searchQuery || undefined,
        page,
        size: 20,
      }),
  });

  const refreshAll = async () => {
    await Promise.all([
      cache.invalidateQueries({ queryKey: ['external-news-sources'] }),
      cache.invalidateQueries({ queryKey: ['external-news-items'] }),
    ]);
  };

  const handleToggleSource = async (source: NewsSourceStatus, enabled: boolean) => {
    setTogglingKey(source.key);
    try {
      await contentApi.updateNewsSource(source.key, {
        version: source.version,
        enabled,
        refreshSeconds: source.refreshSeconds,
      });
      await refreshAll();
      void message.success(
        enabled
          ? `Đã bật tự động quét nguồn "${source.name}"`
          : `Đã tạm tắt tự động quét nguồn "${source.name}"`
      );
    } catch (e) {
      void message.error(e instanceof Error ? e.message : 'Không thể cập nhật nguồn tin');
    } finally {
      setTogglingKey(null);
    }
  };

  const handleSyncSource = async (source: NewsSourceStatus) => {
    setSyncingKey(source.key);
    try {
      const res = await contentApi.syncNewsSource(source.key);
      await refreshAll();
      if (res.skipped) {
        void message.info(`Nguồn "${source.name}" đang được tiến trình nền đồng bộ.`);
      } else if (res.status === 'OK') {
        void message.success(
          `Đã quét "${source.name}": tìm thấy ${res.itemsFound} tin (${res.itemsNew} tin mới).`
        );
      } else {
        void message.warning(
          `Quét "${source.name}" gặp lỗi: ${res.error || 'Nguồn chưa phản hồi'}`
        );
      }
    } catch (e) {
      void message.error(e instanceof Error ? e.message : 'Không thể quét nguồn tin');
    } finally {
      setSyncingKey(null);
    }
  };

  const handleSyncAll = async () => {
    setSyncingAll(true);
    try {
      const res = await contentApi.syncAllNewsSources();
      await refreshAll();
      if (res.totalSources === 0) {
        void message.info('Hiện không có nguồn tin nào đang bật.');
      } else {
        void message.success(
          `Hoàn tất quét ${res.totalSources} nguồn: ${res.okCount} thành công, ${res.failedCount} lỗi, thêm ${res.totalItemsNew} tin mới.`
        );
      }
    } catch (e) {
      void message.error(e instanceof Error ? e.message : 'Không thể đồng bộ toàn bộ nguồn tin');
    } finally {
      setSyncingAll(false);
    }
  };

  const handleUnhide = async (item: ExternalNewsItem) => {
    setUpdatingVisibilityId(item.id);
    try {
      await contentApi.setExternalNewsVisibility(item.id, item.version, false);
      await refreshAll();
      void message.success('Đã hiển thị lại bản tin trên cổng công khai');
    } catch (e) {
      void message.error(e instanceof Error ? e.message : 'Không thể hiển thị lại bản tin');
    } finally {
      setUpdatingVisibilityId(null);
    }
  };

  const handleConfirmHide = async (values: { reason: string }) => {
    if (!hidingItem) return;
    setUpdatingVisibilityId(hidingItem.id);
    try {
      await contentApi.setExternalNewsVisibility(
        hidingItem.id,
        hidingItem.version,
        true,
        values.reason.trim()
      );
      setHidingItem(null);
      hideForm.resetFields();
      await refreshAll();
      void message.success('Đã ẩn bản tin khỏi cổng công khai');
    } catch (e) {
      void message.error(e instanceof Error ? e.message : 'Không thể ẩn bản tin');
    } finally {
      setUpdatingVisibilityId(null);
    }
  };

  const sources = sourcesQuery.data ?? [];
  const enabledCount = sources.filter((s) => s.enabled).length;
  const okCount = sources.filter((s) => s.enabled && s.lastStatus === 'OK').length;
  const failedCount = sources.filter((s) => s.enabled && s.lastStatus === 'FAILED').length;

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <Alert
        type="info"
        showIcon
        message="Hệ thống tự động quét tin định kỳ từ các nguồn chính thống (Trường, Sở GD&ĐT, Bộ GD&ĐT, Đoàn TN, Thư viện) để cập nhật cổng thông tin. Bài viết do nhà trường tự đăng qua CMS hoặc Chatbot AI luôn được ưu tiên hiển thị lên đầu."
      />

      <Card
        title={
          <Space wrap>
            <span>Nguồn tự động cập nhật</span>
            <Tag color="blue">
              Đang bật {enabledCount}/{sources.length}
            </Tag>
            {okCount > 0 && <Tag color="green">Hoạt động tốt: {okCount}</Tag>}
            {failedCount > 0 && <Tag color="red">Đang lỗi: {failedCount}</Tag>}
          </Space>
        }
        extra={
          <Button
            type="primary"
            icon={<RefreshCw size={14} />}
            loading={syncingAll}
            disabled={enabledCount === 0}
            onClick={() => void handleSyncAll()}
          >
            Quét tất cả nguồn ngay
          </Button>
        }
      >
        {sourcesQuery.error && (
          <Alert
            type="error"
            showIcon
            style={{ marginBottom: 12 }}
            message={sourcesQuery.error.message}
            action={<Button onClick={() => void sourcesQuery.refetch()}>Thử lại</Button>}
          />
        )}
        <Table<NewsSourceStatus>
          rowKey="key"
          size="small"
          loading={sourcesQuery.isLoading}
          dataSource={sources}
          pagination={false}
          scroll={{ x: 920 }}
          columns={[
            {
              title: 'Nguồn tin',
              key: 'name',
              render: (_, s) => (
                <div>
                  <div style={{ fontWeight: 600 }}>{s.name}</div>
                  <Space size={6} wrap style={{ marginTop: 2 }}>
                    <Tag style={{ margin: 0 }} color={s.consumer === 'PORTAL' ? 'geekblue' : 'purple'}>
                      {s.consumer === 'PORTAL' ? 'Trang chính' : 'Thư viện'}
                    </Tag>
                    <Tag style={{ margin: 0 }}>{s.kind}</Tag>
                    <a
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 3 }}
                    >
                      <span>{s.key}</span>
                      <ExternalLink size={11} />
                    </a>
                  </Space>
                </div>
              ),
            },
            {
              title: 'Chu kỳ',
              dataIndex: 'refreshSeconds',
              width: 95,
              render: (sec: number) => formatRefreshInterval(sec),
            },
            {
              title: 'Tin đã lưu',
              dataIndex: 'itemCount',
              width: 95,
              align: 'right',
            },
            {
              title: 'Lần quét gần nhất',
              key: 'status',
              width: 230,
              render: (_, s) => (
                <div>
                  {s.lastStatus === 'OK' ? (
                    <Tag color="green">Hoạt động</Tag>
                  ) : s.lastStatus === 'FAILED' ? (
                    <Tooltip title={s.lastError || 'Nguồn không phản hồi'}>
                      <Tag color="red">
                        Lỗi ({s.failureCount})
                      </Tag>
                    </Tooltip>
                  ) : (
                    <Tag>Chưa quét</Tag>
                  )}
                  <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>
                    {formatVnTimestamp(s.lastCheckedAt)}
                  </div>
                  {s.lastStatus === 'FAILED' && s.lastError && (
                    <Typography.Text type="danger" style={{ fontSize: 11.5 }} ellipsis={{ tooltip: s.lastError }}>
                      {s.lastError}
                    </Typography.Text>
                  )}
                </div>
              ),
            },
            {
              title: 'Tự động quét',
              key: 'enabled',
              width: 115,
              render: (_, s) => (
                <Switch
                  aria-label={`Bật hoặc tắt nguồn ${s.name}`}
                  checked={s.enabled}
                  loading={togglingKey === s.key}
                  onChange={(checked) => void handleToggleSource(s, checked)}
                />
              ),
            },
            {
              title: 'Thao tác',
              key: 'actions',
              width: 115,
              render: (_, s) => (
                <Button
                  size="small"
                  icon={<RefreshCw size={12} />}
                  loading={syncingKey === s.key}
                  disabled={syncingAll}
                  onClick={() => void handleSyncSource(s)}
                >
                  Quét ngay
                </Button>
              ),
            },
          ]}
        />
      </Card>

      <Card title="Danh sách tin đã tự động cập nhật">
        <Space wrap style={{ marginBottom: 16 }}>
          <Select
            allowClear
            placeholder="Tất cả nguồn tin"
            style={{ width: 260 }}
            value={sourceFilter}
            onChange={(val) => {
              setSourceFilter(val);
              setPage(1);
            }}
            options={sources.map((s) => ({
              value: s.key,
              label: `${s.name} (${s.key})`,
            }))}
          />
          <Select<'visible' | 'hidden'>
            allowClear
            placeholder="Tất cả trạng thái"
            style={{ width: 175 }}
            value={visibilityFilter}
            onChange={(val) => {
              setVisibilityFilter(val);
              setPage(1);
            }}
            options={[
              { value: 'visible', label: 'Đang hiển thị' },
              { value: 'hidden', label: 'Đã ẩn' },
            ]}
          />
          <Input.Search
            allowClear
            placeholder="Tìm theo tiêu đề hoặc tóm tắt..."
            style={{ width: 260 }}
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              if (!e.target.value) {
                setSearchQuery('');
                setPage(1);
              }
            }}
            onSearch={(val) => {
              setSearchQuery(val.trim());
              setPage(1);
            }}
          />
        </Space>

        {itemsQuery.error && (
          <Alert
            type="error"
            showIcon
            style={{ marginBottom: 12 }}
            message={itemsQuery.error.message}
            action={<Button onClick={() => void itemsQuery.refetch()}>Thử lại</Button>}
          />
        )}

        <Table<ExternalNewsItem>
          rowKey="id"
          loading={itemsQuery.isLoading}
          dataSource={itemsQuery.data?.data}
          scroll={{ x: 960 }}
          pagination={{
            current: page,
            total: itemsQuery.data?.meta.totalElements,
            pageSize: 20,
            onChange: setPage,
          }}
          columns={[
            {
              title: 'Tiêu đề bản tin',
              key: 'title',
              render: (_, item) => (
                <div>
                  <a
                    href={item.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 5 }}
                  >
                    <span>{item.title}</span>
                    <ExternalLink size={12} />
                  </a>
                  {item.summary && (
                    <div style={{ fontSize: 12.5, color: '#64748B', marginTop: 2 }}>
                      {item.summary.length > 160 ? `${item.summary.slice(0, 160)}…` : item.summary}
                    </div>
                  )}
                </div>
              ),
            },
            {
              title: 'Nguồn',
              dataIndex: 'sourceName',
              width: 200,
            },
            {
              title: 'Ngày đăng',
              key: 'date',
              width: 145,
              render: (_, item) =>
                item.listedDateText || (item.publishedAt ? formatVnTimestamp(item.publishedAt) : '—'),
            },
            {
              title: 'Hiển thị',
              key: 'hidden',
              width: 175,
              render: (_, item) =>
                item.hidden ? (
                  <div>
                    <Tag color="orange">Đã ẩn</Tag>
                    {item.hiddenReason && (
                      <div style={{ fontSize: 11.5, color: '#64748B', marginTop: 2 }}>
                        {item.hiddenReason}
                      </div>
                    )}
                  </div>
                ) : (
                  <Tag color="green">Đang hiển thị</Tag>
                ),
            },
            {
              title: 'Thao tác',
              key: 'action',
              width: 120,
              render: (_, item) =>
                item.hidden ? (
                  <Popconfirm
                    title="Hiển thị lại bản tin này trên cổng thông tin?"
                    onConfirm={() => void handleUnhide(item)}
                  >
                    <Button
                      size="small"
                      icon={<Eye size={13} />}
                      loading={updatingVisibilityId === item.id}
                    >
                      Hiện lại
                    </Button>
                  </Popconfirm>
                ) : (
                  <Button
                    size="small"
                    danger
                    icon={<EyeOff size={13} />}
                    loading={updatingVisibilityId === item.id}
                    onClick={() => {
                      hideForm.resetFields();
                      setHidingItem(item);
                    }}
                  >
                    Ẩn bài
                  </Button>
                ),
            },
          ]}
        />
      </Card>

      <Modal
        open={!!hidingItem}
        title="Ẩn bản tin đồng bộ khỏi cổng công khai"
        okText="Xác nhận ẩn"
        cancelText="Hủy"
        okButtonProps={{ danger: true }}
        confirmLoading={!!hidingItem && updatingVisibilityId === hidingItem.id}
        onCancel={() => setHidingItem(null)}
        onOk={() => hideForm.submit()}
        destroyOnHidden
      >
        {hidingItem && (
          <Typography.Paragraph style={{ marginBottom: 12 }}>
            Bản tin: <strong>{hidingItem.title}</strong>
          </Typography.Paragraph>
        )}
        <Form form={hideForm} layout="vertical" onFinish={(v) => void handleConfirmHide(v)}>
          <Form.Item
            name="reason"
            label="Lý do ẩn bài"
            rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập lý do ẩn bản tin' }]}
          >
            <Input.TextArea
              rows={3}
              maxLength={500}
              placeholder="Ví dụ: Nội dung không thuộc phạm vi nhà trường, tin đã hết hạn..."
            />
          </Form.Item>
        </Form>
      </Modal>
    </Space>
  );
}
