import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Card, Descriptions, Select, Space, Table, Tag, Typography, message } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { FileSpreadsheet, FileText } from 'lucide-react';
import { useAuth } from '@/context/useAuth';
import { academicApi } from '@/api/academic';
import { diemApi } from './api';
import { exportStudentReportCardPdf } from './excelTransfer';
import {
  COMMENT_GRADE_COLORS,
  COMMENT_GRADE_LABELS,
  PROMOTION_STATUS_COLORS,
  STUDENT_TITLE_COLORS,
  TT22_LEVEL_COLORS,
  formatCommentGrade,
  formatPromotionStatus,
  formatScoreNumber,
  formatStudentTitle,
  formatTt22Level,
  getScoreColor,
} from './tt22Utils';
import type { CommentGrade, TranscriptSubjectRow, TranscriptSubjectTerm } from './types';

export interface MyPublishedGradesPanelProps {
  academicYearId?: number;
}

function renderComponentValue(
  val: number | CommentGrade | null | undefined,
  isComment: boolean
): React.ReactNode {
  if (val == null) return '—';
  if (isComment || val === 'DAT' || val === 'CHUA_DAT') {
    return (
      <Tag color={COMMENT_GRADE_COLORS[val as CommentGrade]} style={{ margin: 0 }}>
        {formatCommentGrade(val as CommentGrade)}
      </Tag>
    );
  }
  return formatScoreNumber(val as number);
}

function renderTermResultBadge(
  term: TranscriptSubjectTerm | undefined,
  isComment: boolean
): React.ReactNode {
  if (!term || !term.published) {
    return <Typography.Text type="secondary">Chưa công bố</Typography.Text>;
  }
  if (isComment) {
    return term.commentValue ? (
      <Tag color={COMMENT_GRADE_COLORS[term.commentValue]} style={{ margin: 0 }}>
        {COMMENT_GRADE_LABELS[term.commentValue]}
      </Tag>
    ) : (
      '—'
    );
  }
  return typeof term.average === 'number' ? (
    <Tag color={getScoreColor(term.average)} style={{ margin: 0, fontWeight: 600 }}>
      {formatScoreNumber(term.average)}
    </Tag>
  ) : (
    '—'
  );
}

