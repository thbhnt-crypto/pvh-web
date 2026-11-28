import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Typography,
} from 'antd';
import { AlertTriangle, ShieldAlert } from 'lucide-react';
import {
  BOOKING_SESSION_SELECT_OPTIONS,
  getAssetStatusLabel,
  getRoomTypeLabel,
  PERIOD_SELECT_OPTIONS,
  sanitizeFacilityMessage,
} from './labels';
import type {
  BookingSession,
  CreateFacilityBookingPayload,
  FacilityAssetDto,
  FacilityRoomDto,
} from './types';

const DEFAULT_BOOKING_DATE = '2026-12-02';

interface BookingFormValues {
  bookingDate: string;
  session: BookingSession;
  periodNo: number;
  endPeriodNo?: number | null;
  roomId?: number | null;
  assetId?: number | null;
  className: string;
  subjectName?: string;
  lessonPurpose: string;
}

export interface BookingRequestModalProps {
  open: boolean;
  rooms: FacilityRoomDto[];
  borrowableAssets: FacilityAssetDto[];
  classNames: string[];
  initialRoomId?: number | null;
  initialAssetId?: number | null;
  submitting: boolean;
  submitError: string | null;
  onCancel: () => void;
  onSubmit: (payload: CreateFacilityBookingPayload) => Promise<void>;
}

