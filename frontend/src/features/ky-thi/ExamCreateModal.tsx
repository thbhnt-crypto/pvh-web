import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  Alert,
  App as AntdApp,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Space,
} from 'antd';
import { CalendarPlus } from 'lucide-react';
import { examSessionApi } from './api';
import { EXAM_DEFAULT_MAX_STUDENTS_PER_ROOM, formatFriendlyExamError } from './labels';
import type { CreateExamSessionPayload, ExamSessionDto } from './types';

export interface ExamCreateModalProps {
  open: boolean;
  academicYearId: number;
  termId: number;
  onClose: () => void;
  onCreated: (created: ExamSessionDto) => void;
}

interface CreateExamFormValues {
  name: string;
  examType: 'GK' | 'CK';
  startDate: string;
  endDate: string;
  maxStudentsPerRoom: number;
  notes?: string;
}

export const ExamCreateModal: React.FC<ExamCreateModalProps> = ({
  open,
  academicYearId,
  termId,
  onClose,
  onCreated,
}) => {
  const { message } = AntdApp.useApp();
  const [form] = Form.useForm<CreateExamFormValues>();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const createMutation = useMutation({
    mutationFn: (payload: CreateExamSessionPayload) => examSessionApi.createSession(payload),
    onSuccess: (created) => {
      setSubmitError(null);
      form.resetFields();
      void message.success(`Đã tạo kỳ thi mới: ${created.name}`);
      onCreated(created);
      onClose();
    },
    onError: (err) => {
      setSubmitError(formatFriendlyExamError(err));
    },
  });

  const handleCancel = () => {
    if (createMutation.isPending) return;
    setSubmitError(null);
    form.resetFields();
    onClose();
  };

  const handleFinish = (values: CreateExamFormValues) => {
    setSubmitError(null);
    createMutation.mutate({
      name: values.name.trim(),
      examType: values.examType,
      academicYearId,
      termId,
      startDate: values.startDate,
      endDate: values.endDate,
      maxStudentsPerRoom: Math.min(24, Math.max(1, values.maxStudentsPerRoom || 24)),
      notes: values.notes?.trim() || null,
    });
  };

  return (
    <Modal
      open={open}
      onCancel={handleCancel}
      onOk={() => form.submit()}
      confirmLoading={createMutation.isPending}
      okText="Lưu & Tạo kỳ thi"
      cancelText="Hủy"
      width="min(600px, 95vw)"
      destroyOnHidden
      title={
        <Space>
          <CalendarPlus size={18} color="#1D4ED8" />
          <span>Tạo kỳ thi tập trung mới</span>
        </Space>
      }
    >
      {submitError && (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 14 }}
          message="Không thể tạo kỳ thi"
          description={submitError}
        />
      )}

      <Form<CreateExamFormValues>
        form={form}
        layout="vertical"
        initialValues={{
          examType: 'CK',
          startDate: '2026-12-14',
          endDate: '2026-12-19',
          maxStudentsPerRoom: EXAM_DEFAULT_MAX_STUDENTS_PER_ROOM,
        }}
        onFinish={handleFinish}
      >
        <Form.Item
          name="name"
          label="Tên kỳ thi tập trung"
          rules={[{ required: true, message: 'Vui lòng nhập tên kỳ thi tập trung' }]}
        >
          <Input
            aria-label="Tên kỳ thi"
            placeholder="Ví dụ: Kiểm tra Cuối kỳ Học kỳ I năm học 2026-2027"
            maxLength={160}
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
            name="examType"
            label="Loại kỳ kiểm tra"
            rules={[{ required: true, message: 'Vui lòng chọn loại kỳ kiểm tra' }]}
          >
            <Select
              aria-label="Loại kỳ thi"
              options={[
                { value: 'GK', label: 'Kiểm tra Giữa kỳ' },
                { value: 'CK', label: 'Kiểm tra Cuối kỳ' },
              ]}
            />
          </Form.Item>

          <Form.Item
            name="maxStudentsPerRoom"
            label="Sĩ số tối đa mỗi phòng (≤ 24 HS)"
            rules={[{ required: true, message: 'Nhập sĩ số tối đa mỗi phòng' }]}
          >
            <InputNumber
              aria-label="Sĩ số tối đa mỗi phòng"
              min={1}
              max={24}
              style={{ width: '100%' }}
            />
          </Form.Item>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: 12,
          }}
        >
          <Form.Item
            name="startDate"
            label="Từ ngày"
            rules={[{ required: true, message: 'Chọn ngày bắt đầu kỳ thi' }]}
          >
            <Input aria-label="Ngày bắt đầu thi" type="date" />
          </Form.Item>

          <Form.Item
            name="endDate"
            label="Đến ngày"
            rules={[{ required: true, message: 'Chọn ngày kết thúc kỳ thi' }]}
          >
            <Input aria-label="Ngày kết thúc thi" type="date" />
          </Form.Item>
        </div>

        <Form.Item name="notes" label="Ghi chú tổ chức thi (nếu có)" style={{ marginBottom: 0 }}>
          <Input.TextArea
            rows={2}
            placeholder="Quy định tập trung thí sinh trước giờ mở đề 15 phút..."
          />
        </Form.Item>
      </Form>
    </Modal>
  );
};
