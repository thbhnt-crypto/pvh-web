import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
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
import { Award, CheckSquare, FileDown, FileSpreadsheet, FileText } from 'lucide-react';
import { useAuth } from '@/context/useAuth';
import { diemApi } from './api';
import {
  exportClassReportCardsPdf,
  exportClassSummaryExcel,
  exportStudentReportCardPdf,
  type ClassSummaryExportScope,
} from './excelTransfer';
import {
  COMMENT_GRADE_COLORS,
  COMMENT_GRADE_LABELS,
  STUDENT_TITLE_COLORS,
  TT22_LEVEL_COLORS,
  TT22_LEVEL_LABELS,
  formatScoreNumber,
  formatStudentTitle,
  formatTt22Level,
  getScoreColor,
} from './tt22Utils';
import type { ClassStudentTermResultRow, CommentGrade, Tt22Level } from './types';

export interface ClassConductSummaryPanelProps {
  classId: number;
  termId: number;
  terms?: Array<{ id: number; termNumber?: number; name: string }>;
}

export const ClassConductSummaryPanel: React.FC<ClassConductSummaryPanelProps> = ({
  classId,
  termId,
  terms = [],
}) => {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const currentTermNumber = terms.find((t) => t.id === termId)?.termNumber;
  const [exportScope, setExportScope] = useState<ClassSummaryExportScope>(
    currentTermNumber === 2 ? 'HK2' : 'HK1'
  );
  const [exportingSummary, setExportingSummary] = useState(false);
  const [exportingClassPdf, setExportingClassPdf] = useState(false);
  const [exportingStudentPdfId, setExportingStudentPdfId] = useState<number | null>(null);

  const [editingStudent, setEditingStudent] = useState<ClassStudentTermResultRow | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [form] = Form.useForm<{
    conductResult: Tt22Level;
    homeroomComment: string;
  }>();

  const query = useQuery({
    queryKey: ['diem', 'class-results', classId, termId, user?.id],
    queryFn: () => diemApi.getClassResults(classId, termId, user),
    retry: false,
  });

  const conductMutation = useMutation({
    mutationFn: (values: { conductResult: Tt22Level; homeroomComment: string }) =>
      diemApi.updateConduct(
        classId,
        editingStudent!.studentId,
        {
          termId,
          version: editingStudent!.version,
          conductResult: values.conductResult,
          homeroomComment: values.homeroomComment.trim() || null,
        },
        user
      ),
    onSuccess: () => {
      setActionError(null);
      setEditingStudent(null);
      void queryClient.invalidateQueries({ queryKey: ['diem'] });
      void message.success('Đã chốt xếp loại rèn luyện và nhận xét của GVCN');
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Không thể lưu rèn luyện');
    },
  });

  const view = query.data?.data;
  const canEditConduct = Boolean(view?.permissions.canEditConduct);

  const subjectColumns: ColumnsType<ClassStudentTermResultRow> = (view?.subjects ?? [])
    .filter((subj) => subj.subjectId !== 'CHUYEN_DE')
    .slice(0, 6)
    .map((subj) => ({
      title: subj.subjectName,
      key: `subj-${subj.subjectId}`,
      width: 92,
      align: 'center',
      render: (_, row) => {
        const val = row.subjectAverages?.[subj.subjectId];
        if (val == null) return '—';
        if (subj.evaluationMode === 'COMMENT' || val === 'DAT' || val === 'CHUA_DAT') {
          return (
            <Tag color={COMMENT_GRADE_COLORS[val as CommentGrade]} style={{ margin: 0 }}>
              {COMMENT_GRADE_LABELS[val as CommentGrade]}
            </Tag>
          );
        }
        return (
          <Typography.Text strong style={{ color: getScoreColor(val as number) === 'red' ? '#DC2626' : undefined }}>
            {formatScoreNumber(val as number)}
          </Typography.Text>
        );
      },
    }));

  const columns: ColumnsType<ClassStudentTermResultRow> = [
    {
      title: 'Mã HS',
      dataIndex: 'studentCode',
      key: 'studentCode',
      width: 115,
      render: (c: string) => <code>{c}</code>,
    },
    {
      title: 'Họ và tên',
      dataIndex: 'fullName',
      key: 'fullName',
      width: 180,
      render: (name: string, row) => (
        <Link to={`/portal/hoc-ba/${row.studentId}`} style={{ fontWeight: 600, color: '#173B5B' }}>
          {name}
        </Link>
      ),
    },
    ...subjectColumns,
    {
      title: 'Học tập (TT22)',
      dataIndex: 'learningResult',
      key: 'learningResult',
      width: 120,
      render: (lvl: Tt22Level | null) =>
        lvl ? <Tag color={TT22_LEVEL_COLORS[lvl]}>{formatTt22Level(lvl)}</Tag> : '—',
    },
    {
      title: 'Rèn luyện',
      dataIndex: 'conductResult',
      key: 'conductResult',
      width: 120,
      render: (lvl: Tt22Level | null) =>
        lvl ? <Tag color={TT22_LEVEL_COLORS[lvl]}>{formatTt22Level(lvl)}</Tag> : <Tag>Chưa chốt</Tag>,
    },
    {
      title: 'Danh hiệu',
      dataIndex: 'title',
      key: 'title',
      width: 155,
      render: (title: ClassStudentTermResultRow['title']) =>
        title ? (
          <Tag color={STUDENT_TITLE_COLORS[title]} icon={<Award size={12} />}>
            {' '}
            {formatStudentTitle(title)}
          </Tag>
        ) : (
          '—'
        ),
    },
    {
      title: 'Nghỉ (CP/KP)',
      key: 'absences',
      width: 110,
      align: 'center',
      render: (_, r) => `${r.excusedAbsences} / ${r.unexcusedAbsences}`,
    },
    {
      title: 'Nhận xét GVCN',
      dataIndex: 'homeroomComment',
      key: 'homeroomComment',
      width: 210,
      render: (txt: string | null) => txt || <Typography.Text type="secondary">Chưa nhận xét</Typography.Text>,
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 280,
      render: (_, row) => (
        <Space size={6} wrap>
          {canEditConduct && (
            <Button
              size="small"
              type="primary"
              ghost
              icon={<CheckSquare size={13} />}
              onClick={() => {
                setActionError(null);
                setEditingStudent(row);
                form.setFieldsValue({
                  conductResult: row.conductResult ?? 'TOT',
                  homeroomComment: row.homeroomComment ?? '',
                });
              }}
            >
              Chốt rèn luyện
            </Button>
          )}
          <Button
            size="small"
            icon={<FileText size={13} />}
            loading={exportingStudentPdfId === row.studentId}
            onClick={async () => {
              if (exportingStudentPdfId != null) return;
              setExportingStudentPdfId(row.studentId);
              setActionError(null);
              try {
                const { filename } = await exportStudentReportCardPdf(row.studentId, termId);
                void message.success(`Đã xuất phiếu báo điểm: ${filename}`);
              } catch (err) {
                setActionError(
                  err instanceof Error ? err.message : 'Không thể xuất phiếu báo điểm PDF.'
                );
              } finally {
                setExportingStudentPdfId(null);
              }
            }}
          >
            Phiếu điểm PDF
          </Button>
          <Link to={`/portal/hoc-ba/${row.studentId}`}>
            <Button size="small" icon={<FileSpreadsheet size={13} />}>
              Học bạ
            </Button>
          </Link>
        </Space>
      ),
    },
  ];

  return (
    <Card
      title={`Bảng tổng kết học tập & rèn luyện lớp ${view?.className ?? ''}`}
      style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}
      extra={
        <Space wrap>
          <Select<ClassSummaryExportScope>
            aria-label="Chọn kỳ xuất bảng tổng kết lớp"
            size="small"
            style={{ width: 135 }}
            value={exportScope}
            onChange={setExportScope}
            options={[
              { value: 'HK1', label: 'Học kỳ I' },
              { value: 'HK2', label: 'Học kỳ II' },
              { value: 'YEAR', label: 'Cả năm học' },
            ]}
          />
          <Button
            size="small"
            type="primary"
            ghost
            icon={<FileDown size={14} />}
            loading={exportingSummary}
            onClick={async () => {
              if (exportingSummary) return;
              setExportingSummary(true);
              setActionError(null);
              try {
                const targetTermId =
                  exportScope === 'HK1'
                    ? (terms.find((t) => t.termNumber === 1)?.id ?? termId)
                    : exportScope === 'HK2'
                      ? (terms.find((t) => t.termNumber === 2)?.id ?? termId)
                      : undefined;
                const { filename } = await exportClassSummaryExcel(
                  classId,
                  exportScope,
                  targetTermId
                );
                void message.success(`Đã xuất bảng tổng kết lớp: ${filename}`);
              } catch (err) {
                setActionError(
                  err instanceof Error ? err.message : 'Không thể xuất bảng tổng kết lớp ra Excel.'
                );
              } finally {
                setExportingSummary(false);
              }
            }}
          >
            Xuất bảng tổng kết
          </Button>
          <Button
            size="small"
            icon={<FileText size={14} />}
            loading={exportingClassPdf}
            onClick={async () => {
              if (exportingClassPdf) return;
              setExportingClassPdf(true);
              setActionError(null);
              try {
                const targetTermId =
                  exportScope === 'HK1'
                    ? (terms.find((t) => t.termNumber === 1)?.id ?? termId)
                    : exportScope === 'HK2'
                      ? (terms.find((t) => t.termNumber === 2)?.id ?? termId)
                      : termId;
                const { filename } = await exportClassReportCardsPdf(classId, targetTermId);
                void message.success(`Đã xuất phiếu điểm cả lớp: ${filename}`);
              } catch (err) {
                setActionError(
                  err instanceof Error ? err.message : 'Không thể xuất phiếu báo điểm cả lớp ra PDF.'
                );
              } finally {
                setExportingClassPdf(false);
              }
            }}
          >
            Phiếu điểm cả lớp (PDF)
          </Button>
        </Space>
      }
    >
      {query.error && (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 12 }}
          message={query.error instanceof Error ? query.error.message : 'Lỗi tải bảng tổng kết lớp'}
          action={
            <Button size="small" onClick={() => void query.refetch()}>
              Thử lại
            </Button>
          }
        />
      )}

      {actionError && (
        <Alert
          type="error"
          showIcon
          closable
          onClose={() => setActionError(null)}
          style={{ marginBottom: 12 }}
          message={actionError}
        />
      )}

      <Table<ClassStudentTermResultRow>
        rowKey="studentId"
        size="small"
        bordered
        loading={query.isPending}
        pagination={false}
        scroll={{ x: 1150 }}
        columns={columns}
        dataSource={view?.students ?? []}
      />

      <Modal
        open={!!editingStudent}
        title={
          editingStudent
            ? `Chốt xếp loại rèn luyện & nhận xét GVCN — ${editingStudent.fullName}`
            : ''
        }
        onCancel={() => setEditingStudent(null)}
        onOk={() => form.submit()}
        confirmLoading={conductMutation.isPending}
        okText="Lưu kết quả rèn luyện"
        cancelText="Hủy"
        destroyOnHidden
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={(values) => conductMutation.mutate(values)}
        >
          <Form.Item
            name="conductResult"
            label="Mức đánh giá rèn luyện (Thông tư 22)"
            rules={[{ required: true, message: 'Chọn mức rèn luyện' }]}
          >
            <Select
              aria-label="Chọn mức rèn luyện"
              options={(Object.entries(TT22_LEVEL_LABELS) as Array<[Tt22Level, string]>).map(
                ([value, label]) => ({ value, label })
              )}
            />
          </Form.Item>
          <Form.Item
            name="homeroomComment"
            label="Nhận xét của Giáo viên chủ nhiệm vào Học bạ"
          >
            <Input.TextArea
              aria-label="Nhận xét của giáo viên chủ nhiệm"
              rows={4}
              maxLength={1000}
              placeholder="Ví dụ: Chăm ngoan, tích cực phát biểu xây dựng bài, hoàn thành tốt nhiệm vụ lớp..."
            />
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  );
};
