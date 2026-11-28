import React, { useEffect } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  Checkbox,
  Col,
  Form,
  Input,
  InputNumber,
  Modal,
  Radio,
  Row,
  Select,
  Space,
} from 'antd';
import { Stethoscope } from 'lucide-react';
import { schoolHealthApi } from './api';
import { CLINIC_DISPOSITION_LABELS, formatSchoolHealthError } from './labels';
import type {
  ClinicDispositionCode,
  ClinicVisitDto,
  SaveClinicVisitPayload,
  StudentHealthRecordDto,
} from './types';

export interface ClinicVisitFormModalProps {
  open: boolean;
  editingVisit?: ClinicVisitDto | null;
  preselectedStudent?: StudentHealthRecordDto | null;
  defaultVisitedAt: string;
  studentOptions: StudentHealthRecordDto[];
  onClose: () => void;
}

interface ClinicVisitFormValues {
  studentId: number;
  visitedAt: string;
  symptoms: string;
  temperatureC?: number | null;
  bloodPressure?: string | null;
  initialTreatment: string;
  medicinesUsed?: string | null;
  disposition: ClinicDispositionCode;
  guardianNotified: boolean;
  guardianContactNotes?: string | null;
  notes?: string | null;
}

export const ClinicVisitFormModal: React.FC<ClinicVisitFormModalProps> = ({
  open,
  editingVisit,
  preselectedStudent,
  defaultVisitedAt,
  studentOptions,
  onClose,
}) => {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [form] = Form.useForm<ClinicVisitFormValues>();
  const watchedDisposition = Form.useWatch('disposition', form);
  const watchedNotified = Form.useWatch('guardianNotified', form);

  useEffect(() => {
    if (!open) return;
    if (editingVisit) {
      form.setFieldsValue({
        studentId: editingVisit.studentId,
        visitedAt: editingVisit.visitedAt,
        symptoms: editingVisit.symptoms,
        temperatureC: editingVisit.temperatureC,
        bloodPressure: editingVisit.bloodPressure ?? '',
        initialTreatment: editingVisit.initialTreatment,
        medicinesUsed: editingVisit.medicinesUsed ?? '',
        disposition: (editingVisit.disposition as ClinicDispositionCode) || 'RETURN_TO_CLASS',
        guardianNotified: editingVisit.guardianNotified,
        guardianContactNotes: editingVisit.guardianContactNotes ?? '',
        notes: editingVisit.notes ?? '',
      });
    } else {
      form.resetFields();
      form.setFieldsValue({
        studentId: preselectedStudent?.studentId ?? studentOptions[0]?.studentId ?? undefined,
        visitedAt: defaultVisitedAt,
        disposition: 'TREATED',
        guardianNotified: false,
      });
    }
    // Chỉ khởi tạo lại form khi mở modal hoặc đổi đối tượng sửa / học sinh chọn sẵn
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingVisit, preselectedStudent, defaultVisitedAt, form]);

  useEffect(() => {
    if (!open || editingVisit) return;
    const currentStudentId = form.getFieldValue('studentId') as number | undefined;
    if (currentStudentId == null && studentOptions.length > 0) {
      form.setFieldValue('studentId', preselectedStudent?.studentId ?? studentOptions[0].studentId);
    }
  }, [open, editingVisit, preselectedStudent, studentOptions, form]);

  const saveMutation = useMutation({
    mutationFn: async (values: ClinicVisitFormValues) => {
      const payload: SaveClinicVisitPayload = {
        studentId: Number(values.studentId),
        visitedAt: values.visitedAt.trim(),
        symptoms: values.symptoms.trim(),
        temperatureC: values.temperatureC ?? null,
        bloodPressure: values.bloodPressure?.trim() || null,
        initialTreatment: values.initialTreatment.trim(),
        medicinesUsed: values.medicinesUsed?.trim() || null,
        disposition: values.disposition,
        guardianNotified: Boolean(values.guardianNotified),
        guardianNotifyStatus: values.guardianNotified
          ? 'NOTIFIED'
          : values.disposition === 'SENT_HOME'
            ? 'PENDING'
            : 'NOT_REQUIRED',
        guardianContactNotes: values.guardianContactNotes?.trim() || null,
        notes: values.notes?.trim() || null,
      };
      return schoolHealthApi.createClinicVisit(payload);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['school-health', 'clinic-visits'] });
      void queryClient.invalidateQueries({ queryKey: ['school-health', 'statistics'] });
      void message.success(
        editingVisit
          ? 'Đã cập nhật sổ theo dõi lượt đến phòng y tế.'
          : 'Đã ghi nhận lượt đến phòng y tế mới.'
      );
      onClose();
    },
  });

  const mergedOptions = React.useMemo(() => {
    const map = new Map<number, { value: number; label: string }>();
    if (preselectedStudent) {
      map.set(preselectedStudent.studentId, {
        value: preselectedStudent.studentId,
        label: `${preselectedStudent.fullName} (${preselectedStudent.studentCode}${
          preselectedStudent.className ? ` — ${preselectedStudent.className}` : ''
        })`,
      });
    }
    if (editingVisit) {
      map.set(editingVisit.studentId, {
        value: editingVisit.studentId,
        label: `${editingVisit.studentName} (${editingVisit.studentCode} — ${editingVisit.className})`,
      });
    }
    for (const st of studentOptions) {
      if (!map.has(st.studentId)) {
        map.set(st.studentId, {
          value: st.studentId,
          label: `${st.fullName} (${st.studentCode}${st.className ? ` — ${st.className}` : ''})`,
        });
      }
    }
    return Array.from(map.values());
  }, [preselectedStudent, editingVisit, studentOptions]);

  return (
    <Modal
      open={open}
      width={680}
      style={{ maxWidth: 'calc(100vw - 24px)' }}
      destroyOnHidden
      title={
        <Space>
          <Stethoscope size={18} color="#0B57D0" />
          <span>
            {editingVisit ? 'Cập nhật lượt đến phòng y tế' : 'Ghi sổ lượt đến phòng y tế'}
          </span>
        </Space>
      }
      onCancel={() => {
        if (!saveMutation.isPending) onClose();
      }}
      onOk={() => form.submit()}
      confirmLoading={saveMutation.isPending}
      okText={editingVisit ? 'Lưu cập nhật' : 'Lưu vào sổ y tế'}
      cancelText="Hủy"
    >
      {saveMutation.error && (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 12 }}
          message="Chưa lưu được lượt khám phòng y tế"
          description={formatSchoolHealthError(saveMutation.error)}
        />
      )}

      {watchedDisposition === 'SENT_HOME' && !watchedNotified && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 12 }}
          message="Lưu ý an toàn học sinh khi cho về nhà"
          description="Học sinh được quyết định cho về nhà cần liên hệ phụ huynh xác nhận người đón trước khi rời trường."
        />
      )}

      <Form<ClinicVisitFormValues>
        form={form}
        layout="vertical"
        onFinish={(values) => {
          if (saveMutation.isPending) return;
          saveMutation.mutate(values);
        }}
      >
        <Row gutter={12}>
          <Col xs={24} sm={14}>
            <Form.Item
              name="studentId"
              label="Học sinh đến phòng y tế"
              rules={[{ required: true, message: 'Vui lòng chọn học sinh đến khám' }]}
            >
              <Select
                showSearch
                aria-label="Học sinh đến phòng y tế"
                optionFilterProp="label"
                placeholder="Tìm theo tên hoặc mã học sinh..."
                disabled={Boolean(editingVisit)}
                options={mergedOptions}
              />
            </Form.Item>
          </Col>
          <Col xs={24} sm={10}>
            <Form.Item
              name="visitedAt"
              label="Thời gian đến khám"
              rules={[{ required: true, message: 'Vui lòng nhập thời gian đến khám' }]}
            >
              <Input placeholder="2026-11-28T09:15" maxLength={25} />
            </Form.Item>
          </Col>
        </Row>

        <Form.Item
          name="symptoms"
          label="Triệu chứng ghi nhận"
          rules={[{ required: true, message: 'Vui lòng mô tả triệu chứng của học sinh' }]}
        >
          <Input.TextArea
            rows={2}
            maxLength={500}
            placeholder="Ví dụ: Sốt nhẹ 38.2°C, đau đầu, chóng mặt trong tiết 2..."
          />
        </Form.Item>

        <Row gutter={12}>
          <Col xs={12} sm={12}>
            <Form.Item name="temperatureC" label="Nhiệt độ cơ thể (°C)">
              <InputNumber
                min={34}
                max={42.5}
                step={0.1}
                style={{ width: '100%' }}
                placeholder="37.0"
              />
            </Form.Item>
          </Col>
          <Col xs={12} sm={12}>
            <Form.Item name="bloodPressure" label="Huyết áp (mmHg)">
              <Input maxLength={24} placeholder="Ví dụ: 105/65" />
            </Form.Item>
          </Col>
        </Row>

        <Form.Item
          name="initialTreatment"
          label="Xử trí ban đầu tại phòng y tế"
          rules={[{ required: true, message: 'Vui lòng ghi rõ biện pháp xử trí ban đầu' }]}
        >
          <Input.TextArea
            rows={2}
            maxLength={600}
            placeholder="Ví dụ: Cho nằm nghỉ tại giường y tế, chườm ấm, đo lại thân nhiệt sau 20 phút..."
          />
        </Form.Item>

        <Form.Item name="medicinesUsed" label="Thuốc / vật tư y tế sử dụng">
          <Input
            maxLength={400}
            placeholder="Ví dụ: Paracetamol 500mg (01 viên), Oresol 01 gói, gạc vô trùng..."
          />
        </Form.Item>

        <Form.Item
          name="disposition"
          label="Quyết định sau theo dõi"
          rules={[{ required: true, message: 'Vui lòng chọn quyết định xử trí' }]}
        >
          <Radio.Group>
            <Space direction="vertical" size={6}>
              <Radio value="TREATED">{CLINIC_DISPOSITION_LABELS.TREATED}</Radio>
              <Radio value="MONITORING">{CLINIC_DISPOSITION_LABELS.MONITORING}</Radio>
              <Radio value="SENT_HOME">{CLINIC_DISPOSITION_LABELS.SENT_HOME}</Radio>
              <Radio value="REFERRED">{CLINIC_DISPOSITION_LABELS.REFERRED}</Radio>
            </Space>
          </Radio.Group>
        </Form.Item>

        <Form.Item name="guardianNotified" valuePropName="checked" style={{ marginBottom: 8 }}>
          <Checkbox>Đã báo phụ huynh học sinh</Checkbox>
        </Form.Item>

        <Form.Item
          name="guardianContactNotes"
          label="Thông tin liên hệ phụ huynh / người đón về"
        >
          <Input
            maxLength={300}
            placeholder="Ví dụ: Đã gọi mẹ Nguyễn Thị Lan (0903xxxxxx), hẹn đón lúc 09:45 tại cổng chính..."
          />
        </Form.Item>
      </Form>
    </Modal>
  );
};
