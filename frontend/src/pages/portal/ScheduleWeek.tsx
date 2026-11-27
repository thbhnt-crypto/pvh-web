import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Empty, Select, Space, Spin, Tag, Typography } from 'antd';
import type { SchoolSchedule } from '../../types/grading';
import { loadScheduleWeek, mondayOfWeek, scheduleDateLabel, scheduleOnDate, shiftDate, vietnamDate } from './scheduleWeekData';
import './ScheduleWeek.css';

const dayNames = ['Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy', 'Chủ nhật'];
const timeLabel = (iso: string) => new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));

export function ScheduleWeek({ kind, canEdit, onEdit, initialDate }: { kind: string; canEdit: (schedule: SchoolSchedule) => boolean; onEdit: (schedule: SchoolSchedule) => void; initialDate?: string }) {
  const [monday, setMonday] = useState(() => mondayOfWeek(initialDate ? new Date(`${initialDate}T12:00:00+07:00`) : undefined));
  const [selectedClass, setSelectedClass] = useState<{ value: number; label: string }>();
  const data = useQuery({ queryKey: ['grading', 'schedules', kind, 'week', monday], queryFn: ({ signal }) => loadScheduleWeek(kind, monday, signal) });
  const days = dayNames.map((label, index) => ({ label, date: shiftDate(monday, index) }));
  const today = vietnamDate(new Date());
  const classNames = new Map<number, string>();
  data.data?.forEach(item => { if (item.classId !== null) classNames.set(item.classId, item.className ?? `Lớp ${item.classId}`); });
  const rows = (data.data ?? []).filter(item => selectedClass === undefined || item.classId === selectedClass.value);
  const periods = [...new Set(rows.map(item => item.periodNumber))].sort((a, b) => (a ?? Infinity) - (b ?? Infinity));

  const event = (item: SchoolSchedule) => <article key={item.id} className="schedule-week-event">
    <Typography.Text strong>{item.title}</Typography.Text>
    <div className="schedule-week-time">{vietnamDate(item.startAt) !== vietnamDate(item.endAt) ? `${scheduleDateLabel(vietnamDate(item.startAt))} ${timeLabel(item.startAt)} – ${scheduleDateLabel(vietnamDate(item.endAt))} ${timeLabel(item.endAt)}` : `${timeLabel(item.startAt)} – ${timeLabel(item.endAt)}`}</div>
    <div>{item.className && <Tag color="blue">{item.className}</Tag>}{item.subjectName}</div>
    {item.teacherName && <div>GV: {item.teacherName}</div>}
    {item.location && <div>Địa điểm: {item.location}</div>}
    {item.notes && <div className="schedule-week-notes">{item.notes}</div>}
    <Space wrap size="small">
      {item.fileId && <a href={`/api/v1/files/${item.fileId}`} target="_blank" rel="noreferrer">Tải tệp</a>}
      {canEdit(item) && <Button size="small" onClick={() => onEdit(item)}>Sửa</Button>}
    </Space>
  </article>;

  return <div>
    <Space wrap style={{ marginBottom: 12 }}>
      <Button onClick={() => setMonday(shiftDate(monday, -7))}>Tuần trước</Button>
      <Button onClick={() => setMonday(mondayOfWeek())}>Tuần hiện tại</Button>
      <Button onClick={() => setMonday(shiftDate(monday, 7))}>Tuần sau</Button>
      <Select<{ value: number; label: string }> aria-label="Lọc lịch theo lớp" style={{ width: 200 }} placeholder="Tất cả lớp" allowClear labelInValue showSearch optionFilterProp="label" value={selectedClass} onChange={setSelectedClass} options={[...classNames].sort((a, b) => a[1].localeCompare(b[1], 'vi')).map(([value, label]) => ({ value, label }))} />
      <Button loading={data.isFetching} onClick={() => void data.refetch()}>Tải lại</Button>
    </Space>
    <Typography.Paragraph aria-live="polite"><strong>Tuần {scheduleDateLabel(monday)} – {scheduleDateLabel(shiftDate(monday, 6))}</strong><br /><Typography.Text type="secondary">Giờ Việt Nam (UTC+7)</Typography.Text></Typography.Paragraph>
    {data.error && <Alert showIcon type="error" message={data.error.message} action={<Button onClick={() => void data.refetch()}>Thử lại</Button>} style={{ marginBottom: 16 }} />}
    {data.isPending ? <div className="schedule-week-loading"><Spin tip="Đang tải lịch tuần…"><div style={{ minHeight: 80 }} /></Spin></div> : !data.error && (rows.length === 0 ? <Empty description="Chưa có lịch trong tuần và lớp đã chọn" /> : <>
      <div className="schedule-week-desktop">
        <table className="schedule-week-table">
          <caption className="schedule-week-sr-only">Lịch tuần theo tiết học và ngày, giờ Việt Nam</caption>
          <thead><tr><th scope="col">Tiết</th>{days.map(day => <th key={day.date} scope="col" className={day.date === today ? 'schedule-week-today' : undefined}>{day.label}<br />{scheduleDateLabel(day.date)}{day.date === today && <div>Hôm nay</div>}</th>)}</tr></thead>
          <tbody>{periods.map(period => <tr key={period ?? 'time'}><th scope="row">{period === null ? 'Theo giờ' : `Tiết ${period}`}</th>{days.map(day => <td key={day.date}>{rows.filter(item => item.periodNumber === period && scheduleOnDate(item, day.date)).map(event)}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <div className="schedule-week-mobile">{days.map(day => {
        const items = rows.filter(item => scheduleOnDate(item, day.date));
        return <section key={day.date} className="schedule-week-day"><h3 className={day.date === today ? 'schedule-week-today' : undefined}>{day.label} · {scheduleDateLabel(day.date)}{day.date === today && ' · Hôm nay'}</h3>{items.length ? items.map(item => <div key={item.id}>{item.periodNumber !== null && <Typography.Text type="secondary">Tiết {item.periodNumber}</Typography.Text>}{event(item)}</div>) : <Typography.Text type="secondary">Không có lịch</Typography.Text>}</section>;
      })}</div>
    </>)}
  </div>;
}
