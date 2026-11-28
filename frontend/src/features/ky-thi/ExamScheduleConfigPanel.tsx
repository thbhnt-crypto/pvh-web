import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App as AntdApp,
  Button,
  Card,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { CheckCircle2, Clock, Edit3, PlusCircle, RefreshCw, Trash2 } from 'lucide-react';
import { academicApi } from '@/api/academic';
import { examSessionApi } from './api';
import {
  SUBJECT_VI_LABELS,
  formatExamDate,
  formatFriendlyExamError,
  getExamShiftColor,
  getExamShiftLabel,
  getSubjectVietnameseName,
} from './labels';
import type {
  ExamGradeLevel,
  ExamSessionDto,
  ExamShift,
  ExamSlotDto,
  UpsertExamSlotPayload,
} from './types';

export interface ExamScheduleConfigPanelProps {
  exam: ExamSessionDto;
  canManageExams: boolean;
  onSessionChanged: () => void;
  onSessionDeleted?: () => void;
}

const DEFAULT_SUBJECT_OPTIONS = Object.entries(SUBJECT_VI_LABELS)
  .filter(([code]) =>
    ['TOAN', 'NGU_VAN', 'TIENG_ANH', 'VAT_LI', 'HOA_HOC', 'SINH_HOC', 'LICH_SU', 'DIA_LI', 'GDKTPL', 'TIN_HOC'].includes(
      code
    )
  )
  .map(([code, name]) => ({ value: code, label: name }));

