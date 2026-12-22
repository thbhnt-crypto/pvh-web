import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Input,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
  message,
} from 'antd';
import {
  Check,
  CheckCircle2,
  Info,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Sun,
  Sunset,
  Users,
} from 'lucide-react';
import { useAuth } from '@/context/useAuth';
import { timetableApi } from './api';
import type {
  RoomType,
  TeacherUnavailabilityInputSlot,
  TimetableClassItem,
  TimetableClassSession,
  TimetableConfig,
  TimetableRequirementItem,
  TimetableSession,
} from './types';
import {
  CLASS_SESSION_LABELS,
  DAY_OF_WEEK_LABELS,
  TIMETABLE_DAYS,
  TIMETABLE_PERIOD_NUMBERS,
  getConstraintDescription,
  getConstraintLabel,
  getSubjectCardPalette,
  getSubjectLabel,
} from './labels';

const BUSY_REASON_OPTIONS = [
  { value: 'Họp tổ', label: 'Lý do: Họp tổ' },
  { value: 'Họp chuyên môn', label: 'Lý do: Họp chuyên môn' },
  { value: 'Đi công tác', label: 'Lý do: Đi công tác' },
  { value: 'Đi học / Bồi dưỡng', label: 'Lý do: Đi học / Bồi dưỡng' },
  { value: 'Việc cá nhân', label: 'Lý do: Việc cá nhân' },
  { value: 'Bận khác', label: 'Lý do: Bận khác' },
];

const DEFAULT_BUSY_PERIOD_TIMES: Record<string, string> = {
  'MORNING:1': '07:00 – 07:45',
  'MORNING:2': '07:50 – 08:35',
  'MORNING:3': '08:55 – 09:40',
  'MORNING:4': '09:45 – 10:30',
  'MORNING:5': '10:35 – 11:20',
  'AFTERNOON:1': '13:00 – 13:45',
  'AFTERNOON:2': '13:50 – 14:35',
  'AFTERNOON:3': '14:55 – 15:40',
  'AFTERNOON:4': '15:45 – 16:30',
  'AFTERNOON:5': '16:35 – 17:20',
};

const MANDATORY_SCHEDULING_RULES = [
  'Không xếp giáo viên dạy hai lớp cùng lúc.',
  'Không xếp hai lớp học cùng phòng trong một tiết.',
  'Không xếp tiết vào giờ giáo viên đã đăng ký bận.',
  'Đảm bảo đúng buổi học, tiết cố định (Chào cờ, SHL) và đủ số tiết theo phân công.',
];

const PRIORITY_LEVEL_OPTIONS = [
  { value: 3, label: 'Cao' },
  { value: 2, label: 'Trung bình' },
  { value: 1, label: 'Thấp' },
  { value: 0, label: 'Không ưu tiên' },
];

const DEFAULT_SOFT_CONSTRAINT_WEIGHTS: Record<string, number> = {
  DOUBLE_PERIOD: 3,
  PREFER_DOUBLE: 3,
  SPLIT_TWO: 3,
  SPREAD_SUBJECT: 3,
  TEACHER_GAP: 2,
  TEACHER_MAX_PER_DAY: 2,
  MAX_CONSECUTIVE_TEACHER: 2,
  BALANCE_DAYS: 1,
  DAILY_BALANCE: 1,
};

const SOFT_CONSTRAINT_DISPLAY_ORDER = [
  'DOUBLE_PERIOD',
  'PREFER_DOUBLE',
  'BALANCE_DAYS',
  'DAILY_BALANCE',
  'SPLIT_TWO',
  'SPREAD_SUBJECT',
  'TEACHER_GAP',
  'TEACHER_MAX_PER_DAY',
  'MAX_CONSECUTIVE_TEACHER',
];

function weightToPriorityLevel(weight: number): number {
  if (weight <= 0) return 0;
  if (weight === 1) return 1;
  if (weight === 2) return 2;
  return 3;
}

function serializeBusySlots(slots: TeacherUnavailabilityInputSlot[]): string {
  return [...slots]
    .map((s) => `${s.session}:${s.dayOfWeek}:${s.periodNo}:${(s.reason ?? '').trim()}`)
    .sort()
    .join('|');
}

export interface TimetableConfigPanelProps {
  config: TimetableConfig;
  canManage: boolean;
}

