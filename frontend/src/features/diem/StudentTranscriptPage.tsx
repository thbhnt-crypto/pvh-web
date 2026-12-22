import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Descriptions,
  Modal,
  Popconfirm,
  Segmented,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { Award, CheckCircle2, FileCheck2, FileSpreadsheet, FileText, Printer } from 'lucide-react';
import { useAuth } from '@/context/useAuth';
import { academicApi } from '@/api/academic';
import { diemApi } from './api';
import { exportStudentReportCardPdf } from './excelTransfer';
import {
  COMMENT_GRADE_COLORS,
  COMMENT_GRADE_LABELS,
  PROMOTION_STATUS_COLORS,
  SIGNOFF_STATUS_COLORS,
  STUDENT_TITLE_COLORS,
  TT22_LEVEL_COLORS,
  formatCommentGrade,
  formatPromotionStatus,
  formatScoreNumber,
  formatSignoffStatus,
  formatStudentTitle,
  formatTt22Level,
  getScoreColor,
} from './tt22Utils';
import type { CommentGrade, TranscriptSubjectRow, TranscriptYear } from './types';

function renderScoreOrComment(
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

const TranscriptYearSection: React.FC<{
  yearItem: TranscriptYear;
  componentTerm: 1 | 2;
  onSign: (yearItem: TranscriptYear) => void;
  signing: boolean;
  onExportYear: (academicYearId: number) => void;
  onExportReportCardPdf: (termId?: number) => void;
  exportingPdf: boolean;
}> = ({
  yearItem,
  componentTerm,
  onSign,
  signing,
  onExportYear,
  onExportReportCardPdf,
  exportingPdf,
}) => {
  const hk1Summary = yearItem.terms.find((t) => t.termNumber === 1);
  const hk2Summary = yearItem.terms.find((t) => t.termNumber === 2);
  const activeComponentTermId =
    (componentTerm === 2 ? hk2Summary?.termId : hk1Summary?.termId) ??
    yearItem.terms[0]?.termId;
  const visibleSubjects = yearItem.subjects.filter((r) => r.subjectId !== 'CHUYEN_DE');
  const maxTxCols = Math.max(
    4,
    ...visibleSubjects.map((r) => {
      const term = r.terms.find((t) => t.termNumber === componentTerm);
      return term?.txScores?.length ?? 0;
    })
  );
  const hasSeparateCdCol = visibleSubjects.some((r) => {
    const term = r.terms.find((t) => t.termNumber === componentTerm);
    return term?.chuyenDeScore !== undefined;
  });

  const columns: ColumnsType<TranscriptSubjectRow> = [
    {
      title: 'STT',
      key: 'stt',
      width: 52,
      align: 'center',
      render: (_, __, idx) => idx + 1,
    },
    {
      title: 'Môn học / Hoạt động giáo dục',
      dataIndex: 'subjectName',
      key: 'subjectName',
      width: 200,
      render: (name: string, r) => (
        <Space size={6}>
          <strong>{name}</strong>
          {r.evaluationMode === 'COMMENT' && <Tag style={{ fontSize: 11 }}>Nhận xét</Tag>}
        </Space>
      ),
    },
    ...Array.from({ length: maxTxCols }, (_, idx) => ({
      title: idx >= 4 ? 'CĐ' : `TX${idx + 1}`,
      key: `tx-${idx}`,
      width: 64,
      align: 'center' as const,
      render: (_: unknown, r: TranscriptSubjectRow) => {
        const term = r.terms.find((t) => t.termNumber === componentTerm);
        return renderScoreOrComment(term?.txScores?.[idx], r.evaluationMode === 'COMMENT');
      },
    })),
    ...(hasSeparateCdCol
      ? [
          {
            title: 'CĐ',
            key: 'tx-cd',
            width: 64,
            align: 'center' as const,
            render: (_: unknown, r: TranscriptSubjectRow) => {
              const term = r.terms.find((t) => t.termNumber === componentTerm);
              return renderScoreOrComment(term?.chuyenDeScore, r.evaluationMode === 'COMMENT');
            },
          },
        ]
      : []),
    {
      title: `GK (HK${componentTerm})`,
      key: 'gk',
      width: 82,
      align: 'center',
      render: (_, r) => {
        const term = r.terms.find((t) => t.termNumber === componentTerm);
        return renderScoreOrComment(term?.gkScore, r.evaluationMode === 'COMMENT');
      },
    },
    {
      title: `CK (HK${componentTerm})`,
      key: 'ck',
      width: 82,
      align: 'center',
      render: (_, r) => {
        const term = r.terms.find((t) => t.termNumber === componentTerm);
        return renderScoreOrComment(term?.ckScore, r.evaluationMode === 'COMMENT');
      },
    },
    {
      title: 'ĐTBm HK I',
      key: 'avgHk1',
      width: 96,
      align: 'center',
      render: (_, r) => {
        const t1 = r.terms.find((t) => t.termNumber === 1);
        if (!t1 || (!t1.complete && t1.average == null && !t1.commentValue)) return '—';
        if (r.evaluationMode === 'COMMENT') {
          return t1.commentValue ? (
            <Tag color={COMMENT_GRADE_COLORS[t1.commentValue]} style={{ margin: 0 }}>
              {COMMENT_GRADE_LABELS[t1.commentValue]}
            </Tag>
          ) : (
            '—'
          );
        }
        return typeof t1.average === 'number' ? (
          <strong>{formatScoreNumber(t1.average)}</strong>
        ) : (
          '—'
        );
      },
    },
    {
      title: 'ĐTBm HK II',
      key: 'avgHk2',
      width: 96,
      align: 'center',
      render: (_, r) => {
        const t2 = r.terms.find((t) => t.termNumber === 2);
        if (!t2 || (!t2.complete && t2.average == null && !t2.commentValue)) return '—';
        if (r.evaluationMode === 'COMMENT') {
          return t2.commentValue ? (
            <Tag color={COMMENT_GRADE_COLORS[t2.commentValue]} style={{ margin: 0 }}>
              {COMMENT_GRADE_LABELS[t2.commentValue]}
            </Tag>
          ) : (
            '—'
          );
        }
        return typeof t2.average === 'number' ? (
          <strong>{formatScoreNumber(t2.average)}</strong>
        ) : (
          '—'
        );
      },
    },
    {
      title: 'ĐTBm Cả năm',
      key: 'avgYear',
      width: 110,
      align: 'center',
      render: (_, r) => {
        if (!r.year.complete && r.year.average == null && !r.year.commentValue) return '—';
        if (r.evaluationMode === 'COMMENT') {
          return r.year.commentValue ? (
            <Tag color={COMMENT_GRADE_COLORS[r.year.commentValue]} style={{ margin: 0, fontWeight: 700 }}>
              {COMMENT_GRADE_LABELS[r.year.commentValue]}
            </Tag>
          ) : (
            '—'
          );
        }
        return typeof r.year.average === 'number' ? (
          <Tag color={getScoreColor(r.year.average)} style={{ margin: 0, fontWeight: 700 }}>
            {formatScoreNumber(r.year.average)}
          </Tag>
        ) : (
          '—'
        );
      },
    },
  ];

  const summaryRows = [
    {
      key: 'hk1',
      period: 'Học kỳ I',
      learning: hk1Summary?.learningResult ?? null,
      conduct: hk1Summary?.conductResult ?? null,
      absences: `${hk1Summary?.excusedAbsences ?? 0} CP / ${hk1Summary?.unexcusedAbsences ?? 0} KP`,
      title: hk1Summary?.title ?? null,
      promotion: null,
      comment: hk1Summary?.homeroomComment ?? '—',
    },
    {
      key: 'hk2',
      period: 'Học kỳ II',
      learning: hk2Summary?.learningResult ?? null,
      conduct: hk2Summary?.conductResult ?? null,
      absences: `${hk2Summary?.excusedAbsences ?? 0} CP / ${hk2Summary?.unexcusedAbsences ?? 0} KP`,
      title: hk2Summary?.title ?? null,
      promotion: null,
      comment: hk2Summary?.homeroomComment ?? '—',
    },
    {
      key: 'annual',
      period: 'Cả năm học',
      learning: yearItem.annual.learningResult,
      conduct: yearItem.annual.conductResult,
      absences: `${yearItem.annual.excusedAbsences ?? 0} CP / ${yearItem.annual.unexcusedAbsences ?? 0} KP`,
      title: yearItem.annual.title,
      promotion: yearItem.annual.promotionStatus,
      comment: yearItem.annual.homeroomComment ?? hk2Summary?.homeroomComment ?? '—',
    },
  ];

  return (
    <Card
      style={{ borderRadius: 8, border: '1px solid #CBD5E1', marginBottom: 16 }}
      title={
        <Space wrap>
          <span style={{ fontWeight: 700, color: '#173B5B' }}>
            Năm học {yearItem.academicYearName} — Lớp {yearItem.className} (Khối {yearItem.grade})
          </span>
          <Tag color={SIGNOFF_STATUS_COLORS[yearItem.signoff.status]}>
            {formatSignoffStatus(yearItem.signoff.status)} · Rev {yearItem.signoff.revision}
          </Tag>
          {yearItem.signoff.signedByName && (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Người ký: {yearItem.signoff.signedByName}
            </Typography.Text>
          )}
        </Space>
      }
      extra={
        <Space wrap>
          {yearItem.permissions.canSign && yearItem.signoff.status !== 'SIGNED' && (
            <Popconfirm
              title={`Xác nhận ký duyệt Học bạ năm học ${yearItem.academicYearName} (Revision ${yearItem.signoff.revision})?`}
              onConfirm={() => onSign(yearItem)}
            >
              <Button
                type="primary"
                size="small"
                icon={<FileCheck2 size={14} />}
                loading={signing}
              >
                {yearItem.signoff.status === 'NEEDS_RESIGN'
                  ? 'Hiệu trưởng ký lại Học bạ'
                  : 'Hiệu trưởng ký duyệt Học bạ'}
              </Button>
            </Popconfirm>
          )}
          {yearItem.permissions.canExport && (
            <>
              <Button
                size="small"
                icon={<FileText size={14} />}
                loading={exportingPdf}
                onClick={() => onExportReportCardPdf(activeComponentTermId)}
              >
                Phiếu điểm HK{componentTerm} (PDF)
              </Button>
              <Button
                size="small"
                icon={<Printer size={14} />}
                onClick={() => onExportYear(yearItem.academicYearId)}
              >
                In A4 năm này
              </Button>
            </>
          )}
        </Space>
      }
    >
      <Table<TranscriptSubjectRow>
        rowKey="subjectId"
        size="small"
        bordered
        pagination={false}
        scroll={{ x: 980 }}
        columns={columns}
        dataSource={visibleSubjects}
        style={{ marginBottom: 16 }}
      />

      <Typography.Title level={5} style={{ marginTop: 8, marginBottom: 8, color: '#173B5B' }}>
        Tổng hợp kết quả rèn luyện, học tập và danh hiệu thi đua (Thông tư 22/2021/TT-BGDĐT)
      </Typography.Title>

      <Table
        rowKey="key"
        size="small"
        bordered
        pagination={false}
        scroll={{ x: 820 }}
        dataSource={summaryRows}
        columns={[
          {
            title: 'Giai đoạn',
            dataIndex: 'period',
            width: 120,
            render: (t: string) => <strong>{t}</strong>,
          },
          {
            title: 'Kết quả học tập',
            dataIndex: 'learning',
            width: 130,
            render: (lvl: TranscriptYear['annual']['learningResult']) =>
              lvl ? <Tag color={TT22_LEVEL_COLORS[lvl]}>{formatTt22Level(lvl)}</Tag> : '—',
          },
          {
            title: 'Kết quả rèn luyện',
            dataIndex: 'conduct',
            width: 130,
            render: (lvl: TranscriptYear['annual']['conductResult']) =>
              lvl ? <Tag color={TT22_LEVEL_COLORS[lvl]}>{formatTt22Level(lvl)}</Tag> : '—',
          },
          {
            title: 'Nghỉ học (CP / KP)',
            dataIndex: 'absences',
            width: 135,
            align: 'center',
          },
          {
            title: 'Danh hiệu khen thưởng',
            dataIndex: 'title',
            width: 165,
            render: (title: TranscriptYear['annual']['title']) =>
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
            title: 'Quyết định cuối năm',
            dataIndex: 'promotion',
            width: 155,
            render: (p: TranscriptYear['annual']['promotionStatus']) =>
              p ? <Tag color={PROMOTION_STATUS_COLORS[p]}>{formatPromotionStatus(p)}</Tag> : '—',
          },
          {
            title: 'Nhận xét của Giáo viên chủ nhiệm',
            dataIndex: 'comment',
          },
        ]}
      />
    </Card>
  );
};

export const StudentTranscriptPage: React.FC = () => {
  const { studentId: routeStudentId } = useParams<{ studentId?: string }>();
  const navigate = useNavigate();
  const { user, hasRole } = useAuth();
  const queryClient = useQueryClient();

  const isSchoolReader = !!user?.grants?.some(
    (g) =>
      ['principal', 'hieu_truong', 'pho_hieu_truong', 'giao_vu'].includes(g.roleId) &&
      g.scopeType === 'GLOBAL' &&
      g.scopeId === '*'
  );

  const isStudent =
    hasRole('student') &&
    !isSchoolReader &&
    !hasRole('gv_chunhiem');

  const isGuardian =
    hasRole('guardian') &&
    !isSchoolReader &&
    !hasRole('gv_chunhiem');

  const isPersonalOnly = isStudent || isGuardian;
  const isHomeroomViewer = !isSchoolReader && !isPersonalOnly && hasRole('gv_chunhiem');
  const isOutOfScopeViewer = !isSchoolReader && !isPersonalOnly && !isHomeroomViewer;

  const yearsQuery = useQuery({
    queryKey: ['academic', 'years', 'transcript-scope'],
    queryFn: academicApi.years,
    enabled: isHomeroomViewer,
    retry: false,
  });

  const currentAcademicYearId =
    yearsQuery.data?.find((y) => y.isCurrent)?.id ?? yearsQuery.data?.[0]?.id;

  const homeroomClassesQuery = useQuery({
    queryKey: ['academic', 'classes', 'transcript-homeroom', currentAcademicYearId, user?.id],
    queryFn: () => academicApi.classes({ academicYearId: currentAcademicYearId, size: 100 }),
    enabled: isHomeroomViewer && !!currentAcademicYearId,
    retry: false,
  });

  const homeroomGrantClassIds = new Set<number>(
    (user?.grants ?? [])
      .filter((g) => g.roleId === 'gv_chunhiem' && g.scopeType === 'CLASS' && /^\d+$/.test(g.scopeId))
      .map((g) => Number(g.scopeId))
  );

  const homeroomClasses = (homeroomClassesQuery.data?.items ?? []).filter(
    (c) =>
      c.homeroomTeacherId === user?.id ||
      (c.homeroomTeacherId == null && homeroomGrantClassIds.has(c.id))
  );

  const [selectedHomeroomClassId, setSelectedHomeroomClassId] = useState<number>();
  const effectiveHomeroomClassId =
    selectedHomeroomClassId && homeroomClasses.some((c) => c.id === selectedHomeroomClassId)
      ? selectedHomeroomClassId
      : homeroomClasses[0]?.id;

  const canLoadStudents =
    isSchoolReader ||
    isPersonalOnly ||
    (isHomeroomViewer && !!effectiveHomeroomClassId);

  const studentsQuery = useQuery({
    queryKey: [
      'academic',
      'transcript-student-options',
      user?.id,
      isHomeroomViewer ? currentAcademicYearId : 'all',
      isHomeroomViewer ? effectiveHomeroomClassId : 'all',
    ],
    queryFn: () =>
      academicApi.students(
        isHomeroomViewer
          ? {
              academicYearId: currentAcademicYearId,
              classId: effectiveHomeroomClassId,
              size: 100,
            }
          : { size: 100 }
      ),
    enabled: canLoadStudents,
    retry: false,
  });

  const studentOptions = (studentsQuery.data?.items ?? []).map((s) => ({
    value: s.id,
    label: `${s.studentCode} — ${s.fullName} (${s.className ?? 'THPT'})`,
  }));

  const parsedRouteId = routeStudentId ? Number(routeStudentId) : undefined;
  const routeStudentAllowed =
    parsedRouteId &&
    Number.isFinite(parsedRouteId) &&
    parsedRouteId > 0 &&
    (isSchoolReader ||
      (!isOutOfScopeViewer &&
        (!isHomeroomViewer ||
          studentOptions.some((opt) => opt.value === parsedRouteId))));

  const effectiveStudentId = isOutOfScopeViewer
    ? undefined
    : routeStudentAllowed
      ? parsedRouteId
      : studentOptions[0]?.value;

  const [componentTerm, setComponentTerm] = useState<1 | 2>(1);
  const [activeYearTab, setActiveYearTab] = useState<string>('ALL_3_YEARS');
  const [exportPreviewHtml, setExportPreviewHtml] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const transcriptQuery = useQuery({
    queryKey: ['diem', 'transcript', effectiveStudentId, user?.id],
    queryFn: () => diemApi.getStudentTranscript(effectiveStudentId!, user),
    enabled: !!effectiveStudentId,
    retry: false,
  });

  const signMutation = useMutation({
    mutationFn: (yearItem: TranscriptYear) =>
      diemApi.signTranscript(
        effectiveStudentId!,
        yearItem.academicYearId,
        { revision: yearItem.signoff.revision },
        user
      ),
    onSuccess: (res) => {
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['diem', 'transcript', effectiveStudentId] });
      void message.success(
        `Đã ký duyệt Học bạ năm học ${res.data.academicYearName} (Revision ${res.data.signoff.revision})`
      );
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Không thể ký duyệt Học bạ.');
    },
  });

  const exportMutation = useMutation({
    mutationFn: (academicYearId?: number) =>
      diemApi.exportTranscriptHtml(effectiveStudentId!, academicYearId, user),
    onSuccess: (res) => {
      setActionError(null);
      setExportPreviewHtml(res.data);
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Không thể xuất bản in Học bạ.');
    },
  });

  const transcript = transcriptQuery.data?.data;
  const years = transcript?.years ?? [];

  const handlePrintFromModal = () => {
    if (!exportPreviewHtml) return;
    const printWin = window.open('', '_blank', 'width=960,height=800');
    if (printWin) {
      printWin.document.open();
      printWin.document.write(exportPreviewHtml);
      printWin.document.close();
      printWin.focus();
      printWin.print();
    } else {
      void message.info('Trình duyệt chặn cửa sổ bật lên — bạn có thể dùng Ctrl+P ngay trên bản xem trước A4.');
    }
  };

  const [exportingPdf, setExportingPdf] = useState(false);

  const handleExportReportCardPdf = async (termId?: number) => {
    if (!effectiveStudentId || exportingPdf) return;
    setExportingPdf(true);
    setActionError(null);
    try {
      const { filename } = await exportStudentReportCardPdf(effectiveStudentId, termId);
      void message.success(`Đã xuất phiếu báo điểm: ${filename}`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Không thể xuất phiếu báo điểm PDF.');
    } finally {
      setExportingPdf(false);
    }
  };

  return (
    <Space
      className="pvh-transcript-page"
      direction="vertical"
      size="large"
      style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'hidden' }}
    >
      <style>{`
        .pvh-transcript-page .ant-card-head-wrapper {
          flex-wrap: wrap;
          gap: 8px;
        }
        .pvh-transcript-page .ant-card-head-title,
        .pvh-transcript-page .ant-card-extra {
          white-space: normal;
          min-width: 0;
          max-width: 100%;
        }
        .pvh-transcript-page .ant-descriptions-view {
          overflow-x: auto;
        }
        .pvh-transcript-page code {
          word-break: break-all;
        }
        .pvh-transcript-page .ant-segmented {
          max-width: 100%;
          overflow-x: auto;
        }
      `}</style>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <Typography.Title
            level={2}
            style={{ margin: 0, color: '#173B5B', display: 'flex', alignItems: 'center', gap: 10 }}
          >
            <FileSpreadsheet size={24} />
            Học bạ Trung học phổ thông (Thông tư 22)
          </Typography.Title>
          <Typography.Text type="secondary">
            Theo dõi kết quả học tập, rèn luyện xuyên suốt 3 năm THPT (Lớp 10, 11, 12), phê duyệt của Hiệu trưởng và xuất bản in A4 / PDF.
          </Typography.Text>
        </div>

        <Space wrap>
          {isHomeroomViewer && homeroomClasses.length > 1 && (
            <Select
              aria-label="Chọn lớp chủ nhiệm"
              style={{ width: 160, maxWidth: '100%' }}
              value={effectiveHomeroomClassId}
              onChange={(nextClassId) => {
                setSelectedHomeroomClassId(nextClassId);
                navigate('/portal/hoc-ba');
              }}
              options={homeroomClasses.map((c) => ({ value: c.id, label: `Lớp ${c.name}` }))}
            />
          )}
          {!isStudent && !isOutOfScopeViewer && (
            <Select
              aria-label="Chọn học sinh xem học bạ"
              showSearch
              optionFilterProp="label"
              style={{ width: 290, maxWidth: '100%' }}
              value={effectiveStudentId}
              onChange={(nextId) => navigate(`/portal/hoc-ba/${nextId}`)}
              options={studentOptions}
            />
          )}
          <Segmented
            aria-label="Chọn kỳ hiển thị điểm thành phần"
            value={componentTerm}
            onChange={(val) => setComponentTerm(val as 1 | 2)}
            options={[
              { value: 1, label: 'TX/GK/CK Học kỳ I' },
              { value: 2, label: 'TX/GK/CK Học kỳ II' },
            ]}
          />
          <Button
            type="primary"
            icon={<Printer size={16} />}
            loading={exportMutation.isPending}
            disabled={!effectiveStudentId || !transcript}
            onClick={() => exportMutation.mutate(undefined)}
          >
            In A4 / Lưu PDF (3 năm)
          </Button>
        </Space>
      </div>

      {(isOutOfScopeViewer ||
        (isHomeroomViewer && homeroomClassesQuery.isSuccess && homeroomClasses.length === 0)) && (
        <Alert
          type="info"
          showIcon
          message="Phạm vi truy cập Học bạ Trung học phổ thông"
          description="Học bạ tổng hợp 3 năm dành cho Ban Giám hiệu, Giáo vụ, Giáo viên chủ nhiệm của lớp, Học sinh và Phụ huynh. Giáo viên bộ môn vui lòng nhập và tra cứu điểm các lớp được phân công tại mục Sổ điểm."
          action={
            <Button type="primary" size="small" onClick={() => navigate('/portal/so-diem')}>
              Mở Sổ điểm bộ môn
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
          message={actionError}
        />
      )}

      {studentsQuery.error && !parsedRouteId && (
        <Alert
          type="error"
          showIcon
          message="Không thể tải danh sách học sinh"
          description={
            studentsQuery.error instanceof Error
              ? studentsQuery.error.message
              : 'Lỗi tải danh sách học sinh'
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
          message="Chưa có học sinh phù hợp trong phạm vi truy cập Học bạ của tài khoản hiện tại."
        />
      )}

      {transcriptQuery.error && (
        <Alert
          type="error"
          showIcon
          message="Không thể tải Học bạ học sinh"
          description={
            transcriptQuery.error instanceof Error
              ? transcriptQuery.error.message
              : 'Lỗi truy cập Học bạ'
          }
          action={
            <Space size={6}>
              <Button size="small" onClick={() => navigate('/portal/so-diem')}>
                Quay lại
              </Button>
              <Button size="small" type="primary" onClick={() => void transcriptQuery.refetch()}>
                Thử lại
              </Button>
            </Space>
          }
        />
      )}

      {transcript && (
        <Card
          style={{
            borderRadius: 8,
            border: '1px solid #BFDBFE',
            background: 'linear-gradient(135deg, #F8FAFC 0%, #EFF6FF 100%)',
          }}
        >
          <div style={{ textAlign: 'center', marginBottom: 12 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: '#475569', textTransform: 'uppercase' }}>
              Sở Giáo dục và Đào tạo TP. Hồ Chí Minh · Trường THPT Phan Văn Hớn
            </div>
            <div style={{ fontSize: 20, fontWeight: 800, color: '#173B5B', letterSpacing: 0.4 }}>
              HỌC BẠ TRUNG HỌC PHỔ THÔNG
            </div>
          </div>

          <Descriptions
            bordered
            size="small"
            column={{ xs: 1, sm: 2, md: 4 }}
            items={[
              {
                key: 'fullName',
                label: 'Họ và tên học sinh',
                children: <strong>{transcript.student.fullName}</strong>,
              },
              {
                key: 'studentCode',
                label: 'Mã số học sinh',
                children: <code>{transcript.student.studentCode}</code>,
              },
              {
                key: 'moetId',
                label: 'Mã định danh Bộ GD&ĐT',
                children: transcript.student.moetStudentId || '—',
              },
              {
                key: 'dob',
                label: 'Ngày sinh',
                children: transcript.student.dateOfBirth || '—',
              },
            ]}
          />

          <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {years.map((y) => (
              <Tag
                key={y.academicYearId}
                color={SIGNOFF_STATUS_COLORS[y.signoff.status]}
                icon={y.signoff.status === 'SIGNED' ? <CheckCircle2 size={12} /> : undefined}
              >
                {' '}
                Lớp {y.className} ({y.academicYearName}): {formatSignoffStatus(y.signoff.status)} (Rev{' '}
                {y.signoff.revision})
              </Tag>
            ))}
          </div>
        </Card>
      )}

      {years.length > 0 && (
        <Tabs
          activeKey={activeYearTab}
          onChange={setActiveYearTab}
          items={[
            {
              key: 'ALL_3_YEARS',
              label: `Trọn bộ ${years.length} năm học`,
              children: (
                <div>
                  {years.map((y) => (
                    <TranscriptYearSection
                      key={y.academicYearId}
                      yearItem={y}
                      componentTerm={componentTerm}
                      onSign={(item) => signMutation.mutate(item)}
                      signing={signMutation.isPending}
                      onExportYear={(yearId) => exportMutation.mutate(yearId)}
                      onExportReportCardPdf={(tid) => void handleExportReportCardPdf(tid)}
                      exportingPdf={exportingPdf}
                    />
                  ))}
                </div>
              ),
            },
            ...years.map((y) => ({
              key: String(y.academicYearId),
              label: `Lớp ${y.className} (${y.academicYearName})`,
              children: (
                <TranscriptYearSection
                  yearItem={y}
                  componentTerm={componentTerm}
                  onSign={(item) => signMutation.mutate(item)}
                  signing={signMutation.isPending}
                  onExportYear={(yearId) => exportMutation.mutate(yearId)}
                  onExportReportCardPdf={(tid) => void handleExportReportCardPdf(tid)}
                  exportingPdf={exportingPdf}
                />
              ),
            })),
          ]}
        />
      )}

      {/* Hộp thoại xem trước bản in chuẩn khổ A4 UTF-8 */}
      <Modal
        open={!!exportPreviewHtml}
        title="Bản in Học bạ chuẩn khổ A4 (UTF-8) — Sẵn sàng In / Lưu PDF"
        width={920}
        onCancel={() => setExportPreviewHtml(null)}
        footer={[
          <Button key="close" onClick={() => setExportPreviewHtml(null)}>
            Đóng xem trước
          </Button>,
          <Button key="print" type="primary" icon={<Printer size={15} />} onClick={handlePrintFromModal}>
            Mở hộp thoại In / Lưu PDF của trình duyệt
          </Button>,
        ]}
        destroyOnHidden
      >
        {exportPreviewHtml && (
          <iframe
            title="Xem trước bản in Học bạ A4"
            srcDoc={exportPreviewHtml}
            style={{
              width: '100%',
              height: 560,
              border: '1px solid #CBD5E1',
              borderRadius: 6,
              background: '#FFFFFF',
            }}
          />
        )}
      </Modal>
    </Space>
  );
};
