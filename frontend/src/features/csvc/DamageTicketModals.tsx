import React, { useEffect, useRef, useState } from 'react';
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
  ASSET_STATUS_SELECT_OPTIONS,
  MAINTENANCE_PRIORITY_SELECT_OPTIONS,
  sanitizeFacilityMessage,
} from './labels';
import type {
  AssignMaintenanceTicketPayload,
  CompleteMaintenanceTicketPayload,
  CreateMaintenanceTicketPayload,
  FacilityAssetDto,
  FacilityAssetStatus,
  FacilityRoomDto,
  MaintenancePriority,
  MaintenanceTicketDto,
} from './types';

export interface CreateDamageTicketModalProps {
  open: boolean;
  rooms: FacilityRoomDto[];
  assets: FacilityAssetDto[];
  initialAsset?: FacilityAssetDto | null;
  submitting: boolean;
  errorMessage: string | null;
  onCancel: () => void;
  onSubmit: (payload: CreateMaintenanceTicketPayload) => Promise<void>;
}

export const CreateDamageTicketModal: React.FC<CreateDamageTicketModalProps> = ({
  open,
  rooms,
  assets,
  initialAsset,
  submitting,
  errorMessage,
  onCancel,
  onSubmit,
}) => {
  const [form] = Form.useForm<{
    roomId?: number | null;
    assetId?: number | null;
    priority: MaintenancePriority;
    issueDescription: string;
  }>();
  const [validationHint, setValidationHint] = useState<string | null>(null);
  const initializedOpenRef = useRef(false);

  useEffect(() => {
    if (!open) {
      initializedOpenRef.current = false;
      return;
    }
    if (initializedOpenRef.current) return;
    initializedOpenRef.current = true;
    form.resetFields();
    form.setFieldsValue({
      roomId: initialAsset?.roomId ?? rooms[0]?.id ?? undefined,
      assetId: initialAsset?.id ?? undefined,
      priority: 'HIGH',
      issueDescription: '',
    });
  }, [open, initialAsset, rooms, form]);

  useEffect(() => {
    if (!open) return;
    const defaultRoomId = initialAsset?.roomId ?? rooms[0]?.id;
    if (defaultRoomId != null && !form.getFieldValue('roomId') && !form.getFieldValue('assetId')) {
      form.setFieldValue('roomId', defaultRoomId);
    }
  }, [open, initialAsset, rooms, form]);

  const handleClose = () => {
    setValidationHint(null);
    onCancel();
  };

  const handleOk = async () => {
    let values: {
      roomId?: number | null;
      assetId?: number | null;
      priority: MaintenancePriority;
      issueDescription: string;
    };
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    if (!values.roomId && !values.assetId) {
      setValidationHint('Vui lòng chọn phòng học hoặc thiết bị gặp sự cố.');
      return;
    }
    setValidationHint(null);
    await onSubmit({
      roomId: values.roomId ?? null,
      assetId: values.assetId ?? null,
      priority: values.priority,
      issueDescription: values.issueDescription.trim(),
    });
  };

  return (
    <Modal
      open={open}
      title="Bước 1 — Gửi phiếu báo hỏng thiết bị / cơ sở vật chất"
      width="min(620px, calc(100vw - 24px))"
      okText="Gửi phiếu báo hỏng"
      cancelText="Hủy"
      confirmLoading={submitting}
      onCancel={handleClose}
      onOk={() => void handleOk()}
      destroyOnClose
    >
      {(validationHint || errorMessage) && (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 12 }}
          message="Không thể gửi phiếu báo hỏng"
          description={sanitizeFacilityMessage(validationHint ?? errorMessage)}
        />
      )}

      <Form
        form={form}
        layout="vertical"
        onValuesChange={() => {
          if (validationHint) setValidationHint(null);
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: 12,
          }}
        >
          <Form.Item name="roomId" label="Phòng học / phòng chức năng nơi xảy ra sự cố">
            <Select
              aria-label="Phòng báo hỏng"
              allowClear
              placeholder="Chọn phòng học / chức năng"
              options={rooms.map((r) => ({
                value: r.id,
                label: `${r.code} — ${r.name}`,
              }))}
            />
          </Form.Item>

          <Form.Item
            name="priority"
            label="Mức độ ưu tiên xử lý"
            rules={[{ required: true, message: 'Vui lòng chọn mức độ ưu tiên' }]}
          >
            <Select
              aria-label="Mức độ ưu tiên báo hỏng"
              options={MAINTENANCE_PRIORITY_SELECT_OPTIONS}
            />
          </Form.Item>
        </div>

        <Form.Item name="assetId" label="Thiết bị / tài sản gặp sự cố (nếu xác định rõ mã)">
          <Select
            aria-label="Thiết bị báo hỏng"
            allowClear
            showSearch
            optionFilterProp="label"
            placeholder="Chọn thiết bị (máy chiếu, máy tính, bộ thí nghiệm...)"
            options={assets.map((a) => ({
              value: a.id,
              label: `${a.assetCode} — ${a.name}${a.roomCode ? ` (${a.roomCode})` : ''}`,
            }))}
          />
        </Form.Item>

        <Form.Item
          name="issueDescription"
          label="Mô tả hiện tượng hỏng hóc / sự cố"
          rules={[{ required: true, message: 'Vui lòng mô tả chi tiết sự cố để bộ phận kỹ thuật xử lý' }]}
        >
          <Input.TextArea
            aria-label="Mô tả sự cố báo hỏng"
            rows={3}
            maxLength={500}
            placeholder="Ví dụ: Máy chiếu không lên nguồn, đèn báo nhiệt nhấp nháy đỏ trong tiết 2 sáng..."
          />
        </Form.Item>
      </Form>
    </Modal>
  );
};

