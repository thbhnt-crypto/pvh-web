import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App as AntdApp,
  Button,
  Card,
  InputNumber,
  Modal,
  Segmented,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { CheckCircle2, FileUp, RefreshCw, RotateCcw, Save } from 'lucide-react';
import { academicApi } from '@/api/academic';
import { ExcelImportModal } from '@/features/diem/ExcelImportModal';
import { examSessionApi } from './api';
import {
  EXAM_ABSENCE_COLORS,
  EXAM_ABSENCE_LABELS,
  EXAM_ABSENCE_SHORT_LABELS,
  EXAM_COMMENT_GRADE_LABELS,
  EXAM_EVALUATION_MODE_LABELS,
  formatFriendlyExamError,
  getClassTagColor,
  getExamTypeGradebookColumnLabel,
  getSubjectVietnameseName,
} from './labels';
import type {
  ExamAbsenceType,
  ExamCommentGrade,
  ExamScoreDifferenceDto,
  ExamScoreEntryRowDto,
  ExamScoreSheetQuery,
  ExamSessionDto,
} from './types';

export interface ExamScoreToGradebookPanelProps {
  exam: ExamSessionDto;
  canEnterScores: boolean;
}

type FilterMode = 'ROOM' | 'CLASS';

interface DraftExamScoreRow {
  score: number | null;
  commentValue: ExamCommentGrade | null;
  absenceType: ExamAbsenceType;
}