export const ExamScheduleConfigPanel: React.FC<ExamScheduleConfigPanelProps> = ({
  exam,
  canManageExams,
  onSessionChanged,
  onSessionDeleted,
}) => {
  const { message } = AntdApp.useApp();
  const queryClient = useQueryClient();
  const [slotModalOpen, setSlotModalOpen] = useState(false);
  const [editingSlot, setEditingSlot] = useState<ExamSlotDto | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [form] = Form.useForm<UpsertExamSlotPayload>();

  const slotsQuery = useQuery({
    queryKey: ['ky-thi', 'slots', exam.id],
    queryFn: () => examSessionApi.listSlots(exam.id),
  });

  const subjectsQuery = useQuery({
    queryKey: ['academic', 'subjects', 'exam-schedule'],
    queryFn: academicApi.subjects,
    enabled: canManageExams,
    retry: false,
  });

  const subjectOptions =
    subjectsQuery.data && subjectsQuery.data.length > 0
      ? subjectsQuery.data
          .filter((s) => s.id.trim().toUpperCase() !== 'CHUYEN_DE')
          .map((s) => ({
            value: s.id,
            label: getSubjectVietnameseName(s.id, s.name),
          }))
      : DEFAULT_SUBJECT_OPTIONS;

  const saveSlotMutation = useMutation({
    mutationFn: (values: UpsertExamSlotPayload) =>
      editingSlot
        ? examSessionApi.updateSlot(exam.id, editingSlot.id, values)
        : examSessionApi.createSlot(exam.id, values),
    onSuccess: () => {
      setActionError(null);
      setSlotModalOpen(false);
      setEditingSlot(null);
      form.resetFields();
      void queryClient.invalidateQueries({ queryKey: ['ky-thi', 'slots', exam.id] });
      onSessionChanged();
      void message.success(editingSlot ? 'Đã cập nhật ca thi' : 'Đã thêm ca thi vào lịch thi');
    },
    onError: (err) => setActionError(formatFriendlyExamError(err)),
  });

  const deleteSlotMutation = useMutation({
    mutationFn: (slotId: number) => examSessionApi.deleteSlot(exam.id, slotId),
    onSuccess: () => {
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['ky-thi', 'slots', exam.id] });
      onSessionChanged();
      void message.success('Đã xóa ca thi khỏi kế hoạch');
    },
    onError: (err) => setActionError(formatFriendlyExamError(err)),
  });

  const publishMutation = useMutation({
    mutationFn: () => examSessionApi.publishSession(exam.id),
    onSuccess: () => {
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['ky-thi'] });
      onSessionChanged();
      void message.success('Đã công bố chính thức lịch thi và danh sách phòng thi');
    },
    onError: (err) => setActionError(formatFriendlyExamError(err)),
  });

  const deleteSessionMutation = useMutation({
    mutationFn: () => examSessionApi.deleteSession(exam.id),
    onSuccess: () => {
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['ky-thi'] });
      void message.success(`Đã xóa kỳ thi "${exam.name}"`);
      onSessionDeleted?.();
    },
    onError: (err) => setActionError(formatFriendlyExamError(err)),
  });

  const openAddModal = () => {
    setEditingSlot(null);
    setActionError(null);
    setSlotModalOpen(true);
  };

  const openEditModal = (slot: ExamSlotDto) => {
    setEditingSlot(slot);
    setActionError(null);
    setSlotModalOpen(true);
  };

  if (slotsQuery.isPending) {
    return <Card loading title="Đang tải lịch thi theo khối – môn – ca..." />;
  }

  if (slotsQuery.error) {
    return (
      <Alert
        type="error"
        showIcon
        message="Không thể tải lịch thi tập trung"
        description={formatFriendlyExamError(slotsQuery.error)}
        action={
          <Button
            size="small"
            type="primary"
            icon={<RefreshCw size={13} />}
            onClick={() => void slotsQuery.refetch()}
          >
            Thử tải lại
          </Button>
        }
      />
    );
  }

  const slots = [...(slotsQuery.data ?? [])].sort(
    (a, b) =>
      a.examDate.localeCompare(b.examDate) ||
      a.shift.localeCompare(b.shift) ||
      a.gradeLevel - b.gradeLevel
  );

  const isLocked = exam.status === 'COMPLETED' || exam.status === 'LOCKED';

  const columns: ColumnsType<ExamSlotDto> = [
    {
      title: 'Ngày thi',
      dataIndex: 'examDate',
      key: 'examDate',
      width: 120,
      render: (val: string) => <strong>{formatExamDate(val)}</strong>,
    },
    {
      title: 'Ca thi',
      dataIndex: 'shift',
      key: 'shift',
      width: 130,
      render: (shift: ExamShift) => (
        <Tag color={getExamShiftColor(shift)}>{getExamShiftLabel(shift)}</Tag>
      ),
    },
    {
      title: 'Khối lớp',
      dataIndex: 'gradeLevel',
      key: 'gradeLevel',
      width: 100,
      render: (g: ExamGradeLevel) => <Tag color="geekblue">Khối {g}</Tag>,
    },
    {
      title: 'Môn thi',
      key: 'subject',
      width: 185,
      render: (_, r) => <strong>{getSubjectVietnameseName(r.subjectId, r.subjectName)}</strong>,
    },
    {
      title: 'Giờ làm bài',
      key: 'timeRange',
      width: 145,
      render: (_, r) => (
        <Space size={4}>
          <Clock size={13} color="#475569" />
          <span>
            {r.startTime} – {r.endTime}
          </span>
        </Space>
      ),
    },
    {
      title: 'Thời lượng',
      dataIndex: 'durationMinutes',
      key: 'durationMinutes',
      width: 115,
      align: 'center',
      render: (mins: number) => `${mins} phút`,
    },
    ...(canManageExams && !isLocked
      ? [
          {
            title: 'Thao tác',
            key: 'actions',
            width: 140,
            render: (_: unknown, row: ExamSlotDto) => (
              <Space size={6}>
                <Button
                  size="small"
                  icon={<Edit3 size={13} />}
                  aria-label={`Sửa ca thi ${row.subjectName} Khối ${row.gradeLevel}`}
                  onClick={() => openEditModal(row)}
                >
                  Sửa
                </Button>
                <Popconfirm
                  title="Xóa ca thi này khỏi lịch thi?"
                  okText="Xóa"
                  cancelText="Hủy"
                  onConfirm={() => deleteSlotMutation.mutate(row.id)}
                >
                  <Button
                    size="small"
                    danger
                    icon={<Trash2 size={13} />}
                    aria-label={`Xóa ca thi ${row.subjectName} Khối ${row.gradeLevel}`}
                  />
                </Popconfirm>
              </Space>
            ),
          },
        ]
      : []),
  ];

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%', minWidth: 0 }}>
      {actionError && (
        <Alert
          type="error"
          showIcon
          closable
          onClose={() => setActionError(null)}
          message="Thao tác lịch thi chưa thành công"
          description={actionError}
        />
      )}

      <Card
        size="small"
        style={{ borderRadius: 8, background: '#F8FAFC', border: '1px solid #E2E8F0' }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <Typography.Text style={{ color: '#334155' }}>
            Tổng cộng <strong>{slots.length}</strong> ca thi tập trung · Thời gian từ{' '}
            <strong>{formatExamDate(exam.startDate)}</strong> đến{' '}
            <strong>{formatExamDate(exam.endDate)}</strong>
          </Typography.Text>

          {canManageExams && (
            <Space wrap>
              {!isLocked && (
                <Button
                  type="primary"
                  icon={<PlusCircle size={15} />}
                  onClick={openAddModal}
                >
                  Thêm ca thi
                </Button>
              )}

              {(exam.status === 'DRAFT' || exam.status === 'PLANNED') && (
                <Popconfirm
                  title="Công bố lịch thi và danh sách phòng thi để Giáo viên, Học sinh và Phụ huynh tra cứu?"
                  okText="Công bố ngay"
                  cancelText="Hủy"
                  onConfirm={() => publishMutation.mutate()}
                >
                  <Button
                    icon={<CheckCircle2 size={15} />}
                    loading={publishMutation.isPending}
                  >
                    Công bố lịch & phòng thi
                  </Button>
                </Popconfirm>
              )}

              {(exam.status === 'DRAFT' || exam.status === 'PLANNED') && onSessionDeleted && (
                <Popconfirm
                  title={`Xác nhận xóa kỳ thi "${exam.name}"?`}
                  okText="Xóa kỳ thi"
                  okButtonProps={{ danger: true }}
                  cancelText="Giữ lại"
                  onConfirm={() => deleteSessionMutation.mutate()}
                >
                  <Button
                    danger
                    icon={<Trash2 size={14} />}
                    loading={deleteSessionMutation.isPending}
                  >
                    Xóa kỳ thi
                  </Button>
                </Popconfirm>
              )}
            </Space>
          )}
        </div>
      </Card>

      <div style={{ width: '100%', minWidth: 0, overflowX: 'auto' }}>
        <Table<ExamSlotDto>
          rowKey="id"
          size="small"
          bordered
          columns={columns}
          dataSource={slots}
          scroll={{ x: 760 }}
          pagination={{ pageSize: 12, showSizeChanger: false }}
          locale={{
            emptyText:
              'Chưa có ca thi nào trong lịch thi. Bấm "Thêm ca thi" để lập lịch thi theo Khối – Môn – Ngày – Ca.',
          }}
        />
      </div>

      <Modal
        open={slotModalOpen}
        title={editingSlot ? 'Cập nhật ca thi tập trung' : 'Thêm ca thi tập trung mới'}
        onCancel={() => {
          if (saveSlotMutation.isPending) return;
          setSlotModalOpen(false);
          setEditingSlot(null);
        }}
        onOk={() => form.submit()}
        confirmLoading={saveSlotMutation.isPending}
        okText={editingSlot ? 'Lưu cập nhật' : 'Thêm ca thi'}
        cancelText="Đóng"
        width="min(560px, 95vw)"
        destroyOnHidden
      >
        {actionError && (
          <Alert
            type="error"
            showIcon
            style={{ marginBottom: 12 }}
            message="Không thể lưu ca thi"
            description={actionError}
          />
        )}
        <Form<UpsertExamSlotPayload>
          key={editingSlot?.id ?? 'add-slot'}
          form={form}
          layout="vertical"
          initialValues={
            editingSlot
              ? {
                  gradeLevel: editingSlot.gradeLevel,
                  subjectId: editingSlot.subjectId,
                  examDate: editingSlot.examDate,
                  shift: editingSlot.shift,
                  startTime: editingSlot.startTime,
                  endTime: editingSlot.endTime,
                  durationMinutes: editingSlot.durationMinutes,
                }
              : {
                  gradeLevel: 12,
                  subjectId:
                    subjectOptions.find((s) => s.value.toUpperCase() === 'TOAN')?.value ??
                    subjectOptions[0]?.value ??
                    'TOAN',
                  examDate: exam.startDate || '2026-12-14',
                  shift: 'MORNING',
                  startTime: '07:30',
                  endTime: '09:00',
                  durationMinutes: 90,
                }
          }
          onValuesChange={(changed) => {
            if (changed.shift) {
              if (changed.shift === 'AFTERNOON' || changed.shift === 'CA_2') {
                form.setFieldsValue({ startTime: '13:30', endTime: '15:00' });
              } else {
                form.setFieldsValue({ startTime: '07:30', endTime: '09:00' });
              }
            }
          }}
          onFinish={(vals) => saveSlotMutation.mutate(vals)}
        >
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: 12,
            }}
          >
            <Form.Item
              name="gradeLevel"
              label="Khối dự thi"
              rules={[{ required: true, message: 'Chọn khối lớp' }]}
            >
              <Select
                aria-label="Khối ca thi"
                options={[
                  { value: 10, label: 'Khối 10' },
                  { value: 11, label: 'Khối 11' },
                  { value: 12, label: 'Khối 12' },
                ]}
              />
            </Form.Item>

            <Form.Item
              name="subjectId"
              label="Môn thi"
              rules={[{ required: true, message: 'Chọn môn thi' }]}
            >
              <Select aria-label="Môn ca thi" showSearch optionFilterProp="label" options={subjectOptions} />
            </Form.Item>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: 12,
            }}
          >
            <Form.Item
              name="examDate"
              label="Ngày thi"
              rules={[{ required: true, message: 'Chọn ngày thi' }]}
            >
              <Input aria-label="Ngày ca thi" type="date" />
            </Form.Item>

            <Form.Item
              name="shift"
              label="Ca thi"
              rules={[{ required: true, message: 'Chọn ca thi' }]}
            >
              <Select
                aria-label="Buổi ca thi"
                options={[
                  { value: 'MORNING', label: 'Ca sáng' },
                  { value: 'AFTERNOON', label: 'Ca chiều' },
                ]}
              />
            </Form.Item>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))',
              gap: 12,
            }}
          >
            <Form.Item
              name="startTime"
              label="Giờ tính giờ"
              rules={[{ required: true, message: 'Nhập giờ bắt đầu' }]}
            >
              <Input aria-label="Giờ bắt đầu ca thi" placeholder="07:30" />
            </Form.Item>

            <Form.Item
              name="endTime"
              label="Giờ thu bài"
              rules={[{ required: true, message: 'Nhập giờ kết thúc' }]}
            >
              <Input aria-label="Giờ kết thúc ca thi" placeholder="09:00" />
            </Form.Item>

            <Form.Item
              name="durationMinutes"
              label="Thời lượng (phút)"
              rules={[{ required: true, message: 'Nhập thời lượng' }]}
            >
              <InputNumber
                aria-label="Thời lượng ca thi"
                min={15}
                max={180}
                step={15}
                style={{ width: '100%' }}
              />
            </Form.Item>
          </div>
        </Form>
      </Modal>
    </Space>
  );
};
