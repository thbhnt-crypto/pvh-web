import React, { useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Card,
  Col,
  Descriptions,
  Row,
  Select,
  Space,
  Spin,
  Statistic,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  BookOpenCheck,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  GraduationCap,
} from 'lucide-react';
import { academicApi } from '@/api/academic';
import {
  UnifiedAccessResult,
  UnifiedErrorAlert,
} from '@/components/common/UnifiedErrorState';
import { useAuth } from '@/context/useAuth';
import { computeSummerReassessmentAccess } from './access';
import { retestApi } from './api';
import { FinalPromotionReviewPanel } from './FinalPromotionReviewPanel';
import {
  RETEST_CASE_STATUS_COLORS,
  SUMMER_CATEGORY_COLORS,
  TT22_ARTICLE_13_CITATION,
  TT22_ARTICLE_14_CITATION,
  TT22_SUMMER_LEGAL_TITLE,
  deriveCaseCategory,
  formatDateTimeVi,
  formatLevelSafe,
  formatOutcomeLabel,
  formatRetestCaseStatus,
  formatSubjectValueVi,
  formatSummerCategory,
  getLevelColorSafe,
  isSubjectEvaluated,
  isSubjectPassedAfterRetest,
} from './labels';
import { ReExamCandidatesAndSchedulePanel } from './ReExamCandidatesAndSchedulePanel';
import { ReExamScoreEntryPanel } from './ReExamScoreEntryPanel';
import { SummerConductReviewPanel } from './SummerConductReviewPanel';
import type {
  GuardianLinkedChildOption,
  RetestCaseDto,
  RetestScheduleRowDto,
  RetestSubjectDto,
} from './types';

const EMPTY_CASES: RetestCaseDto[] = [];
const EMPTY_SCHEDULES: RetestScheduleRowDto[] = [];

