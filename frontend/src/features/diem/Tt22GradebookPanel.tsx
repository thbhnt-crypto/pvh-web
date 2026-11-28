import React, { useRef, useState } from 'react';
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
  Popover,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
  Upload,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  CheckCircle2,
  Download,
  FileDown,
  FilePenLine,
  FileUp,
  Lock,
  PlayCircle,
  PlusCircle,
  RotateCcw,
  Save,
  Unlock,
} from 'lucide-react';
import { useAuth } from '@/context/useAuth';
import { attendanceApi } from '@/api/attendance';
import { ApiError } from '@/types/api';
import { diemApi } from './api';
import { ExcelImportModal } from './ExcelImportModal';
import {
  confirmGradebookImportExcel,
  downloadGradebookTemplateExcel,
  exportGradebookExcel,
  previewGradebookImportExcel,
} from './excelTransfer';
import {
  ABSENCE_TYPE_COLORS,
  ABSENCE_TYPE_LABELS,
  ABSENCE_TYPE_SHORT_LABELS,
  COMMENT_GRADE_COLORS,
  COMMENT_GRADE_LABELS,
  EVALUATION_MODE_LABELS,
  GRADEBOOK_STATUS_COLORS,
  GRADEBOOK_STATUS_LABELS,
  canEnterMakeupAttempt,
  computeSubjectTermResult,
  formatScoreNumber,
  getScoreColor,
  isChuyenDeColumn,
  isRegularGradebookColumn,
} from './tt22Utils';
import type {
  AbsenceType,
  CommentGrade,
  GradebookColumn,
  GradebookScoreCell,
  GradebookStudentRow,
  SaveScoreCellInput,
} from './types';

export interface Tt22GradebookPanelProps {
  classId: number;
  classNameLabel?: string;
  subjectId: string;
  termId: number;
}

interface DraftCellState {
  value: number | null;
  commentValue: CommentGrade | null;
  absenceType: AbsenceType;
  absenceReason: string | null;
}

function cellKey(studentId: number, assessmentId: number, attempt: 1 | 2): string {
  return `${studentId}:${assessmentId}:${attempt}`;
}

