import React from 'react';
import { Alert, Button, Card, Empty, Skeleton, Space, Tag, Typography } from 'antd';
import { CheckCircle2, RefreshCw, ShieldCheck, XCircle } from 'lucide-react';
import { UnifiedErrorAlert } from '@/components/common/UnifiedErrorState';
import { getBlockerTitle } from './labels';
import type { RolloverPreviewResponse } from './types';

export interface RolloverPrecheckPanelProps {
  sourceYearName: string;
  preview: RolloverPreviewResponse | undefined;
  isLoading: boolean;
  isFetching: boolean;
  error: unknown;
  onRefresh: () => void;
}

export const RolloverPrecheckPanel: React.FC<RolloverPrecheckPanelProps> = ({
  sourceYearName,
  preview,
  isLoading,
  isFetching,
  error,
  onRefresh,
}) => {
  const blockers = preview?.blockers ?? [];
  const canConfirm = Boolean(preview?.canConfirm && blockers.length === 0);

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
          <ShieldCheck size={19} color="#173B5B" />
          <span style={{ fontWeight: 700, color: '#173B5B' }}>
            Bước 1 — Kiểm tra điều kiện tiên quyết cuối năm học
          </span>
          {preview && (
            <Tag color={canConfirm ? 'success' : 'error'}>
              {canConfirm
                ? 'Đủ điều kiện kết chuyển'
                : `Chưa đạt (${blockers.length} hạng mục chặn)`}
            </Tag>
          )}
        </Space>
      }
      extra={
        <Button
          size="small"
          icon={<RefreshCw size={14} />}
          loading={isFetching}
          onClick={onRefresh}
          style={{ whiteSpace: 'normal', height: 'auto', minHeight: 32 }}
        >
          Kiểm tra lại điều kiện
        </Button>
      }
    >
      {error !== null && error !== undefined ? (
        <UnifiedErrorAlert
          title="Không thể kiểm tra điều kiện tiên quyết năm học"
          error={error}
          onRetry={onRefresh}
        />
      ) : isLoading ? (
        <Skeleton active paragraph={{ rows: 4 }} />
      ) : !preview ? (
        <Empty description="Chọn năm học nguồn để kiểm tra điều kiện khóa sổ điểm, tổng kết và ký duyệt học bạ." />
      ) : (
        <Space direction="vertical" size={14} style={{ width: '100%', minWidth: 0 }}>
          {canConfirm ? (
            <Alert
              type="success"
              showIcon
              icon={<CheckCircle2 size={18} />}
              message={`Năm học ${sourceYearName || 'hiện hành'} đã hoàn tất đầy đủ điều kiện tiên quyết`}
              description="Không còn sổ điểm bộ môn mở, bảng tổng kết hoặc học bạ chưa hoàn tất. Bạn có thể xem trước sĩ số từng lớp ở Bước 2 và Ban Giám hiệu có thể xác nhận kết chuyển chính thức."
            />
          ) : (
            <Alert
              type="error"
              showIcon
              message={`Chưa đủ điều kiện kết chuyển chính thức năm học ${sourceYearName || 'hiện hành'}`}
              description="Hệ thống đang chặn bước Xác nhận kết chuyển chính thức do còn hạng mục bắt buộc chưa hoàn tất bên dưới. Bạn vẫn có thể chạy thử xem trước ở Bước 2 (không ghi dữ liệu thật)."
            />
          )}

          {blockers.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
              {blockers.map((blocker, idx) => (
                <div
                  key={`${blocker.code}-${idx}`}
                  data-testid={`precheck-blocker-${blocker.code}`}
                  style={{
                    padding: '12px 14px',
                    borderRadius: 8,
                    border: '1px solid #FECACA',
                    backgroundColor: '#FEF2F2',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start',
                      flexWrap: 'wrap',
                      gap: 8,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: 8,
                        minWidth: 0,
                        flex: 1,
                      }}
                    >
                      <XCircle
                        size={18}
                        color="#DC2626"
                        style={{ flexShrink: 0, marginTop: 2 }}
                      />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 600, color: '#0F172A' }}>
                          {getBlockerTitle(blocker.code)}
                        </div>
                        <Typography.Text style={{ fontSize: 13, color: '#991B1B' }}>
                          {blocker.message}
                        </Typography.Text>
                      </div>
                    </div>

                    <Space wrap size={6}>
                      {blocker.count > 0 && (
                        <Tag color="red">{blocker.count} mục chưa hoàn tất</Tag>
                      )}
                      <Tag color="error">Chưa đạt (Chặn kết chuyển)</Tag>
                    </Space>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Space>
      )}
    </Card>
  );
};