export const MyPublishedGradesPanel: React.FC<MyPublishedGradesPanelProps> = ({
  academicYearId,
}) => {
  const { user, hasRole } = useAuth();
  const isGuardian = hasRole('guardian');

  const studentsQuery = useQuery({
    queryKey: ['academic', 'my-grade-students', user?.id],
    queryFn: () => academicApi.students({ size: 50 }),
    retry: false,
  });

  const studentOptions = (studentsQuery.data?.items ?? []).map((s) => ({
    value: s.id,
    label: `${s.studentCode} — ${s.fullName}`,
  }));

  const [selectedStudentId, setSelectedStudentId] = useState<number | undefined>(undefined);
  const effectiveStudentId = selectedStudentId ?? studentOptions[0]?.value;

  const [selectedTermNum, setSelectedTermNum] = useState<1 | 2>(1);
  const [exportingPdf, setExportingPdf] = useState(false);

  const resultsQuery = useQuery({
    queryKey: ['diem', 'student-results', effectiveStudentId, academicYearId, user?.id],
    queryFn: () => diemApi.getStudentResults(effectiveStudentId!, academicYearId, user),
    enabled: !!effectiveStudentId,
    retry: false,
  });

  const yearData = resultsQuery.data?.data;
  const visibleSubjects = (yearData?.subjects ?? []).filter((row) => row.subjectId !== 'CHUYEN_DE');
  const activeTermSummary = yearData?.terms.find((t) => t.termNumber === selectedTermNum);
  const maxTxCols = Math.max(
    4,
    ...visibleSubjects.map((row) => {
      const term = row.terms.find((t) => t.termNumber === selectedTermNum);
      return term?.txScores?.length ?? 0;
    })
  );
  const hasSeparateCdCol = visibleSubjects.some((row) => {
    const term = row.terms.find((t) => t.termNumber === selectedTermNum);
    return term?.chuyenDeScore !== undefined;
  });

  const columns: ColumnsType<TranscriptSubjectRow> = [
    {
      title: 'Môn học / Hoạt động giáo dục',
      dataIndex: 'subjectName',
      key: 'subjectName',
      width: 210,
      render: (name: string, row) => (
        <Space>
          <strong>{name}</strong>
          {row.evaluationMode === 'COMMENT' && <Tag>Nhận xét</Tag>}
        </Space>
      ),
    },
    ...Array.from({ length: maxTxCols }, (_, txIdx) => ({
      title: txIdx >= 4 ? 'CĐ' : `TX${txIdx + 1}`,
      key: `tx-${txIdx}`,
      width: 72,
      align: 'center' as const,
      render: (_: unknown, row: TranscriptSubjectRow) => {
        const term = row.terms.find((t) => t.termNumber === selectedTermNum);
        if (!term || (!term.published && !(term.txScores && term.txScores.length > 0))) return '—';
        return renderComponentValue(term.txScores?.[txIdx], row.evaluationMode === 'COMMENT');
      },
    })),
    ...(hasSeparateCdCol
      ? [
          {
            title: 'CĐ',
            key: 'tx-cd',
            width: 72,
            align: 'center' as const,
            render: (_: unknown, row: TranscriptSubjectRow) => {
              const term = row.terms.find((t) => t.termNumber === selectedTermNum);
              if (!term || (!term.published && term.chuyenDeScore == null)) return '—';
              return renderComponentValue(term.chuyenDeScore, row.evaluationMode === 'COMMENT');
            },
          },
        ]
      : []),
    {
      title: 'GK',
      key: 'gk',
      width: 78,
      align: 'center',
      render: (_, row) => {
        const term = row.terms.find((t) => t.termNumber === selectedTermNum);
        if (!term || (!term.published && term.gkScore == null)) return '—';
        return renderComponentValue(term.gkScore, row.evaluationMode === 'COMMENT');
      },
    },
    {
      title: 'CK',
      key: 'ck',
      width: 78,
      align: 'center',
      render: (_, row) => {
        const term = row.terms.find((t) => t.termNumber === selectedTermNum);
        if (!term || (!term.published && term.ckScore == null)) return '—';
        return renderComponentValue(term.ckScore, row.evaluationMode === 'COMMENT');
      },
    },
    {
      title: 'ĐTB HK I',
      key: 'hk1',
      width: 105,
      align: 'center',
      render: (_, row) =>
        renderTermResultBadge(
          row.terms.find((t) => t.termNumber === 1),
          row.evaluationMode === 'COMMENT'
        ),
    },
    {
      title: 'ĐTB HK II',
      key: 'hk2',
      width: 105,
      align: 'center',
      render: (_, row) =>
        renderTermResultBadge(
          row.terms.find((t) => t.termNumber === 2),
          row.evaluationMode === 'COMMENT'
        ),
    },
    {
      title: 'Cả năm',
      key: 'year',
      width: 105,
      align: 'center',
      render: (_, row) => {
        if (!row.year.complete) return '—';
        if (row.evaluationMode === 'COMMENT') {
          return row.year.commentValue ? (
            <Tag color={COMMENT_GRADE_COLORS[row.year.commentValue]} style={{ margin: 0 }}>
              {COMMENT_GRADE_LABELS[row.year.commentValue]}
            </Tag>
          ) : (
            '—'
          );
        }
        return typeof row.year.average === 'number' ? (
          <Tag color={getScoreColor(row.year.average)} style={{ margin: 0, fontWeight: 700 }}>
            {formatScoreNumber(row.year.average)}
          </Tag>
        ) : (
          '—'
        );
      },
    },
  ];

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%', minWidth: 0 }}>
      <Card style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
            marginBottom: 16,
          }}
        >
          <Space wrap>
            {(isGuardian || studentOptions.length > 1) && (
              <Select
                aria-label="Chọn học sinh xem kết quả"
                style={{ width: 260 }}
                value={effectiveStudentId}
                onChange={setSelectedStudentId}
                options={studentOptions}
              />
            )}
            <Select<1 | 2>
              aria-label="Chọn học kỳ xem điểm thành phần"
              style={{ width: 200 }}
              value={selectedTermNum}
              onChange={setSelectedTermNum}
              options={[
                { value: 1, label: 'Điểm thành phần Học kỳ I' },
                { value: 2, label: 'Điểm thành phần Học kỳ II' },
              ]}
            />
          </Space>

          {effectiveStudentId && (
            <Space wrap>
              <Button
                type="primary"
                icon={<FileText size={15} />}
                loading={exportingPdf}
                onClick={async () => {
                  if (exportingPdf) return;
                  setExportingPdf(true);
                  try {
                    const { filename } = await exportStudentReportCardPdf(
                      effectiveStudentId,
                      activeTermSummary?.termId
                    );
                    void message.success(`Đã tải phiếu báo điểm: ${filename}`);
                  } catch (err) {
                    void message.error(
                      err instanceof Error ? err.message : 'Không thể xuất phiếu báo điểm PDF.'
                    );
                  } finally {
                    setExportingPdf(false);
                  }
                }}
              >
                Xuất phiếu điểm HK{selectedTermNum} (PDF)
              </Button>
              <Link to={`/portal/hoc-ba/${effectiveStudentId}`}>
                <Button type="primary" ghost icon={<FileSpreadsheet size={15} />}>
                  Mở Học bạ 3 năm & In PDF
                </Button>
              </Link>
            </Space>
          )}
        </div>

        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="Quy định hiển thị kết quả cho Học sinh & Phụ huynh (DT-09)"
          description="Hệ thống chỉ hiển thị các cột điểm và kết quả môn học đã được nhà trường công bố chính thức. Với kỳ kiểm tra có thi bù (Lần 2), cột GK/CK tự động hiển thị điểm hợp lệ theo Thông tư 22."
        />

        {studentsQuery.error && (
          <Alert
            type="error"
            showIcon
            style={{ marginBottom: 16 }}
            message={
              studentsQuery.error instanceof Error
                ? studentsQuery.error.message
                : 'Không thể tải danh sách học sinh liên kết.'
            }
            action={
              <Button size="small" onClick={() => void studentsQuery.refetch()}>
                Thử lại
              </Button>
            }
          />
        )}

        {studentsQuery.isSuccess && !effectiveStudentId && (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 16 }}
            message="Chưa có hồ sơ học sinh được xác minh liên kết với tài khoản hiện tại."
          />
        )}

        {resultsQuery.error && (
          <Alert
            type="error"
            showIcon
            style={{ marginBottom: 16 }}
            message={
              resultsQuery.error instanceof Error
                ? resultsQuery.error.message
                : 'Không thể tải kết quả học tập.'
            }
            action={
              <Button size="small" onClick={() => void resultsQuery.refetch()}>
                Thử lại
              </Button>
            }
          />
        )}

        <Table<TranscriptSubjectRow>
          rowKey="subjectId"
          size="small"
          bordered
          loading={resultsQuery.isPending}
          pagination={false}
          scroll={{ x: 860 }}
          columns={columns}
          dataSource={visibleSubjects}
        />
      </Card>

      {yearData && (
        <Card
          title={`Tổng hợp học tập & rèn luyện — Lớp ${yearData.className} (${yearData.academicYearName})`}
          size="small"
          style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}
        >
          <Descriptions
            bordered
            size="small"
            column={{ xs: 1, sm: 2, md: 3 }}
            items={[
              {
                key: 'learning',
                label: `Kết quả học tập HK ${selectedTermNum === 1 ? 'I' : 'II'}`,
                children: activeTermSummary?.learningResult ? (
                  <Tag color={TT22_LEVEL_COLORS[activeTermSummary.learningResult]}>
                    {formatTt22Level(activeTermSummary.learningResult)}
                  </Tag>
                ) : (
                  'Chưa tổng kết'
                ),
              },
              {
                key: 'conduct',
                label: `Kết quả rèn luyện HK ${selectedTermNum === 1 ? 'I' : 'II'}`,
                children: activeTermSummary?.conductResult ? (
                  <Tag color={TT22_LEVEL_COLORS[activeTermSummary.conductResult]}>
                    {formatTt22Level(activeTermSummary.conductResult)}
                  </Tag>
                ) : (
                  'Chưa tổng kết'
                ),
              },
              {
                key: 'title',
                label: 'Danh hiệu khen thưởng',
                children: (yearData.annual.title ?? activeTermSummary?.title) ? (
                  <Tag
                    color={
                      STUDENT_TITLE_COLORS[
                        (yearData.annual.title ?? activeTermSummary?.title)!
                      ]
                    }
                  >
                    {formatStudentTitle(yearData.annual.title ?? activeTermSummary?.title)}
                  </Tag>
                ) : (
                  '—'
                ),
              },
              {
                key: 'absences',
                label: 'Số buổi nghỉ (Có phép / Không phép)',
                children: `${activeTermSummary?.excusedAbsences ?? 0} CP / ${
                  activeTermSummary?.unexcusedAbsences ?? 0
                } KP`,
              },
              {
                key: 'promotion',
                label: 'Xét lên lớp cả năm',
                children: yearData.annual.promotionStatus ? (
                  <Tag color={PROMOTION_STATUS_COLORS[yearData.annual.promotionStatus]}>
                    {formatPromotionStatus(yearData.annual.promotionStatus)}
                  </Tag>
                ) : (
                  'Chờ tổng kết cuối năm'
                ),
              },
              {
                key: 'comment',
                label: 'Nhận xét của Giáo viên chủ nhiệm',
                children:
                  activeTermSummary?.homeroomComment ||
                  yearData.annual.homeroomComment ||
                  '—',
              },
            ]}
          />
        </Card>
      )}
    </Space>
  );
};