export const BookingRequestModal: React.FC<BookingRequestModalProps> = ({
  open,
  rooms,
  borrowableAssets,
  classNames,
  initialRoomId,
  initialAssetId,
  submitting,
  submitError,
  onCancel,
  onSubmit,
}) => {
  const [form] = Form.useForm<BookingFormValues>();
  const [localError, setLocalError] = useState<string | null>(null);
  const initializedOpenRef = useRef(false);

  const bookableRooms = rooms.filter((r) => r.isBookable);

  useEffect(() => {
    if (!open) {
      initializedOpenRef.current = false;
      return;
    }
    if (initializedOpenRef.current) return;
    initializedOpenRef.current = true;
    form.resetFields();
    form.setFieldsValue({
      bookingDate: DEFAULT_BOOKING_DATE,
      session: 'MORNING',
      periodNo: 2,
      endPeriodNo: undefined,
      roomId:
        initialRoomId !== undefined
          ? initialRoomId
          : initialAssetId
            ? undefined
            : (bookableRooms[0]?.id ?? rooms[0]?.id ?? undefined),
      assetId: initialAssetId ?? undefined,
      className: classNames[0] ?? '12A1',
      subjectName: '',
      lessonPurpose: '',
    });
  }, [open, initialRoomId, initialAssetId, bookableRooms, rooms, classNames, form]);

  useEffect(() => {
    if (!open || initialAssetId) return;
    const defaultRoomId = initialRoomId ?? bookableRooms[0]?.id ?? rooms[0]?.id;
    if (defaultRoomId != null && !form.getFieldValue('roomId') && !form.getFieldValue('assetId')) {
      form.setFieldValue('roomId', defaultRoomId);
    }
  }, [open, initialRoomId, initialAssetId, bookableRooms, rooms, form]);

  const handleClose = () => {
    setLocalError(null);
    onCancel();
  };

  const handleSubmit = async () => {
    let values: BookingFormValues;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    if (!values.roomId && !values.assetId) {
      setLocalError('Vui lòng chọn ít nhất một phòng chức năng hoặc một thiết bị dạy học cần mượn.');
      return;
    }
    if (values.endPeriodNo && values.endPeriodNo < values.periodNo) {
      setLocalError('Tiết kết thúc phải lớn hơn hoặc bằng tiết bắt đầu.');
      return;
    }

    setLocalError(null);
    try {
      await onSubmit({
        bookingDate: values.bookingDate,
        session: values.session,
        periodNo: values.periodNo,
        endPeriodNo: values.endPeriodNo ?? null,
        roomId: values.roomId ?? null,
        assetId: values.assetId ?? null,
        className: values.className.trim(),
        subjectName: values.subjectName?.trim() || null,
        lessonPurpose: values.lessonPurpose.trim(),
      });
    } catch {
      // Lỗi 409 trùng lịch TKB/kỳ thi/đặt phòng đã được hiển thị qua submitError Alert trong modal
    }
  };

  const effectiveError = localError ?? submitError;
  const isConflictError =
    Boolean(effectiveError) &&
    /trùng|thời khóa biểu|kỳ thi|đã có lịch|đã được|đang được sử dụng/i.test(effectiveError ?? '');

  return (
    <Modal
      open={open}
      title="Đăng ký đặt phòng chức năng / mượn thiết bị dạy học"
      width="min(680px, calc(100vw - 24px))"
      onCancel={handleClose}
      destroyOnClose
      footer={
        <Space wrap style={{ justifyContent: 'flex-end', width: '100%' }}>
          <Button onClick={handleClose}>Đóng</Button>
          <Button
            type="primary"
            loading={submitting}
            onClick={() => void handleSubmit()}
          >
            Gửi đăng ký sử dụng
          </Button>
        </Space>
      }
    >
      <Typography.Paragraph type="secondary" style={{ marginBottom: 12, fontSize: 13 }}>
        Hệ thống tự động đối chiếu cứng với <strong>Thời khóa biểu chính khóa đã công bố</strong>,{' '}
        <strong>Lịch kỳ thi tập trung</strong> và các lượt đặt phòng/mượn thiết bị khác để ngăn
        trùng lịch thực hành.
      </Typography.Paragraph>

      {effectiveError && (
        <Alert
          data-testid={isConflictError ? 'booking-conflict-alert' : 'booking-submit-error-alert'}
          type="error"
          showIcon
          icon={<ShieldAlert size={18} />}
          style={{ marginBottom: 12 }}
          message={
            isConflictError
              ? 'Phát hiện trùng lịch Thời khóa biểu, kỳ thi hoặc lượt đặt khác'
              : 'Không thể gửi đăng ký đặt phòng / thiết bị'
          }
          description={sanitizeFacilityMessage(effectiveError)}
        />
      )}

      <Form<BookingFormValues>
        form={form}
        layout="vertical"
        onValuesChange={() => {
          setLocalError(null);
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: 12,
          }}
        >
          <Form.Item
            name="bookingDate"
            label="Ngày sử dụng"
            rules={[{ required: true, message: 'Vui lòng chọn ngày sử dụng' }]}
          >
            <Input aria-label="Ngày sử dụng phòng hoặc thiết bị" type="date" />
          </Form.Item>

          <Form.Item
            name="session"
            label="Buổi học"
            rules={[{ required: true, message: 'Vui lòng chọn buổi học' }]}
          >
            <Select
              aria-label="Buổi dạy đăng ký"
              options={BOOKING_SESSION_SELECT_OPTIONS}
            />
          </Form.Item>

          <Form.Item
            name="periodNo"
            label="Tiết bắt đầu"
            rules={[{ required: true, message: 'Chọn tiết bắt đầu' }]}
          >
            <Select aria-label="Tiết bắt đầu" options={PERIOD_SELECT_OPTIONS} />
          </Form.Item>

          <Form.Item name="endPeriodNo" label="Tiết kết thúc (tùy chọn)">
            <Select
              aria-label="Tiết kết thúc"
              allowClear
              placeholder="1 tiết đơn"
              options={PERIOD_SELECT_OPTIONS}
            />
          </Form.Item>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: 12,
          }}
        >
          <Form.Item name="roomId" label="Phòng chức năng đăng ký sử dụng">
            <Select
              aria-label="Chọn phòng chức năng"
              allowClear
              showSearch
              optionFilterProp="label"
              placeholder="Chọn phòng máy / phòng thí nghiệm / hội trường..."
              options={(bookableRooms.length > 0 ? bookableRooms : rooms).map((r) => ({
                value: r.id,
                label: `${r.code} — ${r.name} (${getRoomTypeLabel(r.roomType)})`,
              }))}
            />
          </Form.Item>

          <Form.Item name="assetId" label="Thiết bị dạy học mượn kèm / mượn rời">
            <Select
              aria-label="Chọn thiết bị mượn"
              allowClear
              showSearch
              optionFilterProp="label"
              placeholder="Máy chiếu, bộ thí nghiệm Lý/Hóa/Sinh..."
              options={borrowableAssets.map((a) => ({
                value: a.id,
                label: `${a.assetCode} — ${a.name} (${getAssetStatusLabel(a.status)})`,
              }))}
            />
          </Form.Item>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: 12,
          }}
        >
          <Form.Item
            name="className"
            label="Lớp học sử dụng"
            rules={[{ required: true, message: 'Vui lòng nhập hoặc chọn lớp sử dụng' }]}
          >
            {classNames.length > 0 ? (
              <Select
                aria-label="Lớp sử dụng"
                showSearch
                options={classNames.map((c) => ({ value: c, label: `Lớp ${c}` }))}
              />
            ) : (
              <Input aria-label="Lớp sử dụng" placeholder="Ví dụ: 12A1" maxLength={24} />
            )}
          </Form.Item>

          <Form.Item name="subjectName" label="Môn học / Chuyên đề">
            <Input
              aria-label="Môn học thực hành"
              placeholder="Ví dụ: Vật lý 12 — Thực hành quang học"
              maxLength={80}
            />
          </Form.Item>
        </div>

        <Form.Item
          name="lessonPurpose"
          label="Mục đích bài dạy / Tên bài thực hành theo PPCT"
          rules={[{ required: true, message: 'Vui lòng ghi rõ mục đích bài dạy thực hành' }]}
        >
          <Input.TextArea
            aria-label="Mục đích bài dạy"
            rows={2}
            maxLength={300}
            placeholder="Ví dụ: Bài 8 — Thực hành đo bước sóng ánh sáng bằng thí nghiệm giao thoa Young..."
          />
        </Form.Item>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#64748B', fontSize: 12 }}>
          <AlertTriangle size={14} />
          <span>
            Sau khi gửi đăng ký, cán bộ Văn phòng / Thiết bị hoặc Giáo vụ sẽ duyệt và giữ phòng cho tiết dạy.
          </span>
        </div>
      </Form>
    </Modal>
  );
};
