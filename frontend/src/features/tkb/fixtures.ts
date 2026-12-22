import { ApiError } from '@/types/api';
import type { Principal } from '@/types/auth';
import { DAY_OF_WEEK_LABELS, SUBJECT_LABELS, TIMETABLE_SESSION_LABELS } from './labels';
import type {
  GenerateTimetablePayload,
  GenerateTimetableResponse,
  LessonKind,
  MoveTimetableEntryPayload,
  MoveTimetableEntryResponse,
  MyTimetableData,
  RoomType,
  TeacherUnavailabilitySlot,
  TimetableClassItem,
  TimetableConfig,
  TimetableConstraintItem,
  TimetableEntryItem,
  TimetablePeriod,
  TimetableRequirementItem,
  TimetableRoomItem,
  TimetableSession,
  TimetableTeacherItem,
  TimetableVersionDetail,
  TimetableVersionFilterParams,
  TimetableVersionPermissions,
  TimetableVersionStatus,
  TimetableVersionSummary,
  TimetableViolationItem,
  UpdateTeacherUnavailabilityPayload,
  UpdateTimetableConstraintsPayload,
  UpdateTimetableRequirementsPayload,
} from './types';

export const DEFAULT_TIMETABLE_TERM_ID = 1;

export const FIXTURE_TERM_OPTIONS = [
  { id: 1, name: 'Học kỳ 1 (2026–2027)' },
  { id: 2, name: 'Học kỳ 2 (2026–2027)' },
] as const;

interface FixtureClassMeta extends TimetableClassItem {
  homeroomTeacherId: number;
  size: number;
}

interface StoredVersionRecord {
  id: number;
  termId: number;
  name: string;
  status: TimetableVersionStatus;
  version: number;
  seed: number;
  generatedAt: string;
  submittedAt: string | null;
  approvedBy: number | null;
  approvedAt: string | null;
  publishedAt: string | null;
  entries: TimetableEntryItem[];
  violations: TimetableViolationItem[];
}

interface TermTimetableStore {
  termId: number;
  requirements: TimetableRequirementItem[];
  unavailability: TeacherUnavailabilitySlot[];
  constraints: TimetableConstraintItem[];
}

const FIXED_PERIODS: TimetablePeriod[] = [
  { session: 'MORNING', periodNo: 1, startTime: '07:00', endTime: '07:45' },
  { session: 'MORNING', periodNo: 2, startTime: '07:50', endTime: '08:35' },
  { session: 'MORNING', periodNo: 3, startTime: '08:50', endTime: '09:35' },
  { session: 'MORNING', periodNo: 4, startTime: '09:45', endTime: '10:30' },
  { session: 'MORNING', periodNo: 5, startTime: '10:35', endTime: '11:20' },
  { session: 'AFTERNOON', periodNo: 1, startTime: '13:00', endTime: '13:45' },
  { session: 'AFTERNOON', periodNo: 2, startTime: '13:50', endTime: '14:35' },
  { session: 'AFTERNOON', periodNo: 3, startTime: '14:50', endTime: '15:35' },
  { session: 'AFTERNOON', periodNo: 4, startTime: '15:45', endTime: '16:30' },
  { session: 'AFTERNOON', periodNo: 5, startTime: '16:35', endTime: '17:20' },
];

const FIXTURE_ROOMS: TimetableRoomItem[] = [
  { id: 1, code: 'P101', name: 'Phòng P101', type: 'CLASSROOM', capacity: 45 },
  { id: 2, code: 'P102', name: 'Phòng P102', type: 'CLASSROOM', capacity: 45 },
  { id: 3, code: 'P103', name: 'Phòng P103', type: 'CLASSROOM', capacity: 45 },
  { id: 4, code: 'P104', name: 'Phòng P104', type: 'CLASSROOM', capacity: 45 },
  { id: 5, code: 'P201', name: 'Phòng P201', type: 'CLASSROOM', capacity: 45 },
  { id: 6, code: 'P202', name: 'Phòng P202', type: 'CLASSROOM', capacity: 45 },
  { id: 7, code: 'P203', name: 'Phòng P203', type: 'CLASSROOM', capacity: 45 },
  { id: 8, code: 'P204', name: 'Phòng P204', type: 'CLASSROOM', capacity: 45 },
  { id: 9, code: 'P301', name: 'Phòng P301', type: 'CLASSROOM', capacity: 45 },
  { id: 10, code: 'P302', name: 'Phòng P302', type: 'CLASSROOM', capacity: 45 },
  { id: 11, code: 'P303', name: 'Phòng P303', type: 'CLASSROOM', capacity: 45 },
  { id: 12, code: 'P304', name: 'Phòng P304', type: 'CLASSROOM', capacity: 45 },
  { id: 13, code: 'LAB-TIN', name: 'Phòng máy Tin học 1', type: 'LAB', capacity: 45 },
  { id: 14, code: 'LAB-TIN2', name: 'Phòng máy Tin học 2', type: 'LAB', capacity: 45 },
  { id: 15, code: 'LAB-KHTN', name: 'Phòng thực hành KHTN', type: 'LAB', capacity: 45 },
  { id: 16, code: 'SAN-TD', name: 'Nhà đa năng / Sân thể dục', type: 'GYM', capacity: 50 },
  { id: 17, code: 'SAN-TD2', name: 'Sân vận động ngoài trời', type: 'GYM', capacity: 50 },
  { id: 18, code: 'THU-VIEN', name: 'Thư viện trường', type: 'LIBRARY', capacity: 60 },
];

const FIXTURE_CLASSES_META: FixtureClassMeta[] = [
  { id: 1, name: '12A1', grade: 12, session: 'MORNING', roomId: 1, homeroomTeacherId: 8, size: 42 },
  { id: 2, name: '12A2', grade: 12, session: 'MORNING', roomId: 2, homeroomTeacherId: 7, size: 42 },
  { id: 3, name: '12A3', grade: 12, session: 'MORNING', roomId: 3, homeroomTeacherId: 101, size: 41 },
  { id: 4, name: '12A4', grade: 12, session: 'MORNING', roomId: 4, homeroomTeacherId: 102, size: 40 },
  { id: 5, name: '11A1', grade: 11, session: 'MORNING', roomId: 5, homeroomTeacherId: 9, size: 43 },
  { id: 6, name: '11A2', grade: 11, session: 'MORNING', roomId: 6, homeroomTeacherId: 103, size: 42 },
  { id: 7, name: '11A3', grade: 11, session: 'MORNING', roomId: 7, homeroomTeacherId: 104, size: 41 },
  { id: 8, name: '11A4', grade: 11, session: 'MORNING', roomId: 8, homeroomTeacherId: 105, size: 40 },
  { id: 9, name: '10A1', grade: 10, session: 'AFTERNOON', roomId: 9, homeroomTeacherId: 106, size: 43 },
  { id: 10, name: '10A2', grade: 10, session: 'AFTERNOON', roomId: 10, homeroomTeacherId: 107, size: 42 },
  { id: 11, name: '10A3', grade: 10, session: 'AFTERNOON', roomId: 11, homeroomTeacherId: 108, size: 41 },
  { id: 12, name: '10A4', grade: 10, session: 'AFTERNOON', roomId: 12, homeroomTeacherId: 109, size: 40 },
];

const FIXTURE_TEACHERS: TimetableTeacherItem[] = [
  { id: 8, name: 'Trần Thị Bích' },
  { id: 7, name: 'Lê Hoàng Nam' },
  { id: 9, name: 'Phạm Thu Hà' },
  { id: 101, name: 'Đặng Quốc Tuấn' },
  { id: 102, name: 'Nguyễn Thị Mai' },
  { id: 103, name: 'Bùi Thanh Tùng' },
  { id: 104, name: 'Hoàng Lan Phương' },
  { id: 105, name: 'Trương Minh Đức' },
  { id: 106, name: 'Võ Minh Khôi' },
  { id: 107, name: 'Phan Thị Ngọc Ánh' },
  { id: 108, name: 'Đỗ Hữu Nghĩa' },
  { id: 109, name: 'Ngô Thu Thủy' },
  { id: 110, name: 'Lương Gia Huy' },
  { id: 111, name: 'Đinh Thị Hồng Nhung' },
  { id: 112, name: 'Trịnh Văn Hòa' },
  { id: 113, name: 'Vũ Thị Thanh Tâm' },
  { id: 114, name: 'Lý Minh Quân' },
  { id: 115, name: 'Huỳnh Tuấn Kiệt' },
  { id: 116, name: 'Cao Thị Mỹ Linh' },
  { id: 117, name: 'Nguyễn Trọng Nghĩa' },
  { id: 118, name: 'Phạm Quốc Bảo' },
  { id: 119, name: 'Trần Văn Dũng' },
];

const STUDENT_CLASS_MAP: Record<number, number> = {
  13: 1, // Nguyễn Minh Anh -> 12A1
  14: 2, // 12A2
  15: 5, // 11A1
  16: 9, // 10A1
};

