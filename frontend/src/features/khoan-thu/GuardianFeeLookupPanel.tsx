import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Descriptions,
  Empty,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import { Printer, ShieldCheck, Wallet } from 'lucide-react';
import { academicApi } from '@/api/academic';
import { schoolFeeApi } from './api';
import {
  FEE_CATEGORY_COLORS,
  FEE_INVOICE_STATUS_COLORS,
  FEE_PAYMENT_METHOD_COLORS,
  formatDateVn,
  formatExemptionType,
  formatFeeCategory,
  formatFeeTermScope,
  formatInvoiceStatus,
  formatPaymentMethod,
  formatVnd,
} from './labels';
import type { FeeInvoiceLineItemDto, FeeReceiptDto } from './types';

export interface GuardianFeeLookupPanelProps {
  academicYearId?: number;
  isGuardian: boolean;
  onOpenPrintReceipt: (receipt: FeeReceiptDto) => void;
}

export const GuardianFeeLookupPanel: React.FC<GuardianFeeLookupPanelProps> = ({
  academicYearId,
  isGuardian,
  onOpenPrintReceipt,
}) => {
  const linksQuery = useQuery({
    queryKey: ['academic', 'my-verified-links', 'school-fees'],
    queryFn: () => academicApi.links(true),
    enabled: isGuardian,
    retry: false,
  });

  const verifiedLinks = (linksQuery.data ?? []).filter((lnk) => lnk.status === 'VERIFIED');
  const [selectedChildId, setSelectedChildId] = useState<number | undefined>();

  const effectiveStudentId = isGuardian
    ? selectedChildId && verifiedLinks.some((l) => l.studentId === selectedChildId)
      ? selectedChildId
      : verifiedLinks[0]?.studentId
    : undefined;

  const canFetchMyInvoices = academicYearId !== undefined && (!isGuardian || !!effectiveStudentId);

  const myInvoicesQuery = useQuery({
    queryKey: ['school-fees', 'my-invoices', academicYearId, effectiveStudentId],
    queryFn: () =>
      schoolFeeApi.listMyInvoices({
        academicYearId,
        studentId: effectiveStudentId,
      }),
    enabled: canFetchMyInvoices,
    retry: false,
  });

  if (isGuardian && linksQuery.isSuccess && verifiedLinks.length === 0) {
    return (
      <Alert
        type="info"
        showIcon
        message="Chưa có liên kết con em được xác minh (VERIFIED)"
        description="Phụ huynh vui lòng gửi yêu cầu liên kết học sinh tại mục Học vụ / Hồ sơ học sinh và chờ Giáo vụ xác minh để tra cứu phiếu báo thu và biên lai của con."
      />
    );
  }

  const invoices = myInvoicesQuery.data ?? [];

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      {isGuardian && verifiedLinks.length > 0 && (
        <Card size="small" style={{ borderRadius: 8, border: '1px solid #BFDBFE' }}>
          <Space wrap align="center">
            <Wallet size={18} color="#173B5B" />
            <Typography.Text strong>Chọn con em cần tra cứu khoản thu:</Typography.Text>
            <Select
              aria-label="Chọn con em tra cứu khoản thu"
              style={{ width: 300, maxWidth: '100%' }}
              value={effectiveStudentId}
              onChange={(val) => setSelectedChildId(val)}
              options={verifiedLinks.map((lnk) => ({
                value: lnk.studentId,
                label: `${lnk.studentCode ?? 'HS'} — ${lnk.studentName ?? 'Học sinh'} (${lnk.relationship})`,
              }))}
            />
          </Space>
        </Card>
      )}

      <Alert
        type="info"
        showIcon
        message="Hướng dẫn nộp các khoản thu tại Trường THPT Phan Văn Hớn"
        description="Nhà trường KHÔNG tích hợp cổng thanh toán trực tuyến trên cổng thông tin này. Phụ huynh nộp trực tiếp tại Phòng Kế toán nhà trường hoặc chuyển khoản theo thông báo giấy rồi mang chứng từ để kế toán đối soát và cấp biên lai."
      />

      {myInvoicesQuery.error && (
        <Alert
          type="error"
          showIcon
          message="Không thể tải thông tin phiếu báo thu"
          description={
            myInvoicesQuery.error instanceof Error
              ? myInvoicesQuery.error.message
              : 'Lỗi truy vấn phiếu báo thu cá nhân.'
          }
        />
      )}

      {myInvoicesQuery.isSuccess && invoices.length === 0 && (
        <Card style={{ borderRadius: 8 }}>
          <Empty description="Hiện chưa có phiếu báo thu nào được phát hành cho học sinh trong năm học này." />
        </Card>
      )}

      {invoices.map((inv) => (
        <Card
          key={inv.id}
          data-testid={`guardian-invoice-card-${inv.id}`}
          style={{ borderRadius: 8, border: '1px solid #CBD5E1' }}
          title={
            <Space wrap>
              <span style={{ fontWeight: 700, color: '#173B5B' }}>
                Phiếu báo thu {inv.invoiceNo} — {formatFeeTermScope(inv.termScope)} ({inv.academicYearName})
              </span>
              <Tag color={FEE_INVOICE_STATUS_COLORS[inv.status]}>
                {formatInvoiceStatus(inv.status)}
              </Tag>
            </Space>
          }
        >
          <Descriptions
            bordered
            size="small"
            column={{ xs: 1, sm: 2, md: 3 }}
            style={{ marginBottom: 14 }}
            items={[
              {
                key: 'student',
                label: 'Học sinh',
                children: (
                  <span>
                    <strong>{inv.studentName}</strong> (<code>{inv.studentCode}</code>) — Lớp{' '}
                    {inv.className}
                  </span>
                ),
              },
              {
                key: 'exemption',
                label: 'Đối tượng miễn/giảm',
                children: inv.exemptionPercent > 0 ? (
                  <Tag color="purple" icon={<ShieldCheck size={12} />}>
                    {' '}
                    {inv.exemptionPolicyName || formatExemptionType(inv.exemptionType)} (-
                    {inv.exemptionPercent}%)
                  </Tag>
                ) : (
                  'Không thuộc diện miễn giảm'
                ),
              },
              {
                key: 'dueDate',
                label: 'Hạn nộp',
                children: formatDateVn(inv.dueDate),
              },
              {
                key: 'netPayable',
                label: 'Tổng phải nộp (sau miễn giảm)',
                children: <strong>{formatVnd(inv.netPayableAmount)}</strong>,
              },
              {
                key: 'paid',
                label: 'Đã ghi nhận nộp',
                children: (
                  <span style={{ color: '#15803D', fontWeight: 600 }}>
                    {formatVnd(inv.paidAmount)}
                  </span>
                ),
              },
              {
                key: 'remaining',
                label: 'Số tiền còn phải nộp',
                children: (
                  <strong style={{ color: inv.remainingAmount > 0 ? '#C2410C' : '#15803D' }}>
                    {formatVnd(inv.remainingAmount)}
                  </strong>
                ),
              },
            ]}
          />

          <Table<FeeInvoiceLineItemDto>
            rowKey="id"
            size="small"
            bordered
            pagination={false}
            scroll={{ x: 680 }}
            dataSource={inv.items}
            style={{ marginBottom: 14 }}
            columns={[
              { title: 'Nội dung khoản thu', dataIndex: 'feeName' },
              {
                title: 'Phân loại',
                dataIndex: 'category',
                width: 155,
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
                title: 'Thành tiền phải nộp',
                dataIndex: 'netAmount',
                width: 145,
                align: 'right',
                render: (v: number) => <strong>{formatVnd(v)}</strong>,
              },
            ]}
          />

          {inv.receipts.length > 0 && (
            <div
              style={{
                padding: '10px 12px',
                background: '#F8FAFC',
                border: '1px solid #E2E8F0',
                borderRadius: 6,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <Space wrap>
                <Typography.Text strong>Biên lai đã nộp:</Typography.Text>
                {inv.receipts.map((rc) => (
                  <Space key={rc.id} size={6} wrap>
                    <Tag color={FEE_PAYMENT_METHOD_COLORS[rc.paymentMethod]}>
                      {rc.receiptNo} · {formatVnd(rc.amountCollected)} (
                      {formatPaymentMethod(rc.paymentMethod)})
                    </Tag>
                    <Button
                      size="small"
                      type="primary"
                      ghost
                      icon={<Printer size={13} />}
                      onClick={() => onOpenPrintReceipt(rc)}
                    >
                      Xem & In biên lai
                    </Button>
                  </Space>
                ))}
              </Space>
            </div>
          )}
        </Card>
      ))}
    </Space>
  );
};
