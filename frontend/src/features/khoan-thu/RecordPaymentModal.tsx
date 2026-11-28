import React, { useState } from 'react';
import {
  Alert,
  Button,
  Checkbox,
  Descriptions,
  Input,
  InputNumber,
  Modal,
  Radio,
  Space,
  Typography,
} from 'antd';
import { CheckCircle2 } from 'lucide-react';
import {
  ACCOUNTING_ONLY_MODAL_NOTICE,
  FEE_PAYMENT_METHOD_LABELS,
  formatVnd,
} from './labels';
import type {
  FeePaymentMethod,
  RecordFeePaymentPayload,
  StudentFeeInvoiceDto,
} from './types';

export interface RecordPaymentModalProps {
  open: boolean;
  invoice: StudentFeeInvoiceDto | null;
  submitting: boolean;
  errorMessage?: string | null;
  onCancel: () => void;
  onSubmit: (payload: RecordFeePaymentPayload) => void;
}

const RecordPaymentFormBody: React.FC<{
  invoice: StudentFeeInvoiceDto;
  submitting: boolean;
  errorMessage?: string | null;
  onCancel: () => void;
  onSubmit: (payload: RecordFeePaymentPayload) => void;
}> = ({ invoice, submitting, errorMessage, onCancel, onSubmit }) => {
  const [paymentMethod, setPaymentMethod] = useState<FeePaymentMethod>('CASH');
  const [amount, setAmount] = useState<number>(invoice.remainingAmount);
  const [payerName, setPayerName] = useState<string>(`Phụ huynh em ${invoice.studentName}`);
  const [referenceCode, setReferenceCode] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [acknowledged, setAcknowledged] = useState<boolean>(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleConfirm = () => {
    if (!Number.isFinite(amount) || amount <= 0) {
      setLocalError('Số tiền ghi nhận phải lớn hơn 0 ₫.');
      return;
    }
    if (amount > invoice.remainingAmount) {
      setLocalError(
        `Số tiền thu không được vượt quá số còn nợ (${formatVnd(invoice.remainingAmount)}).`
      );
      return;
    }
    if (!payerName.trim()) {
      setLocalError('Vui lòng nhập họ tên người nộp tiền trên biên lai.');
      return;
    }
    if (!acknowledged) {
      setLocalError(
        'Vui lòng tích xác nhận chỉ ghi nhận sổ sách kế toán nội bộ sau khi đã thu/đối soát thực tế.'
      );
      return;
    }
    setLocalError(null);
    onSubmit({
      amount: Math.round(amount),
      paymentMethod,
      payerName: payerName.trim(),
      referenceCode: referenceCode.trim() ? referenceCode.trim() : null,
      notes: notes.trim() ? notes.trim() : null,
      acknowledgedAccountingOnly: true,
      version: invoice.version,
    });
  };

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Alert
        data-testid="record-payment-accounting-notice"
        type="warning"
        showIcon
        message="Lưu ý nghiệp vụ: Chỉ ghi nhận sổ sách kế toán"
        description={ACCOUNTING_ONLY_MODAL_NOTICE}
      />

      {(localError || errorMessage) && (
        <Alert type="error" showIcon message={localError || errorMessage} />
      )}

      <Descriptions
        bordered
        size="small"
        column={{ xs: 1, sm: 2 }}
        items={[
          {
            key: 'student',
            label: 'Học sinh',
            children: (
              <span>
                <strong>{invoice.studentName}</strong> ({invoice.studentCode}) — Lớp{' '}
                {invoice.className}
              </span>
            ),
          },
          {
            key: 'exemption',
            label: 'Chế độ miễn/giảm',
            children: invoice.exemptionPolicyName
              ? `${invoice.exemptionPolicyName} (-${invoice.exemptionPercent}%)`
              : 'Không thuộc diện miễn giảm',
          },
          {
            key: 'netPayable',
            label: 'Thực thu sau miễn giảm',
            children: <strong>{formatVnd(invoice.netPayableAmount)}</strong>,
          },
          {
            key: 'remaining',
            label: 'Số tiền còn phải nộp',
            children: (
              <strong style={{ color: '#C2410C' }}>
                {formatVnd(invoice.remainingAmount)}
              </strong>
            ),
          },
        ]}
      />

      <div>
        <Typography.Text strong style={{ display: 'block', marginBottom: 6 }}>
          Phương thức ghi nhận thu nộp
        </Typography.Text>
        <Radio.Group
          aria-label="Phương thức ghi nhận thu nộp"
          value={paymentMethod}
          onChange={(e) => setPaymentMethod(e.target.value as FeePaymentMethod)}
        >
          <Space direction="vertical" size={6}>
            <Radio value="CASH">{FEE_PAYMENT_METHOD_LABELS.CASH}</Radio>
            <Radio value="BANK_TRANSFER_RECORDED">
              {FEE_PAYMENT_METHOD_LABELS.BANK_TRANSFER_RECORDED}
            </Radio>
          </Space>
        </Radio.Group>
      </div>

      <div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 8,
            marginBottom: 6,
          }}
        >
          <Typography.Text strong>Số tiền thu lần này (VNĐ)</Typography.Text>
          <Space size={6}>
            <Button
              size="small"
              onClick={() => setAmount(invoice.remainingAmount)}
            >
              Thu đủ ({formatVnd(invoice.remainingAmount)})
            </Button>
            {invoice.remainingAmount >= 200000 && (
              <Button
                size="small"
                onClick={() => setAmount(Math.round(invoice.remainingAmount / 2))}
              >
                Nộp 50% ({formatVnd(Math.round(invoice.remainingAmount / 2))})
              </Button>
            )}
          </Space>
        </div>
        <InputNumber
          aria-label="Số tiền thu lần này"
          style={{ width: '100%' }}
          min={1000}
          max={invoice.remainingAmount}
          step={10000}
          value={amount}
          onChange={(val) => setAmount(typeof val === 'number' ? val : 0)}
        />
      </div>

      <div>
        <Typography.Text strong style={{ display: 'block', marginBottom: 6 }}>
          Họ tên người nộp tiền (in trên biên lai)
        </Typography.Text>
        <Input
          aria-label="Họ tên người nộp tiền"
          value={payerName}
          onChange={(e) => setPayerName(e.target.value)}
          placeholder="Ví dụ: Phụ huynh Nguyễn Văn An"
        />
      </div>

      {(paymentMethod === 'BANK_TRANSFER_RECORDED' || paymentMethod === 'BANK_TRANSFER') && (
        <div>
          <Typography.Text strong style={{ display: 'block', marginBottom: 6 }}>
            Mã chứng từ / Tham chiếu sao kê ngân hàng (đối soát thủ công)
          </Typography.Text>
          <Input
            aria-label="Mã chứng từ đối soát ngân hàng"
            value={referenceCode}
            onChange={(e) => setReferenceCode(e.target.value)}
            placeholder="Ví dụ: FT2633200918 — Sao kê Vietcombank ngày 28/11/2026"
          />
        </div>
      )}

      <div>
        <Typography.Text strong style={{ display: 'block', marginBottom: 6 }}>
          Ghi chú sổ sách kế toán
        </Typography.Text>
        <Input.TextArea
          aria-label="Ghi chú sổ sách kế toán"
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Ghi chú đợt thu hoặc chứng từ kèm theo (nếu có)..."
        />
      </div>

      <Checkbox
        checked={acknowledged}
        onChange={(e) => setAcknowledged(e.target.checked)}
      >
        Tôi xác nhận đã thu tiền mặt tại quầy hoặc đối soát chứng từ chuyển khoản thực tế; thao tác này{' '}
        <strong>chỉ ghi nhận trạng thái sổ sách nội bộ</strong>.
      </Checkbox>

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
        <Button onClick={onCancel} disabled={submitting}>
          Hủy bỏ
        </Button>
        <Button
          type="primary"
          icon={<CheckCircle2 size={15} />}
          loading={submitting}
          onClick={handleConfirm}
        >
          Xác nhận ghi sổ đã thu
        </Button>
      </div>
    </Space>
  );
};

export const RecordPaymentModal: React.FC<RecordPaymentModalProps> = ({
  open,
  invoice,
  submitting,
  errorMessage,
  onCancel,
  onSubmit,
}) => {
  return (
    <Modal
      open={open && !!invoice}
      title={
        invoice
          ? `Ghi nhận đã thu — Phiếu ${invoice.invoiceNo} (${invoice.studentName})`
          : 'Ghi nhận đã thu khoản thu nội bộ'
      }
      width={680}
      onCancel={onCancel}
      footer={null}
    >
      {open && invoice && (
        <RecordPaymentFormBody
          key={`${invoice.id}-${invoice.version}`}
          invoice={invoice}
          submitting={submitting}
          errorMessage={errorMessage}
          onCancel={onCancel}
          onSubmit={onSubmit}
        />
      )}
    </Modal>
  );
};
