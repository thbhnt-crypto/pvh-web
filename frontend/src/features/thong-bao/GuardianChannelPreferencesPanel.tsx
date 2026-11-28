import { useState } from 'react';
import {
  Alert,
  App,
  Button,
  Card,
  Descriptions,
  Divider,
  Empty,
  Input,
  List,
  Pagination,
  Select,
  Space,
  Switch,
  Tag,
  Typography,
} from 'antd';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AsyncStateView } from '@/components/common/AsyncStateView';
import { thongBaoApi } from './api';
import {
  CHANNEL_FILTER_OPTIONS,
  formatNotificationTime,
  getChannelColor,
  getChannelLabel,
  getDeliveryStatusColor,
  getDeliveryStatusLabel,
  getEventTypeColor,
  getEventTypeLabel,
  NOTIFICATION_EVENT_DESCRIPTIONS,
  NOTIFICATION_EVENT_LABELS,
  NOTIFICATION_EVENT_ORDER,
  SIMULATED_CHANNEL_DISCLAIMER,
} from './labels';
import type {
  EventChannelPreferenceItem,
  NotificationEventType,
  NotificationPreferenceDto,
  UpdateNotificationPreferencePayload,
} from './types';

function toEditablePayload(dto: NotificationPreferenceDto): UpdateNotificationPreferencePayload {
  const byEvent = new Map<NotificationEventType, EventChannelPreferenceItem>(
    dto.preferences.map((p) => [p.eventType, p])
  );
  return {
    emailMasterEnabled: dto.emailMasterEnabled,
    smsSimulatedMasterEnabled: dto.smsSimulatedMasterEnabled,
    zaloSimulatedMasterEnabled: dto.zaloSimulatedMasterEnabled,
    quietHoursEnabled: dto.quietHoursEnabled,
    quietHoursStart: dto.quietHoursStart ?? '21:30',
    quietHoursEnd: dto.quietHoursEnd ?? '06:30',
    simulatedPhone: dto.simulatedPhone ?? null,
    simulatedZaloId: dto.simulatedZaloId ?? null,
    preferences: NOTIFICATION_EVENT_ORDER.map(
      (ev) =>
        byEvent.get(ev) ?? {
          eventType: ev,
          inAppEnabled: true,
          emailEnabled: true,
          smsSimulatedEnabled: false,
          zaloSimulatedEnabled: false,
        }
    ),
    version: dto.version,
  };
}

/**
 * Tab dành riêng cho Phụ huynh (`guardian`):
 * Bật/tắt nhận thông báo qua Email (Mailpit), SMS giả lập, Zalo OA giả lập theo loại sự kiện,
 * cấu hình khung giờ yên tĩnh và tra cứu lịch sử tin nhắn đã gửi tới mình.
 */
