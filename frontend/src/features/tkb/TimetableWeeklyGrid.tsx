import React, { useState } from 'react';
import { Button, Empty, Form, Modal, Select, Space, Switch, Tooltip, Typography } from 'antd';
import { ArrowRightLeft, Lock, MapPin, Sun, Sunset, Unlock } from 'lucide-react';
import type {
  MoveTimetableEntryPayload,
  TimetableClassSession,
  TimetableEntryItem,
  TimetablePeriod,
  TimetableRoomItem,
  TimetableSession,
} from './types';
import {
  DAY_OF_WEEK_LABELS,
  TIMETABLE_DAYS,
  TIMETABLE_PERIOD_NUMBERS,
  getSessionLabel,
  getSubjectCardPalette,
} from './labels';

export interface TimetableWeeklyGridProps {
  periods: TimetablePeriod[];
  entries: TimetableEntryItem[];
  rooms?: TimetableRoomItem[];
  viewMode: 'CLASS' | 'TEACHER' | 'ROOM' | 'PERSONAL';
  classSession?: TimetableClassSession;
  editable?: boolean;
  currentVersionNumber?: number;
  loading?: boolean;
  onMoveEntry?: (entry: TimetableEntryItem, payload: MoveTimetableEntryPayload) => Promise<void>;
}

const DEFAULT_PERIOD_TIMES: Record<string, string> = {
  'MORNING:1': '07:00 – 07:45',
  'MORNING:2': '07:50 – 08:35',
  'MORNING:3': '08:50 – 09:35',
  'MORNING:4': '09:45 – 10:30',
  'MORNING:5': '10:35 – 11:20',
  'AFTERNOON:1': '13:00 – 13:45',
  'AFTERNOON:2': '13:50 – 14:35',
  'AFTERNOON:3': '14:50 – 15:35',
  'AFTERNOON:4': '15:45 – 16:30',
  'AFTERNOON:5': '16:35 – 17:20',
};

