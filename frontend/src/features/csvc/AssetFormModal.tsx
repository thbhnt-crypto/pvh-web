import React, { useEffect } from 'react';
import {
  Alert,
  Checkbox,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
} from 'antd';
import {
  ASSET_CATEGORY_SELECT_OPTIONS,
  ASSET_STATUS_SELECT_OPTIONS,
} from './labels';
import type {
  FacilityAssetCategory,
  FacilityAssetDto,
  FacilityAssetStatus,
  FacilityRoomDto,
  UpsertFacilityAssetPayload,
} from './types';

const DEFAULT_PUT_INTO_USE_YEAR = 2026;

interface AssetFormValues {
  assetCode: string;
  name: string;
  category: FacilityAssetCategory;
  roomId: number | null;
  putIntoUseYear: number;
  illustrativeOriginalCost: number;
  quantity: number;
  unit: string;
  isBorrowable: boolean;
  status: FacilityAssetStatus;
  serialNumber?: string;
  notes?: string;
}

export interface AssetFormModalProps {
  open: boolean;
  editingAsset: FacilityAssetDto | null;
  rooms: FacilityRoomDto[];
  submitting: boolean;
  errorMessage: string | null;
  onCancel: () => void;
  onSubmit: (payload: UpsertFacilityAssetPayload) => Promise<void>;
}