function createBaseRequirements(): TimetableRequirementItem[] {
  const items: TimetableRequirementItem[] = [];

  const toanTeachers: Record<number, number> = {
    1: 8,
    2: 7,
    3: 7,
    4: 106,
    5: 8,
    6: 106,
    7: 110,
    8: 110,
    9: 7,
    10: 8,
    11: 106,
    12: 110,
  };

  const vanTeachers: Record<number, number> = {
    1: 9,
    2: 102,
    3: 102,
    4: 102,
    5: 9,
    6: 9,
    7: 107,
    8: 107,
    9: 9,
    10: 107,
    11: 107,
    12: 107,
  };

  const anhTeachers: Record<number, number> = {
    1: 101,
    2: 101,
    3: 101,
    4: 104,
    5: 104,
    6: 104,
    7: 104,
    8: 109,
    9: 101,
    10: 101,
    11: 109,
    12: 109,
  };

  const chuyenDeTeachers: Record<number, number> = {
    1: 8,
    2: 7,
    3: 102,
    4: 106,
    5: 110,
    6: 106,
    7: 110,
    8: 110,
    9: 7,
    10: 103,
    11: 107,
    12: 110,
  };

  const electivesByClassOffset: Record<
    number,
    Array<{ subjectId: string; teacherId: number; roomType: RoomType | null }>
  > = {
    1: [
      { subjectId: 'LY', teacherId: 103, roomType: null },
      { subjectId: 'HOA', teacherId: 105, roomType: null },
      { subjectId: 'SINH', teacherId: 111, roomType: null },
      { subjectId: 'TIN_HOC', teacherId: 115, roomType: 'LAB' },
    ],
    2: [
      { subjectId: 'LY', teacherId: 103, roomType: null },
      { subjectId: 'HOA', teacherId: 105, roomType: null },
      { subjectId: 'SINH', teacherId: 111, roomType: null },
      { subjectId: 'CONG_NGHE', teacherId: 116, roomType: null },
    ],
    3: [
      { subjectId: 'DIA', teacherId: 113, roomType: null },
      { subjectId: 'GDCD', teacherId: 114, roomType: null },
      { subjectId: 'TIN_HOC', teacherId: 115, roomType: 'LAB' },
      { subjectId: 'CONG_NGHE', teacherId: 116, roomType: null },
    ],
    0: [
      { subjectId: 'DIA', teacherId: 113, roomType: null },
      { subjectId: 'GDCD', teacherId: 114, roomType: null },
      { subjectId: 'LY', teacherId: 103, roomType: null },
      { subjectId: 'TIN_HOC', teacherId: 115, roomType: 'LAB' },
    ],
  };

  for (const cls of FIXTURE_CLASSES_META) {
    const cId = cls.id;
    const offset = cId % 4;

    items.push(
      {
        classId: cId,
        subjectId: 'TOAN',
        teacherId: toanTeachers[cId],
        periodsPerWeek: 3,
        preferDouble: true,
        roomType: null,
      },
      {
        classId: cId,
        subjectId: 'VAN',
        teacherId: vanTeachers[cId],
        periodsPerWeek: 3,
        preferDouble: true,
        roomType: null,
      },
      {
        classId: cId,
        subjectId: 'ANH',
        teacherId: anhTeachers[cId],
        periodsPerWeek: 3,
        preferDouble: false,
        roomType: null,
      },
      {
        classId: cId,
        subjectId: 'SU',
        teacherId: cls.grade === 11 ? 112 : 108,
        periodsPerWeek: 2,
        preferDouble: false,
        roomType: null,
      },
      {
        classId: cId,
        subjectId: 'THE_DUC',
        teacherId: cls.grade === 11 ? 118 : 117,
        periodsPerWeek: 2,
        preferDouble: false,
        roomType: 'GYM',
      },
      {
        classId: cId,
        subjectId: 'QPAN',
        teacherId: 119,
        periodsPerWeek: 1,
        preferDouble: false,
        roomType: null,
      },
      {
        classId: cId,
        subjectId: 'HDTN_HN',
        teacherId: cls.homeroomTeacherId,
        periodsPerWeek: 3,
        preferDouble: false,
        roomType: null,
      },
      {
        classId: cId,
        subjectId: 'GD_DIA_PHUONG',
        teacherId: cls.grade === 12 ? 112 : 113,
        periodsPerWeek: 1,
        preferDouble: false,
        roomType: null,
      },
      {
        classId: cId,
        subjectId: 'CHUYEN_DE',
        teacherId: chuyenDeTeachers[cId],
        periodsPerWeek: 3,
        preferDouble: false,
        roomType: null,
      }
    );

    const electives =
      cId === 8
        ? [
            { subjectId: 'DIA', teacherId: 113, roomType: null as RoomType | null },
            { subjectId: 'GDCD', teacherId: 114, roomType: null as RoomType | null },
            { subjectId: 'HOA', teacherId: 105, roomType: null as RoomType | null },
            { subjectId: 'TIN_HOC', teacherId: 115, roomType: 'LAB' as RoomType | null },
          ]
        : electivesByClassOffset[offset];

    for (const elective of electives) {
      items.push({
        classId: cId,
        subjectId: elective.subjectId,
        teacherId: elective.teacherId,
        periodsPerWeek: 2,
        preferDouble: false,
        roomType: elective.roomType,
      });
    }
  }

  return items;
}

function createBaseUnavailability(): TeacherUnavailabilitySlot[] {
  return [
    {
      teacherId: 8,
      dayOfWeek: 3,
      session: 'MORNING',
      periodNo: 5,
      reason: 'Sinh hoạt chuyên môn cụm Toán',
    },
    {
      teacherId: 101,
      dayOfWeek: 5,
      session: 'MORNING',
      periodNo: 4,
      reason: 'Họp hội đồng ngoại ngữ Sở GD&ĐT',
    },
    {
      teacherId: 106,
      dayOfWeek: 4,
      session: 'AFTERNOON',
      periodNo: 5,
      reason: 'Bồi dưỡng đội tuyển HSG',
    },
  ];
}

function createBaseConstraints(): TimetableConstraintItem[] {
  return [
    {
      key: 'TEACHER_GAP',
      isHard: false,
      weight: 3,
      params: { maxGapPerSession: 0 },
    },
    {
      key: 'SPREAD_SUBJECT',
      isHard: false,
      weight: 2,
      params: { maxPeriodsPerDayForTwoPeriodSubject: 1 },
    },
    {
      key: 'PREFER_DOUBLE',
      isHard: false,
      weight: 4,
      params: { subjects: ['TOAN', 'VAN'] },
    },
    {
      key: 'DAILY_BALANCE',
      isHard: false,
      weight: 2,
      params: { maxDailyDiff: 2 },
    },
  ];
}

/**
 * Deterministic 32-bit PRNG (mulberry32).
 */