export interface AssignDamageTicketModalProps {
  open: boolean;
  ticket: MaintenanceTicketDto | null;
  submitting: boolean;
  errorMessage: string | null;
  onCancel: () => void;
  onSubmit: (ticket: MaintenanceTicketDto, payload: AssignMaintenanceTicketPayload) => Promise<void>;
}

export const AssignDamageTicketModal: React.FC<AssignDamageTicketModalProps> = ({
  open,
  ticket,
  submitting,
  errorMessage,
  onCancel,
  onSubmit,
}) => {
  const [form] = Form.useForm<{
    assigneeName: string;
    assignmentNote?: string;
    startImmediately: boolean;
  }>();

  useEffect(() => {
    if (!open || !ticket) return;
    form.setFieldsValue({
      assigneeName: ticket.assigneeName ?? 'Tổ Kỹ thuật Điện - CNTT & Thiết bị',
      assignmentNote: ticket.assignmentNote ?? 'Kiểm tra tại phòng và khắc phục trước buổi học kế tiếp.',
      startImmediately: false,
    });
  }, [open, ticket, form]);

  const handleOk = async () => {
    if (!ticket) return;
    const values = await form.validateFields();
    await onSubmit(ticket, {
      assigneeName: values.assigneeName.trim(),
      assignmentNote: values.assignmentNote?.trim() || null,
      startImmediately: Boolean(values.startImmediately),
      version: ticket.version,
    });
  };

  return (
    <Modal
      open={open}
      title={`Bước 2 — Giao xử lý kỹ thuật (${ticket?.ticketCode ?? ''})`}
      width="min(560px, calc(100vw - 24px))"
      okText="Xác nhận giao xử lý"
      cancelText="Hủy"
      confirmLoading={submitting}
      onCancel={onCancel}
      onOk={() => void handleOk()}
      destroyOnClose
    >
      {errorMessage && (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 12 }}
          message="Không thể giao xử lý phiếu báo hỏng"
          description={sanitizeFacilityMessage(errorMessage)}
        />
      )}

      <Form form={form} layout="vertical">
        <Form.Item
          name="assigneeName"
          label="Người xử lý / Tổ kỹ thuật tiếp nhận"
          rules={[{ required: true, message: 'Vui lòng nhập tên cán bộ hoặc tổ kỹ thuật xử lý' }]}
        >
          <Input
            aria-label="Người xử lý kỹ thuật"
            placeholder="Ví dụ: Nguyễn Văn Hùng — Kỹ thuật viên Thiết bị"
            maxLength={120}
          />
        </Form.Item>

        <Form.Item name="assignmentNote" label="Chỉ đạo / yêu cầu kỹ thuật">
          <Input.TextArea
            aria-label="Ghi chú giao xử lý"
            rows={2}
            maxLength={300}
            placeholder="Hướng dẫn kiểm tra, thay thế linh kiện hoặc mượn thiết bị dự phòng..."
          />
        </Form.Item>

        <Form.Item name="startImmediately" valuePropName="checked">
          <Checkbox>Chuyển sang trạng thái &ldquo;Đang sửa chữa&rdquo; ngay sau khi giao</Checkbox>
        </Form.Item>
      </Form>
    </Modal>
  );
};

