import React, { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Input,
  InputNumber,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
  message,
} from 'antd';
import { RefreshCw, Save } from 'lucide-react';
import { useAuth } from '@/context/useAuth';
import { timetableApi } from './api';
import type {
  RoomType,
  TeacherUnavailabilityInputSlot,
  TimetableConfig,
  TimetableRequirementItem,
  TimetableSession,
} from './types';
import {
  DAY_OF_WEEK_LABELS,
  ROOM_TYPE_LABELS,
  TIMETABLE_DAYS,
  TIMETABLE_PERIOD_NUMBERS,
  getConstraintDescription,
  getConstraintLabel,
  getSubjectLabel,
} from './labels';

export interface TimetableConfigPanelProps {
  config: TimetableConfig;
  canManage: boolean;
}

export const TimetableConfigPanel: React.FC<TimetableConfigPanelProps> = ({ config, canManage }) => {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [selectedClassFilter, setSelectedClassFilter] = useState<number | undefined>(config.classes[0]?.id);
  const [reqDraft, setReqDraft] = useState<TimetableRequirementItem[]>(config.requirements);

  const [selectedTeacherId, setSelectedTeacherId] = useState<number | undefined>(config.teachers[0]?.id);
  const [busySession, setBusySession] = useState<TimetableSession>('MORNING');
  const [busyReason, setBusyReason] = useState('Họp chuyên môn / Công tác');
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
        nextWeights[c.key] = c.weight;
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
      void message.success('Đã lưu trọng số ràng buộc mềm');
    },
  });

  const teacherNameMap = new Map(config.teachers.map((t) => [t.id, t.name]));
  const classNameMap = new Map(config.classes.map((c) => [c.id, c.name]));

  const filteredRequirements = reqDraft.filter(
    (r) => !selectedClassFilter || r.classId === selectedClassFilter
  );

  const toggleBusyCell = (dayOfWeek: number, periodNo: number) => {
    if (!canManage) return;
    setBusySlots((prev) => {
      const exists = prev.some(
        (s) => s.dayOfWeek === dayOfWeek && s.session === busySession && s.periodNo === periodNo
      );
      if (exists) {
        return prev.filter(
          (s) => !(s.dayOfWeek === dayOfWeek && s.session === busySession && s.periodNo === periodNo)
        );
      }
      return [
        ...prev,
        {
          dayOfWeek,
          session: busySession,
          periodNo,
          reason: busyReason.trim() || 'Bận công tác',
        },
      ];
    });
  };

  return (
    <Tabs
      items={[
        {
          key: 'unavailability',
          label: 'Giờ bận Giáo viên',
          children: (
            <Card size="small" style={{ borderRadius: 8 }}>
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
              <Space wrap style={{ marginBottom: 16 }}>
                <Select
                  aria-label="Chọn giáo viên cấu hình giờ bận"
                  style={{ width: 240 }}
                  placeholder="Chọn giáo viên"
                  showSearch
                  optionFilterProp="label"
                  value={selectedTeacherId}
                  onChange={setSelectedTeacherId}
                  options={config.teachers.map((t) => ({ value: t.id, label: t.name }))}
                />
                <Select
                  aria-label="Chọn buổi cấu hình giờ bận"
                  style={{ width: 150 }}
                  value={busySession}
                  onChange={setBusySession}
                  options={[
                    { value: 'MORNING', label: 'Buổi sáng' },
                    { value: 'AFTERNOON', label: 'Buổi chiều' },
                  ]}
                />
                <Input
                  aria-label="Lý do bận"
                  style={{ width: 240 }}
                  placeholder="Lý do bận (VD: Họp tổ, đi học...)"
                  value={busyReason}
                  disabled={!canManage}
                  onChange={(e) => setBusyReason(e.target.value)}
                />
                {canManage && (
                  <Button
                    type="primary"
                    icon={<Save size={15} />}
                    loading={saveBusyMutation.isPending}
                    disabled={!selectedTeacherId}
                    onClick={() => saveBusyMutation.mutate()}
                  >
                    Lưu giờ bận GV
                  </Button>
                )}
              </Space>

              <div style={{ overflowX: 'auto' }}>
                <table
                  style={{
                    width: '100%',
                    minWidth: 640,
                    borderCollapse: 'collapse',
                    border: '1px solid #E2E8F0',
                  }}
                >
                  <thead>
                    <tr style={{ background: '#F8FAFC' }}>
                      <th style={{ padding: 8, border: '1px solid #E2E8F0', width: 90 }}>Tiết</th>
                      {TIMETABLE_DAYS.map((d) => (
                        <th key={d} style={{ padding: 8, border: '1px solid #E2E8F0', textAlign: 'center' }}>
                          {DAY_OF_WEEK_LABELS[d]}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {TIMETABLE_PERIOD_NUMBERS.map((periodNo) => (
                      <tr key={periodNo}>
                        <th style={{ padding: 8, border: '1px solid #E2E8F0', background: '#F8FAFC' }}>
                          Tiết {periodNo}
                        </th>
                        {TIMETABLE_DAYS.map((day) => {
                          const matched = busySlots.find(
                            (s) => s.dayOfWeek === day && s.session === busySession && s.periodNo === periodNo
                          );
                          return (
                            <td
                              key={`${day}-${periodNo}`}
                              style={{
                                padding: 8,
                                border: '1px solid #E2E8F0',
                                textAlign: 'center',
                                backgroundColor: matched ? '#FEF2F2' : '#FFFFFF',
                              }}
                            >
                              <Checkbox
                                aria-label={`Bận ${DAY_OF_WEEK_LABELS[day]} tiết ${periodNo}`}
                                checked={!!matched}
                                disabled={!canManage}
                                onChange={() => toggleBusyCell(day, periodNo)}
                              >
                                {matched ? (
                                  <Tag color="error" style={{ margin: 0 }}>
                                    Bận
                                  </Tag>
                                ) : (
                                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                                    Trống
                                  </Typography.Text>
                                )}
                              </Checkbox>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ),
        },
        {
          key: 'constraints',
          label: 'Trọng số ràng buộc mềm',
          children: (
            <Card
              size="small"
              style={{ borderRadius: 8 }}
              extra={
                canManage && (
                  <Button
                    type="primary"
                    icon={<Save size={15} />}
                    loading={saveConstraintsMutation.isPending}
                    onClick={() => saveConstraintsMutation.mutate()}
                  >
                    Lưu trọng số
                  </Button>
                )
              }
            >
              {saveConstraintsMutation.error && (
                <Alert
                  type="error"
                  showIcon
                  style={{ marginBottom: 12 }}
                  message={
                    saveConstraintsMutation.error instanceof Error
                      ? saveConstraintsMutation.error.message
                      : 'Không thể lưu ràng buộc'
                  }
                />
              )}
              <Table
                rowKey="key"
                pagination={false}
                scroll={{ x: 650 }}
                dataSource={config.constraints}
                columns={[
                  {
                    title: 'Ràng buộc',
                    key: 'label',
                    render: (_, r) => (
                      <div>
                        <div style={{ fontWeight: 600 }}>{getConstraintLabel(r.key)}</div>
                        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                          {getConstraintDescription(r.key)}
                        </Typography.Text>
                      </div>
                    ),
                  },
                  {
                    title: 'Loại',
                    key: 'type',
                    width: 140,
                    render: (_, r) =>
                      r.isHard ? (
                        <Tag color="red">Bắt buộc (Cứng)</Tag>
                      ) : (
                        <Tag color="gold">Tối ưu (Mềm)</Tag>
                      ),
                  },
                  {
                    title: 'Trọng số ưu tiên',
                    key: 'weight',
                    width: 160,
                    render: (_, r) =>
                      r.isHard ? (
                        <Typography.Text type="secondary">Tuyệt đối</Typography.Text>
                      ) : (
                        <InputNumber
                          aria-label={`Trọng số ${r.key}`}
                          min={0}
                          max={20}
                          precision={0}
                          disabled={!canManage}
                          value={constraintWeights[r.key] ?? r.weight}
                          onChange={(val) =>
                            setConstraintWeights((prev) => ({
                              ...prev,
                              [r.key]: typeof val === 'number' ? val : 0,
                            }))
                          }
                        />
                      ),
                  },
                ]}
              />
            </Card>
          ),
        },
        {
          key: 'requirements',
          label: 'Phân bố tiết CT 2018 & Phòng học',
          children: (
            <Card
              size="small"
              style={{ borderRadius: 8 }}
              extra={
                canManage && (
                  <Space wrap>
                    <Button
                      icon={<RefreshCw size={14} />}
                      loading={refreshMutation.isPending}
                      onClick={() => refreshMutation.mutate()}
                    >
                      Đồng bộ từ phân công
                    </Button>
                    <Button
                      type="primary"
                      icon={<Save size={14} />}
                      loading={saveRequirementsMutation.isPending}
                      onClick={() => saveRequirementsMutation.mutate(filteredRequirements)}
                    >
                      Lưu yêu cầu lớp đang chọn
                    </Button>
                  </Space>
                )
              }
            >
              {(refreshMutation.error || saveRequirementsMutation.error) && (
                <Alert
                  type="error"
                  showIcon
                  style={{ marginBottom: 12 }}
                  message={
                    (refreshMutation.error || saveRequirementsMutation.error) instanceof Error
                      ? ((refreshMutation.error || saveRequirementsMutation.error) as Error).message
                      : 'Lỗi cập nhật phân bố tiết'
                  }
                />
              )}
              <Space wrap style={{ marginBottom: 12 }}>
                <Select
                  aria-label="Lọc lớp cấu hình số tiết"
                  style={{ width: 180 }}
                  allowClear
                  placeholder="Tất cả lớp"
                  value={selectedClassFilter}
                  onChange={setSelectedClassFilter}
                  options={config.classes.map((c) => ({ value: c.id, label: `Lớp ${c.name}` }))}
                />
              </Space>

              <Table
                rowKey={(r) => `${r.classId}-${r.subjectId}`}
                pagination={{ pageSize: 15, showSizeChanger: false }}
                scroll={{ x: 720 }}
                dataSource={filteredRequirements}
                columns={[
                  {
                    title: 'Lớp',
                    key: 'class',
                    width: 90,
                    render: (_, r) => <Tag color="geekblue">{classNameMap.get(r.classId) ?? r.classId}</Tag>,
                  },
                  {
                    title: 'Môn học',
                    key: 'subject',
                    render: (_, r) => <strong>{getSubjectLabel(r.subjectId)}</strong>,
                  },
                  {
                    title: 'Giáo viên phân công',
                    key: 'teacher',
                    render: (_, r) => teacherNameMap.get(r.teacherId) ?? `GV #${r.teacherId}`,
                  },
                  {
                    title: 'Số tiết / tuần',
                    key: 'periods',
                    width: 130,
                    render: (_, r) => (
                      <InputNumber
                        min={1}
                        max={8}
                        precision={0}
                        disabled={!canManage}
                        value={r.periodsPerWeek}
                        onChange={(val) => {
                          if (typeof val !== 'number') return;
                          setReqDraft((prev) =>
                            prev.map((item) =>
                              item.classId === r.classId && item.subjectId === r.subjectId
                                ? { ...item, periodsPerWeek: val }
                                : item
                            )
                          );
                        }}
                      />
                    ),
                  },
                  {
                    title: 'Ưu tiên tiết đôi',
                    key: 'double',
                    width: 130,
                    render: (_, r) => (
                      <Checkbox
                        checked={r.preferDouble}
                        disabled={!canManage}
                        onChange={(e) =>
                          setReqDraft((prev) =>
                            prev.map((item) =>
                              item.classId === r.classId && item.subjectId === r.subjectId
                                ? { ...item, preferDouble: e.target.checked }
                                : item
                            )
                          )
                        }
                      >
                        Tiết đôi
                      </Checkbox>
                    ),
                  },
                  {
                    title: 'Loại phòng yêu cầu',
                    key: 'roomType',
                    width: 190,
                    render: (_, r) => (
                      <Select
                        allowClear
                        placeholder="Phòng lớp mặc định"
                        style={{ width: 175 }}
                        disabled={!canManage}
                        value={r.roomType ?? undefined}
                        onChange={(val: RoomType | undefined) =>
                          setReqDraft((prev) =>
                            prev.map((item) =>
                              item.classId === r.classId && item.subjectId === r.subjectId
                                ? { ...item, roomType: val ?? null }
                                : item
                            )
                          )
                        }
                        options={Object.entries(ROOM_TYPE_LABELS).map(([value, label]) => ({
                          value,
                          label,
                        }))}
                      />
                    ),
                  },
                ]}
              />
            </Card>
          ),
        },
      ]}
    />
  );
};
