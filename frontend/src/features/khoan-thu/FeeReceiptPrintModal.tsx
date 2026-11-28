import React, { useMemo, useState } from 'react';
import { Alert, Button, Modal, Segmented, Space, message } from 'antd';
import { Printer } from 'lucide-react';
import { buildFeeReceiptPrintHtml } from './receiptHtml';
import type { FeeReceiptDto, ReceiptPaperSize } from './types';

export interface FeeReceiptPrintModalProps {
  open: boolean;
  receipt: FeeReceiptDto | null;
  onClose: () => void;
}

export const FeeReceiptPrintModal: React.FC<FeeReceiptPrintModalProps> = ({
  open,
  receipt,
  onClose,
}) => {
  const [paperSize, setPaperSize] = useState<ReceiptPaperSize>('A5');

  const safeHtml = useMemo(() => {
    if (!receipt) return '';
    return buildFeeReceiptPrintHtml(receipt, paperSize);
  }, [receipt, paperSize]);

  const handleOpenBrowserPrint = () => {
    if (!safeHtml) return;
    const printWin = window.open('', '_blank', 'width=940,height=760');
    if (printWin) {
      printWin.document.open();
      printWin.document.write(safeHtml);
      printWin.document.close();
      printWin.focus();
      printWin.print();
    } else {
      void message.info(
        'Trình duyệt chặn cửa sổ bật lên — bạn có thể nhấn tổ hợp Ctrl+P để in hoặc lưu PDF.'
      );
    }
  };

  return (
    <Modal
      open={open && !!receipt}
      title={
        receipt
          ? `Biên lai thu tiền nội bộ ${receipt.receiptNo} — Trường THPT Phan Văn Hớn`
          : 'Biên lai thu tiền nội bộ'
      }
      width={900}
      onCancel={onClose}
      footer={[
        <Button key="close" onClick={onClose}>
          Đóng xem trước
        </Button>,
        <Button
          key="print"
          type="primary"
          icon={<Printer size={15} />}
          onClick={handleOpenBrowserPrint}
        >
          In biên lai / Lưu PDF ({paperSize})
        </Button>,
      ]}
    >
      {receipt && (
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 8,
            }}
          >
            <Alert
              type="warning"
              showIcon
              style={{ flex: 1, minWidth: 260 }}
              message="Số liệu minh họa phục vụ quản lý nội bộ — Biên lai chỉ xác nhận ghi sổ kế toán mô phỏng, không có giá trị thanh toán điện tử."
            />
            <Segmented
              aria-label="Chọn khổ giấy in biên lai"
              value={paperSize}
              onChange={(val) => setPaperSize(val as ReceiptPaperSize)}
              options={[
                { value: 'A5', label: 'Khổ A5 ngang (Chuẩn biên lai)' },
                { value: 'A4', label: 'Khổ A4 dọc' },
              ]}
            />
          </div>

          <iframe
            data-testid="fee-receipt-preview-iframe"
            title="Xem trước biên lai thu tiền"
            sandbox="allow-same-origin"
            srcDoc={safeHtml}
            style={{
              width: '100%',
              height: 500,
              border: '1px solid #CBD5E1',
              borderRadius: 6,
              background: '#FFFFFF',
            }}
          />
        </Space>
      )}
    </Modal>
  );
};
