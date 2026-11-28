import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App as AntdApp,
  Button,
  Card,
  Form,
  InputNumber,
  Modal,
  Segmented,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { ArrowLeftRight, FileDown, RefreshCw, Sparkles, Users } from 'lucide-react';
import { examSessionApi } from './api';
import { ExamSeatingChartGrid } from './ExamSeatingChartGrid';
import {
  EXAM_DEFAULT_MAX_STUDENTS_PER_ROOM,
  formatFriendlyExamError,
  getClassTagColor,
} from './labels';
import type {
  ExamCandidateSeatDto,
  ExamGradeLevel,
  ExamRoomDto,
  ExamSessionDto,
} from './types';

export interface ExamRoomsAndSeatingPanelProps {
  exam: ExamSessionDto;
  canManageExams: boolean;
  onRoomsChanged?: () => void;
}

type RoomViewMode = 'BOTH' | 'SEATING' | 'LIST';

export const ExamRoomsAndSeatingPanel: React.FC<ExamRoomsAndSeatingPanelProps> = ({
  exam,
  canManageExams,
  onRoomsChanged,
}) => {
  const { message } = AntdApp.useApp();
  const queryClient = useQueryClient();

  const [gradeFilter, setGradeFilter] = useState<ExamGradeLevel | undefined>(undefined);
  const [maxPerRoom, setMaxPerRoom] = useState<number>(
    Math.min(24, exam.maxStudentsPerRoom || EXAM_DEFAULT_MAX_STUDENTS_PER_ROOM)
  );
  const [selectedRoomId, setSelectedRoomId] = useState<number | undefined>(undefined);
  const [viewMode, setViewMode] = useState<RoomViewMode>('BOTH');
  const [exporting, setExporting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [moveTarget, setMoveTarget] = useState<ExamCandidateSeatDto | null>(null);
  const [moveForm] = Form.useForm<{ targetRoomId: number; targetSeatNo: number }>();

  const roomsQuery = useQuery({
    queryKey: ['ky-thi', 'rooms', exam.id, gradeFilter],
    queryFn: () => examSessionApi.listRooms(exam.id, gradeFilter),
  });

  const autoAssignMutation = useMutation({
    mutationFn: () =>
      examSessionApi.autoAssignRooms(exam.id, {
        maxStudentsPerRoom: Math.min(24, Math.max(1, maxPerRoom)),
        gradeLevel: gradeFilter,
        mixClasses: true,
      }),
    onSuccess: (res) => {
      setActionError(null);
      if (res.rooms.length > 0) {
        setSelectedRoomId(res.rooms[0].roomId);
      }
      void queryClient.invalidateQueries({ queryKey: ['ky-thi'] });
      onRoomsChanged?.();
      void message.success(
        `Đã xếp phòng tự động: ${res.totalRooms} phòng thi, ${res.totalCandidates} thí sinh (tối đa ${res.maxStudentsPerRoom} HS/phòng, trộn lớp & đánh SBD theo tên).`
      );
    },
    onError: (err) => setActionError(formatFriendlyExamError(err)),
  });

  const swapMutation = useMutation({
    mutationFn: (params: {
      roomId: number;
      first: ExamCandidateSeatDto;
      targetSeatNo: number;
      second?: ExamCandidateSeatDto | null;
    }) =>
      examSessionApi.swapCandidateSeats(exam.id, {
        roomId: params.roomId,
        firstCandidateId: params.first.candidateId,
        secondCandidateId: params.second?.candidateId ?? null,
        targetSeatNo: params.targetSeatNo,
      }),
    onSuccess: () => {
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['ky-thi', 'rooms', exam.id] });
      void message.success('Đã đổi vị trí ghế ngồi trong phòng thi');
    },
    onError: (err) => setActionError(formatFriendlyExamError(err)),
  });

  const moveRoomMutation = useMutation({
    mutationFn: (values: { targetRoomId: number; targetSeatNo: number }) => {
      if (!moveTarget) throw new Error('Chưa chọn thí sinh cần chuyển');
      if (values.targetRoomId === moveTarget.roomId) {
        const currentRoom = (roomsQuery.data ?? []).find((r) => r.roomId === moveTarget.roomId);
        const occupant = currentRoom?.candidates.find((c) => c.seatNo === values.targetSeatNo);
        return examSessionApi.swapCandidateSeats(exam.id, {
          roomId: moveTarget.roomId,
          firstCandidateId: moveTarget.candidateId,
          secondCandidateId: occupant?.candidateId ?? null,
          targetSeatNo: values.targetSeatNo,
        });
      }
      return examSessionApi.moveCandidateRoom(exam.id, {
        candidateId: moveTarget.candidateId,
        fromRoomId: moveTarget.roomId,
        targetRoomId: values.targetRoomId,
        targetSeatNo: values.targetSeatNo,
      });
    },
    onSuccess: () => {
      setActionError(null);
      setMoveTarget(null);
      moveForm.resetFields();
      void queryClient.invalidateQueries({ queryKey: ['ky-thi', 'rooms', exam.id] });
      onRoomsChanged?.();
      void message.success('Đã cập nhật phòng thi / vị trí ngồi của thí sinh');
    },
    onError: (err) => setActionError(formatFriendlyExamError(err)),
  });

  if (roomsQuery.isPending) {
    return <Card loading title="Đang tải danh sách phòng thi và sơ đồ chỗ ngồi..." />;
  }

  if (roomsQuery.error) {
    return (
      <Alert
        type="error"
        showIcon
        message="Không thể tải danh sách phòng thi"
        description={formatFriendlyExamError(roomsQuery.error)}
        action={
          <Button
            size="small"
            type="primary"
            icon={<RefreshCw size={13} />}
            onClick={() => void roomsQuery.refetch()}
          >
            Thử tải lại
          </Button>
        }
      />
    );
  }

  const rooms: ExamRoomDto[] = roomsQuery.data ?? [];
  const activeRoom =
    rooms.find((r) => r.roomId === selectedRoomId) ?? rooms[0] ?? null;
  const isLocked = exam.status === 'COMPLETED' || exam.status === 'LOCKED';
  const editable = canManageExams && !isLocked;

  const candidateColumns: ColumnsType<ExamCandidateSeatDto> = [
    {
      title: 'STT',
      key: 'stt',
      width: 58,
      align: 'center',
      render: (_, __, idx) => idx + 1,
    },
    {
      title: 'Số báo danh',
      dataIndex: 'sbd',
      key: 'sbd',
      width: 125,
      render: (sbd: string) => (
        <code style={{ fontWeight: 700, color: '#1D4ED8', fontSize: 13 }}>{sbd}</code>
      ),
    },
    {
      title: 'Mã HS',
      dataIndex: 'studentCode',
      key: 'studentCode',
      width: 120,
      render: (code: string) => <code>{code}</code>,
    },
    {
      title: 'Họ và tên thí sinh',
      dataIndex: 'studentName',
      key: 'studentName',
      width: 200,
      render: (name: string) => <strong>{name}</strong>,
    },
    {
      title: 'Lớp',
      dataIndex: 'className',
      key: 'className',
      width: 100,
      render: (cls: string) => <Tag color={getClassTagColor(cls)}>Lớp {cls}</Tag>,
    },
    {
      title: 'Mã ghế',
      key: 'seat',
      width: 130,
      render: (_, row) => (
        <Tag color="geekblue">
          Bàn {String(row.seatNo).padStart(2, '0')} ({row.seatCode})
        </Tag>
      ),
    },
    ...(editable
      ? [
          {
            title: 'Chỉnh tay',
            key: 'manualAction',
            width: 175,
            render: (_: unknown, row: ExamCandidateSeatDto) => (
              <Button
                size="small"
                icon={<ArrowLeftRight size={13} />}
                aria-label={`Chuyển phòng hoặc đổi chỗ ${row.studentName}`}
                onClick={() => {
                  setActionError(null);
                  setMoveTarget(row);
                }}
              >
                Chuyển phòng / Đổi chỗ
              </Button>
            ),
          },
        ]
      : []),
  ];

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%', minWidth: 0 }}>
      {actionError && (
        <Alert
          type="error"
          showIcon
          closable
          onClose={() => setActionError(null)}
          message="Không thể cập nhật phòng thi / chỗ ngồi"
          description={actionError}
        />
      )}

      {/* Thanh tác vụ xếp phòng & xuất Excel */}
      <Card
        size="small"
        style={{ borderRadius: 8, background: '#F8FAFC', border: '1px solid #E2E8F0' }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <Space wrap>
            <Select<number>
              aria-label="Lọc khối phòng thi"
              style={{ width: 145 }}
              value={gradeFilter ?? 0}
              onChange={(val) => setGradeFilter(val === 0 ? undefined : (val as ExamGradeLevel))}
              options={[
                { value: 0, label: 'Tất cả các khối' },
                { value: 10, label: 'Khối 10' },
                { value: 11, label: 'Khối 11' },
                { value: 12, label: 'Khối 12' },
              ]}
            />

            {editable && (
              <Space size={6}>
                <Typography.Text style={{ fontSize: 13 }}>Trần phòng:</Typography.Text>
                <InputNumber
                  aria-label="Tối đa học sinh mỗi phòng"
                  min={1}
                  max={24}
                  value={maxPerRoom}
                  onChange={(v) => setMaxPerRoom(typeof v === 'number' ? v : 24)}
                  style={{ width: 74 }}
                />
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  HS/phòng
                </Typography.Text>
              </Space>
            )}
          </Space>

          {canManageExams && (
            <Space wrap>
              {!isLocked && (
                <Button
                  type="primary"
                  icon={<Sparkles size={15} />}
                  loading={autoAssignMutation.isPending}
                  onClick={() => autoAssignMutation.mutate()}
                >
                  Xếp phòng tự động
                </Button>
              )}

              <Button
                icon={<FileDown size={15} />}
                loading={exporting}
                disabled={rooms.length === 0}
                onClick={async () => {
                  if (exporting) return;
                  setExporting(true);
                  setActionError(null);
                  try {
                    const { filename } = await examSessionApi.exportRoomsExcel(
                      exam.id,
                      gradeFilter
                    );
                    void message.success(`Đã xuất tệp Excel danh sách phòng thi: ${filename}`);
                  } catch (err) {
                    setActionError(formatFriendlyExamError(err));
                  } finally {
                    setExporting(false);
                  }
                }}
              >
                Xuất Excel danh sách phòng thi
              </Button>
            </Space>
          )}
        </div>
      </Card>

      {rooms.length === 0 ? (
        <Card>
          <Alert
            type="info"
            showIcon
            message="Chưa có dữ liệu phòng thi cho kỳ thi này"
            description={
              editable
                ? 'Hãy bấm nút "Xếp phòng tự động" để hệ thống trộn học sinh cùng khối, đánh Số báo danh tăng dần theo tên và phân bổ tối đa 24 thí sinh/phòng.'
                : 'Phòng Giáo vụ đang chuẩn bị danh sách phòng thi và sơ đồ chỗ ngồi.'
            }
          />
        </Card>
      ) : (
        <>
          {/* Thanh chọn phòng thi & chế độ hiển thị */}
          <Card size="small" style={{ borderRadius: 8 }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 10,
              }}
            >
              <Space wrap>
                <Users size={16} color="#1D4ED8" />
                <Typography.Text strong>Chọn phòng thi:</Typography.Text>
                <Select<number>
                  aria-label="Chọn phòng thi"
                  style={{ minWidth: 230, maxWidth: '100%' }}
                  value={activeRoom?.roomId}
                  onChange={(val) => setSelectedRoomId(val)}
                  options={rooms.map((rm) => ({
                    value: rm.roomId,
                    label: `Phòng ${rm.roomName} — Khối ${rm.gradeLevel} (${rm.studentCount}/${rm.capacity} HS)`,
                  }))}
                />
              </Space>

              <Segmented<RoomViewMode>
                value={viewMode}
                onChange={(val) => setViewMode(val)}
                options={[
                  { value: 'BOTH', label: 'Xem đồng thời' },
                  { value: 'SEATING', label: 'Sơ đồ chỗ ngồi' },
                  { value: 'LIST', label: 'Danh sách dán phòng' },
                ]}
              />
            </div>

            {activeRoom && (
              <div style={{ marginTop: 10 }}>
                <Space wrap size={[6, 6]}>
                  <Tag color="blue">
                    Phòng {activeRoom.roomName} · Khối {activeRoom.gradeLevel}
                  </Tag>
                  <Tag color={activeRoom.studentCount <= 24 ? 'success' : 'error'}>
                    Sĩ số: {activeRoom.studentCount}/{activeRoom.capacity} thí sinh (≤ 24 HS/phòng)
                  </Tag>
                  {activeRoom.classBreakdown.map((cb) => (
                    <Tag key={cb.className} color={getClassTagColor(cb.className)}>
                      Trộn lớp {cb.className}: {cb.count} HS
                    </Tag>
                  ))}
                </Space>
              </div>
            )}
          </Card>

          {activeRoom && (viewMode === 'BOTH' || viewMode === 'SEATING') && (
            <ExamSeatingChartGrid
              roomName={activeRoom.roomName}
              gradeLevel={activeRoom.gradeLevel}
              capacity={activeRoom.capacity}
              candidates={activeRoom.candidates}
              editable={editable}
              swapping={swapMutation.isPending}
              onSwapSeats={(first, targetSeatNo, second) =>
                swapMutation.mutate({
                  roomId: activeRoom.roomId,
                  first,
                  targetSeatNo,
                  second,
                })
              }
            />
          )}

          {activeRoom && (viewMode === 'BOTH' || viewMode === 'LIST') && (
            <Card
              size="small"
              style={{ borderRadius: 8, width: '100%', minWidth: 0 }}
              title={
                <span>
                  Danh sách niêm yết cửa phòng thi — Phòng <strong>{activeRoom.roomName}</strong> (
                  {activeRoom.candidates.length} thí sinh)
                </span>
              }
            >
              <div style={{ width: '100%', minWidth: 0, overflowX: 'auto' }}>
                <Table<ExamCandidateSeatDto>
                  rowKey="candidateId"
                  size="small"
                  bordered
                  columns={candidateColumns}
                  dataSource={activeRoom.candidates}
                  scroll={{ x: 780 }}
                  pagination={false}
                />
              </div>
            </Card>
          )}
        </>
      )}

      <Modal
        open={Boolean(moveTarget)}
        title={
          moveTarget
            ? `Chuyển phòng / Đổi chỗ — ${moveTarget.studentName} (SBD ${moveTarget.sbd})`
            : 'Chuyển phòng / Đổi chỗ'
        }
        onCancel={() => {
          if (moveRoomMutation.isPending) return;
          setMoveTarget(null);
        }}
        onOk={() => moveForm.submit()}
        confirmLoading={moveRoomMutation.isPending}
        okText="Xác nhận cập nhật"
        cancelText="Hủy"
        width="min(480px, 95vw)"
        destroyOnHidden
      >
        <Form
          key={moveTarget?.candidateId ?? 'move'}
          form={moveForm}
          layout="vertical"
          initialValues={
            moveTarget
              ? {
                  targetRoomId: moveTarget.roomId,
                  targetSeatNo: moveTarget.seatNo,
                }
              : undefined
          }
          onFinish={(vals: { targetRoomId: number; targetSeatNo: number }) =>
            moveRoomMutation.mutate(vals)
          }
        >
          <Form.Item
            name="targetRoomId"
            label="Phòng thi đích (cùng khối, tối đa 24 thí sinh)"
            rules={[{ required: true, message: 'Vui lòng chọn phòng thi đích' }]}
          >
            <Select
              aria-label="Chọn phòng thi đích"
              options={rooms
                .filter((r) => !moveTarget || r.gradeLevel === moveTarget.gradeLevel)
                .map((r) => ({
                  value: r.roomId,
                  label: `Phòng ${r.roomName} (${r.studentCount}/${r.capacity} HS)`,
                }))}
            />
          </Form.Item>

          <Form.Item
            name="targetSeatNo"
            label="Số bàn / vị trí ghế ngồi (1 – 24)"
            rules={[{ required: true, message: 'Vui lòng nhập số ghế từ 1 đến 24' }]}
          >
            <InputNumber
              aria-label="Số ghế đích"
              min={1}
              max={24}
              style={{ width: '100%' }}
            />
          </Form.Item>
        </Form>
      </Modal>
    </Space>
  );
};
