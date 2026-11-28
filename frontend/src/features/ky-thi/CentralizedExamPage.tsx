import React, { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Card, Select, Space, Tabs, Tag, Typography } from 'antd';
import {
  BookOpenCheck,
  CalendarClock,
  ClipboardCheck,
  GraduationCap,
  LayoutGrid,
  PlusCircle,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { academicApi } from '@/api/academic';
import { useAuth } from '@/context/useAuth';
import { computeExamSessionAccess } from './access';
import { examSessionApi } from './api';
import { ExamCreateModal } from './ExamCreateModal';
import { ExamInvigilationPanel } from './ExamInvigilationPanel';
import { ExamRoomsAndSeatingPanel } from './ExamRoomsAndSeatingPanel';
import { ExamScheduleConfigPanel } from './ExamScheduleConfigPanel';
import { ExamScoreToGradebookPanel } from './ExamScoreToGradebookPanel';
import {
  formatExamDate,
  formatFriendlyExamError,
  getExamStatusColor,
  getExamStatusLabel,
  getExamTypeColor,
  getExamTypeLabel,
  sanitizeVietnameseExamTitle,
} from './labels';
import { StudentExamScheduleCard } from './StudentExamScheduleCard';
import { TeacherInvigilationPanel } from './TeacherInvigilationPanel';
import type { ExamSessionDto } from './types';

export const CentralizedExamPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { examId: routeExamId } = useParams<{ examId?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const access = computeExamSessionAccess(user);

  const [selectedYearId, setSelectedYearId] = useState<number | undefined>(undefined);
  const [selectedTermId, setSelectedTermId] = useState<number | undefined>(undefined);
  const [selectedExamId, setSelectedExamId] = useState<number | undefined>(
    routeExamId && /^\d+$/.test(routeExamId) ? Number(routeExamId) : undefined
  );
  const [createOpen, setCreateOpen] = useState(false);

  const isStudentOrGuardianOnly =
    access.canViewStudentExamCard && !access.canManageExams && !access.isTeacher;
  const shouldLoadStaffWorkspace = access.canAccessModule && !isStudentOrGuardianOnly;

  const yearsQuery = useQuery({
    queryKey: ['academic', 'years', 'ky-thi'],
    queryFn: academicApi.years,
    enabled: shouldLoadStaffWorkspace,
    retry: false,
  });

  const years = yearsQuery.data ?? [];
  const activeYearId =
    selectedYearId ?? years.find((y) => y.isCurrent)?.id ?? years[0]?.id;

  const termsQuery = useQuery({
    queryKey: ['academic', 'terms', 'ky-thi', activeYearId],
    queryFn: () => academicApi.terms(activeYearId!),
    enabled: shouldLoadStaffWorkspace && Boolean(activeYearId),
    retry: false,
  });

  const terms = termsQuery.data ?? [];
  const activeTermId =
    selectedTermId ?? terms.find((t) => t.isCurrent)?.id ?? terms[0]?.id;

  const sessionsQuery = useQuery({
    queryKey: ['ky-thi', 'sessions', activeYearId, activeTermId],
    queryFn: () =>
      examSessionApi.listSessions({
        academicYearId: activeYearId,
        termId: activeTermId,
      }),
    enabled: shouldLoadStaffWorkspace && !yearsQuery.isPending && !termsQuery.isPending,
  });

  // 1. Chặn lịch sự các tài khoản ngoài phạm vi (`admin` kỹ thuật thuần, `thu_thu`, `van_phong`, ...)
  if (!access.canAccessModule) {
    return (
      <div style={{ padding: 16, maxWidth: 760, margin: '0 auto' }}>
        <Alert
          type="warning"
          showIcon
          message="Tài khoản không thuộc phạm vi phân hệ Kỳ thi tập trung"
          description="Phân hệ Tổ chức Kỳ thi tập trung chỉ dành cho Ban Giám hiệu, Giáo vụ, Giáo viên coi thi/chấm thi, Học sinh và Phụ huynh đã xác minh."
          action={
            <Button type="primary" onClick={() => navigate('/portal')}>
              Về trang tổng quan
            </Button>
          }
        />
      </div>
    );
  }

  // 2. Màn hình dành riêng cho Học sinh & Phụ huynh (0 nút quản trị/xuất Excel/nhập điểm)
  if (isStudentOrGuardianOnly) {
    return (
      <div style={{ width: '100%', minWidth: 0 }}>
        <StudentExamScheduleCard isGuardian={access.isGuardian && !access.isStudent} />
      </div>
    );
  }

  const sessions: ExamSessionDto[] = sessionsQuery.data ?? [];
  const parsedRouteExamId =
    routeExamId && /^\d+$/.test(routeExamId) ? Number(routeExamId) : undefined;
  const activeExam =
    sessions.find((s) => s.id === (selectedExamId ?? parsedRouteExamId)) ??
    sessions[0] ??
    null;

  const defaultTabKey =
    access.isTeacher && !access.canManageExams ? 'my-invigilation' : 'schedule';
  const requestedTab = searchParams.get('tab');

  const refreshSessions = () => {
    void queryClient.invalidateQueries({ queryKey: ['ky-thi', 'sessions'] });
  };

  const tabItems = [
    ...(access.canViewMyInvigilation && !access.canManageExams
      ? [
          {
            key: 'my-invigilation',
            label: (
              <Space size={6}>
                <ShieldCheck size={15} />
                <span>Lịch coi thi của tôi</span>
              </Space>
            ),
            children: (
              <TeacherInvigilationPanel
                academicYearId={activeYearId}
                termId={activeTermId}
                examId={activeExam?.id}
              />
            ),
          },
        ]
      : []),
    ...(activeExam
      ? [
          {
            key: 'schedule',
            label: (
              <Space size={6}>
                <CalendarClock size={15} />
                <span>Lịch thi & Môn thi</span>
              </Space>
            ),
            children: (
              <ExamScheduleConfigPanel
                exam={activeExam}
                canManageExams={access.canManageExams}
                onSessionChanged={refreshSessions}
                onSessionDeleted={() => {
                  setSelectedExamId(undefined);
                  refreshSessions();
                }}
              />
            ),
          },
          {
            key: 'rooms',
            label: (
              <Space size={6}>
                <LayoutGrid size={15} />
                <span>Phòng thi & Sơ đồ chỗ ngồi</span>
              </Space>
            ),
            children: (
              <ExamRoomsAndSeatingPanel
                exam={activeExam}
                canManageExams={access.canManageExams}
                onRoomsChanged={refreshSessions}
              />
            ),
          },
          ...(access.canManageExams
            ? [
                {
                  key: 'invigilation',
                  label: (
                    <Space size={6}>
                      <ClipboardCheck size={15} />
                      <span>Phân công coi thi</span>
                    </Space>
                  ),
                  children: (
                    <ExamInvigilationPanel
                      exam={activeExam}
                      canManageExams={access.canManageExams}
                      onInvigilationChanged={refreshSessions}
                    />
                  ),
                },
              ]
            : []),
          ...(access.canEnterExamScores
            ? [
                {
                  key: 'scores',
                  label: (
                    <Space size={6}>
                      <BookOpenCheck size={15} />
                      <span>Nhập điểm về Sổ điểm</span>
                    </Space>
                  ),
                  children: (
                    <ExamScoreToGradebookPanel
                      exam={activeExam}
                      canEnterScores={access.canEnterExamScores}
                    />
                  ),
                },
              ]
            : []),
        ]
      : []),
    ...(access.canViewMyInvigilation && access.canManageExams
      ? [
          {
            key: 'my-invigilation',
            label: (
              <Space size={6}>
                <ShieldCheck size={15} />
                <span>Lịch coi thi của tôi</span>
              </Space>
            ),
            children: (
              <TeacherInvigilationPanel
                academicYearId={activeYearId}
                termId={activeTermId}
                examId={activeExam?.id}
              />
            ),
          },
        ]
      : []),
  ];

  const validTabKeys = new Set(tabItems.map((t) => t.key));
  const activeTabKey =
    requestedTab && validTabKeys.has(requestedTab)
      ? requestedTab
      : validTabKeys.has(defaultTabKey)
        ? defaultTabKey
        : tabItems[0]?.key;

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%', minWidth: 0 }}>
      {/* Thanh tiêu đề & lọc Năm học / Học kỳ / Kỳ thi tập trung */}
      <Card style={{ borderRadius: 10, border: '1px solid #CBD5E1', width: '100%', minWidth: 0 }}>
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
            <Space size={8}>
              <GraduationCap size={22} color="#1D4ED8" />
              <Typography.Title level={4} style={{ margin: 0, color: '#0F172A' }}>
                Kỳ thi tập trung (Giữa kỳ & Cuối kỳ)
              </Typography.Title>
            </Space>
            <Typography.Text type="secondary" style={{ display: 'block', marginTop: 2 }}>
              Xếp phòng tự động (≤ 24 HS/phòng, trộn lớp), sơ đồ chỗ ngồi 24 bàn, phân công 2 giám
              thị/phòng và đồng bộ điểm vào Sổ điểm Thông tư 22
            </Typography.Text>
          </div>

          {access.canManageExams && (
            <Button
              type="primary"
              icon={<PlusCircle size={15} />}
              onClick={() => setCreateOpen(true)}
            >
              Tạo kỳ thi mới
            </Button>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 10,
            marginTop: 14,
            paddingTop: 12,
            borderTop: '1px solid #E2E8F0',
          }}
        >
          {years.length > 0 && (
            <Select<number>
              aria-label="Năm học kỳ thi"
              style={{ minWidth: 155 }}
              value={activeYearId}
              onChange={(val) => {
                setSelectedYearId(val);
                setSelectedTermId(undefined);
                setSelectedExamId(undefined);
              }}
              options={years.map((y) => ({
                value: y.id,
                label: `Năm học ${y.name}`,
              }))}
            />
          )}

          {terms.length > 0 && (
            <Select<number>
              aria-label="Học kỳ kỳ thi"
              style={{ minWidth: 145 }}
              value={activeTermId}
              onChange={(val) => {
                setSelectedTermId(val);
                setSelectedExamId(undefined);
              }}
              options={terms.map((t) => ({
                value: t.id,
                label: sanitizeVietnameseExamTitle(t.name) || `Học kỳ ${t.termNumber}`,
              }))}
            />
          )}

          <Select<number>
            aria-label="Chọn kỳ thi tập trung"
            style={{ minWidth: 280, flex: '1 1 260px', maxWidth: '100%' }}
            loading={sessionsQuery.isPending}
            value={activeExam?.id}
            placeholder="Chọn kỳ kiểm tra tập trung..."
            onChange={(val) => setSelectedExamId(val)}
            options={sessions.map((s) => ({
              value: s.id,
              label: `${sanitizeVietnameseExamTitle(s.name)} — ${getExamStatusLabel(s.status)}`,
            }))}
          />
        </div>

        {activeExam && (
          <div style={{ marginTop: 12 }}>
            <Space wrap size={[6, 6]}>
              <Tag color={getExamTypeColor(activeExam.examType)}>
                {getExamTypeLabel(activeExam.examType)}
              </Tag>
              <Tag color={getExamStatusColor(activeExam.status)}>
                {getExamStatusLabel(activeExam.status)}
              </Tag>
              <Tag>
                Thời gian: {formatExamDate(activeExam.startDate)} –{' '}
                {formatExamDate(activeExam.endDate)}
              </Tag>
              <Tag color="geekblue">Trần phòng: ≤ {activeExam.maxStudentsPerRoom} HS/phòng</Tag>
              {activeExam.roomCount > 0 && <Tag color="blue">{activeExam.roomCount} phòng thi</Tag>}
              {activeExam.candidateCount > 0 && (
                <Tag color="cyan">{activeExam.candidateCount} thí sinh</Tag>
              )}
            </Space>
          </div>
        )}
      </Card>

      {sessionsQuery.error ? (
        <Alert
          type="error"
          showIcon
          message="Không thể tải danh sách kỳ thi tập trung"
          description={formatFriendlyExamError(sessionsQuery.error)}
          action={
            <Button
              size="small"
              type="primary"
              icon={<RefreshCw size={13} />}
              onClick={() => void sessionsQuery.refetch()}
            >
              Thử tải lại
            </Button>
          }
        />
      ) : yearsQuery.isPending || termsQuery.isPending || sessionsQuery.isPending ? (
        <Card loading title="Đang tải dữ liệu kỳ thi tập trung..." />
      ) : sessions.length === 0 && !access.canViewMyInvigilation ? (
        <Card>
          <Alert
            type="info"
            showIcon
            message="Chưa có kỳ thi tập trung nào trong học kỳ này"
            description={
              access.canManageExams
                ? 'Hãy bấm nút "Tạo kỳ thi mới" để khởi tạo kỳ Kiểm tra Giữa kỳ hoặc Kiểm tra Cuối kỳ.'
                : 'Phòng Giáo vụ chưa công bố kỳ kiểm tra tập trung cho học kỳ đang chọn.'
            }
          />
        </Card>
      ) : (
        <Card size="small" style={{ borderRadius: 10, width: '100%', minWidth: 0 }}>
          <Tabs
            activeKey={activeTabKey}
            onChange={(nextKey) => {
              const next = new URLSearchParams(searchParams);
              next.set('tab', nextKey);
              setSearchParams(next, { replace: true });
            }}
            items={tabItems}
          />
        </Card>
      )}

      <ExamCreateModal
        open={createOpen}
        academicYearId={activeYearId ?? 1}
        termId={activeTermId ?? 1}
        onClose={() => setCreateOpen(false)}
        onCreated={(created) => {
          setSelectedExamId(created.id);
          refreshSessions();
        }}
      />
    </Space>
  );
};
