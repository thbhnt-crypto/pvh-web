import React, { useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Descriptions,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { ArrowRight, ClipboardCheck, ShieldCheck } from 'lucide-react';
import { canReviewCandidateSummerConduct, type SummerReassessmentAccess } from './access';
import { retestApi } from './api';
import {
  TT22_ARTICLE_13_CITATION,
  formatDateTimeVi,
  formatLevelSafe,
  getLevelColorSafe,
  sanitizeRetestError,
} from './labels';
import type { RetestCaseDto, SummerTrainingResult } from './types';

export interface SummerConductReviewPanelProps {
  academicYearId: number;
  cases: RetestCaseDto[];
  access: SummerReassessmentAccess;
  onSaved: () => void;
}

interface TrainingFormValues {
  result: SummerTrainingResult;
  guardianConfirmed: boolean;
  notes: string;
}

export const SummerConductReviewPanel: React.FC<SummerConductReviewPanelProps> = ({
  academicYearId,
  cases,
  access,
  onSaved,
}) => {
  const [editingCase, setEditingCase] = useState<RetestCaseDto | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [form] = Form.useForm<TrainingFormValues>();

  const trainingCases = useMemo(
    () => cases.filter((c) => c.training.required),
    [cases]
  );

  const submitMutation = useMutation({
    mutationFn: (values: TrainingFormValues) => {
      if (!editingCase) throw new Error('Chưa chọn hồ sơ rèn luyện hè.');
      if (values.result === 'DAT' && !values.guardianConfirmed) {
        throw new Error(
          'Mức Đạt cần có xác nhận của cha mẹ học sinh về quá trình rèn luyện trong kỳ nghỉ hè.'
        );
      }
      return retestApi.setSummerTraining(academicYearId, editingCase.studentId, {
        version: editingCase.version,
        result: values.result,
        guardianConfirmed: Boolean(values.guardianConfirmed),
        notes: values.notes.trim(),
      });
    },
    onSuccess: (updated) => {
      setModalError(null);
      setEditingCase(null);
      form.resetFields();
      void message.success(
        `Đã lưu đánh giá rèn luyện hè (${formatLevelSafe(updated.training.result)}) cho ${updated.fullName}.`
      );
      onSaved();
    },
    onError: (err) => {
      setModalError(sanitizeRetestError(err, 'Không thể lưu đánh giá rèn luyện hè.'));
    },
  });

  const openModal = (item: RetestCaseDto) => {
    setEditingCase(item);
    setModalError(null);
    form.setFieldsValue({
      result: item.training.result ?? 'DAT',
      guardianConfirmed: item.training.guardianConfirmed,
      notes:
        item.training.notes ??
        'Học sinh hoàn thành nhiệm vụ rèn luyện trong kỳ nghỉ hè, có xác nhận của gia đình.',
    });
  };

  const columns: ColumnsType<RetestCaseDto> = [
    {
      title: 'STT',
      key: 'stt',
      width: 52,
      align: 'center',
      render: (_, __, idx) => idx + 1,
    },
    {
      title: 'Học sinh & Lớp',
      key: 'student',
      width: 210,
      render: (_, row) => (
        <div>
          <div style={{ fontWeight: 700, color: '#173B5B' }}>{row.fullName}</div>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            <code>{row.studentCode}</code> · Lớp <strong>{row.className}</strong>
          </Typography.Text>
        </div>
      ),
    },
    {
      title: 'Xác nhận gia đình',
      key: 'guardianConfirmed',
      width: 175,
      render: (_, row) => (
        <Tag color={row.training.guardianConfirmed ? 'green' : 'gold'} style={{ margin: 0 }}>
          {row.training.guardianConfirmed ? 'Cha mẹ HS đã xác nhận' : 'Chưa có xác nhận gia đình'}
        </Tag>
      ),
    },
    {
      title: 'Rèn luyện (Gốc → Sau hè)',
      key: 'result',
      width: 210,
      render: (_, row) => (
        <Space size={6} wrap>
          <Tag color={getLevelColorSafe(row.originalConductResult)} style={{ margin: 0 }}>
            {formatLevelSafe(row.originalConductResult)}
          </Tag>
          <ArrowRight size={13} color="#64748B" />
          {row.training.result ? (
            <Tag
              color={row.training.result === 'DAT' ? 'green' : 'volcano'}
              style={{ margin: 0, fontWeight: 700 }}
            >
              {formatLevelSafe(row.training.result)}
            </Tag>
          ) : (
            <Tag color="processing" style={{ margin: 0 }}>
              Chưa đánh giá lại
            </Tag>
          )}
        </Space>
      ),
    },
    {
      title: 'Ý kiến GVCN & Ghi chú rèn luyện hè',
      key: 'notes',
      width: 280,
      render: (_, row) => (
        <div style={{ fontSize: 12.5 }}>
          <div>{row.training.notes || '—'}</div>
          {row.training.evaluatedAt && (
            <Typography.Text type="secondary" style={{ fontSize: 11 }}>
              Đánh giá lúc: {formatDateTimeVi(row.training.evaluatedAt)}
            </Typography.Text>
          )}
        </div>
      ),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 160,
      align: 'center',
      render: (_, row) => {
        if (row.status === 'FINALIZED') {
          return <Tag color="success">Đã chốt hồ sơ</Tag>;
        }
        const allowed = canReviewCandidateSummerConduct(access, row.classId);
        return (
          <Button
            type="primary"
            size="small"
            icon={<ClipboardCheck size={14} />}
            disabled={!allowed}
            aria-label={`Đánh giá rèn luyện hè ${row.studentCode}`}
            onClick={() => openModal(row)}
          >
            Đánh giá rèn luyện
          </Button>
        );
      },
    },
  ];

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Alert
        type="info"
        showIcon
        message="Theo dõi & Đánh giá lại rèn luyện trong kỳ nghỉ hè (Điều 13 Thông tư 22/2021/TT-BGDĐT, sửa đổi bởi Thông tư 89/2026/TT-BGDĐT, hiệu lực 01/12/2026)"
        description={TT22_ARTICLE_13_CITATION}
      />

      <Card
        title={
          <Space wrap>
            <ShieldCheck size={18} color="#173B5B" />
            <span style={{ fontWeight: 700, color: '#173B5B' }}>
              Danh sách học sinh diện rèn luyện trong kỳ nghỉ hè ({trainingCases.length} học sinh)
            </span>
          </Space>
        }
      >
        <Table<RetestCaseDto>
          rowKey="studentId"
          size="small"
          bordered
          pagination={false}
          scroll={{ x: 960 }}
          dataSource={trainingCases}
          columns={columns}
          locale={{
            emptyText: 'Không có học sinh nào thuộc diện rèn luyện trong kỳ nghỉ hè ở năm học này.',
          }}
        />
      </Card>

      <Modal
        open={Boolean(editingCase)}
        title={
          editingCase
            ? `Đánh giá rèn luyện trong hè — ${editingCase.fullName} (${editingCase.className})`
            : 'Đánh giá rèn luyện trong hè'
        }
        okText="Lưu đánh giá rèn luyện hè"
        cancelText="Đóng"
        confirmLoading={submitMutation.isPending}
        onCancel={() => {
          setEditingCase(null);
          setModalError(null);
        }}
        onOk={() => void form.submit()}
        destroyOnHidden
      >
        {editingCase && (
          <Descriptions
            bordered
            size="small"
            column={1}
            style={{ marginBottom: 14 }}
            items={[
              {
                key: 'student',
                label: 'Học sinh',
                children: (
                  <span>
                    <strong>{editingCase.fullName}</strong> ({editingCase.studentCode}) — Lớp{' '}
                    {editingCase.className}
                  </span>
                ),
              },
              {
                key: 'oldConduct',
                label: 'Rèn luyện cả năm cũ',
                children: (
                  <Tag color="red">{formatLevelSafe(editingCase.originalConductResult)}</Tag>
                ),
              },
            ]}
          />
        )}

        {modalError && (
          <Alert
            type="error"
            showIcon
            style={{ marginBottom: 12 }}
            message="Không thể lưu kết quả rèn luyện hè"
            description={modalError}
          />
        )}

        <Form<TrainingFormValues>
          form={form}
          layout="vertical"
          onFinish={(vals) => submitMutation.mutate(vals)}
        >
          <Form.Item name="guardianConfirmed" valuePropName="checked" style={{ marginBottom: 10 }}>
            <Checkbox>
              Đã có xác nhận của cha mẹ học sinh về quá trình rèn luyện trong kỳ nghỉ hè
            </Checkbox>
          </Form.Item>

          <Form.Item
            name="result"
            label="Kết quả đánh giá lại rèn luyện sau kỳ nghỉ hè"
            rules={[{ required: true, message: 'Vui lòng chọn kết quả đánh giá' }]}
          >
            <Select
              aria-label="Mức rèn luyện đánh giá lại sau hè"
              options={[
                { value: 'DAT', label: 'Đạt (đủ điều kiện xét lại theo Điều 13)' },
                { value: 'CHUA_DAT', label: 'Chưa đạt' },
              ]}
            />
          </Form.Item>

          <Form.Item
            name="notes"
            label="Nhận xét quá trình rèn luyện của GVCN / Hiệu trưởng"
            rules={[
              {
                required: true,
                whitespace: true,
                message: 'Vui lòng nhập nhận xét đánh giá rèn luyện hè',
              },
            ]}
          >
            <Input.TextArea
              rows={3}
              maxLength={1000}
              aria-label="Nhận xét quá trình rèn luyện trong hè"
              placeholder="Ghi nhận sự tiến bộ và xác nhận từ gia đình..."
            />
          </Form.Item>
        </Form>
      </Modal>
    </Space>
  );
};
