import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Input,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
import { CheckCircle2, ClipboardCheck, Hammer, UserCheck, Wrench } from 'lucide-react';
import { useAuth } from '@/context/useAuth';
import { facilitiesApi } from './api';
import {
  AssignDamageTicketModal,
  CompleteDamageTicketModal,
  CreateDamageTicketModal,
} from './DamageTicketModals';
import {
  formatIllustrativeVnd,
  formatVietnameseDateTime,
  getMaintenancePriorityColor,
  getMaintenancePriorityLabel,
  getMaintenanceStatusColor,
  getMaintenanceStatusLabel,
  getMaintenanceStepIndex,
  MAINTENANCE_PRIORITY_SELECT_OPTIONS,
  MAINTENANCE_STATUS_SELECT_OPTIONS,
  sanitizeFacilityMessage,
} from './labels';
import type {
  AssignMaintenanceTicketPayload,
  CompleteMaintenanceTicketPayload,
  CreateMaintenanceTicketPayload,
  FacilityAssetDto,
  FacilityRoomDto,
  MaintenancePriority,
  MaintenanceTicketDto,
  MaintenanceTicketStatus,
} from './types';

export interface DamageReportWorkflowPanelProps {
  rooms: FacilityRoomDto[];
  assets: FacilityAssetDto[];
  canReportDamage: boolean;
  canAssignAndCompleteRepair: boolean;
  quickReportAsset?: FacilityAssetDto | null;
  onClearQuickReportAsset?: () => void;
}

const WORKFLOW_STEPS = [
  {
    step: 1,
    title: 'Bước 1: Báo hỏng',
    desc: 'Giáo viên / Cán bộ ghi nhận sự cố phòng hoặc thiết bị (Mới báo hỏng)',
  },
  {
    step: 2,
    title: 'Bước 2: Giao xử lý & Sửa chữa',
    desc: 'Văn phòng / Thiết bị phân công kỹ thuật viên khắc phục (Đã giao kỹ thuật → Đang sửa chữa)',
  },
  {
    step: 3,
    title: 'Bước 3: Hoàn thành & Nghiệm thu',
    desc: 'Lập biên bản nghiệm thu sửa chữa và cập nhật lại tình trạng tài sản (Đã hoàn thành)',
  },
] as const;

