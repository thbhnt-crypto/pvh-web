import React, { useRef, useState } from 'react';
import {
  Alert,
  App as AntdApp,
  Button,
  Modal,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { CheckCircle2, Download, FileSpreadsheet, Upload, XCircle } from 'lucide-react';
import { ApiError } from '@/types/api';

export interface PreviewRowView {
  key: string;
  rowNumber: number;
  identifier: string;
  label: string;
  summary: string;
  valid: boolean;
  errors: string[];
  actionLabel?: string;
}

export interface NormalizedExcelPreview<TRaw = unknown> {
  valid: boolean;
  totalRows: number;
  validCount: number;
  errorCount: number;
  globalErrors: string[];
  rows: PreviewRowView[];
  version?: number;
  previewToken?: string;
  raw: TRaw;
}

export interface ExcelImportModalProps<TRaw = unknown> {
  open: boolean;
  title: string;
  subtitle?: React.ReactNode;
  identifierColumnTitle?: string;
  labelColumnTitle?: string;
  summaryColumnTitle?: string;
  onDownloadTemplate?: () => Promise<void>;
  onPreview: (file: File) => Promise<NormalizedExcelPreview<TRaw>>;
  onConfirm: (file: File, preview: NormalizedExcelPreview<TRaw>) => Promise<{ summaryMessage: string }>;
  onClose: () => void;
  onSuccessReload: () => void;
}

export function ExcelImportModal<TRaw = unknown>({
  open,
  title,
  subtitle,
  identifierColumnTitle = 'Mã định danh',
  labelColumnTitle = 'Đối tượng',
  summaryColumnTitle = 'Nội dung dự kiến nhập',
  onDownloadTemplate,
  onPreview,
  onConfirm,
  onClose,
  onSuccessReload,
}: ExcelImportModalProps<TRaw>) {
  const { message } = AntdApp.useApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const confirmLockRef = useRef(false);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<NormalizedExcelPreview<TRaw> | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [downloadingTpl, setDownloadingTpl] = useState(false);
  const [errorAlert, setErrorAlert] = useState<{ title: string; detail?: string; isConflict?: boolean } | null>(null);

  const resetState = () => {
    setSelectedFile(null);
    setPreview(null);
    setPreviewing(false);
    setConfirming(false);
    setErrorAlert(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleClose = () => {
    if (previewing || confirming) return;
    resetState();
    onClose();
  };

  const runPreview = async (file: File) => {
    setSelectedFile(file);
    setPreview(null);
    setErrorAlert(null);
    setPreviewing(true);
    try {
      const res = await onPreview(file);
      setPreview(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể đọc tệp Excel để xem trước.';
      setErrorAlert({
        title: 'Chưa thể xem trước tệp Excel',
        detail: msg,
        isConflict: err instanceof ApiError && err.status === 409,
      });
    } finally {
      setPreviewing(false);
    }
  };

  const handleConfirm = async () => {
    if (!selectedFile || !preview || !canConfirm || confirmLockRef.current) return;
    confirmLockRef.current = true;
    setConfirming(true);
    setErrorAlert(null);
    try {
      const res = await onConfirm(selectedFile, preview);
      void message.success(res.summaryMessage);
      resetState();
      onSuccessReload();
      onClose();
    } catch (err) {
      const isConflict = err instanceof ApiError && err.status === 409;
      setErrorAlert({
        title: isConflict
          ? 'Dữ liệu trên máy chủ vừa thay đổi (xung đột phiên bản)'
          : 'Không thể xác nhận nhập dữ liệu từ Excel',
        detail: err instanceof Error ? err.message : 'Thao tác nhập thất bại.',
        isConflict,
      });
    } finally {
      confirmLockRef.current = false;
      setConfirming(false);
    }
  };

  const canConfirm =
    !!preview &&
    preview.valid &&
    preview.totalRows > 0 &&
    preview.errorCount === 0 &&
    preview.globalErrors.length === 0 &&
    !previewing &&
    !confirming;

  const columns: ColumnsType<PreviewRowView> = [
    {
      title: 'Dòng',
      dataIndex: 'rowNumber',
      key: 'rowNumber',
      width: 68,
      align: 'center',
      render: (n: number) => <strong>#{n}</strong>,
    },
    {
      title: identifierColumnTitle,
      dataIndex: 'identifier',
      key: 'identifier',
      width: 135,
      render: (val: string) => (val ? <code>{val}</code> : '—'),
    },
    {
      title: labelColumnTitle,
      dataIndex: 'label',
      key: 'label',
      width: 190,
      render: (val: string, row) => (
        <div>
          <strong>{val || '—'}</strong>
          {row.actionLabel && (
            <div>
              <Tag color="blue" style={{ marginTop: 2, fontSize: 11 }}>
                {row.actionLabel}
              </Tag>
            </div>
          )}
        </div>
      ),
    },
    {
      title: summaryColumnTitle,
      dataIndex: 'summary',
      key: 'summary',
      render: (val: string) => <span style={{ fontSize: 13 }}>{val || '—'}</span>,
    },
    {
      title: 'Kết quả kiểm tra',
      key: 'status',
      width: 240,
      render: (_, row) =>
        row.valid ? (
          <Tag color="success" icon={<CheckCircle2 size={12} style={{ marginRight: 4 }} />}>
            Hợp lệ
          </Tag>
        ) : (
          <div>
            <Tag color="error" icon={<XCircle size={12} style={{ marginRight: 4 }} />}>
              Lỗi dữ liệu
            </Tag>
            <div style={{ color: '#DC2626', fontSize: 12, marginTop: 4, fontWeight: 500 }}>
              {row.errors.join('; ') || 'Dòng dữ liệu không hợp lệ'}
            </div>
          </div>
        ),
    },
  ];

  return (
    <Modal
      open={open}
      title={
        <Space>
          <FileSpreadsheet size={18} color="#15803D" />
          <span>{title}</span>
        </Space>
      }
      onCancel={handleClose}
      width="min(920px, 96vw)"
      destroyOnHidden
      footer={
        <Space wrap style={{ justifyContent: 'flex-end', width: '100%' }}>
          <Button onClick={handleClose} disabled={previewing || confirming}>
            Đóng
          </Button>
          {selectedFile && (
            <Button
              onClick={() => void runPreview(selectedFile)}
              loading={previewing}
              disabled={confirming}
            >
              Kiểm tra lại tệp
            </Button>
          )}
          <Button
            type="primary"
            icon={<CheckCircle2 size={15} />}
            disabled={!canConfirm}
            loading={confirming}
            onClick={() => void handleConfirm()}
          >
            Xác nhận nhập{preview && preview.validCount > 0 ? ` (${preview.validCount} dòng)` : ''}
          </Button>
        </Space>
      }
    >
      <style>{`
        .pvh-excel-row-invalid > td {
          background-color: #FEF2F2 !important;
        }
        .pvh-excel-row-invalid:hover > td {
          background-color: #FEE2E2 !important;
        }
      `}</style>

      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        {subtitle && (
          <Typography.Text type="secondary" style={{ display: 'block' }}>
            {subtitle}
          </Typography.Text>
        )}

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
            padding: '12px 14px',
            background: '#F8FAFC',
            border: '1px solid #E2E8F0',
            borderRadius: 8,
          }}
        >
          <Space wrap>
            <input
              ref={fileInputRef}
              aria-label="Chọn tệp Excel để nhập"
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              style={{ maxWidth: '100%' }}
              disabled={previewing || confirming}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                if (!f.name.toLowerCase().endsWith('.xlsx')) {
                  setErrorAlert({
                    title: 'Định dạng tệp chưa đúng',
                    detail: 'Vui lòng chọn tệp bảng tính chuẩn Excel (.xlsx).',
                  });
                  e.target.value = '';
                  return;
                }
                void runPreview(f);
              }}
            />
            {selectedFile && (
              <Tag color="geekblue" icon={<Upload size={12} style={{ marginRight: 4 }} />}>
                {selectedFile.name} ({Math.max(1, Math.round(selectedFile.size / 1024))} KB)
              </Tag>
            )}
          </Space>

          {onDownloadTemplate && (
            <Button
              size="small"
              icon={<Download size={14} />}
              loading={downloadingTpl}
              onClick={async () => {
                setDownloadingTpl(true);
                try {
                  await onDownloadTemplate();
                } catch (err) {
                  void message.error(
                    err instanceof Error ? err.message : 'Không thể tải tệp mẫu Excel.'
                  );
                } finally {
                  setDownloadingTpl(false);
                }
              }}
            >
              Tải file mẫu (.xlsx)
            </Button>
          )}
        </div>

        {errorAlert && (
          <Alert
            type="error"
            showIcon
            closable
            onClose={() => setErrorAlert(null)}
            message={errorAlert.title}
            description={errorAlert.detail}
            action={
              errorAlert.isConflict && selectedFile ? (
                <Button
                  size="small"
                  onClick={() => {
                    onSuccessReload();
                    void runPreview(selectedFile);
                  }}
                >
                  Tải lại & Xem trước lại
                </Button>
              ) : undefined
            }
          />
        )}

        {preview && (
          <>
            <Alert
              type={preview.errorCount === 0 && preview.globalErrors.length === 0 && preview.totalRows > 0 ? 'success' : 'error'}
              showIcon
              message={
                preview.totalRows === 0 && preview.globalErrors.length === 0
                  ? 'Tệp Excel chưa có dòng dữ liệu nào để nhập.'
                  : preview.errorCount === 0 && preview.globalErrors.length === 0
                    ? `Kiểm tra hợp lệ toàn bộ ${preview.validCount}/${preview.totalRows} dòng — sẵn sàng xác nhận nhập.`
                    : `Phát hiện lỗi kiểm tra (${preview.errorCount} dòng lỗi${preview.globalErrors.length > 0 ? `, ${preview.globalErrors.length} lỗi cấu trúc/phạm vi` : ''}) — vui lòng sửa tệp Excel trước khi xác nhận nhập.`
              }
              description={
                preview.globalErrors.length > 0 ? (
                  <ul style={{ margin: '4px 0 0 18px', padding: 0 }}>
                    {preview.globalErrors.map((gErr, idx) => (
                      <li key={idx}>{gErr}</li>
                    ))}
                  </ul>
                ) : (
                  <Space wrap size={6} style={{ marginTop: 4 }}>
                    <Tag color="blue">Tổng cộng: {preview.totalRows} dòng</Tag>
                    <Tag color="success">Hợp lệ: {preview.validCount} dòng</Tag>
                    <Tag color={preview.errorCount > 0 ? 'error' : 'default'}>
                      Dòng lỗi: {preview.errorCount} dòng
                    </Tag>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      Nguyên tắc an toàn: Chỉ ghi vào hệ thống khi 100% dòng hợp lệ (toàn bộ hoặc không ghi dòng nào).
                    </Typography.Text>
                  </Space>
                )
              }
            />

            <Table<PreviewRowView>
              rowKey="key"
              size="small"
              bordered
              loading={previewing}
              scroll={{ x: 760 }}
              pagination={{ pageSize: 12, showSizeChanger: false }}
              rowClassName={(record) => (record.valid ? '' : 'pvh-excel-row-invalid')}
              columns={columns}
              dataSource={preview.rows}
              locale={{ emptyText: 'Không có dòng dữ liệu để hiển thị' }}
            />
          </>
        )}
      </Space>
    </Modal>
  );
}
