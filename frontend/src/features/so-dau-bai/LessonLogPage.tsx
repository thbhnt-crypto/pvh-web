import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Select, Space, Tabs, Typography } from 'antd';
import { BookOpenCheck } from 'lucide-react';
import { useAuth } from '@/context/useAuth';
import { computeLessonLogAccess } from './access';
import { lessonLogApi } from './api';
import { ClassLessonBookGrid } from './ClassLessonBookGrid';
import { LessonLogReviewStatsPanel } from './LessonLogReviewStatsPanel';
import { TeachingSchedulePanel } from './TeachingSchedulePanel';
import { TodayLessonsPanel } from './TodayLessonsPanel';
import { buildAcademicWeeks, formatFriendlyLessonLogError } from './labels';
import type { LessonLogTabKey } from './types';

export interface LessonLogPageProps {
  initialTab?: LessonLogTabKey;
}

export const LessonLogPage: React.FC<LessonLogPageProps> = ({ initialTab }) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const access = computeLessonLogAccess(user);

  const [selectedYearId, setSelectedYearId] = useState<number | undefined>(undefined);
  const [selectedTermId, setSelectedTermId] = useState<number | undefined>(undefined);
  const [selectedWeekNumber, setSelectedWeekNumber] = useState<number | undefined>(undefined);
  const [manualTab, setManualTab] = useState<LessonLogTabKey | undefined>(undefined);

  const yearsQuery = useQuery({
    queryKey: ['lesson-logs', 'academic-years'],
    queryFn: () => lessonLogApi.getAcademicYears(),
    enabled: access.canAccessModule,
    retry: false,
  });

  const activeYear =
    yearsQuery.data?.find((y) => y.id === selectedYearId) ??
    yearsQuery.data?.find((y) => y.isCurrent) ??
    yearsQuery.data?.[0];
  const effectiveYearId = activeYear?.id;

  const termsQuery = useQuery({
    queryKey: ['lesson-logs', 'terms', effectiveYearId],
    queryFn: () => lessonLogApi.getTerms(effectiveYearId!),
    enabled: access.canAccessModule && Boolean(effectiveYearId),
    retry: false,
  });

  const activeTerm =
    termsQuery.data?.find((t) => t.id === selectedTermId) ??
    termsQuery.data?.find((t) => t.isCurrent) ??
    termsQuery.data?.[0];
  const effectiveTermId = activeTerm?.id;

  const classesQuery = useQuery({
    queryKey: ['lesson-logs', 'classes', effectiveYearId],
    queryFn: () => lessonLogApi.getClasses(effectiveYearId!),
    enabled: access.canAccessModule && Boolean(effectiveYearId),
    retry: false,
  });

  const teachersQuery = useQuery({
    queryKey: ['lesson-logs', 'teachers'],
    queryFn: () => lessonLogApi.getTeachers(),
    enabled:
      access.canAccessModule &&
      (access.isBgh || access.isGiaoVu || access.canAssignSubstituteOrMakeup),
    retry: false,
  });

  const assignmentsQuery = useQuery({
    queryKey: ['lesson-logs', 'assignments', effectiveYearId, user?.id],
    queryFn: () =>
      lessonLogApi.getAssignments({
        academicYearId: effectiveYearId,
        teacherId: user?.id,
      }),
    enabled:
      access.canAccessModule &&
      Boolean(effectiveYearId) &&
      access.isTeacher &&
      !access.isBgh &&
      !access.isGiaoVu,
    retry: false,
  });

  if (!access.canAccessModule) {
    return (
      <div style={{ maxWidth: 760, margin: '16px auto', width: '100%' }}>
        <Alert
          type="warning"
          showIcon
          message="Không thuộc phạm vi truy cập Sổ đầu bài điện tử & Lịch báo giảng"
          description="Phân hệ Sổ đầu bài điện tử và Lịch báo giảng chỉ dành cho Ban Giám hiệu, Giáo vụ và Giáo viên giảng dạy của nhà trường. Vui lòng quay về Bàn làm việc hoặc mở Thời khóa biểu để xem lịch học."
          action={
            <Button
              type="primary"
              style={{ minHeight: 36 }}
              onClick={() => navigate('/portal')}
            >
              Quay về Bàn làm việc
            </Button>
          }
        />
      </div>
    );
  }

  const weeks = buildAcademicWeeks(activeTerm?.startDate, activeTerm?.endDate);
  const activeWeek =
    weeks.find((w) => w.weekNumber === selectedWeekNumber) ??
    weeks.find((w) => w.isCurrent) ??
    weeks[weeks.length - 1];

  const availableTabKeys: LessonLogTabKey[] = [];
  if (access.canRecordOwnPeriods) {
    availableTabKeys.push('today');
  }
  if (access.canViewClassRegister) {
    availableTabKeys.push('class-register');
  }
  availableTabKeys.push('teaching-schedule');
  if (access.canViewStats) {
    availableTabKeys.push('review-stats');
  }

  const queryTab = searchParams.get('tab') as LessonLogTabKey | null;
  const preferredTab =
    manualTab ??
    (initialTab && availableTabKeys.includes(initialTab) ? initialTab : undefined) ??
    (queryTab && availableTabKeys.includes(queryTab) ? queryTab : undefined) ??
    (access.canRecordOwnPeriods
      ? 'today'
      : access.canViewStats
        ? 'review-stats'
        : 'class-register');

  const activeTab: LessonLogTabKey = availableTabKeys.includes(preferredTab)
    ? preferredTab
    : availableTabKeys[0];

  const metadataError = yearsQuery.error ?? termsQuery.error ?? classesQuery.error;

  return (
    <Space
      className="pvh-lesson-log-page"
      direction="vertical"
      size="large"
      style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'hidden' }}
    >
      <style>{`
        .pvh-lesson-log-page .ant-card-head-wrapper {
          flex-wrap: wrap;
          gap: 8px;
        }
        .pvh-lesson-log-page .ant-card-head-title,
        .pvh-lesson-log-page .ant-card-extra {
          white-space: normal;
          min-width: 0;
          max-width: 100%;
        }
        .pvh-lesson-log-page .ant-tabs-nav {
          max-width: 100%;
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
        <div style={{ minWidth: 0 }}>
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
            Sổ đầu bài điện tử & Lịch báo giảng
          </Typography.Title>
          <Typography.Text type="secondary">
            Ghi bài dạy theo Phân phối chương trình, đồng bộ học sinh vắng, xếp loại & ký xác nhận tiết dạy, duyệt khóa tuần và in Lịch báo giảng A4.
          </Typography.Text>
        </div>

        <Space wrap style={{ maxWidth: '100%' }}>
          <Select
            aria-label="Chọn năm học sổ đầu bài"
            style={{ width: 165, maxWidth: '100%' }}
            placeholder="Năm học"
            value={effectiveYearId}
            onChange={(val) => {
              setSelectedYearId(val);
              setSelectedTermId(undefined);
              setSelectedWeekNumber(undefined);
            }}
            options={(yearsQuery.data ?? []).map((y) => ({
              value: y.id,
              label: `NH ${y.name}`,
            }))}
          />
          <Select
            aria-label="Chọn học kỳ sổ đầu bài"
            style={{ width: 160, maxWidth: '100%' }}
            placeholder="Học kỳ"
            value={effectiveTermId}
            onChange={(val) => {
              setSelectedTermId(val);
              setSelectedWeekNumber(undefined);
            }}
            options={(termsQuery.data ?? []).map((t) => ({
              value: t.id,
              label: t.name,
            }))}
          />
          <Select
            aria-label="Chọn tuần học sổ đầu bài"
            style={{ width: 245, maxWidth: '100%' }}
            placeholder="Chọn tuần học"
            value={activeWeek?.weekNumber}
            onChange={setSelectedWeekNumber}
            options={weeks.map((w) => ({
              value: w.weekNumber,
              label: w.label,
            }))}
          />
        </Space>
      </div>

      {metadataError && (
        <Alert
          type="error"
          showIcon
          message="Không thể tải thông tin năm học / học kỳ / lớp học"
          description={formatFriendlyLessonLogError(metadataError)}
          action={
            <Button
              size="small"
              type="primary"
              onClick={() => {
                void yearsQuery.refetch();
                void termsQuery.refetch();
                void classesQuery.refetch();
              }}
            >
              Thử tải lại
            </Button>
          }
        />
      )}

      <Tabs
        activeKey={activeTab}
        onChange={(key) => setManualTab(key as LessonLogTabKey)}
        items={[
          ...(access.canRecordOwnPeriods
            ? [
                {
                  key: 'today',
                  label: 'Tiết dạy hôm nay',
                  children: (
                    <TodayLessonsPanel
                      user={user}
                      access={access}
                      academicYearId={effectiveYearId}
                      termId={effectiveTermId}
                      selectedWeek={activeWeek}
                    />
                  ),
                },
              ]
            : []),
          ...(access.canViewClassRegister
            ? [
                {
                  key: 'class-register',
                  label: 'Sổ đầu bài lớp',
                  children: (
                    <ClassLessonBookGrid
                      user={user}
                      access={access}
                      academicYearId={effectiveYearId}
                      termId={effectiveTermId}
                      selectedWeek={activeWeek}
                      classes={classesQuery.data ?? []}
                      teachers={teachersQuery.data ?? []}
                      teacherAssignments={assignmentsQuery.data ?? []}
                    />
                  ),
                },
              ]
            : []),
          {
            key: 'teaching-schedule',
            label: 'Lịch báo giảng tuần',
            children: (
              <TeachingSchedulePanel
                user={user}
                access={access}
                academicYearName={activeYear?.name ?? '2026-2027'}
                termId={effectiveTermId}
                termName={activeTerm?.name ?? 'Học kỳ I'}
                selectedWeek={activeWeek}
                teachers={teachersQuery.data ?? []}
              />
            ),
          },
          ...(access.canViewStats
            ? [
                {
                  key: 'review-stats',
                  label: 'Duyệt tuần & Thống kê',
                  children: (
                    <LessonLogReviewStatsPanel
                      termId={effectiveTermId}
                      selectedWeek={activeWeek}
                      canApproveAndUnlock={access.canApproveAndUnlockWeek}
                    />
                  ),
                },
              ]
            : []),
        ]}
      />
    </Space>
  );
};