export const DamageReportWorkflowPanel: React.FC<DamageReportWorkflowPanelProps> = ({
  rooms,
  assets,
  canReportDamage,
  canAssignAndCompleteRepair,
  quickReportAsset,
  onClearQuickReportAsset,
}) => {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<MaintenanceTicketStatus | undefined>(undefined);
  const [priorityFilter, setPriorityFilter] = useState<MaintenancePriority | undefined>(undefined);
  const [roomFilter, setRoomFilter] = useState<number | undefined>(undefined);
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [assignTarget, setAssignTarget] = useState<MaintenanceTicketDto | null>(null);
  const [completeTarget, setCompleteTarget] = useState<MaintenanceTicketDto | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const isCreateModalOpen = createOpen || Boolean(quickReportAsset);

  const ticketsQuery = useQuery({
    queryKey: [
      'facilities',
      'maintenance-tickets',
      {
        status: statusFilter,
        priority: priorityFilter,
        roomId: roomFilter,
        q: keyword.trim() || undefined,
        page,
      },
    ],
    queryFn: () =>
      facilitiesApi.listMaintenanceTickets({
        status: statusFilter,
        priority: priorityFilter,
        roomId: roomFilter,
        q: keyword.trim() || undefined,
        page,
        size: 12,
      }),
    retry: false,
  });

  const createTicketMutation = useMutation({
    mutationFn: (payload: CreateMaintenanceTicketPayload) =>
      facilitiesApi.createMaintenanceTicket(payload),
    onSuccess: (created) => {
      setModalError(null);
      setCreateOpen(false);
      onClearQuickReportAsset?.();
      void queryClient.invalidateQueries({ queryKey: ['facilities'] });
      void message.success(`Đã gửi phiếu báo hỏng ${created.ticketCode}`);
    },
    onError: (err) => {
      setModalError(
        sanitizeFacilityMessage(
          err instanceof Error ? err.message : 'Không thể gửi phiếu báo hỏng.'
        )
      );
    },
  });

  const assignTicketMutation = useMutation({
    mutationFn: ({
      ticket,
      payload,
    }: {
      ticket: MaintenanceTicketDto;
      payload: AssignMaintenanceTicketPayload;
    }) =>
      facilitiesApi.assignMaintenanceTicket(ticket.id, {
        ...payload,
        assigneeId: payload.assigneeId ?? user?.id ?? 1,
      }),
    onSuccess: (updated) => {
      setModalError(null);
      setAssignTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['facilities'] });
      void message.success(
        `Phiếu ${updated.ticketCode}: ${getMaintenanceStatusLabel(updated.status)} (${updated.assigneeName ?? ''})`
      );
    },
    onError: (err) => {
      setModalError(
        sanitizeFacilityMessage(
          err instanceof Error ? err.message : 'Không thể giao xử lý phiếu báo hỏng.'
        )
      );
    },
  });

  const completeTicketMutation = useMutation({
    mutationFn: ({
      ticket,
      payload,
    }: {
      ticket: MaintenanceTicketDto;
      payload: CompleteMaintenanceTicketPayload;
    }) => facilitiesApi.completeMaintenanceTicket(ticket.id, payload),
    onSuccess: (updated) => {
      setModalError(null);
      setCompleteTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['facilities'] });
      void message.success(
        `Đã nghiệm thu hoàn thành phiếu ${updated.ticketCode} — ${getMaintenanceStatusLabel(updated.status)}`
      );
    },
    onError: (err) => {
      setModalError(
        sanitizeFacilityMessage(
          err instanceof Error ? err.message : 'Không thể hoàn tất nghiệm thu sửa chữa.'
        )
      );
    },
  });

  const tickets = ticketsQuery.data?.items ?? [];
  const totalTickets = ticketsQuery.data?.meta.totalElements ?? tickets.length;

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%', minWidth: 0 }}>
      {/* Quy trình 3 bước trực quan co giãn tốt trên cả màn hình 390px */}
      <div
        data-testid="damage-workflow-banner"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: 10,
        }}
      >
        {WORKFLOW_STEPS.map((item) => (
          <div
            key={item.step}
            style={{
              padding: '10px 12px',
              borderRadius: 8,
              background: '#F8FAFC',
              border: '1px solid #D9E1EA',
            }}
          >
            <div style={{ fontWeight: 700, color: '#173B5B', fontSize: 13 }}>{item.title}</div>
            <div style={{ fontSize: 12, color: '#475569', marginTop: 3 }}>{item.desc}</div>
          </div>
        ))}
      </div>

      <Card
        size="small"
        style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}
        styles={{ body: { padding: 12 } }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
            marginBottom: 12,
          }}
        >
          <Typography.Text strong>
            Sổ theo dõi báo hỏng & sửa chữa thiết bị ({totalTickets} phiếu)
          </Typography.Text>

          {canReportDamage && (
            <Button
              type="primary"
              danger
              icon={<Wrench size={16} />}
              onClick={() => {
                setModalError(null);
                setCreateOpen(true);
              }}
            >
              Gửi phiếu báo hỏng
            </Button>
          )}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <Input
            aria-label="Tìm kiếm phiếu báo hỏng"
            placeholder="Tìm theo mã phiếu, thiết bị, mô tả sự cố..."
            allowClear
            value={keyword}
            onChange={(e) => {
              setKeyword(e.target.value);
              setPage(1);
            }}
            style={{ flex: '1 1 210px', minWidth: 0 }}
          />
          <Select
            aria-label="Lọc báo hỏng theo trạng thái"
            allowClear
            placeholder="Tất cả trạng thái xử lý"
            value={statusFilter}
            onChange={(val) => {
              setStatusFilter(val);
              setPage(1);
            }}
            options={MAINTENANCE_STATUS_SELECT_OPTIONS}
            style={{ flex: '1 1 180px', minWidth: 0 }}
          />
          <Select
            aria-label="Lọc báo hỏng theo mức ưu tiên"
            allowClear
            placeholder="Tất cả mức độ ưu tiên"
            value={priorityFilter}
            onChange={(val) => {
              setPriorityFilter(val);
              setPage(1);
            }}
            options={MAINTENANCE_PRIORITY_SELECT_OPTIONS}
            style={{ flex: '1 1 170px', minWidth: 0 }}
          />
          <Select
            aria-label="Lọc báo hỏng theo phòng"
            allowClear
            placeholder="Tất cả phòng"
            value={roomFilter}
            onChange={(val) => {
              setRoomFilter(val);
              setPage(1);
            }}
            options={rooms.map((r) => ({ value: r.id, label: `${r.code} — ${r.name}` }))}
            style={{ flex: '1 1 190px', minWidth: 0 }}
          />
        </div>
      </Card>

      {ticketsQuery.error && (
        <Alert
          type="error"
          showIcon
          message="Không thể tải sổ phiếu báo hỏng từ máy chủ"
          description={sanitizeFacilityMessage(
            ticketsQuery.error instanceof Error
              ? ticketsQuery.error.message
              : 'Vui lòng thử lại sau.'
          )}
        />
      )}

      <Card
        style={{ borderRadius: 8, border: '1px solid #D9E1EA', minWidth: 0 }}
        styles={{ body: { padding: 12 } }}
      >
        <Table<MaintenanceTicketDto>
          rowKey="id"
          loading={ticketsQuery.isLoading}
          dataSource={tickets}
          scroll={{ x: 980 }}
          pagination={{
            current: page,
            pageSize: 12,
            total: totalTickets,
            showSizeChanger: false,
            onChange: setPage,
          }}
          columns={[
            {
              title: 'Mã phiếu & Ưu tiên',
              key: 'codePriority',
              width: 165,
              render: (_, t) => (
                <div>
                  <Typography.Text strong>{t.ticketCode}</Typography.Text>
                  <div style={{ marginTop: 4 }}>
                    <Tag color={getMaintenancePriorityColor(t.priority)}>
                      Ưu tiên: {getMaintenancePriorityLabel(t.priority)}
                    </Tag>
                  </div>
                  <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                    {formatVietnameseDateTime(t.reportedAt)}
                  </Typography.Text>
                </div>
              ),
            },
            {
              title: 'Thiết bị / Phòng & Sự cố',
              key: 'issue',
              width: 280,
              render: (_, t) => (
                <div>
                  <div style={{ fontWeight: 600, color: '#173B5B' }}>
                    {t.assetName
                      ? `${t.assetCode ? `${t.assetCode} — ` : ''}${t.assetName}`
                      : t.roomName ?? 'Hạng mục phòng học'}
                  </div>
                  {t.roomName && t.assetName && (
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      Vị trí: {t.roomCode ? `${t.roomCode} · ` : ''}
                      {t.roomName}
                    </Typography.Text>
                  )}
                  <div style={{ marginTop: 4, fontSize: 13 }}>{t.issueDescription}</div>
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    Người báo hỏng: {t.reporterName}
                  </Typography.Text>
                </div>
              ),
            },
            {
              title: 'Tiến độ xử lý (3 bước)',
              key: 'progress',
              width: 220,
              render: (_, t) => {
                const stepIdx = getMaintenanceStepIndex(t.status);
                return (
                  <Space direction="vertical" size={4}>
                    <Tag color={getMaintenanceStatusColor(t.status)}>
                      {getMaintenanceStatusLabel(t.status)}
                    </Tag>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      Bước hiện tại: {stepIdx + 1}/3
                    </Typography.Text>
                    {t.assigneeName && (
                      <div style={{ fontSize: 12 }}>
                        Người xử lý: <strong>{t.assigneeName}</strong>
                      </div>
                    )}
                  </Space>
                );
              },
            },
            {
              title: 'Biên bản nghiệm thu sửa chữa',
              key: 'acceptance',
              width: 240,
              render: (_, t) =>
                t.acceptanceRecord ? (
                  <div>
                    <div style={{ fontSize: 12, color: '#166534' }}>
                      <ClipboardCheck size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                      {t.acceptanceRecord}
                    </div>
                    {t.illustrativeRepairCost != null && t.illustrativeRepairCost > 0 && (
                      <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                        Chi phí vật tư (minh họa): {formatIllustrativeVnd(t.illustrativeRepairCost)}
                      </Typography.Text>
                    )}
                  </div>
                ) : (
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    Chưa nghiệm thu
                  </Typography.Text>
                ),
            },
            {
              title: 'Thao tác xử lý',
              key: 'actions',
              width: 195,
              render: (_, t) => {
                if (!canAssignAndCompleteRepair) {
                  return (
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      {t.status === 'COMPLETED' ? 'Đã hoàn tất' : 'Đang theo dõi'}
                    </Typography.Text>
                  );
                }

                return (
                  <Space size={6} wrap>
                    {t.status === 'REPORTED' && (
                      <Button
                        size="small"
                        type="primary"
                        icon={<UserCheck size={13} />}
                        onClick={() => {
                          setModalError(null);
                          setAssignTarget(t);
                        }}
                      >
                        Giao xử lý
                      </Button>
                    )}

                    {t.status === 'ASSIGNED' && (
                      <Button
                        size="small"
                        type="primary"
                        icon={<CheckCircle2 size={13} />}
                        onClick={() => {
                          setModalError(null);
                          setCompleteTarget(t);
                        }}
                      >
                        Hoàn thành
                      </Button>
                    )}

                    {t.status === 'IN_PROGRESS' && (
                      <Button
                        size="small"
                        type="primary"
                        icon={<Hammer size={13} />}
                        onClick={() => {
                          setModalError(null);
                          setCompleteTarget(t);
                        }}
                      >
                        Hoàn thành
                      </Button>
                    )}

                    {t.status === 'COMPLETED' && (
                      <Tag color="success">Đã nghiệm thu</Tag>
                    )}
                  </Space>
                );
              },
            },
          ]}
        />
      </Card>

      <CreateDamageTicketModal
        open={isCreateModalOpen}
        rooms={rooms}
        assets={assets}
        initialAsset={quickReportAsset}
        submitting={createTicketMutation.isPending}
        errorMessage={modalError}
        onCancel={() => {
          setCreateOpen(false);
          setModalError(null);
          onClearQuickReportAsset?.();
        }}
        onSubmit={async (payload) => {
          await createTicketMutation.mutateAsync(payload);
        }}
      />

      <AssignDamageTicketModal
        open={Boolean(assignTarget)}
        ticket={assignTarget}
        submitting={assignTicketMutation.isPending}
        errorMessage={modalError}
        onCancel={() => {
          setAssignTarget(null);
          setModalError(null);
        }}
        onSubmit={async (ticket, payload) => {
          await assignTicketMutation.mutateAsync({ ticket, payload });
        }}
      />

      <CompleteDamageTicketModal
        open={Boolean(completeTarget)}
        ticket={completeTarget}
        submitting={completeTicketMutation.isPending}
        errorMessage={modalError}
        onCancel={() => {
          setCompleteTarget(null);
          setModalError(null);
        }}
        onSubmit={async (ticket, payload) => {
          await completeTicketMutation.mutateAsync({ ticket, payload });
        }}
      />
    </Space>
  );
};