const PersonalLookupView: React.FC<{
  academicYearName: string;
  studentName: string;
  retestCase: RetestCaseDto | null;
  loading: boolean;
  isGuardian: boolean;
  childrenOptions: GuardianLinkedChildOption[];
  selectedStudentId?: number;
  onSelectStudent: (id: number) => void;
}> = ({
  academicYearName,
  studentName,
  retestCase,
  loading,
  isGuardian,
  childrenOptions,
  selectedStudentId,
  onSelectStudent,
}) => {
  const subjectColumns: ColumnsType<RetestSubjectDto> = [
    {
      title: 'Môn kiểm tra lại',
      dataIndex: 'subjectName',
      key: 'subjectName',
      width: 170,
      render: (name: string) => <strong style={{ color: '#173B5B' }}>{name}</strong>,
    },
    {
      title: 'Kết quả cũ',
      key: 'old',
      width: 120,
      align: 'center',
      render: (_, row) => (
        <Tag color="red" style={{ margin: 0 }}>
          {formatSubjectValueVi(row.evaluationMode, row.originalScore, row.originalComment)}
        </Tag>
      ),
    },
    {
      title: 'Lịch kiểm tra lại',
      key: 'schedule',
      width: 230,
      render: (_, row) => (
        <div style={{ fontSize: 12.5 }}>
          <div>
            Thời gian: <strong>{formatDateTimeVi(row.startsAt)}</strong>
          </div>
          <div>Phòng thi: {row.location ? <Tag color="geekblue">{row.location}</Tag> : 'Đang bố trí'}</div>
        </div>
      ),
    },
    {
      title: 'Kết quả sau kiểm tra lại',
      key: 'new',
      width: 175,
      render: (_, row) => {
        const evaluated = isSubjectEvaluated(row);
        return evaluated ? (
          <Tag
            color={isSubjectPassedAfterRetest(row) ? 'green' : 'volcano'}
            style={{ margin: 0, fontWeight: 700 }}
          >
            {formatSubjectValueVi(row.evaluationMode, row.score, row.commentResult)}
          </Tag>
        ) : (
          <Tag style={{ margin: 0 }}>Chờ công bố kết quả</Tag>
        );
      },
    },
  ];

  if (loading) {
    return (
      <Card>
        <div style={{ textAlign: 'center', padding: 24 }}>
          <Spin />
        </div>
      </Card>
    );
  }

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Card
        style={{
          borderRadius: 8,
          border: '1px solid #BFDBFE',
          background: 'linear-gradient(135deg, #F8FAFC 0%, #EFF6FF 100%)',
        }}
        title={
          <Space wrap>
            <GraduationCap size={18} color="#173B5B" />
            <span style={{ fontWeight: 700, color: '#173B5B' }}>
              Tra cứu Kiểm tra lại & Rèn luyện hè ({academicYearName})
            </span>
          </Space>
        }
        extra={
          isGuardian && childrenOptions.length > 1 ? (
            <Select
              aria-label="Chọn con để xem kiểm tra lại"
              style={{ width: 245, maxWidth: '100%' }}
              value={selectedStudentId}
              onChange={onSelectStudent}
              options={childrenOptions.map((c) => ({
                value: c.studentId,
                label: `${c.fullName}${c.className ? ` (${c.className})` : ''}`,
              }))}
            />
          ) : null
        }
      >
        {!retestCase ? (
          <Alert
            data-testid="retest-personal-not-required"
            type="success"
            showIcon
            icon={<CheckCircle2 size={18} />}
            message="Học sinh không thuộc diện kiểm tra lại hoặc rèn luyện trong kỳ nghỉ hè"
            description={`Năm học ${academicYearName}, học sinh ${studentName} không có hồ sơ kiểm tra lại hay rèn luyện hè theo Điều 12–14 Thông tư 22/2021/TT-BGDĐT (sửa đổi bởi Thông tư 89/2026/TT-BGDĐT, hiệu lực từ 01/12/2026).`}
          />
        ) : (
          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            <Descriptions
              bordered
              size="small"
              column={{ xs: 1, sm: 2, md: 4 }}
              items={[
                { key: 'name', label: 'Họ và tên', children: <strong>{retestCase.fullName}</strong> },
                { key: 'code', label: 'Mã HS', children: <code>{retestCase.studentCode}</code> },
                {
                  key: 'class',
                  label: 'Lớp',
                  children: `${retestCase.className} (Khối ${retestCase.gradeLevel})`,
                },
                {
                  key: 'cat',
                  label: 'Diện đợt hè',
                  children: (
                    <Tag color={SUMMER_CATEGORY_COLORS[deriveCaseCategory(retestCase)]}>
                      {formatSummerCategory(deriveCaseCategory(retestCase))}
                    </Tag>
                  ),
                },
                {
                  key: 'status',
                  label: 'Trạng thái hồ sơ',
                  children: (
                    <Tag color={RETEST_CASE_STATUS_COLORS[retestCase.status]}>
                      {formatRetestCaseStatus(retestCase.status, retestCase.statusLabel)}
                    </Tag>
                  ),
                },
                {
                  key: 'orig',
                  label: 'Tổng kết gốc',
                  children: (
                    <Space size={4}>
                      <Tag color={getLevelColorSafe(retestCase.originalLearningResult)}>
                        HT: {formatLevelSafe(retestCase.originalLearningResult)}
                      </Tag>
                      <Tag color={getLevelColorSafe(retestCase.originalConductResult)}>
                        RL: {formatLevelSafe(retestCase.originalConductResult)}
                      </Tag>
                    </Space>
                  ),
                },
                {
                  key: 'origPromo',
                  label: 'Xếp loại cuối năm cũ',
                  children: formatOutcomeLabel(
                    retestCase.originalPromotionStatus,
                    retestCase.gradeLevel
                  ),
                },
                {
                  key: 'rev',
                  label: 'Học bạ',
                  children: retestCase.latestRevision ? (
                    <Tag icon={<FileCheck2 size={12} />} color="geekblue">
                      {' '}
                      Phiên bản {retestCase.latestRevision}
                    </Tag>
                  ) : (
                    'Chờ chốt'
                  ),
                },
              ]}
            />

            {retestCase.subjects.length > 0 && (
              <Card
                size="small"
                title={
                  <Space>
                    <CalendarClock size={16} color="#173B5B" />
                    <span>Các môn kiểm tra lại (Điều 14 Thông tư 22)</span>
                  </Space>
                }
              >
                <Table<RetestSubjectDto>
                  rowKey="subjectId"
                  size="small"
                  bordered
                  pagination={false}
                  scroll={{ x: 680 }}
                  dataSource={retestCase.subjects}
                  columns={subjectColumns}
                />
              </Card>
            )}

            {retestCase.training.required && (
              <Card
                size="small"
                title={
                  <Space>
                    <ClipboardCheck size={16} color="#173B5B" />
                    <span>Rèn luyện trong kỳ nghỉ hè (Điều 13 Thông tư 22)</span>
                  </Space>
                }
              >
                <Descriptions
                  bordered
                  size="small"
                  column={{ xs: 1, sm: 2 }}
                  items={[
                    {
                      key: 'confirm',
                      label: 'Xác nhận gia đình',
                      children: retestCase.training.guardianConfirmed ? (
                        <Tag color="green">Đã xác nhận</Tag>
                      ) : (
                        <Tag color="gold">Chưa xác nhận</Tag>
                      ),
                    },
                    {
                      key: 'res',
                      label: 'Kết quả sau hè',
                      children: retestCase.training.result ? (
                        <Tag color={retestCase.training.result === 'DAT' ? 'green' : 'volcano'}>
                          {formatLevelSafe(retestCase.training.result)}
                        </Tag>
                      ) : (
                        <Tag color="processing">Chờ đánh giá</Tag>
                      ),
                    },
                    {
                      key: 'notes',
                      label: 'Nhận xét GVCN',
                      span: 2,
                      children: retestCase.training.notes || 'Đang cập nhật.',
                    },
                  ]}
                />
              </Card>
            )}
          </Space>
        )}
      </Card>
    </Space>
  );
};

