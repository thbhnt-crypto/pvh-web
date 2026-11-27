import { apiClient } from '../../api/client';
import type { SchoolSchedule } from '../../types/grading';

const zone = 'Asia/Ho_Chi_Minh';
export const vietnamDate = (date: Date | string) => new Intl.DateTimeFormat('sv-SE', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(typeof date === 'string' ? new Date(date) : date);
export const scheduleDateLabel = (date: string) => new Intl.DateTimeFormat('vi-VN', { timeZone: zone, day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(`${date}T00:00:00+07:00`));

export function shiftDate(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function mondayOfWeek(date = new Date()) {
  const local = vietnamDate(date);
  const weekday = new Date(`${local}T00:00:00Z`).getUTCDay();
  return shiftDate(local, -((weekday + 6) % 7));
}

export function scheduleOnDate(schedule: SchoolSchedule, date: string) {
  return Date.parse(schedule.startAt) < Date.parse(`${shiftDate(date, 1)}T00:00:00+07:00`)
    && Date.parse(schedule.endAt) > Date.parse(`${date}T00:00:00+07:00`);
}

export async function loadScheduleWeek(kind: string, monday: string, signal?: AbortSignal) {
  const from = `${monday}T00:00:00+07:00`;
  const to = `${shiftDate(monday, 7)}T00:00:00+07:00`;
  const loadPage = (page: number) => apiClient.getPaginated<SchoolSchedule>(`/schedules/${kind}`, { params: { page, size: 100, from, to }, signal });
  const first = await loadPage(1);
  const rest = await Promise.all(Array.from({ length: Math.max(0, first.meta.totalPages - 1) }, (_, index) => loadPage(index + 2)));
  // The API includes touching boundaries; the week itself ends at next Monday, exclusively.
  return [first, ...rest].flatMap(page => page.items).filter(schedule => Date.parse(schedule.startAt) < Date.parse(to) && Date.parse(schedule.endAt) > Date.parse(from));
}
