import React, { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Empty,
  Input,
  Modal,
  Popconfirm,
  Radio,
  Select,
  Space,
  Tag,
  Typography,
  message,
} from 'antd';
import { CheckCircle2, Edit3, Lock, Unlock, UserCheck } from 'lucide-react';
import type { Assignment, SchoolClass, Teacher } from '@/types/academic';
import type { Principal } from '@/types/auth';
import { canEditLessonEntry, type LessonLogAccess } from './access';
import { lessonLogApi } from './api';
import { LessonEntryDrawerModal } from './LessonEntryDrawerModal';
import {
  LESSON_DAYS,
  formatFriendlyLessonLogError,
  formatVnDate,
  formatVnDateTime,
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
  getWeekApprovalColor,
  getWeekApprovalLabel,
  resolveLessonDateInWeek,
} from './labels';
import type { LessonLogEntryDto, LessonWeekDto } from './types';

export interface ClassLessonBookGridProps {
  user: Principal | null;
  access: LessonLogAccess;
  academicYearId?: number;
  termId?: number;
  selectedWeek?: LessonWeekDto;
  classes: SchoolClass[];
  teachers: Teacher[];
  teacherAssignments?: Assignment[];
}

export const ClassLessonBookGrid: React.FC<ClassLessonBookGridProps> = ({
  user,
  access,
  academicYearId,
  termId,
  selectedWeek,
  classes,
  teachers,
  teacherAssignments = [],
}) => {
  const queryClient = useQueryClient();
  const actionLockRef = useRef(false);

  // Lọc danh sách lớp theo vai trò: BGH/Giáo vụ xem đủ 12 lớp; GVCN mặc định lớp chủ nhiệm; GVBM xem các lớp mình dạy
  const permittedClasses = (() => {
    if (access.isBgh || access.isGiaoVu) return classes;
    const allowedIds = new Set<number>([
      ...access.homeroomClassIds,
      ...teacherAssignments.map((a) => a.classId),
      ...classes.filter((c) => c.homeroomTeacherId === user?.id).map((c) => c.id),
    ]);
    if (allowedIds.size === 0) return classes;
    const filtered = classes.filter((c) => allowedIds.has(c.id));
    return filtered.length > 0 ? filtered : classes;
  })();

  const defaultClassId = (() => {
    const homeroomMatch = permittedClasses.find(
      (c) => c.homeroomTeacherId === user?.id || access.homeroomClassIds.includes(c.id)
    );
    if (homeroomMatch) return homeroomMatch.id;
    const class12A1 = permittedClasses.find((c) => c.name === '12A1');
    return class12A1?.id ?? permittedClasses[0]?.id;
  })();

  const [selectedClassId, setSelectedClassId] = useState<number | undefined>(undefined);
  const activeClassId =
    selectedClassId && permittedClasses.some((c) => c.id === selectedClassId)
      ? selectedClassId
      : defaultClassId;

  const [editingEntry, setEditingEntry] = useState<LessonLogEntryDto | null>(null);
  const [substitutingEntry, setSubstitutingEntry] = useState<LessonLogEntryDto | null>(null);
  const [subTeacherId, setSubTeacherId] = useState<number | undefined>(undefined);
  const [subDeliveryType, setSubDeliveryType] = useState<'SUBSTITUTE' | 'MAKEUP'>('SUBSTITUTE');
  const [subReason, setSubReason] = useState<string>('');
  const [busyAction, setBusyAction] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const registerQuery = useQuery({
    queryKey: [
      'lesson-logs',
      'class-register',
      activeClassId,
      termId,
      selectedWeek?.weekNumber,
      selectedWeek?.startDate,
      selectedWeek?.endDate,
    ],
    queryFn: () =>
      lessonLogApi.getClassRegister({
        classId: activeClassId!,
        termId: termId!,
        weekNumber: selectedWeek?.weekNumber ?? 1,
        fromDate: selectedWeek?.startDate,
        toDate: selectedWeek?.endDate,
      }),
    enabled: Boolean(activeClassId) && Boolean(termId) && access.canViewClassRegister,
    retry: false,
  });

  const registerData = registerQuery.data;
  const entries = (registerData?.entries ?? []).slice().sort((a, b) => {
    if (a.dayOfWeek !== b.dayOfWeek) return a.dayOfWeek - b.dayOfWeek;
    if (a.session !== b.session) return a.session === 'MORNING' ? -1 : 1;
    return a.periodNo - b.periodNo;
  });
  const approval = registerData?.approval;
  const isWeekLocked =
    approval?.status === 'APPROVED' || approval?.status === 'UNLOCK_REQUESTED';

  const handleApproveWeek = async () => {
    if (!activeClassId || !selectedWeek || actionLockRef.current) return;
    actionLockRef.current = true;
    setBusyAction(true);
    setActionError(null);
    try {
      await lessonLogApi.approveClassWeek({
        termId,
        weekNumber: selectedWeek.weekNumber,
        classId: activeClassId,
      });
      void message.success(
        `Đã duyệt khóa sổ đầu bài tuần ${selectedWeek.weekNumber} của lớp ${registerData?.className ?? ''}.`
      );
      void queryClient.invalidateQueries({ queryKey: ['lesson-logs'] });
    } catch (err) {
      setActionError(formatFriendlyLessonLogError(err));
    } finally {
      actionLockRef.current = false;
      setBusyAction(false);
    }
  };

  const handleUnlockWeek = async () => {
    if (!activeClassId || !selectedWeek || actionLockRef.current) return;
    actionLockRef.current = true;
    setBusyAction(true);
    setActionError(null);
    try {
      await lessonLogApi.unlockClassWeek({
        termId,
        weekNumber: selectedWeek.weekNumber,
        classId: activeClassId,
        reason: 'Giáo vụ / Ban Giám hiệu mở khóa để giáo viên bổ sung sổ đầu bài',
      });
      void message.success(
        `Đã mở khóa sổ đầu bài tuần ${selectedWeek.weekNumber} của lớp ${registerData?.className ?? ''}.`
      );
      void queryClient.invalidateQueries({ queryKey: ['lesson-logs'] });
    } catch (err) {
      setActionError(formatFriendlyLessonLogError(err));
    } finally {
      actionLockRef.current = false;
      setBusyAction(false);
    }
  };

  const handleAssignSubstitute = async () => {
    if (!substitutingEntry || !subTeacherId || actionLockRef.current) return;
    actionLockRef.current = true;
    setBusyAction(true);
    setActionError(null);
    try {
      await lessonLogApi.assignSubstituteOrMakeup(substitutingEntry.id, {
        actualTeacherId: subTeacherId,
        deliveryType: subDeliveryType,
        reason: subReason.trim() || undefined,
      });
      void message.success(
        `Đã phân công ${getDeliveryTypeLabel(subDeliveryType).toLowerCase()} tiết ${substitutingEntry.periodNo} lớp ${substitutingEntry.className}.`
      );
      setSubstitutingEntry(null);
      void queryClient.invalidateQueries({ queryKey: ['lesson-logs'] });
    } catch (err) {
      setActionError(formatFriendlyLessonLogError(err));
    } finally {
      actionLockRef.current = false;
      setBusyAction(false);
    }
  };

  // Tính rowSpan cho cột Thứ / Ngày trên bảng sổ giấy truyền thống
  const dayCounts = new Map<number, number>();
  const seenDays = new Set<number>();
  for (const e of entries) {
    dayCounts.set(e.dayOfWeek, (dayCounts.get(e.dayOfWeek) ?? 0) + 1);
  }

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
            <Typography.Text strong>Lớp học:</Typography.Text>
            <Select
              aria-label="Chọn lớp xem sổ đầu bài"
              style={{ width: 170, maxWidth: '100%' }}
              showSearch
              optionFilterProp="label"
              value={activeClassId}
              onChange={setSelectedClassId}
              options={permittedClasses.map((c) => ({
                value: c.id,
                label: `Lớp ${c.name}`,
              }))}
            />
            {approval && (
              <>
                <Tag color={getWeekApprovalColor(approval.status)}>
                  {getWeekApprovalLabel(approval.status)}
                </Tag>
                <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                  Đã ký: <strong>{approval.signedPeriods}/{approval.totalPeriods}</strong> tiết · Chưa
                  ghi: <strong>{approval.unrecordedPeriods}</strong> tiết
                </Typography.Text>
              </>
            )}
          </Space>

          {access.canApproveAndUnlockWeek && activeClassId && selectedWeek && (
            <Space wrap>
              {!isWeekLocked ? (
                <Popconfirm
                  title={`Duyệt và khóa sổ đầu bài tuần ${selectedWeek.weekNumber} của lớp ${registerData?.className ?? ''}?`}
                  onConfirm={() => void handleApproveWeek()}
                >
                  <Button
                    type="primary"
                    icon={<CheckCircle2 size={15} />}
                    loading={busyAction}
                    style={{ minHeight: 36 }}
                  >
                    Duyệt khóa sổ tuần
                  </Button>
                </Popconfirm>
              ) : (
                <Popconfirm
                  title={`Mở khóa lại sổ đầu bài tuần ${selectedWeek.weekNumber} của lớp ${registerData?.className ?? ''}?`}
                  onConfirm={() => void handleUnlockWeek()}
                >
                  <Button
                    icon={<Unlock size={15} />}
                    loading={busyAction}
                    style={{ minHeight: 36 }}
                  >
                    Mở khóa sổ tuần
                  </Button>
                </Popconfirm>
              )}
            </Space>
          )}
        </div>
      </Card>

      {actionError && (
        <Alert
          type="error"
          showIcon
          closable
          onClose={() => setActionError(null)}
          message={actionError}
        />
      )}

      {registerQuery.error && (
        <Alert
          type="error"
          showIcon
          message="Không thể tải Sổ đầu bài lớp"
          description={formatFriendlyLessonLogError(registerQuery.error)}
          action={
            <Button
              size="small"
              type="primary"
              onClick={() => void registerQuery.refetch()}
            >
              Thử tải lại
            </Button>
          }
        />
      )}

      {!registerQuery.isLoading && !registerQuery.error && entries.length === 0 && (
        <Card style={{ borderRadius: 8 }}>
          <Empty description="Chưa có tiết học nào trong sổ đầu bài tuần này của lớp đang chọn." />
        </Card>
      )}

      {entries.length > 0 && (
        <div className="sdb-register-container" style={{ width: '100%', minWidth: 0 }}>
          {/* Bảng dạng sổ giấy truyền thống cho màn hình máy tính (>= 768px) */}
          <div className="sdb-desktop-paper-table" style={{ overflowX: 'auto' }}>
            <table
              data-testid="class-lesson-paper-table"
              style={{
                width: '100%',
                minWidth: 960,
                borderCollapse: 'collapse',
                border: '1px solid #94A3B8',
                background: '#FFFFFF',
                fontSize: 13,
              }}
            >
              <thead>
                <tr style={{ background: '#173B5B', color: '#FFFFFF' }}>
                  <th style={{ padding: '10px 8px', border: '1px solid #64748B', width: 105 }}>
                    Thứ / Ngày
                  </th>
                  <th style={{ padding: '10px 8px', border: '1px solid #64748B', width: 105 }}>
                    Buổi - Tiết
                  </th>
                  <th style={{ padding: '10px 8px', border: '1px solid #64748B', width: 115 }}>
                    Môn học
                  </th>
                  <th style={{ padding: '10px 6px', border: '1px solid #64748B', width: 72 }}>
                    Tiết PPCT
                  </th>
                  <th style={{ padding: '10px 8px', border: '1px solid #64748B' }}>
                    Tên bài dạy / Nội dung
                  </th>
                  <th style={{ padding: '10px 8px', border: '1px solid #64748B', width: 150 }}>
                    Sĩ số / HS vắng
                  </th>
                  <th style={{ padding: '10px 8px', border: '1px solid #64748B', width: 170 }}>
                    Nhận xét của GV
                  </th>
                  <th style={{ padding: '10px 8px', border: '1px solid #64748B', width: 125 }}>
                    Xếp loại (A/B/C/D)
                  </th>
                  <th style={{ padding: '10px 8px', border: '1px solid #64748B', width: 185 }}>
                    Giáo viên ký
                  </th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => {
                  const firstOfDay = !seenDays.has(entry.dayOfWeek);
                  if (firstOfDay) seenDays.add(entry.dayOfWeek);
                  const rowSpan = firstOfDay ? (dayCounts.get(entry.dayOfWeek) ?? 1) : 0;
                  const canEditRow = canEditLessonEntry(user, access, entry);

                  return (
                    <tr
                      key={entry.id}
                      data-testid={`paper-row-${entry.id}`}
                      style={{
                        background: entry.signed ? '#FFFFFF' : '#FFFDF7',
                      }}
                    >
                      {firstOfDay && (
                        <td
                          rowSpan={rowSpan}
                          style={{
                            padding: '8px 6px',
                            border: '1px solid #CBD5E1',
                            textAlign: 'center',
                            verticalAlign: 'middle',
                            background: '#F8FAFC',
                            fontWeight: 700,
                            color: '#173B5B',
                          }}
                        >
                          <div>{getDayLabel(entry.dayOfWeek)}</div>
                          <div style={{ fontSize: 12, fontWeight: 500, color: '#64748B' }}>
                            {formatVnDate(
                              entry.lessonDate || resolveLessonDateInWeek(selectedWeek, entry.dayOfWeek)
                            )}
                          </div>
                        </td>
                      )}

                      <td
                        style={{
                          padding: '8px 6px',
                          border: '1px solid #CBD5E1',
                          textAlign: 'center',
                        }}
                      >
                        <Tag
                          color={getSessionColor(entry.session)}
                          style={{ margin: 0, fontSize: 11 }}
                        >
                          {getSessionLabel(entry.session)}
                        </Tag>
                        <div style={{ fontWeight: 600, marginTop: 2 }}>Tiết {entry.periodNo}</div>
                      </td>

                      <td style={{ padding: '8px', border: '1px solid #CBD5E1' }}>
                        <div style={{ fontWeight: 600 }}>
                          {getLessonSubjectName(entry.subjectId, entry.subjectName)}
                        </div>
                        {entry.deliveryType !== 'REGULAR' && (
                          <Tag
                            color={getDeliveryTypeColor(entry.deliveryType)}
                            style={{ margin: '4px 0 0 0', fontSize: 11 }}
                          >
                            {getDeliveryTypeLabel(entry.deliveryType)}
                          </Tag>
                        )}
                      </td>

                      <td
                        style={{
                          padding: '8px 6px',
                          border: '1px solid #CBD5E1',
                          textAlign: 'center',
                          fontWeight: 600,
                        }}
                      >
                        {entry.ppctNumber ?? '—'}
                      </td>

                      <td style={{ padding: '8px', border: '1px solid #CBD5E1' }}>
                        {entry.lessonTitle ? (
                          <span>{entry.lessonTitle}</span>
                        ) : (
                          <Typography.Text type="secondary" italic>
                            Chưa ghi tên bài dạy
                          </Typography.Text>
                        )}
                      </td>

                      <td style={{ padding: '8px', border: '1px solid #CBD5E1', fontSize: 12 }}>
                        <div>
                          Có mặt: <strong>{entry.presentCount}/{entry.totalStudents}</strong>
                        </div>
                        {entry.absentStudents.length === 0 ? (
                          <span style={{ color: '#15803D' }}>Vắng: 0</span>
                        ) : (
                          <div style={{ marginTop: 2 }}>
                            {entry.absentStudents.map((st) => (
                              <div key={st.studentId}>
                                • {st.studentName} ({getAbsenceTypeLabel(st.absenceType)})
                              </div>
                            ))}
                          </div>
                        )}
                      </td>

                      <td style={{ padding: '8px', border: '1px solid #CBD5E1', fontSize: 12 }}>
                        {entry.comment || '—'}
                      </td>

                      <td
                        style={{
                          padding: '8px 6px',
                          border: '1px solid #CBD5E1',
                          textAlign: 'center',
                        }}
                      >
                        {entry.rating ? (
                          <Tag color={getRatingColor(entry.rating)} style={{ margin: 0 }}>
                            {getRatingLabel(entry.rating)}
                          </Tag>
                        ) : (
                          <span style={{ color: '#94A3B8' }}>—</span>
                        )}
                      </td>

                      <td style={{ padding: '8px', border: '1px solid #CBD5E1' }}>
                        <Space direction="vertical" size={4} style={{ width: '100%' }}>
                          {entry.signed ? (
                            <div>
                              <div style={{ fontWeight: 600, color: '#15803D' }}>
                                {entry.signedByName || entry.actualTeacherName}
                              </div>
                              <div style={{ fontSize: 11, color: '#64748B' }}>
                                {formatVnDateTime(entry.signedAt)}
                              </div>
                            </div>
                          ) : (
                            <div>
                              <Tag color={getEntryStatusColor(entry)} style={{ margin: 0 }}>
                                {getEntryStatusLabel(entry)}
                              </Tag>
                              <div style={{ fontSize: 11, color: '#64748B', marginTop: 2 }}>
                                GV: {entry.actualTeacherName || entry.scheduledTeacherName}
                              </div>
                            </div>
                          )}

                          <Space size={4} wrap>
                            {canEditRow && !entry.weekLocked && (
                              <Button
                                size="small"
                                type="primary"
                                icon={<Edit3 size={12} />}
                                aria-label={`Ghi / Ký tiết ${entry.periodNo} môn ${getLessonSubjectName(entry.subjectId, entry.subjectName)}`}
                                onClick={() => setEditingEntry(entry)}
                              >
                                Ghi / Ký
                              </Button>
                            )}
                            {canEditRow && entry.weekLocked && (
                              <Button
                                size="small"
                                icon={<Lock size={12} />}
                                onClick={() => setEditingEntry(entry)}
                              >
                                Yêu cầu mở khóa
                              </Button>
                            )}
                            {access.canAssignSubstituteOrMakeup && !entry.weekLocked && (
                              <Button
                                size="small"
                                icon={<UserCheck size={12} />}
                                onClick={() => {
                                  setSubstitutingEntry(entry);
                                  setSubTeacherId(entry.actualTeacherId ?? teachers[0]?.id);
                                  setSubDeliveryType(
                                    entry.deliveryType === 'MAKEUP' ? 'MAKEUP' : 'SUBSTITUTE'
                                  );
                                  setSubReason(entry.substituteReason ?? '');
                                }}
                              >
                                Gán dạy thay / dạy bù
                              </Button>
                            )}
                          </Space>
                        </Space>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Thẻ theo từng Thứ cho màn hình di động 390px (< 768px, 0 tràn ngang) */}
          <div className="sdb-mobile-day-cards">
            {LESSON_DAYS.map((day) => {
              const dayEntries = entries.filter((e) => e.dayOfWeek === day);
              if (dayEntries.length === 0) return null;
              const dayDate =
                dayEntries[0]?.lessonDate || resolveLessonDateInWeek(selectedWeek, day);

              return (
                <Card
                  key={day}
                  size="small"
                  title={`${getDayLabel(day)} — ${formatVnDate(dayDate)}`}
                  style={{
                    marginBottom: 12,
                    borderRadius: 8,
                    border: '1px solid #CBD5E1',
                    maxWidth: '100%',
                  }}
                >
                  <Space direction="vertical" size={10} style={{ width: '100%' }}>
                    {dayEntries.map((entry) => {
                      const canEditRow = canEditLessonEntry(user, access, entry);
                      return (
                        <div
                          key={entry.id}
                          style={{
                            border: '1px solid #E2E8F0',
                            borderRadius: 6,
                            padding: 10,
                            background: entry.signed ? '#F8FAFC' : '#FFFDF7',
                            wordBreak: 'break-word',
                          }}
                        >
                          <Space size={4} wrap style={{ marginBottom: 4 }}>
                            <Tag color={getSessionColor(entry.session)} style={{ margin: 0 }}>
                              {getSessionLabel(entry.session)} · Tiết {entry.periodNo} (
                              {getPeriodTimeRange(entry.session, entry.periodNo)})
                            </Tag>
                            <Tag color="blue" style={{ margin: 0 }}>
                              {getLessonSubjectName(entry.subjectId, entry.subjectName)}
                            </Tag>
                            {entry.deliveryType !== 'REGULAR' && (
                              <Tag
                                color={getDeliveryTypeColor(entry.deliveryType)}
                                style={{ margin: 0 }}
                              >
                                {getDeliveryTypeLabel(entry.deliveryType)}
                              </Tag>
                            )}
                          </Space>

                          <div style={{ fontWeight: 600, fontSize: 13 }}>
                            {entry.ppctNumber ? `PPCT ${entry.ppctNumber}: ` : ''}
                            {entry.lessonTitle || 'Chưa ghi tên bài dạy'}
                          </div>

                          <div style={{ fontSize: 12, color: '#475569', marginTop: 4 }}>
                            Sĩ số: {entry.presentCount}/{entry.totalStudents}
                            {entry.absentStudents.length > 0 && (
                              <div>
                                HS vắng:{' '}
                                {entry.absentStudents.map((st) => (
                                  <Tag
                                    key={st.studentId}
                                    color={getAbsenceTypeColor(st.absenceType)}
                                    style={{ margin: '2px 4px 0 0' }}
                                  >
                                    {st.studentName} ({getAbsenceTypeLabel(st.absenceType)})
                                  </Tag>
                                ))}
                              </div>
                            )}
                          </div>

                          {entry.comment && (
                            <div style={{ fontSize: 12, color: '#334155', marginTop: 4 }}>
                              Nhận xét: {entry.comment}
                            </div>
                          )}

                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              flexWrap: 'wrap',
                              gap: 6,
                              marginTop: 6,
                            }}
                          >
                            <Space size={4} wrap>
                              {entry.rating && (
                                <Tag color={getRatingColor(entry.rating)} style={{ margin: 0 }}>
                                  {getRatingLabel(entry.rating)}
                                </Tag>
                              )}
                              <Tag color={getEntryStatusColor(entry)} style={{ margin: 0 }}>
                                {entry.signed
                                  ? `Đã ký: ${entry.signedByName || entry.actualTeacherName}`
                                  : getEntryStatusLabel(entry)}
                              </Tag>
                            </Space>

                            <Space size={6} wrap>
                              {canEditRow && !entry.weekLocked && (
                                <Button
                                  type="primary"
                                  style={{ minHeight: 36 }}
                                  onClick={() => setEditingEntry(entry)}
                                >
                                  Ghi / Ký
                                </Button>
                              )}
                              {canEditRow && entry.weekLocked && (
                                <Button
                                  style={{ minHeight: 36 }}
                                  onClick={() => setEditingEntry(entry)}
                                >
                                  Yêu cầu mở khóa
                                </Button>
                              )}
                              {access.canAssignSubstituteOrMakeup && !entry.weekLocked && (
                                <Button
                                  style={{ minHeight: 36 }}
                                  onClick={() => {
                                    setSubstitutingEntry(entry);
                                    setSubTeacherId(entry.actualTeacherId ?? teachers[0]?.id);
                                    setSubDeliveryType('SUBSTITUTE');
                                    setSubReason(entry.substituteReason ?? '');
                                  }}
                                >
                                  Dạy thay / bù
                                </Button>
                              )}
                            </Space>
                          </div>
                        </div>
                      );
                    })}
                  </Space>
                </Card>
              );
            })}
          </div>
        </div>
      )}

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

      <Modal
        open={Boolean(substitutingEntry)}
        width="min(520px, 96vw)"
        title={
          substitutingEntry
            ? `Phân công dạy thay / dạy bù — Lớp ${substitutingEntry.className} (Tiết ${substitutingEntry.periodNo})`
            : 'Phân công dạy thay / dạy bù'
        }
        onCancel={() => {
          if (!busyAction) setSubstitutingEntry(null);
        }}
        onOk={() => void handleAssignSubstitute()}
        confirmLoading={busyAction}
        okText="Lưu phân công"
        cancelText="Hủy"
        destroyOnHidden
      >
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <div>
            <Typography.Text strong>Hình thức giảng dạy</Typography.Text>
            <div style={{ marginTop: 6 }}>
              <Radio.Group
                aria-label="Chọn hình thức dạy thay hoặc dạy bù"
                value={subDeliveryType}
                onChange={(e) => setSubDeliveryType(e.target.value as 'SUBSTITUTE' | 'MAKEUP')}
              >
                <Radio value="SUBSTITUTE">Dạy thay</Radio>
                <Radio value="MAKEUP">Dạy bù</Radio>
              </Radio.Group>
            </div>
          </div>

          <div>
            <Typography.Text strong>Giáo viên thực dạy</Typography.Text>
            <Select
              aria-label="Chọn giáo viên dạy thay hoặc dạy bù"
              style={{ width: '100%', marginTop: 6 }}
              showSearch
              optionFilterProp="label"
              placeholder="Chọn giáo viên thực hiện tiết dạy..."
              value={subTeacherId}
              onChange={setSubTeacherId}
              options={teachers.map((t) => ({
                value: t.id,
                label: t.fullName,
              }))}
            />
          </div>

          <div>
            <Typography.Text strong>Lý do / Ghi chú điều động</Typography.Text>
            <Input
              aria-label="Lý do phân công dạy thay hoặc dạy bù"
              style={{ marginTop: 6 }}
              value={subReason}
              onChange={(e) => setSubReason(e.target.value)}
              placeholder="VD: Giáo viên bộ môn đi công tác coi thi học sinh giỏi cấp Thành phố..."
            />
          </div>
        </Space>
      </Modal>

      <style>{`
        .sdb-mobile-day-cards { display: none; }
        @media (max-width: 767.98px) {
          .sdb-desktop-paper-table { display: none; }
          .sdb-mobile-day-cards { display: block; }
        }
      `}</style>
    </Space>
  );
};
