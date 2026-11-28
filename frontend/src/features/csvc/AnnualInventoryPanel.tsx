import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Space,
  Statistic,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
import { ClipboardList, FileCheck2, PlusCircle, Save } from 'lucide-react';
import { facilitiesApi } from './api';
import {
  formatVietnameseDate,
  formatVietnameseDateTime,
  getAssetCategoryLabel,
  getInventoryReconciliationColor,
  getInventoryReconciliationLabel,
  getInventorySessionStatusColor,
  getInventorySessionStatusLabel,
  INVENTORY_RECONCILIATION_OPTIONS,
  sanitizeFacilityMessage,
} from './labels';
import type {
  AssetInventoryItemDto,
  CreateInventorySessionPayload,
  InventoryReconciliationStatus,
  UpdateInventoryItemInput,
} from './types';

const DEFAULT_INVENTORY_DATE = '2026-11-28';

interface DraftRowEdit {
  actualQuantity: number;
  damagedQuantity: number;
  reconciliationStatus: InventoryReconciliationStatus;
  note: string;
}

export interface AnnualInventoryPanelProps {
  canManageInventory: boolean;
  academicYearId?: number;
}

export const AnnualInventoryPanel: React.FC<AnnualInventoryPanelProps> = ({
  canManageInventory,
  academicYearId,
}) => {
  const queryClient = useQueryClient();

  const [selectedSessionId, setSelectedSessionId] = useState<number | undefined>(undefined);
  const [reconciliationFilter, setReconciliationFilter] = useState<
    InventoryReconciliationStatus | undefined
  >(undefined);
  const [draftEdits, setDraftEdits] = useState<Record<number, DraftRowEdit>>({});

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [finalizeModalOpen, setFinalizeModalOpen] = useState(false);
  const [conclusionNote, setConclusionNote] = useState(
    'Đã đối chiếu thực tế toàn bộ phòng học và phòng chức năng; thống nhất lập danh sách bảo trì và đề xuất thanh lý theo quy định.'
  );

  const [createForm] = Form.useForm<CreateInventorySessionPayload>();

  const sessionsQuery = useQuery({
    queryKey: ['facilities', 'inventories', academicYearId],
    queryFn: () => facilitiesApi.listInventorySessions(academicYearId),
    enabled: academicYearId !== undefined,
    retry: false,
  });

  const sessions = sessionsQuery.data ?? [];
  const activeSessionId = selectedSessionId ?? sessions[0]?.id;

  const sessionDetailQuery = useQuery({
    queryKey: ['facilities', 'inventory-detail', activeSessionId],
    queryFn: () => facilitiesApi.getInventorySession(activeSessionId!),
    enabled: Boolean(activeSessionId),
    retry: false,
  });

  const activeSession =
    sessionDetailQuery.data ?? sessions.find((s) => s.id === activeSessionId) ?? null;

  const createSessionMutation = useMutation({
    mutationFn: (payload: CreateInventorySessionPayload) =>
      facilitiesApi.createInventorySession(payload),
    onSuccess: (created) => {
      setCreateModalOpen(false);
      setSelectedSessionId(created.id);
      void queryClient.invalidateQueries({ queryKey: ['facilities'] });
      void message.success(`Đã lập đợt kiểm kê ${created.sessionCode}`);
    },
    onError: (err) => {
      void message.error(
        sanitizeFacilityMessage(
          err instanceof Error ? err.message : 'Không thể tạo đợt kiểm kê mới.'
        )
      );
    },
  });

  const saveItemsMutation = useMutation({
    mutationFn: (items: UpdateInventoryItemInput[]) =>
      facilitiesApi.updateInventoryItems(activeSession!.id, {
        items,
        version: activeSession?.version,
      }),
    onSuccess: () => {
      setDraftEdits({});
      void queryClient.invalidateQueries({ queryKey: ['facilities'] });
      void message.success('Đã lưu số liệu đối chiếu kiểm kê thực tế.');
    },
    onError: (err) => {
      void message.error(
        sanitizeFacilityMessage(
          err instanceof Error ? err.message : 'Không thể lưu dòng kiểm kê.'
        )
      );
    },
  });

  const finalizeMutation = useMutation({
    mutationFn: () =>
      facilitiesApi.finalizeInventorySession(activeSession!.id, {
        conclusionNote: conclusionNote.trim(),
        version: activeSession?.version,
      }),
    onSuccess: (finalized) => {
      setFinalizeModalOpen(false);
      setDraftEdits({});
      void queryClient.invalidateQueries({ queryKey: ['facilities'] });
      void message.success(
        `Đã chốt biên bản kiểm kê ${finalized.sessionCode} (${getInventorySessionStatusLabel(finalized.status)})`
      );
    },
    onError: (err) => {
      void message.error(
        sanitizeFacilityMessage(
          err instanceof Error ? err.message : 'Không thể chốt biên bản kiểm kê.'
        )
      );
    },
  });

  const isEditable =
    canManageInventory && activeSession != null && activeSession.status === 'IN_PROGRESS';

  const getRowState = (item: AssetInventoryItemDto): DraftRowEdit =>
    draftEdits[item.id] ?? {
      actualQuantity: item.actualQuantity,
      damagedQuantity: item.damagedQuantity,
      reconciliationStatus: item.reconciliationStatus,
      note: item.note ?? '',
    };

  const updateRowDraft = (item: AssetInventoryItemDto, patch: Partial<DraftRowEdit>) => {
    const current = getRowState(item);
    const next: DraftRowEdit = { ...current, ...patch };

    if ('actualQuantity' in patch || 'damagedQuantity' in patch) {
      if (next.actualQuantity < item.bookQuantity) {
        next.reconciliationStatus = 'MISSING';
      } else if (next.damagedQuantity > 0) {
        next.reconciliationStatus = 'NEW_DAMAGE';
      } else {
        next.reconciliationStatus = 'MATCHED';
      }
    }

    setDraftEdits((prev) => ({
      ...prev,
      [item.id]: next,
    }));
  };

  const handleSaveDrafts = () => {
    if (!activeSession) return;
    const payloadItems: UpdateInventoryItemInput[] = Object.entries(draftEdits).map(
      ([idStr, edit]) => {
        const itemId = Number(idStr);
        const orig = activeSession.items.find((x) => x.id === itemId);
        return {
          itemId,
          assetId: orig?.assetId ?? null,
          actualQuantity: edit.actualQuantity,
          damagedQuantity: edit.damagedQuantity,
          reconciliationStatus: edit.reconciliationStatus,
          note: edit.note.trim() || null,
        };
      }
    );
    if (payloadItems.length === 0) {
      void message.info('Chưa có thay đổi nào cần lưu.');
      return;
    }
    saveItemsMutation.mutate(payloadItems);
  };

  const displayedItems = (activeSession?.items ?? []).filter((item) => {
    if (!reconciliationFilter) return true;
    return getRowState(item).reconciliationStatus === reconciliationFilter;
  });

  const hasDirtyChanges = Object.keys(draftEdits).length > 0;

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%', minWidth: 0 }}>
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
          }}
        >
          <Space wrap>
            <ClipboardList size={18} color="#173B5B" />
            <Typography.Text strong>Đợt kiểm kê tài sản cuối năm:</Typography.Text>
            <Select
              aria-label="Chọn đợt kiểm kê tài sản"
              placeholder="Chọn đợt kiểm kê"
              value={activeSessionId}
              onChange={(val) => {
                setSelectedSessionId(val);
                setDraftEdits({});
              }}
              options={sessions.map((s) => ({
                value: s.id,
                label: `${s.sessionCode} — ${s.title}`,
              }))}
              style={{ width: 320, maxWidth: '100%' }}
            />
            {activeSession && (
              <Tag color={getInventorySessionStatusColor(activeSession.status)}>
                {getInventorySessionStatusLabel(activeSession.status)}
              </Tag>
            )}
          </Space>

          {canManageInventory && (
            <Space wrap>
              <Button
                icon={<PlusCircle size={15} />}
                onClick={() => {
                  createForm.setFieldsValue({
                    academicYearName: '2026–2027',
                    title: 'Kiểm kê tài sản & thiết bị dạy học định kỳ cuối năm học 2026–2027',
                    inventoryDate: DEFAULT_INVENTORY_DATE,
                    committeeMembers:
                      'Ban Giám hiệu · Cán bộ Văn phòng & Thiết bị · Giáo vụ · Tổ trưởng chuyên môn',
                  });
                  setCreateModalOpen(true);
                }}
              >
                Lập đợt kiểm kê mới
              </Button>

              {isEditable && (
                <>
                  <Button
                    icon={<Save size={15} />}
                    disabled={!hasDirtyChanges}
                    loading={saveItemsMutation.isPending}
                    onClick={handleSaveDrafts}
                  >
                    Lưu đối chiếu ({Object.keys(draftEdits).length})
                  </Button>
                  <Button
                    type="primary"
                    icon={<FileCheck2 size={15} />}
                    onClick={() => setFinalizeModalOpen(true)}
                  >
                    Chốt biên bản kiểm kê
                  </Button>
                </>
              )}
            </Space>
          )}
        </div>
      </Card>

      {(sessionsQuery.error || sessionDetailQuery.error) && (
        <Alert
          type="error"
          showIcon
          message="Không thể tải dữ liệu kiểm kê tài sản từ máy chủ"
          description={sanitizeFacilityMessage(
            ((sessionsQuery.error ?? sessionDetailQuery.error) as Error)?.message ??
              'Vui lòng thử lại sau.'
          )}
        />
      )}

      {activeSession ? (
        <>
          <Card size="small" style={{ borderRadius: 8 }}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                gap: 12,
              }}
            >
              <Statistic title="Tổng mục sổ sách" value={activeSession.totalBookItems} />
              <Statistic
                title="Đủ theo sổ sách"
                value={activeSession.matchedCount}
                valueStyle={{ color: '#15803D' }}
              />
              <Statistic
                title="Thiếu so với sổ sách"
                value={activeSession.missingCount}
                valueStyle={{ color: activeSession.missingCount > 0 ? '#DC2626' : '#15803D' }}
              />
              <Statistic
                title="Hỏng phát sinh"
                value={activeSession.newDamageCount}
                valueStyle={{ color: activeSession.newDamageCount > 0 ? '#D97706' : '#15803D' }}
              />
            </div>

            <div style={{ marginTop: 10, fontSize: 13, color: '#475569' }}>
              <div>
                <strong>Ngày kiểm kê:</strong> {formatVietnameseDate(activeSession.inventoryDate)} ·{' '}
                <strong>Hội đồng kiểm kê:</strong> {activeSession.committeeMembers}
              </div>
              {activeSession.status === 'FINALIZED' && (
                <Alert
                  type="success"
                  showIcon
                  style={{ marginTop: 10 }}
                  message={`Biên bản đã chốt${
                    activeSession.finalizedByName ? ` bởi ${activeSession.finalizedByName}` : ''
                  }${
                    activeSession.finalizedAt
                      ? ` lúc ${formatVietnameseDateTime(activeSession.finalizedAt)}`
                      : ''
                  }`}
                  description={activeSession.conclusionNote ?? undefined}
                />
              )}
            </div>
          </Card>

          <Card
            title="Bảng đối chiếu sổ sách vs kiểm đếm thực tế tại phòng"
            extra={
              <Select
                aria-label="Lọc kết quả đối chiếu kiểm kê"
                allowClear
                placeholder="Lọc theo kết quả đối chiếu"
                value={reconciliationFilter}
                onChange={setReconciliationFilter}
                options={INVENTORY_RECONCILIATION_OPTIONS}
                style={{ width: 215, maxWidth: '100%' }}
              />
            }
            style={{ borderRadius: 8, border: '1px solid #D9E1EA', minWidth: 0 }}
            styles={{ body: { padding: 12 } }}
          >
            <Table<AssetInventoryItemDto>
              rowKey="id"
              loading={sessionDetailQuery.isLoading}
              dataSource={displayedItems}
              scroll={{ x: 920 }}
              pagination={{ pageSize: 12, showSizeChanger: false }}
              columns={[
                {
                  title: 'Mã TS',
                  dataIndex: 'assetCode',
                  width: 115,
                  render: (c: string) => <Typography.Text strong>{c}</Typography.Text>,
                },
                {
                  title: 'Tên thiết bị / tài sản & Phòng',
                  key: 'assetRoom',
                  width: 250,
                  render: (_, item) => (
                    <div>
                      <div style={{ fontWeight: 600, color: '#173B5B' }}>{item.assetName}</div>
                      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                        {item.roomName} · {getAssetCategoryLabel(item.category)}
                      </Typography.Text>
                    </div>
                  ),
                },
                {
                  title: 'SL sổ sách',
                  dataIndex: 'bookQuantity',
                  width: 105,
                },
                {
                  title: 'SL thực tế',
                  key: 'actualQuantity',
                  width: 120,
                  render: (_, item) => {
                    const st = getRowState(item);
                    return isEditable ? (
                      <InputNumber
                        aria-label={`Số lượng thực tế ${item.assetCode}`}
                        min={0}
                        max={500}
                        value={st.actualQuantity}
                        onChange={(val) =>
                          updateRowDraft(item, { actualQuantity: Number(val ?? 0) })
                        }
                        style={{ width: 90 }}
                      />
                    ) : (
                      <span>{st.actualQuantity}</span>
                    );
                  },
                },
                {
                  title: 'SL hỏng phát sinh',
                  key: 'damagedQuantity',
                  width: 135,
                  render: (_, item) => {
                    const st = getRowState(item);
                    return isEditable ? (
                      <InputNumber
                        aria-label={`Số lượng hỏng phát sinh ${item.assetCode}`}
                        min={0}
                        max={st.actualQuantity}
                        value={st.damagedQuantity}
                        onChange={(val) =>
                          updateRowDraft(item, { damagedQuantity: Number(val ?? 0) })
                        }
                        style={{ width: 90 }}
                      />
                    ) : (
                      <span>{st.damagedQuantity}</span>
                    );
                  },
                },
                {
                  title: 'Đối chiếu thực tế',
                  key: 'reconciliationStatus',
                  width: 175,
                  render: (_, item) => {
                    const st = getRowState(item);
                    return isEditable ? (
                      <Select
                        aria-label={`Trạng thái đối chiếu ${item.assetCode}`}
                        value={st.reconciliationStatus}
                        onChange={(val) => updateRowDraft(item, { reconciliationStatus: val })}
                        options={INVENTORY_RECONCILIATION_OPTIONS}
                        style={{ width: 160 }}
                      />
                    ) : (
                      <Tag color={getInventoryReconciliationColor(st.reconciliationStatus)}>
                        {getInventoryReconciliationLabel(st.reconciliationStatus)}
                      </Tag>
                    );
                  },
                },
                {
                  title: 'Ghi chú kiểm kê',
                  key: 'note',
                  width: 220,
                  render: (_, item) => {
                    const st = getRowState(item);
                    return isEditable ? (
                      <Input
                        aria-label={`Ghi chú kiểm kê ${item.assetCode}`}
                        value={st.note}
                        onChange={(e) => updateRowDraft(item, { note: e.target.value })}
                        placeholder="Ghi nhận chênh lệch / hiện trạng..."
                      />
                    ) : (
                      <Typography.Text type="secondary">{st.note || '—'}</Typography.Text>
                    );
                  },
                },
              ]}
            />
          </Card>
        </>
      ) : (
        <Alert
          type="info"
          showIcon
          message="Chưa có đợt kiểm kê tài sản nào trong năm học này"
          description="Cán bộ Văn phòng / Thiết bị hoặc Ban Giám hiệu có thể bấm 'Lập đợt kiểm kê mới' để khởi tạo danh sách đối chiếu từ sổ tài sản hiện hành."
        />
      )}

      <Modal
        open={createModalOpen}
        title="Lập đợt kiểm kê tài sản & thiết bị dạy học cuối năm"
        width="min(580px, calc(100vw - 24px))"
        okText="Khởi tạo đợt kiểm kê"
        cancelText="Hủy"
        confirmLoading={createSessionMutation.isPending}
        onCancel={() => setCreateModalOpen(false)}
        onOk={async () => {
          const values = await createForm.validateFields();
          createSessionMutation.mutate({
            academicYearName: values.academicYearName.trim(),
            title: values.title.trim(),
            inventoryDate: values.inventoryDate,
            committeeMembers: values.committeeMembers.trim(),
          });
        }}
        destroyOnClose
      >
        <Form form={createForm} layout="vertical">
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: 12,
            }}
          >
            <Form.Item
              name="academicYearName"
              label="Năm học kiểm kê"
              rules={[{ required: true, message: 'Nhập năm học' }]}
            >
              <Input aria-label="Năm học kiểm kê" placeholder="2026–2027" />
            </Form.Item>
            <Form.Item
              name="inventoryDate"
              label="Ngày kiểm kê thực tế"
              rules={[{ required: true, message: 'Chọn ngày kiểm kê' }]}
            >
              <Input aria-label="Ngày kiểm kê" type="date" />
            </Form.Item>
          </div>

          <Form.Item
            name="title"
            label="Tên đợt kiểm kê"
            rules={[{ required: true, message: 'Nhập tiêu đề đợt kiểm kê' }]}
          >
            <Input aria-label="Tên đợt kiểm kê" maxLength={180} />
          </Form.Item>

          <Form.Item
            name="committeeMembers"
            label="Thành phần Hội đồng kiểm kê"
            rules={[{ required: true, message: 'Nhập thành phần ban kiểm kê' }]}
          >
            <Input.TextArea aria-label="Thành phần hội đồng kiểm kê" rows={2} maxLength={300} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={finalizeModalOpen}
        title={`Chốt biên bản kiểm kê cuối năm (${activeSession?.sessionCode ?? ''})`}
        width="min(560px, calc(100vw - 24px))"
        okText="Xác nhận chốt biên bản"
        cancelText="Hủy"
        confirmLoading={finalizeMutation.isPending}
        onCancel={() => setFinalizeModalOpen(false)}
        onOk={async () => {
          if (!conclusionNote.trim()) {
            void message.warning('Vui lòng nhập kết luận của Hội đồng kiểm kê.');
            return;
          }
          if (hasDirtyChanges && activeSession) {
            const payloadItems: UpdateInventoryItemInput[] = Object.entries(draftEdits).map(
              ([idStr, edit]) => {
                const itemId = Number(idStr);
                const orig = activeSession.items.find((x) => x.id === itemId);
                return {
                  itemId,
                  assetId: orig?.assetId ?? null,
                  actualQuantity: edit.actualQuantity,
                  damagedQuantity: edit.damagedQuantity,
                  reconciliationStatus: edit.reconciliationStatus,
                  note: edit.note.trim() || null,
                };
              }
            );
            await saveItemsMutation.mutateAsync(payloadItems);
          }
          finalizeMutation.mutate();
        }}
      >
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 12 }}
          message="Sau khi chốt biên bản, số liệu đối chiếu sẽ được khóa để lưu hồ sơ tài sản năm học."
        />
        <Typography.Paragraph style={{ marginBottom: 6 }}>
          Kết luận & kiến nghị xử lý chênh lệch của Hội đồng kiểm kê:
        </Typography.Paragraph>
        <Input.TextArea
          aria-label="Kết luận biên bản kiểm kê"
          rows={3}
          value={conclusionNote}
          onChange={(e) => setConclusionNote(e.target.value)}
        />
      </Modal>
    </Space>
  );
};