export const SummerReassessmentPage: React.FC = () => {
  const { studentId: routeStudentId } = useParams<{ studentId?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const access = useMemo(() => computeSummerReassessmentAccess(user), [user]);

  const yearsQuery = useQuery({
    queryKey: ['academic', 'years', 'retest'],
    queryFn: () => academicApi.years(),
    enabled: access.canAccessModule,
    retry: false,
  });

  const defaultYear = useMemo(() => {
    const list = yearsQuery.data ?? [];
    // Ưu tiên năm học 2025–2026 (có sẵn 11 hồ sơ mẫu kiểm tra lại & rèn luyện hè)
    const y2025 = list.find((y) => /2025\s*[-–]\s*2026/.test(y.name));
    if (y2025) return y2025;
    return list.find((y) => y.isCurrent) ?? list[0];
  }, [yearsQuery.data]);

  const [selectedYearId, setSelectedYearId] = useState<number | undefined>(undefined);
  const effectiveYearId = selectedYearId ?? defaultYear?.id;
  const effectiveYearName =
    (yearsQuery.data ?? []).find((y) => y.id === effectiveYearId)?.name ?? '2025–2026';

  const parsedRouteStudentId =
    routeStudentId && /^\d+$/.test(routeStudentId) ? Number(routeStudentId) : undefined;
  const [selectedChildId, setSelectedChildId] = useState<number | undefined>(parsedRouteStudentId);

  const requestedTab = searchParams.get('tab');
  const defaultTab =
    requestedTab || (access.canListCases ? 'candidates' : 'scores');
  const [activeTab, setActiveTab] = useState<string>(defaultTab);

  const casesQuery = useQuery({
    queryKey: ['retest', 'cases', effectiveYearId, user?.id],
    queryFn: () => retestApi.listCases(effectiveYearId!),
    enabled: access.canListCases && effectiveYearId !== undefined,
    retry: false,
  });

  const scheduleQuery = useQuery({
    queryKey: ['retest', 'schedule', effectiveYearId, user?.id],
    queryFn: () => retestApi.listSchedule(effectiveYearId!),
    enabled: access.canListSchedule && effectiveYearId !== undefined,
    retry: false,
  });

  const guardianChildrenQuery = useQuery({
    queryKey: ['retest', 'guardian-children', user?.id],
    queryFn: () => retestApi.listGuardianChildren(),
    enabled: access.isGuardianViewer,
    retry: false,
  });

  const childrenOptions = guardianChildrenQuery.data ?? [];
  const personalStudentId = access.isStudentViewer
    ? user?.id
    : (selectedChildId ?? childrenOptions[0]?.studentId);

  const personalCaseQuery = useQuery({
    queryKey: ['retest', 'personal-case', effectiveYearId, personalStudentId],
    queryFn: () => retestApi.getPersonalCaseOrNull(effectiveYearId!, personalStudentId!),
    enabled:
      access.isPersonalLookupOnly &&
      effectiveYearId !== undefined &&
      personalStudentId !== undefined,
    retry: false,
  });

  const cases = casesQuery.data ?? EMPTY_CASES;
  const schedules = scheduleQuery.data ?? EMPTY_SCHEDULES;

  const summary = useMemo(() => {
    const reExamCount = cases.filter(
      (c) => c.subjects.length > 0 || c.originalLearningResult === 'CHUA_DAT'
    ).length;
    const trainingCount = cases.filter((c) => c.training.required).length;
    const finalizedCount = cases.filter((c) => c.status === 'FINALIZED').length;
    const revisionCount = cases.filter((c) => c.latestRevision !== null).length;
    return {
      total: cases.length,
      reExamCount,
      trainingCount,
      finalizedCount,
      revisionCount,
    };
  }, [cases]);

  if (!access.canAccessModule) {
    return (
      <div data-testid="retest-access-denied">
        <UnifiedAccessResult
          status="403"
          title="403 — Không có quyền truy cập"
          subTitle="Phân hệ Kiểm tra lại & Rèn luyện trong hè (Điều 12–14 Thông tư 22/2021/TT-BGDĐT, sửa đổi bởi Thông tư 89/2026/TT-BGDĐT hiệu lực 01/12/2026) chỉ dành cho Ban Giám hiệu, Giáo vụ, Giáo viên chủ nhiệm, Giáo viên bộ môn, Học sinh và Phụ huynh."
        />
      </div>
    );
  }

  const refreshAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['retest'] });
  };

  const handleTabChange = (nextKey: string) => {
    setActiveTab(nextKey);
    const next = new URLSearchParams(searchParams);
    next.set('tab', nextKey);
    setSearchParams(next, { replace: true });
  };

  const staffTabs = [
    {
      key: 'candidates',
      label: 'Danh sách diện & Lịch kiểm tra lại',
      children: (
        <ReExamCandidatesAndSchedulePanel
          academicYearId={effectiveYearId ?? 0}
          academicYearName={effectiveYearName}
          cases={cases}
          schedules={schedules}
          access={access}
          loadingCases={casesQuery.isLoading}
          loadingSchedules={scheduleQuery.isLoading}
          onRefresh={refreshAll}
        />
      ),
    },
    ...(access.canAccessScoreEntryTab
      ? [
          {
            key: 'scores',
            label: 'Nhập điểm kiểm tra lại (Điều 14)',
            children: (
              <ReExamScoreEntryPanel
                academicYearId={effectiveYearId ?? 0}
                cases={cases}
                schedules={schedules}
                access={access}
                onSaved={refreshAll}
              />
            ),
          },
        ]
      : []),
    ...(access.canAccessSummerConductTab
      ? [
          {
            key: 'conduct',
            label: 'Đánh giá rèn luyện hè (Điều 13)',
            children: (
              <SummerConductReviewPanel
                academicYearId={effectiveYearId ?? 0}
                cases={cases}
                access={access}
                onSaved={refreshAll}
              />
            ),
          },
        ]
      : []),
    ...(access.canListCases
      ? [
          {
            key: 'finalize',
            label: 'Xét lại lên lớp & Revision Học bạ',
            children: (
              <FinalPromotionReviewPanel
                academicYearId={effectiveYearId ?? 0}
                academicYearName={effectiveYearName}
                cases={cases}
                access={access}
                onFinalized={refreshAll}
              />
            ),
          },
        ]
      : []),
  ];

  const firstStaffError = casesQuery.error ?? scheduleQuery.error ?? yearsQuery.error;
  const personalStudentName = access.isStudentViewer
    ? (user?.fullName ?? user?.username ?? 'Học sinh')
    : (childrenOptions.find((c) => c.studentId === personalStudentId)?.fullName ?? 'Học sinh');

  return (
    <Space
      className="pvh-summer-reassessment-page"
      direction="vertical"
      size="middle"
      style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'hidden' }}
    >
      <style>{`
        .pvh-summer-reassessment-page .ant-card-head-wrapper { flex-wrap: wrap; gap: 8px; }
        .pvh-summer-reassessment-page .ant-card-head-title,
        .pvh-summer-reassessment-page .ant-card-extra { white-space: normal; min-width: 0; max-width: 100%; }
        .pvh-summer-reassessment-page .ant-descriptions-view,
        .pvh-summer-reassessment-page .ant-tabs-nav-wrap { overflow-x: auto; }
        .pvh-summer-reassessment-page code { word-break: break-all; }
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
            style={{
              margin: 0,
              color: '#173B5B',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <BookOpenCheck size={24} />
            Kiểm tra lại & Rèn luyện trong hè (Thông tư 22)
          </Typography.Title>
          <Typography.Text type="secondary">
            Quản lý danh sách diện kiểm tra lại, xếp lịch, nhập điểm thay thế môn, rèn luyện hè và lưu vết Revision Học bạ.
          </Typography.Text>
        </div>

        <Select
          aria-label="Chọn năm học kiểm tra lại"
          style={{ width: 220, maxWidth: '100%' }}
          value={effectiveYearId}
          onChange={(val) => setSelectedYearId(val)}
          options={(yearsQuery.data ?? []).map((y) => ({
            value: y.id,
            label: `Năm học ${y.name}`,
          }))}
        />
      </div>

      <Alert
        data-testid="retest-legal-banner"
        type="info"
        showIcon
        message={TT22_SUMMER_LEGAL_TITLE}
        description={
          <div style={{ fontSize: 13 }}>
            <div>• {TT22_ARTICLE_13_CITATION}</div>
            <div style={{ marginTop: 4 }}>• {TT22_ARTICLE_14_CITATION}</div>
          </div>
        }
      />

      {access.isPersonalLookupOnly ? (
        <>
          {(personalCaseQuery.error || guardianChildrenQuery.error) && (
            <UnifiedErrorAlert
              title="Không thể tải thông tin kiểm tra lại & rèn luyện hè"
              error={personalCaseQuery.error ?? guardianChildrenQuery.error}
              onRetry={() => {
                void guardianChildrenQuery.refetch();
                void personalCaseQuery.refetch();
              }}
              backPath="/portal"
            />
          )}
          <PersonalLookupView
            academicYearName={effectiveYearName}
            studentName={personalStudentName}
            retestCase={personalCaseQuery.data ?? null}
            loading={personalCaseQuery.isLoading || guardianChildrenQuery.isLoading}
            isGuardian={access.isGuardianViewer}
            childrenOptions={childrenOptions}
            selectedStudentId={personalStudentId}
            onSelectStudent={(id) => setSelectedChildId(id)}
          />
        </>
      ) : (
        <>
          {firstStaffError && (
            <UnifiedErrorAlert
              title="Không thể tải dữ liệu Kiểm tra lại & Rèn luyện hè từ máy chủ"
              error={firstStaffError}
              onRetry={() => {
                void yearsQuery.refetch();
                void casesQuery.refetch();
                void scheduleQuery.refetch();
              }}
              backPath="/portal/so-diem"
            />
          )}

          {access.canListCases && (
            <Row gutter={[12, 12]} data-testid="retest-summary-metrics">
              <Col xs={12} sm={12} md={6}>
                <Card size="small">
                  <Statistic
                    title="Diện kiểm tra lại (Điều 14)"
                    value={summary.reExamCount}
                    suffix="HS"
                    valueStyle={{ color: '#B45309', fontWeight: 700 }}
                  />
                </Card>
              </Col>
              <Col xs={12} sm={12} md={6}>
                <Card size="small">
                  <Statistic
                    title="Diện rèn luyện hè (Điều 13)"
                    value={summary.trainingCount}
                    suffix="HS"
                    valueStyle={{ color: '#C2410C', fontWeight: 700 }}
                  />
                </Card>
              </Col>
              <Col xs={12} sm={12} md={6}>
                <Card size="small">
                  <Statistic
                    title="Hồ sơ đã chốt xét lại"
                    value={summary.finalizedCount}
                    suffix={`/ ${summary.total}`}
                    valueStyle={{ color: '#15803D', fontWeight: 700 }}
                  />
                </Card>
              </Col>
              <Col xs={12} sm={12} md={6}>
                <Card size="small">
                  <Statistic
                    title="Học bạ đã tạo Revision"
                    value={summary.revisionCount}
                    suffix="bản"
                    valueStyle={{ color: '#173B5B', fontWeight: 700 }}
                  />
                </Card>
              </Col>
            </Row>
          )}

          <Tabs
            activeKey={staffTabs.some((t) => t.key === activeTab) ? activeTab : staffTabs[0]?.key}
            onChange={handleTabChange}
            destroyOnHidden
            items={staffTabs}
          />
        </>
      )}
    </Space>
  );
};
