import React, { useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Descriptions,
  Empty,
  Input,
  Modal,
  Skeleton,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import { Eye, History, RotateCcw } from 'lucide-react';
import { UnifiedErrorAlert } from '@/components/common/UnifiedErrorState';
import {
  canUndoRunSameDay,
  formatRolloverDateTime,
  getExecutorRoleLabel,
  getRolloverRunStatusColor,
  getRolloverRunStatusLabel,
} from './labels';
import type { RolloverAcademicYearItem, RolloverRunEntry } from './types';

export interface RolloverHistoryAndRollbackPanelProps {
  history: RolloverRunEntry[];
  academicYears: RolloverAcademicYearItem[];
  isLoading: boolean;
  error: unknown;
  canRollback: boolean;
  isRollingBack: boolean;
  rollbackError: unknown;
  selectedDetail: RolloverRunEntry | null;
  isLoadingDetail: boolean;
  detailError: unknown;
  onRetryLoad: () => void;
  onViewDetail: (runId: number) => void;
  onCloseDetail: () => void;
  onConfirmRollback: (runId: number, reason: string, onSuccessClose: () => void) => void;
}

export const RolloverHistoryAndRollbackPanel: React.FC<
  RolloverHistoryAndRollbackPanelProps
> = ({
  history,
  academicYears,
  isLoading,
  error,
  canRollback,
  isRollingBack,
  rollbackError,
  selectedDetail,
  isLoadingDetail,
  detailError,
  onRetryLoad,
  onViewDetail,
  onCloseDetail,
  onConfirmRollback,
}) => {
  const [targetRollbackEntry, setTargetRollbackEntry] = useState<RolloverRunEntry | null>(null);
  const [rollbackReason, setRollbackReason] = useState('');
  const [validationMessage, setValidationMessage] = useState<string | null>(null);

  const yearNameById = new Map<number, string>();
  for (const yr of academicYears) {
    yearNameById.set(yr.id, yr.name);
  }

  const resolveSourceYearName = (entry: RolloverRunEntry): string =>
    entry.sourceYearName ||
    yearNameById.get(entry.sourceYearId) ||
    `Năm học #${entry.sourceYearId}`;

  const resolveTargetYearName = (entry: RolloverRunEntry): string => {
    if (entry.targetYearName) return entry.targetYearName;
    if (entry.targetYearId !== null && yearNameById.has(entry.targetYearId)) {
      return yearNameById.get(entry.targetYearId)!;
    }
    return entry.targetYearId !== null ? `Năm học #${entry.targetYearId}` : '—';
  };

  const confirmedChain = [...history]
    .filter((item) => item.status === 'CONFIRMED')
    .sort((a, b) => a.confirmedAt.localeCompare(b.confirmedAt));

  const closeRollbackModal = () => {
    if (isRollingBack) return;
    setTargetRollbackEntry(null);
    setRollbackReason('');
    setValidationMessage(null);
  };

  const handleSubmitRollback = () => {
    if (!targetRollbackEntry) return;
    const trimmed = rollbackReason.trim();
    if (trimmed.length < 5) {
      setValidationMessage(
        'Vui lòng nhập lý do hoàn tác cụ thể (tối thiểu 5 ký tự) để lưu nhật ký kiểm toán.'
      );
      return;
    }
    setValidationMessage(null);
    onConfirmRollback(targetRollbackEntry.id, trimmed, () => {
      setTargetRollbackEntry(null);
      setRollbackReason('');
      setValidationMessage(null);
    });
  };

  return (
    <Card
      style={{
        borderRadius: 10,
        border: '1px solid #CBD5E1',
        width: '100%',
        maxWidth: '100%',
        minWidth: 0,
      }}
      title={
        <Space wrap size={8}>
          <History size={19} color="#173B5B" />
          <span style={{ fontWeight: 700, color: '#173B5B' }}>
            Bước 4 — Nhật ký lịch sử kết chuyển các năm &amp; Hoàn tác trong ngày
          </span>
          <Tag color="cyan">{history.length} phiên lưu vết</Tag>
        </Space>
      }
    >
      {error !== null && error !== undefined ? (
        <UnifiedErrorAlert
          title="Không thể tải nhật ký lịch sử kết chuyển năm học"
          error={error}
          onRetry={onRetryLoad}
        />
      ) : isLoading ? (
        <Skeleton active paragraph={{ rows: 4 }} />
      ) : history.length === 0 ? (
        <Empty description="Chưa có phiên kết chuyển năm học nào được ghi nhận trong nhật ký." />
      ) : (
        <Space direction="vertical" size={14} style={{ width: '100%', minWidth: 0 }}>
          {confirmedChain.length > 0 && (
            <div
              style={{
                padding: '10px 14px',
                borderRadius: 8,
                backgroundColor: '#F8FAFC',
                border: '1px solid #E2E8F0',
                display: 'flex',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 6,
              }}
            >
              <Typography.Text strong style={{ fontSize: 13, color: '#173B5B' }}>
                Chuỗi kế thừa niên khóa chính thức:
              </Typography.Text>
              {confirmedChain.map((entry, idx) => (
                <React.Fragment key={`chain-${entry.id}`}>
                  {idx === 0 && <Tag color="geekblue">{resolveSourceYearName(entry)}</Tag>}
                  <span style={{ color: '#64748B', fontWeight: 600 }}>→</span>
                  <Tag color="blue">{resolveTargetYearName(entry)}</Tag>
                </React.Fragment>
              ))}
            </div>
          )}

          <div style={{ width: '100%', maxWidth: '100%', overflowX: 'auto' }}>
            <Table<RolloverRunEntry>
              rowKey="id"
              size="small"
              pagination={{ pageSize: 8, showSizeChanger: false }}
              scroll={{ x: 940 }}
              dataSource={history}
              columns={[
                {
                  title: 'Chu trình năm học',
                  key: 'cycle',
                  width: 210,
                  render: (_, r) => (
                    <div>
                      <strong style={{ color: '#173B5B' }}>
                        {resolveSourceYearName(r)} → {resolveTargetYearName(r)}
                      </strong>
                      <div style={{ marginTop: 4 }}>
                        <Tag color="default" style={{ fontSize: 11 }}>
                          Năm cũ: Chỉ đọc
                        </Tag>
                        <Tag color="cyan" style={{ fontSize: 11 }}>
                          Mở 2 học kỳ
                        </Tag>
                      </div>
                    </div>
                  ),
                },
                {
                  title: 'Trạng thái phiên',
                  dataIndex: 'status',
                  width: 200,
                  render: (st: string, r) => (
                    <div>
                      <Tag color={getRolloverRunStatusColor(st)}>
                        {getRolloverRunStatusLabel(st, r.statusLabel)}
                      </Tag>
                      {r.status === 'UNDONE' && r.undoReason && (
                        <div style={{ fontSize: 12, color: '#B91C1C', marginTop: 4 }}>
                          Lý do hoàn tác: {r.undoReason}
                        </div>
                      )}
                    </div>
                  ),
                },
                {
                  title: 'Tổng hợp học sinh kết chuyển',
                  key: 'counts',
                  width: 230,
                  render: (_, r) => (
                    <div style={{ fontSize: 12 }}>
                      <div>
                        Lên lớp thẳng: <strong>{r.counts.promoted}</strong> · Ở lại lớp:{' '}
                        <strong>{r.counts.retained}</strong>
                      </div>
                      <div>
                        Đã tốt nghiệp ra trường: <strong>{r.counts.graduated}</strong>
                      </div>
                      {r.assignmentCount !== null && r.assignmentCount !== undefined && (
                        <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                          Phân công giảng dạy sao chép: {r.assignmentCount}
                        </Typography.Text>
                      )}
                    </div>
                  ),
                },
                {
                  title: 'Thời điểm xác nhận & Hạn hoàn tác',
                  key: 'timeline',
                  width: 230,
                  render: (_, r) => {
                    const roleLbl = getExecutorRoleLabel(r.confirmedByRole);
                    return (
                      <div style={{ fontSize: 12 }}>
                        {r.confirmedByName && (
                          <div style={{ fontWeight: 600 }}>
                            {r.confirmedByName}
                            {roleLbl ? ` (${roleLbl})` : ''}
                          </div>
                        )}
                        <div>Xác nhận: {formatRolloverDateTime(r.confirmedAt)}</div>
                        {r.undoDeadline && (
                          <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                            Hạn hoàn tác: {formatRolloverDateTime(r.undoDeadline)}
                          </Typography.Text>
                        )}
                        {r.status === 'UNDONE' && r.undoneAt && (
                          <div style={{ color: '#9A3412', marginTop: 2 }}>
                            Hoàn tác lúc {formatRolloverDateTime(r.undoneAt)}
                            {r.undoneByName ? ` bởi ${r.undoneByName}` : ''}
                          </div>
                        )}
                      </div>
                    );
                  },
                },
                {
                  title: 'Thao tác',
                  key: 'actions',
                  width: 240,
                  render: (_, r) => {
                    const sameDayAllowed = canUndoRunSameDay(r);
                    return (
                      <Space wrap size={6}>
                        <Button
                          size="small"
                          icon={<Eye size={14} />}
                          onClick={() => onViewDetail(r.id)}
                        >
                          Chi tiết
                        </Button>
                        {r.status === 'UNDONE' ? (
                          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                            Đã hoàn tác
                          </Typography.Text>
                        ) : sameDayAllowed && canRollback ? (
                          <Button
                            danger
                            size="small"
                            icon={<RotateCcw size={14} />}
                            onClick={() => {
                              setTargetRollbackEntry(r);
                              setRollbackReason('');
                              setValidationMessage(null);
                            }}
                            style={{
                              whiteSpace: 'normal',
                              height: 'auto',
                              minHeight: 30,
                              paddingBlock: 4,
                            }}
                          >
                            Hoàn tác kết chuyển trong ngày
                          </Button>
                        ) : (
                          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                            {sameDayAllowed
                              ? 'Chỉ Ban Giám hiệu được hoàn tác'
                              : 'Đã chốt lịch sử (quá hạn trong ngày)'}
                          </Typography.Text>
                        )}
                      </Space>
                    );
                  },
                },
              ]}
            />
          </div>
        </Space>
      )}

      {/* Hộp thoại chi tiết phiên kết chuyển (GET /rollover/runs/{id}) */}
      <Modal
        open={Boolean(selectedDetail) || isLoadingDetail || Boolean(detailError)}
        title="Chi tiết phiên kết chuyển năm học"
        width="min(560px, calc(100vw - 24px))"
        onCancel={onCloseDetail}
        footer={[
          <Button key="close" onClick={onCloseDetail}>
            Đóng
          </Button>,
        ]}
        destroyOnHidden
      >
        {isLoadingDetail ? (
          <Skeleton active paragraph={{ rows: 4 }} />
        ) : detailError !== null && detailError !== undefined ? (
          <UnifiedErrorAlert
            title="Không thể tải chi tiết phiên kết chuyển"
            error={detailError}
          />
        ) : (
          selectedDetail && (
            <Descriptions bordered size="small" column={1}>
              <Descriptions.Item label="Chu trình năm học">
                <strong>
                  {resolveSourceYearName(selectedDetail)} →{' '}
                  {resolveTargetYearName(selectedDetail)}
                </strong>
              </Descriptions.Item>
              <Descriptions.Item label="Trạng thái">
                <Tag color={getRolloverRunStatusColor(selectedDetail.status)}>
                  {getRolloverRunStatusLabel(
                    selectedDetail.status,
                    selectedDetail.statusLabel
                  )}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Thống kê học sinh">
                Lên lớp thẳng: <strong>{selectedDetail.counts.promoted}</strong> · Ở lại lớp:{' '}
                <strong>{selectedDetail.counts.retained}</strong> · Đã tốt nghiệp:{' '}
                <strong>{selectedDetail.counts.graduated}</strong>
              </Descriptions.Item>
              <Descriptions.Item label="Thời điểm xác nhận">
                {formatRolloverDateTime(selectedDetail.confirmedAt)}
              </Descriptions.Item>
              <Descriptions.Item label="Hạn hoàn tác trong ngày">
                {formatRolloverDateTime(selectedDetail.undoDeadline)}
              </Descriptions.Item>
              {selectedDetail.undoneAt && (
                <Descriptions.Item label="Thời điểm hoàn tác">
                  {formatRolloverDateTime(selectedDetail.undoneAt)}
                </Descriptions.Item>
              )}
              {selectedDetail.undoReason && (
                <Descriptions.Item label="Lý do hoàn tác">
                  {selectedDetail.undoReason}
                </Descriptions.Item>
              )}
            </Descriptions>
          )
        )}
      </Modal>

      {/* Hộp thoại xác nhận hoàn tác trong ngày kèm lý do bắt buộc */}
      <Modal
        open={Boolean(targetRollbackEntry)}
        title="Xác nhận hoàn tác kết chuyển trong ngày"
        width="min(560px, calc(100vw - 24px))"
        onCancel={closeRollbackModal}
        onOk={handleSubmitRollback}
        okText="Xác nhận hoàn tác"
        cancelText="Giữ nguyên"
        okButtonProps={{
          danger: true,
          loading: isRollingBack,
        }}
        destroyOnHidden
      >
        {targetRollbackEntry && (
          <Space direction="vertical" size={12} style={{ width: '100%' }}>
            {rollbackError !== null && rollbackError !== undefined && (
              <UnifiedErrorAlert
                title="Không thể hoàn tác phiên kết chuyển"
                error={rollbackError}
              />
            )}

            <Alert
              type="warning"
              showIcon
              message={`Hoàn tác chu trình ${resolveSourceYearName(targetRollbackEntry)} → ${resolveTargetYearName(targetRollbackEntry)}`}
              description={`Hệ thống sẽ khôi phục năm học ${resolveSourceYearName(targetRollbackEntry)} về trạng thái hoạt động, gỡ các lớp/học kỳ mới tạo của năm ${resolveTargetYearName(targetRollbackEntry)} và lưu vết kiểm toán.`}
            />

            <div>
              <Typography.Text strong style={{ display: 'block', marginBottom: 6 }}>
                Lý do hoàn tác kết chuyển <span style={{ color: '#DC2626' }}>*</span>
              </Typography.Text>
              <Input.TextArea
                aria-label="Lý do hoàn tác kết chuyển"
                rows={3}
                maxLength={500}
                placeholder="Nhập rõ lý do hoàn tác (ví dụ: Bổ sung điểm phúc khảo kiểm tra lại của học sinh khối 11 trước khi chốt danh sách lớp mới)..."
                value={rollbackReason}
                onChange={(e) => {
                  setRollbackReason(e.target.value);
                  if (validationMessage) setValidationMessage(null);
                }}
              />
              {validationMessage && (
                <Typography.Text
                  role="alert"
                  type="danger"
                  style={{ fontSize: 12, display: 'block', marginTop: 4 }}
                >
                  {validationMessage}
                </Typography.Text>
              )}
            </div>
          </Space>
        )}
      </Modal>
    </Card>
  );
};
