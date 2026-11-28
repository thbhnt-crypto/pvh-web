import React, { useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Select, Space, Tabs, Tag, Typography } from 'antd';
import { HeartPulse, ShieldAlert } from 'lucide-react';
import type { SchoolClass } from '@/types/academic';
import { academicApi } from '@/api/academic';
import { useAuth } from '@/context/useAuth';
import { computeSchoolHealthAccess } from './access';
import { schoolHealthApi } from './api';
import { ClinicVisitsPanel } from './ClinicVisitsPanel';
import { HealthRecordsPanel } from './HealthRecordsPanel';
import { HealthStatisticsPanel } from './HealthStatisticsPanel';
import { HOMEROOM_SCOPE_NOTICE, SENSITIVE_HEALTH_AUDIT_BANNER } from './labels';
import { PeriodicCheckupAndBhytPanel } from './PeriodicCheckupAndBhytPanel';
import type { StudentHealthRecordDto } from './types';

const EMPTY_CLASSES: SchoolClass[] = [];
const EMPTY_RECORDS: StudentHealthRecordDto[] = [];

export const SchoolHealthPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const params = useParams<{ studentId?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();

  const access = computeSchoolHealthAccess(user);

  const requestedTab = searchParams.get('tab') || 'records';
  const routeStudentId =
    params.studentId && /^\d+$/.test(params.studentId) ? Number(params.studentId) : undefined;

  const [selectedYearId, setSelectedYearId] = useState<number | undefined>(undefined);
  const [selectedChildId, setSelectedChildId] = useState<number | undefined>(routeStudentId);
  const [quickVisitStudent, setQuickVisitStudent] = useState<StudentHealthRecordDto | null>(null);

  const yearsQuery = useQuery({
    queryKey: ['academic', 'years', 'school-health'],
    queryFn: academicApi.years,
    enabled: access.canAccessModule && !access.isPersonalOrChildScope,
    retry: false,
  });

  const activeYearId =
    selectedYearId ??
    yearsQuery.data?.find((y) => y.isCurrent)?.id ??
    yearsQuery.data?.[0]?.id;

  const classesQuery = useQuery({
    queryKey: ['academic', 'classes', 'school-health', activeYearId],
    queryFn: () => academicApi.classes({ academicYearId: activeYearId, size: 100 }),
    enabled: access.canAccessModule && !access.isPersonalOrChildScope,
    retry: false,
  });

  const optionsQuery = useQuery({
    queryKey: ['school-health', 'records', 'options', access.roleMode, activeYearId, user?.id],
    queryFn: () =>
      schoolHealthApi.listRecords(
        {
          academicYearId: activeYearId,
          page: 1,
          size: 100,
        },
        access
      ),
    enabled: access.canAccessModule && access.canRecordClinicVisits,
    retry: false,
  });

  const myHealthQuery = useQuery({
    queryKey: ['school-health', 'me', selectedChildId, user?.id],
    queryFn: () => schoolHealthApi.getMyHealth(selectedChildId),
    enabled: access.canAccessModule && access.isPersonalOrChildScope,
    retry: false,
  });

  if (!access.canAccessModule) {
    return (
      <Space direction="vertical" size="middle" style={{ width: '100%', minWidth: 0 }}>
        <Alert
          type="warning"
          showIcon
          data-testid="school-health-restricted-alert"
          message="Tài khoản hiện tại không thuộc phạm vi phân hệ Y tế học đường"
          description="Theo quy định bảo mật dữ liệu sức khỏe học sinh (Thông tư liên tịch 13/2016/TTLT-BYT-BGDĐT), phân hệ Y tế học đường chỉ dành cho Nhân viên Y tế, Ban Giám hiệu, Giáo viên chủ nhiệm, Phụ huynh và Học sinh."
          action={
            <Button type="primary" onClick={() => navigate('/portal')}>
              Về trang tổng quan
            </Button>
          }
        />
      </Space>
    );
  }

  const classes = classesQuery.data?.items ?? EMPTY_CLASSES;
  const loadedRecords = optionsQuery.data?.items ?? EMPTY_RECORDS;
  const myHealth = myHealthQuery.data ?? null;

  const homeroomClassIds =
    access.homeroomClassIds.length > 0
      ? access.homeroomClassIds
      : classes.filter((c) => c.homeroomTeacherId === user?.id).map((c) => c.id);

  const effectiveAccess =
    access.roleMode === 'HOMEROOM'
      ? { ...access, homeroomClassIds }
      : access;

  const effectiveSelectedStudentId = access.isPersonalOrChildScope
    ? (selectedChildId ?? routeStudentId ?? myHealth?.profile.studentId)
    : routeStudentId;

  const handleTabChange = (nextKey: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', nextKey);
    setSearchParams(next, { replace: true });
  };

  const handleQuickRecordVisit = (student: StudentHealthRecordDto) => {
    setQuickVisitStudent(student);
    handleTabChange('visits');
  };

  const tabItems = [
    {
      key: 'records',
      label:
        access.roleMode === 'GUARDIAN'
          ? 'Hồ sơ sức khỏe của con'
          : access.roleMode === 'STUDENT'
            ? 'Hồ sơ sức khỏe của em'
            : access.roleMode === 'HOMEROOM'
              ? 'Cảnh báo an toàn lớp chủ nhiệm'
              : 'Hồ sơ sức khỏe học sinh',
      children: (
        <HealthRecordsPanel
          access={effectiveAccess}
          academicYearId={activeYearId}
          classes={classes}
          selectedStudentId={effectiveSelectedStudentId}
          personalProfile={myHealth?.profile ?? null}
          personalLoading={myHealthQuery.isLoading}
          personalError={myHealthQuery.error}
          onQuickRecordVisit={access.canRecordClinicVisits ? handleQuickRecordVisit : undefined}
        />
      ),
    },
    ...(access.roleMode !== 'HOMEROOM'
      ? [
          {
            key: 'visits',
            label: access.isPersonalOrChildScope
              ? 'Lịch sử đến phòng y tế'
              : 'Sổ lượt đến phòng y tế',
            children: (
              <ClinicVisitsPanel
                access={effectiveAccess}
                academicYearId={activeYearId}
                classes={classes}
                studentOptions={loadedRecords}
                selectedStudentId={effectiveSelectedStudentId}
                personalVisits={myHealth?.visits}
                personalLoading={myHealthQuery.isLoading}
                personalError={myHealthQuery.error}
                quickVisitStudent={quickVisitStudent}
                onClearQuickVisitStudent={() => setQuickVisitStudent(null)}
              />
            ),
          },
          {
            key: 'periodic-bhyt',
            label: access.isPersonalOrChildScope
              ? 'Khám định kỳ & Thẻ BHYT'
              : 'Khám định kỳ & Thẻ BHYT',
            children: (
              <PeriodicCheckupAndBhytPanel
                access={effectiveAccess}
                academicYearId={activeYearId}
                classes={classes}
                studentOptions={loadedRecords}
                selectedStudentId={effectiveSelectedStudentId}
                personalHealth={myHealth}
                personalLoading={myHealthQuery.isLoading}
                personalError={myHealthQuery.error}
              />
            ),
          },
        ]
      : []),
    ...(access.canViewStatistics
      ? [
          {
            key: 'statistics',
            label: 'Thống kê BMI & Thị lực',
            children: <HealthStatisticsPanel academicYearId={activeYearId} />,
          },
        ]
      : []),
  ];

  const validTabKey = tabItems.some((t) => t.key === requestedTab) ? requestedTab : 'records';

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%', minWidth: 0 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: 12,
          width: '100%',
          minWidth: 0,
        }}
      >
        <div style={{ minWidth: 0 }}>
          <Space wrap align="center" size={8}>
            <Typography.Title
              level={2}
              style={{
                margin: 0,
                color: '#173B5B',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 10,
                fontSize: 22,
              }}
            >
              <HeartPulse size={24} color="#0B57D0" />
              <span>Y tế học đường &amp; Sức khỏe học sinh</span>
            </Typography.Title>
            <Tag color="blue">{access.roleDisplayLabel}</Tag>
          </Space>
          <div>
            <Typography.Text type="secondary">
              Quản lý hồ sơ sức khỏe, khám định kỳ đầu năm, sổ theo dõi lượt đến phòng y tế và thẻ BHYT (Căn cứ Thông tư liên tịch 13/2016/TTLT-BYT-BGDĐT).
            </Typography.Text>
          </div>
        </div>

        <Space wrap style={{ maxWidth: '100%' }}>
          {!access.isPersonalOrChildScope && (yearsQuery.data ?? []).length > 0 && (
            <Select
              aria-label="Chọn năm học y tế"
              style={{ width: 185, maxWidth: '100%' }}
              value={activeYearId}
              onChange={(val) => setSelectedYearId(val)}
              options={(yearsQuery.data ?? []).map((y) => ({
                value: y.id,
                label: `Năm học ${y.name}`,
              }))}
            />
          )}

          {access.roleMode === 'GUARDIAN' && loadedRecords.length > 1 && (
            <Select
              aria-label="Chọn con đã xác minh"
              style={{ width: 245, maxWidth: '100%' }}
              value={effectiveSelectedStudentId}
              onChange={(val) => setSelectedChildId(val)}
              options={loadedRecords.map((r) => ({
                value: r.studentId,
                label: `${r.fullName} (${r.className || r.studentCode})`,
              }))}
            />
          )}
        </Space>
      </div>

      {access.showSensitiveAuditBanner && (
        <Alert
          type="warning"
          showIcon
          icon={<ShieldAlert size={18} />}
          data-testid="sensitive-health-audit-banner"
          message={SENSITIVE_HEALTH_AUDIT_BANNER}
        />
      )}

      {access.roleMode === 'HOMEROOM' && (
        <Alert
          type="info"
          showIcon
          data-testid="homeroom-health-scope-banner"
          message={HOMEROOM_SCOPE_NOTICE}
        />
      )}

      <Tabs
        activeKey={validTabKey}
        onChange={handleTabChange}
        destroyOnHidden
        items={tabItems}
      />
    </Space>
  );
};
