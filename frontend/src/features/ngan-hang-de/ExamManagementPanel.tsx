import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Card,
  Checkbox,
  Descriptions,
  Drawer,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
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
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Dices,
  Eye,
  FileUp,
  Pencil,
  Plus,
  Send,
  Share2,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import { attendanceApi } from '@/api/attendance';
import { ApiError } from '@/types/api';
import type { SchoolClass, Subject, Term } from '@/types/academic';
import type { Principal } from '@/types/auth';
import { examBankApi } from './api';
import {
  ATTEMPT_STATUS_COLORS,
  ATTEMPT_STATUS_LABELS,
  DIFFICULTY_COLORS,
  EXAM_TYPE_LABELS,
  EXAM_VISIBILITY_LABELS,
  MATRIX_DIFFICULTY_LABELS,
  QUESTION_TYPE_COLORS,
  QUESTION_TYPE_SHORT_LABELS,
  WORKFLOW_STATUS_COLORS,
  WORKFLOW_STATUS_LABELS,
  calculateMatrixSummary,
  formatPoints,
  getSubjectLabel,
} from './labels';
import type {
  AttemptDetailDto,
  AttemptSummaryRowDto,
  ExamDetailDto,
  ExamSummaryDto,
  ExamType,
  ExamVisibility,
  MatrixDifficulty,
  MatrixRuleInput,
  QuestionDto,
  QuestionType,
  ReviewAction,
  UpsertExamRequest,
  WorkflowStatus,
} from './types';

interface ExamManagementPanelProps {
  subjects: Subject[];
  terms: Term[];
  classes: SchoolClass[];
  user: Principal | null;
  canReviewDepartment: boolean;
}

interface ManualQuestionRow {
  question: QuestionDto;
  points: number;
}

