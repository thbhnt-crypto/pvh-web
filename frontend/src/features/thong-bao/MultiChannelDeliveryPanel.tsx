import { useState } from 'react';
import {
  Alert,
  App,
  Button,
  Card,
  Checkbox,
  Form,
  Input,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AsyncStateView } from '@/components/common/AsyncStateView';
import type { NotificationModuleAccess } from './access';
import { thongBaoApi } from './api';
import {
  CHANNEL_FILTER_OPTIONS,
  DELIVERY_STATUS_FILTER_OPTIONS,
  EVENT_TYPE_FILTER_OPTIONS,
  formatNotificationTime,
  getChannelColor,
  getChannelLabel,
  getDeliveryStatusColor,
  getDeliveryStatusLabel,
  getEventTypeColor,
  getEventTypeLabel,
  NOTIFICATION_CHANNEL_LABELS,
  NOTIFICATION_CHANNEL_ORDER,
  NOTIFICATION_EVENT_LABELS,
  NOTIFICATION_EVENT_ORDER,
  SIMULATED_CHANNEL_DISCLAIMER,
} from './labels';
import type {
  MultiChannelDeliveryLogDto,
  NotificationChannel,
  NotificationEventType,
  SendClassAnnouncementPayload,
  SendClassAnnouncementResult,
} from './types';

interface MultiChannelDeliveryPanelProps {
  access: NotificationModuleAccess;
}

interface AnnouncementFormValues {
  scopeTarget: string;
  eventType: NotificationEventType;
  channels: NotificationChannel[];
  title: string;
  body: string;
  respectQuietHours: boolean;
}

/**
 * Tab dành cho GVCN, Giáo vụ, Văn phòng, BGH:
 * 1) Phát hành thông báo lớp / toàn trường tới phụ huynh qua nhiều kênh.
 * 2) Theo dõi hàng đợi & nhật ký gửi đa kênh (In-App, Email Mailpit, SMS giả lập, Zalo OA giả lập).
 */