export const TimetableWeeklyGrid: React.FC<TimetableWeeklyGridProps> = ({
  periods,
  entries,
  rooms = [],
  viewMode,
  classSession,
  editable = false,
  currentVersionNumber = 1,
  loading = false,
  onMoveEntry,
}) => {
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [dragOverSlot, setDragOverSlot] = useState<string | null>(null);
  const [movingEntry, setMovingEntry] = useState<TimetableEntryItem | null>(null);
  const [submittingMove, setSubmittingMove] = useState(false);
  const [moveForm] = Form.useForm<{
    dayOfWeek: number;
    session: TimetableSession;
    periodNo: number;
    roomId: number | null;
    isLocked: boolean;
  }>();

  if (entries.length === 0 && !editable) {
    return <Empty description="Chưa có tiết học nào trong phạm vi hoặc phiên bản đang chọn." />;
  }

  const hasMorning =
    entries.some((e) => e.session === 'MORNING') ||
    ((editable || entries.length === 0) &&
      (viewMode === 'CLASS'
        ? classSession === 'MORNING' || classSession === 'BOTH' || !classSession
        : periods.some((p) => p.session === 'MORNING')));
  const hasAfternoon =
    entries.some((e) => e.session === 'AFTERNOON') ||
    ((editable || entries.length === 0) &&
      (viewMode === 'CLASS'
        ? classSession === 'AFTERNOON' || classSession === 'BOTH'
        : periods.some((p) => p.session === 'AFTERNOON')));

  const activeSessions: TimetableSession[] = [];
  if (hasMorning) activeSessions.push('MORNING');
  if (hasAfternoon) activeSessions.push('AFTERNOON');
  if (activeSessions.length === 0) activeSessions.push('MORNING');

  const hasSaturdayEntries = entries.some((e) => e.dayOfWeek === 6);
  const allowSaturdayWhenEditing =
    editable && (classSession === 'MORNING' || classSession === 'AFTERNOON');
  const visibleDays: readonly number[] =
    hasSaturdayEntries || allowSaturdayWhenEditing ? TIMETABLE_DAYS : [1, 2, 3, 4, 5];

  const getPeriodTimeLabel = (session: TimetableSession, periodNo: number): string => {
    const found = periods.find((p) => p.session === session && p.periodNo === periodNo);
    if (found) return `${found.startTime} – ${found.endTime}`;
    return DEFAULT_PERIOD_TIMES[`${session}:${periodNo}`] ?? '';
  };

  const slotEntriesMap = new Map<string, TimetableEntryItem[]>();
  for (const item of entries) {
    const key = `${item.session}:${item.periodNo}:${item.dayOfWeek}`;
    const bucket = slotEntriesMap.get(key) ?? [];
    bucket.push(item);
    slotEntriesMap.set(key, bucket);
  }

  const handleOpenMoveModal = (entry: TimetableEntryItem) => {
    setMovingEntry(entry);
    moveForm.setFieldsValue({
      dayOfWeek: entry.dayOfWeek,
      session: entry.session,
      periodNo: entry.periodNo,
      roomId: entry.roomId,
      isLocked: true,
    });
  };

  const handleToggleLock = async (entry: TimetableEntryItem) => {
    if (!onMoveEntry || entry.kind !== 'LESSON') return;
    await onMoveEntry(entry, {
      version: currentVersionNumber,
      dayOfWeek: entry.dayOfWeek,
      session: entry.session,
      periodNo: entry.periodNo,
      roomId: entry.roomId,
      isLocked: !entry.isLocked,
    });
  };

  const handleDropOnSlot = async (
    targetSession: TimetableSession,
    targetPeriodNo: number,
    targetDayOfWeek: number
  ) => {
    setDragOverSlot(null);
    if (!editable || !onMoveEntry || draggingId == null) return;
    const dragged = entries.find((e) => e.id === draggingId);
    setDraggingId(null);
    if (!dragged || dragged.kind !== 'LESSON') return;
    if (
      dragged.session === targetSession &&
      dragged.periodNo === targetPeriodNo &&
      dragged.dayOfWeek === targetDayOfWeek
    ) {
      return;
    }
    await onMoveEntry(dragged, {
      version: currentVersionNumber,
      dayOfWeek: targetDayOfWeek,
      session: targetSession,
      periodNo: targetPeriodNo,
      roomId: dragged.roomId,
      isLocked: true,
    });
  };

  const renderEntryCard = (item: TimetableEntryItem) => {
    const isFixed = item.kind !== 'LESSON';
    const canDrag = editable && !isFixed && !loading;
    const palette = getSubjectCardPalette(item.subjectId, item.kind);

    return (
      <div
        key={item.id}
        data-testid={`tkb-entry-${item.id}`}
        draggable={canDrag}
        onDragStart={(e) => {
          if (!canDrag) return;
          setDraggingId(item.id);
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', String(item.id));
        }}
        onDragEnd={() => {
          setDraggingId(null);
          setDragOverSlot(null);
        }}
        style={{
          backgroundColor: palette.bg,
          borderLeft: `3.5px solid ${palette.accent}`,
          borderRadius: 10,
          padding: '8px 10px',
          width: '100%',
          maxWidth: '100%',
          minWidth: 0,
          boxSizing: 'border-box',
          overflowWrap: 'break-word',
          cursor: canDrag ? 'grab' : 'default',
          opacity: draggingId === item.id ? 0.55 : 1,
          fontSize: 12.5,
          lineHeight: 1.4,
          boxShadow: item.isLocked && !isFixed ? `inset 0 0 0 1px ${palette.accent}55` : 'none',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: 6,
            minWidth: 0,
          }}
        >
          <span
            className="tkb-subject-tag"
            style={{
              fontSize: 13.5,
              fontWeight: 700,
              color: palette.title,
              whiteSpace: 'normal',
              wordBreak: 'break-word',
              overflowWrap: 'break-word',
              lineHeight: 1.3,
              minWidth: 0,
            }}
          >
            {item.subjectName}
          </span>
          {(isFixed || item.isLocked) && (
            <Tooltip
              title={
                isFixed
                  ? 'Tiết cố định theo quy định nhà trường'
                  : 'Tiết đã khóa — không bị xếp đè khi chạy lại thuật toán'
              }
            >
              <Lock
                size={13}
                color={isFixed ? '#64748B' : palette.title}
                style={{ flexShrink: 0, marginTop: 2 }}
              />
            </Tooltip>
          )}
        </div>

        <div style={{ marginTop: 3, color: '#334155', minWidth: 0, overflowWrap: 'break-word' }}>
          {viewMode !== 'CLASS' && (
            <div style={{ fontWeight: 600, color: '#1E293B' }}>Lớp {item.className}</div>
          )}
          {viewMode !== 'TEACHER' && item.teacherName && (
            <div style={{ overflowWrap: 'break-word', wordBreak: 'break-word', fontSize: 12.5 }}>
              {item.teacherName}
            </div>
          )}
          {viewMode !== 'ROOM' && item.roomName && (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                color: '#64748B',
                fontSize: 12,
                marginTop: 2,
                overflowWrap: 'break-word',
              }}
            >
              <MapPin size={12} style={{ flexShrink: 0 }} />
              <span>{item.roomName}</span>
            </div>
          )}
        </div>

        {canDrag && (
          <Space className="tkb-entry-actions" size={8} wrap style={{ marginTop: 6 }}>
            <Button
              size="small"
              type="link"
              aria-label={`Chuyển tiết ${item.subjectName} ${DAY_OF_WEEK_LABELS[item.dayOfWeek]} tiết ${item.periodNo}`}
              style={{ padding: 0, height: 18, fontSize: 11.5, color: palette.title }}
              icon={<ArrowRightLeft size={11} />}
              onClick={() => handleOpenMoveModal(item)}
            >
              Đổi ô
            </Button>
            <Button
              size="small"
              type="link"
              aria-label={item.isLocked ? `Bỏ khóa tiết ${item.subjectName}` : `Khóa tiết ${item.subjectName}`}
              style={{ padding: 0, height: 18, fontSize: 11.5, color: '#475569' }}
              icon={item.isLocked ? <Unlock size={11} /> : <Lock size={11} />}
              onClick={() => void handleToggleLock(item)}
            >
              {item.isLocked ? 'Mở khóa' : 'Khóa'}
            </Button>
          </Space>
        )}
      </div>
    );
  };

  return (
    <div className="tkb-weekly-wrapper" style={{ width: '100%', minWidth: 0 }}>
      {/* Lưới tuần cho máy tính */}
      <div className="tkb-desktop-grid" style={{ overflowX: 'auto' }}>
        {activeSessions.map((session, sessionIdx) => {
          const isAfternoon = session === 'AFTERNOON';
          const periodOffset = isAfternoon ? 5 : 0;
          return (
            <table
              key={session}
              style={{
                width: '100%',
                minWidth: visibleDays.length === 5 ? 700 : 820,
                borderCollapse: 'collapse',
                tableLayout: 'fixed',
                borderTop: sessionIdx > 0 ? '1px solid #E2E8F0' : 'none',
                background: '#FFFFFF',
              }}
            >
              <thead>
                <tr style={{ backgroundColor: '#F8FAFC' }}>
                  <th
                    style={{
                      width: 122,
                      padding: '13px 10px',
                      borderRight: '1px solid #E2E8F0',
                      borderBottom: '1px solid #E2E8F0',
                      color: '#334155',
                      fontSize: 13,
                      fontWeight: 600,
                      whiteSpace: 'nowrap',
                      textAlign: 'center',
                    }}
                  >
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                      }}
                    >
                      {isAfternoon ? (
                        <Sunset size={15} color="#6366F1" />
                      ) : (
                        <Sun size={15} color="#F59E0B" />
                      )}
                      <span>{getSessionLabel(session)}</span>
                    </span>
                  </th>
                  {visibleDays.map((day, idx) => (
                    <th
                      key={day}
                      style={{
                        padding: '13px 8px',
                        borderRight: idx < visibleDays.length - 1 ? '1px solid #E2E8F0' : 'none',
                        borderBottom: '1px solid #E2E8F0',
                        color: '#1E293B',
                        fontSize: 13.5,
                        fontWeight: 600,
                        textAlign: 'center',
                      }}
                    >
                      {DAY_OF_WEEK_LABELS[day]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {TIMETABLE_PERIOD_NUMBERS.map((periodNo) => (
                  <tr key={`${session}-${periodNo}`}>
                    <th
                      scope="row"
                      style={{
                        padding: '12px 8px',
                        borderRight: '1px solid #E2E8F0',
                        borderBottom: '1px solid #F1F5F9',
                        backgroundColor: '#FFFFFF',
                        textAlign: 'center',
                        verticalAlign: 'middle',
                      }}
                    >
                      <div style={{ fontWeight: 700, color: '#0F172A', fontSize: 13.5 }}>
                        Tiết {periodNo + periodOffset}
                      </div>
                      <div style={{ fontSize: 11.5, color: '#64748B', fontWeight: 400, marginTop: 2 }}>
                        {getPeriodTimeLabel(session, periodNo)}
                      </div>
                    </th>
                    {visibleDays.map((day, idx) => {
                      const slotKey = `${session}:${periodNo}:${day}`;
                      const cellItems = slotEntriesMap.get(slotKey) ?? [];
                      const isDragOver = dragOverSlot === slotKey;

                      return (
                        <td
                          key={slotKey}
                          data-testid={`tkb-slot-${session}-${day}-${periodNo}`}
                          onDragOver={(e) => {
                            if (!editable || draggingId == null) return;
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'move';
                            if (dragOverSlot !== slotKey) setDragOverSlot(slotKey);
                          }}
                          onDragLeave={() => {
                            if (dragOverSlot === slotKey) setDragOverSlot(null);
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            void handleDropOnSlot(session, periodNo, day);
                          }}
                          style={{
                            padding: 7,
                            borderRight: idx < visibleDays.length - 1 ? '1px solid #F1F5F9' : 'none',
                            borderBottom: '1px solid #F1F5F9',
                            verticalAlign: 'top',
                            height: 86,
                            backgroundColor: isDragOver ? '#DBEAFE' : '#FFFFFF',
                            transition: 'background-color 0.12s ease',
                          }}
                        >
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 }}>
                            {cellItems.map(renderEntryCard)}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          );
        })}
      </div>

      {/* Bố cục thẻ theo ngày cho màn hình di động (không tràn ngang 390px) */}
      <div className="tkb-mobile-cards">
        {visibleDays.map((day) => {
          const dayEntries = entries
            .filter((e) => e.dayOfWeek === day)
            .sort((a, b) => {
              if (a.session !== b.session) return a.session === 'MORNING' ? -1 : 1;
              return a.periodNo - b.periodNo;
            });

          return (
            <div
              key={day}
              style={{
                border: '1px solid #E2E8F0',
                borderRadius: 8,
                padding: 12,
                marginBottom: 12,
                background: '#FFFFFF',
              }}
            >
              <div style={{ fontWeight: 700, color: '#173B5B', marginBottom: 8, fontSize: 14 }}>
                {DAY_OF_WEEK_LABELS[day]}
              </div>
              {dayEntries.length === 0 ? (
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  Không có tiết học
                </Typography.Text>
              ) : (
                dayEntries.map((item) => (
                  <div key={item.id} style={{ marginBottom: 8 }}>
                    <div style={{ fontSize: 11, color: '#64748B', marginBottom: 2 }}>
                      {getSessionLabel(item.session)} · Tiết {item.periodNo} ({getPeriodTimeLabel(item.session, item.periodNo)})
                    </div>
                    {renderEntryCard(item)}
                  </div>
                ))
              )}
            </div>
          );
        })}
      </div>

      <Modal
        open={!!movingEntry}
        title={movingEntry ? `Chỉnh tay vị trí tiết học — ${movingEntry.subjectName} (${movingEntry.className})` : ''}
        onCancel={() => {
          if (!submittingMove) setMovingEntry(null);
        }}
        onOk={() => moveForm.submit()}
        confirmLoading={submittingMove}
        okText="Lưu & kiểm trùng"
        cancelText="Hủy"
        destroyOnHidden
      >
        <Form
          form={moveForm}
          layout="vertical"
          onFinish={async (values) => {
            if (!movingEntry || !onMoveEntry) return;
            setSubmittingMove(true);
            try {
              await onMoveEntry(movingEntry, {
                version: currentVersionNumber,
                dayOfWeek: values.dayOfWeek,
                session: values.session,
                periodNo: values.periodNo,
                roomId: values.roomId ?? movingEntry.roomId,
                isLocked: values.isLocked,
              });
              setMovingEntry(null);
            } finally {
              setSubmittingMove(false);
            }
          }}
        >
          <Form.Item name="dayOfWeek" label="Ngày trong tuần" rules={[{ required: true }]}>
            <Select
              aria-label="Chọn ngày chuyển tiết"
              options={visibleDays.map((d) => ({ value: d, label: DAY_OF_WEEK_LABELS[d] }))}
            />
          </Form.Item>
          <Form.Item name="session" label="Buổi học" rules={[{ required: true }]}>
            <Select
              aria-label="Chọn buổi chuyển tiết"
              options={[
                { value: 'MORNING', label: 'Buổi sáng' },
                { value: 'AFTERNOON', label: 'Buổi chiều' },
              ]}
            />
          </Form.Item>
          <Form.Item name="periodNo" label="Tiết thứ" rules={[{ required: true }]}>
            <Select
              aria-label="Chọn tiết chuyển tới"
              options={TIMETABLE_PERIOD_NUMBERS.map((p) => ({ value: p, label: `Tiết ${p}` }))}
            />
          </Form.Item>
          {rooms.length > 0 && (
            <Form.Item name="roomId" label="Phòng học">
              <Select
                aria-label="Chọn phòng học"
                allowClear
                options={rooms.map((r) => ({ value: r.id, label: `${r.code} — ${r.name}` }))}
              />
            </Form.Item>
          )}
          <Form.Item
            name="isLocked"
            label="Khóa vị trí tiết này (giữ cố định khi xếp lại tự động)"
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>
        </Form>
      </Modal>

      <style>{`
        .tkb-subject-tag {
          white-space: normal !important;
          word-break: break-word;
          overflow-wrap: break-word;
          max-width: 100%;
          height: auto !important;
          line-height: 1.35 !important;
        }
        .tkb-mobile-cards { display: none; }
        @media (max-width: 767.98px) {
          .tkb-desktop-grid { display: none; }
          .tkb-mobile-cards { display: block; }
          .tkb-mobile-cards .tkb-entry-actions {
            margin-top: 8px !important;
            gap: 8px !important;
          }
          .tkb-mobile-cards .tkb-entry-actions .ant-btn {
            height: 34px !important;
            padding: 4px 10px !important;
            font-size: 12px !important;
            border: 1px solid #BFDBFE !important;
            border-radius: 6px !important;
            background: #FFFFFF !important;
          }
        }
      `}</style>
    </div>
  );
};
