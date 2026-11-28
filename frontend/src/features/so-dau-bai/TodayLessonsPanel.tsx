import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Empty,
  Select,
  Space,
  Statistic,
  Tag,
  Typography,
} from 'antd';
import { BookOpenCheck, CalendarDays, Edit3, Lock } from 'lucide-react';
import type { Principal } from '@/types/auth';
import { canEditLessonEntry, type LessonLogAccess } from './access';
import { lessonLogApi } from './api';
import { LessonEntryDrawerModal } from './LessonEntryDrawerModal';
import {
  DEFAULT_TODAY_VN_ISO,
  LESSON_DAYS,
  formatFriendlyLessonLogError,
  formatVnDate,
  formatVnDateTime,
  formatVnShortDate,
  getAbsenceTypeColor,
  getAbsenceTypeLabel,
  getDayLabel,
  getDeliveryTypeColor,
  getDeliveryTypeLabel,
  getEntryStatusColor,
  getEntryStatusLabel,
  getLessonSubjectName,
  getPeriodTimeRange,
  getRatingColor,
  getRatingLabel,
  getSessionColor,
  getSessionLabel,
  resolveLessonDateInWeek,
} from './labels';
import type { LessonLogEntryDto, LessonWeekDto } from './types';

export interface TodayLessonsPanelProps {
  user: Principal | null;
  access: LessonLogAccess;
  academicYearId?: number;
  termId?: number;
  selectedWeek?: LessonWeekDto;
}