export interface CompleteDamageTicketModalProps {
  open: boolean;
  ticket: MaintenanceTicketDto | null;
  submitting: boolean;
  errorMessage: string | null;
  onCancel: () => void;
  onSubmit: (
    ticket: MaintenanceTicketDto,
    payload: CompleteMaintenanceTicketPayload
  ) => Promise<void>;
}

export const CompleteDamageTicketModal: React.FC<CompleteDamageTicketModalProps> = ({
  open,
  ticket,
  submitting,
  errorMessage,
  onCancel,
  onSubmit,
}) => {
  const [form] = Form.useForm<{
    completionNote: string;
    acceptanceRecord: string;
    illustrativeRepairCost?: number | null;
    assetStatusAfterRepair: FacilityAssetStatus;
  }>();

  useEffect(() => {
    if (!open || !ticket) return;
    form.setFieldsValue({
      completionNote: 'Đã thay thế linh kiện hỏng, chạy thử ổn định 30 phút.',
      acceptanceRecord: `Biên bản nghiệm thu sửa chữa ${ticket.ticketCode}: Thiết bị vận hành an toàn, bàn giao lại cho phòng sử dụng.`,
      illustrativeRepairCost: 450000,
      assetStatusAfterRepair: 'GOOD',
    });
  }, [open, ticket, form]);

  const handleOk = async () => {
    if (!ticket) return;
    const values = await form.validateFields();
    await onSubmit(ticket, {
      completionNote: values.completionNote.trim(),
      acceptanceRecord: values.acceptanceRecord.trim(),
      illustrativeRepairCost: values.illustrativeRepairCost ?? null,
      assetStatusAfterRepair: values.assetStatusAfterRepair,
      version: ticket.version,
    });
  };

  return (
    <Modal
      open={open}
      title={`Bước 3 — Nghiệm thu hoàn thành sửa chữa (${ticket?.ticketCode ?? ''})`}
      width="min(600px, calc(100vw - 24px))"
      okText="Xác nhận hoàn thành & Nghiệm thu"
      cancelText="Hủy"
      confirmLoading={submitting}
      onCancel={onCancel}
      onOk={() => void handleOk()}
      destroyOnClose
    >
      {errorMessage && (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 12 }}
          message="Không thể hoàn tất nghiệm thu phiếu báo hỏng"
          description={sanitizeFacilityMessage(errorMessage)}
        />
      )}

      <Form form={form} layout="vertical">
        <Form.Item
          name="completionNote"
          label="Kết quả khắc phục / sửa chữa kỹ thuật"
          rules={[{ required: true, message: 'Vui lòng nhập kết quả sửa chữa' }]}
        >
          <Input.TextArea
            aria-label="Kết quả sửa chữa kỹ thuật"
            rows={2}
            maxLength={350}
          />
        </Form.Item>

        <Form.Item
          name="acceptanceRecord"
          label="Biên bản nghiệm thu sửa chữa"
          rules={[{ required: true, message: 'Vui lòng ghi nội dung biên bản nghiệm thu sửa chữa' }]}
        >
          <Input.TextArea
            aria-label="Biên bản nghiệm thu sửa chữa"
            rows={3}
            maxLength={500}
            placeholder="Số biên bản, đại diện nghiệm thu, kết luận vận hành..."
          />
        </Form.Item>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: 12,
          }}
        >
          <Form.Item
            name="assetStatusAfterRepair"
            label="Tình trạng thiết bị sau nghiệm thu"
            rules={[{ required: true, message: 'Chọn tình trạng thiết bị sau sửa chữa' }]}
          >
            <Select
              aria-label="Tình trạng thiết bị sau sửa chữa"
              options={ASSET_STATUS_SELECT_OPTIONS.filter((o) => o.value !== 'UNDER_REPAIR')}
            />
          </Form.Item>

          <Form.Item
            name="illustrativeRepairCost"
            label="Chi phí vật tư minh họa (VNĐ)"
          >
            <InputNumber
              aria-label="Chi phí vật tư sửa chữa minh họa"
              min={0}
              step={50000}
              style={{ width: '100%' }}
            />
          </Form.Item>
        </div>
      </Form>
    </Modal>
  );
};
