import React from 'react';
import { Button, Modal, message } from 'antd';
import { Printer } from 'lucide-react';

export interface ProvisionalCertificatePrintModalProps {
  open: boolean;
  studentName?: string;
  certificateHtml: string | null;
  onClose: () => void;
}

export const ProvisionalCertificatePrintModal: React.FC<ProvisionalCertificatePrintModalProps> = ({
  open,
  studentName,
  certificateHtml,
  onClose,
}) => {
  const handleOpenBrowserPrint = () => {
    if (!certificateHtml) return;
    const printWin = window.open('', '_blank', 'width=960,height=820');
    if (printWin) {
      printWin.document.open();
      printWin.document.write(certificateHtml);
      printWin.document.close();
      printWin.focus();
      printWin.print();
    } else {
      void message.info(
        'Trình duyệt chặn cửa sổ bật lên — bạn có thể nhấn Ctrl+P trực tiếp trên bản xem trước A4.'
      );
    }
  };

  return (
    <Modal
      open={open && Boolean(certificateHtml)}
      title={
        studentName
          ? `Giấy chứng nhận tốt nghiệp THPT tạm thời — ${studentName} (Bản mô phỏng)`
          : 'Giấy chứng nhận tốt nghiệp THPT tạm thời (Bản mô phỏng)'
      }
      width="min(900px, calc(100vw - 24px))"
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
          In A4 / Lưu PDF
        </Button>,
      ]}
      destroyOnHidden
    >
      {certificateHtml && (
        <iframe
          data-testid="graduation-certificate-iframe"
          title="Xem trước Giấy chứng nhận tốt nghiệp THPT tạm thời A4"
          srcDoc={certificateHtml}
          sandbox="allow-modals"
          style={{
            width: '100%',
            height: 540,
            border: '1px solid #CBD5E1',
            borderRadius: 6,
            background: '#FFFFFF',
          }}
        />
      )}
    </Modal>
  );
};
