import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Empty,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { Printer } from 'lucide-react';
import type { Teacher } from '@/types/academic';
import type { Principal } from '@/types/auth';
import type { LessonLogAccess } from './access';
import { lessonLogApi } from './api';
import { LessonSchedulePrintModal } from './LessonSchedulePrintModal';
import { buildTeachingSchedulePrintHtml } from './printHtml';
import {
  LESSON_DAYS,
  formatFriendlyLessonLogError,
  formatVnDate,
  getDayLabel,
  getDeliveryTypeColor,
  getDeliveryTypeLabel,
  getLessonSubjectName,
  getSessionColor,
  getSessionLabel,
  resolveLessonDateInWeek,
} from './labels';
import type { LessonWeekDto, TeachingScheduleRowDto } from './types';

export interface TeachingSchedulePanelProps {
  user: Principal | null;
  access: LessonLogAccess;
  academicYearName: string;
  termId?: number;
  termName: string;
  selectedWeek?: LessonWeekDto;
  teachers: Teacher[];
}

export const TeachingSchedulePanel: React.FC<TeachingSchedulePanelProps> = ({
  user,
  access,
  academicYearName,
  termId,
  termName,
  selectedWeek,
  teachers,
}) => {
  const canLookupOtherTeachers = access.isBgh || access.isGiaoVu;
  const [selectedTeacherId, setSelectedTeacherId] = useState<number | undefined>(undefined);
  const [printOpen, setPrintOpen] = useState<boolean>(false);

  const effectiveTeacherId = canLookupOtherTeachers
    ? (selectedTeacherId ?? (access.isTeacher ? user?.id : teachers[0]?.id))
    : user?.id;

  const selectedTeacherName = (() => {
    if (effectiveTeacherId && effectiveTeacherId === user?.id && user?.fullName) {
      return user.fullName;
    }
    const found = teachers.find((t) => t.id === effectiveTeacherId);
    return found?.fullName ?? user?.fullName ?? 'Giáo viên bộ môn';
  })();

  const scheduleQuery = useQuery({
    queryKey: [
      'lesson-logs',
      'teaching-schedule',
      termId,
      selectedWeek?.weekNumber,
      effectiveTeacherId,
    ],
    queryFn: () =>
      lessonLogApi.getTeachingSchedule({
        termId: termId!,
        weekNumber: selectedWeek?.weekNumber ?? 1,
        teacherId: canLookupOtherTeachers ? effectiveTeacherId : undefined,
        fromDate: selectedWeek?.startDate,
        toDate: selectedWeek?.endDate,
      }),
    enabled: Boolean(termId) && (!canLookupOtherTeachers || Boolean(effectiveTeacherId || user?.id)),
    retry: false,
  });

  const rows = (scheduleQuery.data ?? []).slice().sort((a, b) => {
    if (a.dayOfWeek !== b.dayOfWeek) return a.dayOfWeek - b.dayOfWeek;
    if (a.session !== b.session) return a.session === 'MORNING' ? -1 : 1;
    return a.periodNo - b.periodNo;
  });

  const printTeacherName = rows[0]?.teacherName || selectedTeacherName;

  const printHtml = buildTeachingSchedulePrintHtml({
    teacherName: printTeacherName,
    academicYearName,
    termName,
    week: selectedWeek,
    rows,
  });

  const columns: ColumnsType<TeachingScheduleRowDto> = [
    {
      title: 'Thứ / Ngày',
      key: 'day',
      width: 145,
      render: (_, r) => (
        <div>
          <strong>{getDayLabel(r.dayOfWeek)}</strong>
          <div style={{ fontSize: 12, color: '#64748B' }}>
            {formatVnDate(r.lessonDate || resolveLessonDateInWeek(selectedWeek, r.dayOfWeek))}
          </div>
        </div>
      ),
    },
    {
      title: 'Buổi - Tiết',
      key: 'slot',
      width: 135,
      render: (_, r) => (
        <Space size={4} wrap>
          <Tag color={getSessionColor(r.session)} style={{ margin: 0 }}>
            {getSessionLabel(r.session)}
          </Tag>
          <strong>Tiết {r.periodNo}</strong>
        </Space>
      ),
    },
    {
      title: 'Lớp / Phòng',
      key: 'class',
      width: 120,
      render: (_, r) => (
        <div>
          <strong>Lớp {r.className}</strong>
          {r.roomName && <div style={{ fontSize: 12, color: '#64748B' }}>Phòng {r.roomName}</div>}
        </div>
      ),
    },
    {
      title: 'Môn học',
      key: 'subject',
      width: 145,
      render: (_, r) => (
        <Space size={4} wrap>
          <span>{getLessonSubjectName(r.subjectId, r.subjectName)}</span>
          {r.deliveryType !== 'REGULAR' && (
            <Tag color={getDeliveryTypeColor(r.deliveryType)} style={{ margin: 0 }}>
              {getDeliveryTypeLabel(r.deliveryType)}
            </Tag>
          )}
        </Space>
      ),
    },
    {
      title: 'Tiết PPCT',
      dataIndex: 'ppctNumber',
      key: 'ppct',
      width: 95,
      align: 'center',
      render: (val: number | null) => (val != null ? <strong>{val}</strong> : '—'),
    },
    {
      title: 'Tên bài dạy theo PPCT / Kế hoạch bài dạy',
      dataIndex: 'lessonTitle',
      key: 'lessonTitle',
      render: (title: string) =>
        title ? (
          title
        ) : (
          <Typography.Text type="secondary" italic>
            Theo phân phối chương trình môn
          </Typography.Text>
        ),
    },
    {
      title: 'Ghi chú',
      dataIndex: 'notes',
      key: 'notes',
      width: 160,
      render: (val: string | null | undefined, r) =>
        val || (r.signed ? <Tag color="success">Đã ký SĐB</Tag> : '—'),
    },
  ];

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
            <Typography.Text strong>Giáo viên báo giảng:</Typography.Text>
            {canLookupOtherTeachers ? (
              <Select
                aria-label="Chọn giáo viên xem lịch báo giảng"
                style={{ width: 250, maxWidth: '100%' }}
                showSearch
                optionFilterProp="label"
                placeholder="Chọn giáo viên tra cứu lịch báo giảng"
                value={effectiveTeacherId}
                onChange={setSelectedTeacherId}
                options={teachers.map((t) => ({
                  value: t.id,
                  label: t.fullName,
                }))}
              />
            ) : (
              <Tag color="blue" style={{ fontSize: 13, padding: '2px 10px' }}>
                {printTeacherName}
              </Tag>
            )}
            <Typography.Text type="secondary" style={{ fontSize: 13 }}>
              Tổng cộng: <strong>{rows.length}</strong> tiết trong tuần
            </Typography.Text>
          </Space>

          <Button
            type="primary"
            style={{ minHeight: 36 }}
            icon={<Printer size={16} />}
            onClick={() => setPrintOpen(true)}
          >
            Xem bản in A4 / In lịch báo giảng
          </Button>
        </div>
      </Card>

      {scheduleQuery.error && (
        <Alert
          type="error"
          showIcon
          message="Không thể tải Lịch báo giảng tuần"
          description={formatFriendlyLessonLogError(scheduleQuery.error)}
          action={
            <Button size="small" type="primary" onClick={() => void scheduleQuery.refetch()}>
              Thử tải lại
            </Button>
          }
        />
      )}

      {!scheduleQuery.isLoading && !scheduleQuery.error && rows.length === 0 ? (
        <Card style={{ borderRadius: 8 }}>
          <Empty description="Chưa có tiết dạy nào trong lịch báo giảng tuần đang chọn." />
        </Card>
      ) : (
        rows.length > 0 && (
          <>
            <div className="sdb-schedule-desktop">
              <Card styles={{ body: { padding: 0 } }} style={{ borderRadius: 8, overflow: 'hidden' }}>
                <Table<TeachingScheduleRowDto>
                  rowKey={(r) => String(r.id)}
                  size="small"
                  bordered
                  pagination={false}
                  scroll={{ x: 860 }}
                  columns={columns}
                  dataSource={rows}
                />
              </Card>
            </div>

            <div className="sdb-schedule-mobile">
              {LESSON_DAYS.map((day) => {
                const dayRows = rows.filter((r) => r.dayOfWeek === day);
                if (dayRows.length === 0) return null;
                return (
                  <Card
                    key={day}
                    size="small"
                    title={`${getDayLabel(day)} (${formatVnDate(dayRows[0].lessonDate || resolveLessonDateInWeek(selectedWeek, day))})`}
                    style={{ marginBottom: 12, borderRadius: 8 }}
                  >
                    <Space direction="vertical" size={8} style={{ width: '100%' }}>
                      {dayRows.map((r) => (
                        <div
                          key={String(r.id)}
                          style={{
                            border: '1px solid #E2E8F0',
                            borderRadius: 6,
                            padding: 10,
                            wordBreak: 'break-word',
                          }}
                        >
                          <Space size={4} wrap>
                            <Tag color={getSessionColor(r.session)} style={{ margin: 0 }}>
                              {getSessionLabel(r.session)} · Tiết {r.periodNo}
                            </Tag>
                            <Tag color="geekblue" style={{ margin: 0 }}>
                              Lớp {r.className}
                            </Tag>
                            <Tag color="blue" style={{ margin: 0 }}>
                              {getLessonSubjectName(r.subjectId, r.subjectName)}
                            </Tag>
                          </Space>
                          <div style={{ marginTop: 4, fontWeight: 600 }}>
                            {r.ppctNumber ? `PPCT ${r.ppctNumber}: ` : ''}
                            {r.lessonTitle || 'Theo phân phối chương trình môn'}
                          </div>
                        </div>
                      ))}
                    </Space>
                  </Card>
                );
              })}
            </div>
          </>
        )
      )}

      <LessonSchedulePrintModal
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        printHtml={printHtml}
      />

      <style>{`
        .sdb-schedule-mobile { display: none; }
        @media (max-width: 767.98px) {
          .sdb-schedule-desktop { display: none; }
          .sdb-schedule-mobile { display: block; }
        }
      `}</style>
    </Space>
  );
};
