import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Card,
  Checkbox,
  Descriptions,
  Drawer,
  Form,
  Input,
  Modal,
  Popconfirm,
  Radio,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Typography,
  Upload,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  BookOpenCheck,
  CheckCircle2,
  Download,
  Eye,
  FileUp,
  Pencil,
  Plus,
  Share2,
  Trash2,
  XCircle,
} from 'lucide-react';
import { attendanceApi } from '@/api/attendance';
import { ApiError } from '@/types/api';
import type { Subject } from '@/types/academic';
import type { Principal } from '@/types/auth';
import { examBankApi } from './api';
import {
  detectImportFormat,
  previewImportFile,
  type ImportPreviewReport,
  type PreviewQuestionItem,
} from './importPreviewUtils';
import {
  DIFFICULTY_COLORS,
  DIFFICULTY_LABELS,
  QUESTION_TYPE_COLORS,
  QUESTION_TYPE_LABELS,
  QUESTION_TYPE_SHORT_LABELS,
  SOURCE_COLORS,
  SOURCE_LABELS,
  TRUE_FALSE_KEYS,
  WORKFLOW_STATUS_COLORS,
  WORKFLOW_STATUS_LABELS,
  getSubjectLabel,
  parseTrueFalseAnswer,
  serializeTrueFalseAnswer,
  type TrueFalseStatementKey,
} from './labels';
import type {
  ImportFileFormat,
  QuestionDifficulty,
  QuestionDto,
  QuestionSource,
  QuestionType,
  ReviewAction,
  UpsertQuestionRequest,
  WorkflowStatus,
} from './types';

interface QuestionBankPanelProps {
  subjects: Subject[];
  user: Principal | null;
  canReviewDepartment: boolean;
}

interface QuestionFormValues {
  subjectId: string;
  grade: number;
  topic?: string;
  type: QuestionType;
  difficulty?: QuestionDifficulty | null;
  content: string;
  optA?: string;
  optB?: string;
  optC?: string;
  optD?: string;
  mcqCorrect?: 'A' | 'B' | 'C' | 'D';
  tf_a?: boolean;
  tf_b?: boolean;
  tf_c?: boolean;
  tf_d?: boolean;
  answerKeyText?: string;
  explanation?: string;
}

