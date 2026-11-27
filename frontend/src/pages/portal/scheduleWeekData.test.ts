import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../../api/client';
import type { SchoolSchedule } from '../../types/grading';
import { loadScheduleWeek, mondayOfWeek, scheduleOnDate, shiftDate } from './scheduleWeekData';

const schedule = (id: number, startAt: string, endAt: string): SchoolSchedule => ({ id, kind: 'TEACHING', title: 'Toán', classId: 1, className: '10A1', subjectId: 'math', subjectName: 'Toán', teacherId: 2, teacherName: 'Giáo viên', startAt, endAt, periodNumber: 1, location: null, notes: null, fileId: null, version: 0 });
afterEach(() => vi.restoreAllMocks());

describe('Vietnamese schedule week', () => {
  it('uses Monday in Vietnam across UTC and year boundaries', () => {
    expect(mondayOfWeek(new Date('2026-11-08T18:00:00Z'))).toBe('2026-11-09');
    expect(mondayOfWeek(new Date('2026-11-08T12:00:00Z'))).toBe('2026-11-02');
    expect(shiftDate('2026-12-28', 7)).toBe('2027-01-04');
  });

  it('shows overnight events on each overlapping date but excludes touching boundaries', () => {
    const overnight = schedule(1, '2026-11-09T23:00:00+07:00', '2026-11-10T01:00:00+07:00');
    expect(scheduleOnDate(overnight, '2026-11-09')).toBe(true);
    expect(scheduleOnDate(overnight, '2026-11-10')).toBe(true);
    expect(scheduleOnDate(overnight, '2026-11-11')).toBe(false);
    expect(scheduleOnDate(schedule(2, '2026-11-08T23:00:00+07:00', '2026-11-09T00:00:00+07:00'), '2026-11-09')).toBe(false);
  });

  it('loads all authorized pages and removes adjacent-week boundary events', async () => {
    const inside = schedule(1, '2026-11-09T07:00:00+07:00', '2026-11-09T08:00:00+07:00');
    const nextWeek = schedule(2, '2026-11-16T00:00:00+07:00', '2026-11-16T01:00:00+07:00');
    const sunday = schedule(3, '2026-11-15T23:00:00+07:00', '2026-11-16T01:00:00+07:00');
    const load = vi.spyOn(apiClient, 'getPaginated')
      .mockResolvedValueOnce({ items: [inside], data: [inside], meta: { page: 1, size: 100, totalElements: 3, totalPages: 2 } })
      .mockResolvedValueOnce({ items: [nextWeek, sunday], data: [nextWeek, sunday], meta: { page: 2, size: 100, totalElements: 3, totalPages: 2 } });
    expect((await loadScheduleWeek('teaching', '2026-11-09')).map(item => item.id)).toEqual([1, 3]);
    expect(load).toHaveBeenCalledWith('/schedules/teaching', { params: { page: 2, size: 100, from: '2026-11-09T00:00:00+07:00', to: '2026-11-16T00:00:00+07:00' }, signal: undefined });
  });

  it('reports a later-page failure instead of displaying an incomplete week', async () => {
    vi.spyOn(apiClient, 'getPaginated')
      .mockResolvedValueOnce({ items: [], data: [], meta: { page: 1, size: 100, totalElements: 101, totalPages: 2 } })
      .mockRejectedValueOnce(new Error('Không tải được lịch'));
    await expect(loadScheduleWeek('teaching', '2026-11-09')).rejects.toThrow('Không tải được lịch');
  });
});