export const AssetFormModal: React.FC<AssetFormModalProps> = ({
  open,
  editingAsset,
  rooms,
  submitting,
  errorMessage,
  onCancel,
  onSubmit,
}) => {
  const [form] = Form.useForm<AssetFormValues>();

  useEffect(() => {
    if (!open) return;
    if (editingAsset) {
      form.setFieldsValue({
        assetCode: editingAsset.assetCode,
        name: editingAsset.name,
        category: editingAsset.category,
        roomId: editingAsset.roomId,
        putIntoUseYear: editingAsset.putIntoUseYear,
        illustrativeOriginalCost: editingAsset.illustrativeOriginalCost,
        quantity: editingAsset.quantity,
        unit: editingAsset.unit,
        isBorrowable: editingAsset.isBorrowable,
        status: editingAsset.status,
        serialNumber: editingAsset.serialNumber ?? '',
        notes: editingAsset.notes ?? '',
      });
    } else {
      form.resetFields();
      form.setFieldsValue({
        category: 'PROJECTOR_DISPLAY',
        roomId: rooms[0]?.id ?? null,
        putIntoUseYear: DEFAULT_PUT_INTO_USE_YEAR,
        illustrativeOriginalCost: 12000000,
        quantity: 1,
        unit: 'Bộ',
        isBorrowable: true,
        status: 'GOOD',
      });
    }
  }, [open, editingAsset, rooms, form]);

  const handleOk = async () => {
    const values = await form.validateFields();
    await onSubmit({
      assetCode: values.assetCode.trim(),
      name: values.name.trim(),
      category: values.category,
      roomId: values.roomId ?? null,
      putIntoUseYear: values.putIntoUseYear,
      illustrativeOriginalCost: values.illustrativeOriginalCost,
      quantity: values.quantity,
      unit: values.unit.trim() || 'Bộ',
      isBorrowable: Boolean(values.isBorrowable),
      status: values.status,
      serialNumber: values.serialNumber?.trim() || null,
      notes: values.notes?.trim() || null,
      version: editingAsset?.version,
    });
  };

  return (
    <Modal
      open={open}
      title={
        editingAsset
          ? `Cập nhật thiết bị / tài sản (${editingAsset.assetCode})`
          : 'Thêm thiết bị / tài sản dạy học mới'
      }
      width="min(680px, calc(100vw - 24px))"
      okText={editingAsset ? 'Lưu cập nhật' : 'Thêm tài sản'}
      cancelText="Hủy"
      confirmLoading={submitting}
      onCancel={onCancel}
      onOk={() => void handleOk()}
      destroyOnClose
    >
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 14 }}
        message="Lưu ý số liệu nguyên giá tài sản"
        description="Nguyên giá trên hồ sơ thiết bị là số liệu minh họa phục vụ quản lý tài sản và kiểm kê nội bộ nhà trường."
      />

      {errorMessage && (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 14 }}
          message="Không thể lưu thông tin tài sản"
          description={errorMessage}
        />
      )}

      <Form<AssetFormValues> form={form} layout="vertical">
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: 12,
          }}
        >
          <Form.Item
            name="assetCode"
            label="Mã tài sản / thiết bị"
            rules={[{ required: true, message: 'Vui lòng nhập mã tài sản' }]}
          >
            <Input
              aria-label="Mã tài sản thiết bị"
              placeholder="Ví dụ: TS-MC-015"
              maxLength={48}
            />
          </Form.Item>

          <Form.Item
            name="category"
            label="Nhóm loại thiết bị"
            rules={[{ required: true, message: 'Vui lòng chọn nhóm loại thiết bị' }]}
          >
            <Select
              aria-label="Nhóm loại thiết bị"
              options={ASSET_CATEGORY_SELECT_OPTIONS}
            />
          </Form.Item>
        </div>

        <Form.Item
          name="name"
          label="Tên thiết bị / tài sản dạy học"
          rules={[{ required: true, message: 'Vui lòng nhập tên thiết bị' }]}
        >
          <Input
            aria-label="Tên thiết bị tài sản"
            placeholder="Ví dụ: Máy chiếu gần Epson EB-L210SW"
            maxLength={180}
          />
        </Form.Item>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: 12,
          }}
        >
          <Form.Item name="roomId" label="Phòng học / phòng chức năng gắn kèm">
            <Select
              aria-label="Phòng gắn kèm thiết bị"
              allowClear
              placeholder="Kho thiết bị dùng chung"
              options={rooms.map((r) => ({
                value: r.id,
                label: `${r.code} — ${r.name}`,
              }))}
            />
          </Form.Item>

          <Form.Item
            name="status"
            label="Tình trạng hiện tại"
            rules={[{ required: true, message: 'Vui lòng chọn tình trạng thiết bị' }]}
          >
            <Select
              aria-label="Tình trạng thiết bị"
              options={ASSET_STATUS_SELECT_OPTIONS}
            />
          </Form.Item>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: 12,
          }}
        >
          <Form.Item
            name="putIntoUseYear"
            label="Năm đưa vào sử dụng"
            rules={[{ required: true, message: 'Nhập năm đưa vào sử dụng' }]}
          >
            <InputNumber
              aria-label="Năm đưa vào sử dụng"
              min={1995}
              max={2100}
              style={{ width: '100%' }}
            />
          </Form.Item>

          <Form.Item
            name="quantity"
            label="Số lượng"
            rules={[{ required: true, message: 'Nhập số lượng' }]}
          >
            <InputNumber aria-label="Số lượng tài sản" min={1} max={500} style={{ width: '100%' }} />
          </Form.Item>

          <Form.Item
            name="unit"
            label="Đơn vị tính"
            rules={[{ required: true, message: 'Nhập đơn vị tính' }]}
          >
            <Input aria-label="Đơn vị tính tài sản" placeholder="Bộ / Cái / Chiếc" maxLength={24} />
          </Form.Item>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: 12,
          }}
        >
          <Form.Item
            name="illustrativeOriginalCost"
            label="Nguyên giá minh họa (VNĐ)"
            rules={[{ required: true, message: 'Nhập nguyên giá minh họa' }]}
          >
            <InputNumber
              aria-label="Nguyên giá minh họa"
              min={0}
              step={500000}
              style={{ width: '100%' }}
            />
          </Form.Item>

          <Form.Item name="serialNumber" label="Số hiệu / Serial nhà sản xuất">
            <Input aria-label="Số serial thiết bị" placeholder="Ví dụ: EPS-2024-001" maxLength={64} />
          </Form.Item>
        </div>

        <Form.Item name="isBorrowable" valuePropName="checked">
          <Checkbox>Cho phép giáo viên đăng ký mượn thiết bị này theo tiết dạy</Checkbox>
        </Form.Item>

        <Form.Item name="notes" label="Ghi chú kỹ thuật / cấu hình">
          <Input.TextArea
            aria-label="Ghi chú kỹ thuật thiết bị"
            rows={2}
            maxLength={400}
            placeholder="Thông số kỹ thuật hoặc lưu ý bảo quản..."
          />
        </Form.Item>
      </Form>
    </Modal>
  );
};
