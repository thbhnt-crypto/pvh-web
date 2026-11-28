import React from 'react';
import { Link } from 'react-router-dom';
import { Alert, Button, Result, Space } from 'antd';
import { ArrowLeft, Home, RotateCw } from 'lucide-react';

export interface UnifiedAccessResultProps {
  status: '403' | '404' | 'error';
  title: string;
  subTitle: string;
  onRetry?: () => void;
  homePath?: string;
  homeLabel?: string;
  backPath?: string;
  backLabel?: string;
}

export const UnifiedAccessResult: React.FC<UnifiedAccessResultProps> = ({
  status,
  title,
  subTitle,
  onRetry,
  homePath = '/portal',
  homeLabel = 'Về Bàn làm việc',
  backPath,
  backLabel = 'Quay lại trang trước',
}) => {
  return (
    <div style={{ padding: '40px 16px', maxWidth: 680, marginInline: 'auto' }}>
      <Result
        status={status}
        title={title}
        subTitle={subTitle}
        extra={
          <Space wrap style={{ justifyContent: 'center' }}>
            {backPath ? (
              <Link to={backPath}>
                <Button icon={<ArrowLeft size={15} />}>{backLabel}</Button>
              </Link>
            ) : (
              <Button icon={<ArrowLeft size={15} />} onClick={() => window.history.back()}>
                {backLabel}
              </Button>
            )}
            {onRetry && (
              <Button icon={<RotateCw size={15} />} onClick={onRetry}>
                Thử lại
              </Button>
            )}
            <Link to={homePath}>
              <Button
                type="primary"
                icon={<Home size={15} />}
                style={{ backgroundColor: '#173B5B', borderColor: '#173B5B' }}
              >
                {homeLabel}
              </Button>
            </Link>
          </Space>
        }
      />
    </div>
  );
};

export interface UnifiedErrorAlertProps {
  title: string;
  error?: unknown;
  fallbackDescription?: string;
  onRetry?: () => void;
  backPath?: string;
  backLabel?: string;
  onBack?: () => void;
  closable?: boolean;
  onClose?: () => void;
}

export const UnifiedErrorAlert: React.FC<UnifiedErrorAlertProps> = ({
  title,
  error,
  fallbackDescription = 'Đã xảy ra lỗi khi tải hoặc xử lý dữ liệu từ máy chủ.',
  onRetry,
  backPath,
  backLabel = 'Quay lại',
  onBack,
  closable,
  onClose,
}) => {
  const description =
    error instanceof Error && error.message
      ? error.message
      : typeof error === 'string' && error.trim()
        ? error
        : fallbackDescription;

  return (
    <Alert
      type="error"
      showIcon
      closable={closable}
      onClose={onClose}
      message={title}
      description={description}
      action={
        <Space wrap size={6}>
          {backPath ? (
            <Link to={backPath}>
              <Button size="small" icon={<ArrowLeft size={13} />}>
                {backLabel}
              </Button>
            </Link>
          ) : (
            <Button
              size="small"
              icon={<ArrowLeft size={13} />}
              onClick={onBack ?? (() => window.history.back())}
            >
              {backLabel}
            </Button>
          )}
          {onRetry && (
            <Button size="small" type="primary" icon={<RotateCw size={13} />} onClick={onRetry}>
              Thử lại
            </Button>
          )}
        </Space>
      }
    />
  );
};