export function MultiChannelDeliveryPanel({ access }: MultiChannelDeliveryPanelProps) {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [form] = Form.useForm<AnnouncementFormValues>();

  const [lastDispatchResult, setLastDispatchResult] =
    useState<SendClassAnnouncementResult | null>(null);
  const [page, setPage] = useState(1);
  const [channelFilter, setChannelFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [eventFilter, setEventFilter] = useState<string>('ALL');
  const [classFilter, setClassFilter] = useState<number | undefined>(
    access.isHomeroomScopedOnly && access.homeroomClassIds.length === 1
      ? access.homeroomClassIds[0]
      : undefined
  );
  const [searchKeyword, setSearchKeyword] = useState<string>('');

  const classesQuery = useQuery({
    queryKey: ['notifications', 'classes-options'],
    queryFn: thongBaoApi.listCurrentYearClasses,
  });

  const deliveriesQuery = useQuery({
    queryKey: [
      'notifications',
      'deliveries',
      page,
      channelFilter,
      statusFilter,
      eventFilter,
      classFilter,
      searchKeyword,
    ],
    queryFn: () =>
      thongBaoApi.listDeliveries({
        page,
        size: 15,
        channel: channelFilter !== 'ALL' ? channelFilter : undefined,
        status: statusFilter !== 'ALL' ? statusFilter : undefined,
        eventType: eventFilter !== 'ALL' ? eventFilter : undefined,
        classId: classFilter,
        q: searchKeyword || undefined,
      }),
  });

  const sendMutation = useMutation({
    mutationFn: (payload: SendClassAnnouncementPayload) =>
      thongBaoApi.sendClassAnnouncement(payload),
    onSuccess: (res) => {
      setLastDispatchResult(res);
      form.resetFields(['title', 'body']);
      void qc.invalidateQueries({ queryKey: ['notifications'] });
      void message.success(
        res.message ||
          `Đã phát hành thông báo tới ${res.recipientCount} phụ huynh (${res.queuedCount + res.sentCount} lượt xếp hàng/gửi).`
      );
    },
    onError: (err) => {
      void message.error((err as Error).message);
    },
  });

  const allClasses = classesQuery.data ?? [];
  const allowedClasses =
    access.isHomeroomScopedOnly && access.homeroomClassIds.length > 0
      ? allClasses.filter((c) => access.homeroomClassIds.includes(c.id))
      : allClasses;

  const scopeOptions = [
    ...(access.canSendSchoolWide
      ? [{ value: 'SCHOOL_WIDE', label: 'Toàn trường (Tất cả phụ huynh)' }]
      : []),
    ...allowedClasses.map((c) => ({
      value: String(c.id),
      label: `Lớp ${c.name}`,
    })),
    ...(allowedClasses.length === 0 && access.homeroomClassIds.length > 0
      ? access.homeroomClassIds.map((id) => ({
          value: String(id),
          label: `Lớp chủ nhiệm #${id}`,
        }))
      : []),
  ];

  const defaultScopeTarget = access.canSendSchoolWide
    ? 'SCHOOL_WIDE'
    : scopeOptions[0]?.value ?? '';

  const handleDispatch = (values: AnnouncementFormValues) => {
    const target = values.scopeTarget || defaultScopeTarget;
    const isSchoolWide = target === 'SCHOOL_WIDE';
    const numericClassId = !isSchoolWide && target ? Number(target) : null;

    if (!isSchoolWide && (!numericClassId || !Number.isFinite(numericClassId))) {
      void message.warning('Vui lòng chọn lớp học nhận thông báo.');
      return;
    }

    sendMutation.mutate({
      schoolWide: isSchoolWide,
      classId: isSchoolWide ? null : numericClassId,
      eventType: values.eventType,
      title: values.title.trim(),
      body: values.body.trim(),
      channels: values.channels,
      respectQuietHours: values.respectQuietHours,
    });
  };

  const columns: ColumnsType<MultiChannelDeliveryLogDto> = [
    {
      title: 'Thời gian',
      key: 'time',
      width: 155,
      render: (_, r) => (
        <div style={{ fontSize: 12.5 }}>
          <div>{formatNotificationTime(r.sentAt ?? r.queuedAt)}</div>
          {r.readAt && (
            <div style={{ color: '#0B57D0', fontSize: 11.5 }}>
              Đã đọc: {formatNotificationTime(r.readAt)}
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Sự kiện',
      dataIndex: 'eventType',
      key: 'eventType',
      width: 175,
      render: (val: string) => <Tag color={getEventTypeColor(val)}>{getEventTypeLabel(val)}</Tag>,
    },
    {
      title: 'Người nhận / Lớp',
      key: 'recipient',
      width: 195,
      render: (_, r) => (
        <div>
          <div style={{ fontWeight: 600, color: '#173B5B' }}>{r.recipientName}</div>
          <div style={{ fontSize: 12, color: '#64748B' }}>
            {r.studentName ? `HS: ${r.studentName}` : 'Phụ huynh'}
            {r.className ? ` · Lớp ${r.className}` : ''}
          </div>
          {r.recipientContact && (
            <div style={{ fontSize: 11.5, color: '#64748B' }}>{r.recipientContact}</div>
          )}
        </div>
      ),
    },
    {
      title: 'Kênh gửi',
      dataIndex: 'channel',
      key: 'channel',
      width: 190,
      render: (val: string) => <Tag color={getChannelColor(val)}>{getChannelLabel(val)}</Tag>,
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      width: 150,
      render: (val: string, r) => (
        <div>
          <Tag color={getDeliveryStatusColor(val)}>{getDeliveryStatusLabel(val)}</Tag>
          {r.errorMessage && (
            <div style={{ fontSize: 11.5, color: '#DC2626', marginTop: 2 }}>{r.errorMessage}</div>
          )}
        </div>
      ),
    },
    {
      title: 'Nội dung tóm tắt',
      key: 'summary',
      render: (_, r) => (
        <div style={{ minWidth: 180 }}>
          <div style={{ fontWeight: 600, color: '#1E293B' }}>{r.title}</div>
          {r.summary && (
            <Typography.Text style={{ fontSize: 12.5, color: '#475569' }}>
              {r.summary}
            </Typography.Text>
          )}
        </div>
      ),
    },
  ];

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%', minWidth: 0 }}>
      <Alert
        type="info"
        showIcon
        data-testid="delivery-simulated-disclaimer"
        message="Chế độ giả lập hàng đợi SMS & Zalo OA Nhà trường"
        description={SIMULATED_CHANNEL_DISCLAIMER}
      />

      <Card
        title="Gửi thông báo tới Phụ huynh học sinh"
        style={{ minWidth: 0, maxWidth: '100%' }}
      >
        <Form<AnnouncementFormValues>
          form={form}
          layout="vertical"
          initialValues={{
            scopeTarget: defaultScopeTarget,
            eventType: 'GENERAL_ANNOUNCEMENT',
            channels: ['IN_APP', 'EMAIL', 'SMS_SIMULATED', 'ZALO_SIMULATED'],
            respectQuietHours: true,
          }}
          onFinish={handleDispatch}
        >
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(240px, 100%), 1fr))',
              gap: 12,
            }}
          >
            <Form.Item
              name="scopeTarget"
              label="Phạm vi phụ huynh nhận"
              rules={[{ required: true, message: 'Vui lòng chọn phạm vi nhận thông báo' }]}
            >
              <Select
                aria-label="Chọn phạm vi gửi thông báo"
                loading={classesQuery.isLoading}
                placeholder={
                  access.canSendSchoolWide ? 'Chọn toàn trường hoặc lớp học' : 'Chọn lớp chủ nhiệm'
                }
                options={scopeOptions}
              />
            </Form.Item>

            <Form.Item
              name="eventType"
              label="Nhóm sự kiện thông báo"
              rules={[{ required: true, message: 'Vui lòng chọn loại sự kiện' }]}
            >
              <Select
                aria-label="Loại sự kiện gửi thông báo"
                options={NOTIFICATION_EVENT_ORDER.map((code) => ({
                  value: code,
                  label: NOTIFICATION_EVENT_LABELS[code],
                }))}
              />
            </Form.Item>
          </div>

          <Form.Item
            name="channels"
            label="Kênh gửi kích hoạt (tôn trọng cài đặt nhận tin của từng Phụ huynh)"
            rules={[{ required: true, message: 'Vui lòng chọn ít nhất 1 kênh gửi' }]}
          >
            <Checkbox.Group
              options={NOTIFICATION_CHANNEL_ORDER.map((ch) => ({
                value: ch,
                label: NOTIFICATION_CHANNEL_LABELS[ch],
                disabled: ch === 'IN_APP',
              }))}
            />
          </Form.Item>

          <Form.Item
            name="title"
            label="Tiêu đề thông báo"
            rules={[
              { required: true, whitespace: true, message: 'Vui lòng nhập tiêu đề thông báo' },
              { max: 180, message: 'Tiêu đề tối đa 180 ký tự' },
            ]}
          >
            <Input
              aria-label="Tiêu đề thông báo gửi phụ huynh"
              placeholder="Ví dụ: Mời họp phụ huynh sơ kết Học kỳ I lớp 12A1"
            />
          </Form.Item>

          <Form.Item
            name="body"
            label="Nội dung chi tiết gửi phụ huynh"
            rules={[
              { required: true, whitespace: true, message: 'Vui lòng nhập nội dung thông báo' },
              { max: 1500, message: 'Nội dung tối đa 1500 ký tự' },
            ]}
          >
            <Input.TextArea
              aria-label="Nội dung chi tiết gửi phụ huynh"
              rows={3}
              placeholder="Nhập nội dung thông báo rõ ràng về thời gian, địa điểm hoặc lưu ý phối hợp gia đình - nhà trường..."
            />
          </Form.Item>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
            }}
          >
            <Form.Item name="respectQuietHours" valuePropName="checked" style={{ marginBottom: 0 }}>
              <Checkbox>Tôn trọng khung giờ yên tĩnh ban đêm của Phụ huynh</Checkbox>
            </Form.Item>

            <Button type="primary" htmlType="submit" loading={sendMutation.isPending}>
              Phát hành thông báo đa kênh
            </Button>
          </div>
        </Form>

        {lastDispatchResult && (
          <Alert
            style={{ marginTop: 12 }}
            type="success"
            showIcon
            data-testid="dispatch-result-banner"
            message={`Kết quả phát hành: ${lastDispatchResult.recipientCount} phụ huynh trong phạm vi · Đã xếp hàng/gửi: ${lastDispatchResult.queuedCount + lastDispatchResult.sentCount} lượt · Chống gửi trùng: ${lastDispatchResult.dedupedCount} lượt.`}
          />
        )}
      </Card>

      <Card
        title="Hàng đợi & Nhật ký gửi đa kênh"
        style={{ minWidth: 0, maxWidth: '100%' }}
        extra={
          <Button
            size="small"
            onClick={() => void deliveriesQuery.refetch()}
            loading={deliveriesQuery.isFetching}
          >
            Làm mới nhật ký
          </Button>
        }
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 8,
            marginBottom: 14,
          }}
        >
          <Select
            aria-label="Lọc kênh gửi"
            style={{ width: 'min(220px, 100%)' }}
            value={channelFilter}
            options={CHANNEL_FILTER_OPTIONS}
            onChange={(v) => {
              setChannelFilter(v);
              setPage(1);
            }}
          />

          <Select
            aria-label="Lọc trạng thái gửi"
            style={{ width: 'min(200px, 100%)' }}
            value={statusFilter}
            options={DELIVERY_STATUS_FILTER_OPTIONS}
            onChange={(v) => {
              setStatusFilter(v);
              setPage(1);
            }}
          />

          <Select
            aria-label="Lọc sự kiện nhật ký"
            style={{ width: 'min(220px, 100%)' }}
            value={eventFilter}
            options={EVENT_TYPE_FILTER_OPTIONS}
            onChange={(v) => {
              setEventFilter(v);
              setPage(1);
            }}
          />

          {allowedClasses.length > 0 && (
            <Select
              aria-label="Lọc lớp nhật ký"
              allowClear={!access.isHomeroomScopedOnly || allowedClasses.length > 1}
              placeholder="Tất cả lớp trong phạm vi"
              style={{ width: 'min(175px, 100%)' }}
              value={classFilter}
              options={allowedClasses.map((c) => ({
                value: c.id,
                label: `Lớp ${c.name}`,
              }))}
              onChange={(v) => {
                setClassFilter(v);
                setPage(1);
              }}
            />
          )}

          <Input.Search
            aria-label="Tìm người nhận hoặc nội dung"
            allowClear
            placeholder="Tìm tên phụ huynh, học sinh, tiêu đề..."
            style={{ width: 'min(260px, 100%)' }}
            onSearch={(val) => {
              setSearchKeyword(val);
              setPage(1);
            }}
          />
        </div>

        <AsyncStateView
          loading={deliveriesQuery.isLoading}
          error={deliveriesQuery.error}
          empty={(deliveriesQuery.data?.data ?? []).length === 0}
          emptyMessage="Chưa có bản ghi hàng đợi hoặc nhật ký gửi nào khớp bộ lọc."
          onRetry={() => void deliveriesQuery.refetch()}
        >
          <div style={{ width: '100%', maxWidth: '100%', overflowX: 'auto' }}>
            <Table<MultiChannelDeliveryLogDto>
              rowKey="id"
              size="small"
              columns={columns}
              dataSource={deliveriesQuery.data?.data ?? []}
              scroll={{ x: 880 }}
              pagination={{
                current: page,
                pageSize: 15,
                total: deliveriesQuery.data?.meta.totalElements ?? 0,
                showSizeChanger: false,
                onChange: setPage,
              }}
            />
          </div>
        </AsyncStateView>
      </Card>
    </Space>
  );
}