export const TimetableConfigPanel: React.FC<TimetableConfigPanelProps> = ({ config, canManage }) => {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [classSearch, setClassSearch] = useState('');
  const [gradeFilter, setGradeFilter] = useState<number | 'ALL'>('ALL');
  const [selectedClassIds, setSelectedClassIds] = useState<number[]>([]);
  const [pendingClassSessions, setPendingClassSessions] = useState<
    Record<number, TimetableClassSession>
  >({});

  const [selectedClassFilter, setSelectedClassFilter] = useState<number | undefined>(config.classes[0]?.id);
  const [reqDraft, setReqDraft] = useState<TimetableRequirementItem[]>(config.requirements);

  const [selectedTeacherId, setSelectedTeacherId] = useState<number | undefined>(config.teachers[0]?.id);
  const [busyReason, setBusyReason] = useState('Họp tổ');
  const [busySlots, setBusySlots] = useState<TeacherUnavailabilityInputSlot[]>([]);

  const [constraintWeights, setConstraintWeights] = useState<Record<string, number>>({});

  useEffect(() => {
    setReqDraft(config.requirements);
  }, [config.requirements]);

  useEffect(() => {
    if (!selectedTeacherId && config.teachers.length > 0) {
      setSelectedTeacherId(config.teachers[0].id);
    }
  }, [config.teachers, selectedTeacherId]);

  useEffect(() => {
    if (!selectedTeacherId) {
      setBusySlots([]);
      return;
    }
    const existing = config.unavailability
      .filter((u) => u.teacherId === selectedTeacherId)
      .map((u) => ({
        dayOfWeek: u.dayOfWeek,
        session: u.session,
        periodNo: u.periodNo,
        reason: u.reason,
      }));
    setBusySlots(existing);
  }, [config.unavailability, selectedTeacherId]);

  useEffect(() => {
    const nextWeights: Record<string, number> = {};
    for (const c of config.constraints) {
      if (!c.isHard) {
        nextWeights[c.key] = weightToPriorityLevel(c.weight);
      }
    }
    setConstraintWeights(nextWeights);
  }, [config.constraints]);

  const refreshMutation = useMutation({
    mutationFn: () => timetableApi.refreshRequirements(config.termId, user),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['timetable', 'config'] });
      void message.success('Đã đồng bộ phân bố tiết từ phân công giảng dạy và CT 2018');
    },
  });

  const saveRequirementsMutation = useMutation({
    mutationFn: (items: TimetableRequirementItem[]) =>
      timetableApi.updateRequirements({ termId: config.termId, items }, user),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['timetable', 'config'] });
      void message.success('Đã lưu cấu hình phân bố số tiết và phòng bộ môn');
    },
  });

  const saveClassSessionsMutation = useMutation({
    mutationFn: async (changes: Array<{ classId: number; session: TimetableClassSession }>) => {
      for (const item of changes) {
        await timetableApi.updateClassSession(item.classId, item.session, user);
      }
      return changes.length;
    },
    onSuccess: (count) => {
      setPendingClassSessions({});
      setSelectedClassIds([]);
      void queryClient.invalidateQueries({ queryKey: ['timetable', 'config'] });
      void queryClient.invalidateQueries({ queryKey: ['academic', 'classes'] });
      void message.success(
        count === 1
          ? 'Đã lưu thay đổi buổi học của lớp'
          : `Đã lưu thay đổi buổi học cho ${count} lớp`
      );
    },
    onError: (err) => {
      void message.error(err instanceof Error ? err.message : 'Không thể lưu buổi học của lớp');
    },
  });

  const saveBusyMutation = useMutation({
    mutationFn: () =>
      timetableApi.updateUnavailability(
        selectedTeacherId!,
        { termId: config.termId, slots: busySlots },
        user
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['timetable', 'config'] });
      void message.success('Đã cập nhật khung giờ bận của giáo viên');
    },
  });

  const saveConstraintsMutation = useMutation({
    mutationFn: () =>
      timetableApi.updateConstraints(
        {
          termId: config.termId,
          items: Object.entries(constraintWeights).map(([key, weight]) => ({ key, weight })),
        },
        user
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['timetable', 'config'] });
      void message.success('Đã lưu quy tắc xếp lịch');
    },
  });

  const softConstraints = useMemo(() => {
    return config.constraints
      .filter((c) => !c.isHard)
      .slice()
      .sort((a, b) => {
        const idxA = SOFT_CONSTRAINT_DISPLAY_ORDER.indexOf(a.key);
        const idxB = SOFT_CONSTRAINT_DISPLAY_ORDER.indexOf(b.key);
        const rankA = idxA === -1 ? 999 : idxA;
        const rankB = idxB === -1 ? 999 : idxB;
        return rankA - rankB;
      });
  }, [config.constraints]);

  const hasConstraintChanges = useMemo(
    () =>
      softConstraints.some((c) => {
        const current = constraintWeights[c.key] ?? weightToPriorityLevel(c.weight);
        return current !== weightToPriorityLevel(c.weight);
      }),
    [softConstraints, constraintWeights]
  );

  const isDefaultConstraints = useMemo(
    () =>
      softConstraints.every((c) => {
        const current = constraintWeights[c.key] ?? weightToPriorityLevel(c.weight);
        const def = DEFAULT_SOFT_CONSTRAINT_WEIGHTS[c.key] ?? 2;
        return current === def;
      }),
    [softConstraints, constraintWeights]
  );

  const handleResetConstraintDefaults = () => {
    const next: Record<string, number> = {};
    for (const c of softConstraints) {
      next[c.key] = DEFAULT_SOFT_CONSTRAINT_WEIGHTS[c.key] ?? 2;
    }
    setConstraintWeights(next);
  };

  const teacherNameMap = new Map(config.teachers.map((t) => [t.id, t.name]));
  const roomMap = new Map(config.rooms.map((r) => [r.id, r]));

  const effectiveClassFilter = selectedClassFilter ?? config.classes[0]?.id;
  const activeClassItem = config.classes.find((c) => c.id === effectiveClassFilter);
  const activeClassRoom = activeClassItem?.roomId ? roomMap.get(activeClassItem.roomId) : undefined;
  const activeClassDefaultRoomLabel = activeClassRoom
    ? `${activeClassRoom.code} (Phòng lớp)`
    : 'Phòng lớp mặc định';
  const activeClassMaxSlots = activeClassItem?.session === 'BOTH' ? 41 : 30;

  const classSessionOptions = useMemo(
    () =>
      (['BOTH', 'MORNING', 'AFTERNOON'] as TimetableClassSession[]).map((value) => ({
        value,
        label: CLASS_SESSION_LABELS[value],
      })),
    []
  );

  const gradeOptions = useMemo(() => {
    const grades = Array.from(new Set(config.classes.map((c) => c.grade))).sort((a, b) => a - b);
    return [
      { value: 'ALL' as const, label: 'Tất cả khối' },
      ...grades.map((g) => ({ value: g, label: `Khối ${g}` })),
    ];
  }, [config.classes]);

  const weeklyPeriodsByClassId = useMemo(() => {
    const totals = new Map<number, number>();
    for (const req of reqDraft) {
      totals.set(req.classId, (totals.get(req.classId) ?? 0) + (req.periodsPerWeek || 0));
    }
    return totals;
  }, [reqDraft]);

  const filteredClasses = useMemo(() => {
    const keyword = classSearch.trim().toLowerCase();
    return config.classes.filter((c) => {
      if (gradeFilter !== 'ALL' && c.grade !== gradeFilter) return false;
      if (keyword) {
        const nameMatch = c.name.toLowerCase().includes(keyword);
        const gradeMatch = `khối ${c.grade}`.includes(keyword) || String(c.grade) === keyword;
        if (!nameMatch && !gradeMatch) return false;
      }
      return true;
    });
  }, [config.classes, classSearch, gradeFilter]);

  const pendingSessionChanges = useMemo(
    () =>
      config.classes
        .filter((c) => {
          const next = pendingClassSessions[c.id];
          return next !== undefined && next !== c.session;
        })
        .map((c) => ({ classId: c.id, session: pendingClassSessions[c.id]! })),
    [config.classes, pendingClassSessions]
  );

  const handleChangeClassSessionDraft = (classId: number, session: TimetableClassSession) => {
    const original = config.classes.find((c) => c.id === classId)?.session;
    setPendingClassSessions((prev) => {
      const next = { ...prev };
      if (original === session) {
        delete next[classId];
      } else {
        next[classId] = session;
      }
      return next;
    });
  };

  const handleBulkClassSessionChange = (session: TimetableClassSession) => {
    if (selectedClassIds.length === 0) return;
    setPendingClassSessions((prev) => {
      const next = { ...prev };
      for (const classId of selectedClassIds) {
        const original = config.classes.find((c) => c.id === classId)?.session;
        if (original === session) {
          delete next[classId];
        } else {
          next[classId] = session;
        }
      }
      return next;
    });
  };

  const filteredRequirements = useMemo(
    () => reqDraft.filter((r) => !effectiveClassFilter || r.classId === effectiveClassFilter),
    [reqDraft, effectiveClassFilter]
  );

  const savedClassRequirements = useMemo(
    () => config.requirements.filter((r) => !effectiveClassFilter || r.classId === effectiveClassFilter),
    [config.requirements, effectiveClassFilter]
  );

  const hasRequirementChanges = useMemo(() => {
    if (filteredRequirements.length !== savedClassRequirements.length) return true;
    const savedByKey = new Map(
      savedClassRequirements.map((r) => [`${r.classId}:${r.subjectId}`, r])
    );
    return filteredRequirements.some((r) => {
      const orig = savedByKey.get(`${r.classId}:${r.subjectId}`);
      if (!orig) return true;
      return (
        orig.periodsPerWeek !== r.periodsPerWeek ||
        orig.preferDouble !== r.preferDouble ||
        (orig.roomType ?? null) !== (r.roomType ?? null)
      );
    });
  }, [filteredRequirements, savedClassRequirements]);

  const activeClassSubjectPeriods = useMemo(
    () => filteredRequirements.reduce((sum, r) => sum + (r.periodsPerWeek || 0), 0),
    [filteredRequirements]
  );
  const activeClassTotalPeriods = activeClassSubjectPeriods > 0 ? activeClassSubjectPeriods + 2 : 0;

  const updateRequirementItem = (
    classId: number,
    subjectId: string,
    patch: Partial<TimetableRequirementItem>
  ) => {
    setReqDraft((prev) =>
      prev.map((item) => {
        if (item.classId !== classId || item.subjectId !== subjectId) return item;
        const updated = { ...item, ...patch };
        if (updated.periodsPerWeek < 2) {
          updated.preferDouble = false;
        }
        return updated;
      })
    );
  };

  const hasSaturdayClasses =
    config.classes.length === 0 || config.classes.some((c) => c.session !== 'BOTH');
  const busyDays: readonly number[] =
    hasSaturdayClasses || busySlots.some((s) => s.dayOfWeek === 6)
      ? TIMETABLE_DAYS
      : [1, 2, 3, 4, 5];

  const savedTeacherBusySlots = useMemo<TeacherUnavailabilityInputSlot[]>(() => {
    if (!selectedTeacherId) return [];
    return config.unavailability
      .filter((u) => u.teacherId === selectedTeacherId)
      .map((u) => ({
        dayOfWeek: u.dayOfWeek,
        session: u.session,
        periodNo: u.periodNo,
        reason: u.reason,
      }));
  }, [config.unavailability, selectedTeacherId]);

  const hasBusyChanges = useMemo(
    () => serializeBusySlots(busySlots) !== serializeBusySlots(savedTeacherBusySlots),
    [busySlots, savedTeacherBusySlots]
  );

  const periodTimeLabel = (session: TimetableSession, periodNo: number): string => {
    const matched = config.periods.find((p) => p.session === session && p.periodNo === periodNo);
    if (matched?.startTime && matched?.endTime) {
      return `${matched.startTime} – ${matched.endTime}`;
    }
    return DEFAULT_BUSY_PERIOD_TIMES[`${session}:${periodNo}`] ?? '';
  };

  const toggleBusyCell = (session: TimetableSession, dayOfWeek: number, periodNo: number) => {
    if (!canManage) return;
    setBusySlots((prev) => {
      const exists = prev.some(
        (s) => s.dayOfWeek === dayOfWeek && s.session === session && s.periodNo === periodNo
      );
      if (exists) {
        return prev.filter(
          (s) => !(s.dayOfWeek === dayOfWeek && s.session === session && s.periodNo === periodNo)
        );
      }
      return [
        ...prev,
        {
          dayOfWeek,
          session,
          periodNo,
          reason: busyReason.trim() || 'Họp tổ',
        },
      ];
    });
  };

  const toggleBusyDaySession = (session: TimetableSession, dayOfWeek: number) => {
    if (!canManage) return;
    setBusySlots((prev) => {
      const allSelected = TIMETABLE_PERIOD_NUMBERS.every((periodNo) =>
        prev.some((s) => s.session === session && s.dayOfWeek === dayOfWeek && s.periodNo === periodNo)
      );
      if (allSelected) {
        return prev.filter((s) => !(s.session === session && s.dayOfWeek === dayOfWeek));
      }
      const next = [...prev];
      const reason = busyReason.trim() || 'Họp tổ';
      for (const periodNo of TIMETABLE_PERIOD_NUMBERS) {
        const exists = next.some(
          (s) => s.session === session && s.dayOfWeek === dayOfWeek && s.periodNo === periodNo
        );
        if (!exists) {
          next.push({ dayOfWeek, session, periodNo, reason });
        }
      }
      return next;
    });
  };

  const toggleBusyWholeSession = (session: TimetableSession) => {
    if (!canManage) return;
    setBusySlots((prev) => {
      const allSelected = busyDays.every((dayOfWeek) =>
        TIMETABLE_PERIOD_NUMBERS.every((periodNo) =>
          prev.some((s) => s.session === session && s.dayOfWeek === dayOfWeek && s.periodNo === periodNo)
        )
      );
      if (allSelected) {
        return prev.filter((s) => !(s.session === session && busyDays.includes(s.dayOfWeek)));
      }
      const next = [...prev];
      const reason = busyReason.trim() || 'Họp tổ';
      for (const dayOfWeek of busyDays) {
        for (const periodNo of TIMETABLE_PERIOD_NUMBERS) {
          const exists = next.some(
            (s) => s.session === session && s.dayOfWeek === dayOfWeek && s.periodNo === periodNo
          );
          if (!exists) {
            next.push({ dayOfWeek, session, periodNo, reason });
          }
        }
      }
      return next;
    });
  };

  return (
    <Tabs
      items={[
        {
          key: 'classSessions',
          label: 'Buổi học của lớp',
          children: (
            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 12,
                  marginBottom: 16,
                }}
              >
                <div>
                  <Typography.Title
                    level={3}
                    style={{ margin: 0, fontWeight: 700, color: '#0F172A', lineHeight: 1.3 }}
                  >
                    Lớp học
                  </Typography.Title>
                  <Typography.Text type="secondary" style={{ fontSize: 14, color: '#64748B' }}>
                    Chọn buổi học cho từng lớp hoặc thay đổi nhiều lớp cùng lúc.
                  </Typography.Text>
                </div>

                {canManage && (
                  <Button
                    type="primary"
                    icon={<Save size={16} />}
                    loading={saveClassSessionsMutation.isPending}
                    disabled={pendingSessionChanges.length === 0}
                    onClick={() => saveClassSessionsMutation.mutate(pendingSessionChanges)}
                    style={{
                      borderRadius: 10,
                      height: 40,
                      paddingInline: 18,
                      fontWeight: 600,
                    }}
                  >
                    Lưu thay đổi
                  </Button>
                )}
              </div>

              <Card
                style={{
                  borderRadius: 12,
                  border: '1px solid #E2E8F0',
                  overflow: 'hidden',
                }}
                styles={{ body: { padding: 0 } }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 12,
                    padding: '16px 20px',
                    borderBottom: '1px solid #F1F5F9',
                  }}
                >
                  <Space wrap size={12}>
                    <Input
                      aria-label="Tìm lớp học"
                      prefix={<Search size={16} color="#64748B" />}
                      placeholder="Tìm lớp học"
                      allowClear
                      value={classSearch}
                      onChange={(e) => setClassSearch(e.target.value)}
                      style={{ width: 230, height: 40, borderRadius: 10 }}
                    />
                    <Select<number | 'ALL'>
                      aria-label="Lọc theo khối"
                      value={gradeFilter}
                      onChange={setGradeFilter}
                      options={gradeOptions}
                      style={{ width: 150, height: 40 }}
                    />
                  </Space>

                  {canManage && selectedClassIds.length > 0 && (
                    <Space wrap size={8}>
                      <Typography.Text strong style={{ color: '#1D4ED8', fontSize: 13 }}>
                        Đã chọn {selectedClassIds.length} lớp
                      </Typography.Text>
                      <Select<TimetableClassSession>
                        aria-label="Đổi buổi học hàng loạt"
                        placeholder="Đổi buổi hàng loạt"
                        value={undefined}
                        style={{ width: 170 }}
                        disabled={saveClassSessionsMutation.isPending}
                        options={classSessionOptions}
                        onChange={handleBulkClassSessionChange}
                      />
                      <Button
                        size="small"
                        type="text"
                        onClick={() => setSelectedClassIds([])}
                      >
                        Bỏ chọn
                      </Button>
                    </Space>
                  )}
                </div>

                <Table<TimetableClassItem>
                  rowKey="id"
                  pagination={false}
                  scroll={{ x: 640 }}
                  dataSource={filteredClasses}
                  rowSelection={
                    canManage
                      ? {
                          selectedRowKeys: selectedClassIds,
                          onChange: (keys) => setSelectedClassIds(keys.map((k) => Number(k))),
                        }
                      : undefined
                  }
                  columns={[
                    {
                      title: 'Lớp',
                      dataIndex: 'name',
                      width: 150,
                      render: (v: string) => (
                        <strong style={{ color: '#0F172A', fontSize: 14.5 }}>{v}</strong>
                      ),
                    },
                    {
                      title: 'Khối',
                      dataIndex: 'grade',
                      width: 150,
                      render: (g: number) => `Khối ${g}`,
                    },
                    {
                      title: 'Số tiết mỗi tuần',
                      key: 'weeklyPeriods',
                      width: 190,
                      render: (_, c) => {
                        const subjectPeriods = weeklyPeriodsByClassId.get(c.id) ?? 0;
                        const totalPeriods = subjectPeriods > 0 ? subjectPeriods + 2 : 0;
                        return `${totalPeriods} tiết`;
                      },
                    },
                    {
                      title: 'Buổi học',
                      key: 'sessionSelect',
                      width: 220,
                      render: (_, c) => {
                        const currentVal = pendingClassSessions[c.id] ?? c.session;
                        const isDirty = pendingClassSessions[c.id] !== undefined && pendingClassSessions[c.id] !== c.session;
                        return (
                          <Select<TimetableClassSession>
                            aria-label={`Buổi học lớp ${c.name}`}
                            style={{
                              width: 175,
                              borderRadius: 8,
                            }}
                            status={isDirty ? 'warning' : undefined}
                            disabled={!canManage || saveClassSessionsMutation.isPending}
                            value={currentVal}
                            onChange={(session) => handleChangeClassSessionDraft(c.id, session)}
                            options={classSessionOptions}
                          />
                        );
                      },
                    },
                  ]}
                />
              </Card>
            </div>
          ),
        },
        {
          key: 'unavailability',
          label: 'Giờ bận Giáo viên',
          children: (
            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 12,
                  marginBottom: 16,
                }}
              >
                <div>
                  <Typography.Title
                    level={3}
                    style={{ margin: 0, fontWeight: 700, color: '#0F172A', lineHeight: 1.3 }}
                  >
                    Giờ bận giáo viên
                  </Typography.Title>
                  <Typography.Text type="secondary" style={{ fontSize: 14, color: '#64748B' }}>
                    Chọn các tiết giáo viên không thể dạy. Nhấn lại để bỏ chọn.
                  </Typography.Text>
                </div>

                {canManage && (
                  <Space size={10}>
                    <Button
                      disabled={!hasBusyChanges || saveBusyMutation.isPending}
                      onClick={() => setBusySlots(savedTeacherBusySlots)}
                      style={{
                        borderRadius: 10,
                        height: 40,
                        paddingInline: 18,
                        fontWeight: 600,
                      }}
                    >
                      Hủy
                    </Button>
                    <Button
                      type="primary"
                      icon={<Save size={16} />}
                      loading={saveBusyMutation.isPending}
                      disabled={!selectedTeacherId || !hasBusyChanges}
                      onClick={() => saveBusyMutation.mutate()}
                      style={{
                        borderRadius: 10,
                        height: 40,
                        paddingInline: 18,
                        fontWeight: 600,
                      }}
                    >
                      Lưu thay đổi
                    </Button>
                  </Space>
                )}
              </div>

              {saveBusyMutation.error && (
                <Alert
                  type="error"
                  showIcon
                  style={{ marginBottom: 12 }}
                  message={
                    saveBusyMutation.error instanceof Error
                      ? saveBusyMutation.error.message
                      : 'Không thể lưu lịch bận'
                  }
                />
              )}

              <Card
                style={{
                  borderRadius: 12,
                  border: '1px solid #E2E8F0',
                  overflow: 'hidden',
                }}
                styles={{ body: { padding: 0 } }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 12,
                    padding: '16px 20px',
                    borderBottom: '1px solid #E2E8F0',
                  }}
                >
                  <Space wrap size={12}>
                    <Select
                      aria-label="Chọn giáo viên cấu hình giờ bận"
                      style={{ width: 210, height: 40 }}
                      placeholder="Chọn giáo viên"
                      showSearch
                      optionFilterProp="label"
                      value={selectedTeacherId}
                      onChange={setSelectedTeacherId}
                      options={config.teachers.map((t) => ({ value: t.id, label: t.name }))}
                    />
                    <Select
                      aria-label="Lý do bận"
                      style={{ width: 200, height: 40 }}
                      disabled={!canManage}
                      value={busyReason}
                      onChange={setBusyReason}
                      options={BUSY_REASON_OPTIONS}
                    />
                  </Space>

                  <Space size={14}>
                    <Typography.Text strong style={{ color: '#0F172A', fontSize: 14 }}>
                      {busySlots.length} tiết bận
                    </Typography.Text>
                    {canManage && (
                      <Button
                        disabled={busySlots.length === 0 || saveBusyMutation.isPending}
                        onClick={() => setBusySlots([])}
                        style={{
                          borderRadius: 10,
                          height: 40,
                          paddingInline: 16,
                          fontWeight: 500,
                        }}
                      >
                        Xóa lựa chọn
                      </Button>
                    )}
                  </Space>
                </div>

                <div style={{ overflowX: 'auto' }}>
                  {(
                    [
                      {
                        session: 'MORNING' as TimetableSession,
                        label: 'Buổi sáng',
                        offset: 0,
                        icon: <Sun size={16} color="#334155" />,
                      },
                      {
                        session: 'AFTERNOON' as TimetableSession,
                        label: 'Buổi chiều',
                        offset: 5,
                        icon: <Sunset size={16} color="#334155" />,
                      },
                    ] as const
                  ).map((section, sectionIdx) => (
                    <table
                      key={section.session}
                      style={{
                        width: '100%',
                        minWidth: 680,
                        borderCollapse: 'collapse',
                        tableLayout: 'fixed',
                        borderTop: sectionIdx > 0 ? '1px solid #E2E8F0' : 'none',
                      }}
                    >
                      <thead>
                        <tr style={{ background: '#F8FAFC' }}>
                          <th
                            style={{
                              width: 140,
                              padding: '13px 12px',
                              borderRight: '1px solid #E2E8F0',
                              borderBottom: '1px solid #E2E8F0',
                              textAlign: 'center',
                              fontWeight: 600,
                              color: '#1E293B',
                              cursor: canManage ? 'pointer' : 'default',
                              userSelect: 'none',
                            }}
                            title={canManage ? `Nhấn để chọn/bỏ chọn cả tuần ${section.label.toLowerCase()}` : undefined}
                            onClick={() => toggleBusyWholeSession(section.session)}
                          >
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 6,
                              }}
                            >
                              {section.icon}
                              <span>{section.label}</span>
                            </span>
                          </th>
                          {busyDays.map((day, idx) => (
                            <th
                              key={day}
                              style={{
                                padding: '13px 10px',
                                borderRight: idx < busyDays.length - 1 ? '1px solid #E2E8F0' : 'none',
                                borderBottom: '1px solid #E2E8F0',
                                textAlign: 'center',
                                fontWeight: 600,
                                color: '#1E293B',
                                cursor: canManage ? 'pointer' : 'default',
                                userSelect: 'none',
                              }}
                              title={
                                canManage
                                  ? `Nhấn để chọn/bỏ chọn cả ${section.label.toLowerCase()} ${DAY_OF_WEEK_LABELS[day]}`
                                  : undefined
                              }
                              onClick={() => toggleBusyDaySession(section.session, day)}
                            >
                              {DAY_OF_WEEK_LABELS[day]}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {TIMETABLE_PERIOD_NUMBERS.map((periodNo) => {
                          const displayPeriodNo = periodNo + section.offset;
                          const timeRange = periodTimeLabel(section.session, periodNo);
                          return (
                            <tr key={`${section.session}-${periodNo}`}>
                              <th
                                style={{
                                  padding: '12px 10px',
                                  borderRight: '1px solid #E2E8F0',
                                  borderBottom: '1px solid #F1F5F9',
                                  background: '#FFFFFF',
                                  textAlign: 'center',
                                  verticalAlign: 'middle',
                                  fontWeight: 600,
                                }}
                              >
                                <div style={{ color: '#0F172A', fontSize: 13.5, lineHeight: 1.3 }}>
                                  Tiết {displayPeriodNo}
                                </div>
                                {timeRange && (
                                  <div
                                    style={{
                                      color: '#64748B',
                                      fontSize: 12,
                                      fontWeight: 400,
                                      marginTop: 2,
                                    }}
                                  >
                                    {timeRange}
                                  </div>
                                )}
                              </th>
                              {busyDays.map((day, idx) => {
                                const matched = busySlots.find(
                                  (s) =>
                                    s.dayOfWeek === day &&
                                    s.session === section.session &&
                                    s.periodNo === periodNo
                                );
                                return (
                                  <td
                                    key={`${section.session}-${day}-${periodNo}`}
                                    style={{
                                      padding: 8,
                                      borderRight:
                                        idx < busyDays.length - 1 ? '1px solid #F1F5F9' : 'none',
                                      borderBottom: '1px solid #F1F5F9',
                                      background: '#FFFFFF',
                                      textAlign: 'center',
                                      verticalAlign: 'middle',
                                    }}
                                  >
                                    <button
                                      type="button"
                                      aria-label={`Bận ${DAY_OF_WEEK_LABELS[day]} ${section.label.toLowerCase()} tiết ${displayPeriodNo}`}
                                      aria-pressed={!!matched}
                                      disabled={!canManage}
                                      onClick={() => toggleBusyCell(section.session, day, periodNo)}
                                      style={{
                                        width: '100%',
                                        minHeight: 44,
                                        border: 'none',
                                        borderRadius: 8,
                                        background: matched ? '#E8F0FE' : 'transparent',
                                        color: matched ? '#2563EB' : '#CBD5E1',
                                        fontWeight: matched ? 600 : 400,
                                        fontSize: matched ? 13.5 : 18,
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        gap: 6,
                                        padding: '8px 10px',
                                        cursor: canManage ? 'pointer' : 'default',
                                        transition: 'background-color 0.15s ease',
                                      }}
                                    >
                                      {matched ? (
                                        <>
                                          <Check size={15} strokeWidth={2.4} />
                                          <span
                                            style={{
                                              overflow: 'hidden',
                                              textOverflow: 'ellipsis',
                                              whiteSpace: 'nowrap',
                                            }}
                                          >
                                            {matched.reason || 'Bận'}
                                          </span>
                                        </>
                                      ) : (
                                        <Plus size={16} strokeWidth={1.8} />
                                      )}
                                    </button>
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  ))}
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '14px 20px',
                    borderTop: '1px solid #E2E8F0',
                    background: '#FFFFFF',
                    color: '#64748B',
                    fontSize: 13.5,
                  }}
                >
                  <Info size={16} color="#64748B" />
                  <span>
                    Nhấn vào tên thứ để chọn cả buổi, hoặc nhấn vào tên buổi để chọn cho cả tuần.
                  </span>
                </div>
              </Card>
            </div>
          ),
        },
        {
          key: 'constraints',
          label: 'Quy tắc xếp lịch',
          children: (
            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 12,
                  marginBottom: 16,
                }}
              >
                <div>
                  <Typography.Title
                    level={3}
                    style={{ margin: 0, fontWeight: 700, color: '#0F172A', lineHeight: 1.3 }}
                  >
                    Quy tắc xếp lịch
                  </Typography.Title>
                  <Typography.Text type="secondary" style={{ fontSize: 14, color: '#64748B' }}>
                    Chọn những điều cần ưu tiên khi xếp thời khóa biểu tự động.
                  </Typography.Text>
                </div>

                {canManage && (
                  <Button
                    type="primary"
                    icon={<Save size={16} />}
                    loading={saveConstraintsMutation.isPending}
                    disabled={!hasConstraintChanges}
                    onClick={() => saveConstraintsMutation.mutate()}
                    style={{
                      borderRadius: 10,
                      height: 40,
                      paddingInline: 18,
                      fontWeight: 600,
                    }}
                  >
                    Lưu thay đổi
                  </Button>
                )}
              </div>

              {saveConstraintsMutation.error && (
                <Alert
                  type="error"
                  showIcon
                  style={{ marginBottom: 12 }}
                  message={
                    saveConstraintsMutation.error instanceof Error
                      ? saveConstraintsMutation.error.message
                      : 'Không thể lưu quy tắc xếp lịch'
                  }
                />
              )}

              <Card
                style={{
                  borderRadius: 12,
                  border: '1px solid #E2E8F0',
                }}
                styles={{ body: { padding: '24px 28px' } }}
              >
                {/* Quy tắc bắt buộc */}
                <div style={{ marginBottom: 28 }}>
                  <Typography.Title
                    level={4}
                    style={{ margin: '0 0 4px', fontSize: 17, fontWeight: 700, color: '#0F172A' }}
                  >
                    Quy tắc bắt buộc
                  </Typography.Title>
                  <Typography.Text type="secondary" style={{ fontSize: 13.5, color: '#64748B' }}>
                    Lịch chỉ được công bố khi đáp ứng đầy đủ các điều kiện này.
                  </Typography.Text>

                  <div
                    style={{
                      marginTop: 14,
                      padding: '18px 20px',
                      borderRadius: 12,
                      background: '#F8FAFC',
                      border: '1px solid #F1F5F9',
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
                      gap: '14px 24px',
                    }}
                  >
                    {MANDATORY_SCHEDULING_RULES.map((rule) => (
                      <div
                        key={rule}
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: 10,
                          color: '#334155',
                          fontSize: 14,
                          lineHeight: 1.5,
                        }}
                      >
                        <CheckCircle2
                          size={18}
                          color="#10B981"
                          style={{ flexShrink: 0, marginTop: 2 }}
                        />
                        <span>{rule}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Mức độ ưu tiên */}
                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 12,
                      paddingBottom: 14,
                      borderBottom: '1px solid #E2E8F0',
                    }}
                  >
                    <Typography.Title
                      level={4}
                      style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#0F172A' }}
                    >
                      Mức độ ưu tiên
                    </Typography.Title>

                    {canManage && (
                      <Button
                        icon={<RotateCcw size={15} />}
                        disabled={isDefaultConstraints || saveConstraintsMutation.isPending}
                        onClick={handleResetConstraintDefaults}
                        style={{
                          borderRadius: 10,
                          height: 38,
                          paddingInline: 14,
                          fontWeight: 500,
                        }}
                      >
                        Khôi phục mặc định
                      </Button>
                    )}
                  </div>

                  <div>
                    {softConstraints.map((rule, idx) => {
                      const currentLevel =
                        constraintWeights[rule.key] ?? weightToPriorityLevel(rule.weight);
                      const description = getConstraintDescription(rule.key);
                      return (
                        <div
                          key={rule.key}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: 12,
                            padding: '18px 0',
                            borderBottom:
                              idx < softConstraints.length - 1 ? '1px solid #F1F5F9' : 'none',
                          }}
                        >
                          <div style={{ flex: '1 1 320px', minWidth: 0 }}>
                            <div
                              style={{
                                fontWeight: 600,
                                fontSize: 15,
                                color: '#0F172A',
                                lineHeight: 1.4,
                              }}
                            >
                              {getConstraintLabel(rule.key)}
                            </div>
                            {description && (
                              <Typography.Text
                                type="secondary"
                                style={{ fontSize: 13, color: '#64748B', display: 'block', marginTop: 2 }}
                              >
                                {description}
                              </Typography.Text>
                            )}
                          </div>

                          <Select<number>
                            aria-label={`Mức độ ưu tiên ${getConstraintLabel(rule.key)}`}
                            style={{ width: 175, height: 40 }}
                            disabled={!canManage || saveConstraintsMutation.isPending}
                            value={currentLevel}
                            options={PRIORITY_LEVEL_OPTIONS}
                            onChange={(val) =>
                              setConstraintWeights((prev) => ({
                                ...prev,
                                [rule.key]: val,
                              }))
                            }
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              </Card>
            </div>
          ),
        },
        {
          key: 'requirements',
          label: 'Phân công giảng dạy',
          children: (
            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 12,
                  marginBottom: 16,
                }}
              >
                <div>
                  <Typography.Title
                    level={3}
                    style={{ margin: 0, fontWeight: 700, color: '#0F172A', lineHeight: 1.3 }}
                  >
                    Phân công giảng dạy
                  </Typography.Title>
                  <Typography.Text type="secondary" style={{ fontSize: 14, color: '#64748B' }}>
                    Phân bổ số tiết, giáo viên và phòng học theo từng lớp.
                  </Typography.Text>
                </div>

                {canManage && (
                  <Space wrap size={10}>
                    <Button
                      icon={<RefreshCw size={15} />}
                      loading={refreshMutation.isPending}
                      onClick={() => refreshMutation.mutate()}
                      style={{
                        borderRadius: 10,
                        height: 40,
                        paddingInline: 14,
                        fontWeight: 500,
                      }}
                    >
                      Đồng bộ phân công
                    </Button>
                    <Button
                      type="primary"
                      icon={<Save size={16} />}
                      loading={saveRequirementsMutation.isPending}
                      disabled={!hasRequirementChanges || filteredRequirements.length === 0}
                      onClick={() => saveRequirementsMutation.mutate(filteredRequirements)}
                      style={{
                        borderRadius: 10,
                        height: 40,
                        paddingInline: 18,
                        fontWeight: 600,
                      }}
                    >
                      Lưu thay đổi
                    </Button>
                  </Space>
                )}
              </div>

              {(refreshMutation.error || saveRequirementsMutation.error) && (
                <Alert
                  type="error"
                  showIcon
                  style={{ marginBottom: 12 }}
                  message={
                    (refreshMutation.error || saveRequirementsMutation.error) instanceof Error
                      ? ((refreshMutation.error || saveRequirementsMutation.error) as Error).message
                      : 'Lỗi cập nhật phân công giảng dạy'
                  }
                />
              )}

              <Card
                style={{
                  borderRadius: 12,
                  border: '1px solid #E2E8F0',
                  overflow: 'hidden',
                }}
                styles={{ body: { padding: 0 } }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 12,
                    padding: '16px 20px',
                    borderBottom: '1px solid #E2E8F0',
                  }}
                >
                  <Select<number>
                    aria-label="Chọn lớp cấu hình phân công giảng dạy"
                    style={{ width: 175, height: 40 }}
                    value={effectiveClassFilter}
                    onChange={setSelectedClassFilter}
                    options={config.classes.map((c) => ({
                      value: c.id,
                      label: (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                          <Users size={15} color="#64748B" />
                          <span>Lớp {c.name}</span>
                        </span>
                      ),
                    }))}
                  />

                  <Space size={10} wrap>
                    <Typography.Text strong style={{ color: '#0F172A', fontSize: 14.5 }}>
                      {activeClassTotalPeriods} tiết/tuần
                    </Typography.Text>
                    {activeClassTotalPeriods > activeClassMaxSlots ? (
                      <Tag
                        color="error"
                        style={{
                          margin: 0,
                          borderRadius: 999,
                          padding: '3px 12px',
                          fontWeight: 600,
                          fontSize: 13,
                        }}
                      >
                        Vượt khung {activeClassTotalPeriods}/{activeClassMaxSlots} tiết
                      </Tag>
                    ) : (
                      <Tag
                        style={{
                          margin: 0,
                          borderRadius: 999,
                          padding: '3px 12px',
                          fontWeight: 600,
                          fontSize: 13,
                          background: '#ECFDF5',
                          color: '#047857',
                          border: '1px solid #A7F3D0',
                        }}
                      >
                        {activeClassTotalPeriods > 0
                          ? `Hợp lệ ${activeClassTotalPeriods}/${activeClassMaxSlots} tiết`
                          : 'Chưa có phân công'}
                      </Tag>
                    )}
                  </Space>
                </div>

                <div style={{ overflowX: 'auto' }}>
                  <table
                    style={{
                      width: '100%',
                      minWidth: 740,
                      borderCollapse: 'collapse',
                    }}
                  >
                    <thead>
                      <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>
                        <th
                          style={{
                            padding: '13px 20px',
                            textAlign: 'left',
                            fontWeight: 600,
                            color: '#475569',
                            fontSize: 13.5,
                            width: '22%',
                          }}
                        >
                          Môn học
                        </th>
                        <th
                          style={{
                            padding: '13px 12px',
                            textAlign: 'left',
                            fontWeight: 600,
                            color: '#475569',
                            fontSize: 13.5,
                            width: '26%',
                          }}
                        >
                          Giáo viên
                        </th>
                        <th
                          style={{
                            padding: '13px 12px',
                            textAlign: 'center',
                            fontWeight: 600,
                            color: '#475569',
                            fontSize: 13.5,
                            width: '15%',
                          }}
                        >
                          Tiết/tuần
                        </th>
                        <th
                          style={{
                            padding: '13px 12px',
                            textAlign: 'center',
                            fontWeight: 600,
                            color: '#475569',
                            fontSize: 13.5,
                            width: '15%',
                          }}
                        >
                          Ưu tiên 2 tiết liên tiếp
                        </th>
                        <th
                          style={{
                            padding: '13px 20px 13px 12px',
                            textAlign: 'left',
                            fontWeight: 600,
                            color: '#475569',
                            fontSize: 13.5,
                            width: '22%',
                          }}
                        >
                          Phòng học
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRequirements.length > 0 && (
                        <tr style={{ borderBottom: '1px solid #F1F5F9', background: '#FAFCFF' }}>
                          <td style={{ padding: '14px 20px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                              <span
                                style={{
                                  width: 3.5,
                                  height: 18,
                                  borderRadius: 999,
                                  background: '#2563EB',
                                  flexShrink: 0,
                                }}
                              />
                              <strong style={{ color: '#0F172A', fontSize: 14.5 }}>Chào cờ</strong>
                            </div>
                          </td>
                          <td style={{ padding: '14px 12px' }}>
                            <div
                              style={{
                                height: 36,
                                padding: '0 12px',
                                borderRadius: 8,
                                border: '1px solid #E2E8F0',
                                background: '#F8FAFC',
                                color: '#475569',
                                display: 'inline-flex',
                                alignItems: 'center',
                                width: '100%',
                                maxWidth: 220,
                                fontSize: 13.5,
                              }}
                            >
                              Toàn trường / GVCN
                            </div>
                          </td>
                          <td style={{ padding: '14px 12px', textAlign: 'center' }}>
                            <div
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 12,
                                height: 36,
                                padding: '0 14px',
                                borderRadius: 8,
                                border: '1px solid #E2E8F0',
                                background: '#F8FAFC',
                                color: '#64748B',
                                fontWeight: 600,
                                fontSize: 14,
                              }}
                            >
                              <span>1</span>
                              <span style={{ fontSize: 11.5, fontWeight: 500 }}>Cố định</span>
                            </div>
                          </td>
                          <td style={{ padding: '14px 12px', textAlign: 'center' }}>
                            <Checkbox checked={false} disabled />
                          </td>
                          <td style={{ padding: '14px 20px 14px 12px' }}>
                            <div
                              style={{
                                height: 36,
                                padding: '0 12px',
                                borderRadius: 8,
                                border: '1px solid #E2E8F0',
                                background: '#F8FAFC',
                                color: '#475569',
                                display: 'inline-flex',
                                alignItems: 'center',
                                width: '100%',
                                maxWidth: 205,
                                fontSize: 13.5,
                              }}
                            >
                              Sân trường
                            </div>
                          </td>
                        </tr>
                      )}

                      {filteredRequirements.map((r) => {
                        const accentColor = getSubjectCardPalette(r.subjectId).accent;
                        const teacherName = teacherNameMap.get(r.teacherId) ?? `GV #${r.teacherId}`;
                        const roomSelectValue = r.roomType ?? 'DEFAULT';
                        return (
                          <tr
                            key={`${r.classId}-${r.subjectId}`}
                            style={{ borderBottom: '1px solid #F1F5F9', background: '#FFFFFF' }}
                          >
                            <td style={{ padding: '14px 20px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <span
                                  style={{
                                    width: 3.5,
                                    height: 18,
                                    borderRadius: 999,
                                    background: accentColor,
                                    flexShrink: 0,
                                  }}
                                />
                                <strong style={{ color: '#0F172A', fontSize: 14.5 }}>
                                  {getSubjectLabel(r.subjectId)}
                                </strong>
                              </div>
                            </td>
                            <td style={{ padding: '14px 12px' }}>
                              <div
                                title="Thay đổi giáo viên dạy môn tại mục Học vụ & Lớp học, sau đó bấm Đồng bộ phân công"
                                style={{
                                  height: 36,
                                  padding: '0 12px',
                                  borderRadius: 8,
                                  border: '1px solid #E2E8F0',
                                  background: '#FFFFFF',
                                  color: '#1E293B',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  width: '100%',
                                  maxWidth: 220,
                                  fontSize: 13.5,
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {teacherName}
                              </div>
                            </td>
                            <td style={{ padding: '14px 12px', textAlign: 'center' }}>
                              <div
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  width: 104,
                                  height: 36,
                                  borderRadius: 8,
                                  border: '1px solid #CBD5E1',
                                  background: '#FFFFFF',
                                  padding: '0 4px',
                                }}
                              >
                                <button
                                  type="button"
                                  aria-label={`Giảm số tiết môn ${getSubjectLabel(r.subjectId)}`}
                                  disabled={!canManage || r.periodsPerWeek <= 1}
                                  onClick={() =>
                                    updateRequirementItem(r.classId, r.subjectId, {
                                      periodsPerWeek: Math.max(1, r.periodsPerWeek - 1),
                                    })
                                  }
                                  style={{
                                    width: 28,
                                    height: 28,
                                    border: 'none',
                                    background: 'transparent',
                                    borderRadius: 6,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    color: !canManage || r.periodsPerWeek <= 1 ? '#CBD5E1' : '#334155',
                                    cursor: !canManage || r.periodsPerWeek <= 1 ? 'not-allowed' : 'pointer',
                                  }}
                                >
                                  <Minus size={14} />
                                </button>
                                <span
                                  style={{
                                    fontWeight: 600,
                                    fontSize: 14.5,
                                    color: '#0F172A',
                                    minWidth: 22,
                                    textAlign: 'center',
                                  }}
                                >
                                  {r.periodsPerWeek}
                                </span>
                                <button
                                  type="button"
                                  aria-label={`Tăng số tiết môn ${getSubjectLabel(r.subjectId)}`}
                                  disabled={!canManage || r.periodsPerWeek >= 8}
                                  onClick={() =>
                                    updateRequirementItem(r.classId, r.subjectId, {
                                      periodsPerWeek: Math.min(8, r.periodsPerWeek + 1),
                                    })
                                  }
                                  style={{
                                    width: 28,
                                    height: 28,
                                    border: 'none',
                                    background: 'transparent',
                                    borderRadius: 6,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    color: !canManage || r.periodsPerWeek >= 8 ? '#CBD5E1' : '#334155',
                                    cursor: !canManage || r.periodsPerWeek >= 8 ? 'not-allowed' : 'pointer',
                                  }}
                                >
                                  <Plus size={14} />
                                </button>
                              </div>
                            </td>
                            <td style={{ padding: '14px 12px', textAlign: 'center' }}>
                              <Checkbox
                                aria-label={`Ưu tiên 2 tiết liên tiếp môn ${getSubjectLabel(r.subjectId)}`}
                                checked={r.preferDouble}
                                disabled={!canManage || r.periodsPerWeek < 2}
                                onChange={(e) =>
                                  updateRequirementItem(r.classId, r.subjectId, {
                                    preferDouble: e.target.checked,
                                  })
                                }
                              />
                            </td>
                            <td style={{ padding: '14px 20px 14px 12px' }}>
                              <Select<RoomType | 'DEFAULT'>
                                aria-label={`Phòng học môn ${getSubjectLabel(r.subjectId)}`}
                                style={{ width: '100%', maxWidth: 205, height: 36 }}
                                disabled={!canManage || saveRequirementsMutation.isPending}
                                value={roomSelectValue}
                                onChange={(val) =>
                                  updateRequirementItem(r.classId, r.subjectId, {
                                    roomType: val === 'DEFAULT' ? null : val,
                                  })
                                }
                                options={[
                                  { value: 'DEFAULT', label: activeClassDefaultRoomLabel },
                                  { value: 'LAB', label: 'Phòng thực hành / Lab' },
                                  { value: 'GYM', label: 'Nhà đa năng / Sân thể dục' },
                                  { value: 'LIBRARY', label: 'Thư viện' },
                                  { value: 'CLASSROOM', label: 'Phòng học bất kỳ' },
                                ]}
                              />
                            </td>
                          </tr>
                        );
                      })}

                      {filteredRequirements.length > 0 && (
                        <tr style={{ background: '#FAFCFF' }}>
                          <td style={{ padding: '14px 20px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                              <span
                                style={{
                                  width: 3.5,
                                  height: 18,
                                  borderRadius: 999,
                                  background: '#7C3AED',
                                  flexShrink: 0,
                                }}
                              />
                              <strong style={{ color: '#0F172A', fontSize: 14.5 }}>
                                Sinh hoạt lớp
                              </strong>
                            </div>
                          </td>
                          <td style={{ padding: '14px 12px' }}>
                            <div
                              style={{
                                height: 36,
                                padding: '0 12px',
                                borderRadius: 8,
                                border: '1px solid #E2E8F0',
                                background: '#F8FAFC',
                                color: '#475569',
                                display: 'inline-flex',
                                alignItems: 'center',
                                width: '100%',
                                maxWidth: 220,
                                fontSize: 13.5,
                              }}
                            >
                              Giáo viên chủ nhiệm
                            </div>
                          </td>
                          <td style={{ padding: '14px 12px', textAlign: 'center' }}>
                            <div
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 12,
                                height: 36,
                                padding: '0 14px',
                                borderRadius: 8,
                                border: '1px solid #E2E8F0',
                                background: '#F8FAFC',
                                color: '#64748B',
                                fontWeight: 600,
                                fontSize: 14,
                              }}
                            >
                              <span>1</span>
                              <span style={{ fontSize: 11.5, fontWeight: 500 }}>Cố định</span>
                            </div>
                          </td>
                          <td style={{ padding: '14px 12px', textAlign: 'center' }}>
                            <Checkbox checked={false} disabled />
                          </td>
                          <td style={{ padding: '14px 20px 14px 12px' }}>
                            <div
                              style={{
                                height: 36,
                                padding: '0 12px',
                                borderRadius: 8,
                                border: '1px solid #E2E8F0',
                                background: '#F8FAFC',
                                color: '#475569',
                                display: 'inline-flex',
                                alignItems: 'center',
                                width: '100%',
                                maxWidth: 205,
                                fontSize: 13.5,
                              }}
                            >
                              {activeClassDefaultRoomLabel}
                            </div>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '14px 20px',
                    borderTop: '1px solid #E2E8F0',
                    background: '#FFFFFF',
                    color: '#64748B',
                    fontSize: 13.5,
                  }}
                >
                  <Info size={16} color="#64748B" />
                  <span>
                    Các tiết đã khóa vẫn giữ nguyên giáo viên và phòng học. Để đổi giáo viên dạy môn, cập nhật tại Học vụ &amp; Lớp học rồi bấm “Đồng bộ phân công”.
                  </span>
                </div>
              </Card>
            </div>
          ),
        },
      ]}
    />
  );
};
