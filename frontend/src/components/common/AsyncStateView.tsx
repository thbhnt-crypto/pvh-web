import React from 'react';
import { Spin, Alert, Button, Empty } from 'antd';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface AsyncStateViewProps {
  loading?: boolean;
  error?: Error | null;
  empty?: boolean;
  emptyMessage?: string;
  onRetry?: () => void;
  children: React.ReactNode;
}

export const AsyncStateView: React.FC<AsyncStateViewProps> = ({
  loading = false,
  error = null,
  empty = false,
  emptyMessage = 'Không có dữ liệu hiển thị.',
  onRetry,
  children,
}) => {
  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '48px 16px' }} data-testid="async-loading">
        <Spin size="large" />
        <p style={{ marginTop: 16, color: '#64748B' }}>Đang tải dữ liệu từ hệ thống...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ padding: '24px 0' }} data-testid="async-error">
        <Alert
          type="error"
          showIcon
          icon={<AlertCircle size={20} />}
          message="Không thể tải dữ liệu"
          description={
            <div>
              <p style={{ margin: '8px 0' }}>{error.message || 'Đã xảy ra lỗi trong quá trình kết nối đến máy chủ.'}</p>
              {onRetry && (
                <Button
                  size="small"
                  type="primary"
                  danger
                  icon={<RefreshCw size={14} />}
                  onClick={onRetry}
                  style={{ marginTop: 8 }}
                >
                  Thử lại
                </Button>
              )}
            </div>
          }
        />
      </div>
    );
  }

  if (empty) {
    return (
      <div style={{ padding: '48px 16px' }} data-testid="async-empty">
        <Empty description={emptyMessage} />
      </div>
    );
  }

  return <>{children}</>;
};