function toDatetimeLocalValue(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(
    d.getMinutes(),
  )}`;
}

export const ExamManagementPanel: React.FC<ExamManagementPanelProps> = ({
  subjects,
  terms,
  classes,
  user,
  canReviewDepartment,
}) => {
  const { message } = App.useApp();
  const queryClient = useQueryClient();

  // Filters
  const [subjectId, setSubjectId] = useState<string | undefined>(undefined);
  const [grade, setGrade] = useState<number | undefined>(undefined);
  const [termIdFilter, setTermIdFilter] = useState<number | undefined>(undefined);
  const [examTypeFilter, setExamTypeFilter] = useState<ExamType | undefined>(undefined);
  const [statusFilter, setStatusFilter] = useState<WorkflowStatus | undefined>(undefined);
  const [visibilityFilter, setVisibilityFilter] = useState<ExamVisibility | undefined>(undefined);
  const [ownerOnly, setOwnerOnly] = useState<boolean>(false);
  const [keyword, setKeyword] = useState<string>('');
  const [page, setPage] = useState<number>(0);
  const [pageSize, setPageSize] = useState<number>(15);

  const defaultSubjectId = subjects.find((s) => s.id === 'TOAN')?.id ?? subjects[0]?.id ?? 'TOAN';
  // Matrix Generate Modal
  const [matrixModalOpen, setMatrixModalOpen] = useState<boolean>(false);
  const [matrixTitle, setMatrixTitle] = useState<string>('');
  const [matrixDescription, setMatrixDescription] = useState<string>('');
  const [matrixSubjectId, setMatrixSubjectId] = useState<string>(defaultSubjectId);
  const [matrixGrade, setMatrixGrade] = useState<number>(12);
  const [matrixTermId, setMatrixTermId] = useState<number | undefined>(terms[0]?.id);
  const [matrixExamType, setMatrixExamType] = useState<ExamType>('MOCK');
  const [matrixDurationMin, setMatrixDurationMin] = useState<number>(45);
  const [matrixSeed, setMatrixSeed] = useState<number>(20261128);
  const [matrixRules, setMatrixRules] = useState<MatrixRuleInput[]>([
    { type: 'MCQ', difficulty: 'ANY', topic: '', count: 8, pointsEach: 0.5 },
    { type: 'TRUE_FALSE_4', difficulty: 'ANY', topic: '', count: 2, pointsEach: 1.0 },
  ]);
  const [matrixError, setMatrixError] = useState<string | null>(null);

  // Manual Create / Edit Exam Modal
  const [manualModalOpen, setManualModalOpen] = useState<boolean>(false);
  const [editingExam, setEditingExam] = useState<ExamSummaryDto | null>(null);
  const [manualTitle, setManualTitle] = useState<string>('');
  const [manualDesc, setManualDesc] = useState<string>('');
  const [manualSubjectId, setManualSubjectId] = useState<string>(subjects[0]?.id ?? 'TOAN');
  const [manualGrade, setManualGrade] = useState<number>(12);
  const [manualTermId, setManualTermId] = useState<number | undefined>(terms[0]?.id);
  const [manualExamType, setManualExamType] = useState<ExamType>('PRACTICE');
  const [manualDurationMin, setManualDurationMin] = useState<number>(45);
  const [manualFileId, setManualFileId] = useState<string | null>(null);
  const [manualFileName, setManualFileName] = useState<string | null>(null);
  const [uploadingExamFile, setUploadingExamFile] = useState<boolean>(false);
  const [selectedQuestions, setSelectedQuestions] = useState<ManualQuestionRow[]>([]);
  const [pickerKeyword, setPickerKeyword] = useState<string>('');
  const [manualError, setManualError] = useState<string | null>(null);

  // Student Preview Modal
  const [previewExamId, setPreviewExamId] = useState<number | null>(null);
  const [showTeacherKeyInPreview, setShowTeacherKeyInPreview] = useState<boolean>(false);

  // Review Modal
  const [reviewTarget, setReviewTarget] = useState<{ exam: ExamSummaryDto; action: ReviewAction } | null>(null);
  const [reviewNotes, setReviewNotes] = useState<string>('');

  // Assign Modal
  const [assignTarget, setAssignTarget] = useState<ExamSummaryDto | null>(null);
  const [assignClassIds, setAssignClassIds] = useState<number[]>([]);
  const [assignOpenAt, setAssignOpenAt] = useState<string>(() =>
    toDatetimeLocalValue(new Date(Date.now() - 5 * 60 * 1000).toISOString()),
  );
  const [assignCloseAt, setAssignCloseAt] = useState<string>(() =>
    toDatetimeLocalValue(new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString()),
  );
  const [assignMaxAttempts, setAssignMaxAttempts] = useState<number>(2);
  const [assignShuffleQ, setAssignShuffleQ] = useState<boolean>(true);
  const [assignShuffleOpt, setAssignShuffleOpt] = useState<boolean>(true);

  // Essay Grading Drawer
  const [gradingExam, setGradingExam] = useState<ExamSummaryDto | null>(null);
  const [gradingClassFilter, setGradingClassFilter] = useState<number | undefined>(undefined);
  const [gradingStatusFilter, setGradingStatusFilter] = useState<string | undefined>(undefined);
  const [gradingAttemptId, setGradingAttemptId] = useState<number | null>(null);
  const [essayScores, setEssayScores] = useState<Record<number, number>>({});
  const [essayComments, setEssayComments] = useState<Record<number, string>>({});

  // Statistics Modal
  const [statsExam, setStatsExam] = useState<ExamSummaryDto | null>(null);
  const [statsClassId, setStatsClassId] = useState<number | undefined>(undefined);

  const examsQuery = useQuery({
    queryKey: [
      'exambank',
      'exams',
      {
        subjectId,
        grade,
        termId: termIdFilter,
        examType: examTypeFilter,
        status: statusFilter,
        visibility: visibilityFilter,
        ownerOnly: ownerOnly || undefined,
        q: keyword.trim() || undefined,
        page,
        size: pageSize,
      },
    ],
    queryFn: () =>
      examBankApi.listExams({
        subjectId,
        grade,
        termId: termIdFilter,
        examType: examTypeFilter,
        status: statusFilter,
        visibility: visibilityFilter,
        ownerOnly: ownerOnly || undefined,
        q: keyword.trim() || undefined,
        page,
        size: pageSize,
      }),
  });

  // Question picker query for manual exam modal
  const pickerQuestionsQuery = useQuery({
    queryKey: ['exambank', 'picker-questions', manualSubjectId, manualGrade, pickerKeyword],
    queryFn: () =>
      examBankApi.listQuestions({
        subjectId: manualSubjectId,
        grade: manualGrade,
        q: pickerKeyword.trim() || undefined,
        page: 0,
        size: 20,
      }),
    enabled: manualModalOpen,
  });

  // Preview query
  const previewQuery = useQuery({
    queryKey: ['exambank', 'exam-detail', previewExamId],
    queryFn: () => examBankApi.getExamDetail(previewExamId!),
    enabled: previewExamId !== null,
  });

  // Existing assignments query
  const assignmentsQuery = useQuery({
    queryKey: ['exambank', 'exam-assignments', assignTarget?.id],
    queryFn: () => examBankApi.listAssignments(assignTarget!.id),
    enabled: !!assignTarget,
  });

  // Attempts list for grading
  const examAttemptsQuery = useQuery({
    queryKey: ['exambank', 'exam-attempts', gradingExam?.id, gradingClassFilter, gradingStatusFilter],
    queryFn: () =>
      examBankApi.listExamAttempts(gradingExam!.id, {
        classId: gradingClassFilter,
        status: gradingStatusFilter,
      }),
    enabled: !!gradingExam,
  });

  const activeGradingAttemptQuery = useQuery({
    queryKey: ['exambank', 'attempt-detail', gradingAttemptId],
    queryFn: async () => {
      const detail = await examBankApi.getAttempt(gradingAttemptId!);
      const nextScores: Record<number, number> = {};
      const nextComments: Record<number, string> = {};
      detail.questions
        .filter((q) => q.type === 'ESSAY')
        .forEach((q) => {
          nextScores[q.questionId] = q.earnedScore ?? 0;
          nextComments[q.questionId] = q.teacherComment ?? '';
        });
      setEssayScores(nextScores);
      setEssayComments(nextComments);
      return detail;
    },
    enabled: gradingAttemptId !== null,
  });

  // Statistics query
  const statsQuery = useQuery({
    queryKey: ['exambank', 'exam-stats', statsExam?.id, statsClassId],
    queryFn: () => examBankApi.getExamStatistics(statsExam!.id, statsClassId),
    enabled: !!statsExam,
  });

  const matrixSummary = useMemo(() => calculateMatrixSummary(matrixRules), [matrixRules]);

  const generateMutation = useMutation({
    mutationFn: () =>
      examBankApi.generateExam({
        title: matrixTitle.trim(),
        description: matrixDescription.trim() || null,
        subjectId: matrixSubjectId,
        grade: matrixGrade,
        termId: matrixTermId ?? null,
        examType: matrixExamType,
        durationMin: matrixDurationMin,
        totalPoints: matrixSummary.totalPoints > 0 ? matrixSummary.totalPoints : 10,
        seed: matrixSeed,
        matrix: matrixRules.map((r) => ({
          type: r.type,
          difficulty: r.difficulty || 'ANY',
          topic: r.topic?.trim() || null,
          count: r.count,
          pointsEach: r.pointsEach,
        })),
      }),
    onSuccess: (detail: ExamDetailDto) => {
      setMatrixModalOpen(false);
      setMatrixError(null);
      void queryClient.invalidateQueries({ queryKey: ['exambank', 'exams'] });
      void message.success(`Đã sinh tự động đề "${detail.exam.title}" (${detail.questions.length} câu).`);
      setShowTeacherKeyInPreview(false);
      setPreviewExamId(detail.exam.id);
    },
    onError: (err) => {
      setMatrixError(err instanceof Error ? err.message : 'Không thể sinh đề tự động theo ma trận.');
    },
  });

  const openCreateManualModal = () => {
    setEditingExam(null);
    setManualTitle('');
    setManualDesc('');
    setManualSubjectId(subjectId ?? defaultSubjectId);
    setManualGrade(grade ?? 12);
    setManualTermId(terms[0]?.id);
    setManualExamType('PRACTICE');
    setManualDurationMin(45);
    setManualFileId(null);
    setManualFileName(null);
    setSelectedQuestions([]);
    setManualError(null);
    setManualModalOpen(true);
  };

  const openEditExamModal = async (exam: ExamSummaryDto) => {
    try {
      const detail = await examBankApi.getExamDetail(exam.id);
      setEditingExam(detail.exam);
      setManualTitle(detail.exam.title);
      setManualDesc(detail.exam.description ?? '');
      setManualSubjectId(detail.exam.subjectId);
      setManualGrade(detail.exam.grade);
      setManualTermId(detail.exam.termId ?? undefined);
      setManualExamType(detail.exam.examType);
      setManualDurationMin(detail.exam.durationMin);
      setManualFileId(detail.exam.fileId);
      setManualFileName(detail.exam.fileId ? `Tệp đính kèm (${detail.exam.fileId.slice(0, 8)}…)` : null);
      setSelectedQuestions(
        detail.questions.map((item) => ({
          question: item.question,
          points: Number(item.points),
        })),
      );
      setManualError(null);
      setManualModalOpen(true);
    } catch (err) {
      void message.error(err instanceof Error ? err.message : 'Không thể tải chi tiết đề.');
    }
  };

  const saveManualExamMutation = useMutation({
    mutationFn: () => {
      const sumPts = selectedQuestions.reduce((acc, r) => acc + (Number(r.points) || 0), 0);
      const payload: UpsertExamRequest = {
        version: editingExam ? editingExam.version : 0,
        title: manualTitle.trim(),
        description: manualDesc.trim() || null,
        subjectId: manualSubjectId,
        grade: manualGrade,
        termId: manualTermId ?? null,
        examType: manualExamType,
        durationMin: manualDurationMin,
        totalPoints: sumPts > 0 ? Math.round(sumPts * 100) / 100 : 10,
        fileId: manualFileId,
        questions: selectedQuestions.map((r) => ({
          questionId: r.question.id,
          points: r.points,
        })),
      };
      return editingExam
        ? examBankApi.updateExam(editingExam.id, payload)
        : examBankApi.createExam(payload);
    },
    onSuccess: (res) => {
      setManualModalOpen(false);
      setEditingExam(null);
      setManualError(null);
      void queryClient.invalidateQueries({ queryKey: ['exambank', 'exams'] });
      void queryClient.invalidateQueries({ queryKey: ['exambank', 'exam-detail', res.exam.id] });
      void message.success(editingExam ? 'Đã cập nhật đề ôn tập.' : 'Đã tạo đề ôn tập mới.');
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status === 409) {
        setManualError(
          `Xung đột phiên bản (409): Đề đã được cập nhật từ phiên khác (${err.message}). Vui lòng tải lại danh sách.`,
        );
      } else {
        setManualError(err instanceof Error ? err.message : 'Không thể lưu đề ôn tập.');
      }
    },
  });

  const deleteExamMutation = useMutation({
    mutationFn: (id: number) => examBankApi.deleteExam(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['exambank', 'exams'] });
      void message.success('Đã xóa mềm đề ôn tập.');
    },
    onError: (err) => {
      void message.error(err instanceof Error ? err.message : 'Không thể xóa đề.');
    },
  });

  const shareExamMutation = useMutation({
    mutationFn: (id: number) => examBankApi.shareExam(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['exambank', 'exams'] });
      void message.success('Đã chia sẻ đề vào Tổ chuyên môn chờ Tổ trưởng duyệt.');
    },
    onError: (err) => {
      void message.error(err instanceof Error ? err.message : 'Không thể chia sẻ đề.');
    },
  });

  const reviewExamMutation = useMutation({
    mutationFn: ({ id, action, notes }: { id: number; action: ReviewAction; notes: string }) =>
      examBankApi.reviewExam(id, { action, reviewNotes: notes }),
    onSuccess: (_, vars) => {
      setReviewTarget(null);
      setReviewNotes('');
      void queryClient.invalidateQueries({ queryKey: ['exambank', 'exams'] });
      void message.success(
        vars.action === 'APPROVE'
          ? 'Tổ trưởng đã duyệt đề dùng chung trong Tổ chuyên môn.'
          : 'Đã trả lại đề về trạng thái bản nháp.',
      );
    },
    onError: (err) => {
      void message.error(err instanceof Error ? err.message : 'Không thể duyệt đề.');
    },
  });

  const assignExamMutation = useMutation({
    mutationFn: () => {
      if (!assignTarget) throw new Error('Chưa chọn đề.');
      if (assignClassIds.length === 0) throw new Error('Vui lòng chọn ít nhất 1 lớp để giao đề.');
      if (!assignOpenAt || !assignCloseAt) {
        throw new Error('Vui lòng chọn đầy đủ thời điểm mở đề và đóng đề');
      }
      const openDate = new Date(assignOpenAt);
      const closeDate = new Date(assignCloseAt);
      if (Number.isNaN(openDate.getTime()) || Number.isNaN(closeDate.getTime())) {
        throw new Error('Vui lòng chọn đầy đủ thời điểm mở đề và đóng đề');
      }
      if (closeDate.getTime() <= openDate.getTime()) {
        throw new Error('Thời điểm đóng đề phải sau thời điểm mở đề');
      }
      return examBankApi.assignExam(assignTarget.id, {
        classIds: assignClassIds,
        openAt: openDate.toISOString(),
        closeAt: closeDate.toISOString(),
        maxAttempts: assignMaxAttempts,
        shuffleQuestions: assignShuffleQ,
        shuffleOptions: assignShuffleOpt,
      });
    },
    onSuccess: () => {
      setAssignClassIds([]);
      void queryClient.invalidateQueries({ queryKey: ['exambank', 'exam-assignments', assignTarget?.id] });
      void queryClient.invalidateQueries({ queryKey: ['exambank', 'exams'] });
      void message.success('Đã giao đề ôn tập cho lớp thành công.');
    },
    onError: (err) => {
      void message.error(err instanceof Error ? err.message : 'Không thể giao đề cho lớp.');
    },
  });

  const revokeAssignmentMutation = useMutation({
    mutationFn: (assignmentId: number) => examBankApi.deleteAssignment(assignmentId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['exambank', 'exam-assignments', assignTarget?.id] });
      void queryClient.invalidateQueries({ queryKey: ['exambank', 'exams'] });
      void message.success('Đã thu hồi lịch giao đề của lớp.');
    },
    onError: (err) => {
      void message.error(err instanceof Error ? err.message : 'Không thể thu hồi giao đề.');
    },
  });

  const gradeEssayMutation = useMutation({
    mutationFn: (attempt: AttemptDetailDto) => {
      const essayQs = attempt.questions.filter((q) => q.type === 'ESSAY');
      return examBankApi.gradeEssayAttempt(attempt.attemptId, {
        grades: essayQs.map((q) => ({
          questionId: q.questionId,
          score: Number(essayScores[q.questionId] ?? 0),
          teacherComment: essayComments[q.questionId]?.trim() || '',
        })),
      });
    },
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: ['exambank', 'exam-attempts', gradingExam?.id] });
      void queryClient.invalidateQueries({ queryKey: ['exambank', 'attempt-detail', updated.attemptId] });
      void queryClient.invalidateQueries({ queryKey: ['exambank', 'exam-stats', gradingExam?.id] });
      void message.success(
        `Đã lưu điểm chấm tự luận — Tổng điểm bài làm: ${formatPoints(updated.finalScore)} / ${formatPoints(
          updated.totalPoints,
        )}.`,
      );
    },
    onError: (err) => {
      void message.error(err instanceof Error ? err.message : 'Không thể lưu kết quả chấm tự luận.');
    },
  });

  const columns: ColumnsType<ExamSummaryDto> = [
    {
      title: 'Tên đề ôn tập / Thi thử',
      key: 'title',
      render: (_, ex) => (
        <div style={{ minWidth: 220 }}>
          <div style={{ fontWeight: 700, color: '#173B5B' }}>{ex.title}</div>
          <Space size={4} wrap style={{ marginTop: 4 }}>
            <Tag color="blue">{getSubjectLabel(ex.subjectName || ex.subjectId)} · Khối {ex.grade}</Tag>
            <Tag>{EXAM_TYPE_LABELS[ex.examType] ?? ex.examType}</Tag>
            <Tag>{ex.durationMin} phút · {ex.questionCount} câu · {formatPoints(ex.totalPoints)}đ</Tag>
            {ex.generatorSeed !== null && <Tag color="purple">Seed #{ex.generatorSeed}</Tag>}
            {ex.fileId && <Tag color="cyan">Đính kèm tệp đề</Tag>}
          </Space>
        </div>
      ),
    },
    {
      title: 'Phạm vi & Trạng thái',
      key: 'status',
      width: 195,
      render: (_, ex) => (
        <Space direction="vertical" size={2}>
          <Space size={4} wrap>
            <Tag color={WORKFLOW_STATUS_COLORS[ex.status]}>{WORKFLOW_STATUS_LABELS[ex.status]}</Tag>
            <Tag>{EXAM_VISIBILITY_LABELS[ex.visibility] ?? ex.visibility}</Tag>
          </Space>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {ex.ownerName || 'Giáo viên'} · Đã giao {ex.assignedClassCount} lớp ({ex.attemptCount} lượt làm)
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: 'Thao tác nghiệp vụ',
      key: 'actions',
      width: 370,
      render: (_, ex) => {
        const isAuthor = Boolean(ex.ownerId && user?.id && Number(ex.ownerId) === Number(user.id));
        const editable = isAuthor || canReviewDepartment;
        return (
          <Space size={6} wrap>
            <Button
              size="small"
              icon={<Eye size={14} />}
              onClick={() => {
                setShowTeacherKeyInPreview(false);
                setPreviewExamId(ex.id);
              }}
            >
              Xem như HS
            </Button>
            <Button
              size="small"
              icon={<Send size={14} />}
              onClick={() => {
                setAssignTarget(ex);
                setAssignClassIds([]);
              }}
            >
              Giao lớp
            </Button>
            <Button
              size="small"
              icon={<ClipboardCheck size={14} />}
              onClick={() => {
                setGradingExam(ex);
                setGradingAttemptId(null);
              }}
            >
              Chấm bài
            </Button>
            <Button
              size="small"
              icon={<BarChart3 size={14} />}
              onClick={() => {
                setStatsExam(ex);
                setStatsClassId(undefined);
              }}
            >
              Thống kê
            </Button>
            {isAuthor && ex.status === 'DRAFT' && (
              <Button
                size="small"
                type="dashed"
                icon={<Share2 size={14} />}
                loading={shareExamMutation.isPending}
                onClick={() => shareExamMutation.mutate(ex.id)}
              >
                Chia sẻ tổ
              </Button>
            )}
            {canReviewDepartment && ex.status === 'SHARED' && (
              <>
                <Button
                  size="small"
                  type="primary"
                  icon={<CheckCircle2 size={14} />}
                  onClick={() => {
                    setReviewTarget({ exam: ex, action: 'APPROVE' });
                    setReviewNotes('');
                  }}
                >
                  Duyệt đề
                </Button>
                <Button
                  size="small"
                  danger
                  icon={<XCircle size={14} />}
                  onClick={() => {
                    setReviewTarget({ exam: ex, action: 'REJECT' });
                    setReviewNotes('');
                  }}
                >
                  Trả lại
                </Button>
              </>
            )}
            {editable && (
              <Button size="small" icon={<Pencil size={14} />} onClick={() => void openEditExamModal(ex)}>
                Sửa
              </Button>
            )}
            {editable && (
              <Popconfirm title="Xóa mềm đề ôn tập này?" onConfirm={() => deleteExamMutation.mutate(ex.id)}>
                <Button size="small" danger icon={<Trash2 size={14} />} aria-label={`Xóa đề ${ex.id}`} />
              </Popconfirm>
            )}
          </Space>
        );
      },
    },
  ];

  const exams = examsQuery.data?.items ?? [];
  const totalExams = examsQuery.data?.meta.totalElements ?? 0;

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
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
            Quản lý Đề ôn tập, Sinh đề theo Ma trận, Giao lớp & Chấm tự luận
          </Typography.Title>
          <Space wrap>
            <Button icon={<Plus size={16} />} onClick={openCreateManualModal}>
              Tạo đề chọn câu / Tải tệp đề
            </Button>
            <Button
              type="primary"
              icon={<Sparkles size={16} />}
              onClick={() => {
                setMatrixError(null);
                setMatrixSubjectId(subjectId ?? defaultSubjectId);
                setMatrixGrade(grade ?? 12);
                setMatrixTermId(terms[0]?.id);
                setMatrixModalOpen(true);
              }}
            >
              Sinh đề theo Ma trận
            </Button>
          </Space>
        </div>

        <Space wrap size={[8, 8]}>
          <Select
            allowClear
            placeholder="Môn học"
            aria-label="Lọc môn học của đề"
            style={{ width: 160 }}
            value={subjectId}
            onChange={(val) => {
              setSubjectId(val);
              setPage(0);
            }}
            options={subjects.map((s) => ({ value: s.id, label: s.name }))}
          />
          <Select
            allowClear
            placeholder="Khối lớp"
            aria-label="Lọc khối lớp của đề"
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
            placeholder="Học kỳ"
            style={{ width: 145 }}
            value={termIdFilter}
            onChange={(val) => {
              setTermIdFilter(val);
              setPage(0);
            }}
            options={terms.map((t) => ({ value: t.id, label: t.name }))}
          />
          <Select
            allowClear
            placeholder="Loại đề"
            style={{ width: 185 }}
            value={examTypeFilter}
            onChange={(val) => {
              setExamTypeFilter(val);
              setPage(0);
            }}
            options={Object.entries(EXAM_TYPE_LABELS).map(([value, label]) => ({ value, label }))}
          />
          <Select
            allowClear
            placeholder="Trạng thái"
            style={{ width: 170 }}
            value={statusFilter}
            onChange={(val) => {
              setStatusFilter(val);
              setPage(0);
            }}
            options={Object.entries(WORKFLOW_STATUS_LABELS).map(([value, label]) => ({ value, label }))}
          />
          <Select
            allowClear
            placeholder="Phạm vi"
            style={{ width: 145 }}
            value={visibilityFilter}
            onChange={(val) => {
              setVisibilityFilter(val);
              setPage(0);
            }}
            options={Object.entries(EXAM_VISIBILITY_LABELS).map(([value, label]) => ({ value, label }))}
          />
          <Input.Search
            allowClear
            placeholder="Tìm tên đề ôn tập..."
            style={{ width: 220 }}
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
            Chỉ đề của tôi
          </Checkbox>
        </Space>
      </Card>

      {examsQuery.error && (
        <Alert
          type="error"
          showIcon
          message="Không thể tải danh sách đề ôn tập"
          description={examsQuery.error instanceof Error ? examsQuery.error.message : 'Lỗi kết nối máy chủ.'}
          action={
            <Space>
              <Button size="small" onClick={() => window.history.back()}>
                Quay lại
              </Button>
              <Button size="small" type="primary" onClick={() => void examsQuery.refetch()}>
                Thử lại
              </Button>
            </Space>
          }
        />
      )}

      <Card size="small" style={{ borderRadius: 8 }}>
        <Table<ExamSummaryDto>
          rowKey="id"
          size="small"
          loading={examsQuery.isLoading}
          columns={columns}
          dataSource={exams}
          scroll={{ x: 880 }}
          pagination={{
            current: page + 1,
            pageSize,
            total: totalExams,
            showSizeChanger: true,
            showTotal: (tot) => `Tổng ${tot} đề ôn tập`,
            onChange: (nextPage, nextSize) => {
              setPage(Math.max(0, nextPage - 1));
              setPageSize(nextSize);
            },
          }}
        />
      </Card>

      {/* 1. Generate Exam by Matrix Modal */}
      <Modal
        open={matrixModalOpen}
        title="Sinh đề tự động theo Ma trận đặc tả (Số câu × Mức độ × Hạt giống trộn đề)"
        width={900}
        onCancel={() => setMatrixModalOpen(false)}
        onOk={() => {
          if (generateMutation.isPending) return;
          if (!matrixTitle.trim()) {
            setMatrixError('Vui lòng nhập tiêu đề đề ôn tập.');
            return;
          }
          if (matrixRules.length === 0 || matrixSummary.totalQuestions === 0) {
            setMatrixError('Ma trận đề cần tối thiểu 1 dòng cấu hình có số câu > 0.');
            return;
          }
          generateMutation.mutate();
        }}
        okText="Sinh đề từ Ma trận"
        cancelText="Hủy"
        confirmLoading={generateMutation.isPending}
        destroyOnHidden
      >
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          {matrixError && <Alert type="error" showIcon message={matrixError} />}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
            <div>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>Tiêu đề đề ôn tập *</div>
              <Input
                placeholder="VD: Đề thi thử Tốt nghiệp THPT môn Toán — Đợt 1"
                value={matrixTitle}
                onChange={(e) => setMatrixTitle(e.target.value)}
              />
            </div>
            <div>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>Mô tả / Dặn dò</div>
              <Input
                placeholder="Ghi chú phạm vi kiến thức..."
                value={matrixDescription}
                onChange={(e) => setMatrixDescription(e.target.value)}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
            <div>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>Môn học</div>
              <Select
                style={{ width: '100%' }}
                value={matrixSubjectId}
                onChange={setMatrixSubjectId}
                options={subjects.map((s) => ({ value: s.id, label: s.name }))}
              />
            </div>
            <div>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>Khối lớp</div>
              <Select
                style={{ width: '100%' }}
                value={matrixGrade}
                onChange={setMatrixGrade}
                options={[
                  { value: 10, label: 'Khối 10' },
                  { value: 11, label: 'Khối 11' },
                  { value: 12, label: 'Khối 12' },
                ]}
              />
            </div>
            <div>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>Học kỳ</div>
              <Select
                allowClear
                style={{ width: '100%' }}
                placeholder="Chọn học kỳ"
                value={matrixTermId}
                onChange={setMatrixTermId}
                options={terms.map((t) => ({ value: t.id, label: t.name }))}
              />
            </div>
            <div>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>Loại đề</div>
              <Select
                style={{ width: '100%' }}
                value={matrixExamType}
                onChange={setMatrixExamType}
                options={Object.entries(EXAM_TYPE_LABELS).map(([value, label]) => ({ value, label }))}
              />
            </div>
            <div>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>Thời gian (phút)</div>
              <InputNumber
                min={5}
                max={300}
                precision={0}
                style={{ width: '100%' }}
                value={matrixDurationMin}
                onChange={(v) => setMatrixDurationMin(Number(v) || 45)}
              />
            </div>
          </div>

          <Card
            size="small"
            title="Hạt giống sinh ngẫu nhiên (Seed) — đổi Seed để trộn bộ câu hỏi khác cùng ma trận"
            extra={
              <Button
                size="small"
                icon={<Dices size={14} />}
                onClick={() => setMatrixSeed(Math.floor(100000 + Math.random() * 900000))}
              >
                Đổi hạt giống (Trộn lại)
              </Button>
            }
          >
            <Space wrap align="center">
              <span>Mã hạt giống (Seed):</span>
              <InputNumber
                aria-label="Mã hạt giống trộn đề"
                min={1}
                max={999999999}
                precision={0}
                style={{ width: 160 }}
                value={matrixSeed}
                onChange={(v) => setMatrixSeed(Number(v) || 1)}
              />
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                Cùng một Seed và ma trận sẽ tái lập chính xác cùng tổ hợp câu hỏi để đối chiếu chuyên môn.
              </Typography.Text>
            </Space>
          </Card>

          <Card
            size="small"
            title={`Bảng Ma trận đề (${matrixSummary.totalQuestions} câu · Tổng ${formatPoints(
              matrixSummary.totalPoints,
            )} điểm)`}
            extra={
              <Button
                size="small"
                icon={<Plus size={14} />}
                onClick={() =>
                  setMatrixRules((prev) => [
                    ...prev,
                    { type: 'MCQ', difficulty: 'ANY', topic: '', count: 4, pointsEach: 0.25 },
                  ])
                }
              >
                Thêm dòng ma trận
              </Button>
            }
          >
            <Table<MatrixRuleInput>
              rowKey={(_, idx) => String(idx)}
              size="small"
              pagination={false}
              scroll={{ x: 720 }}
              dataSource={matrixRules}
              columns={[
                {
                  title: 'Dạng câu hỏi',
                  key: 'type',
                  width: 175,
                  render: (_, row, idx) => (
                    <Select
                      style={{ width: '100%' }}
                      value={row.type}
                      onChange={(val: QuestionType) =>
                        setMatrixRules((prev) => prev.map((r, i) => (i === idx ? { ...r, type: val } : r)))
                      }
                      options={Object.entries(QUESTION_TYPE_SHORT_LABELS).map(([value, label]) => ({
                        value,
                        label,
                      }))}
                    />
                  ),
                },
                {
                  title: 'Mức độ nhận thức',
                  key: 'difficulty',
                  width: 185,
                  render: (_, row, idx) => (
                    <Select
                      style={{ width: '100%' }}
                      value={row.difficulty ?? 'ANY'}
                      onChange={(val: MatrixDifficulty) =>
                        setMatrixRules((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, difficulty: val } : r)),
                        )
                      }
                      options={Object.entries(MATRIX_DIFFICULTY_LABELS).map(([value, label]) => ({
                        value,
                        label,
                      }))}
                    />
                  ),
                },
                {
                  title: 'Chủ đề (để trống = toàn môn)',
                  key: 'topic',
                  render: (_, row, idx) => (
                    <Input
                      placeholder="Tất cả chủ đề"
                      value={row.topic ?? ''}
                      onChange={(e) =>
                        setMatrixRules((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, topic: e.target.value } : r)),
                        )
                      }
                    />
                  ),
                },
                {
                  title: 'Số câu',
                  key: 'count',
                  width: 95,
                  render: (_, row, idx) => (
                    <InputNumber
                      min={1}
                      max={100}
                      precision={0}
                      style={{ width: '100%' }}
                      value={row.count}
                      onChange={(val) =>
                        setMatrixRules((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, count: Number(val) || 1 } : r)),
                        )
                      }
                    />
                  ),
                },
                {
                  title: 'Điểm / câu',
                  key: 'pointsEach',
                  width: 105,
                  render: (_, row, idx) => (
                    <InputNumber
                      min={0.05}
                      max={10}
                      step={0.25}
                      precision={2}
                      style={{ width: '100%' }}
                      value={row.pointsEach}
                      onChange={(val) =>
                        setMatrixRules((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, pointsEach: Number(val) || 0.25 } : r)),
                        )
                      }
                    />
                  ),
                },
                {
                  title: 'Thành điểm',
                  key: 'subTotal',
                  width: 95,
                  align: 'right',
                  render: (_, row) => <strong>{formatPoints(row.count * row.pointsEach)}đ</strong>,
                },
                {
                  title: '',
                  key: 'remove',
                  width: 48,
                  render: (_, __, idx) => (
                    <Button
                      size="small"
                      danger
                      disabled={matrixRules.length <= 1}
                      icon={<Trash2 size={13} />}
                      onClick={() => setMatrixRules((prev) => prev.filter((_, i) => i !== idx))}
                    />
                  ),
                },
              ]}
            />
          </Card>
        </Space>
      </Modal>

      {/* 2. Manual Create / Edit Exam Modal */}
      <Modal
        open={manualModalOpen}
        title={editingExam ? `Chỉnh sửa đề ôn tập #${editingExam.id}` : 'Tạo đề chọn câu thủ công / Đính kèm tệp đề'}
        width={920}
        onCancel={() => setManualModalOpen(false)}
        onOk={() => {
          if (saveManualExamMutation.isPending) return;
          if (!manualTitle.trim()) {
            setManualError('Vui lòng nhập tiêu đề đề ôn tập.');
            return;
          }
          if (selectedQuestions.length === 0 && !manualFileId) {
            setManualError('Vui lòng chọn ít nhất 1 câu hỏi hoặc tải lên tệp đề PDF/DOCX.');
            return;
          }
          saveManualExamMutation.mutate();
        }}
        okText={editingExam ? 'Lưu cập nhật đề' : 'Tạo đề ôn tập'}
        cancelText="Hủy"
        confirmLoading={saveManualExamMutation.isPending}
        destroyOnHidden
      >
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          {manualError && <Alert type="error" showIcon message={manualError} />}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
            <div>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>Tiêu đề đề *</div>
              <Input
                placeholder="Nhập tiêu đề đề ôn tập..."
                value={manualTitle}
                onChange={(e) => setManualTitle(e.target.value)}
              />
            </div>
            <div>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>Mô tả</div>
              <Input
                placeholder="Hướng dẫn làm bài..."
                value={manualDesc}
                onChange={(e) => setManualDesc(e.target.value)}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
            <div>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>Môn học</div>
              <Select
                style={{ width: '100%' }}
                value={manualSubjectId}
                onChange={setManualSubjectId}
                options={subjects.map((s) => ({ value: s.id, label: s.name }))}
              />
            </div>
            <div>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>Khối lớp</div>
              <Select
                style={{ width: '100%' }}
                value={manualGrade}
                onChange={setManualGrade}
                options={[
                  { value: 10, label: 'Khối 10' },
                  { value: 11, label: 'Khối 11' },
                  { value: 12, label: 'Khối 12' },
                ]}
              />
            </div>
            <div>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>Học kỳ</div>
              <Select
                allowClear
                style={{ width: '100%' }}
                value={manualTermId}
                onChange={setManualTermId}
                options={terms.map((t) => ({ value: t.id, label: t.name }))}
              />
            </div>
            <div>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>Loại đề</div>
              <Select
                style={{ width: '100%' }}
                value={manualExamType}
                onChange={setManualExamType}
                options={Object.entries(EXAM_TYPE_LABELS).map(([value, label]) => ({ value, label }))}
              />
            </div>
            <div>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>Thời lượng (phút)</div>
              <InputNumber
                min={5}
                max={300}
                precision={0}
                style={{ width: '100%' }}
                value={manualDurationMin}
                onChange={(v) => setManualDurationMin(Number(v) || 45)}
              />
            </div>
          </div>

          <Card size="small" title="Tệp đề PDF / DOCX đính kèm (tùy chọn)">
            <Space wrap>
              <Upload
                showUploadList={false}
                accept=".pdf,.doc,.docx"
                beforeUpload={(file) => {
                  setUploadingExamFile(true);
                  attendanceApi
                    .upload(file)
                    .then((uploaded) => {
                      setManualFileId(uploaded.id);
                      setManualFileName(uploaded.name || file.name);
                      void message.success(`Đã đính kèm tệp đề: ${uploaded.name || file.name}`);
                    })
                    .catch((err: unknown) => {
                      void message.error(err instanceof Error ? err.message : 'Không thể tải tệp đề.');
                    })
                    .finally(() => setUploadingExamFile(false));
                  return false;
                }}
              >
                <Button loading={uploadingExamFile} icon={<FileUp size={15} />}>
                  Tải tệp đề PDF / DOCX
                </Button>
              </Upload>
              {manualFileName && (
                <Tag color="cyan" closable onClose={() => { setManualFileId(null); setManualFileName(null); }}>
                  {manualFileName}
                </Tag>
              )}
            </Space>
          </Card>

          <Card
            size="small"
            title={`Danh sách câu hỏi đã chọn trong đề (${selectedQuestions.length} câu · ${formatPoints(
              selectedQuestions.reduce((acc, r) => acc + (Number(r.points) || 0), 0),
            )} điểm)`}
          >
            <Table<ManualQuestionRow>
              rowKey={(r) => r.question.id}
              size="small"
              pagination={false}
              scroll={{ x: 640 }}
              locale={{ emptyText: 'Chưa chọn câu hỏi nào — tìm và bấm "+ Chọn" ở bảng kho câu hỏi bên dưới.' }}
              dataSource={selectedQuestions}
              columns={[
                { title: 'Thứ tự', width: 65, render: (_, __, idx) => `Câu ${idx + 1}` },
                {
                  title: 'Dạng',
                  width: 120,
                  render: (_, r) => (
                    <Tag color={QUESTION_TYPE_COLORS[r.question.type]}>
                      {QUESTION_TYPE_SHORT_LABELS[r.question.type]}
                    </Tag>
                  ),
                },
                {
                  title: 'Nội dung câu hỏi',
                  render: (_, r) => (
                    <div>
                      {r.question.content.length > 140
                        ? `${r.question.content.slice(0, 140)}…`
                        : r.question.content}
                    </div>
                  ),
                },
                {
                  title: 'Điểm câu',
                  width: 110,
                  render: (_, r, idx) => (
                    <InputNumber
                      min={0.1}
                      max={10}
                      step={0.25}
                      precision={2}
                      value={r.points}
                      onChange={(val) =>
                        setSelectedQuestions((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, points: Number(val) || 0.25 } : item)),
                        )
                      }
                    />
                  ),
                },
                {
                  title: '',
                  width: 50,
                  render: (_, r) => (
                    <Button
                      size="small"
                      danger
                      icon={<Trash2 size={13} />}
                      onClick={() =>
                        setSelectedQuestions((prev) => prev.filter((x) => x.question.id !== r.question.id))
                      }
                    />
                  ),
                },
              ]}
            />
          </Card>

          <Card
            size="small"
            title="Chọn câu hỏi từ Ngân hàng câu hỏi"
            extra={
              <Input.Search
                allowClear
                placeholder="Lọc nội dung câu hỏi..."
                style={{ width: 240 }}
                value={pickerKeyword}
                onChange={(e) => setPickerKeyword(e.target.value)}
              />
            }
          >
            <Table<QuestionDto>
              rowKey="id"
              size="small"
              loading={pickerQuestionsQuery.isLoading}
              pagination={{ pageSize: 5 }}
              scroll={{ x: 640 }}
              dataSource={pickerQuestionsQuery.data?.items ?? []}
              columns={[
                { title: 'Mã', dataIndex: 'id', width: 65, render: (id: number) => `#${id}` },
                {
                  title: 'Dạng / Mức độ',
                  width: 145,
                  render: (_, q) => (
                    <Space size={4} wrap>
                      <Tag color={QUESTION_TYPE_COLORS[q.type]}>{QUESTION_TYPE_SHORT_LABELS[q.type]}</Tag>
                      {q.difficulty && <Tag color={DIFFICULTY_COLORS[q.difficulty]}>{q.difficulty}</Tag>}
                    </Space>
                  ),
                },
                {
                  title: 'Nội dung',
                  dataIndex: 'content',
                  render: (txt: string) => (txt.length > 120 ? `${txt.slice(0, 120)}…` : txt),
                },
                {
                  title: '',
                  width: 95,
                  render: (_, q) => {
                    const already = selectedQuestions.some((s) => s.question.id === q.id);
                    return (
                      <Button
                        size="small"
                        type={already ? 'default' : 'primary'}
                        disabled={already}
                        onClick={() =>
                          setSelectedQuestions((prev) => [
                            ...prev,
                            { question: q, points: q.type === 'ESSAY' ? 2.0 : q.type === 'TRUE_FALSE_4' ? 1.0 : 0.5 },
                          ])
                        }
                      >
                        {already ? 'Đã chọn' : '+ Chọn'}
                      </Button>
                    );
                  },
                },
              ]}
            />
          </Card>
        </Space>
      </Modal>

      {/* 3. Student Preview Modal */}
      <Modal
        open={previewExamId !== null}
        title="Xem trước đề ôn tập (Giao diện Học sinh làm bài)"
        width={860}
        onCancel={() => setPreviewExamId(null)}
        footer={[
          <Button key="close" type="primary" onClick={() => setPreviewExamId(null)}>
            Đóng bản xem trước
          </Button>,
        ]}
        destroyOnHidden
      >
        {previewQuery.isLoading && <div style={{ padding: 24 }}>Đang tải chi tiết đề...</div>}
        {previewQuery.error && (
          <Alert
            type="error"
            showIcon
            message={previewQuery.error instanceof Error ? previewQuery.error.message : 'Lỗi tải đề'}
          />
        )}
        {previewQuery.data && (
          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            <Card size="small" style={{ background: '#F8FAFC', borderRadius: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <Typography.Title level={5} style={{ margin: 0, color: '#173B5B' }}>
                    {previewQuery.data.exam.title}
                  </Typography.Title>
                  <Typography.Text type="secondary">
                    Môn {getSubjectLabel(previewQuery.data.exam.subjectName || previewQuery.data.exam.subjectId)} · Khối {previewQuery.data.exam.grade} · Thời gian:{' '}
                    {previewQuery.data.exam.durationMin} phút · Tổng điểm:{' '}
                    {formatPoints(previewQuery.data.exam.totalPoints)}
                  </Typography.Text>
                </div>
                <Space>
                  <span>Đối chiếu đáp án GV:</span>
                  <Switch
                    checked={showTeacherKeyInPreview}
                    onChange={setShowTeacherKeyInPreview}
                    checkedChildren="Hiện đáp án"
                    unCheckedChildren="Ẩn như HS"
                  />
                </Space>
              </div>
            </Card>

            {previewQuery.data.questions.map((item) => (
              <Card
                key={item.question.id}
                size="small"
                title={`Câu ${item.ordinal} (${formatPoints(item.points)} điểm) — ${
                  QUESTION_TYPE_SHORT_LABELS[item.question.type]
                }`}
              >
                <div style={{ whiteSpace: 'pre-wrap', marginBottom: 10 }}>{item.question.content}</div>
                {item.question.options?.map((opt) => (
                  <div
                    key={opt.id ?? opt.label}
                    style={{
                      padding: '6px 10px',
                      marginBottom: 6,
                      borderRadius: 6,
                      border:
                        showTeacherKeyInPreview && opt.isCorrect
                          ? '1px solid #16A34A'
                          : '1px solid #E2E8F0',
                      background: showTeacherKeyInPreview && opt.isCorrect ? '#F0FDF4' : '#FFFFFF',
                    }}
                  >
                    <strong>{opt.label}.</strong> {opt.content}
                    {showTeacherKeyInPreview && item.question.type === 'TRUE_FALSE_4' && (
                      <Tag color={opt.isCorrect ? 'success' : 'error'} style={{ marginLeft: 8 }}>
                        {opt.isCorrect ? 'Đúng' : 'Sai'}
                      </Tag>
                    )}
                  </div>
                ))}
                {item.question.type === 'SHORT_ANSWER' && (
                  <Input disabled placeholder="Ô học sinh điền câu trả lời ngắn..." />
                )}
                {item.question.type === 'ESSAY' && (
                  <Input.TextArea disabled rows={2} placeholder="Khung học sinh trình bày bài làm tự luận..." />
                )}
                {showTeacherKeyInPreview && (
                  <Alert
                    style={{ marginTop: 8 }}
                    type="success"
                    message={`Đáp án chuẩn: ${item.question.answerKey || '—'}`}
                    description={item.question.explanation || undefined}
                  />
                )}
              </Card>
            ))}
          </Space>
        )}
      </Modal>

      {/* 4. Department Review Modal */}
      <Modal
        open={!!reviewTarget}
        title={
          reviewTarget?.action === 'APPROVE'
            ? `Phê duyệt đề "${reviewTarget.exam.title}" dùng chung cho Tổ chuyên môn`
            : `Trả lại đề "${reviewTarget?.exam.title}"`
        }
        onCancel={() => setReviewTarget(null)}
        onOk={() => {
          if (!reviewTarget || reviewExamMutation.isPending) return;
          reviewExamMutation.mutate({
            id: reviewTarget.exam.id,
            action: reviewTarget.action,
            notes: reviewNotes,
          });
        }}
        okText={reviewTarget?.action === 'APPROVE' ? 'Xác nhận Duyệt đề' : 'Trả lại bản nháp'}
        okButtonProps={{ danger: reviewTarget?.action === 'REJECT' }}
        confirmLoading={reviewExamMutation.isPending}
        destroyOnHidden
      >
        <Typography.Paragraph style={{ marginBottom: 8 }}>
          Nhận xét chuyên môn của Tổ trưởng:
        </Typography.Paragraph>
        <Input.TextArea
          rows={3}
          value={reviewNotes}
          onChange={(e) => setReviewNotes(e.target.value)}
          placeholder="Nhập nhận xét duyệt đề..."
        />
      </Modal>

      {/* 5. Assign Exam to Classes Modal */}
      <Modal
        open={!!assignTarget}
        title={assignTarget ? `Giao đề cho lớp học — ${assignTarget.title}` : 'Giao đề cho lớp'}
        width={780}
        onCancel={() => setAssignTarget(null)}
        onOk={() => {
          if (assignExamMutation.isPending) return;
          if (assignClassIds.length === 0) {
            void message.warning('Vui lòng chọn ít nhất 1 lớp để giao đề');
            return;
          }
          if (!assignOpenAt || !assignCloseAt) {
            void message.warning('Vui lòng chọn đầy đủ thời điểm mở đề và đóng đề');
            return;
          }
          const openMs = new Date(assignOpenAt).getTime();
          const closeMs = new Date(assignCloseAt).getTime();
          if (Number.isNaN(openMs) || Number.isNaN(closeMs)) {
            void message.warning('Vui lòng chọn đầy đủ thời điểm mở đề và đóng đề');
            return;
          }
          if (closeMs <= openMs) {
            void message.warning('Thời điểm đóng đề phải sau thời điểm mở đề');
            return;
          }
          assignExamMutation.mutate();
        }}
        okText="Giao đề cho các lớp đã chọn"
        cancelText="Đóng"
        confirmLoading={assignExamMutation.isPending}
        destroyOnHidden
      >
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <div>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>Chọn một hoặc nhiều lớp học</div>
            <Select
              mode="multiple"
              allowClear
              placeholder="Chọn lớp giao đề (VD: 12A1, 12A2...)"
              aria-label="Chọn lớp giao đề"
              style={{ width: '100%' }}
              value={assignClassIds}
              onChange={setAssignClassIds}
              options={classes.map((c) => ({
                value: c.id,
                label: `${c.name} (Khối ${c.gradeLevel})`,
              }))}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
            <div>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>Thời điểm mở đề</div>
              <Input
                type="datetime-local"
                value={assignOpenAt}
                onChange={(e) => setAssignOpenAt(e.target.value)}
              />
            </div>
            <div>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>Thời điểm đóng đề</div>
              <Input
                type="datetime-local"
                min={assignOpenAt || undefined}
                value={assignCloseAt}
                onChange={(e) => setAssignCloseAt(e.target.value)}
              />
            </div>
            <div>
              <div style={{ fontWeight: 600, marginBottom: 4 }}>Số lượt làm tối đa</div>
              <InputNumber
                min={1}
                max={20}
                precision={0}
                style={{ width: '100%' }}
                value={assignMaxAttempts}
                onChange={(v) => setAssignMaxAttempts(Number(v) || 1)}
              />
            </div>
          </div>

          <Space wrap size="large">
            <Checkbox checked={assignShuffleQ} onChange={(e) => setAssignShuffleQ(e.target.checked)}>
              Xáo trộn thứ tự câu hỏi theo từng lượt làm
            </Checkbox>
            <Checkbox checked={assignShuffleOpt} onChange={(e) => setAssignShuffleOpt(e.target.checked)}>
              Xáo trộn phương án lựa chọn
            </Checkbox>
          </Space>

          <Card size="small" title="Các lớp đã được giao đề này">
            <Table
              rowKey="id"
              size="small"
              loading={assignmentsQuery.isLoading}
              pagination={false}
              scroll={{ x: 600 }}
              dataSource={assignmentsQuery.data ?? []}
              columns={[
                { title: 'Lớp', dataIndex: 'className', width: 100, render: (v: string) => <strong>{v}</strong> },
                {
                  title: 'Khung giờ mở – đóng',
                  render: (_, a) =>
                    `${new Date(a.openAt).toLocaleString('vi-VN')} → ${new Date(a.closeAt).toLocaleString(
                      'vi-VN',
                    )}`,
                },
                { title: 'Số lần tối đa', dataIndex: 'maxAttempts', width: 110, align: 'center' },
                { title: 'Đã nộp', dataIndex: 'submittedCount', width: 90, align: 'center' },
                {
                  title: '',
                  width: 85,
                  render: (_, a) => (
                    <Popconfirm
                      title="Thu hồi giao đề lớp này?"
                      onConfirm={() => revokeAssignmentMutation.mutate(a.id)}
                    >
                      <Button size="small" danger>
                        Thu hồi
                      </Button>
                    </Popconfirm>
                  ),
                },
              ]}
            />
          </Card>
        </Space>
      </Modal>

      {/* 6. Essay Grading Drawer */}
      <Drawer
        open={!!gradingExam}
        title={gradingExam ? `Bài làm học sinh & Chấm tự luận — ${gradingExam.title}` : 'Chấm bài'}
        width={880}
        onClose={() => {
          setGradingExam(null);
          setGradingAttemptId(null);
        }}
        destroyOnHidden
      >
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <Space wrap>
            <Select
              allowClear
              placeholder="Lọc theo lớp"
              style={{ width: 180 }}
              value={gradingClassFilter}
              onChange={setGradingClassFilter}
              options={classes.map((c) => ({ value: c.id, label: c.name }))}
            />
            <Select
              allowClear
              placeholder="Trạng thái bài làm"
              style={{ width: 220 }}
              value={gradingStatusFilter}
              onChange={setGradingStatusFilter}
              options={Object.entries(ATTEMPT_STATUS_LABELS).map(([value, label]) => ({ value, label }))}
            />
          </Space>

          <Table<AttemptSummaryRowDto>
            rowKey="attemptId"
            size="small"
            loading={examAttemptsQuery.isLoading}
            pagination={{ pageSize: 6 }}
            scroll={{ x: 680 }}
            dataSource={examAttemptsQuery.data ?? []}
            columns={[
              {
                title: 'Học sinh',
                render: (_, r) => (
                  <div>
                    <strong>{r.studentName}</strong> ({r.studentCode}) · Lớp {r.className || '—'}
                  </div>
                ),
              },
              { title: 'Lượt', dataIndex: 'attemptNo', width: 60, align: 'center' },
              {
                title: 'Trạng thái',
                dataIndex: 'status',
                width: 175,
                render: (st: AttemptSummaryRowDto['status'], r) => (
                  <Tag color={ATTEMPT_STATUS_COLORS[st]}>
                    {ATTEMPT_STATUS_LABELS[st]} {r.pendingManualCount > 0 ? `(${r.pendingManualCount} câu TL)` : ''}
                  </Tag>
                ),
              },
              {
                title: 'Điểm (Tự động / TL / Tổng)',
                width: 180,
                render: (_, r) => (
                  <span>
                    {formatPoints(r.autoScore)} / {formatPoints(r.manualScore)} /{' '}
                    <strong>{formatPoints(r.finalScore)}</strong>
                  </span>
                ),
              },
              {
                title: '',
                width: 120,
                render: (_, r) => (
                  <Button
                    size="small"
                    type={r.pendingManualCount > 0 ? 'primary' : 'default'}
                    onClick={() => setGradingAttemptId(r.attemptId)}
                  >
                    {r.pendingManualCount > 0 ? 'Chấm tự luận' : 'Xem chi tiết'}
                  </Button>
                ),
              },
            ]}
          />

          {activeGradingAttemptQuery.data && (
            <Card
              size="small"
              title={`Chi tiết lượt làm #${activeGradingAttemptQuery.data.attemptId} — ${activeGradingAttemptQuery.data.studentName}`}
              extra={
                activeGradingAttemptQuery.data.questions.some((q) => q.type === 'ESSAY') && (
                  <Button
                    type="primary"
                    loading={gradeEssayMutation.isPending}
                    onClick={() => {
                      if (gradeEssayMutation.isPending) return;
                      gradeEssayMutation.mutate(activeGradingAttemptQuery.data!);
                    }}
                  >
                    Lưu điểm & Nhận xét tự luận
                  </Button>
                )
              }
            >
              <Space direction="vertical" size="small" style={{ width: '100%' }}>
                {activeGradingAttemptQuery.data.questions.map((q) => (
                  <Card
                    key={q.questionId}
                    size="small"
                    style={{ background: q.type === 'ESSAY' ? '#FFFBEB' : '#F8FAFC' }}
                    title={`Câu ${q.displayOrder} (${formatPoints(q.points)}đ) — ${
                      QUESTION_TYPE_SHORT_LABELS[q.type]
                    }`}
                  >
                    <div style={{ whiteSpace: 'pre-wrap', marginBottom: 6 }}>{q.content}</div>
                    <div>
                      <strong>Bài làm của HS: </strong>
                      <span style={{ whiteSpace: 'pre-wrap' }}>{q.studentAnswer || '(Bỏ trống)'}</span>
                    </div>
                    <div>
                      <strong>Đáp án / Hướng dẫn chấm: </strong>
                      <code>{q.answerKey || '—'}</code>
                    </div>

                    {q.type === 'ESSAY' ? (
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '160px 1fr',
                          gap: 10,
                          marginTop: 10,
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 600, fontSize: 12 }}>
                            Điểm chấm (tối đa {formatPoints(q.points)})
                          </div>
                          <InputNumber
                            aria-label={`Điểm tự luận câu ${q.displayOrder}`}
                            min={0}
                            max={Number(q.points)}
                            step={0.25}
                            precision={2}
                            style={{ width: '100%' }}
                            value={essayScores[q.questionId] ?? 0}
                            onChange={(v) =>
                              setEssayScores((prev) => ({
                                ...prev,
                                [q.questionId]: Number(v ?? 0),
                              }))
                            }
                          />
                        </div>
                        <div>
                          <div style={{ fontWeight: 600, fontSize: 12 }}>Nhận xét của Giáo viên</div>
                          <Input
                            aria-label={`Nhận xét tự luận câu ${q.displayOrder}`}
                            placeholder="Nhập nhận xét chi tiết cho bài làm tự luận..."
                            value={essayComments[q.questionId] ?? ''}
                            onChange={(e) =>
                              setEssayComments((prev) => ({
                                ...prev,
                                [q.questionId]: e.target.value,
                              }))
                            }
                          />
                        </div>
                      </div>
                    ) : (
                      <div style={{ marginTop: 4 }}>
                        <Tag color={q.isCorrect ? 'success' : 'default'}>
                          Điểm tự chấm: {formatPoints(q.earnedScore)} / {formatPoints(q.points)}
                        </Tag>
                      </div>
                    )}
                  </Card>
                ))}
              </Space>
            </Card>
          )}
        </Space>
      </Drawer>

      {/* 7. Exam Statistics Modal */}
      <Modal
        open={!!statsExam}
        title={statsExam ? `Thống kê Phổ điểm & Phân tích câu hỏi — ${statsExam.title}` : 'Thống kê đề'}
        width={900}
        onCancel={() => setStatsExam(null)}
        footer={[
          <Button key="close" type="primary" onClick={() => setStatsExam(null)}>
            Đóng thống kê
          </Button>,
        ]}
        destroyOnHidden
      >
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <Space wrap>
            <span>Lọc theo lớp học:</span>
            <Select
              allowClear
              placeholder="Toàn bộ các lớp đã làm đề"
              style={{ width: 220 }}
              value={statsClassId}
              onChange={setStatsClassId}
              options={classes.map((c) => ({ value: c.id, label: c.name }))}
            />
          </Space>

          {statsQuery.isLoading && <div>Đang tổng hợp thống kê...</div>}
          {statsQuery.error && (
            <Alert
              type="error"
              showIcon
              message={statsQuery.error instanceof Error ? statsQuery.error.message : 'Lỗi tải thống kê'}
            />
          )}

          {statsQuery.data && (
            <>
              <Descriptions bordered size="small" column={{ xs: 2, sm: 3, md: 6 }}>
                <Descriptions.Item label="Số bài đã nộp">
                  <strong>{statsQuery.data.totalSubmittedOrGraded}</strong>
                </Descriptions.Item>
                <Descriptions.Item label="Điểm TB">
                  <strong>{formatPoints(statsQuery.data.averageScore)}</strong>
                </Descriptions.Item>
                <Descriptions.Item label="Trung vị">
                  <strong>{formatPoints(statsQuery.data.medianScore)}</strong>
                </Descriptions.Item>
                <Descriptions.Item label="Cao nhất / Thấp nhất">
                  {formatPoints(statsQuery.data.maxScore)} / {formatPoints(statsQuery.data.minScore)}
                </Descriptions.Item>
                <Descriptions.Item label="Tỉ lệ đạt (≥50%)">
                  <Tag color="success">{formatPoints(statsQuery.data.passRatePercent)}%</Tag>
                </Descriptions.Item>
                <Descriptions.Item label="Chờ chấm TL">
                  <Tag color={statsQuery.data.pendingManualCount > 0 ? 'warning' : 'default'}>
                    {statsQuery.data.pendingManualCount} bài
                  </Tag>
                </Descriptions.Item>
              </Descriptions>

              <Card size="small" title="Phổ điểm 10 khoảng (Quy đổi thang 10)">
                {(() => {
                  const maxCount = Math.max(1, ...statsQuery.data.spectrum.map((b) => b.count));
                  return (
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(10, minmax(46px, 1fr))',
                        gap: 8,
                        alignItems: 'end',
                        height: 150,
                        paddingTop: 18,
                        overflowX: 'auto',
                      }}
                    >
                      {statsQuery.data.spectrum.map((b) => {
                        const heightPct = Math.round((b.count / maxCount) * 100);
                        return (
                          <div key={b.bucket} style={{ textAlign: 'center' }}>
                            <div style={{ fontSize: 11, fontWeight: 700, color: '#173B5B' }}>{b.count}</div>
                            <div
                              style={{
                                height: `${Math.max(b.count > 0 ? 12 : 3, heightPct)}px`,
                                background: b.min >= 5 ? '#0B57D0' : '#F59E0B',
                                borderRadius: '4px 4px 0 0',
                                margin: '4px auto',
                              }}
                            />
                            <div style={{ fontSize: 11, color: '#64748B' }}>{b.bucket}</div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </Card>

              <Card size="small" title="Tỉ lệ làm đúng theo từng câu hỏi">
                <Table
                  rowKey="questionId"
                  size="small"
                  pagination={{ pageSize: 8 }}
                  scroll={{ x: 660 }}
                  dataSource={statsQuery.data.questionStats}
                  columns={[
                    { title: 'Câu', dataIndex: 'ordinal', width: 65, render: (o: number) => `Câu ${o}` },
                    {
                      title: 'Dạng / Mức độ',
                      width: 155,
                      render: (_, q) => (
                        <Space size={4} wrap>
                          <Tag color={QUESTION_TYPE_COLORS[q.type]}>{QUESTION_TYPE_SHORT_LABELS[q.type]}</Tag>
                          {q.difficulty && <Tag color={DIFFICULTY_COLORS[q.difficulty]}>{q.difficulty}</Tag>}
                        </Space>
                      ),
                    },
                    { title: 'Chủ đề', dataIndex: 'topic', render: (t: string | null) => t || '—' },
                    {
                      title: 'Số HS trả lời',
                      dataIndex: 'answeredCount',
                      width: 110,
                      align: 'center',
                    },
                    {
                      title: 'Tỉ lệ đúng trọn vẹn',
                      dataIndex: 'correctRatePercent',
                      width: 145,
                      render: (pct: number) => (
                        <Tag color={pct >= 70 ? 'success' : pct >= 40 ? 'processing' : 'error'}>
                          {pct.toFixed(1)}%
                        </Tag>
                      ),
                    },
                    {
                      title: 'Điểm TB đạt được',
                      width: 135,
                      render: (_, q) => `${formatPoints(q.averageEarnedPoints)} / ${formatPoints(q.points)}`,
                    },
                  ]}
                />
              </Card>
            </>
          )}
        </Space>
      </Modal>
    </Space>
  );
};