export function GuardianChannelPreferencesPanel() {
  const { message } = App.useApp();
  const qc = useQueryClient();

  const [draft, setDraft] = useState<UpdateNotificationPreferencePayload | null>(null);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyChannel, setHistoryChannel] = useState<string>('ALL');

  const prefsQuery = useQuery({
    queryKey: ['notifications', 'preferences'],
    queryFn: thongBaoApi.getPreferences,
  });

  const myDeliveriesQuery = useQuery({
    queryKey: ['notifications', 'my-deliveries', historyPage, historyChannel],
    queryFn: () =>
      thongBaoApi.listDeliveries({
        page: historyPage,
        size: 10,
        channel: historyChannel !== 'ALL' ? historyChannel : undefined,
        mine: true,
      }),
  });

  const saveMutation = useMutation({
    mutationFn: (payload: UpdateNotificationPreferencePayload) =>
      thongBaoApi.updatePreferences(payload),
    onSuccess: (updated) => {
      qc.setQueryData(['notifications', 'preferences'], updated);
      void qc.invalidateQueries({ queryKey: ['notifications', 'preferences'] });
      void qc.invalidateQueries({ queryKey: ['notifications', 'my-deliveries'] });
      setDraft(null);
      void message.success('Đã lưu cài đặt kênh nhận thông báo thành công.');
    },
    onError: (err) => {
      void message.error((err as Error).message);
    },
  });

  const serverPrefs = prefsQuery.data;
  const activeForm = draft ?? (serverPrefs ? toEditablePayload(serverPrefs) : null);

  const updateEventToggle = (
    eventType: NotificationEventType,
    field: 'emailEnabled' | 'smsSimulatedEnabled' | 'zaloSimulatedEnabled',
    checked: boolean
  ) => {
    if (!activeForm) return;
    const nextPrefs = activeForm.preferences.map((item) =>
      item.eventType === eventType ? { ...item, [field]: checked } : item
    );
    setDraft({
      ...activeForm,
      emailMasterEnabled:
        field === 'emailEnabled' && checked
          ? true
          : nextPrefs.some((p) => p.emailEnabled)
            ? activeForm.emailMasterEnabled
            : false,
      smsSimulatedMasterEnabled:
        field === 'smsSimulatedEnabled' && checked
          ? true
          : nextPrefs.some((p) => p.smsSimulatedEnabled)
            ? activeForm.smsSimulatedMasterEnabled
            : false,
      zaloSimulatedMasterEnabled:
        field === 'zaloSimulatedEnabled' && checked
          ? true
          : nextPrefs.some((p) => p.zaloSimulatedEnabled)
            ? activeForm.zaloSimulatedMasterEnabled
            : false,
      preferences: nextPrefs,
    });
  };

  const toggleMasterChannel = (
    channelField: 'emailMasterEnabled' | 'smsSimulatedMasterEnabled' | 'zaloSimulatedMasterEnabled',
    checked: boolean
  ) => {
    if (!activeForm) return;
    const itemKey =
      channelField === 'emailMasterEnabled'
        ? 'emailEnabled'
        : channelField === 'smsSimulatedMasterEnabled'
          ? 'smsSimulatedEnabled'
          : 'zaloSimulatedEnabled';

    setDraft({
      ...activeForm,
      [channelField]: checked,
      preferences: activeForm.preferences.map((item) => ({
        ...item,
        [itemKey]: checked,
      })),
    });
  };

  const handleSave = () => {
    if (!activeForm) return;
    saveMutation.mutate(activeForm);
  };

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%', minWidth: 0 }}>
      <Alert
        type="info"
        showIcon
        data-testid="guardian-simulated-disclaimer"
        message="Thông tin vận hành kênh liên lạc đa kênh"
        description={SIMULATED_CHANNEL_DISCLAIMER}
      />

      <Card
        title="Cài đặt kênh nhận thông báo của Phụ huynh"
        style={{ minWidth: 0, maxWidth: '100%' }}
        extra={
          <Space wrap>
            {draft !== null && (
              <Button
                disabled={saveMutation.isPending}
                onClick={() => setDraft(null)}
              >
                Hoàn tác thay đổi
              </Button>
            )}
            <Button
              type="primary"
              loading={saveMutation.isPending}
              disabled={!activeForm}
              onClick={handleSave}
            >
              Lưu cài đặt kênh nhận
            </Button>
          </Space>
        }
      >
        <AsyncStateView
          loading={prefsQuery.isLoading}
          error={prefsQuery.error}
          onRetry={() => void prefsQuery.refetch()}
        >
          {activeForm && (
            <Space direction="vertical" size="middle" style={{ width: '100%', minWidth: 0 }}>
              <Descriptions
                bordered
                size="small"
                column={{ xs: 1, sm: 2, md: 3 }}
                styles={{ label: { fontWeight: 600 } }}
              >
                <Descriptions.Item label="Thư điện tử (Mailpit)">
                  {serverPrefs?.emailAddress || 'Theo tài khoản đăng ký'}
                </Descriptions.Item>
                <Descriptions.Item label="Số SMS giả lập">
                  <Input
                    aria-label="Số điện thoại nhận SMS giả lập"
                    size="small"
                    placeholder="Ví dụ: 0909123456"
                    value={activeForm.simulatedPhone ?? ''}
                    style={{ maxWidth: 210 }}
                    onChange={(e) =>
                      setDraft({
                        ...activeForm,
                        simulatedPhone: e.target.value,
                      })
                    }
                  />
                </Descriptions.Item>
                <Descriptions.Item label="Tài khoản Zalo OA giả lập">
                  <Input
                    aria-label="Định danh nhận Zalo OA giả lập"
                    size="small"
                    placeholder="Ví dụ: zalo_ph_0337"
                    value={activeForm.simulatedZaloId ?? ''}
                    style={{ maxWidth: 210 }}
                    onChange={(e) =>
                      setDraft({
                        ...activeForm,
                        simulatedZaloId: e.target.value,
                      })
                    }
                  />
                </Descriptions.Item>
                {serverPrefs?.linkedStudentNames && serverPrefs.linkedStudentNames.length > 0 && (
                  <Descriptions.Item label="Học sinh liên kết" span={3}>
                    {serverPrefs.linkedStudentNames.join(', ')}
                  </Descriptions.Item>
                )}
              </Descriptions>

              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 12,
                  padding: '12px 14px',
                  borderRadius: 8,
                  backgroundColor: '#F8FAFC',
                  border: '1px solid #E2E8F0',
                }}
              >
                <Space>
                  <Switch
                    aria-label="Hộp thư trong hệ thống (luôn bật)"
                    checked={true}
                    disabled
                  />
                  <div>
                    <Typography.Text strong>Hộp thư trong hệ thống (Luôn bật)</Typography.Text>
                    <div style={{ fontSize: 11.5, color: '#64748B' }}>
                      Công tắc bị khóa để bảo đảm luôn nhận thông báo khẩn từ phòng y tế và chuyên cần.
                    </div>
                  </div>
                </Space>

                <Space>
                  <Switch
                    aria-label="Bật toàn bộ kênh Thư điện tử"
                    checked={activeForm.emailMasterEnabled}
                    onChange={(checked) => toggleMasterChannel('emailMasterEnabled', checked)}
                  />
                  <Typography.Text strong>Thư điện tử (Email / Mailpit)</Typography.Text>
                </Space>

                <Space>
                  <Switch
                    aria-label="Bật toàn bộ kênh SMS giả lập"
                    checked={activeForm.smsSimulatedMasterEnabled}
                    onChange={(checked) =>
                      toggleMasterChannel('smsSimulatedMasterEnabled', checked)
                    }
                  />
                  <Typography.Text strong>Tin nhắn SMS (Kênh giả lập có nhật ký)</Typography.Text>
                </Space>

                <Space>
                  <Switch
                    aria-label="Bật toàn bộ kênh Zalo OA giả lập"
                    checked={activeForm.zaloSimulatedMasterEnabled}
                    onChange={(checked) =>
                      toggleMasterChannel('zaloSimulatedMasterEnabled', checked)
                    }
                  />
                  <Typography.Text strong>
                    Zalo OA Nhà trường (Kênh giả lập có nhật ký)
                  </Typography.Text>
                </Space>
              </div>

              <Divider orientation="left" style={{ margin: '4px 0' }}>
                Tùy chọn kênh nhận theo từng loại sự kiện học đường
              </Divider>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {activeForm.preferences.map((pref) => {
                  const evLabel = NOTIFICATION_EVENT_LABELS[pref.eventType];
                  return (
                    <div
                      key={pref.eventType}
                      data-testid={`pref-row-${pref.eventType}`}
                      style={{
                        border: '1px solid #E2E8F0',
                        borderRadius: 8,
                        padding: '12px 14px',
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                      }}
                    >
                      <div style={{ flex: '1 1 240px', minWidth: 0 }}>
                        <Space size={8} wrap>
                          <Tag color={getEventTypeColor(pref.eventType)}>{evLabel}</Tag>
                          <Tag color="blue">Hộp thư trong hệ thống: Luôn bật</Tag>
                        </Space>
                        <div style={{ fontSize: 12.5, color: '#64748B', marginTop: 4 }}>
                          {NOTIFICATION_EVENT_DESCRIPTIONS[pref.eventType]}
                        </div>
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          flexWrap: 'wrap',
                          gap: 14,
                          alignItems: 'center',
                        }}
                      >
                        <Space size={6}>
                          <Switch
                            size="small"
                            aria-label={`Nhận Email cho ${evLabel}`}
                            checked={pref.emailEnabled}
                            onChange={(checked) =>
                              updateEventToggle(pref.eventType, 'emailEnabled', checked)
                            }
                          />
                          <span style={{ fontSize: 13 }}>Email</span>
                        </Space>

                        <Space size={6}>
                          <Switch
                            size="small"
                            aria-label={`Nhận SMS giả lập cho ${evLabel}`}
                            checked={pref.smsSimulatedEnabled}
                            onChange={(checked) =>
                              updateEventToggle(pref.eventType, 'smsSimulatedEnabled', checked)
                            }
                          />
                          <span style={{ fontSize: 13 }}>SMS giả lập</span>
                        </Space>

                        <Space size={6}>
                          <Switch
                            size="small"
                            aria-label={`Nhận Zalo giả lập cho ${evLabel}`}
                            checked={pref.zaloSimulatedEnabled}
                            onChange={(checked) =>
                              updateEventToggle(pref.eventType, 'zaloSimulatedEnabled', checked)
                            }
                          />
                          <span style={{ fontSize: 13 }}>Zalo OA giả lập</span>
                        </Space>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div
                style={{
                  border: '1px solid #E2E8F0',
                  borderRadius: 8,
                  padding: '12px 14px',
                  backgroundColor: '#FAFCFF',
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <div style={{ flex: '1 1 240px', minWidth: 0 }}>
                  <Space size={8}>
                    <Switch
                      aria-label="Bật khung giờ yên tĩnh ban đêm"
                      checked={activeForm.quietHoursEnabled}
                      onChange={(checked) =>
                        setDraft({ ...activeForm, quietHoursEnabled: checked })
                      }
                    />
                    <Typography.Text strong>Khung giờ yên tĩnh ban đêm</Typography.Text>
                  </Space>
                  <div style={{ fontSize: 12.5, color: '#64748B', marginTop: 4 }}>
                    Tạm hoãn gửi SMS/Zalo giả lập định kỳ vào ban đêm (trừ trường hợp khẩn cấp tại phòng y tế).
                  </div>
                </div>

                {activeForm.quietHoursEnabled && (
                  <Space wrap>
                    <span style={{ fontSize: 13 }}>Từ:</span>
                    <Input
                      aria-label="Giờ bắt đầu yên tĩnh"
                      type="time"
                      size="small"
                      style={{ width: 115 }}
                      value={activeForm.quietHoursStart ?? '21:30'}
                      onChange={(e) =>
                        setDraft({ ...activeForm, quietHoursStart: e.target.value })
                      }
                    />
                    <span style={{ fontSize: 13 }}>Đến:</span>
                    <Input
                      aria-label="Giờ kết thúc yên tĩnh"
                      type="time"
                      size="small"
                      style={{ width: 115 }}
                      value={activeForm.quietHoursEnd ?? '06:30'}
                      onChange={(e) =>
                        setDraft({ ...activeForm, quietHoursEnd: e.target.value })
                      }
                    />
                  </Space>
                )}
              </div>
            </Space>
          )}
        </AsyncStateView>
      </Card>

      <Card
        title="Lịch sử tin nhắn đa kênh đã gửi tới tôi"
        style={{ minWidth: 0, maxWidth: '100%' }}
        extra={
          <Select
            aria-label="Lọc kênh lịch sử cá nhân"
            style={{ width: 'min(240px, 100%)' }}
            value={historyChannel}
            options={CHANNEL_FILTER_OPTIONS}
            onChange={(v) => {
              setHistoryChannel(v);
              setHistoryPage(1);
            }}
          />
        }
      >
        <AsyncStateView
          loading={myDeliveriesQuery.isLoading}
          error={myDeliveriesQuery.error}
          onRetry={() => void myDeliveriesQuery.refetch()}
        >
          <List
            locale={{
              emptyText: (
                <Empty description="Chưa có nhật ký tin nhắn đa kênh nào gửi tới tài khoản của quý phụ huynh." />
              ),
            }}
            dataSource={myDeliveriesQuery.data?.data ?? []}
            renderItem={(log) => (
              <List.Item style={{ padding: '12px 4px' }}>
                <div style={{ width: '100%', minWidth: 0 }}>
                  <Space size={[6, 6]} wrap style={{ marginBottom: 4 }}>
                    <Tag color={getChannelColor(log.channel)}>{getChannelLabel(log.channel)}</Tag>
                    <Tag color={getEventTypeColor(log.eventType)}>
                      {getEventTypeLabel(log.eventType)}
                    </Tag>
                    <Tag color={getDeliveryStatusColor(log.status)}>
                      {getDeliveryStatusLabel(log.status)}
                    </Tag>
                    {log.studentName && <Tag>Học sinh: {log.studentName}</Tag>}
                  </Space>
                  <div style={{ fontWeight: 600, color: '#173B5B', wordBreak: 'break-word' }}>
                    {log.title}
                  </div>
                  {log.summary && (
                    <div style={{ fontSize: 13, color: '#475569', marginTop: 2, wordBreak: 'break-word' }}>
                      {log.summary}
                    </div>
                  )}
                  <div style={{ fontSize: 12, color: '#64748B', marginTop: 4 }}>
                    Thời gian xử lý: {formatNotificationTime(log.sentAt ?? log.queuedAt)}
                    {log.recipientContact ? ` · Đích nhận: ${log.recipientContact}` : ''}
                  </div>
                </div>
              </List.Item>
            )}
          />
          <div style={{ marginTop: 12, display: 'flex', justifyContent: 'flex-end' }}>
            <Pagination
              current={historyPage}
              pageSize={10}
              total={myDeliveriesQuery.data?.meta.totalElements ?? 0}
              onChange={setHistoryPage}
              showSizeChanger={false}
            />
          </div>
        </AsyncStateView>
      </Card>
    </Space>
  );
}