function createSeededRng(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomInt(rng: () => number, maxExclusive: number): number {
  return Math.floor(rng() * maxExclusive);
}

function slotKey(dayOfWeek: number, session: TimetableSession, periodNo: number): string {
  return `${dayOfWeek}:${session}:${periodNo}`;
}

function resourceSlotKey(
  id: number,
  dayOfWeek: number,
  session: TimetableSession,
  periodNo: number
): string {
  return `${id}@${dayOfWeek}:${session}:${periodNo}`;
}

function reqKey(classId: number, subjectId: string): string {
  return `${classId}::${subjectId}`;
}

function isFixedSlot(dayOfWeek: number, periodNo: number): LessonKind | null {
  if (dayOfWeek === 1 && periodNo === 1) return 'SALUTE';
  if (dayOfWeek === 6 && periodNo === 5) return 'HOMEROOM';
  return null;
}

const classById = new Map<number, FixtureClassMeta>(FIXTURE_CLASSES_META.map((c) => [c.id, c]));
const teacherById = new Map<number, TimetableTeacherItem>(FIXTURE_TEACHERS.map((t) => [t.id, t]));
const roomById = new Map<number, TimetableRoomItem>(FIXTURE_ROOMS.map((r) => [r.id, r]));

function resolveSubjectDisplayName(subjectId: string, kind: LessonKind): string {
  if (kind === 'SALUTE') return 'Chào cờ đầu tuần';
  if (kind === 'HOMEROOM') return 'Sinh hoạt lớp';
  return SUBJECT_LABELS[subjectId] ?? subjectId;
}

function buildEntryItem(
  id: number,
  classId: number,
  subjectId: string,
  teacherId: number | null,
  roomId: number | null,
  kind: LessonKind,
  dayOfWeek: number,
  session: TimetableSession,
  periodNo: number,
  isLocked: boolean
): TimetableEntryItem {
  const cls = classById.get(classId);
  const teacher = teacherId != null ? teacherById.get(teacherId) : undefined;
  const room = roomId != null ? roomById.get(roomId) : undefined;
  return {
    id,
    classId,
    className: cls?.name ?? `Lớp ${classId}`,
    subjectId,
    subjectName: resolveSubjectDisplayName(subjectId, kind),
    teacherId,
    teacherName: teacher?.name ?? null,
    roomId,
    roomName: room?.name ?? null,
    kind,
    dayOfWeek,
    session,
    periodNo,
    isLocked,
  };
}

function allowedRoomsForRequirement(req: TimetableRequirementItem): number[] {
  const cls = classById.get(req.classId);
  if (!cls) return [];
  if (!req.roomType) {
    return cls.roomId != null ? [cls.roomId] : [];
  }
  return FIXTURE_ROOMS.filter((room) => room.type === req.roomType && room.capacity >= cls.size)
    .map((room) => room.id)
    .sort((a, b) => {
      if (a === cls.roomId) return -1;
      if (b === cls.roomId) return 1;
      return a - b;
    });
}

function getConstraintWeight(constraints: TimetableConstraintItem[], keys: string[]): number {
  for (const key of keys) {
    const found = constraints.find((c) => c.key === key);
    if (found) return found.weight;
  }
  return 1;
}

interface WorkingEntry {
  classId: number;
  subjectId: string;
  teacherId: number | null;
  roomId: number | null;
  kind: LessonKind;
  dayOfWeek: number;
  session: TimetableSession;
  periodNo: number;
  isLocked: boolean;
}

class SolverOccupancy {
  readonly entries: WorkingEntry[] = [];
  readonly classMap = new Map<string, WorkingEntry>();
  readonly teacherMap = new Map<string, WorkingEntry>();
  readonly roomMap = new Map<string, WorkingEntry>();
  readonly unavailableSet: Set<string>;
  readonly reqMap: Map<string, TimetableRequirementItem>;

  constructor(
    requirements: TimetableRequirementItem[],
    unavailability: TeacherUnavailabilitySlot[]
  ) {
    this.unavailableSet = new Set(
      unavailability.map((u) => resourceSlotKey(u.teacherId, u.dayOfWeek, u.session, u.periodNo))
    );
    this.reqMap = new Map(requirements.map((r) => [reqKey(r.classId, r.subjectId), r]));
  }

  conflict(candidate: WorkingEntry): string | null {
    const cls = classById.get(candidate.classId);
    if (!cls || candidate.session !== cls.session) {
      return 'CLASS_SESSION';
    }
    const fixedKind = isFixedSlot(candidate.dayOfWeek, candidate.periodNo);
    if (fixedKind !== null && candidate.kind !== fixedKind) {
      return 'FIXED_PERIOD';
    }
    if (fixedKind === null && candidate.kind !== 'LESSON') {
      return 'FIXED_PERIOD';
    }
    if (
      this.classMap.has(
        resourceSlotKey(
          candidate.classId,
          candidate.dayOfWeek,
          candidate.session,
          candidate.periodNo
        )
      )
    ) {
      return 'CLASS_OVERLAP';
    }
    if (candidate.teacherId != null) {
      const tKey = resourceSlotKey(
        candidate.teacherId,
        candidate.dayOfWeek,
        candidate.session,
        candidate.periodNo
      );
      if (this.teacherMap.has(tKey) || this.unavailableSet.has(tKey)) {
        return 'TEACHER_OVERLAP_OR_BUSY';
      }
    }
    const req = this.reqMap.get(reqKey(candidate.classId, candidate.subjectId));
    if (candidate.kind === 'LESSON' && (!req || req.teacherId !== candidate.teacherId)) {
      return 'REQUIREMENT';
    }
    if (candidate.roomId != null) {
      const room = roomById.get(candidate.roomId);
      if (
        !room ||
        room.capacity < cls.size ||
        (candidate.kind === 'LESSON' && req?.roomType != null && room.type !== req.roomType)
      ) {
        return 'ROOM_TYPE_OR_CAPACITY';
      }
      if (
        this.roomMap.has(
          resourceSlotKey(
            candidate.roomId,
            candidate.dayOfWeek,
            candidate.session,
            candidate.periodNo
          )
        )
      ) {
        return 'ROOM_OVERLAP';
      }
    } else if (candidate.kind === 'LESSON' && req?.roomType != null) {
      return 'ROOM_REQUIRED';
    }
    return null;
  }

  add(entry: WorkingEntry): void {
    this.entries.push(entry);
    this.classMap.set(
      resourceSlotKey(entry.classId, entry.dayOfWeek, entry.session, entry.periodNo),
      entry
    );
    if (entry.teacherId != null) {
      this.teacherMap.set(
        resourceSlotKey(entry.teacherId, entry.dayOfWeek, entry.session, entry.periodNo),
        entry
      );
    }
    if (entry.roomId != null) {
      this.roomMap.set(
        resourceSlotKey(entry.roomId, entry.dayOfWeek, entry.session, entry.periodNo),
        entry
      );
    }
  }

  remove(entry: WorkingEntry): void {
    const idx = this.entries.indexOf(entry);
    if (idx >= 0) {
      this.entries.splice(idx, 1);
    }
    this.classMap.delete(
      resourceSlotKey(entry.classId, entry.dayOfWeek, entry.session, entry.periodNo)
    );
    if (entry.teacherId != null) {
      this.teacherMap.delete(
        resourceSlotKey(entry.teacherId, entry.dayOfWeek, entry.session, entry.periodNo)
      );
    }
    if (entry.roomId != null) {
      this.roomMap.delete(
        resourceSlotKey(entry.roomId, entry.dayOfWeek, entry.session, entry.periodNo)
      );
    }
  }
}

function computeTimetableViolations(
  store: TermTimetableStore,
  entries: TimetableEntryItem[]
): TimetableViolationItem[] {
  const violations: TimetableViolationItem[] = [];
  const sorted = [...entries].sort(
    (a, b) =>
      a.classId - b.classId ||
      a.dayOfWeek - b.dayOfWeek ||
      a.session.localeCompare(b.session) ||
      a.periodNo - b.periodNo
  );

  const occupancy = new SolverOccupancy(store.requirements, store.unavailability);

  for (const entry of sorted) {
    const working: WorkingEntry = {
      classId: entry.classId,
      subjectId: entry.subjectId,
      teacherId: entry.teacherId,
      roomId: entry.roomId,
      kind: entry.kind,
      dayOfWeek: entry.dayOfWeek,
      session: entry.session,
      periodNo: entry.periodNo,
      isLocked: entry.isLocked,
    };
    const errKey = occupancy.conflict(working);
    if (errKey) {
      violations.push({
        constraintKey: errKey,
        severity: 'HARD',
        message: `Xung đột cứng (${errKey}) tại lớp ${entry.className}, ${DAY_OF_WEEK_LABELS[entry.dayOfWeek]} tiết ${entry.periodNo}.`,
        details: {
          classId: entry.classId,
          className: entry.className,
          teacherId: entry.teacherId,
          roomId: entry.roomId,
          dayOfWeek: entry.dayOfWeek,
          session: entry.session,
          periodNo: entry.periodNo,
        },
      });
    }
    occupancy.add(working);
  }

  for (const cls of FIXTURE_CLASSES_META) {
    const hasSalute = sorted.some(
      (e) =>
        e.classId === cls.id &&
        e.kind === 'SALUTE' &&
        e.dayOfWeek === 1 &&
        e.session === cls.session &&
        e.periodNo === 1
    );
    if (!hasSalute) {
      violations.push({
        constraintKey: 'SALUTE',
        severity: 'HARD',
        message: `Lớp ${cls.name} thiếu tiết Chào cờ đầu tuần (Thứ Hai tiết 1).`,
        details: { classId: cls.id, className: cls.name, dayOfWeek: 1, session: cls.session, periodNo: 1 },
      });
    }
    const hasHomeroom = sorted.some(
      (e) =>
        e.classId === cls.id &&
        e.kind === 'HOMEROOM' &&
        e.dayOfWeek === 6 &&
        e.session === cls.session &&
        e.periodNo === 5
    );
    if (!hasHomeroom) {
      violations.push({
        constraintKey: 'HOMEROOM',
        severity: 'HARD',
        message: `Lớp ${cls.name} thiếu tiết Sinh hoạt lớp cuối tuần (Thứ Bảy tiết 5).`,
        details: { classId: cls.id, className: cls.name, dayOfWeek: 6, session: cls.session, periodNo: 5 },
      });
    }
  }

  const countByReq = new Map<string, number>();
  for (const entry of sorted) {
    const key = reqKey(entry.classId, entry.subjectId);
    countByReq.set(key, (countByReq.get(key) ?? 0) + 1);
  }

  for (const req of store.requirements) {
    const actual = countByReq.get(reqKey(req.classId, req.subjectId)) ?? 0;
    if (actual !== req.periodsPerWeek) {
      const cls = classById.get(req.classId);
      const subjName = SUBJECT_LABELS[req.subjectId] ?? req.subjectId;
      violations.push({
        constraintKey: 'WEEKLY_PERIODS',
        severity: 'HARD',
        message: `Lớp ${cls?.name ?? req.classId} môn ${subjName}: mới xếp ${actual}/${req.periodsPerWeek} tiết/tuần.`,
        details: {
          classId: req.classId,
          className: cls?.name ?? String(req.classId),
          subjectId: req.subjectId,
          subjectName: subjName,
          expected: req.periodsPerWeek,
          actual,
        },
      });
    }
  }

  // Soft constraints evaluation
  const spreadWeight = getConstraintWeight(store.constraints, ['SPREAD_SUBJECT', 'SPLIT_TWO']);
  const doubleWeight = getConstraintWeight(store.constraints, ['PREFER_DOUBLE', 'DOUBLE_PERIOD']);
  const gapWeight = getConstraintWeight(store.constraints, ['TEACHER_GAP']);
  const balanceWeight = getConstraintWeight(store.constraints, ['DAILY_BALANCE', 'BALANCE_DAYS']);

  const lessonsByReq = new Map<string, TimetableEntryItem[]>();
  for (const entry of sorted) {
    if (entry.kind !== 'LESSON') continue;
    const key = reqKey(entry.classId, entry.subjectId);
    const list = lessonsByReq.get(key);
    if (list) list.push(entry);
    else lessonsByReq.set(key, [entry]);
  }

  for (const req of store.requirements) {
    const list = lessonsByReq.get(reqKey(req.classId, req.subjectId)) ?? [];
    const cls = classById.get(req.classId);
    const subjName = SUBJECT_LABELS[req.subjectId] ?? req.subjectId;

    if (
      spreadWeight > 0 &&
      req.periodsPerWeek === 2 &&
      list.length === 2 &&
      list[0].dayOfWeek === list[1].dayOfWeek
    ) {
      violations.push({
        constraintKey: 'SPREAD_SUBJECT',
        severity: 'SOFT',
        message: `Lớp ${cls?.name ?? req.classId}: Môn ${subjName} (2 tiết/tuần) đang xếp cùng ${DAY_OF_WEEK_LABELS[list[0].dayOfWeek]}.`,
        details: {
          classId: req.classId,
          className: cls?.name ?? String(req.classId),
          subjectId: req.subjectId,
          subjectName: subjName,
          dayOfWeek: list[0].dayOfWeek,
        },
      });
    }

    if (doubleWeight > 0 && req.preferDouble && list.length >= 2) {
      const hasDouble = list.some((a, i) =>
        list.some(
          (b, j) =>
            i !== j &&
            a.dayOfWeek === b.dayOfWeek &&
            a.session === b.session &&
            Math.abs(a.periodNo - b.periodNo) === 1
        )
      );
      if (!hasDouble) {
        violations.push({
          constraintKey: 'PREFER_DOUBLE',
          severity: 'SOFT',
          message: `Lớp ${cls?.name ?? req.classId}: Môn ${subjName} ưu tiên tiết đôi nhưng chưa có cặp tiết liền nhau.`,
          details: {
            classId: req.classId,
            className: cls?.name ?? String(req.classId),
            subjectId: req.subjectId,
            subjectName: subjName,
          },
        });
      }
    }
  }

  if (gapWeight > 0) {
    const teacherDayMap = new Map<string, TimetableEntryItem[]>();
    for (const entry of sorted) {
      if (entry.teacherId == null) continue;
      const key = `${entry.teacherId}@${entry.dayOfWeek}:${entry.session}`;
      const list = teacherDayMap.get(key);
      if (list) list.push(entry);
      else teacherDayMap.set(key, [entry]);
    }

    for (const list of teacherDayMap.values()) {
      if (list.length < 2) continue;
      let minP = 6;
      let maxP = 0;
      for (const item of list) {
        if (item.periodNo < minP) minP = item.periodNo;
        if (item.periodNo > maxP) maxP = item.periodNo;
      }
      const gaps = maxP - minP + 1 - list.length;
      if (gaps > 0) {
        const sample = list[0];
        const teacherName = sample.teacherName ?? `GV #${sample.teacherId}`;
        violations.push({
          constraintKey: 'TEACHER_GAP',
          severity: 'SOFT',
          message: `${teacherName} có ${gaps} tiết trống giữa buổi (${TIMETABLE_SESSION_LABELS[sample.session]} ${DAY_OF_WEEK_LABELS[sample.dayOfWeek]}).`,
          details: {
            teacherId: sample.teacherId,
            teacherName,
            dayOfWeek: sample.dayOfWeek,
            session: sample.session,
            gaps,
          },
        });
      }
    }
  }

  if (balanceWeight > 0) {
    for (const cls of FIXTURE_CLASSES_META) {
      const counts = [0, 0, 0, 0, 0, 0];
      for (const entry of sorted) {
        if (entry.classId === cls.id && entry.dayOfWeek >= 1 && entry.dayOfWeek <= 6) {
          counts[entry.dayOfWeek - 1] += 1;
        }
      }
      const min = Math.min(...counts);
      const max = Math.max(...counts);
      if (max - min > 2) {
        violations.push({
          constraintKey: 'DAILY_BALANCE',
          severity: 'SOFT',
          message: `Lớp ${cls.name} chênh lệch số tiết giữa các ngày (${min}–${max} tiết/ngày).`,
          details: {
            classId: cls.id,
            className: cls.name,
            min,
            max,
          },
        });
      }
    }
  }

  return violations;
}

function scoreWorkingSoftPenalty(
  occupancy: SolverOccupancy,
  store: TermTimetableStore
): number {
  const spreadWeight = getConstraintWeight(store.constraints, ['SPREAD_SUBJECT', 'SPLIT_TWO']);
  const doubleWeight = getConstraintWeight(store.constraints, ['PREFER_DOUBLE', 'DOUBLE_PERIOD']);
  const gapWeight = getConstraintWeight(store.constraints, ['TEACHER_GAP']);
  const balanceWeight = getConstraintWeight(store.constraints, ['DAILY_BALANCE', 'BALANCE_DAYS']);

  let cost = 0;

  if (spreadWeight > 0 || doubleWeight > 0) {
    const byReq = new Map<string, WorkingEntry[]>();
    for (const e of occupancy.entries) {
      if (e.kind !== 'LESSON') continue;
      const k = reqKey(e.classId, e.subjectId);
      const arr = byReq.get(k);
      if (arr) arr.push(e);
      else byReq.set(k, [e]);
    }
    for (const req of store.requirements) {
      const list = byReq.get(reqKey(req.classId, req.subjectId)) ?? [];
      if (
        spreadWeight > 0 &&
        req.periodsPerWeek === 2 &&
        list.length === 2 &&
        list[0].dayOfWeek === list[1].dayOfWeek
      ) {
        cost += spreadWeight * 4;
      }
      if (doubleWeight > 0 && req.preferDouble && list.length >= 2) {
        const hasDouble = list.some((a, i) =>
          list.some(
            (b, j) =>
              i !== j &&
              a.dayOfWeek === b.dayOfWeek &&
              a.session === b.session &&
              Math.abs(a.periodNo - b.periodNo) === 1
          )
        );
        if (!hasDouble) {
          cost += doubleWeight * 5;
        }
      }
    }
  }

  if (gapWeight > 0) {
    const teacherDay = new Map<string, number[]>();
    for (const e of occupancy.entries) {
      if (e.teacherId == null) continue;
      const k = `${e.teacherId}@${e.dayOfWeek}:${e.session}`;
      const arr = teacherDay.get(k);
      if (arr) arr.push(e.periodNo);
      else teacherDay.set(k, [e.periodNo]);
    }
    for (const periods of teacherDay.values()) {
      if (periods.length < 2) continue;
      let minP = 6;
      let maxP = 0;
      for (const p of periods) {
        if (p < minP) minP = p;
        if (p > maxP) maxP = p;
      }
      const gaps = maxP - minP + 1 - periods.length;
      if (gaps > 0) {
        cost += gaps * gapWeight * 2;
      }
    }
  }

  if (balanceWeight > 0) {
    for (const cls of FIXTURE_CLASSES_META) {
      const days = [0, 0, 0, 0, 0, 0];
      for (const e of occupancy.entries) {
        if (e.classId === cls.id) days[e.dayOfWeek - 1] += 1;
      }
      const diff = Math.max(...days) - Math.min(...days);
      if (diff > 2) cost += (diff - 2) * balanceWeight * 3;
    }
  }

  return cost;
}

function candidateStepPenalty(
  occupancy: SolverOccupancy,
  req: TimetableRequirementItem,
  dayOfWeek: number,
  session: TimetableSession,
  periodNo: number,
  store: TermTimetableStore
): number {
  const spreadWeight = getConstraintWeight(store.constraints, ['SPREAD_SUBJECT', 'SPLIT_TWO']);
  const doubleWeight = getConstraintWeight(store.constraints, ['PREFER_DOUBLE', 'DOUBLE_PERIOD']);
  const gapWeight = getConstraintWeight(store.constraints, ['TEACHER_GAP']);
  const balanceWeight = getConstraintWeight(store.constraints, ['DAILY_BALANCE', 'BALANCE_DAYS']);

  let score = 0;
  for (const e of occupancy.entries) {
    if (e.classId === req.classId && e.dayOfWeek === dayOfWeek) {
      score += balanceWeight * 2;
      if (e.subjectId === req.subjectId) {
        if (req.periodsPerWeek <= 2) {
          score += 12 * Math.max(1, spreadWeight);
        } else if (req.preferDouble && Math.abs(e.periodNo - periodNo) === 1) {
          score -= 14 * Math.max(1, doubleWeight);
        } else {
          score += 6;
        }
      }
    }
    if (
      e.teacherId === req.teacherId &&
      e.dayOfWeek === dayOfWeek &&
      e.session === session &&
      Math.abs(e.periodNo - periodNo) === 1
    ) {
      score -= 3 * Math.max(1, gapWeight);
    }
  }
  return score;
}

function runTimetableSolver(
  store: TermTimetableStore,
  seed: number,
  lockedSourceEntries: TimetableEntryItem[],
  nextEntryIdRef: { current: number }
): { entries: TimetableEntryItem[]; violations: TimetableViolationItem[] } {
  const rng = createSeededRng(seed);
  const occupancy = new SolverOccupancy(store.requirements, store.unavailability);
  const preViolations: TimetableViolationItem[] = [];

  // 1. Attach locked entries from baseVersion first (preserving manual locked edits!)
  const lockedSorted = [...lockedSourceEntries]
    .filter((e) => e.isLocked && e.kind === 'LESSON')
    .sort(
      (a, b) =>
        a.classId - b.classId ||
        a.dayOfWeek - b.dayOfWeek ||
        a.session.localeCompare(b.session) ||
        a.periodNo - b.periodNo
    );

  for (const locked of lockedSorted) {
    const w: WorkingEntry = {
      classId: locked.classId,
      subjectId: locked.subjectId,
      teacherId: locked.teacherId,
      roomId: locked.roomId,
      kind: 'LESSON',
      dayOfWeek: locked.dayOfWeek,
      session: locked.session,
      periodNo: locked.periodNo,
      isLocked: true,
    };
    const conflict = occupancy.conflict(w);
    if (conflict === null) {
      occupancy.add(w);
    } else {
      preViolations.push({
        constraintKey: `LOCKED_${conflict}`,
        severity: 'HARD',
        message: `Tiết đã khóa (${locked.className} - ${locked.subjectName}, ${DAY_OF_WEEK_LABELS[locked.dayOfWeek]} tiết ${locked.periodNo}) xung đột với cấu hình mới.`,
        details: {
          classId: locked.classId,
          className: locked.className,
          subjectId: locked.subjectId,
          dayOfWeek: locked.dayOfWeek,
          session: locked.session,
          periodNo: locked.periodNo,
        },
      });
    }
  }

  // 2. Place fixed SALUTE (Monday P1) and HOMEROOM (Saturday P5) for all 12 classes
  for (const cls of FIXTURE_CLASSES_META) {
    const hdtnReq = store.requirements.find(
      (r) => r.classId === cls.id && r.subjectId === 'HDTN_HN'
    );
    const fixedTeacherId = hdtnReq?.teacherId ?? cls.homeroomTeacherId;

    const fixedConfigs: Array<{ kind: LessonKind; dayOfWeek: number; periodNo: number }> = [
      { kind: 'SALUTE', dayOfWeek: 1, periodNo: 1 },
      { kind: 'HOMEROOM', dayOfWeek: 6, periodNo: 5 },
    ];

    for (const fc of fixedConfigs) {
      const slotSession: TimetableSession = cls.session === 'AFTERNOON' ? 'AFTERNOON' : 'MORNING';
      const fixedEntry: WorkingEntry = {
        classId: cls.id,
        subjectId: 'HDTN_HN',
        teacherId: fixedTeacherId,
        roomId: cls.roomId,
        kind: fc.kind,
        dayOfWeek: fc.dayOfWeek,
        session: slotSession,
        periodNo: fc.periodNo,
        isLocked: true,
      };
      if (occupancy.conflict(fixedEntry) === null) {
        occupancy.add(fixedEntry);
      }
    }
  }

  // 3. Build remaining lesson units per requirement
  const placedCounts = new Map<string, number>();
  for (const e of occupancy.entries) {
    const k = reqKey(e.classId, e.subjectId);
    placedCounts.set(k, (placedCounts.get(k) ?? 0) + 1);
  }

  const remainingUnits: TimetableRequirementItem[] = [];
  for (const req of store.requirements) {
    const already = placedCounts.get(reqKey(req.classId, req.subjectId)) ?? 0;
    const needed = Math.max(0, req.periodsPerWeek - already);
    for (let i = 0; i < needed; i++) {
      remainingUnits.push(req);
    }
  }

  const roomOptionsCache = new Map<string, number[]>();
  for (const req of store.requirements) {
    roomOptionsCache.set(reqKey(req.classId, req.subjectId), allowedRoomsForRequirement(req));
  }

  const getValidPlacements = (req: TimetableRequirementItem) => {
    const cls = classById.get(req.classId);
    if (!cls) return [];
    const rooms = roomOptionsCache.get(reqKey(req.classId, req.subjectId)) ?? [];
    const candidates: Array<{
      entry: WorkingEntry;
      penalty: number;
      tie: number;
    }> = [];

    const slotSession: TimetableSession = cls.session === 'AFTERNOON' ? 'AFTERNOON' : 'MORNING';
    for (let day = 1; day <= 6; day++) {
      for (let period = 1; period <= 5; period++) {
        if (isFixedSlot(day, period) !== null) continue;
        for (const rId of rooms) {
          const entry: WorkingEntry = {
            classId: req.classId,
            subjectId: req.subjectId,
            teacherId: req.teacherId,
            roomId: rId,
            kind: 'LESSON',
            dayOfWeek: day,
            session: slotSession,
            periodNo: period,
            isLocked: false,
          };
          if (occupancy.conflict(entry) === null) {
            candidates.push({
              entry,
              penalty: candidateStepPenalty(occupancy, req, day, slotSession, period, store),
              tie: rng(),
            });
            break;
          }
        }
      }
    }

    candidates.sort((a, b) => a.penalty - b.penalty || a.tie - b.tie);
    return candidates;
  };

  // 4. MRV Greedy + 1-step augmenting swap repair
  const unplaced: TimetableRequirementItem[] = [];

  while (remainingUnits.length > 0) {
    let bestIdx = -1;
    let bestCandidates: Array<{ entry: WorkingEntry; penalty: number; tie: number }> = [];
    let bestPriorityScore = Infinity;
    const checkedReqKeys = new Set<string>();

    for (let i = 0; i < remainingUnits.length; i++) {
      const unit = remainingUnits[i];
      const uKey = reqKey(unit.classId, unit.subjectId);
      if (checkedReqKeys.has(uKey)) continue;
      checkedReqKeys.add(uKey);

      const candidates = getValidPlacements(unit);
      const roomBias = unit.roomType ? -0.35 : 0;
      const doubleBias = unit.preferDouble ? -0.2 : 0;
      const mrvScore = candidates.length + roomBias + doubleBias;

      if (bestIdx === -1 || mrvScore < bestPriorityScore) {
        bestIdx = i;
        bestCandidates = candidates;
        bestPriorityScore = mrvScore;
        if (candidates.length <= 1) break;
      }
    }

    const chosenUnit = remainingUnits.splice(bestIdx, 1)[0];

    if (bestCandidates.length > 0) {
      occupancy.add(bestCandidates[0].entry);
    } else {
      unplaced.push(chosenUnit);
    }
  }

  // Augmenting swap repair for any unit that hit a greedy dead-end
  for (let pass = 0; pass < 3 && unplaced.length > 0; pass++) {
    for (let uIdx = unplaced.length - 1; uIdx >= 0; uIdx--) {
      const unit = unplaced[uIdx];
      const direct = getValidPlacements(unit);
      if (direct.length > 0) {
        occupancy.add(direct[0].entry);
        unplaced.splice(uIdx, 1);
        continue;
      }

      const cls = classById.get(unit.classId);
      if (!cls) continue;
      const rooms = roomOptionsCache.get(reqKey(unit.classId, unit.subjectId)) ?? [];

      const classMovable = occupancy.entries.filter(
        (e) => e.classId === unit.classId && !e.isLocked && e.kind === 'LESSON'
      );

      let repaired = false;
      for (const existing of classMovable) {
        occupancy.remove(existing);
        let placedReplacement: WorkingEntry | null = null;
        for (const rId of rooms) {
          const tryNew: WorkingEntry = {
            classId: unit.classId,
            subjectId: unit.subjectId,
            teacherId: unit.teacherId,
            roomId: rId,
            kind: 'LESSON',
            dayOfWeek: existing.dayOfWeek,
            session: existing.session,
            periodNo: existing.periodNo,
            isLocked: false,
          };
          if (occupancy.conflict(tryNew) === null) {
            placedReplacement = tryNew;
            break;
          }
        }

        if (placedReplacement) {
          occupancy.add(placedReplacement);
          const existingReq = store.requirements.find(
            (r) => r.classId === existing.classId && r.subjectId === existing.subjectId
          );
          if (existingReq) {
            const altOptions = getValidPlacements(existingReq);
            if (altOptions.length > 0) {
              occupancy.add(altOptions[0].entry);
              unplaced.splice(uIdx, 1);
              repaired = true;
              break;
            }
          }
          occupancy.remove(placedReplacement);
        }

        occupancy.add(existing);
      }

      if (repaired) continue;
    }
  }

  // 5. Seeded local search optimization (intra-class swaps + empty-slot moves)
  const movable = occupancy.entries.filter((e) => !e.isLocked && e.kind === 'LESSON');
  if (movable.length > 1) {
    let bestCost = scoreWorkingSoftPenalty(occupancy, store);
    const iterations = 180;

    for (let iter = 0; iter < iterations && bestCost > 0; iter++) {
      const a = movable[randomInt(rng, movable.length)];
      if (rng() < 0.65) {
        // Intra-class swap between two unlocked lessons of the same class
        const sameClass = movable.filter(
          (e) => e !== a && e.classId === a.classId && e.subjectId !== a.subjectId
        );
        if (sameClass.length === 0) continue;
        const b = sameClass[randomInt(rng, sameClass.length)];

        occupancy.remove(a);
        occupancy.remove(b);

        const aSwapped: WorkingEntry = {
          ...a,
          dayOfWeek: b.dayOfWeek,
          periodNo: b.periodNo,
        };
        const bSwapped: WorkingEntry = {
          ...b,
          dayOfWeek: a.dayOfWeek,
          periodNo: a.periodNo,
        };

        if (occupancy.conflict(aSwapped) === null) {
          occupancy.add(aSwapped);
          if (occupancy.conflict(bSwapped) === null) {
            occupancy.add(bSwapped);
            const nextCost = scoreWorkingSoftPenalty(occupancy, store);
            if (nextCost < bestCost) {
              bestCost = nextCost;
              movable[movable.indexOf(a)] = aSwapped;
              movable[movable.indexOf(b)] = bSwapped;
              continue;
            }
            occupancy.remove(bSwapped);
          }
          occupancy.remove(aSwapped);
        }

        occupancy.add(a);
        occupancy.add(b);
      } else {
        // Move unlocked lesson to an empty slot of the same class
        const newDay = 1 + randomInt(rng, 6);
        const newPeriod = 1 + randomInt(rng, 5);
        if (isFixedSlot(newDay, newPeriod) !== null) continue;
        if (newDay === a.dayOfWeek && newPeriod === a.periodNo) continue;

        occupancy.remove(a);
        const moved: WorkingEntry = {
          ...a,
          dayOfWeek: newDay,
          periodNo: newPeriod,
        };
        if (occupancy.conflict(moved) === null) {
          occupancy.add(moved);
          const nextCost = scoreWorkingSoftPenalty(occupancy, store);
          if (nextCost < bestCost) {
            bestCost = nextCost;
            movable[movable.indexOf(a)] = moved;
            continue;
          }
          occupancy.remove(moved);
        }
        occupancy.add(a);
      }
    }
  }

  // Sort entries deterministically and assign stable incremental IDs
  const sortedWorking = [...occupancy.entries].sort(
    (a, b) =>
      a.classId - b.classId ||
      a.dayOfWeek - b.dayOfWeek ||
      a.session.localeCompare(b.session) ||
      a.periodNo - b.periodNo
  );

  const builtEntries = sortedWorking.map((w) =>
    buildEntryItem(
      ++nextEntryIdRef.current,
      w.classId,
      w.subjectId,
      w.teacherId,
      w.roomId,
      w.kind,
      w.dayOfWeek,
      w.session,
      w.periodNo,
      w.isLocked
    )
  );

  const computedViolations = [
    ...preViolations,
    ...computeTimetableViolations(store, builtEntries),
  ];

  return { entries: builtEntries, violations: computedViolations };
}

// ============================================================================
// Stateful Fixture Store & Access Control
// ============================================================================

let termStores = new Map<number, TermTimetableStore>();
let versionStore: StoredVersionRecord[] = [];
let nextVersionId = 1;
let nextEntryId = 1000;
let primaryTermBound = false;

function ensureTermStore(termId: number): TermTimetableStore {
  const safeTermId = Number.isInteger(termId) && termId > 0 ? termId : DEFAULT_TIMETABLE_TERM_ID;
  const existing = termStores.get(safeTermId);
  if (existing) return existing;

  const created: TermTimetableStore = {
    termId: safeTermId,
    requirements: createBaseRequirements(),
    unavailability: createBaseUnavailability(),
    constraints: createBaseConstraints(),
  };
  termStores.set(safeTermId, created);
  return created;
}

/**
 * Gắn phiên bản công bố mặc định `id: 1` (`TKB HK1 chính thức`) vào học kỳ chính đầu tiên
 * mà giao diện truy vấn (dù client dùng `termId = 1` ở chế độ offline hay `termId = 5` từ catalog thật).
 */
function bindInitialTermIfNeeded(requestedTermId: number | undefined): number {
  const normalized =
    requestedTermId !== undefined && Number.isInteger(requestedTermId) && requestedTermId > 0
      ? requestedTermId
      : DEFAULT_TIMETABLE_TERM_ID;

  if (!primaryTermBound) {
    primaryTermBound = true;
    if (
      normalized !== DEFAULT_TIMETABLE_TERM_ID &&
      versionStore.length === 1 &&
      versionStore[0].id === 1
    ) {
      versionStore[0].termId = normalized;
      const defaultStore = termStores.get(DEFAULT_TIMETABLE_TERM_ID);
      if (defaultStore && !termStores.has(normalized)) {
        termStores.set(normalized, { ...defaultStore, termId: normalized });
      }
    }
  }

  return normalized;
}

let cachedInitialSeedResult: {
  entries: TimetableEntryItem[];
  violations: TimetableViolationItem[];
  maxEntryId: number;
} | null = null;

function initializeFixtureState(): void {
  termStores = new Map<number, TermTimetableStore>();
  versionStore = [];
  nextVersionId = 1;
  nextEntryId = 1000;
  primaryTermBound = false;

  const hk1Store = ensureTermStore(DEFAULT_TIMETABLE_TERM_ID);
  if (!cachedInitialSeedResult) {
    const idCounter = { current: nextEntryId };
    const solved = runTimetableSolver(hk1Store, 202611, [], idCounter);
    cachedInitialSeedResult = {
      entries: solved.entries,
      violations: solved.violations,
      maxEntryId: idCounter.current,
    };
  }
  nextEntryId = cachedInitialSeedResult.maxEntryId;

  versionStore.push({
    id: nextVersionId++,
    termId: DEFAULT_TIMETABLE_TERM_ID,
    name: 'TKB HK1 chính thức',
    status: 'PUBLISHED',
    version: 3,
    seed: 202611,
    generatedAt: '2026-09-01T08:00:00+07:00',
    submittedAt: '2026-09-01T09:15:00+07:00',
    approvedBy: 2,
    approvedAt: '2026-09-01T14:30:00+07:00',
    publishedAt: '2026-09-01T16:00:00+07:00',
    entries: cachedInitialSeedResult.entries.map((e) => ({ ...e })),
    violations: cachedInitialSeedResult.violations.map((v) => ({
      ...v,
      details: { ...v.details },
    })),
  });
}

initializeFixtureState();

export function resetTimetableFixtures(): void {
  initializeFixtureState();
}

function getViewerRoles(viewer: Principal | null | undefined): Set<string> {
  if (!viewer?.grants) return new Set();
  return new Set(viewer.grants.map((g) => g.roleId));
}

function hasAnyRole(roles: Set<string>, targets: string[]): boolean {
  return targets.some((r) => roles.has(r));
}

function hasPermissionOrRole(
  viewer: Principal | null | undefined,
  permissionCode: string,
  allowedRoles: string[]
): boolean {
  if (viewer === undefined) return true;
  if (!viewer) return false;
  if (viewer.permissions?.includes(permissionCode)) return true;
  const roles = getViewerRoles(viewer);
  return hasAnyRole(roles, allowedRoles);
}

function assertAuthenticatedIfProvided(
  viewer: Principal | null | undefined
): asserts viewer is Principal | undefined {
  if (viewer === null) {
    throw new ApiError(401, 'Phiên làm việc chưa được xác thực. Vui lòng đăng nhập lại.');
  }
}

function assertConfigReadAccess(viewer: Principal | null | undefined): void {
  assertAuthenticatedIfProvided(viewer);
  if (viewer === undefined) return;
  const roles = getViewerRoles(viewer);
  if (
    !hasAnyRole(roles, [
      'admin',
      'principal',
      'hieu_truong',
      'pho_hieu_truong',
      'giao_vu',
    ])
  ) {
    throw new ApiError(403, 'Chỉ Giáo vụ và Ban Giám hiệu mới có quyền truy cập cấu hình thời khóa biểu.');
  }
}

function assertGiaoVuWriteAccess(viewer: Principal | null | undefined, actionLabel: string): void {
  assertAuthenticatedIfProvided(viewer);
  if (viewer === undefined) return;
  const roles = getViewerRoles(viewer);
  if (!hasAnyRole(roles, ['giao_vu', 'admin'])) {
    throw new ApiError(403, `Bạn không có quyền ${actionLabel}. Thao tác này dành cho Giáo vụ.`);
  }
}

function assertApproveAccess(viewer: Principal | null | undefined): void {
  assertAuthenticatedIfProvided(viewer);
  if (viewer === undefined) return;
  if (
    !hasPermissionOrRole(viewer, 'TIMETABLE_APPROVE', [
      'principal',
      'hieu_truong',
      'pho_hieu_truong',
      'admin',
    ])
  ) {
    throw new ApiError(403, 'Chỉ Hiệu trưởng hoặc Phó Hiệu trưởng chuyên môn mới có quyền phê duyệt thời khóa biểu.');
  }
}

function computeVersionPermissions(
  record: StoredVersionRecord,
  viewer: Principal | null | undefined
): TimetableVersionPermissions {
  if (viewer === undefined) {
    return {
      canEdit: record.status === 'DRAFT',
      canSubmit: record.status === 'DRAFT',
      canApprove: record.status === 'SUBMITTED',
      canPublish: record.status === 'APPROVED',
      canDelete: record.status !== 'PUBLISHED',
    };
  }
  if (!viewer) {
    return { canEdit: false, canSubmit: false, canApprove: false, canPublish: false, canDelete: false };
  }

  const isGiaoVu = hasPermissionOrRole(viewer, 'TIMETABLE_GENERATE', ['giao_vu', 'admin']);
  const canPublishRole = hasPermissionOrRole(viewer, 'TIMETABLE_PUBLISH', ['giao_vu', 'admin']);
  const isApprover = hasPermissionOrRole(viewer, 'TIMETABLE_APPROVE', [
    'principal',
    'hieu_truong',
    'pho_hieu_truong',
    'admin',
  ]);

  return {
    canEdit: isGiaoVu && record.status === 'DRAFT',
    canSubmit: isGiaoVu && record.status === 'DRAFT',
    canApprove: isApprover && record.status === 'SUBMITTED',
    canPublish: canPublishRole && record.status === 'APPROVED',
    canDelete: (isGiaoVu || isApprover) && record.status !== 'PUBLISHED',
  };
}

function toVersionSummary(
  record: StoredVersionRecord,
  viewer: Principal | null | undefined
): TimetableVersionSummary {
  return {
    id: record.id,
    termId: record.termId,
    name: record.name,
    status: record.status,
    version: record.version,
    seed: record.seed,
    violationCount: record.violations.length,
    generatedAt: record.generatedAt,
    submittedAt: record.submittedAt,
    approvedBy: record.approvedBy,
    approvedAt: record.approvedAt,
    publishedAt: record.publishedAt,
    permissions: computeVersionPermissions(record, viewer),
  };
}

function clonePeriods(): TimetablePeriod[] {
  return FIXED_PERIODS.map((p) => ({ ...p }));
}

function cloneEntries(entries: TimetableEntryItem[]): TimetableEntryItem[] {
  return entries.map((e) => ({ ...e }));
}

function cloneViolations(violations: TimetableViolationItem[]): TimetableViolationItem[] {
  return violations.map((v) => ({ ...v, details: { ...v.details } }));
}

function foldAscii(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

function resolveViewerTeacherId(viewer: Principal): number | null {
  if (teacherById.has(viewer.id)) {
    return viewer.id;
  }

  if (viewer.fullName) {
    const targetName = foldAscii(viewer.fullName);
    const byName = FIXTURE_TEACHERS.find((t) => foldAscii(t.name) === targetName);
    if (byName) return byName.id;
  }

  const emailOrUser = foldAscii(`${viewer.username ?? ''} ${viewer.email ?? ''}`);
  if (emailOrUser.includes('bich')) return 8;
  if (emailOrUser.includes('nam') || emailOrUser.includes('toan')) return 7;
  if (emailOrUser.includes('ha')) return 9;
  if (emailOrUser.includes('khoi')) return 106;

  const roles = getViewerRoles(viewer);
  if (roles.has('gv_chunhiem')) {
    const classGrant = viewer.grants.find(
      (g) => g.roleId === 'gv_chunhiem' && g.scopeType === 'CLASS' && g.scopeId !== '*'
    );
    if (classGrant) {
      const byClass = FIXTURE_CLASSES_META.find(
        (c) =>
          c.id === Number(classGrant.scopeId) ||
          c.name.toUpperCase() === classGrant.scopeId.toUpperCase()
      );
      if (byClass) return byClass.homeroomTeacherId;
    }
    return 8; // Trần Thị Bích - GVCN 12A1
  }

  if (hasAnyRole(roles, ['teacher', 'gv_bomon', 'to_truong', 'to_pho'])) {
    return 7; // Lê Hoàng Nam
  }

  return null;
}

function resolveStudentClassId(viewer: Principal): number {
  for (const grant of viewer.grants) {
    if (grant.scopeType === 'CLASS' && grant.scopeId && grant.scopeId !== '*') {
      const byId = classById.get(Number(grant.scopeId));
      if (byId) return byId.id;
      const byName = FIXTURE_CLASSES_META.find(
        (c) => c.name.toUpperCase() === grant.scopeId.toUpperCase()
      );
      if (byName) return byName.id;
    }
  }
  return STUDENT_CLASS_MAP[viewer.id] ?? 1; // Mặc định lớp 12A1
}

function resolveGuardianClassId(viewer: Principal, requestedStudentId?: number): number {
  const explicitLinkedIds = new Set<number>();
  for (const grant of viewer.grants) {
    if (grant.roleId === 'guardian' && grant.scopeType === 'STUDENT' && grant.scopeId !== '*') {
      const parsed = Number(grant.scopeId);
      if (Number.isInteger(parsed) && parsed > 0) {
        explicitLinkedIds.add(parsed);
      }
    }
  }

  const verifiedStudentIds =
    explicitLinkedIds.size > 0 ? explicitLinkedIds : new Set<number>([13, 14]);

  if (requestedStudentId !== undefined) {
    if (!verifiedStudentIds.has(requestedStudentId)) {
      throw new ApiError(
        403,
        'Bạn chỉ được xem thời khóa biểu của học sinh đã xác minh liên kết phụ huynh.'
      );
    }
    return STUDENT_CLASS_MAP[requestedStudentId] ?? 1;
  }

  const firstLinked = [...verifiedStudentIds][0] ?? 13;
  return STUDENT_CLASS_MAP[firstLinked] ?? 1;
}

function currentVietnamIso(): string {
  return new Date().toISOString();
}

// ============================================================================
// Exported Fixture Operations
// ============================================================================

export function getFixtureTimetableConfig(
  termId: number,
  viewer?: Principal | null
): TimetableConfig {
  assertConfigReadAccess(viewer);
  const resolvedTermId = bindInitialTermIfNeeded(termId);
  const store = ensureTermStore(resolvedTermId);

  return {
    termId: store.termId,
    periods: clonePeriods(),
    classes: FIXTURE_CLASSES_META.map(({ id, name, grade, session, roomId }) => ({
      id,
      name,
      grade,
      session,
      roomId,
    })),
    teachers: FIXTURE_TEACHERS.map((t) => ({ ...t })),
    rooms: FIXTURE_ROOMS.map((r) => ({ ...r })),
    requirements: store.requirements.map((r) => ({ ...r })),
    unavailability: store.unavailability.map((u) => ({ ...u })),
    constraints: store.constraints.map((c) => ({ ...c, params: { ...c.params } })),
  };
}

export function refreshFixtureRequirements(
  termId: number,
  viewer?: Principal | null
): TimetableRequirementItem[] {
  assertGiaoVuWriteAccess(viewer, 'đồng bộ phân phối chương trình');
  const resolvedTermId = bindInitialTermIfNeeded(termId);
  const store = ensureTermStore(resolvedTermId);

  const prevMap = new Map(
    store.requirements.map((r) => [`${r.classId}::${r.subjectId}::${r.teacherId}`, r])
  );
  const fresh = createBaseRequirements().map((base) => {
    const prev = prevMap.get(`${base.classId}::${base.subjectId}::${base.teacherId}`);
    if (!prev) return base;
    return {
      ...base,
      preferDouble: prev.preferDouble,
      roomType: prev.roomType,
    };
  });

  store.requirements = fresh;
  return store.requirements.map((r) => ({ ...r }));
}

export function updateFixtureRequirements(
  payload: UpdateTimetableRequirementsPayload,
  viewer?: Principal | null
): TimetableRequirementItem[] {
  assertGiaoVuWriteAccess(viewer, 'cập nhật yêu cầu số tiết');
  if (!Array.isArray(payload.items)) {
    throw new ApiError(400, 'Danh sách yêu cầu tiết học không hợp lệ.');
  }

  const resolvedTermId = bindInitialTermIfNeeded(payload.termId);
  const store = ensureTermStore(resolvedTermId);
  const validRoomTypes = new Set<RoomType>(['CLASSROOM', 'LAB', 'GYM', 'LIBRARY']);

  for (const item of payload.items) {
    if (!classById.has(item.classId)) {
      throw new ApiError(400, `Lớp học ID=${item.classId} không tồn tại trong kỳ.`);
    }
    if (!teacherById.has(item.teacherId)) {
      throw new ApiError(400, `Giáo viên ID=${item.teacherId} không thuộc phân công hợp lệ.`);
    }
    if (
      !Number.isInteger(item.periodsPerWeek) ||
      item.periodsPerWeek < 1 ||
      item.periodsPerWeek > 30
    ) {
      throw new ApiError(400, 'Số tiết/tuần phải là số nguyên từ 1 đến 30.');
    }
    if (item.roomType !== null && !validRoomTypes.has(item.roomType)) {
      throw new ApiError(400, `Loại phòng ${String(item.roomType)} không hợp lệ.`);
    }
  }

  const byKey = new Map(store.requirements.map((r) => [reqKey(r.classId, r.subjectId), r]));
  for (const item of payload.items) {
    byKey.set(reqKey(item.classId, item.subjectId), {
      classId: item.classId,
      subjectId: item.subjectId,
      teacherId: item.teacherId,
      periodsPerWeek: item.periodsPerWeek,
      preferDouble: Boolean(item.preferDouble),
      roomType: item.roomType ?? null,
    });
  }

  store.requirements = [...byKey.values()];
  return store.requirements.map((r) => ({ ...r }));
}

export function updateFixtureUnavailability(
  teacherId: number,
  payload: UpdateTeacherUnavailabilityPayload,
  viewer?: Principal | null
): TeacherUnavailabilitySlot[] {
  assertGiaoVuWriteAccess(viewer, 'cập nhật lịch bận giáo viên');
  if (!teacherById.has(teacherId)) {
    throw new ApiError(404, 'Không tìm thấy giáo viên trong danh mục.');
  }
  if (!Array.isArray(payload.slots)) {
    throw new ApiError(400, 'Danh sách khung giờ bận không hợp lệ.');
  }

  const resolvedTermId = bindInitialTermIfNeeded(payload.termId);
  const store = ensureTermStore(resolvedTermId);
  const seen = new Set<string>();
  const normalizedTeacherSlots: TeacherUnavailabilitySlot[] = [];

  for (const slot of payload.slots) {
    if (
      !Number.isInteger(slot.dayOfWeek) ||
      slot.dayOfWeek < 1 ||
      slot.dayOfWeek > 6 ||
      !Number.isInteger(slot.periodNo) ||
      slot.periodNo < 1 ||
      slot.periodNo > 5 ||
      (slot.session !== 'MORNING' && slot.session !== 'AFTERNOON')
    ) {
      throw new ApiError(
        400,
        'Khung giờ bận không hợp lệ (chỉ chấp nhận Thứ Hai..Thứ Bảy, Buổi sáng/chiều, Tiết 1..5).'
      );
    }

    const dedupeKey = slotKey(slot.dayOfWeek, slot.session, slot.periodNo);
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    normalizedTeacherSlots.push({
      teacherId,
      dayOfWeek: slot.dayOfWeek,
      session: slot.session,
      periodNo: slot.periodNo,
      reason: slot.reason?.trim() ? slot.reason.trim() : null,
    });
  }

  store.unavailability = [
    ...store.unavailability.filter((u) => u.teacherId !== teacherId),
    ...normalizedTeacherSlots,
  ];

  return normalizedTeacherSlots.map((s) => ({ ...s }));
}

export function updateFixtureConstraints(
  payload: UpdateTimetableConstraintsPayload,
  viewer?: Principal | null
): TimetableConstraintItem[] {
  assertGiaoVuWriteAccess(viewer, 'điều chỉnh trọng số ràng buộc mềm');
  if (!Array.isArray(payload.items)) {
    throw new ApiError(400, 'Danh sách ràng buộc không hợp lệ.');
  }

  const resolvedTermId = bindInitialTermIfNeeded(payload.termId);
  const store = ensureTermStore(resolvedTermId);
  const existingMap = new Map(store.constraints.map((c) => [c.key, c]));

  for (const item of payload.items) {
    const current = existingMap.get(item.key);
    if (!current) {
      throw new ApiError(400, `Ràng buộc ${item.key} không tồn tại trong kỳ.`);
    }
    if (current.isHard) {
      throw new ApiError(400, `Không thể chỉnh trọng số cho ràng buộc cứng (${item.key}).`);
    }
    if (!Number.isInteger(item.weight) || item.weight < 0 || item.weight > 100) {
      throw new ApiError(400, 'Trọng số ràng buộc mềm phải nằm trong khoảng 0..100.');
    }
    existingMap.set(item.key, {
      ...current,
      weight: item.weight,
      params: item.params ? { ...item.params } : { ...current.params },
    });
  }

  store.constraints = [...existingMap.values()];
  return store.constraints.map((c) => ({ ...c, params: { ...c.params } }));
}

export function listFixtureVersions(
  termId: number,
  viewer?: Principal | null
): TimetableVersionSummary[] {
  assertConfigReadAccess(viewer);
  const resolvedTermId = bindInitialTermIfNeeded(termId);

  return versionStore
    .filter((v) => v.termId === resolvedTermId)
    .sort((a, b) => b.id - a.id)
    .map((v) => toVersionSummary(v, viewer));
}

export function generateFixtureTimetable(
  payload: GenerateTimetablePayload,
  viewer?: Principal | null
): GenerateTimetableResponse {
  assertGiaoVuWriteAccess(viewer, 'xếp thời khóa biểu tự động');
  const trimmedName = payload.name?.trim();
  if (!trimmedName) {
    throw new ApiError(400, 'Vui lòng nhập tên phiên bản thời khóa biểu.');
  }

  const resolvedTermId = bindInitialTermIfNeeded(payload.termId);
  const store = ensureTermStore(resolvedTermId);

  let lockedEntries: TimetableEntryItem[] = [];
  if (payload.baseVersionId != null) {
    const baseVersion = versionStore.find((v) => v.id === payload.baseVersionId);
    if (!baseVersion) {
      throw new ApiError(404, 'Không tìm thấy phiên bản gốc để kế thừa các tiết khóa.');
    }
    if (baseVersion.termId !== resolvedTermId) {
      throw new ApiError(400, 'Phiên bản gốc phải thuộc cùng học kỳ với phiên bản mới.');
    }
    lockedEntries = baseVersion.entries.filter((e) => e.isLocked && e.kind === 'LESSON');
  }

  const seed =
    payload.seed !== undefined && Number.isFinite(payload.seed)
      ? payload.seed | 0
      : 202611 + nextVersionId;

  const idCounter = { current: nextEntryId };
  const solved = runTimetableSolver(store, seed, lockedEntries, idCounter);
  nextEntryId = idCounter.current;

  const created: StoredVersionRecord = {
    id: nextVersionId++,
    termId: resolvedTermId,
    name: trimmedName,
    status: 'DRAFT',
    version: 1,
    seed,
    generatedAt: currentVietnamIso(),
    submittedAt: null,
    approvedBy: null,
    approvedAt: null,
    publishedAt: null,
    entries: solved.entries,
    violations: solved.violations,
  };

  versionStore.push(created);

  const summary = toVersionSummary(created, viewer);
  return {
    versionId: created.id,
    version: summary,
    violations: cloneViolations(created.violations),
  };
}

export function getFixtureVersionDetail(
  versionId: number,
  params: TimetableVersionFilterParams = {},
  viewer?: Principal | null
): TimetableVersionDetail {
  assertAuthenticatedIfProvided(viewer);
  const record = versionStore.find((v) => v.id === versionId);
  if (!record) {
    throw new ApiError(404, 'Không tìm thấy phiên bản thời khóa biểu yêu cầu.');
  }

  let scopedTeacherFilter: number | undefined = params.teacherId;

  if (viewer !== undefined && viewer !== null) {
    const roles = getViewerRoles(viewer);
    const isAdminOrLeadership = hasAnyRole(roles, [
      'admin',
      'principal',
      'hieu_truong',
      'pho_hieu_truong',
      'giao_vu',
    ]);

    if (!isAdminOrLeadership) {
      if (hasAnyRole(roles, ['teacher', 'gv_bomon', 'gv_chunhiem', 'to_truong', 'to_pho'])) {
        if (record.status !== 'PUBLISHED') {
          throw new ApiError(403, 'Giáo viên chỉ được xem phiên bản thời khóa biểu đã công bố.');
        }
        const ownTeacherId = resolveViewerTeacherId(viewer);
        if (ownTeacherId != null && scopedTeacherFilter === undefined) {
          scopedTeacherFilter = ownTeacherId;
        }
      } else {
        throw new ApiError(
          403,
          'Học sinh và Phụ huynh vui lòng tra cứu tại mục Thời khóa biểu của tôi.'
        );
      }
    }
  }

  const filteredEntries = record.entries.filter((entry) => {
    if (params.classId !== undefined && entry.classId !== Number(params.classId)) {
      return false;
    }
    if (scopedTeacherFilter !== undefined && entry.teacherId !== Number(scopedTeacherFilter)) {
      return false;
    }
    if (params.roomId !== undefined && entry.roomId !== Number(params.roomId)) {
      return false;
    }
    return true;
  });

  return {
    version: toVersionSummary(record, viewer),
    periods: clonePeriods(),
    entries: cloneEntries(filteredEntries),
    violations: cloneViolations(record.violations),
  };
}

export function moveFixtureEntry(
  versionId: number,
  entryId: number,
  payload: MoveTimetableEntryPayload,
  viewer?: Principal | null
): MoveTimetableEntryResponse {
  assertGiaoVuWriteAccess(viewer, 'chỉnh sửa tay thời khóa biểu');

  const record = versionStore.find((v) => v.id === versionId);
  if (!record) {
    throw new ApiError(404, 'Không tìm thấy phiên bản thời khóa biểu.');
  }
  if (record.status !== 'DRAFT') {
    throw new ApiError(
      409,
      'Chỉ được phép chỉnh sửa tay các tiết học khi phiên bản đang ở trạng thái Bản nháp (DRAFT).'
    );
  }
  if (payload.version !== record.version) {
    throw new ApiError(
      409,
      'Phiên bản thời khóa biểu vừa được cập nhật bởi thao tác khác. Vui lòng tải lại.'
    );
  }

  const targetEntry = record.entries.find((e) => e.id === entryId);
  if (!targetEntry) {
    throw new ApiError(404, 'Không tìm thấy tiết học cần di chuyển trong phiên bản này.');
  }

  if (targetEntry.kind === 'SALUTE' || targetEntry.kind === 'HOMEROOM') {
    throw new ApiError(
      409,
      'Tiết Chào cờ đầu tuần và Sinh hoạt lớp là tiết cố định, không được phép di chuyển hoặc mở khóa.'
    );
  }

  if (
    !Number.isInteger(payload.dayOfWeek) ||
    payload.dayOfWeek < 1 ||
    payload.dayOfWeek > 6 ||
    !Number.isInteger(payload.periodNo) ||
    payload.periodNo < 1 ||
    payload.periodNo > 5 ||
    (payload.session !== 'MORNING' && payload.session !== 'AFTERNOON')
  ) {
    throw new ApiError(
      409,
      'Sai khung tiết: chỉ chấp nhận Thứ Hai..Thứ Bảy (1..6), Buổi sáng/chiều và Tiết 1..5.'
    );
  }

  const fixedAtTarget = isFixedSlot(payload.dayOfWeek, payload.periodNo);
  if (fixedAtTarget !== null) {
    throw new ApiError(
      409,
      `Không thể xếp vào ô tiết cố định (${fixedAtTarget === 'SALUTE' ? 'Chào cờ đầu tuần Thứ Hai tiết 1' : 'Sinh hoạt lớp Thứ Bảy tiết 5'}).`
    );
  }

  const cls = classById.get(targetEntry.classId);
  if (!cls || payload.session !== cls.session) {
    throw new ApiError(
      409,
      `Sai buổi học: Lớp ${targetEntry.className} chỉ học ${cls?.session === 'AFTERNOON' ? 'Buổi chiều' : 'Buổi sáng'}.`
    );
  }

  const store = ensureTermStore(record.termId);
  const dayLabel = DAY_OF_WEEK_LABELS[payload.dayOfWeek] ?? `Thứ ${payload.dayOfWeek + 1}`;
  const sessionLabel = TIMETABLE_SESSION_LABELS[payload.session];

  // Check class collision (exclude targetEntry itself when toggling lock on same slot)
  const classCollision = record.entries.find(
    (other) =>
      other.id !== targetEntry.id &&
      other.classId === targetEntry.classId &&
      other.dayOfWeek === payload.dayOfWeek &&
      other.session === payload.session &&
      other.periodNo === payload.periodNo
  );
  if (classCollision) {
    throw new ApiError(
      409,
      `Trùng lịch lớp ${targetEntry.className}: ${dayLabel} (${sessionLabel} - Tiết ${payload.periodNo}) đã có môn ${classCollision.subjectName}.`
    );
  }

  // Check teacher unavailability & teacher collision
  if (targetEntry.teacherId != null) {
    const busySlot = store.unavailability.find(
      (u) =>
        u.teacherId === targetEntry.teacherId &&
        u.dayOfWeek === payload.dayOfWeek &&
        u.session === payload.session &&
        u.periodNo === payload.periodNo
    );
    if (busySlot) {
      throw new ApiError(
        409,
        `Giáo viên ${targetEntry.teacherName ?? `#${targetEntry.teacherId}`} bận vào ${dayLabel} (${sessionLabel} - Tiết ${payload.periodNo})${busySlot.reason ? `: ${busySlot.reason}` : ''}.`
      );
    }

    const teacherCollision = record.entries.find(
      (other) =>
        other.id !== targetEntry.id &&
        other.teacherId === targetEntry.teacherId &&
        other.dayOfWeek === payload.dayOfWeek &&
        other.session === payload.session &&
        other.periodNo === payload.periodNo
    );
    if (teacherCollision) {
      throw new ApiError(
        409,
        `Trùng lịch giáo viên: ${targetEntry.teacherName ?? 'Giáo viên'} đang dạy lớp ${teacherCollision.className} (${teacherCollision.subjectName}) vào ${dayLabel} tiết ${payload.periodNo}.`
      );
    }
  }

  // Check room validity & room collision
  const effectiveRoomId =
    payload.roomId !== undefined ? payload.roomId : (targetEntry.roomId ?? cls.roomId);
  const req = store.requirements.find(
    (r) => r.classId === targetEntry.classId && r.subjectId === targetEntry.subjectId
  );

  if (effectiveRoomId == null && req?.roomType != null) {
    throw new ApiError(
      409,
      `Môn ${targetEntry.subjectName} bắt buộc chọn phòng chức năng (${req.roomType}).`
    );
  }

  let resolvedRoomName: string | null = null;
  if (effectiveRoomId != null) {
    const room = roomById.get(effectiveRoomId);
    if (!room) {
      throw new ApiError(409, `Phòng học ID=${effectiveRoomId} không tồn tại.`);
    }
    if (room.capacity < cls.size) {
      throw new ApiError(
        409,
        `Phòng ${room.name} (sức chứa ${room.capacity}) không đủ chỗ cho lớp ${cls.name} (${cls.size} học sinh).`
      );
    }
    if (req?.roomType != null && room.type !== req.roomType) {
      throw new ApiError(
        409,
        `Sai loại phòng: Môn ${targetEntry.subjectName} yêu cầu phòng ${req.roomType}, không thể xếp vào ${room.name}.`
      );
    }

    const roomCollision = record.entries.find(
      (other) =>
        other.id !== targetEntry.id &&
        other.roomId === effectiveRoomId &&
        other.dayOfWeek === payload.dayOfWeek &&
        other.session === payload.session &&
        other.periodNo === payload.periodNo
    );
    if (roomCollision) {
      throw new ApiError(
        409,
        `Trùng phòng học: ${room.name} đang được lớp ${roomCollision.className} sử dụng vào ${dayLabel} (${sessionLabel} - Tiết ${payload.periodNo}).`
      );
    }
    resolvedRoomName = room.name;
  }

  targetEntry.dayOfWeek = payload.dayOfWeek;
  targetEntry.session = payload.session;
  targetEntry.periodNo = payload.periodNo;
  targetEntry.roomId = effectiveRoomId ?? null;
  targetEntry.roomName = resolvedRoomName;
  targetEntry.isLocked = Boolean(payload.isLocked);

  record.entries.sort(
    (a, b) =>
      a.classId - b.classId ||
      a.dayOfWeek - b.dayOfWeek ||
      a.session.localeCompare(b.session) ||
      a.periodNo - b.periodNo
  );

  record.version += 1;
  record.violations = computeTimetableViolations(store, record.entries);

  return {
    version: toVersionSummary(record, viewer),
    entry: { ...targetEntry },
    violations: cloneViolations(record.violations),
  };
}

export function submitFixtureVersion(
  versionId: number,
  expectedVersion: number,
  viewer?: Principal | null
): TimetableVersionSummary {
  assertGiaoVuWriteAccess(viewer, 'gửi duyệt thời khóa biểu');
  const record = versionStore.find((v) => v.id === versionId);
  if (!record) {
    throw new ApiError(404, 'Không tìm thấy phiên bản thời khóa biểu.');
  }
  if (record.version !== expectedVersion) {
    throw new ApiError(409, 'Phiên bản đã thay đổi. Vui lòng tải lại trước khi gửi duyệt.');
  }
  if (record.status !== 'DRAFT') {
    throw new ApiError(409, 'Chỉ phiên bản ở trạng thái Bản nháp (DRAFT) mới có thể gửi BGH duyệt.');
  }

  record.status = 'SUBMITTED';
  record.submittedAt = currentVietnamIso();
  record.version += 1;

  return toVersionSummary(record, viewer);
}

export function approveFixtureVersion(
  versionId: number,
  expectedVersion: number,
  viewer?: Principal | null
): TimetableVersionSummary {
  assertApproveAccess(viewer);
  const record = versionStore.find((v) => v.id === versionId);
  if (!record) {
    throw new ApiError(404, 'Không tìm thấy phiên bản thời khóa biểu.');
  }
  if (record.version !== expectedVersion) {
    throw new ApiError(409, 'Phiên bản đã thay đổi. Vui lòng tải lại trước khi phê duyệt.');
  }
  if (record.status !== 'SUBMITTED') {
    throw new ApiError(
      409,
      'Chỉ phiên bản đang Chờ BGH duyệt (SUBMITTED) mới có thể thực hiện phê duyệt.'
    );
  }

  record.status = 'APPROVED';
  record.approvedBy = viewer?.id ?? 2;
  record.approvedAt = currentVietnamIso();
  record.version += 1;

  return toVersionSummary(record, viewer);
}

export function publishFixtureVersion(
  versionId: number,
  expectedVersion: number,
  viewer?: Principal | null
): TimetableVersionSummary {
  assertGiaoVuWriteAccess(viewer, 'công bố thời khóa biểu');
  const record = versionStore.find((v) => v.id === versionId);
  if (!record) {
    throw new ApiError(404, 'Không tìm thấy phiên bản thời khóa biểu.');
  }
  if (record.version !== expectedVersion) {
    throw new ApiError(409, 'Phiên bản đã thay đổi. Vui lòng tải lại trước khi công bố.');
  }
  if (record.status !== 'APPROVED') {
    throw new ApiError(
      409,
      'Chỉ phiên bản Đã phê duyệt (APPROVED) mới được phép công bố áp dụng chính thức.'
    );
  }

  for (const other of versionStore) {
    if (other.id !== record.id && other.termId === record.termId && other.status === 'PUBLISHED') {
      other.status = 'ARCHIVED';
      other.version += 1;
    }
  }

  record.status = 'PUBLISHED';
  record.publishedAt = currentVietnamIso();
  record.version += 1;

  return toVersionSummary(record, viewer);
}

export function getFixtureMyTimetable(
  viewer?: Principal | null,
  termId?: number,
  studentId?: number
): MyTimetableData {
  assertAuthenticatedIfProvided(viewer);
  const resolvedTermId = bindInitialTermIfNeeded(termId);

  const published = versionStore.find(
    (v) => v.termId === resolvedTermId && v.status === 'PUBLISHED'
  );

  if (!published) {
    return {
      version: null,
      periods: clonePeriods(),
      entries: [],
    };
  }

  if (viewer === undefined) {
    return {
      version: toVersionSummary(published, undefined),
      periods: clonePeriods(),
      entries: cloneEntries(published.entries.filter((e) => e.classId === 1)),
    };
  }

  const roles = getViewerRoles(viewer);

  if (roles.has('student')) {
    const targetClassId = resolveStudentClassId(viewer);
    return {
      version: toVersionSummary(published, viewer),
      periods: clonePeriods(),
      entries: cloneEntries(published.entries.filter((e) => e.classId === targetClassId)),
    };
  }

  if (roles.has('guardian')) {
    const childClassId = resolveGuardianClassId(viewer, studentId);
    return {
      version: toVersionSummary(published, viewer),
      periods: clonePeriods(),
      entries: cloneEntries(published.entries.filter((e) => e.classId === childClassId)),
    };
  }

  if (hasAnyRole(roles, ['teacher', 'gv_bomon', 'gv_chunhiem', 'to_truong', 'to_pho'])) {
    const teacherId = resolveViewerTeacherId(viewer);
    return {
      version: toVersionSummary(published, viewer),
      periods: clonePeriods(),
      entries:
        teacherId != null
          ? cloneEntries(published.entries.filter((e) => e.teacherId === teacherId))
          : [],
    };
  }

  if (hasAnyRole(roles, ['principal', 'hieu_truong', 'pho_hieu_truong', 'giao_vu', 'admin'])) {
    const maybeTeacherId = teacherById.has(viewer.id) ? viewer.id : null;
    return {
      version: toVersionSummary(published, viewer),
      periods: clonePeriods(),
      entries:
        maybeTeacherId != null
          ? cloneEntries(published.entries.filter((e) => e.teacherId === maybeTeacherId))
          : [],
    };
  }

  throw new ApiError(403, 'Tài khoản hiện tại không có quyền tra cứu thời khóa biểu cá nhân.');
}