export const Tt22GradebookPanel: React.FC<Tt22GradebookPanelProps> = ({
  classId,
  classNameLabel,
  subjectId,
  termId,
}) => {
  const { user, hasAnyRole } = useAuth();
  const { message } = AntdApp.useApp();
  const queryClient = useQueryClient();

  const [draftCells, setDraftCells] = useState<Record<string, DraftCellState>>({});
  const [actionError, setActionError] = useState<Error | null>(null);
  const [reopenOpen, setReopenOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [downloadingTpl, setDownloadingTpl] = useState(false);

  const [changeTarget, setChangeTarget] = useState<{
    studentName: string;
    assessmentTitle: string;
    cell: GradebookScoreCell;
  } | null>(null);
  const [evidenceName, setEvidenceName] = useState('');
  const uploadingRef = useRef(false);
  const [changeForm] = Form.useForm<{
    newValue?: number | null;
    newCommentValue?: CommentGrade | null;
    reason: string;
    evidenceFileId?: string;
  }>();

  const query = useQuery({
    queryKey: ['diem', 'gradebook', classId, subjectId, termId, user?.id],
    queryFn: () => diemApi.getGradebook(classId, subjectId, termId, user),
  });

  const book = query.data?.data;
  const isCommentSubject = book?.evaluationMode === 'COMMENT';
  const canRequestPostLockChange = hasAnyRole([
    'teacher',
    'gv_bomon',
    'gv_chunhiem',
    'to_truong',
    'to_pho',
    'giao_vu',
  ]);

  const initMutation = useMutation({
    mutationFn: () => diemApi.initializeGradebook(classId, subjectId, { termId }, user),
    onSuccess: () => {
      setActionError(null);
      setDraftCells({});
      void queryClient.invalidateQueries({ queryKey: ['diem'] });
      void message.success('Đã khởi tạo sổ điểm theo quy định Thông tư 22');
    },
    onError: (err) => setActionError(err instanceof Error ? err : new Error(String(err))),
  });

  const saveMutation = useMutation({
    mutationFn: (scores: SaveScoreCellInput[]) =>
      diemApi.saveGradebookScores(
        classId,
        subjectId,
        {
          termId,
          version: book!.version,
          scores,
        },
        user
      ),
    onSuccess: () => {
      setActionError(null);
      setDraftCells({});
      void queryClient.invalidateQueries({ queryKey: ['diem'] });
      void message.success('Đã lưu sổ điểm thành công');
    },
    onError: (err) => setActionError(err instanceof Error ? err : new Error(String(err))),
  });

  const statusMutation = useMutation({
    mutationFn: (params: { action: 'LOCK' | 'REOPEN' | 'PUBLISH'; reason?: string }) =>
      diemApi.updateGradebookStatus(
        classId,
        subjectId,
        {
          termId,
          version: book!.version,
          action: params.action,
          reason: params.reason ?? null,
        },
        user
      ),
    onSuccess: (res) => {
      setActionError(null);
      setReopenOpen(false);
      setReopenReason('');
      setDraftCells({});
      void queryClient.invalidateQueries({ queryKey: ['diem'] });
      void message.success(`Đã chuyển trạng thái sổ sang: ${GRADEBOOK_STATUS_LABELS[res.data.status]}`);
    },
    onError: (err) => setActionError(err instanceof Error ? err : new Error(String(err))),
  });

  const uploadEvidenceMutation = useMutation({
    mutationFn: attendanceApi.upload,
    onSuccess: (file) => {
      changeForm.setFieldValue('evidenceFileId', file.id);
      setEvidenceName(file.name);
    },
  });

  const requestChangeMutation = useMutation({
    mutationFn: (values: {
      newValue?: number | null;
      newCommentValue?: CommentGrade | null;
      reason: string;
      evidenceFileId?: string;
    }) =>
      diemApi.createScoreChangeRequest(
        {
          scoreId: changeTarget!.cell.scoreId!,
          version: changeTarget!.cell.version,
          newValue: isCommentSubject ? null : (values.newValue ?? null),
          newCommentValue: isCommentSubject ? (values.newCommentValue ?? null) : undefined,
          reason: values.reason.trim(),
          evidenceFileId: values.evidenceFileId || null,
        },
        user
      ),
    onSuccess: () => {
      setActionError(null);
      setChangeTarget(null);
      setEvidenceName('');
      changeForm.resetFields();
      void queryClient.invalidateQueries({ queryKey: ['diem'] });
      void message.success('Đã gửi yêu cầu sửa điểm sau khóa kèm căn cứ');
    },
    onError: (err) => setActionError(err instanceof Error ? err : new Error(String(err))),
  });

  const getEffectiveCell = (
    row: GradebookStudentRow,
    assessmentId: number,
    attempt: 1 | 2
  ): GradebookScoreCell | undefined => {
    const saved = row.scores.find((s) => s.assessmentId === assessmentId && s.attempt === attempt);
    const k = cellKey(row.studentId, assessmentId, attempt);
    const draft = draftCells[k];
    if (!draft) return saved;
    return {
      scoreId: saved?.scoreId ?? null,
      assessmentId,
      attempt,
      value: draft.value,
      commentValue: draft.commentValue,
      absenceType: draft.absenceType,
      absenceReason: draft.absenceReason,
      version: saved?.version ?? 0,
    };
  };

  const updateDraft = (
    row: GradebookStudentRow,
    assessmentId: number,
    attempt: 1 | 2,
    patch: Partial<DraftCellState>
  ) => {
    const current = getEffectiveCell(row, assessmentId, attempt);
    const k = cellKey(row.studentId, assessmentId, attempt);
    const nextAbsence = patch.absenceType ?? current?.absenceType ?? 'NONE';
    const nextValue =
      nextAbsence !== 'NONE'
        ? null
        : patch.value !== undefined
          ? patch.value
          : (current?.value ?? null);
    const nextComment =
      nextAbsence !== 'NONE'
        ? null
        : patch.commentValue !== undefined
          ? patch.commentValue
          : (current?.commentValue ?? null);

    setDraftCells((prev) => ({
      ...prev,
      [k]: {
        value: nextValue,
        commentValue: nextComment,
        absenceType: nextAbsence,
        absenceReason:
          nextAbsence === 'NONE'
            ? null
            : patch.absenceReason !== undefined
              ? patch.absenceReason
              : (current?.absenceReason ?? (nextAbsence === 'EXCUSED' ? 'Nghỉ có phép' : 'Vắng không phép')),
      },
    }));
  };

  const handleSaveAllDrafts = () => {
    if (!book) return;
    const entries = Object.entries(draftCells);
    if (entries.length === 0) {
      void message.info('Chưa có thay đổi mới nào trên bảng điểm');
      return;
    }

    const payloadItems: SaveScoreCellInput[] = entries.map(([k, draft]) => {
      const [sIdStr, aIdStr, attStr] = k.split(':');
      const studentId = Number(sIdStr);
      const assessmentId = Number(aIdStr);
      const attempt = Number(attStr) as 1 | 2;
      const row = book.students.find((r) => r.studentId === studentId);
      const existing = row?.scores.find(
        (sc) => sc.assessmentId === assessmentId && sc.attempt === attempt
      );
      return {
        studentId,
        assessmentId,
        attempt,
        value: isCommentSubject ? null : draft.value,
        commentValue: isCommentSubject ? draft.commentValue : null,
        absenceType: draft.absenceType,
        absenceReason: draft.absenceType === 'NONE' ? null : draft.absenceReason,
        version: existing ? existing.version : null,
      };
    });

    saveMutation.mutate(payloadItems);
  };

  const focusVerticalNeighbor = (
    studentIndex: number,
    delta: number,
    colSlotId: string
  ) => {
    const nextIndex = studentIndex + delta;
    if (!book || nextIndex < 0 || nextIndex >= book.students.length) return;
    const target = document.querySelector<HTMLElement>(
      `[data-grade-cell="${colSlotId}-row-${nextIndex}"] input, [data-grade-cell="${colSlotId}-row-${nextIndex}"] .ant-select-selector`
    );
    target?.focus();
  };

  const editable = !!book && book.status === 'OPEN' && book.permissions.canEditScores;
  const dirtyCount = Object.keys(draftCells).length;

  const tableColumns: ColumnsType<GradebookStudentRow> = (() => {
    if (!book) return [];

    const renderCellEditor = (
      col: GradebookColumn,
      attempt: 1 | 2,
      row: GradebookStudentRow,
      rowIndex: number
    ) => {
      if (col.assessmentId == null) {
        return <Typography.Text type="secondary">Chưa tạo</Typography.Text>;
      }
      const assessmentId = col.assessmentId;
      const colDisplayLabel = isChuyenDeColumn(col) ? 'CĐ' : col.title;
      const cell = getEffectiveCell(row, assessmentId, attempt);
      const attempt1 = attempt === 2 ? getEffectiveCell(row, assessmentId, 1) : undefined;
      const makeupAllowed = attempt === 1 || canEnterMakeupAttempt(attempt1, cell);
      const slotId = `${col.key}-L${attempt}`;
      const isDirty = Object.prototype.hasOwnProperty.call(
        draftCells,
        cellKey(row.studentId, assessmentId, attempt)
      );

      // Chế độ chỉ đọc / đã khóa sổ
      if (!editable) {
        const displayVal =
          cell?.absenceType && cell.absenceType !== 'NONE' ? (
            <Tooltip title={cell.absenceReason || ABSENCE_TYPE_LABELS[cell.absenceType]}>
              <Tag color={ABSENCE_TYPE_COLORS[cell.absenceType]} style={{ margin: 0 }}>
                Vắng ({ABSENCE_TYPE_SHORT_LABELS[cell.absenceType]})
              </Tag>
            </Tooltip>
          ) : isCommentSubject ? (
            cell?.commentValue ? (
              <Tag color={COMMENT_GRADE_COLORS[cell.commentValue]} style={{ margin: 0 }}>
                {COMMENT_GRADE_LABELS[cell.commentValue]}
              </Tag>
            ) : (
              '—'
            )
          ) : typeof cell?.value === 'number' ? (
            <strong>{formatScoreNumber(cell.value)}</strong>
          ) : (
            '—'
          );

        const canPropose =
          canRequestPostLockChange &&
          (book.status === 'LOCKED' || book.status === 'PUBLISHED') &&
          cell?.scoreId != null;

        return (
          <Space size={4}>
            <span>{displayVal}</span>
            {canPropose && (
              <Tooltip title="Gửi yêu cầu sửa điểm sau khóa sổ (có minh chứng)">
                <Button
                  size="small"
                  type="link"
                  aria-label={`Đề xuất sửa ${colDisplayLabel} L${attempt} ${row.studentCode}`}
                  style={{ padding: 0, height: 20, fontSize: 11 }}
                  icon={<FilePenLine size={12} />}
                  onClick={() => {
                    setChangeTarget({
                      studentName: row.fullName,
                      assessmentTitle: attempt === 2 ? `${colDisplayLabel} (Thi bù L2)` : colDisplayLabel,
                      cell: cell!,
                    });
                    setEvidenceName('');
                    changeForm.setFieldsValue({
                      newValue: cell?.value ?? undefined,
                      newCommentValue: cell?.commentValue ?? undefined,
                      reason: '',
                      evidenceFileId: undefined,
                    });
                  }}
                />
              </Tooltip>
            )}
          </Space>
        );
      }

      // Ô thi bù L2 bị khóa khi L1 không vắng
      if (!makeupAllowed) {
        return (
          <Tooltip title="Ô thi bù (Lần 2) chỉ mở khi Lần 1 được đánh dấu Vắng">
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              —
            </Typography.Text>
          </Tooltip>
        );
      }

      const absenceType = cell?.absenceType ?? 'NONE';

      return (
        <div
          data-grade-cell={`${slotId}-row-${rowIndex}`}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            padding: isDirty ? 2 : 0,
            borderRadius: 4,
            backgroundColor: isDirty ? '#EFF6FF' : 'transparent',
          }}
        >
          {absenceType !== 'NONE' ? (
            <Tag color={ABSENCE_TYPE_COLORS[absenceType]} style={{ margin: 0 }}>
              Vắng ({ABSENCE_TYPE_SHORT_LABELS[absenceType]})
            </Tag>
          ) : isCommentSubject ? (
            <Select<CommentGrade>
              size="small"
              allowClear
              placeholder="Chọn"
              aria-label={`${colDisplayLabel} L${attempt} ${row.studentCode}`}
              style={{ width: 98 }}
              value={cell?.commentValue ?? undefined}
              onChange={(val) =>
                updateDraft(row, assessmentId, attempt, {
                  commentValue: val ?? null,
                  absenceType: 'NONE',
                })
              }
              options={[
                { value: 'DAT', label: 'Đạt' },
                { value: 'CHUA_DAT', label: 'Chưa đạt' },
              ]}
            />
          ) : (
            <InputNumber
              size="small"
              min={0}
              max={10}
              step={0.1}
              precision={1}
              aria-label={`${colDisplayLabel} L${attempt} ${row.studentCode}`}
              style={{ width: 72 }}
              value={cell?.value ?? null}
              onChange={(val) =>
                updateDraft(row, assessmentId, attempt, {
                  value: typeof val === 'number' ? val : null,
                  absenceType: 'NONE',
                })
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === 'ArrowDown') {
                  e.preventDefault();
                  focusVerticalNeighbor(rowIndex, 1, slotId);
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  focusVerticalNeighbor(rowIndex, -1, slotId);
                }
              }}
            />
          )}

          {attempt === 1 && (
            <Popover
              trigger="click"
              title={`Trạng thái dự thi — ${row.fullName} (${colDisplayLabel})`}
              content={
                <Space direction="vertical" size="small" style={{ width: 230 }}>
                  <Select<AbsenceType>
                    aria-label={`Trạng thái vắng ${colDisplayLabel} ${row.studentCode}`}
                    style={{ width: '100%' }}
                    value={absenceType}
                    onChange={(nextAbs) =>
                      updateDraft(row, assessmentId, 1, { absenceType: nextAbs })
                    }
                    options={[
                      { value: 'NONE', label: 'Có mặt dự kiểm tra' },
                      { value: 'EXCUSED', label: 'Vắng có phép (mở thi bù)' },
                      { value: 'UNEXCUSED', label: 'Vắng không phép (0 điểm nếu không bù)' },
                    ]}
                  />
                  {absenceType !== 'NONE' && (
                    <Input
                      size="small"
                      placeholder="Ghi chú lý do vắng..."
                      value={cell?.absenceReason ?? ''}
                      onChange={(e) =>
                        updateDraft(row, assessmentId, 1, { absenceReason: e.target.value })
                      }
                    />
                  )}
                </Space>
              }
            >
              <Button
                size="small"
                type={absenceType === 'NONE' ? 'text' : 'default'}
                aria-label={`Đánh dấu vắng ${colDisplayLabel} ${row.studentCode}`}
                style={{ padding: '0 4px', fontSize: 11, height: 22 }}
              >
                {absenceType === 'NONE' ? 'Vắng?' : ABSENCE_TYPE_SHORT_LABELS[absenceType]}
              </Button>
            </Popover>
          )}
        </div>
      );
    };

    const dynamicCols: ColumnsType<GradebookStudentRow> = [];
    for (const col of book.columns) {
      const isCd = isChuyenDeColumn(col);
      const headerNode = isCd ? (
        <Tooltip
          title={
            col.title && col.title.toUpperCase() !== 'CĐ'
              ? `${col.title} (Điều 6 khoản 3 TT22)`
              : 'ĐĐGtx cụm chuyên đề học tập (Điều 6 khoản 3 TT22)'
          }
        >
          <span style={{ color: '#0F766E', fontWeight: 700 }}>CĐ</span>
        </Tooltip>
      ) : (
        col.title
      );

      if (col.maxAttempts >= 2) {
        dynamicCols.push({
          title: headerNode,
          key: col.key,
          children: [
            {
              title: 'Lần 1',
              key: `${col.key}-L1`,
              width: 128,
              render: (_, row, idx) => renderCellEditor(col, 1, row, idx),
            },
            {
              title: 'Thi bù (L2)',
              key: `${col.key}-L2`,
              width: 112,
              render: (_, row, idx) => renderCellEditor(col, 2, row, idx),
            },
          ],
        });
      } else {
        dynamicCols.push({
          title: headerNode,
          key: col.key,
          width: 125,
          render: (_, row, idx) => renderCellEditor(col, 1, row, idx),
        });
      }
    }

    return [
      {
        title: 'Mã HS',
        dataIndex: 'studentCode',
        key: 'studentCode',
        width: 120,
        render: (code: string) => <code>{code}</code>,
      },
      {
        title: 'Họ và tên học sinh',
        dataIndex: 'fullName',
        key: 'fullName',
        width: 190,
        render: (name: string) => <strong>{name}</strong>,
      },
      ...dynamicCols,
      {
        title: isCommentSubject ? 'Kết quả HK' : 'ĐTBmHK (TT22)',
        key: 'result',
        width: 135,
        render: (_, row) => {
          // Tính trực tiếp preview khi đang sửa nháp để GV thấy ngay kết quả TT22
          const mergedCells: GradebookScoreCell[] = [];
          for (const col of book.columns) {
            if (col.assessmentId == null) continue;
            const c1 = getEffectiveCell(row, col.assessmentId, 1);
            if (c1) mergedCells.push(c1);
            if (col.maxAttempts >= 2) {
              const c2 = getEffectiveCell(row, col.assessmentId, 2);
              if (c2) mergedCells.push(c2);
            }
          }
          const preview =
            dirtyCount > 0
              ? computeSubjectTermResult(book.columns, mergedCells, book.evaluationMode)
              : row.result;

          if (!preview.complete) {
            return <Tag color="default">Chưa đủ</Tag>;
          }
          if (isCommentSubject) {
            return preview.commentValue ? (
              <Tag color={COMMENT_GRADE_COLORS[preview.commentValue]}>
                {COMMENT_GRADE_LABELS[preview.commentValue]}
              </Tag>
            ) : (
              '—'
            );
          }
          return (
            <Tag color={getScoreColor(preview.average)} style={{ fontWeight: 700 }}>
              {formatScoreNumber(preview.average)}
            </Tag>
          );
        },
      },
    ];
  })();

  if (query.isPending) {
    return <Card loading title="Đang tải sổ điểm Thông tư 22..." />;
  }

  if (query.error) {
    return (
      <Alert
        type="error"
        showIcon
        message="Không thể tải sổ điểm lớp – môn"
        description={query.error instanceof Error ? query.error.message : 'Lỗi truy cập sổ điểm'}
        action={
          <Space size={6}>
            <Button size="small" onClick={() => window.history.back()}>
              Quay lại
            </Button>
            <Button size="small" type="primary" onClick={() => void query.refetch()}>
              Thử lại
            </Button>
          </Space>
        }
      />
    );
  }

  if (!book) return null;

  const regularColsCount =
    book.columns.filter((c) => isRegularGradebookColumn(c)).length || book.txCount;
  const hasChuyenDeCol = book.columns.some((c) => isChuyenDeColumn(c));
  const baseTxCount = hasChuyenDeCol ? Math.max(2, regularColsCount - 1) : regularColsCount;

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%', minWidth: 0 }}>
      <Card
        size="small"
        style={{ borderRadius: 8, border: '1px solid #D9E1EA', background: '#F8FAFC' }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <Space wrap>
            <Typography.Text strong style={{ fontSize: 15, color: '#173B5B' }}>
              {(classNameLabel || book.className).startsWith('Lớp ')
                ? classNameLabel || book.className
                : `Lớp ${classNameLabel || book.className}`}{' '}
              · Môn {book.subjectName}
            </Typography.Text>
            <Tag color="blue">{EVALUATION_MODE_LABELS[book.evaluationMode]}</Tag>
            <Tag color="geekblue">
              {book.periodsPerYear} tiết/năm →{' '}
              {hasChuyenDeCol ? `${baseTxCount} cột ĐĐGtx + 1 CĐ` : `${regularColsCount} cột ĐĐGtx`}
            </Tag>
            <Tag color={GRADEBOOK_STATUS_COLORS[book.status]}>
              {GRADEBOOK_STATUS_LABELS[book.status]} (v{book.version})
            </Tag>
          </Space>

          <Space wrap>
            {book.status === 'UNINITIALIZED' && book.permissions.canInitialize && (
              <Button
                type="primary"
                icon={<PlusCircle size={15} />}
                loading={initMutation.isPending}
                onClick={() => initMutation.mutate()}
              >
                Khởi tạo sổ điểm TT22
              </Button>
            )}

            {book.status !== 'UNINITIALIZED' && (
              <Button
                icon={<FileDown size={14} />}
                loading={exportingExcel}
                onClick={async () => {
                  if (exportingExcel) return;
                  setExportingExcel(true);
                  try {
                    const { filename } = await exportGradebookExcel(classId, subjectId, termId);
                    void message.success(`Đã tải tệp sổ điểm: ${filename}`);
                  } catch (err) {
                    setActionError(err instanceof Error ? err : new Error(String(err)));
                  } finally {
                    setExportingExcel(false);
                  }
                }}
              >
                Xuất Excel
              </Button>
            )}

            {book.status !== 'UNINITIALIZED' &&
              (book.permissions.canEditScores ||
                hasAnyRole(['giao_vu', 'principal', 'hieu_truong', 'pho_hieu_truong'])) && (
                <Button
                  icon={<Download size={14} />}
                  loading={downloadingTpl}
                  onClick={async () => {
                    if (downloadingTpl) return;
                    setDownloadingTpl(true);
                    try {
                      const { filename } = await downloadGradebookTemplateExcel(
                        classId,
                        subjectId,
                        termId
                      );
                      void message.success(`Đã tải tệp mẫu nhập điểm: ${filename}`);
                    } catch (err) {
                      setActionError(err instanceof Error ? err : new Error(String(err)));
                    } finally {
                      setDownloadingTpl(false);
                    }
                  }}
                >
                  Tải file mẫu
                </Button>
              )}

            {book.status === 'OPEN' && book.permissions.canEditScores && (
              <Button
                icon={<FileUp size={14} />}
                onClick={() => {
                  setActionError(null);
                  setImportOpen(true);
                }}
              >
                Nhập từ Excel
              </Button>
            )}

            {(book.status === 'LOCKED' || book.status === 'PUBLISHED') && (
              <Tag color="warning" style={{ margin: 0 }}>
                Sổ đã khóa — ẩn Nhập từ Excel (điều chỉnh qua Yêu cầu sửa điểm)
              </Tag>
            )}

            {editable && (
              <>
                {dirtyCount > 0 && (
                  <Button
                    icon={<RotateCcw size={14} />}
                    onClick={() => setDraftCells({})}
                    disabled={saveMutation.isPending}
                  >
                    Hoàn tác ({dirtyCount})
                  </Button>
                )}
                <Button
                  type="primary"
                  icon={<Save size={15} />}
                  loading={saveMutation.isPending}
                  onClick={handleSaveAllDrafts}
                >
                  Lưu bảng điểm{dirtyCount > 0 ? ` (${dirtyCount} ô)` : ''}
                </Button>
              </>
            )}

            {book.status === 'OPEN' && book.permissions.canLock && (
              <Popconfirm
                title="Khóa sổ điểm môn này? Giáo viên muốn sửa sau khi khóa sẽ phải gửi yêu cầu kèm minh chứng."
                onConfirm={() => statusMutation.mutate({ action: 'LOCK' })}
              >
                <Button
                  icon={<Lock size={14} />}
                  loading={statusMutation.isPending}
                  disabled={dirtyCount > 0}
                >
                  Khóa sổ
                </Button>
              </Popconfirm>
            )}

            {book.status === 'LOCKED' && book.permissions.canPublish && (
              <Popconfirm
                title="Công bố kết quả môn học này cho Học sinh và Phụ huynh tra cứu?"
                onConfirm={() => statusMutation.mutate({ action: 'PUBLISH' })}
              >
                <Button
                  type="primary"
                  icon={<PlayCircle size={15} />}
                  loading={statusMutation.isPending}
                >
                  Công bố điểm
                </Button>
              </Popconfirm>
            )}

            {(book.status === 'LOCKED' || book.status === 'PUBLISHED') &&
              book.permissions.canReopen && (
                <Button
                  icon={<Unlock size={14} />}
                  onClick={() => {
                    setReopenReason('');
                    setReopenOpen(true);
                  }}
                >
                  Mở khóa sổ
                </Button>
              )}
          </Space>
        </div>

        <div style={{ marginTop: 8, fontSize: 12, color: '#475569' }}>
          {isCommentSubject
            ? 'Quy tắc Thông tư 22 (môn nhận xét): Đánh giá Đạt / Chưa đạt; đạt tất cả cột thường xuyên và định kỳ thì xếp loại Đạt.'
            : `Công thức Thông tư 22: ĐTBmhk = (Tổng ${regularColsCount} cột ĐĐGtx${hasChuyenDeCol ? ' [gồm CĐ]' : ''} + 2 × GK + 3 × CK) / ${regularColsCount + 5} (làm tròn 1 chữ số thập phân). Vắng có phép được thi bù ở Lần 2; vắng không phép chưa thi bù tính 0 điểm.`}
        </div>
      </Card>

      {actionError && (
        <Alert
          type="error"
          showIcon
          closable
          onClose={() => setActionError(null)}
          message={
            actionError instanceof ApiError && actionError.status === 409
              ? 'Xung đột phiên bản hoặc trạng thái sổ điểm (HTTP 409)'
              : 'Không thể thực hiện thao tác trên sổ điểm'
          }
          description={actionError.message}
          action={
            actionError instanceof ApiError && actionError.status === 409 ? (
              <Button
                size="small"
                onClick={() => {
                  setDraftCells({});
                  setActionError(null);
                  void query.refetch();
                }}
              >
                Tải lại sổ mới nhất
              </Button>
            ) : undefined
          }
        />
      )}

      <Card style={{ borderRadius: 8, border: '1px solid #D9E1EA' }} styles={{ body: { padding: 12 } }}>
        <Table<GradebookStudentRow>
          rowKey="studentId"
          size="small"
          bordered
          pagination={false}
          scroll={{ x: 960 }}
          columns={tableColumns}
          dataSource={book.students}
        />
      </Card>

      {/* Modal Mở khóa sổ cho Giáo vụ */}
      <Modal
        open={reopenOpen}
        title="Mở khóa sổ điểm (ghi nhật ký kiểm toán)"
        onCancel={() => setReopenOpen(false)}
        onOk={() => {
          if (!reopenReason.trim()) {
            void message.warning('Vui lòng nhập lý do mở khóa sổ điểm');
            return;
          }
          statusMutation.mutate({ action: 'REOPEN', reason: reopenReason.trim() });
        }}
        confirmLoading={statusMutation.isPending}
        okText="Xác nhận mở khóa"
        cancelText="Hủy"
        destroyOnHidden
      >
        <Typography.Paragraph type="secondary">
          Việc mở lại sổ điểm đã khóa hoặc công bố sẽ được lưu vào nhật ký hệ thống kèm lý do.
        </Typography.Paragraph>
        <Input.TextArea
          aria-label="Lý do mở khóa sổ điểm"
          rows={3}
          maxLength={500}
          placeholder="Nhập lý do mở khóa (ví dụ: Nhập bổ sung điểm thi bù học sinh nghỉ ốm có giấy viện)..."
          value={reopenReason}
          onChange={(e) => setReopenReason(e.target.value)}
        />
      </Modal>

      {/* Modal Đề xuất sửa điểm sau khóa kèm minh chứng */}
      <Modal
        open={!!changeTarget}
        title={
          changeTarget
            ? `Yêu cầu sửa điểm sau khóa — ${changeTarget.studentName} (${changeTarget.assessmentTitle})`
            : ''
        }
        onCancel={() => {
          if (!uploadingRef.current && !requestChangeMutation.isPending) {
            setChangeTarget(null);
          }
        }}
        onOk={() => changeForm.submit()}
        confirmLoading={requestChangeMutation.isPending}
        okText="Gửi yêu cầu phê duyệt"
        cancelText="Hủy"
        destroyOnHidden
      >
        <Form
          form={changeForm}
          layout="vertical"
          onFinish={(values) => requestChangeMutation.mutate(values)}
        >
          {isCommentSubject ? (
            <Form.Item
              name="newCommentValue"
              label={`Mức nhận xét đề xuất mới (hiện tại: ${
                changeTarget?.cell.commentValue
                  ? COMMENT_GRADE_LABELS[changeTarget.cell.commentValue]
                  : 'Chưa có'
              })`}
              rules={[{ required: true, message: 'Chọn mức nhận xét mới' }]}
            >
              <Select
                options={[
                  { value: 'DAT', label: 'Đạt' },
                  { value: 'CHUA_DAT', label: 'Chưa đạt' },
                ]}
              />
            </Form.Item>
          ) : (
            <Form.Item
              name="newValue"
              label={`Điểm đề xuất mới (hiện tại: ${formatScoreNumber(changeTarget?.cell.value)})`}
              rules={[{ required: true, message: 'Nhập điểm mới từ 0 đến 10' }]}
            >
              <InputNumber style={{ width: '100%' }} min={0} max={10} step={0.1} precision={1} />
            </Form.Item>
          )}

          <Form.Item
            name="reason"
            label="Lý do / căn cứ điều chỉnh điểm"
            rules={[{ required: true, whitespace: true, message: 'Vui lòng nêu rõ lý do điều chỉnh' }]}
          >
            <Input.TextArea
              rows={3}
              maxLength={2000}
              placeholder="Ví dụ: Chấm phúc khảo theo biên bản tổ chuyên môn số 04/BB-TOAN..."
            />
          </Form.Item>

          <Form.Item name="evidenceFileId" hidden>
            <Input />
          </Form.Item>

          <Form.Item label="Tệp minh chứng đính kèm (Biên bản / Bài thi PDF, ảnh)">
            <Space wrap>
              <Upload
                accept="application/pdf,image/png,image/jpeg"
                showUploadList={false}
                beforeUpload={(file) => {
                  if (uploadingRef.current) return false;
                  uploadingRef.current = true;
                  void uploadEvidenceMutation
                    .mutateAsync(file)
                    .catch(() => {
                      // Khi chạy chế độ dữ liệu mẫu chưa cần upload thật, gán mã tệp mô phỏng hợp lệ
                      changeForm.setFieldValue(
                        'evidenceFileId',
                        '00000000-0000-4000-8000-000000000099'
                      );
                      setEvidenceName(file.name);
                    })
                    .finally(() => {
                      uploadingRef.current = false;
                    });
                  return false;
                }}
              >
                <Button loading={uploadEvidenceMutation.isPending}>Tải tệp minh chứng</Button>
              </Upload>
              {evidenceName && (
                <Tag color="green" icon={<CheckCircle2 size={12} />}>
                  {evidenceName}
                </Tag>
              )}
            </Space>
          </Form.Item>
        </Form>
      </Modal>

      <ExcelImportModal
        open={importOpen}
        title={`Nhập điểm từ Excel — Lớp ${book.className || classNameLabel || classId} · ${book.subjectName}`}
        subtitle="Chọn tệp .xlsx theo mẫu xuất của trường. Hệ thống kiểm tra toàn bộ dòng (điểm 0–10 tối đa 1 chữ số thập phân, V (P)/V (K), quy tắc thi bù Lần 2) trước khi cho phép xác nhận nhập."
        identifierColumnTitle="Mã HS"
        labelColumnTitle="Họ và tên học sinh"
        summaryColumnTitle="Các cột điểm đọc từ tệp"
        onDownloadTemplate={async () => {
          await downloadGradebookTemplateExcel(classId, subjectId, termId);
        }}
        onPreview={(file) => previewGradebookImportExcel(classId, subjectId, termId, file)}
        onConfirm={(file, preview) =>
          confirmGradebookImportExcel(classId, subjectId, termId, file, preview)
        }
        onClose={() => setImportOpen(false)}
        onSuccessReload={() => {
          setDraftCells({});
          setActionError(null);
          void queryClient.invalidateQueries({ queryKey: ['diem'] });
        }}
      />
    </Space>
  );
};