export const ExamScoreToGradebookPanel: React.FC<ExamScoreToGradebookPanelProps> = ({
  exam,
  canEnterScores,
}) => {
  const { message } = AntdApp.useApp();
  const queryClient = useQueryClient();

  const [filterMode, setFilterMode] = useState<FilterMode>('ROOM');
  const [selectedSlotId, setSelectedSlotId] = useState<number | undefined>(undefined);
  const [selectedRoomId, setSelectedRoomId] = useState<number | undefined>(undefined);
  const [selectedClassId, setSelectedClassId] = useState<number | undefined>(undefined);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | undefined>(undefined);

  const [drafts, setDrafts] = useState<Record<number, DraftExamScoreRow>>({});
  const [actionError, setActionError] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [pendingDifferences, setPendingDifferences] = useState<ExamScoreDifferenceDto[] | null>(
    null
  );

  const slotsQuery = useQuery({
    queryKey: ['ky-thi', 'slots', exam.id],
    queryFn: () => examSessionApi.listSlots(exam.id),
  });

  const roomsQuery = useQuery({
    queryKey: ['ky-thi', 'rooms', exam.id, 'score-filter'],
    queryFn: () => examSessionApi.listRooms(exam.id),
  });

  const classesQuery = useQuery({
    queryKey: ['academic', 'classes', 'exam-score-filter', exam.academicYearId],
    queryFn: () =>
      academicApi.classes({
        academicYearId: exam.academicYearId || undefined,
        size: 100,
      }),
    enabled: filterMode === 'CLASS',
    retry: false,
  });

  const slots = slotsQuery.data ?? [];
  const rooms = roomsQuery.data ?? [];
  const classes = classesQuery.data?.items ?? [];

  const activeSlot = slots.find((s) => s.id === selectedSlotId) ?? slots[0];
  const matchingRooms = activeSlot
    ? rooms.filter((r) => r.gradeLevel === activeSlot.gradeLevel)
    : rooms;
  const activeRoom =
    matchingRooms.find((r) => r.roomId === selectedRoomId) ??
    matchingRooms[0] ??
    rooms[0];

  const activeClass = classes.find((c) => c.id === selectedClassId) ?? classes[0];
  const uniqueSubjects = Array.from(
    new Map(
      slots.map((s) => [s.subjectId, getSubjectVietnameseName(s.subjectId, s.subjectName)])
    ).entries()
  ).map(([value, label]) => ({ value, label }));

  const effectiveSubjectId =
    filterMode === 'ROOM'
      ? activeSlot?.subjectId ?? selectedSubjectId ?? uniqueSubjects[0]?.value ?? 'TOAN'
      : selectedSubjectId ?? activeSlot?.subjectId ?? uniqueSubjects[0]?.value ?? 'TOAN';

  const sheetQueryParams: ExamScoreSheetQuery =
    filterMode === 'ROOM'
      ? {
          slotId: activeSlot?.id,
          examRoomId: activeRoom?.roomId,
          subjectId: effectiveSubjectId,
        }
      : {
          classId: activeClass?.id,
          subjectId: effectiveSubjectId,
        };

  const canQuerySheet =
    filterMode === 'ROOM'
      ? Boolean(activeRoom?.roomId || activeSlot?.id)
      : Boolean(activeClass?.id && effectiveSubjectId);

  const scoreSheetQuery = useQuery({
    queryKey: [
      'ky-thi',
      'scores',
      exam.id,
      filterMode,
      sheetQueryParams.slotId,
      sheetQueryParams.examRoomId,
      sheetQueryParams.classId,
      sheetQueryParams.subjectId,
    ],
    queryFn: () => examSessionApi.getScoreSheet(exam.id, sheetQueryParams),
    enabled: canQuerySheet,
  });

  const sheet = scoreSheetQuery.data;
  const isCommentMode = sheet?.evaluationMode === 'COMMENT';
  const editable = canEnterScores && !sheet?.locked && exam.status !== 'LOCKED';

  const getEffectiveRow = (row: ExamScoreEntryRowDto): DraftExamScoreRow => {
    const d = drafts[row.studentId];
    if (d) return d;
    return {
      score: row.score,
      commentValue: row.commentValue ?? null,
      absenceType: row.absenceType ?? 'NONE',
    };
  };

  const updateRowDraft = (
    row: ExamScoreEntryRowDto,
    patch: Partial<DraftExamScoreRow>
  ) => {
    const cur = getEffectiveRow(row);
    const nextAbsence = patch.absenceType ?? cur.absenceType;
    const nextScore =
      nextAbsence !== 'NONE'
        ? null
        : patch.score !== undefined
          ? patch.score !== null
            ? Math.round(patch.score * 10) / 10
            : null
          : cur.score;
    const nextComment =
      nextAbsence !== 'NONE'
        ? null
        : patch.commentValue !== undefined
          ? patch.commentValue
          : cur.commentValue;

    setDrafts((prev) => ({
      ...prev,
      [row.studentId]: {
        score: nextScore,
        commentValue: nextComment,
        absenceType: nextAbsence,
      },
    }));
  };

  const syncMutation = useMutation({
    mutationFn: (opts?: { overwrite?: boolean }) => {
      if (!sheet) throw new Error('Chưa tải được bảng điểm phòng thi');
      const dirtyIds = Object.keys(drafts).map(Number);
      const targetRows =
        dirtyIds.length > 0
          ? sheet.rows.filter((r) => dirtyIds.includes(r.studentId))
          : sheet.rows;

      return examSessionApi.syncScoresToGradebook(exam.id, {
        slotId: sheetQueryParams.slotId ?? sheet.slotId ?? null,
        examRoomId: sheetQueryParams.examRoomId ?? sheet.examRoomId ?? null,
        classId: sheetQueryParams.classId ?? sheet.classId ?? null,
        subjectId: sheet.subjectId || effectiveSubjectId,
        overwrite: opts?.overwrite ?? false,
        items: targetRows.map((r) => {
          const eff = getEffectiveRow(r);
          return {
            candidateId: r.candidateId,
            studentId: r.studentId,
            classId: r.classId,
            score: isCommentMode || eff.absenceType !== 'NONE' ? null : eff.score,
            commentValue: isCommentMode && eff.absenceType === 'NONE' ? eff.commentValue : null,
            absenceType: eff.absenceType,
            absenceReason:
              eff.absenceType === 'EXCUSED'
                ? 'Vắng thi có phép — chuyển danh sách thi bù'
                : eff.absenceType === 'UNEXCUSED'
                  ? 'Vắng thi không phép'
                  : null,
          };
        }),
      });
    },
    onSuccess: (res) => {
      if (res.requiresConfirmation) {
        setPendingDifferences(res.differences ?? []);
        return;
      }
      setPendingDifferences(null);
      setActionError(null);
      setDrafts({});
      void queryClient.invalidateQueries({ queryKey: ['diem'] });
      void queryClient.invalidateQueries({ queryKey: ['ky-thi', 'scores', exam.id] });
      const colLabel = getExamTypeGradebookColumnLabel(exam.examType);
      void message.success(
        `Đã lưu và đồng bộ ${res.syncedCount} kết quả vào Sổ điểm (${colLabel})${
          res.makeupMarkedCount > 0
            ? `, ghi nhận ${res.makeupMarkedCount} học sinh đủ điều kiện thi bù`
            : ''
        }.`
      );
    },
    onError: (err) => setActionError(formatFriendlyExamError(err)),
  });

  const dirtyCount = Object.keys(drafts).length;
  const targetColumnLabel = getExamTypeGradebookColumnLabel(exam.examType);

  const columns: ColumnsType<ExamScoreEntryRowDto> = [
    {
      title: 'STT',
      key: 'stt',
      width: 56,
      align: 'center',
      render: (_, __, idx) => idx + 1,
    },
    {
      title: 'Số báo danh',
      dataIndex: 'sbd',
      key: 'sbd',
      width: 120,
      render: (sbd: string) => (
        <code style={{ fontWeight: 700, color: '#1D4ED8' }}>{sbd}</code>
      ),
    },
    {
      title: 'Mã HS',
      dataIndex: 'studentCode',
      key: 'studentCode',
      width: 120,
      render: (code: string) => <code>{code}</code>,
    },
    {
      title: 'Họ và tên thí sinh',
      dataIndex: 'studentName',
      key: 'studentName',
      width: 195,
      render: (name: string) => <strong>{name}</strong>,
    },
    {
      title: 'Lớp',
      dataIndex: 'className',
      key: 'className',
      width: 95,
      render: (cls: string) => <Tag color={getClassTagColor(cls)}>Lớp {cls}</Tag>,
    },
    {
      title: isCommentMode ? 'Mức đánh giá' : `Điểm bài thi (${targetColumnLabel})`,
      key: 'scoreInput',
      width: 175,
      render: (_, row) => {
        const eff = getEffectiveRow(row);
        if (eff.absenceType !== 'NONE') {
          return (
            <Tag color={EXAM_ABSENCE_COLORS[eff.absenceType]}>
              {EXAM_ABSENCE_SHORT_LABELS[eff.absenceType]}
            </Tag>
          );
        }
        if (!editable) {
          if (isCommentMode) {
            return eff.commentValue ? EXAM_COMMENT_GRADE_LABELS[eff.commentValue] : '—';
          }
          return eff.score !== null ? <strong>{eff.score.toFixed(1).replace('.', ',')}</strong> : '—';
        }
        if (isCommentMode) {
          return (
            <Select<ExamCommentGrade>
              size="small"
              allowClear
              placeholder="Chọn mức"
              aria-label={`Đánh giá bài thi ${row.studentCode}`}
              style={{ width: 130 }}
              value={eff.commentValue ?? undefined}
              onChange={(val) =>
                updateRowDraft(row, { commentValue: val ?? null, absenceType: 'NONE' })
              }
              options={[
                { value: 'DAT', label: 'Đạt' },
                { value: 'CHUA_DAT', label: 'Chưa đạt' },
              ]}
            />
          );
        }
        return (
          <InputNumber
            size="small"
            min={0}
            max={10}
            step={0.1}
            precision={1}
            aria-label={`Điểm thi ${row.studentCode}`}
            style={{ width: 105 }}
            value={eff.score}
            onChange={(val) =>
              updateRowDraft(row, {
                score: typeof val === 'number' ? val : null,
                absenceType: 'NONE',
              })
            }
          />
        );
      },
    },
    {
      title: 'Trạng thái dự thi',
      key: 'absenceType',
      width: 245,
      render: (_, row) => {
        const eff = getEffectiveRow(row);
        if (!editable) {
          return (
            <Tag color={EXAM_ABSENCE_COLORS[eff.absenceType]}>
              {EXAM_ABSENCE_LABELS[eff.absenceType]}
            </Tag>
          );
        }
        return (
          <Select<ExamAbsenceType>
            size="small"
            aria-label={`Trạng thái dự thi ${row.studentCode}`}
            style={{ width: '100%' }}
            value={eff.absenceType}
            onChange={(nextAbs) => updateRowDraft(row, { absenceType: nextAbs })}
            options={[
              { value: 'NONE', label: EXAM_ABSENCE_LABELS.NONE },
              { value: 'EXCUSED', label: EXAM_ABSENCE_LABELS.EXCUSED },
              { value: 'UNEXCUSED', label: EXAM_ABSENCE_LABELS.UNEXCUSED },
            ]}
          />
        );
      },
    },
    {
      title: 'Đồng bộ Sổ điểm',
      key: 'syncStatus',
      width: 170,
      render: (_, row) => {
        const eff = getEffectiveRow(row);
        const isDirty = Boolean(drafts[row.studentId]);
        if (isDirty) {
          return <Tag color="processing">Chờ lưu đồng bộ</Tag>;
        }
        if (eff.absenceType === 'EXCUSED' || row.makeupEligible) {
          return <Tag color="warning">Mở ô thi bù Lần 2</Tag>;
        }
        if (row.syncedToGradebook) {
          return (
            <Tag color="success" icon={<CheckCircle2 size={12} style={{ marginRight: 4 }} />}>
              Đã vào Sổ điểm
            </Tag>
          );
        }
        return <Tag color="default">Chưa đồng bộ</Tag>;
      },
    },
  ];

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%', minWidth: 0 }}>
      {actionError && (
        <Alert
          type="error"
          showIcon
          closable
          onClose={() => setActionError(null)}
          message="Không thể đồng bộ điểm thi về Sổ điểm"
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
          <Space wrap>
            <Segmented<FilterMode>
              value={filterMode}
              onChange={(val) => {
                setFilterMode(val);
                setDrafts({});
              }}
              options={[
                { value: 'ROOM', label: 'Nhập theo Phòng thi' },
                { value: 'CLASS', label: 'Nhập theo Lớp – Môn' },
              ]}
            />

            {filterMode === 'ROOM' ? (
              <>
                <Select<number>
                  aria-label="Chọn ca môn nhập điểm"
                  style={{ minWidth: 210 }}
                  value={activeSlot?.id}
                  onChange={(val) => {
                    setSelectedSlotId(val);
                    setDrafts({});
                  }}
                  options={slots.map((s) => ({
                    value: s.id,
                    label: `Khối ${s.gradeLevel} — ${getSubjectVietnameseName(s.subjectId, s.subjectName)}`,
                  }))}
                  placeholder="Chọn ca thi"
                />
                <Select<number>
                  aria-label="Chọn phòng nhập điểm"
                  style={{ minWidth: 185 }}
                  value={activeRoom?.roomId}
                  onChange={(val) => {
                    setSelectedRoomId(val);
                    setDrafts({});
                  }}
                  options={matchingRooms.map((r) => ({
                    value: r.roomId,
                    label: `Phòng ${r.roomName} (${r.studentCount} HS)`,
                  }))}
                  placeholder="Chọn phòng thi"
                />
              </>
            ) : (
              <>
                <Select<number>
                  aria-label="Chọn lớp nhập điểm thi"
                  style={{ minWidth: 155 }}
                  value={activeClass?.id}
                  onChange={(val) => {
                    setSelectedClassId(val);
                    setDrafts({});
                  }}
                  options={classes.map((c) => ({
                    value: c.id,
                    label: `Lớp ${c.name}`,
                  }))}
                  placeholder="Chọn lớp học"
                />
                <Select<string>
                  aria-label="Chọn môn nhập điểm thi"
                  style={{ minWidth: 175 }}
                  value={effectiveSubjectId}
                  onChange={(val) => {
                    setSelectedSubjectId(val);
                    setDrafts({});
                  }}
                  options={
                    uniqueSubjects.length > 0
                      ? uniqueSubjects
                      : [{ value: 'TOAN', label: 'Toán' }]
                  }
                />
              </>
            )}
          </Space>

          <Space wrap>
            <Tag color="blue">Cột đích: {targetColumnLabel}</Tag>
            {sheet && <Tag color="geekblue">{EXAM_EVALUATION_MODE_LABELS[sheet.evaluationMode]}</Tag>}

            {editable && (
              <>
                <Button
                  icon={<FileUp size={14} />}
                  onClick={() => {
                    setActionError(null);
                    setImportOpen(true);
                  }}
                >
                  Nhập điểm từ Excel
                </Button>

                {dirtyCount > 0 && (
                  <Button
                    icon={<RotateCcw size={14} />}
                    onClick={() => setDrafts({})}
                    disabled={syncMutation.isPending}
                  >
                    Hoàn tác ({dirtyCount})
                  </Button>
                )}

                <Button
                  type="primary"
                  icon={<Save size={15} />}
                  loading={syncMutation.isPending}
                  disabled={!sheet || sheet.rows.length === 0}
                  onClick={() => syncMutation.mutate({ overwrite: false })}
                >
                  Lưu & Đồng bộ về Sổ điểm ({targetColumnLabel})
                </Button>
              </>
            )}
          </Space>
        </div>
      </Card>

      {scoreSheetQuery.isPending ? (
        <Card loading title="Đang tải danh sách nhập điểm bài thi..." />
      ) : scoreSheetQuery.error ? (
        <Alert
          type="error"
          showIcon
          message="Không thể tải danh sách điểm thi"
          description={formatFriendlyExamError(scoreSheetQuery.error)}
          action={
            <Button
              size="small"
              type="primary"
              icon={<RefreshCw size={13} />}
              onClick={() => void scoreSheetQuery.refetch()}
            >
              Thử tải lại
            </Button>
          }
        />
      ) : !sheet || sheet.rows.length === 0 ? (
        <Card>
          <Alert
            type="info"
            showIcon
            message="Chưa có danh sách thí sinh trong phạm vi đã chọn"
            description="Vui lòng hoàn tất xếp phòng thi hoặc chọn đúng phòng thi / lớp học có thí sinh dự thi."
          />
        </Card>
      ) : (
        <Card
          size="small"
          style={{ borderRadius: 8, width: '100%', minWidth: 0 }}
          title={
            <Space wrap>
              <span>
                Bảng ghi điểm thi — Môn{' '}
                <strong>{getSubjectVietnameseName(sheet.subjectId, sheet.subjectName)}</strong>
                {sheet.roomName ? ` · Phòng ${sheet.roomName}` : ''}
                {sheet.className ? ` · Lớp ${sheet.className}` : ''}
              </span>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                (Thí sinh vắng có phép sẽ tự động mở ô Thi bù Lần 2 trên Sổ điểm Thông tư 22)
              </Typography.Text>
            </Space>
          }
        >
          <div style={{ width: '100%', minWidth: 0, overflowX: 'auto' }}>
            <Table<ExamScoreEntryRowDto>
              rowKey="studentId"
              size="small"
              bordered
              columns={columns}
              dataSource={sheet.rows}
              scroll={{ x: 860 }}
              pagination={false}
            />
          </div>
        </Card>
      )}

      <Modal
        open={pendingDifferences !== null}
        title={`Xác nhận ghi đè điểm đã có trên Sổ điểm (${targetColumnLabel})`}
        width="min(680px, 96vw)"
        okText="Xác nhận ghi đè vào Sổ điểm"
        cancelText="Hủy bỏ"
        confirmLoading={syncMutation.isPending}
        onCancel={() => setPendingDifferences(null)}
        onOk={() => syncMutation.mutate({ overwrite: true })}
        destroyOnHidden
      >
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <Alert
            type="warning"
            showIcon
            message="Phát hiện cột điểm trên Sổ điểm hiện đã có giá trị khác"
            description="Vui lòng kiểm tra danh sách khác biệt dưới đây trước khi xác nhận ghi đè điểm mới vào Sổ điểm chính thức."
          />
          {pendingDifferences && pendingDifferences.length > 0 && (
            <Table<ExamScoreDifferenceDto>
              rowKey={(r) => `${r.studentId}-${r.studentCode}`}
              size="small"
              bordered
              pagination={false}
              scroll={{ x: 480 }}
              dataSource={pendingDifferences}
              columns={[
                { title: 'Mã HS', dataIndex: 'studentCode', key: 'studentCode', width: 110 },
                { title: 'Họ và tên', dataIndex: 'studentName', key: 'studentName' },
                {
                  title: 'Điểm đang có trên Sổ',
                  dataIndex: 'existingValue',
                  key: 'existingValue',
                  width: 150,
                },
                {
                  title: 'Điểm thi mới',
                  dataIndex: 'newValue',
                  key: 'newValue',
                  width: 130,
                  render: (val: string) => <strong style={{ color: '#0B57D0' }}>{val}</strong>,
                },
              ]}
            />
          )}
        </Space>
      </Modal>

      <ExcelImportModal
        open={importOpen}
        title={`Nhập điểm thi từ Excel — ${targetColumnLabel}`}
        subtitle="Tải tệp mẫu theo phòng/lớp, điền điểm thang 10 (làm tròn 1 chữ số thập phân) và kiểm tra trước khi đồng bộ vào Sổ điểm."
        identifierColumnTitle="Số báo danh / Mã HS"
        labelColumnTitle="Họ và tên thí sinh"
        summaryColumnTitle="Điểm & Trạng thái dự kiến"
        onDownloadTemplate={async () => {
          await examSessionApi.downloadScoreTemplateExcel(exam.id, sheetQueryParams);
        }}
        onPreview={(file) =>
          examSessionApi.previewScoreImportExcel(exam.id, sheetQueryParams, file)
        }
        onConfirm={(file, preview) =>
          examSessionApi.confirmScoreImportExcel(exam.id, sheetQueryParams, file, preview)
        }
        onClose={() => setImportOpen(false)}
        onSuccessReload={() => {
          setDrafts({});
          void queryClient.invalidateQueries({ queryKey: ['ky-thi', 'scores', exam.id] });
          void queryClient.invalidateQueries({ queryKey: ['diem'] });
        }}
      />
    </Space>
  );
};
