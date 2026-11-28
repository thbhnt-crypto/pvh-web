import React, { useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Input,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { ArrowRight, Save } from 'lucide-react';
import { canScoreReExamSubject, type SummerReassessmentAccess } from './access';
import { retestApi } from './api';
import {
  COMMENT_GRADE_COLORS,
  TT22_ARTICLE_14_CITATION,
  formatDateTimeVi,
  formatEvaluationModeVi,
  formatSubjectValueVi,
  isSubjectEvaluated,
  isSubjectPassedAfterRetest,
  sanitizeRetestError,
  validateReExamNumericScore,
} from './labels';
import type {
  CommentGrade,
  RetestCaseDto,
  RetestScheduleRowDto,
  RetestSubjectDto,
} from './types';

export interface ReExamScoreEntryPanelProps {
  academicYearId: number;
  cases: RetestCaseDto[];
  schedules: RetestScheduleRowDto[];
  access: SummerReassessmentAccess;
  onSaved: () => void;
}

interface DraftRow {
  scoreText: string;
  commentResult: CommentGrade | null;
  notes: string;
}

interface ScoreRowItem {
  rowKey: string;
  caseItem: RetestCaseDto;
  subject: RetestSubjectDto;
}

export const ReExamScoreEntryPanel: React.FC<ReExamScoreEntryPanelProps> = ({
  academicYearId,
  cases,
  schedules,
  access,
  onSaved,
}) => {
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('ALL');
  const [drafts, setDrafts] = useState<Record<string, DraftRow>>({});
  const [validationError, setValidationError] = useState<string | null>(null);

  const allRows: ScoreRowItem[] = useMemo(() => {
    const out: ScoreRowItem[] = [];
    for (const c of cases) {
      for (const s of c.subjects) {
        out.push({
          rowKey: `${c.studentId}::${s.subjectId}`,
          caseItem: c,
          subject: s,
        });
      }
    }
    return out;
  }, [cases]);

  const subjectOptions = useMemo(() => {
    const map = new Map<string, { id: string; name: string; count: number }>();
    for (const row of allRows) {
      const prev = map.get(row.subject.subjectId);
      if (prev) {
        prev.count += 1;
      } else {
        map.set(row.subject.subjectId, {
          id: row.subject.subjectId,
          name: row.subject.subjectName,
          count: 1,
        });
      }
    }
    return Array.from(map.values());
  }, [allRows]);

  const displayedRows = useMemo(() => {
    if (selectedSubjectId === 'ALL') return allRows;
    return allRows.filter((r) => r.subject.subjectId === selectedSubjectId);
  }, [allRows, selectedSubjectId]);

  const getDraft = (row: ScoreRowItem): DraftRow => {
    const existing = drafts[row.rowKey];
    if (existing) return existing;
    return {
      scoreText:
        typeof row.subject.score === 'number' && Number.isFinite(row.subject.score)
          ? row.subject.score.toFixed(1)
          : '',
      commentResult: row.subject.commentResult,
      notes: row.subject.notes ?? '',
    };
  };

  const patchDraft = (row: ScoreRowItem, patch: Partial<DraftRow>) => {
    setValidationError(null);
    setDrafts((prev) => {
      const cur = prev[row.rowKey] ?? getDraft(row);
      return {
        ...prev,
        [row.rowKey]: { ...cur, ...patch },
      };
    });
  };

  const saveRowMutation = useMutation({
    mutationFn: async (row: ScoreRowItem) => {
      const d = getDraft(row);
      if (row.subject.evaluationMode === 'COMMENT') {
        if (!d.commentResult) {
          throw new Error(`Vui lòng chọn Đạt hoặc Chưa đạt cho học sinh ${row.caseItem.fullName}.`);
        }
        return retestApi.setSubjectResult(
          academicYearId,
          row.caseItem.studentId,
          row.subject.subjectId,
          {
            version: row.caseItem.version,
            score: null,
            commentResult: d.commentResult,
            notes: d.notes.trim() || null,
          }
        );
      }

      const raw = d.scoreText.trim().replace(',', '.');
      const parsed = raw ? Number(raw) : NaN;
      const err = validateReExamNumericScore(parsed);
      if (err) {
        throw new Error(`${row.caseItem.fullName} (${row.subject.subjectName}): ${err}`);
      }
      return retestApi.setSubjectResult(
        academicYearId,
        row.caseItem.studentId,
        row.subject.subjectId,
        {
          version: row.caseItem.version,
          score: Math.round(parsed * 10) / 10,
          commentResult: null,
          notes: d.notes.trim() || null,
        }
      );
    },
    onSuccess: (updated, row) => {
      setValidationError(null);
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[row.rowKey];
        return next;
      });
      void message.success(
        `Đã lưu kết quả kiểm tra lại môn ${row.subject.subjectName} của ${updated.fullName}.`
      );
      onSaved();
    },
    onError: (err) => {
      setValidationError(sanitizeRetestError(err, 'Không thể lưu điểm kiểm tra lại.'));
    },
  });

  if (!access.canListCases) {
    return (
      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        <Alert
          type="info"
          showIcon
          message="Phạm vi Giáo viên bộ môn — Lịch chấm kiểm tra lại theo phân công"
          description="Hiển thị các lượt dự kiểm tra lại thuộc môn và lớp bạn được phân công giảng dạy trong năm học."
        />
        <Card title={`Danh sách lượt dự kiểm tra lại theo phân công (${schedules.length})`}>
          <Table<RetestScheduleRowDto>
            rowKey={(r) => `${r.studentId}-${r.subjectId}`}
            size="small"
            bordered
            pagination={{ pageSize: 12, showSizeChanger: false }}
            scroll={{ x: 760 }}
            dataSource={schedules}
            columns={[
              { title: 'Mã HS', dataIndex: 'studentCode', width: 120, render: (v: string) => <code>{v}</code> },
              { title: 'Họ và tên', dataIndex: 'fullName', width: 200 },
              { title: 'Lớp', dataIndex: 'className', width: 95 },
              { title: 'Môn thi lại', dataIndex: 'subjectName', width: 160 },
              {
                title: 'Thời gian',
                dataIndex: 'startsAt',
                width: 170,
                render: (iso: string | null) => formatDateTimeVi(iso),
              },
              { title: 'Phòng thi', dataIndex: 'location', width: 140, render: (v: string | null) => v || '—' },
            ]}
            locale={{ emptyText: 'Không có học sinh nào phải kiểm tra lại ở các lớp bạn giảng dạy.' }}
          />
        </Card>
      </Space>
    );
  }

  const columns: ColumnsType<ScoreRowItem> = [
    {
      title: 'Học sinh & Lớp',
      key: 'student',
      width: 200,
      render: (_, { caseItem }) => (
        <div>
          <div style={{ fontWeight: 700, color: '#173B5B' }}>{caseItem.fullName}</div>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            <code>{caseItem.studentCode}</code> · Lớp <strong>{caseItem.className}</strong>
          </Typography.Text>
        </div>
      ),
    },
    {
      title: 'Môn & Hình thức',
      key: 'subject',
      width: 175,
      render: (_, { subject }) => (
        <div>
          <strong>{subject.subjectName}</strong>
          <div style={{ fontSize: 11.5, color: '#64748B' }}>
            {formatEvaluationModeVi(subject.evaluationMode)}
          </div>
          {subject.startsAt && (
            <div style={{ fontSize: 11, color: '#475569' }}>
              {formatDateTimeVi(subject.startsAt)} · {subject.location || '—'}
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Kết quả cũ → Mới',
      key: 'compare',
      width: 185,
      render: (_, { subject }) => {
        const oldText = formatSubjectValueVi(
          subject.evaluationMode,
          subject.originalScore,
          subject.originalComment
        );
        const evaluated = isSubjectEvaluated(subject);
        const newText = evaluated
          ? formatSubjectValueVi(subject.evaluationMode, subject.score, subject.commentResult)
          : null;
        return (
          <Space size={5} wrap>
            <Tag color="red" style={{ margin: 0 }}>
              {oldText}
            </Tag>
            <ArrowRight size={13} color="#64748B" />
            {newText ? (
              <Tag
                color={
                  subject.evaluationMode === 'COMMENT'
                    ? COMMENT_GRADE_COLORS[subject.commentResult ?? 'CHUA_DAT']
                    : isSubjectPassedAfterRetest(subject)
                      ? 'green'
                      : 'volcano'
                }
                style={{ margin: 0, fontWeight: 700 }}
              >
                {newText}
              </Tag>
            ) : (
              <Tag style={{ margin: 0 }}>Chưa chấm</Tag>
            )}
          </Space>
        );
      },
    },
    {
      title: 'Nhập điểm / nhận xét mới',
      key: 'input',
      width: 170,
      render: (_, row) => {
        const { caseItem, subject } = row;
        const trainingBlocked = caseItem.training.required && caseItem.training.result !== 'DAT';
        const editable =
          caseItem.status === 'PENDING' &&
          !trainingBlocked &&
          canScoreReExamSubject(access, subject.subjectId);
        const d = getDraft(row);

        if (trainingBlocked && caseItem.status === 'PENDING') {
          return (
            <Tag color="warning" style={{ whiteSpace: 'normal', margin: 0 }}>
              Chờ đạt rèn luyện hè trước khi nhập điểm
            </Tag>
          );
        }

        if (subject.evaluationMode === 'COMMENT') {
          return (
            <Select
              size="small"
              aria-label={`Mức nhận xét kiểm tra lại ${caseItem.studentCode} ${subject.subjectId}`}
              style={{ width: '100%' }}
              disabled={!editable}
              placeholder="Chọn Đạt / Chưa đạt"
              value={d.commentResult ?? undefined}
              onChange={(val: CommentGrade) => patchDraft(row, { commentResult: val })}
              options={[
                { value: 'DAT', label: 'Đạt' },
                { value: 'CHUA_DAT', label: 'Chưa đạt' },
              ]}
            />
          );
        }

        return (
          <Input
            size="small"
            aria-label={`Điểm kiểm tra lại ${caseItem.studentCode} ${subject.subjectId}`}
            placeholder="0.0 – 10.0"
            disabled={!editable}
            value={d.scoreText}
            onChange={(e) => patchDraft(row, { scoreText: e.target.value })}
          />
        );
      },
    },
    {
      title: 'Ghi chú chấm bài',
      key: 'notes',
      width: 190,
      render: (_, row) => {
        const editable =
          row.caseItem.status === 'PENDING' &&
          canScoreReExamSubject(access, row.subject.subjectId);
        const d = getDraft(row);
        return (
          <Input
            size="small"
            aria-label={`Ghi chú chấm ${row.caseItem.studentCode} ${row.subject.subjectId}`}
            disabled={!editable}
            placeholder="Nhận xét / số phách..."
            value={d.notes}
            onChange={(e) => patchDraft(row, { notes: e.target.value })}
          />
        );
      },
    },
    {
      title: 'Thao tác',
      key: 'action',
      width: 120,
      align: 'center',
      render: (_, row) => {
        const trainingBlocked =
          row.caseItem.training.required && row.caseItem.training.result !== 'DAT';
        const editable =
          row.caseItem.status === 'PENDING' &&
          !trainingBlocked &&
          canScoreReExamSubject(access, row.subject.subjectId);
        if (row.caseItem.status === 'FINALIZED') {
          return <Tag color="success">Đã chốt</Tag>;
        }
        return (
          <Button
            type="primary"
            size="small"
            icon={<Save size={13} />}
            disabled={!editable}
            loading={saveRowMutation.isPending}
            onClick={() => saveRowMutation.mutate(row)}
          >
            Lưu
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
        message="Quy tắc nhập điểm kiểm tra lại & thay thế kết quả môn học (Điều 14 Thông tư 22/2021/TT-BGDĐT, sửa đổi bởi Thông tư 89/2026/TT-BGDĐT, hiệu lực 01/12/2026)"
        description={TT22_ARTICLE_14_CITATION}
      />

      {validationError && (
        <Alert
          type="error"
          showIcon
          closable
          onClose={() => setValidationError(null)}
          message="Không thể lưu kết quả kiểm tra lại"
          description={validationError}
        />
      )}

      <Card
        title={
          <Space wrap>
            <span style={{ fontWeight: 700, color: '#173B5B' }}>
              Bảng kết quả kiểm tra lại các môn học ({displayedRows.length} bài thi)
            </span>
            <Select
              aria-label="Chọn môn nhập điểm kiểm tra lại"
              style={{ width: 240, maxWidth: '100%' }}
              value={selectedSubjectId}
              onChange={setSelectedSubjectId}
              options={[
                { value: 'ALL', label: `Tất cả môn (${allRows.length})` },
                ...subjectOptions.map((o) => ({
                  value: o.id,
                  label: `${o.name} (${o.count})`,
                })),
              ]}
            />
          </Space>
        }
      >
        <Table<ScoreRowItem>
          rowKey="rowKey"
          size="small"
          bordered
          pagination={{ pageSize: 12, showSizeChanger: false }}
          scroll={{ x: 960 }}
          dataSource={displayedRows}
          columns={columns}
          locale={{
            emptyText: 'Không có bài kiểm tra lại môn học nào trong năm học đã chọn.',
          }}
        />
      </Card>
    </Space>
  );
};