export const QuestionBankPanel: React.FC<QuestionBankPanelProps> = ({
  subjects,
  user,
  canReviewDepartment,
}) => {
  const { message } = App.useApp();
  const queryClient = useQueryClient();

  // Filters (0-based backend page)
  const [subjectId, setSubjectId] = useState<string | undefined>(undefined);
  const [grade, setGrade] = useState<number | undefined>(undefined);
  const [topicFilter, setTopicFilter] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<QuestionType | undefined>(undefined);
  const [difficultyFilter, setDifficultyFilter] = useState<QuestionDifficulty | undefined>(undefined);
  const [sourceFilter, setSourceFilter] = useState<QuestionSource | undefined>(undefined);
  const [statusFilter, setStatusFilter] = useState<WorkflowStatus | undefined>(undefined);
  const [ownerOnly, setOwnerOnly] = useState<boolean>(false);
  const [keyword, setKeyword] = useState<string>('');
  const [page, setPage] = useState<number>(0);
  const [pageSize, setPageSize] = useState<number>(15);

  // Modals & Drawers
  const [viewingQuestion, setViewingQuestion] = useState<QuestionDto | null>(null);
  const [editingQuestion, setEditingQuestion] = useState<QuestionDto | null>(null);
  const [formModalOpen, setFormModalOpen] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [uploadedMediaIds, setUploadedMediaIds] = useState<string[]>([]);
  const [uploadingImage, setUploadingImage] = useState<boolean>(false);
  const [form] = Form.useForm<QuestionFormValues>();
  const watchedType = Form.useWatch('type', form) ?? 'MCQ';

  // Review Modal
  const [reviewTarget, setReviewTarget] = useState<{ question: QuestionDto; action: ReviewAction } | null>(null);
  const [reviewNotes, setReviewNotes] = useState<string>('');

  // Import Modal
  const [importModalOpen, setImportModalOpen] = useState<boolean>(false);
  const defaultSubjectId = subjects.find((s) => s.id === 'TOAN')?.id ?? subjects[0]?.id ?? 'TOAN';
  const [importFormat, setImportFormat] = useState<ImportFileFormat>('CSV');
  const [importSubjectId, setImportSubjectId] = useState<string>(defaultSubjectId);
  const [importGrade, setImportGrade] = useState<number>(12);
  const [importTopic, setImportTopic] = useState<string>('');
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importPreview, setImportPreview] = useState<ImportPreviewReport | null>(null);
  const [importServerError, setImportServerError] = useState<string | null>(null);

  const sourcesQuery = useQuery({
    queryKey: ['exambank', 'sources-summary'],
    queryFn: () => examBankApi.getSourcesSummary(),
  });

  const questionsQuery = useQuery({
    queryKey: [
      'exambank',
      'questions',
      {
        subjectId,
        grade,
        topic: topicFilter.trim() || undefined,
        type: typeFilter,
        difficulty: difficultyFilter,
        source: sourceFilter,
        status: statusFilter,
        ownerOnly: ownerOnly || undefined,
        q: keyword.trim() || undefined,
        page,
        size: pageSize,
      },
    ],
    queryFn: () =>
      examBankApi.listQuestions({
        subjectId,
        grade,
        topic: topicFilter.trim() || undefined,
        type: typeFilter,
        difficulty: difficultyFilter,
        source: sourceFilter,
        status: statusFilter,
        ownerOnly: ownerOnly || undefined,
        q: keyword.trim() || undefined,
        page,
        size: pageSize,
      }),
  });

  const openCreateModal = () => {
    setEditingQuestion(null);
    setFormError(null);
    setUploadedMediaIds([]);
    form.resetFields();
    form.setFieldsValue({
      subjectId: subjectId ?? defaultSubjectId,
      grade: grade ?? 12,
      type: 'MCQ',
      difficulty: 'NB',
      mcqCorrect: 'A',
      tf_a: true,
      tf_b: false,
      tf_c: true,
      tf_d: false,
    });
    setFormModalOpen(true);
  };

  const openEditModal = (q: QuestionDto) => {
    setEditingQuestion(q);
    setFormError(null);
    setUploadedMediaIds(q.mediaFileIds ?? []);
    const tfMap = q.type === 'TRUE_FALSE_4' ? parseTrueFalseAnswer(q.answerKey) : {};
    const findOpt = (lbl: string) =>
      q.options?.find((o) => o.label.toLowerCase() === lbl.toLowerCase())?.content ?? '';

    form.setFieldsValue({
      subjectId: q.subjectId,
      grade: q.grade,
      topic: q.topic ?? '',
      type: q.type,
      difficulty: q.difficulty ?? undefined,
      content: q.content,
      optA: q.type === 'TRUE_FALSE_4' ? findOpt('a') : findOpt('A'),
      optB: q.type === 'TRUE_FALSE_4' ? findOpt('b') : findOpt('B'),
      optC: q.type === 'TRUE_FALSE_4' ? findOpt('c') : findOpt('C'),
      optD: q.type === 'TRUE_FALSE_4' ? findOpt('d') : findOpt('D'),
      mcqCorrect: (['A', 'B', 'C', 'D'].includes((q.answerKey ?? '').toUpperCase())
        ? (q.answerKey ?? 'A').toUpperCase()
        : 'A') as 'A' | 'B' | 'C' | 'D',
      tf_a: tfMap.a ?? Boolean(q.options?.find((o) => o.label.toLowerCase() === 'a')?.isCorrect),
      tf_b: tfMap.b ?? Boolean(q.options?.find((o) => o.label.toLowerCase() === 'b')?.isCorrect),
      tf_c: tfMap.c ?? Boolean(q.options?.find((o) => o.label.toLowerCase() === 'c')?.isCorrect),
      tf_d: tfMap.d ?? Boolean(q.options?.find((o) => o.label.toLowerCase() === 'd')?.isCorrect),
      answerKeyText: q.answerKey ?? '',
      explanation: q.explanation ?? '',
    });
    setFormModalOpen(true);
  };

  const saveQuestionMutation = useMutation({
    mutationFn: async (vals: QuestionFormValues) => {
      let options: UpsertQuestionRequest['options'] = [];
      let answerKey: string | null = vals.answerKeyText?.trim() || null;

      if (vals.type === 'MCQ') {
        const corr = vals.mcqCorrect ?? 'A';
        options = [
          { label: 'A', content: vals.optA?.trim() || '', isCorrect: corr === 'A' },
          { label: 'B', content: vals.optB?.trim() || '', isCorrect: corr === 'B' },
          { label: 'C', content: vals.optC?.trim() || '', isCorrect: corr === 'C' },
          { label: 'D', content: vals.optD?.trim() || '', isCorrect: corr === 'D' },
        ].filter((o) => o.content.length > 0);
        answerKey = corr;
      } else if (vals.type === 'TRUE_FALSE_4') {
        const tfMap: Record<TrueFalseStatementKey, boolean> = {
          a: Boolean(vals.tf_a),
          b: Boolean(vals.tf_b),
          c: Boolean(vals.tf_c),
          d: Boolean(vals.tf_d),
        };
        const statements = [vals.optA, vals.optB, vals.optC, vals.optD].map((s) =>
          String(s ?? '').trim(),
        );
        if (statements.some((s) => !s)) {
          throw new Error('Vui lòng nhập đầy đủ nội dung 4 mệnh đề Đúng/Sai (a, b, c, d).');
        }
        options = TRUE_FALSE_KEYS.map((k, idx) => ({
          label: k,
          content: statements[idx],
          isCorrect: tfMap[k],
        }));
        answerKey = serializeTrueFalseAnswer(tfMap, true);
      }

      const payload: UpsertQuestionRequest = {
        version: editingQuestion ? editingQuestion.version : 0,
        subjectId: vals.subjectId,
        grade: vals.grade,
        topic: vals.topic?.trim() || null,
        type: vals.type,
        difficulty: vals.difficulty ?? null,
        content: vals.content.trim(),
        options,
        answerKey,
        explanation: vals.explanation?.trim() || null,
        mediaFileIds: uploadedMediaIds,
      };

      return editingQuestion
        ? examBankApi.updateQuestion(editingQuestion.id, payload)
        : examBankApi.createQuestion(payload);
    },
    onSuccess: () => {
      setFormModalOpen(false);
      setEditingQuestion(null);
      setFormError(null);
      void queryClient.invalidateQueries({ queryKey: ['exambank', 'questions'] });
      void queryClient.invalidateQueries({ queryKey: ['exambank', 'sources-summary'] });
      void message.success(editingQuestion ? 'Đã cập nhật câu hỏi.' : 'Đã thêm câu hỏi mới vào ngân hàng.');
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 409) {
        setFormError(
          `Xung đột phiên bản dữ liệu (409): Câu hỏi đã được người khác cập nhật trước đó (${err.message}). Vui lòng đóng hộp thoại và tải lại danh sách.`,
        );
      } else {
        setFormError(err instanceof Error ? err.message : 'Không thể lưu câu hỏi.');
      }
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => examBankApi.deleteQuestion(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['exambank', 'questions'] });
      void queryClient.invalidateQueries({ queryKey: ['exambank', 'sources-summary'] });
      void message.success('Đã xóa mềm câu hỏi.');
    },
    onError: (err) => {
      void message.error(err instanceof Error ? err.message : 'Không thể xóa câu hỏi.');
    },
  });

  const shareMutation = useMutation({
    mutationFn: (id: number) => examBankApi.shareQuestion(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['exambank', 'questions'] });
      void message.success('Đã gửi chia sẻ câu hỏi lên Tổ chuyên môn chờ duyệt.');
    },
    onError: (err) => {
      void message.error(err instanceof Error ? err.message : 'Không thể chia sẻ câu hỏi.');
    },
  });

  const reviewMutation = useMutation({
    mutationFn: ({ id, action, notes }: { id: number; action: ReviewAction; notes: string }) =>
      examBankApi.reviewQuestion(id, { action, reviewNotes: notes }),
    onSuccess: (_, vars) => {
      setReviewTarget(null);
      setReviewNotes('');
      void queryClient.invalidateQueries({ queryKey: ['exambank', 'questions'] });
      void message.success(
        vars.action === 'APPROVE'
          ? 'Đã phê duyệt câu hỏi dùng chung trong Tổ chuyên môn.'
          : 'Đã trả lại câu hỏi kèm góp ý chỉnh sửa.',
      );
    },
    onError: (err) => {
      void message.error(err instanceof Error ? err.message : 'Không thể duyệt câu hỏi.');
    },
  });

  const handleChooseImportFile = async (file: File) => {
    const detected = detectImportFormat(file.name, importFormat);
    setImportFormat(detected);
    setImportFile(file);
    setImportServerError(null);
    const report = await previewImportFile(file, detected, importTopic);
    setImportPreview(report);
  };

  const importMutation = useMutation({
    mutationFn: async () => {
      if (!importFile) throw new Error('Vui lòng chọn tệp câu hỏi cần nhập.');
      return examBankApi.importQuestions({
        file: importFile,
        format: importFormat,
        subjectId: importSubjectId,
        grade: importGrade,
        topic: importTopic,
      });
    },
    onSuccess: (res) => {
      setImportModalOpen(false);
      setImportFile(null);
      setImportPreview(null);
      setImportServerError(null);
      void queryClient.invalidateQueries({ queryKey: ['exambank', 'questions'] });
      void queryClient.invalidateQueries({ queryKey: ['exambank', 'sources-summary'] });
      void message.success(`Đã nhập thành công ${res.importedCount} câu hỏi vào ngân hàng.`);
    },
    onError: (err) => {
      setImportServerError(err instanceof Error ? err.message : 'Nhập tệp câu hỏi không thành công.');
    },
  });

  const canModifyQuestion = (q: QuestionDto): boolean => {
    if (q.source === 'VNHSGE' && !canReviewDepartment) return false;
    if (q.ownerId && user?.id && Number(q.ownerId) === Number(user.id)) return true;
    return canReviewDepartment;
  };

  const columns: ColumnsType<QuestionDto> = [
    {
      title: 'Mã',
      dataIndex: 'id',
      width: 72,
      render: (id: number) => <code>#{id}</code>,
    },
    {
      title: 'Môn / Khối',
      key: 'subjectGrade',
      width: 135,
      render: (_, q) => (
        <div>
          <div style={{ fontWeight: 600, color: '#173B5B' }}>
            {getSubjectLabel(q.subjectName || q.subjectId)}
          </div>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            Khối {q.grade} {q.topic ? `· ${q.topic}` : ''}
          </Typography.Text>
        </div>
      ),
    },
    {
      title: 'Nội dung câu hỏi',
      dataIndex: 'content',
      render: (content: string, q) => (
        <div style={{ minWidth: 220 }}>
          <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
            {content.length > 180 ? `${content.slice(0, 180)}…` : content}
          </div>
          <Space size={4} wrap style={{ marginTop: 6 }}>
            <Tag color={QUESTION_TYPE_COLORS[q.type]} style={{ margin: 0 }}>
              {QUESTION_TYPE_SHORT_LABELS[q.type] ?? q.type}
            </Tag>
            {q.difficulty ? (
              <Tag color={DIFFICULTY_COLORS[q.difficulty]} style={{ margin: 0 }}>
                {q.difficulty}
              </Tag>
            ) : (
              <Tag style={{ margin: 0 }}>Chưa gán mức độ</Tag>
            )}
            <Tag color={SOURCE_COLORS[q.source]} style={{ margin: 0 }}>
              {SOURCE_LABELS[q.source] ?? q.source}
            </Tag>
            {q.hasQuestionImage && <Tag color="cyan">Có hình minh họa</Tag>}
          </Space>
        </div>
      ),
    },
    {
      title: 'Trạng thái & Tác giả',
      key: 'statusOwner',
      width: 185,
      render: (_, q) => (
        <Space direction="vertical" size={2}>
          <Tag color={WORKFLOW_STATUS_COLORS[q.status]}>{WORKFLOW_STATUS_LABELS[q.status] ?? q.status}</Tag>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {q.ownerName || (q.source === 'VNHSGE' ? 'Nguồn VNHSGE' : 'Giáo viên')}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 240,
      render: (_, q) => {
        const isAuthor = Boolean(q.ownerId && user?.id && Number(q.ownerId) === Number(user.id));
        const editable = canModifyQuestion(q);
        return (
          <Space size={6} wrap>
            <Button size="small" icon={<Eye size={14} />} onClick={() => setViewingQuestion(q)}>
              Chi tiết
            </Button>
            {editable && (
              <Button size="small" icon={<Pencil size={14} />} onClick={() => openEditModal(q)}>
                Sửa
              </Button>
            )}
            {isAuthor && q.status === 'DRAFT' && (
              <Button
                size="small"
                type="dashed"
                icon={<Share2 size={14} />}
                loading={shareMutation.isPending}
                onClick={() => shareMutation.mutate(q.id)}
              >
                Chia sẻ tổ
              </Button>
            )}
            {canReviewDepartment && q.status === 'SHARED' && (
              <>
                <Button
                  size="small"
                  type="primary"
                  icon={<CheckCircle2 size={14} />}
                  onClick={() => {
                    setReviewTarget({ question: q, action: 'APPROVE' });
                    setReviewNotes('');
                  }}
                >
                  Duyệt
                </Button>
                <Button
                  size="small"
                  danger
                  icon={<XCircle size={14} />}
                  onClick={() => {
                    setReviewTarget({ question: q, action: 'REJECT' });
                    setReviewNotes('');
                  }}
                >
                  Trả lại
                </Button>
              </>
            )}
            {editable && q.source !== 'VNHSGE' && (
              <Popconfirm
                title="Xác nhận xóa mềm câu hỏi này? (Các đề cũ đã gắn câu hỏi vẫn giữ nguyên lịch sử)"
                onConfirm={() => deleteMutation.mutate(q.id)}
              >
                <Button size="small" danger icon={<Trash2 size={14} />} aria-label={`Xóa câu hỏi ${q.id}`} />
              </Popconfirm>
            )}
          </Space>
        );
      },
    },
  ];

  const summary = sourcesQuery.data;
  const questions = questionsQuery.data?.items ?? [];
  const totalElements = questionsQuery.data?.meta.totalElements ?? 0;

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      {/* Sources summary & VNHSGE citation */}
      {summary && (
        <Card
          size="small"
          style={{
            borderRadius: 8,
            border: '1px solid #BFDBFE',
            background: 'linear-gradient(135deg, #F8FAFC 0%, #EFF6FF 100%)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <Space align="center" wrap>
                <BookOpenCheck size={18} color="#0B57D0" />
                <strong style={{ color: '#173B5B' }}>
                  Kho câu hỏi hiện có: {summary.totalQuestions.toLocaleString('vi-VN')} câu
                </strong>
                <Tag color="geekblue">
                  VNHSGE: {summary.totalVnhsgeQuestions.toLocaleString('vi-VN')} câu đề thi thật
                </Tag>
              </Space>
              <div style={{ fontSize: 12, color: '#475569', marginTop: 4 }}>
                Trích dẫn học thuật: <strong>{summary.vnhsgeCitation}</strong>{' '}
                {summary.vnhsgeRepoUrl && (
                  <a href={summary.vnhsgeRepoUrl} target="_blank" rel="noreferrer">
                    ({summary.vnhsgeRepoUrl})
                  </a>
                )}
              </div>
            </div>
            <Space size={[6, 6]} wrap>
              {summary.bySubject.map((s) => (
                <Tag key={s.subjectId} color="blue" style={{ margin: 0 }}>
                  {getSubjectLabel(s.subjectName || s.subjectId)}: <strong>{s.totalCount.toLocaleString('vi-VN')}</strong>
                </Tag>
              ))}
            </Space>
          </div>
        </Card>
      )}

      {/* Filter & Actions Card */}
      <Card size="small" style={{ borderRadius: 8 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
            marginBottom: 12,
          }}
        >
          <Typography.Title level={5} style={{ margin: 0, color: '#173B5B' }}>
            Tra cứu & Biên soạn Ngân hàng câu hỏi
          </Typography.Title>
          <Space wrap>
            <Button
              icon={<FileUp size={16} />}
              onClick={() => {
                setImportServerError(null);
                setImportFile(null);
                setImportPreview(null);
                setImportSubjectId(subjectId ?? subjects[0]?.id ?? 'TOAN');
                setImportModalOpen(true);
              }}
            >
              Nhập Excel / GIFT / Moodle XML
            </Button>
            <Button type="primary" icon={<Plus size={16} />} onClick={openCreateModal}>
              Thêm câu hỏi mới
            </Button>
          </Space>
        </div>

        <Space wrap size={[8, 8]} style={{ width: '100%' }}>
          <Select
            allowClear
            placeholder="Môn học"
            aria-label="Lọc môn học câu hỏi"
            style={{ width: 165 }}
            value={subjectId}
            onChange={(val) => {
              setSubjectId(val);
              setPage(0);
            }}
            options={subjects.map((s) => ({ value: s.id, label: getSubjectLabel(s.name || s.id) }))}
          />
          <Select
            allowClear
            placeholder="Khối lớp"
            aria-label="Lọc khối lớp câu hỏi"
            style={{ width: 115 }}
            value={grade}
            onChange={(val) => {
              setGrade(val);
              setPage(0);
            }}
            options={[
              { value: 10, label: 'Khối 10' },
              { value: 11, label: 'Khối 11' },
              { value: 12, label: 'Khối 12' },
            ]}
          />
          <Select
            allowClear
            placeholder="Dạng câu hỏi"
            aria-label="Lọc dạng câu hỏi"
            style={{ width: 185 }}
            value={typeFilter}
            onChange={(val) => {
              setTypeFilter(val);
              setPage(0);
            }}
            options={Object.entries(QUESTION_TYPE_SHORT_LABELS).map(([value, label]) => ({ value, label }))}
          />
          <Select
            allowClear
            placeholder="Mức độ"
            aria-label="Lọc mức độ nhận thức"
            style={{ width: 165 }}
            value={difficultyFilter}
            onChange={(val) => {
              setDifficultyFilter(val);
              setPage(0);
            }}
            options={Object.entries(DIFFICULTY_LABELS).map(([value, label]) => ({ value, label }))}
          />
          <Select
            allowClear
            placeholder="Nguồn câu hỏi"
            aria-label="Lọc nguồn câu hỏi"
            style={{ width: 170 }}
            value={sourceFilter}
            onChange={(val) => {
              setSourceFilter(val);
              setPage(0);
            }}
            options={Object.entries(SOURCE_LABELS).map(([value, label]) => ({ value, label }))}
          />
          <Select
            allowClear
            placeholder="Trạng thái duyệt"
            aria-label="Lọc trạng thái câu hỏi"
            style={{ width: 175 }}
            value={statusFilter}
            onChange={(val) => {
              setStatusFilter(val);
              setPage(0);
            }}
            options={Object.entries(WORKFLOW_STATUS_LABELS).map(([value, label]) => ({ value, label }))}
          />
          <Input
            allowClear
            placeholder="Chủ đề (VD: Hàm số)"
            style={{ width: 165 }}
            value={topicFilter}
            onChange={(e) => {
              setTopicFilter(e.target.value);
              setPage(0);
            }}
          />
          <Input.Search
            allowClear
            placeholder="Tìm nội dung câu hỏi..."
            style={{ width: 230 }}
            value={keyword}
            onChange={(e) => {
              setKeyword(e.target.value);
              setPage(0);
            }}
            onSearch={() => setPage(0)}
          />
          <Checkbox
            checked={ownerOnly}
            onChange={(e) => {
              setOwnerOnly(e.target.checked);
              setPage(0);
            }}
          >
            Chỉ câu của tôi
          </Checkbox>
        </Space>
      </Card>

      {questionsQuery.error && (
        <Alert
          type="error"
          showIcon
          message="Không thể tải danh sách câu hỏi"
          description={
            questionsQuery.error instanceof Error
              ? questionsQuery.error.message
              : 'Lỗi truy vấn ngân hàng câu hỏi.'
          }
          action={
            <Space>
              <Button size="small" onClick={() => window.history.back()}>
                Quay lại
              </Button>
              <Button size="small" type="primary" onClick={() => void questionsQuery.refetch()}>
                Thử lại
              </Button>
            </Space>
          }
        />
      )}

      <Card size="small" style={{ borderRadius: 8 }}>
        <Table<QuestionDto>
          rowKey="id"
          size="small"
          loading={questionsQuery.isLoading}
          columns={columns}
          dataSource={questions}
          scroll={{ x: 860 }}
          pagination={{
            current: page + 1,
            pageSize,
            total: totalElements,
            showSizeChanger: true,
            pageSizeOptions: ['10', '15', '25', '50'],
            showTotal: (tot) => `Tổng ${tot.toLocaleString('vi-VN')} câu hỏi`,
            onChange: (nextPage, nextSize) => {
              setPage(Math.max(0, nextPage - 1));
              setPageSize(nextSize);
            },
          }}
        />
      </Card>

      {/* Question Detail Drawer */}
      <Drawer
        open={!!viewingQuestion}
        title={viewingQuestion ? `Chi tiết câu hỏi #${viewingQuestion.id}` : 'Chi tiết câu hỏi'}
        width={680}
        onClose={() => setViewingQuestion(null)}
        destroyOnHidden
      >
        {viewingQuestion && (
          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }}>
              <Descriptions.Item label="Môn học / Khối">
                {getSubjectLabel(viewingQuestion.subjectName || viewingQuestion.subjectId)} · Khối {viewingQuestion.grade}
              </Descriptions.Item>
              <Descriptions.Item label="Chủ đề">{viewingQuestion.topic || '—'}</Descriptions.Item>
              <Descriptions.Item label="Dạng câu hỏi">
                <Tag color={QUESTION_TYPE_COLORS[viewingQuestion.type]}>
                  {QUESTION_TYPE_LABELS[viewingQuestion.type]}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Mức độ">
                {viewingQuestion.difficulty ? (
                  <Tag color={DIFFICULTY_COLORS[viewingQuestion.difficulty]}>
                    {DIFFICULTY_LABELS[viewingQuestion.difficulty]}
                  </Tag>
                ) : (
                  'Chưa gắn nhãn mức độ (giữ nguyên gốc học thuật)'
                )}
              </Descriptions.Item>
              <Descriptions.Item label="Nguồn câu hỏi" span={2}>
                <Space wrap>
                  <Tag color={SOURCE_COLORS[viewingQuestion.source]}>
                    {SOURCE_LABELS[viewingQuestion.source]}
                  </Tag>
                  {viewingQuestion.sourceCitation && <span>{viewingQuestion.sourceCitation}</span>}
                  {viewingQuestion.sourceRef && <code>{viewingQuestion.sourceRef}</code>}
                </Space>
              </Descriptions.Item>
              {viewingQuestion.reviewNotes && (
                <Descriptions.Item label="Góp ý duyệt tổ" span={2}>
                  {viewingQuestion.reviewNotes}
                </Descriptions.Item>
              )}
            </Descriptions>

            <Card size="small" title="Nội dung đề bài">
              <div style={{ whiteSpace: 'pre-wrap', fontSize: 15, lineHeight: 1.6 }}>
                {viewingQuestion.content}
              </div>
              {viewingQuestion.hasQuestionImage && viewingQuestion.questionImageUrl && (
                <div style={{ marginTop: 12 }}>
                  <img
                    src={viewingQuestion.questionImageUrl}
                    alt={`Hình minh họa câu hỏi ${viewingQuestion.id}`}
                    style={{ maxWidth: '100%', maxHeight: 320, borderRadius: 6, border: '1px solid #E2E8F0' }}
                  />
                </div>
              )}
            </Card>

            {viewingQuestion.options && viewingQuestion.options.length > 0 && (
              <Card size="small" title="Các phương án / Mệnh đề">
                <Space direction="vertical" size={8} style={{ width: '100%' }}>
                  {viewingQuestion.options.map((opt) => (
                    <div
                      key={opt.id ?? opt.label}
                      style={{
                        padding: '8px 12px',
                        borderRadius: 6,
                        border: opt.isCorrect ? '1px solid #16A34A' : '1px solid #E2E8F0',
                        background: opt.isCorrect ? '#F0FDF4' : '#FFFFFF',
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: 8,
                      }}
                    >
                      <div>
                        <strong>{opt.label}.</strong> {opt.content}
                      </div>
                      {viewingQuestion.type === 'TRUE_FALSE_4' ? (
                        <Tag color={opt.isCorrect ? 'success' : 'error'}>
                          {opt.isCorrect ? 'Đúng' : 'Sai'}
                        </Tag>
                      ) : (
                        opt.isCorrect && <Tag color="success">Đáp án đúng</Tag>
                      )}
                    </div>
                  ))}
                </Space>
              </Card>
            )}

            <Card size="small" title="Đáp án chuẩn & Lời giải chi tiết">
              <div>
                <strong>Đáp án chuẩn: </strong>
                <code>{viewingQuestion.answerKey || '—'}</code>
              </div>
              <div style={{ marginTop: 8, whiteSpace: 'pre-wrap' }}>
                <strong>Lời giải / Hướng dẫn chấm: </strong>
                {viewingQuestion.explanation || 'Chưa có lời giải chi tiết.'}
              </div>
              {viewingQuestion.hasAnswerImage && viewingQuestion.answerImageUrl && (
                <div style={{ marginTop: 12 }}>
                  <img
                    src={viewingQuestion.answerImageUrl}
                    alt={`Hình lời giải câu hỏi ${viewingQuestion.id}`}
                    style={{ maxWidth: '100%', maxHeight: 320, borderRadius: 6, border: '1px solid #E2E8F0' }}
                  />
                </div>
              )}
            </Card>
          </Space>
        )}
      </Drawer>

      {/* Create / Edit Question Modal */}
      <Modal
        open={formModalOpen}
        title={editingQuestion ? `Chỉnh sửa câu hỏi #${editingQuestion.id}` : 'Biên soạn câu hỏi mới'}
        width={760}
        onCancel={() => setFormModalOpen(false)}
        onOk={() => form.submit()}
        okText={editingQuestion ? 'Lưu cập nhật' : 'Tạo câu hỏi'}
        cancelText="Hủy"
        confirmLoading={saveQuestionMutation.isPending}
        destroyOnHidden
      >
        <Form<QuestionFormValues>
          form={form}
          layout="vertical"
          onFinish={(vals) => {
            if (saveQuestionMutation.isPending) return;
            saveQuestionMutation.mutate(vals);
          }}
        >
          {formError && (
            <Alert
              type="error"
              showIcon
              style={{ marginBottom: 12 }}
              message={formError}
            />
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12 }}>
            <Form.Item name="subjectId" label="Môn học" rules={[{ required: true, message: 'Chọn môn học' }]}>
              <Select options={subjects.map((s) => ({ value: s.id, label: getSubjectLabel(s.name || s.id) }))} />
            </Form.Item>
            <Form.Item name="grade" label="Khối lớp" rules={[{ required: true }]}>
              <Select
                options={[
                  { value: 10, label: 'Khối 10' },
                  { value: 11, label: 'Khối 11' },
                  { value: 12, label: 'Khối 12' },
                ]}
              />
            </Form.Item>
            <Form.Item name="type" label="Dạng câu hỏi" rules={[{ required: true }]}>
              <Select
                options={Object.entries(QUESTION_TYPE_LABELS).map(([value, label]) => ({ value, label }))}
              />
            </Form.Item>
            <Form.Item name="difficulty" label="Mức độ nhận thức">
              <Select
                allowClear
                placeholder="Chọn mức độ"
                options={Object.entries(DIFFICULTY_LABELS).map(([value, label]) => ({ value, label }))}
              />
            </Form.Item>
          </div>

          <Form.Item name="topic" label="Chủ đề / Chương bài">
            <Input placeholder="Ví dụ: Khảo sát hàm số, Dao động điều hòa, Di truyền học..." />
          </Form.Item>

          <Form.Item
            name="content"
            label="Nội dung câu hỏi"
            rules={[{ required: true, whitespace: true, message: 'Nhập nội dung đề bài' }]}
          >
            <Input.TextArea rows={3} placeholder="Nhập đầy đủ câu dẫn / yêu cầu của câu hỏi..." />
          </Form.Item>

          {watchedType === 'MCQ' && (
            <Card size="small" title="Các phương án lựa chọn (A, B, C, D)" style={{ marginBottom: 12 }}>
              <Form.Item name="mcqCorrect" label="Đáp án đúng" rules={[{ required: true }]}>
                <Radio.Group>
                  <Radio.Button value="A">Phương án A</Radio.Button>
                  <Radio.Button value="B">Phương án B</Radio.Button>
                  <Radio.Button value="C">Phương án C</Radio.Button>
                  <Radio.Button value="D">Phương án D</Radio.Button>
                </Radio.Group>
              </Form.Item>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 10 }}>
                <Form.Item name="optA" label="Phương án A" rules={[{ required: true, whitespace: true, message: 'Nhập phương án A' }]}>
                  <Input placeholder="Nội dung phương án A" />
                </Form.Item>
                <Form.Item name="optB" label="Phương án B" rules={[{ required: true, whitespace: true, message: 'Nhập phương án B' }]}>
                  <Input placeholder="Nội dung phương án B" />
                </Form.Item>
                <Form.Item name="optC" label="Phương án C" rules={[{ required: true, whitespace: true, message: 'Nhập phương án C' }]}>
                  <Input placeholder="Nội dung phương án C" />
                </Form.Item>
                <Form.Item name="optD" label="Phương án D" rules={[{ required: true, whitespace: true, message: 'Nhập phương án D' }]}>
                  <Input placeholder="Nội dung phương án D" />
                </Form.Item>
              </div>
            </Card>
          )}

          {watchedType === 'TRUE_FALSE_4' && (
            <Card
              size="small"
              title="4 mệnh đề Đúng / Sai (chuẩn đề Tốt nghiệp THPT: 1 ý 10% · 2 ý 25% · 3 ý 50% · 4 ý 100%)"
              style={{ marginBottom: 12 }}
            >
              {(
                [
                  { key: 'a', field: 'optA', tfField: 'tf_a' },
                  { key: 'b', field: 'optB', tfField: 'tf_b' },
                  { key: 'c', field: 'optC', tfField: 'tf_c' },
                  { key: 'd', field: 'optD', tfField: 'tf_d' },
                ] as const
              ).map(({ key, field, tfField }) => (
                <div key={key} style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 8 }}>
                  <Form.Item
                    name={field}
                    label={`Mệnh đề ${key})`}
                    style={{ flex: 1, marginBottom: 0 }}
                    rules={[{ required: true, whitespace: true, message: `Nhập mệnh đề ${key}` }]}
                  >
                    <Input placeholder={`Nội dung phát biểu ${key}...`} />
                  </Form.Item>
                  <Form.Item
                    name={tfField}
                    label="Đáp án"
                    valuePropName="checked"
                    style={{ marginBottom: 0 }}
                  >
                    <Switch checkedChildren="Đúng" unCheckedChildren="Sai" />
                  </Form.Item>
                </div>
              ))}
            </Card>
          )}

          {(watchedType === 'SHORT_ANSWER' || watchedType === 'ESSAY') && (
            <Form.Item
              name="answerKeyText"
              label={
                watchedType === 'SHORT_ANSWER'
                  ? 'Đáp án chuẩn (hỗ trợ nhiều cách viết phân tách bằng dấu |, ví dụ: 2,5|2.5)'
                  : 'Hướng dẫn chấm & thang điểm gợi ý cho câu tự luận'
              }
              rules={[
                {
                  required: watchedType === 'SHORT_ANSWER',
                  whitespace: watchedType === 'SHORT_ANSWER',
                  message: 'Vui lòng nhập đáp án chuẩn cho câu trả lời ngắn',
                },
              ]}
            >
              <Input.TextArea
                rows={2}
                placeholder={
                  watchedType === 'SHORT_ANSWER'
                    ? 'Ví dụ: 9 hoặc 2,5|2.5'
                    : 'Nêu các ý chính cần đạt và biểu điểm từng ý...'
                }
              />
            </Form.Item>
          )}

          <Form.Item name="explanation" label="Lời giải chi tiết (hiển thị cho học sinh sau khi nộp bài)">
            <Input.TextArea rows={2} placeholder="Giải thích cách làm hoặc căn cứ đáp án..." />
          </Form.Item>

          <Form.Item label="Hình minh họa đính kèm (tùy chọn)">
            <Space wrap>
              <Upload
                showUploadList={false}
                beforeUpload={(file) => {
                  setUploadingImage(true);
                  attendanceApi
                    .upload(file)
                    .then((uploaded) => {
                      setUploadedMediaIds((prev) => [...prev, uploaded.id]);
                      void message.success(`Đã tải lên hình minh họa: ${uploaded.name || file.name}`);
                    })
                    .catch((err: unknown) => {
                      void message.error(err instanceof Error ? err.message : 'Không thể tải ảnh minh họa.');
                    })
                    .finally(() => setUploadingImage(false));
                  return false;
                }}
              >
                <Button loading={uploadingImage} icon={<FileUp size={15} />}>
                  Tải hình minh họa
                </Button>
              </Upload>
              {uploadedMediaIds.length > 0 && (
                <Tag color="cyan">Đã đính kèm {uploadedMediaIds.length} tệp hình</Tag>
              )}
            </Space>
          </Form.Item>
        </Form>
      </Modal>

      {/* Department Head Review Modal */}
      <Modal
        open={!!reviewTarget}
        title={
          reviewTarget?.action === 'APPROVE'
            ? `Phê duyệt câu hỏi #${reviewTarget.question.id} dùng chung cho Tổ`
            : `Trả lại câu hỏi #${reviewTarget?.question.id} để chỉnh sửa`
        }
        onCancel={() => setReviewTarget(null)}
        onOk={() => {
          if (!reviewTarget || reviewMutation.isPending) return;
          reviewMutation.mutate({
            id: reviewTarget.question.id,
            action: reviewTarget.action,
            notes: reviewNotes,
          });
        }}
        okText={reviewTarget?.action === 'APPROVE' ? 'Xác nhận Duyệt' : 'Trả lại bản nháp'}
        okButtonProps={{ danger: reviewTarget?.action === 'REJECT' }}
        confirmLoading={reviewMutation.isPending}
        destroyOnHidden
      >
        <Typography.Paragraph style={{ marginBottom: 8 }}>
          Ghi chú / Nhận xét chuyên môn của Tổ trưởng:
        </Typography.Paragraph>
        <Input.TextArea
          rows={3}
          value={reviewNotes}
          onChange={(e) => setReviewNotes(e.target.value)}
          placeholder="Nhập nhận xét hoặc yêu cầu bổ sung (nếu có)..."
        />
      </Modal>

      {/* Import Questions Modal with Preview & Per-Line Errors */}
      <Modal
        open={importModalOpen}
        title="Nhập hàng loạt câu hỏi (Excel .xlsx / CSV / GIFT / Moodle XML)"
        width={880}
        onCancel={() => setImportModalOpen(false)}
        onOk={() => {
          if (importMutation.isPending) return;
          importMutation.mutate();
        }}
        okText="Nhập vào ngân hàng câu hỏi"
        cancelText="Đóng"
        okButtonProps={{
          disabled: !importFile || Boolean(importPreview && importPreview.errors.length > 0),
        }}
        confirmLoading={importMutation.isPending}
        destroyOnHidden
      >
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <Alert
            type="info"
            showIcon
            message="Tải tệp mẫu chuẩn & Xem trước kiểm lỗi từng dòng trước khi lưu"
            description={
              <Space wrap style={{ marginTop: 6 }}>
                {(
                  [
                    { fmt: 'XLSX', label: 'Mẫu Excel (.xlsx)' },
                    { fmt: 'CSV', label: 'Mẫu CSV (.csv)' },
                    { fmt: 'GIFT', label: 'Mẫu GIFT (.gift)' },
                    { fmt: 'MOODLE_XML', label: 'Mẫu Moodle XML (.xml)' },
                  ] as const
                ).map((tpl) => (
                  <Button
                    key={tpl.fmt}
                    size="small"
                    icon={<Download size={14} />}
                    href={examBankApi.getImportTemplateUrl(tpl.fmt)}
                    target="_blank"
                  >
                    {tpl.label}
                  </Button>
                ))}
              </Space>
            }
          />

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }}>
            <div>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>Định dạng tệp</div>
              <Select
                style={{ width: '100%' }}
                value={importFormat}
                onChange={async (fmt) => {
                  setImportFormat(fmt);
                  if (importFile) {
                    setImportPreview(await previewImportFile(importFile, fmt, importTopic));
                  }
                }}
                options={[
                  { value: 'XLSX', label: 'Excel OOXML (.xlsx)' },
                  { value: 'CSV', label: 'Bảng tính CSV (.csv)' },
                  { value: 'GIFT', label: 'Moodle GIFT (.gift / .txt)' },
                  { value: 'MOODLE_XML', label: 'Moodle XML (.xml)' },
                ]}
              />
            </div>
            <div>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>Môn học đích</div>
              <Select
                style={{ width: '100%' }}
                value={importSubjectId}
                onChange={setImportSubjectId}
                options={subjects.map((s) => ({ value: s.id, label: s.name }))}
              />
            </div>
            <div>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>Khối lớp</div>
              <Select
                style={{ width: '100%' }}
                value={importGrade}
                onChange={setImportGrade}
                options={[
                  { value: 10, label: 'Khối 10' },
                  { value: 11, label: 'Khối 11' },
                  { value: 12, label: 'Khối 12' },
                ]}
              />
            </div>
            <div>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>Chủ đề mặc định</div>
              <Input
                value={importTopic}
                onChange={(e) => setImportTopic(e.target.value)}
                placeholder="Tùy chọn..."
              />
            </div>
          </div>

          <Upload.Dragger
            multiple={false}
            showUploadList={false}
            accept=".xlsx,.csv,.gift,.txt,.xml"
            beforeUpload={(file) => {
              void handleChooseImportFile(file);
              return false;
            }}
          >
            <p style={{ margin: 0, fontWeight: 600, color: '#173B5B' }}>
              {importFile
                ? `Đã chọn tệp: ${importFile.name} (${(importFile.size / 1024).toFixed(1)} KB)`
                : 'Kéo thả hoặc bấm để chọn tệp câu hỏi (.xlsx, .csv, .gift, .xml)'}
            </p>
            <p style={{ margin: '4px 0 0', fontSize: 12, color: '#64748B' }}>
              Hệ thống tự động phân tích xem trước danh sách câu hỏi và báo lỗi chi tiết theo từng dòng.
            </p>
          </Upload.Dragger>

          {importServerError && <Alert type="error" showIcon message={importServerError} />}

          {importPreview?.note && <Alert type="info" showIcon message={importPreview.note} />}

          {importPreview && importPreview.errors.length > 0 && (
            <Alert
              type="error"
              showIcon
              message={`Phát hiện ${importPreview.errors.length} lỗi định dạng theo dòng — vui lòng sửa tệp trước khi nhập`}
              description={
                <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                  {importPreview.errors.map((err, idx) => (
                    <li key={`${err.lineNumber}-${idx}`}>
                      <strong>Dòng {err.lineNumber}:</strong> {err.message}
                    </li>
                  ))}
                </ul>
              }
            />
          )}

          {importPreview && importPreview.validItems.length > 0 && (
            <Card
              size="small"
              title={`Xem trước ${importPreview.validItems.length} câu hỏi hợp lệ sẵn sàng nhập`}
            >
              <Table<PreviewQuestionItem>
                rowKey={(r) => `${r.lineNumber}-${r.content.slice(0, 20)}`}
                size="small"
                pagination={{ pageSize: 5 }}
                scroll={{ x: 680 }}
                dataSource={importPreview.validItems}
                columns={[
                  {
                    title: 'Dòng',
                    dataIndex: 'lineNumber',
                    width: 65,
                    render: (ln: number) => <code>#{ln}</code>,
                  },
                  {
                    title: 'Dạng',
                    dataIndex: 'type',
                    width: 125,
                    render: (t: QuestionType) => (
                      <Tag color={QUESTION_TYPE_COLORS[t]}>{QUESTION_TYPE_SHORT_LABELS[t]}</Tag>
                    ),
                  },
                  {
                    title: 'Mức độ',
                    dataIndex: 'difficulty',
                    width: 85,
                    render: (d: QuestionDifficulty | null) =>
                      d ? <Tag color={DIFFICULTY_COLORS[d]}>{d}</Tag> : '—',
                  },
                  {
                    title: 'Nội dung & Phương án',
                    key: 'content',
                    render: (_, r) => (
                      <div>
                        <div style={{ fontWeight: 500 }}>{r.content}</div>
                        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                          {r.optionsSummary}
                        </Typography.Text>
                      </div>
                    ),
                  },
                  {
                    title: 'Đáp án',
                    dataIndex: 'answerKey',
                    width: 130,
                    render: (a: string) => <code>{a}</code>,
                  },
                ]}
              />
            </Card>
          )}
        </Space>
      </Modal>
    </Space>
  );
};
