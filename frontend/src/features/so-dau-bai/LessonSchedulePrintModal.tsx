import React from 'react';
import { Button, Modal, message } from 'antd';
import { Printer } from 'lucide-react';

export interface LessonSchedulePrintModalProps {
  open: boolean;
  onClose: () => void;
  printHtml: string;
}

export const LessonSchedulePrintModal: React.FC<LessonSchedulePrintModalProps> = ({
  open,
  onClose,
  printHtml,
}) => {
  const handlePrint = () => {
    const printWin = window.open('', '_blank', 'width=1024,height=780');
    if (printWin) {
      printWin.document.open();
      printWin.document.write(printHtml);
      printWin.document.close();
      printWin.focus();
      printWin.print();
    } else {
      void message.info(
        'Trình duyệt chặn cửa sổ bật lên — thầy/cô có thể nhấn Ctrl+P trực tiếp trên khung bản in A4.'
      );
    }
  };

  return (
    <Modal
      open={open}
      width="min(920px, 96vw)"
      title="Xem trước bản in A4 — Lịch báo giảng tuần"
      onCancel={onClose}
      footer={[
        <Button key="close" onClick={onClose}>
          Đóng xem trước
        </Button>,
        <Button key="print" type="primary" icon={<Printer size={15} />} onClick={handlePrint}>
          In / Lưu PDF
        </Button>,
      ]}
      destroyOnHidden
    >
      <iframe
        title="Bản in lịch báo giảng tuần"
        srcDoc={printHtml}
        style={{
          width: '100%',
          height: 540,
          border: '1px solid #CBD5E1',
          borderRadius: 6,
          background: '#FFFFFF',
        }}
      />
    </Modal>
  );
};