export const TodayLessonsPanel: React.FC<TodayLessonsPanelProps> = ({
  user,
  access,
  academicYearId,
  termId,
  selectedWeek,
}) => {
  const queryClient = useQueryClient();
  const currentScopeKey = `${termId ?? 0}-${selectedWeek?.weekNumber ?? 0}`;
  const [dateState, setDateState] = useState<{ scopeKey: string; date: string }>({
    scopeKey: '',
    date: 'ALL_WEEK_OR_AUTO',
  });
  const selectedDate =
    dateState.scopeKey === currentScopeKey ? dateState.date : 'ALL_WEEK_OR_AUTO';
  const setSelectedDate = (nextDate: string) => {
    setDateState({ scopeKey: currentScopeKey, date: nextDate });
  };
  const [editingEntry, setEditingEntry] = useState<LessonLogEntryDto | null>(null);

  const myLessonsQuery = useQuery({
    queryKey: [
      'lesson-logs',
      'my-lessons',
      user?.id,
      termId,
      selectedWeek?.weekNumber,
      selectedWeek?.startDate,
      selectedWeek?.endDate,
    ],
    queryFn: () =>
      lessonLogApi.getMyLessons({
        termId: termId!,
        weekNumber: selectedWeek?.weekNumber,
        fromDate: selectedWeek?.startDate,
        toDate: selectedWeek?.endDate,
      }),
    enabled: Boolean(termId) && access.canAccessModule,
    retry: false,
  });

  const allWeekLessons = (myLessonsQuery.data ?? []).slice().sort((a, b) => {
    if (a.lessonDate !== b.lessonDate) return a.lessonDate.localeCompare(b.lessonDate);
    if (a.dayOfWeek !== b.dayOfWeek) return a.dayOfWeek - b.dayOfWeek;
    if (a.session !== b.session) return a.session === 'MORNING' ? -1 : 1;
    return a.periodNo - b.periodNo;
  });

  const weekDayOptions = LESSON_DAYS.map((dow) => {
    const iso = resolveLessonDateInWeek(selectedWeek, dow);
    return {
      value: iso,
      label: `${getDayLabel(dow)} (${formatVnShortDate(iso)})`,
    };
  });

  // Mặc định chọn ngày hôm nay nếu có tiết hoặc thuộc tuần đang chọn; nếu không tự chọn ngày đầu tiên có tiết dạy
  const effectiveDate = (() => {
    if (selectedDate !== 'ALL_WEEK_OR_AUTO') return selectedDate;
    if (allWeekLessons.some((l) => l.lessonDate === DEFAULT_TODAY_VN_ISO)) {
      return DEFAULT_TODAY_VN_ISO;
    }
    if (allWeekLessons.length > 0 && allWeekLessons[0].lessonDate) {
      return allWeekLessons[0].lessonDate;
    }
    if (
      selectedWeek &&
      DEFAULT_TODAY_VN_ISO >= selectedWeek.startDate &&
      DEFAULT_TODAY_VN_ISO <= selectedWeek.endDate
    ) {
      return DEFAULT_TODAY_VN_ISO;
    }
    return weekDayOptions[0]?.value ?? DEFAULT_TODAY_VN_ISO;
  })();

  const displayedLessons =
    effectiveDate === 'ALL'
      ? allWeekLessons
      : allWeekLessons.filter((item) => item.lessonDate === effectiveDate);

  const signedCount = displayedLessons.filter((e) => e.signed).length;
  const unrecordedCount = displayedLessons.filter((e) => !e.signed).length;
  const subOrMakeupCount = displayedLessons.filter((e) => e.deliveryType !== 'REGULAR').length;

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%', minWidth: 0 }}>
      <Card size="small" style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}>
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
            <CalendarDays size={18} color="#173B5B" />
            <Typography.Text strong>Ngày giảng dạy:</Typography.Text>
            <Select
              aria-label="Chọn ngày giảng dạy"
              style={{ width: 240, maxWidth: '100%' }}
              value={effectiveDate}
              onChange={setSelectedDate}
              options={[
                ...weekDayOptions,
                { value: 'ALL', label: 'Tất cả các ngày trong tuần' },
              ]}
            />
          </Space>

          <Space wrap size="large">
            <Statistic
              title="Số tiết hiển thị"
              value={displayedLessons.length}
              valueStyle={{ fontSize: 18 }}
            />
            <Statistic
              title="Đã ký xác nhận"
              value={signedCount}
              valueStyle={{ fontSize: 18, color: '#15803D' }}
            />
            <Statistic
              title="Chưa ký sổ"
              value={unrecordedCount}
              valueStyle={{ fontSize: 18, color: unrecordedCount > 0 ? '#DC2626' : '#15803D' }}
            />
            {subOrMakeupCount > 0 && (
              <Statistic
                title="Dạy thay / Dạy bù"
                value={subOrMakeupCount}
                valueStyle={{ fontSize: 18, color: '#7C3AED' }}
              />
            )}
          </Space>
        </div>
      </Card>

      {myLessonsQuery.error && (
        <Alert
          type="error"
          showIcon
          message="Không thể tải danh sách tiết dạy của giáo viên"
          description={formatFriendlyLessonLogError(myLessonsQuery.error)}
          action={
            <Button
              size="small"
              type="primary"
              onClick={() => void myLessonsQuery.refetch()}
            >
              Thử tải lại
            </Button>
          }
        />
      )}

      {!myLessonsQuery.isLoading && !myLessonsQuery.error && displayedLessons.length === 0 && (
        <Card style={{ borderRadius: 8 }}>
          <Empty description="Không có tiết giảng dạy nào trong ngày đang chọn.">
            {allWeekLessons.length > 0 && effectiveDate !== 'ALL' && (
              <Button type="primary" onClick={() => setSelectedDate('ALL')}>
                Xem toàn bộ {allWeekLessons.length} tiết trong tuần
              </Button>
            )}
          </Empty>
        </Card>
      )}

      <Space direction="vertical" size={12} style={{ width: '100%' }}>
        {displayedLessons.map((entry) => {
          const editable = canEditLessonEntry(user, access, entry);
          return (
            <Card
              key={entry.id}
              data-testid={`today-lesson-card-${entry.id}`}
              size="small"
              style={{
                borderRadius: 8,
                border: entry.signed ? '1px solid #BBF7D0' : '1px solid #CBD5E1',
                background: entry.signed ? '#F0FDF4' : '#FFFFFF',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  flexWrap: 'wrap',
                  gap: 12,
                }}
              >
                <div style={{ flex: '1 1 320px', minWidth: 0 }}>
                  <Space size={6} wrap style={{ marginBottom: 6 }}>
                    <Tag color={getSessionColor(entry.session)} style={{ margin: 0, fontWeight: 600 }}>
                      {getDayLabel(entry.dayOfWeek)} ({formatVnDate(entry.lessonDate)}) ·{' '}
                      {getSessionLabel(entry.session)} · Tiết {entry.periodNo}
                    </Tag>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      {getPeriodTimeRange(entry.session, entry.periodNo)}
                    </Typography.Text>
                    <Tag color="geekblue" style={{ margin: 0, fontWeight: 600 }}>
                      Lớp {entry.className}
                    </Tag>
                    <Tag color="blue" style={{ margin: 0 }}>
                      {getLessonSubjectName(entry.subjectId, entry.subjectName)}
                    </Tag>
                    <Tag color={getDeliveryTypeColor(entry.deliveryType)} style={{ margin: 0 }}>
                      {getDeliveryTypeLabel(entry.deliveryType)}
                    </Tag>
                    <Tag color={getEntryStatusColor(entry)} style={{ margin: 0 }}>
                      {getEntryStatusLabel(entry)}
                    </Tag>
                  </Space>

                  <div style={{ marginTop: 4 }}>
                    <Typography.Text strong>
                      {entry.ppctNumber ? `Tiết PPCT ${entry.ppctNumber}: ` : ''}
                      {entry.lessonTitle || 'Chưa ghi tên bài dạy'}
                    </Typography.Text>
                  </div>

                  <div style={{ marginTop: 4, fontSize: 13, color: '#475569' }}>
                    <span>
                      Sĩ số có mặt: <strong>{entry.presentCount}/{entry.totalStudents}</strong>
                    </span>
                    {entry.absentStudents.length > 0 && (
                      <span style={{ marginLeft: 8 }}>
                        · HS vắng:{' '}
                        {entry.absentStudents.map((st) => (
                          <Tag
                            key={st.studentId}
                            color={getAbsenceTypeColor(st.absenceType)}
                            style={{ marginInlineEnd: 4 }}
                          >
                            {st.studentName} ({getAbsenceTypeLabel(st.absenceType)})
                          </Tag>
                        ))}
                      </span>
                    )}
                  </div>

                  {(entry.comment || entry.rating) && (
                    <div style={{ marginTop: 4, fontSize: 13 }}>
                      {entry.rating && (
                        <Tag color={getRatingColor(entry.rating)} style={{ marginInlineEnd: 8 }}>
                          {getRatingLabel(entry.rating)}
                        </Tag>
                      )}
                      {entry.comment && (
                        <Typography.Text type="secondary">Nhận xét: {entry.comment}</Typography.Text>
                      )}
                    </div>
                  )}

                  {entry.signed && (
                    <div style={{ marginTop: 4, fontSize: 12, color: '#15803D' }}>
                      <BookOpenCheck
                        size={13}
                        style={{ verticalAlign: 'middle', marginRight: 4 }}
                      />
                      Giáo viên ký: <strong>{entry.signedByName || entry.actualTeacherName}</strong>
                      {entry.signedAt ? ` · Lúc ${formatVnDateTime(entry.signedAt)}` : ''}
                    </div>
                  )}
                </div>

                <Space wrap>
                  {entry.weekLocked && editable ? (
                    <Button
                      style={{ minHeight: 36 }}
                      icon={<Lock size={15} />}
                      onClick={() => setEditingEntry(entry)}
                    >
                      Yêu cầu mở khóa tuần
                    </Button>
                  ) : editable ? (
                    <Button
                      type="primary"
                      style={{ minHeight: 36 }}
                      icon={<Edit3 size={15} />}
                      onClick={() => setEditingEntry(entry)}
                    >
                      Ghi & Ký sổ đầu bài
                    </Button>
                  ) : (
                    <Button style={{ minHeight: 36 }} onClick={() => setEditingEntry(entry)}>
                      Xem chi tiết
                    </Button>
                  )}
                </Space>
              </div>
            </Card>
          );
        })}
      </Space>

      <LessonEntryDrawerModal
        open={Boolean(editingEntry)}
        entry={editingEntry}
        academicYearId={academicYearId}
        termId={termId}
        weekNumber={selectedWeek?.weekNumber}
        canEdit={editingEntry ? canEditLessonEntry(user, access, editingEntry) : false}
        onClose={() => setEditingEntry(null)}
        onSaved={() => {
          void queryClient.invalidateQueries({ queryKey: ['lesson-logs'] });
        }}
        onUnlockRequested={() => {
          void queryClient.invalidateQueries({ queryKey: ['lesson-logs'] });
        }}
      />
    </Space>
  );
};
