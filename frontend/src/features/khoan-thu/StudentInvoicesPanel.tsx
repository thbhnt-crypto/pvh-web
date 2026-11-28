import React, { useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Empty,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { CreditCard, FilePlus2, Printer, Receipt } from 'lucide-react';
import type { SchoolFeeAccess } from './access';
import {
  FEE_CATEGORY_COLORS,
  FEE_INVOICE_STATUS_COLORS,
  FEE_INVOICE_STATUS_LABELS,
  FEE_PAYMENT_METHOD_COLORS,
  FEE_TERM_SCOPE_LABELS,
  formatDateVn,
  formatFeeCategory,
  formatFeeTermScope,
  formatInvoiceStatus,
  formatPaymentMethod,
  formatVnd,
} from './labels';
import type {
  FeeInvoiceLineItemDto,
  FeeInvoiceStatus,
  FeeReceiptDto,
  FeeTermScope,
  GenerateInvoicesPayload,
  StudentFeeInvoiceDto,
} from './types';

export interface StudentInvoicesPanelProps {
  academicYearId: number;
  invoices: StudentFeeInvoiceDto[];
  totalElements: number;
  page: number;
  pageSize: number;
  loading: boolean;
  access: SchoolFeeAccess;
  classOptions: Array<{ value: number; label: string }>;
  selectedClassId?: number;
  selectedStatus: FeeInvoiceStatus | '';
  searchQuery: string;
  onChangeClass: (classId: number | undefined) => void;
  onChangeStatus: (status: FeeInvoiceStatus | '') => void;
  onChangeSearch: (q: string) => void;
  onChangePage: (page: number, pageSize: number) => void;
  onOpenRecordPayment: (invoice: StudentFeeInvoiceDto) => void;
  onOpenPrintReceipt: (receipt: FeeReceiptDto) => void;
  onGenerateInvoices: (payload: GenerateInvoicesPayload) => Promise<void>;
}

export const StudentInvoicesPanel: React.FC<StudentInvoicesPanelProps> = ({
  academicYearId,
  invoices,
  totalElements,
  page,
  pageSize,
  loading,
  access,
  classOptions,
  selectedClassId,
  selectedStatus,
  searchQuery,
  onChangeClass,
  onChangeStatus,
  onChangeSearch,
  onChangePage,
  onOpenRecordPayment,
  onOpenPrintReceipt,
  onGenerateInvoices,
}) => {
  const [genModalOpen, setGenModalOpen] = useState(false);
  const [genTermScope, setGenTermScope] = useState<FeeTermScope>('HK1');
  const [genClassId, setGenClassId] = useState<number | undefined>(selectedClassId);
  const [genDueDate, setGenDueDate] = useState('2026-10-31');
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  const handleGenerateConfirm = async () => {
    setGenError(null);
    setGenerating(true);
    try {
      await onGenerateInvoices({
        academicYearId,
        termScope: genTermScope,
        classId: genClassId ?? null,
        dueDate: genDueDate || undefined,
      });
      setGenModalOpen(false);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Không thể phát hành phiếu báo thu.');
    } finally {
      setGenerating(false);
    }
  };

  const columns: ColumnsType<StudentFeeInvoiceDto> = [
    {
      title: 'Số phiếu',
      dataIndex: 'invoiceNo',
      key: 'invoiceNo',
      width: 135,
      render: (no: string, row) => (
        <div>
          <code>{no}</code>
          <div style={{ fontSize: 11, color: '#64748B' }}>{formatFeeTermScope(row.termScope)}</div>
        </div>
      ),
    },
    {
      title: 'Học sinh',
      dataIndex: 'studentName',
      key: 'studentName',
      width: 195,
      render: (name: string, row) => (
        <div>
          <strong>{name}</strong>
          <div style={{ fontSize: 12, color: '#64748B' }}>
            <code>{row.studentCode}</code> · Lớp {row.className}
          </div>
        </div>
      ),
    },
    {
      title: 'Tổng định mức',
      dataIndex: 'totalBaseAmount',
      key: 'totalBaseAmount',
      width: 125,
      align: 'right',
      render: (v: number) => formatVnd(v),
    },
    {
      title: 'Miễn/giảm',
      dataIndex: 'totalExemptionAmount',
      key: 'totalExemptionAmount',
      width: 145,
      align: 'right',
      render: (v: number, row) =>
        v > 0 ? (
          <div>
            <span style={{ color: '#7E22CE', fontWeight: 600 }}>-{formatVnd(v)}</span>
            <div style={{ fontSize: 11, color: '#64748B' }}>
              {row.exemptionPolicyName || `Giảm ${row.exemptionPercent}%`}
            </div>
          </div>
        ) : (
          '0 ₫'
        ),
    },
    {
      title: 'Thực thu',
      dataIndex: 'netPayableAmount',
      key: 'netPayableAmount',
      width: 130,
      align: 'right',
      render: (v: number) => <strong>{formatVnd(v)}</strong>,
    },
    {
      title: 'Đã nộp',
      dataIndex: 'paidAmount',
      key: 'paidAmount',
      width: 130,
      align: 'right',
      render: (v: number) => (
        <span style={{ color: v > 0 ? '#15803D' : '#64748B', fontWeight: v > 0 ? 600 : 400 }}>
          {formatVnd(v)}
        </span>
      ),
    },
    {
      title: 'Còn nợ',
      dataIndex: 'remainingAmount',
      key: 'remainingAmount',
      width: 130,
      align: 'right',
      render: (v: number) => (
        <span style={{ color: v > 0 ? '#C2410C' : '#64748B', fontWeight: v > 0 ? 700 : 400 }}>
          {formatVnd(v)}
        </span>
      ),
    },
    {
      title: 'Trạng thái & Phương thức',
      dataIndex: 'status',
      key: 'status',
      width: 210,
      render: (st: FeeInvoiceStatus, row) => (
        <Space direction="vertical" size={2}>
          <Tag color={FEE_INVOICE_STATUS_COLORS[st]} style={{ margin: 0 }}>
            {formatInvoiceStatus(st)}
          </Tag>
          {row.lastPaymentMethod && (
            <Tag
              color={FEE_PAYMENT_METHOD_COLORS[row.lastPaymentMethod]}
              style={{ margin: 0, fontSize: 11 }}
            >
              {formatPaymentMethod(row.lastPaymentMethod)}
            </Tag>
          )}
        </Space>
      ),
    },
    {
      title: 'Hạn nộp',
      dataIndex: 'dueDate',
      key: 'dueDate',
      width: 105,
      render: (d: string) => formatDateVn(d),
    },
    ...(access.canRecordPayment || access.canPrintReceipt
      ? [
          {
            title: 'Thao tác',
            key: 'actions',
            width: 190,
            render: (_: unknown, row: StudentFeeInvoiceDto) => {
              const latestReceipt = row.receipts[row.receipts.length - 1];
              const canCollect =
                access.canRecordPayment &&
                row.remainingAmount > 0 &&
                row.status !== 'PAID' &&
                row.status !== 'EXEMPT' &&
                row.status !== 'EXEMPT_100';

              return (
                <Space size={6} wrap>
                  {canCollect && (
                    <Button
                      size="small"
                      type="primary"
                      icon={<CreditCard size={13} />}
                      onClick={() => onOpenRecordPayment(row)}
                    >
                      Ghi nhận đã thu
                    </Button>
                  )}
                  {access.canPrintReceipt && latestReceipt && (
                    <Button
                      size="small"
                      icon={<Printer size={13} />}
                      onClick={() => onOpenPrintReceipt(latestReceipt)}
                    >
                      In biên lai
                    </Button>
                  )}
                </Space>
              );
            },
          },
        ]
      : []),
  ];

  return (
    <Card
      style={{ borderRadius: 8, border: '1px solid #CBD5E1' }}
      title={
        <Space>
          <Receipt size={18} color="#173B5B" />
          <span style={{ fontWeight: 700, color: '#173B5B' }}>
            Phiếu báo thu theo học sinh ({totalElements} phiếu)
          </span>
        </Space>
      }
      extra={
        access.canIssueInvoices && (
          <Button
            type="primary"
            icon={<FilePlus2 size={15} />}
            onClick={() => {
              setGenClassId(selectedClassId);
              setGenError(null);
              setGenModalOpen(true);
            }}
          >
            Phát hành phiếu báo thu
          </Button>
        )
      }
    >
      <Space wrap style={{ marginBottom: 14, width: '100%' }}>
        {!access.isHomeroomTeacher && (
          <Select
            aria-label="Lọc phiếu thu theo lớp"
            allowClear
            placeholder="Tất cả các lớp"
            style={{ width: 165, maxWidth: '100%' }}
            value={selectedClassId}
            onChange={(val) => onChangeClass(val)}
            options={classOptions}
          />
        )}
        <Select
          aria-label="Lọc trạng thái nộp"
          style={{ width: 185, maxWidth: '100%' }}
          value={selectedStatus}
          onChange={(val) => onChangeStatus(val as FeeInvoiceStatus | '')}
          options={[
            { value: '', label: 'Mọi trạng thái thu nộp' },
            { value: 'UNPAID', label: FEE_INVOICE_STATUS_LABELS.UNPAID },
            { value: 'PARTIAL', label: FEE_INVOICE_STATUS_LABELS.PARTIAL },
            { value: 'PAID', label: FEE_INVOICE_STATUS_LABELS.PAID },
            { value: 'OVERDUE', label: FEE_INVOICE_STATUS_LABELS.OVERDUE },
            { value: 'EXEMPT', label: FEE_INVOICE_STATUS_LABELS.EXEMPT },
          ]}
        />
        <Input.Search
          aria-label="Tìm học sinh hoặc số phiếu"
          allowClear
          placeholder="Tìm theo mã HS, họ tên, số phiếu..."
          style={{ width: 270, maxWidth: '100%' }}
          value={searchQuery}
          onChange={(e) => onChangeSearch(e.target.value)}
        />
      </Space>

      {invoices.length === 0 && !loading ? (
        <Empty description="Không có phiếu báo thu phù hợp bộ lọc hiện tại." />
      ) : (
        <Table<StudentFeeInvoiceDto>
          rowKey="id"
          size="small"
          bordered
          loading={loading}
          scroll={{ x: 1180 }}
          columns={columns}
          dataSource={invoices}
          pagination={{
            current: page,
            pageSize,
            total: totalElements,
            showSizeChanger: false,
            onChange: onChangePage,
          }}
          expandable={{
            expandedRowRender: (invoice) => (
              <Space direction="vertical" size="small" style={{ width: '100%' }}>
                <Typography.Text strong style={{ color: '#173B5B' }}>
                  Chi tiết khoản thu trong phiếu {invoice.invoiceNo}
                </Typography.Text>
                <Table<FeeInvoiceLineItemDto>
                  rowKey="id"
                  size="small"
                  bordered
                  pagination={false}
                  dataSource={invoice.items}
                  columns={[
                    { title: 'Mã khoản', dataIndex: 'feeCode', width: 130 },
                    { title: 'Nội dung khoản thu', dataIndex: 'feeName' },
                    {
                      title: 'Loại',
                      dataIndex: 'category',
                      width: 150,
                      render: (c: FeeInvoiceLineItemDto['category']) => (
                        <Tag color={FEE_CATEGORY_COLORS[c]}>{formatFeeCategory(c)}</Tag>
                      ),
                    },
                    {
                      title: 'Định mức',
                      dataIndex: 'baseAmount',
                      width: 120,
                      align: 'right',
                      render: (v: number) => formatVnd(v),
                    },
                    {
                      title: 'Miễn giảm',
                      dataIndex: 'exemptionAmount',
                      width: 120,
                      align: 'right',
                      render: (v: number) => (v > 0 ? `-${formatVnd(v)}` : '0 ₫'),
                    },
                    {
                      title: 'Thực thu',
                      dataIndex: 'netAmount',
                      width: 120,
                      align: 'right',
                      render: (v: number) => <strong>{formatVnd(v)}</strong>,
                    },
                  ]}
                />
                {invoice.receipts.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                    <Typography.Text strong>Biên lai đã phát hành:</Typography.Text>
                    {invoice.receipts.map((rc) => (
                      <Button
                        key={rc.id}
                        size="small"
                        icon={<Printer size={13} />}
                        onClick={() => onOpenPrintReceipt(rc)}
                      >
                        {rc.receiptNo} ({formatVnd(rc.amountCollected)})
                      </Button>
                    ))}
                  </div>
                )}
              </Space>
            ),
          }}
        />
      )}

      <Modal
        open={genModalOpen}
        title="Phát hành phiếu báo thu học sinh theo danh mục & chế độ miễn giảm"
        onCancel={() => setGenModalOpen(false)}
        onOk={() => void handleGenerateConfirm()}
        okText="Phát hành phiếu thu"
        cancelText="Hủy"
        confirmLoading={generating}
      >
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          {genError && <Alert type="error" showIcon message={genError} />}
          <Alert
            type="info"
            showIcon
            message="Hệ thống sẽ tự động tổng hợp các khoản thu đang hiệu lực và trừ mức miễn/giảm đã duyệt của từng học sinh."
          />
          <div>
            <Typography.Text strong>Kỳ phát hành</Typography.Text>
            <Select
              aria-label="Kỳ phát hành phiếu thu"
              style={{ width: '100%' }}
              value={genTermScope}
              onChange={(v) => setGenTermScope(v as FeeTermScope)}
              options={[
                { value: 'HK1', label: FEE_TERM_SCOPE_LABELS.HK1 },
                { value: 'HK2', label: FEE_TERM_SCOPE_LABELS.HK2 },
                { value: 'FULL_YEAR', label: FEE_TERM_SCOPE_LABELS.FULL_YEAR },
              ]}
            />
          </div>
          <div>
            <Typography.Text strong>Phạm vi lớp học</Typography.Text>
            <Select
              aria-label="Phạm vi lớp phát hành"
              allowClear
              placeholder="Toàn trường (tất cả 12 lớp)"
              style={{ width: '100%' }}
              value={genClassId}
              onChange={(v) => setGenClassId(v)}
              options={classOptions}
            />
          </div>
          <div>
            <Typography.Text strong>Hạn nộp dự kiến</Typography.Text>
            <Input
              aria-label="Hạn nộp phiếu báo thu"
              type="date"
              value={genDueDate}
              onChange={(e) => setGenDueDate(e.target.value)}
            />
          </div>
        </Space>
      </Modal>
    </Card>
  );
};
