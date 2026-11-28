import React, { useState } from 'react';
import {
  Alert,
  Checkbox,
  Descriptions,
  Divider,
  Input,
  Modal,
  Space,
  Tag,
  Typography,
} from 'antd';
import { Lock, ShieldAlert } from 'lucide-react';
import { UnifiedErrorAlert } from '@/components/common/UnifiedErrorState';
import { formatRolloverDate, normalizeYearPhrase } from './labels';
import type { RolloverPreviewResponse, RolloverTermInput } from './types';

export interface RolloverConfirmModalProps {
  open: boolean;
  sourceYearName: string;
  targetYearName: string;
  startDate: string;
  endDate: string;
  terms: RolloverTermInput[];
  preview: RolloverPreviewResponse | null;
  operatorRoleLabel: string;
  isSubmitting: boolean;
  submitError: unknown;
  onCancel: () => void;
  onConfirm: () => void;
}

export const RolloverConfirmModal: React.FC<RolloverConfirmModalProps> = ({
  open,
  sourceYearName,
  targetYearName,
  startDate,
  endDate,
  terms,
  preview,
  operatorRoleLabel,
  isSubmitting,
  submitError,
  onCancel,
  onConfirm,
}) => {
  const [checkedNumbersVerified, setCheckedNumbersVerified] = useState(false);
  const [checkedReadOnlyLock, setCheckedReadOnlyLock] = useState(false);
  const [typedPhrase, setTypedPhrase] = useState('');

  const resetLocalState = () => {
    setCheckedNumbersVerified(false);
    setCheckedReadOnlyLock(false);
    setTypedPhrase('');
  };

  const handleClose = () => {
    if (isSubmitting) return;
    resetLocalState();
    onCancel();
  };

  const expectedYear = preview?.targetYearName || targetYearName;
  const isPhraseMatched =
    Boolean(expectedYear) &&
    normalizeYearPhrase(typedPhrase) === normalizeYearPhrase(expectedYear);

  const canConfirm =
    Boolean(preview && preview.canConfirm && preview.blockers.length === 0) &&
    checkedNumbersVerified &&
    checkedReadOnlyLock &&
    isPhraseMatched &&
    !isSubmitting;

  return (
    <Modal
      open={open}
      title={
        <Space size={8} wrap>
          <ShieldAlert size={20} color="#B91C1C" />
          <span>Bước 3 — Xác nhận 2 lớp kết chuyển năm học chính thức</span>
        </Space>
      }
      width="min(680px, calc(100vw - 24px))"
      onCancel={handleClose}
      onOk={() => {
        if (!canConfirm) return;
        onConfirm();
      }}
      okText="Thực hiện kết chuyển chính thức"
      cancelText="Hủy bỏ"
      okButtonProps={{
        danger: true,
        disabled: !canConfirm,
        loading: isSubmitting,
      }}
      afterClose={resetLocalState}
      destroyOnHidden
    >
      {preview && (
        <Space direction="vertical" size={14} style={{ width: '100%' }}>
          {submitError !== null && submitError !== undefined && (
            <UnifiedErrorAlert
              title="Thực hiện kết chuyển chính thức không thành công"
              error={submitError}
            />
          )}

          <Alert
            type="warning"
            showIcon
            icon={<Lock size={18} />}
            message={`Thao tác cấp ${operatorRoleLabel} — Đóng năm cũ chỉ đọc & Mở năm học mới`}
            description={`Sau khi xác nhận, năm học ${sourceYearName} sẽ chuyển sang chế độ chỉ đọc; hệ thống đồng thời mở mới năm học ${expectedYear} cùng ${terms.length} học kỳ. Bạn vẫn có thể hoàn tác trong ngày nếu phát hiện sai sót.`}
          />

          <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }}>
            <Descriptions.Item label="Chu trình kết chuyển" span={2}>
              <strong>
                {sourceYearName} → {expectedYear}
              </strong>{' '}
              ({formatRolloverDate(preview.startDate ?? startDate)} –{' '}
              {formatRolloverDate(preview.endDate ?? endDate)})
            </Descriptions.Item>
            <Descriptions.Item label="HS lên lớp thẳng">
              <Tag color="success">{preview.counts.promoted} HS</Tag>
            </Descriptions.Item>
            <Descriptions.Item label="HS ở lại lớp">
              <Tag color="warning">{preview.counts.retained} HS</Tag>
            </Descriptions.Item>
            <Descriptions.Item label="HS lớp 12 ra trường">
              <Tag color="blue">{preview.counts.graduated} HS</Tag>{' '}
              <span>Đã tốt nghiệp ra trường</span>
            </Descriptions.Item>
            <Descriptions.Item label="Khởi tạo học vụ mới">
              Mở {preview.classes.length} lớp · {terms.length} học kỳ ·{' '}
              {preview.assignmentCount} phân công
            </Descriptions.Item>
          </Descriptions>

          <Divider style={{ margin: '4px 0' }} />

          {/* Lớp xác nhận 1: Cam kết kiểm duyệt nghiệp vụ */}
          <div>
            <Typography.Text strong style={{ color: '#173B5B', display: 'block', marginBottom: 8 }}>
              Lớp xác nhận 1 — Cam kết kiểm duyệt nghiệp vụ ({operatorRoleLabel})
            </Typography.Text>
            <Space direction="vertical" size={8} style={{ width: '100%' }}>
              <Checkbox
                checked={checkedNumbersVerified}
                onChange={(e) => setCheckedNumbersVerified(e.target.checked)}
              >
                Tôi đã kiểm tra kỹ bảng chạy thử sĩ số từng lớp, số học sinh lên lớp giữ nguyên tổ hợp môn, ở lại lớp và danh sách học sinh lớp 12 chuyển trạng thái Đã tốt nghiệp ra trường.
              </Checkbox>
              <Checkbox
                checked={checkedReadOnlyLock}
                onChange={(e) => setCheckedReadOnlyLock(e.target.checked)}
              >
                Tôi đồng ý đóng năm học {sourceYearName} sang chế độ chỉ đọc và mở chính thức năm học {expectedYear} kèm {terms.length} học kỳ.
              </Checkbox>
            </Space>
          </div>

          {/* Lớp xác nhận 2: Nhập lại niên khóa đích để khóa chống bấm nhầm */}
          <div>
            <Typography.Text strong style={{ color: '#173B5B', display: 'block', marginBottom: 6 }}>
              Lớp xác nhận 2 — Nhập đúng niên khóa đích <code>{expectedYear}</code> để mở khóa thực thi
            </Typography.Text>
            <Input
              aria-label="Nhập lại năm học đích để xác nhận"
              placeholder={`Nhập chính xác: ${expectedYear}`}
              value={typedPhrase}
              onChange={(e) => setTypedPhrase(e.target.value)}
              maxLength={30}
            />
            {typedPhrase.trim() !== '' && !isPhraseMatched && (
              <Typography.Text type="danger" style={{ fontSize: 12, display: 'block', marginTop: 4 }}>
                Chuỗi xác nhận chưa khớp với niên khóa đích ({expectedYear}).
              </Typography.Text>
            )}
          </div>
        </Space>
      )}
    </Modal>
  );
};
