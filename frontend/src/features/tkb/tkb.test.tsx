import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '@/api/client';
import { ApiError } from '@/types/api';
import type { Principal } from '@/types/auth';
import { timetableApi } from './api';
import { TimetableWeeklyGrid } from './TimetableWeeklyGrid';
import type { TimetableEntryItem } from './types';
import {
  approveFixtureVersion,
  DEFAULT_TIMETABLE_TERM_ID,
  generateFixtureTimetable,
  getFixtureMyTimetable,
  getFixtureVersionDetail,
  moveFixtureEntry,
  publishFixtureVersion,
  resetTimetableFixtures,
  submitFixtureVersion,
} from './fixtures';

const giaoVuViewer: Principal = {
  id: 20,
  username: 'giao_vu',
  email: 'giao_vu@demo.example.test',
  fullName: 'DEMO — Giáo vụ',
  status: 'ACTIVE',
  mustChangePassword: false,
  grants: [{ roleId: 'giao_vu', scopeType: 'GLOBAL', scopeId: '*' }],
  permissions: ['TIMETABLE_GENERATE', 'TIMETABLE_PUBLISH'],
};

const principalViewer: Principal = {
  id: 10,
  username: 'principal',
  email: 'principal@demo.example.test',
  fullName: 'DEMO — Hiệu trưởng',
  status: 'ACTIVE',
  mustChangePassword: false,
  grants: [{ roleId: 'principal', scopeType: 'GLOBAL', scopeId: '*' }],
  permissions: [],
};

const studentViewer: Principal = {
  id: 14,
  username: 'student',
  email: 'student@demo.example.test',
  fullName: 'DEMO — Học sinh',
  status: 'ACTIVE',
  mustChangePassword: false,
  grants: [{ roleId: 'student', scopeType: 'GLOBAL', scopeId: '*' }],
  permissions: [],
};

