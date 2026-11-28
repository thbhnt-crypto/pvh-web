import { useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Col,
  Progress,
  Row,
  Select,
  Space,
  Statistic,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useQuery } from '@tanstack/react-query';
import { AsyncStateView } from '@/components/common/AsyncStateView';
import type { NotificationModuleAccess } from './access';
import { thongBaoApi } from './api';
import {
  getChannelColor,
  getChannelLabel,
  getEventTypeColor,
  getEventTypeLabel,
  SIMULATED_CHANNEL_DISCLAIMER,
} from './labels';
import type {
  ChannelDeliveryStatItem,
  ClassReadStatItem,
  EventDeliveryStatItem,
} from './types';

interface NotificationStatsPanelProps {
  access: NotificationModuleAccess;
}

/**
 * Tab 4: Thống kê tỉ lệ đã gửi / phụ huynh đã đọc theo kênh (In-App, Email, SMS giả lập, Zalo giả lập),
 * theo loại sự kiện tự động và theo từng lớp học.
 */
export function NotificationStatsPanel({ access }: NotificationStatsPanelProps) {
  const [selectedClassId, setSelectedClassId] = useState<number | undefined>(
    access.isHomeroomScopedOnly && access.homeroomClassIds.length === 1
      ? access.homeroomClassIds[0]
      : undefined
  );

  const classesQuery = useQuery({
    queryKey: ['notifications', 'classes-options'],
    queryFn: thongBaoApi.listCurrentYearClasses,
  });

  const statsQuery = useQuery({
    queryKey: ['notifications', 'stats', selectedClassId],
    queryFn: () =>
      thongBaoApi.getStats({
        classId: selectedClassId,
      }),
  });

  const allClasses = classesQuery.data ?? [];
  const allowedClasses =
    access.isHomeroomScopedOnly && access.homeroomClassIds.length > 0
      ? allClasses.filter((c) => access.homeroomClassIds.includes(c.id))
      : allClasses;

  const stats = statsQuery.data;

  const channelColumns: ColumnsType<ChannelDeliveryStatItem> = [
    {
      title: 'Kênh liên lạc',
      dataIndex: 'channel',
      key: 'channel',
      width: 240,
      render: (ch: string) => <Tag color={getChannelColor(ch)}>{getChannelLabel(ch)}</Tag>,
    },
    {
      title: 'Tổng phát sinh',
      dataIndex: 'totalCount',
      key: 'totalCount',
      width: 115,
    },
    {
      title: 'Đang xếp hàng',
      dataIndex: 'queuedCount',
      key: 'queuedCount',
      width: 115,
    },
    {
      title: 'Đã gửi thành công',
      dataIndex: 'sentCount',
      key: 'sentCount',
      width: 135,
    },
    {
      title: 'Đã đọc',
      dataIndex: 'readCount',
      key: 'readCount',
      width: 95,
    },
    {
      title: 'Chống gửi trùng',
      dataIndex: 'dedupedCount',
      key: 'dedupedCount',
      width: 125,
    },
    {
      title: 'Tỉ lệ đã gửi',
      key: 'sentRate',
      width: 150,
      render: (_, r) => <Progress percent={r.sentRate} size="small" status="active" />,
    },
    {
      title: 'Tỉ lệ đã đọc',
      key: 'readRate',
      width: 150,
      render: (_, r) => (
        <Progress percent={r.readRate} size="small" strokeColor="#16A34A" />
      ),
    },
  ];

  const eventColumns: ColumnsType<EventDeliveryStatItem> = [
    {
      title: 'Loại sự kiện thông báo',
      dataIndex: 'eventType',
      key: 'eventType',
      width: 240,
      render: (ev: string) => <Tag color={getEventTypeColor(ev)}>{getEventTypeLabel(ev)}</Tag>,
    },
    {
      title: 'Số thông báo phát sinh',
      dataIndex: 'totalCount',
      key: 'totalCount',
      width: 150,
    },
    {
      title: 'Lượt đã gửi',
      dataIndex: 'sentCount',
      key: 'sentCount',
      width: 120,
    },
    {
      title: 'Lượt phụ huynh đã đọc',
      dataIndex: 'readCount',
      key: 'readCount',
      width: 150,
    },
    {
      title: 'Tỉ lệ đã đọc',
      key: 'readRate',
      width: 180,
      render: (_, r) => <Progress percent={r.readRate} size="small" />,
    },
  ];

  const classColumns: ColumnsType<ClassReadStatItem> = [
    {
      title: 'Lớp học',
      dataIndex: 'className',
      key: 'className',
      width: 120,
      render: (name: string) => <Typography.Text strong>{name}</Typography.Text>,
    },
    {
      title: 'Phụ huynh liên kết',
      dataIndex: 'guardianCount',
      key: 'guardianCount',
      width: 140,
    },
    {
      title: 'Tổng thông báo',
      dataIndex: 'totalNotifications',
      key: 'totalNotifications',
      width: 130,
    },
    {
      title: 'Đã gửi thành công',
      dataIndex: 'sentCount',
      key: 'sentCount',
      width: 140,
    },
    {
      title: 'Phụ huynh đã đọc',
      dataIndex: 'readCount',
      key: 'readCount',
      width: 140,
    },
    {
      title: 'Tỉ lệ phụ huynh đã đọc',
      key: 'readRate',
      width: 190,
      render: (_, r) => (
        <Progress percent={r.readRate} size="small" strokeColor="#0B57D0" />
      ),
    },
  ];

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%', minWidth: 0 }}>
      <Alert
        type="info"
        showIcon
        message="Ghi chú số liệu kênh giả lập"
        description={SIMULATED_CHANNEL_DISCLAIMER}
      />

      <Card
        title={
          stats?.academicYearName
            ? `Tổng quan gửi & đọc thông báo phụ huynh (${stats.academicYearName})`
            : 'Tổng quan gửi & đọc thông báo phụ huynh'
        }
        style={{ minWidth: 0, maxWidth: '100%' }}
        extra={
          <Space wrap>
            {allowedClasses.length > 0 && (
              <Select
                aria-label="Lọc lớp thống kê thông báo"
                allowClear={!access.isHomeroomScopedOnly || allowedClasses.length > 1}
                placeholder="Toàn bộ lớp trong phạm vi"
                style={{ width: 'min(200px, 100%)' }}
                value={selectedClassId}
                options={allowedClasses.map((c) => ({
                  value: c.id,
                  label: `Lớp ${c.name}`,
                }))}
                onChange={setSelectedClassId}
              />
            )}
            <Button
              size="small"
              onClick={() => void statsQuery.refetch()}
              loading={statsQuery.isFetching}
            >
              Làm mới thống kê
            </Button>
          </Space>
        }
      >
        <AsyncStateView
          loading={statsQuery.isLoading}
          error={statsQuery.error}
          onRetry={() => void statsQuery.refetch()}
        >
          {stats && (
            <Space direction="vertical" size="large" style={{ width: '100%', minWidth: 0 }}>
              <Row gutter={[12, 12]}>
                <Col xs={12} md={6}>
                  <Card size="small" style={{ backgroundColor: '#F8FAFC' }}>
                    <Statistic
                      title="Tổng sự kiện thông báo"
                      value={stats.totalGenerated}
                      suffix="tin"
                    />
                  </Card>
                </Col>
                <Col xs={12} md={6}>
                  <Card size="small" style={{ backgroundColor: '#F0FDF4' }}>
                    <Statistic
                      title="Đã gửi đa kênh"
                      value={stats.totalSent}
                      suffix={`(${stats.overallSentRate}%)`}
                    />
                  </Card>
                </Col>
                <Col xs={12} md={6}>
                  <Card size="small" style={{ backgroundColor: '#EFF6FF' }}>
                    <Statistic
                      title="Phụ huynh đã đọc"
                      value={stats.totalRead}
                      suffix={`(${stats.overallReadRate}%)`}
                    />
                  </Card>
                </Col>
                <Col xs={12} md={6}>
                  <Card size="small" style={{ backgroundColor: '#FAF5FF' }}>
                    <Statistic
                      title="Chống gửi trùng"
                      value={stats.totalDeduped}
                      suffix="lượt"
                    />
                  </Card>
                </Col>
              </Row>

              <div>
                <Typography.Title level={5} style={{ marginBottom: 8, color: '#173B5B' }}>
                  Tỉ lệ đã gửi & đã đọc theo từng kênh liên lạc
                </Typography.Title>
                <div style={{ width: '100%', maxWidth: '100%', overflowX: 'auto' }}>
                  <Table<ChannelDeliveryStatItem>
                    rowKey="channel"
                    size="small"
                    pagination={false}
                    columns={channelColumns}
                    dataSource={stats.byChannel}
                    scroll={{ x: 860 }}
                  />
                </div>
              </div>

              <div>
                <Typography.Title level={5} style={{ marginBottom: 8, color: '#173B5B' }}>
                  Tỉ lệ phụ huynh đã đọc theo loại sự kiện tự động
                </Typography.Title>
                <div style={{ width: '100%', maxWidth: '100%', overflowX: 'auto' }}>
                  <Table<EventDeliveryStatItem>
                    rowKey="eventType"
                    size="small"
                    pagination={false}
                    columns={eventColumns}
                    dataSource={stats.byEvent}
                    scroll={{ x: 760 }}
                  />
                </div>
              </div>

              {stats.byClass.length > 0 && (
                <div>
                  <Typography.Title level={5} style={{ marginBottom: 8, color: '#173B5B' }}>
                    Tỉ lệ phụ huynh đã đọc theo lớp học
                  </Typography.Title>
                  <div style={{ width: '100%', maxWidth: '100%', overflowX: 'auto' }}>
                    <Table<ClassReadStatItem>
                      rowKey="classId"
                      size="small"
                      pagination={{ pageSize: 12, showSizeChanger: false }}
                      columns={classColumns}
                      dataSource={stats.byClass}
                      scroll={{ x: 760 }}
                    />
                  </div>
                </div>
              )}
            </Space>
          )}
        </AsyncStateView>
      </Card>
    </Space>
  );
}