describe('Timetable Auto-Solver, Manual Lock & Approval Workflow (AGY-M3 Part C)', () => {
  beforeEach(() => {
    resetTimetableFixtures();
    vi.restoreAllMocks();
  });

  it('auto-generates 12-class timetable with 0 HARD violations and preserves locked slots on re-run (TKB-01..04)', () => {
    const generated = generateFixtureTimetable(
      {
        termId: DEFAULT_TIMETABLE_TERM_ID,
        name: 'TKB HK1 tự động lần 1',
        seed: 742,
      },
      giaoVuViewer
    );

    expect(generated.version.status).toBe('DRAFT');
    const hardCount = generated.violations.filter((v) => v.severity === 'HARD').length;
    expect(hardCount).toBe(0);

    const detail = getFixtureVersionDetail(generated.versionId, { classId: 1 }, giaoVuViewer);
    expect(detail.entries.length).toBeGreaterThanOrEqual(25);

    // Chào cờ tiết 1 Thứ Hai cố định, không cho di chuyển (409)
    const salute = detail.entries.find((e) => e.kind === 'SALUTE')!;
    expect(salute).toBeDefined();
    expect(() =>
      moveFixtureEntry(
        generated.versionId,
        salute.id,
        {
          version: detail.version.version,
          dayOfWeek: 2,
          session: salute.session,
          periodNo: 2,
          roomId: salute.roomId,
          isLocked: true,
        },
        giaoVuViewer
      )
    ).toThrow(ApiError);

    // Khóa một tiết học thường rồi xếp lại từ baseVersionId -> vị trí tiết khóa giữ nguyên
    const targetLesson = detail.entries.find((e) => e.kind === 'LESSON')!;
    const lockedRes = moveFixtureEntry(
      generated.versionId,
      targetLesson.id,
      {
        version: detail.version.version,
        dayOfWeek: targetLesson.dayOfWeek,
        session: targetLesson.session,
        periodNo: targetLesson.periodNo,
        roomId: targetLesson.roomId,
        isLocked: true,
      },
      giaoVuViewer
    );
    expect(lockedRes.entry.isLocked).toBe(true);

    const regenerated = generateFixtureTimetable(
      {
        termId: DEFAULT_TIMETABLE_TERM_ID,
        name: 'TKB HK1 xếp lại giữ khóa',
        seed: 9999,
        baseVersionId: generated.versionId,
      },
      giaoVuViewer
    );
    const regenDetail = getFixtureVersionDetail(regenerated.versionId, { classId: 1 }, giaoVuViewer);
    const preserved = regenDetail.entries.find(
      (e) =>
        e.dayOfWeek === targetLesson.dayOfWeek &&
        e.session === targetLesson.session &&
        e.periodNo === targetLesson.periodNo
    );
    expect(preserved).toBeDefined();
    expect(preserved?.subjectId).toBe(targetLesson.subjectId);
    expect(preserved?.isLocked).toBe(true);
  });

  it('completes DRAFT -> SUBMITTED -> APPROVED -> PUBLISHED workflow and updates /me for student (TKB-05)', () => {
    const draft = generateFixtureTimetable(
      { termId: DEFAULT_TIMETABLE_TERM_ID, name: 'TKB HK1 Công bố mới', seed: 1234 },
      giaoVuViewer
    );

    const submitted = submitFixtureVersion(draft.versionId, draft.version.version, giaoVuViewer);
    expect(submitted.status).toBe('SUBMITTED');

    const approved = approveFixtureVersion(draft.versionId, submitted.version, principalViewer);
    expect(approved.status).toBe('APPROVED');

    const published = publishFixtureVersion(draft.versionId, approved.version, giaoVuViewer);
    expect(published.status).toBe('PUBLISHED');

    const studentView = getFixtureMyTimetable(studentViewer, DEFAULT_TIMETABLE_TERM_ID);
    expect(studentView.version?.id).toBe(draft.versionId);
    expect(studentView.entries.length).toBeGreaterThan(20);
  });

  it('propagates 404 NOT_FOUND and network errors directly from timetableApi without falling back to fake data (AGY-M4 Part A)', async () => {
    vi.spyOn(apiClient, 'get').mockRejectedValueOnce(
      new ApiError(404, 'Không tìm thấy phiên bản TKB #999999')
    );
    await expect(timetableApi.getVersionDetail(999999, {}, giaoVuViewer)).rejects.toMatchObject({
      status: 404,
      message: 'Không tìm thấy phiên bản TKB #999999',
    });

    vi.spyOn(apiClient, 'get').mockRejectedValueOnce(
      new ApiError(0, 'Mất kết nối máy chủ')
    );
    await expect(timetableApi.getMyTimetable({ termId: 1 }, studentViewer)).rejects.toMatchObject({
      status: 0,
      message: 'Mất kết nối máy chủ',
    });
  });
});

describe('TimetableWeeklyGrid Saturday column visibility', () => {
  afterEach(() => {
    cleanup();
  });

  const sampleEntry = (dayOfWeek: number): TimetableEntryItem => ({
    id: dayOfWeek,
    classId: 1,
    className: '10A1',
    subjectId: 'TOAN',
    subjectName: 'Toán',
    teacherId: 101,
    teacherName: 'Bùi Minh Thảo',
    roomId: 1,
    roomName: 'P.101',
    dayOfWeek,
    session: 'MORNING',
    periodNo: 1,
    kind: 'LESSON',
    isLocked: false,
  });

  it('hides Saturday column when there are no Saturday lessons', () => {
    render(
      <TimetableWeeklyGrid
        periods={[]}
        entries={[sampleEntry(1), sampleEntry(5)]}
        viewMode="CLASS"
        classSession="BOTH"
        editable
      />
    );

    expect(screen.getAllByText('Thứ Hai').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Thứ Sáu').length).toBeGreaterThan(0);
    expect(screen.queryByText('Thứ Bảy')).toBeNull();
  });

  it('shows Saturday column when Saturday lessons exist or when editing a single-session class', () => {
    const { rerender } = render(
      <TimetableWeeklyGrid
        periods={[]}
        entries={[sampleEntry(1), sampleEntry(6)]}
        viewMode="CLASS"
        classSession="MORNING"
      />
    );

    expect(screen.getAllByText('Thứ Bảy').length).toBeGreaterThan(0);

    rerender(
      <TimetableWeeklyGrid
        periods={[]}
        entries={[sampleEntry(1)]}
        viewMode="CLASS"
        classSession="MORNING"
        editable
      />
    );

    expect(screen.getAllByText('Thứ Bảy').length).toBeGreaterThan(0);
  });
});
