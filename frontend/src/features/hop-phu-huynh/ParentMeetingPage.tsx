import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Col,
  Descriptions,
  Drawer,
  Form,
  Input,
  Modal,
  Row,
  Select,
  Space,
  Statistic,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { BellRing, CheckCircle2, Eye, Plus, Users } from 'lucide-react';
import { academicApi } from '@/api/academic';
import {
  UnifiedAccessResult,
  UnifiedErrorAlert,
} from '@/components/common/UnifiedErrorState';
import { useAuth } from '@/context/useAuth';
import {
  OPS_PAGE_STYLE,
  PRINCIPAL_ROLE_IDS,
  formatDateVi,
  formatTimeVi,
  hasAnyRole,
  safeLabel,
  sanitizeOpsError,
} from '@/features/van-hanh/opsHelpers';
import { parentMeetingApi } from './api';
import type {
  CreateParentMeetingRequest,
  MeetingParticipantDto,
  ParentMeetingDto,
} from './types';

const EMPTY_MEETINGS: ParentMeetingDto[] = [];

const PHASE_LABELS: Record<string, string> = {
  START_OF_YEAR: 'Đầu năm học',
  MID_TERM_1: 'Giữa học kỳ I',
  END_TERM_1: 'Cuối học kỳ I',
  END_OF_YEAR: 'Cuối năm học',
  SPECIAL: 'Họp chuyên đề / đột xuất',
};

const STATUS_LABELS: Record<string, string> = {
  SCHEDULED: 'Đã lên lịch',
  COMPLETED: 'Đã hoàn thành',
  CANCELLED: 'Đã hủy',
};

const RSVP_LABELS: Record<string, string> = {
  ATTENDING: 'Xác nhận tham dự',
  NOT_ATTENDING: 'Báo vắng',
  DELEGATED: 'Ủy quyền người thân',
  PENDING: 'Chưa phản hồi',
};

const ATTENDANCE_LABELS: Record<string, string> = {
  PRESENT: 'Có mặt',
  ABSENT: 'Vắng',
  EXCUSED: 'Vắng có phép',
  PENDING: 'Chưa điểm danh',
};

export const ParentMeetingPage: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [phaseFilter, setPhaseFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [detailId, setDetailId] = useState<number | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [minutesDraft, setMinutesDraft] = useState('');
  const [rsvpStatus, setRsvpStatus] = useState<'ATTENDING' | 'NOT_ATTENDING' | 'DELEGATED'>('ATTENDING');
  const [rsvpNote, setRsvpNote] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [form] = Form.useForm<CreateParentMeetingRequest>();

  const canCreateOrInvite = hasAnyRole(user, [...PRINCIPAL_ROLE_IDS, 'giao_vu', 'gv_chunhiem']);
  const canEditMinutes = hasAnyRole(user, [...PRINCIPAL_ROLE_IDS, 'gv_chunhiem']);
  const isGuardian = hasAnyRole(user, ['guardian', 'parent']);
  const canView = canCreateOrInvite || isGuardian || hasAnyRole(user, ['student']);

  const yearsQuery = useQuery({
    queryKey: ['academic', 'years', 'parent-meetings'],
    queryFn: () => academicApi.years(),
    enabled: canView,
    retry: false,
  });

  const currentYear = useMemo(() => {
    const list = yearsQuery.data ?? [];
    return list.find((y) => y.isCurrent) ?? list[0];
  }, [yearsQuery.data]);

  const classesQuery = useQuery({
    queryKey: ['academic', 'classes', 'parent-meetings', currentYear?.id],
    queryFn: () => academicApi.classes({ academicYearId: currentYear?.id, size: 100 }),
    enabled: canCreateOrInvite && Boolean(currentYear?.id),
    retry: false,
  });

  const listQuery = useQuery({
    queryKey: ['parent-meetings', 'list', currentYear?.id, phaseFilter, statusFilter],
    queryFn: () =>
      parentMeetingApi.listMeetings({
        yearId: currentYear?.id,
        phase: phaseFilter || undefined,
        status: statusFilter || undefined,
        page: 1,
        size: 50,
      }),
    enabled: canView,
    retry: false,
  });

  const detailQuery = useQuery({
    queryKey: ['parent-meetings', 'detail', detailId],
    queryFn: () => parentMeetingApi.getMeeting(detailId!),
    enabled: canView && detailId !== null,
    retry: false,
  });

  const createMutation = useMutation({
    mutationFn: (vals: CreateParentMeetingRequest) => parentMeetingApi.createMeeting(vals),
    onSuccess: () => {
      setActionError(null);
      setCreateOpen(false);
      form.resetFields();
      void message.success('Đã tạo buổi họp phụ huynh mới.');
      void queryClient.invalidateQueries({ queryKey: ['parent-meetings'] });
    },
    onError: (err) => setActionError(sanitizeOpsError(err, 'Không thể tạo buổi họp phụ huynh.')),
  });

  const inviteMutation = useMutation({
    mutationFn: (id: number) => parentMeetingApi.sendInvitations(id),
    onSuccess: (res) => {
      setActionError(null);
      void message.success(
        `Đã phát giấy mời đa kênh (M9) tới ${res.notificationsCreated} phụ huynh (bỏ qua trùng: ${res.skippedDuplicates}).`
      );
      void queryClient.invalidateQueries({ queryKey: ['parent-meetings'] });
    },
    onError: (err) => setActionError(sanitizeOpsError(err, 'Không thể phát giấy mời họp phụ huynh.')),
  });

  const rsvpMutation = useMutation({
    mutationFn: (studentId: number) =>
      parentMeetingApi.submitRsvp(detailId!, {
        studentId,
        rsvpStatus,
        note: rsvpNote.trim() || undefined,
      }),
    onSuccess: () => {
      setActionError(null);
      void message.success('Đã ghi nhận phản hồi xác nhận tham dự họp phụ huynh.');
      void queryClient.invalidateQueries({ queryKey: ['parent-meetings'] });
    },
    onError: (err) => setActionError(sanitizeOpsError(err, 'Không thể gửi xác nhận tham dự.')),
  });

  const minutesMutation = useMutation({
    mutationFn: () => {
      const m = detailQuery.data;
      if (!m) throw new Error('Chưa tải chi tiết buổi họp.');
      return parentMeetingApi.saveMinutes(m.id, {
        version: m.version,
        minutes: minutesDraft.trim(),
        status: 'COMPLETED',
      });
    },
    onSuccess: () => {
      setActionError(null);
      void message.success('Đã lưu biên bản & hoàn thành buổi họp phụ huynh.');
      void queryClient.invalidateQueries({ queryKey: ['parent-meetings'] });
    },
    onError: (err) => setActionError(sanitizeOpsError(err, 'Không thể lưu biên bản họp phụ huynh.')),
  });

  if (!canView) {
    return (
      <div data-testid="parent-meeting-access-denied">
        <UnifiedAccessResult
          status="403"
          title="403 — Không có quyền truy cập"
          subTitle="Phân hệ Họp phụ huynh chỉ dành cho Ban Giám hiệu, Giáo vụ, Giáo viên chủ nhiệm, Phụ huynh và Học sinh."
        />
      </div>
    );
  }

  const meetings = listQuery.data?.items ?? EMPTY_MEETINGS;
  const summary = listQuery.data?.summary;

  const columns: ColumnsType<ParentMeetingDto> = [
    {
      title: 'Lớp & Đợt họp',
      key: 'classPhase',
      width: 170,
      render: (_, r) => (
        <div>
          <Tag color="geekblue" style={{ marginBottom: 4 }}>
            Lớp {r.className}
          </Tag>
          <div style={{ fontSize: 12.5, fontWeight: 600 }}>
            {safeLabel(r.phaseLabel, PHASE_LABELS, r.phase)}
          </div>
        </div>
      ),
    },
    {
      title: 'Nội dung & Địa điểm',
      key: 'title',
      width: 280,
      render: (_, r) => (
        <div>
          <div style={{ fontWeight: 700, color: '#173B5B' }}>{r.title}</div>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {formatDateVi(r.meetingDate)} · {formatTimeVi(r.startTime)}–{formatTimeVi(r.endTime)} ·{' '}
            {r.location || 'Phòng học lớp'}
          </Typography.Text>
        </div>
      ),
    },
    {
      title: 'RSVP & Điểm danh',
      key: 'counts',
      width: 195,
      render: (_, r) => (
        <Space direction="vertical" size={2}>
          <Typography.Text style={{ fontSize: 12.5 }}>
            Mời: <strong>{r.invitedCount}</strong> · Xác nhận: <strong>{r.rsvpYesCount}</strong> · Dự:{' '}
            <strong>{r.attendedCount}</strong>
          </Typography.Text>
          {r.myRsvpStatus && (
            <Tag color="cyan" style={{ margin: 0 }}>
              Phản hồi của bạn: {safeLabel(r.myRsvpStatusLabel, RSVP_LABELS, r.myRsvpStatus)}
            </Tag>
          )}
        </Space>
      ),
    },
    {
      title: 'Trạng thái',
      key: 'status',
      width: 145,
      render: (_, r) => (
        <Space direction="vertical" size={4}>
          <Tag color={r.status === 'COMPLETED' ? 'success' : 'processing'}>
            {safeLabel(r.statusLabel, STATUS_LABELS, r.status)}
          </Tag>
          {r.hasMinutes && <Tag color="green">Đã có biên bản</Tag>}
        </Space>
      ),
    },
    {
      title: 'Thao tác',
      key: 'action',
      width: 215,
      align: 'center',
      render: (_, r) => (
        <Space size={6} wrap>
          <Button
            size="small"
            icon={<Eye size={13} />}
            aria-label={`Chi tiết buổi họp ${r.id}`}
            onClick={() => {
              setDetailId(r.id);
              setMinutesDraft(r.minutes ?? '');
            }}
          >
            {isGuardian ? 'Xem & RSVP' : 'Chi tiết / Biên bản'}
          </Button>
          {canCreateOrInvite && r.status === 'SCHEDULED' && (
            <Button
              size="small"
              type="primary"
              icon={<BellRing size={13} />}
              loading={inviteMutation.isPending}
              onClick={() => inviteMutation.mutate(r.id)}
            >
              Gửi giấy mời
            </Button>
          )}
        </Space>
      ),
    },
  ];

  const participantColumns: ColumnsType<MeetingParticipantDto> = [
    { title: 'Học sinh', dataIndex: 'studentName', width: 175 },
    { title: 'Phụ huynh', dataIndex: 'guardianName', width: 165, render: (v: string | null) => v || '—' },
    {
      title: 'Xác nhận (RSVP)',
      key: 'rsvp',
      width: 150,
      render: (_, p) => (
        <Tag color={p.rsvpStatus === 'ATTENDING' ? 'success' : 'default'}>
          {safeLabel(p.rsvpStatusLabel, RSVP_LABELS, p.rsvpStatus)}
        </Tag>
      ),
    },
    {
      title: 'Điểm danh',
      key: 'att',
      width: 130,
      render: (_, p) => (
        <Tag color={p.attendanceStatus === 'PRESENT' ? 'green' : 'default'}>
          {safeLabel(p.attendanceStatusLabel, ATTENDANCE_LABELS, p.attendanceStatus)}
        </Tag>
      ),
    },
  ];

  const activeMeeting = detailQuery.data;

  return (
    <Space
      className="pvh-ops-page"
      direction="vertical"
      size="middle"
      style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'hidden' }}
    >
      <style>{OPS_PAGE_STYLE}</style>

      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <Typography.Title
            level={2}
            style={{ margin: 0, color: '#173B5B', display: 'flex', alignItems: 'center', gap: 10 }}
          >
            <Users size={24} />
            Họp phụ huynh lớp (Giấy mời · RSVP · Biên bản)
          </Typography.Title>
          <Typography.Text type="secondary">
            Quản lý lịch họp cha mẹ học sinh theo từng đợt, gửi giấy mời tự động qua thông báo đa kênh M9, xác nhận tham dự và lưu biên bản họp.
          </Typography.Text>
        </div>

        {canCreateOrInvite && (
          <Button
            type="primary"
            icon={<Plus size={15} />}
            onClick={() => {
              form.setFieldsValue({
                yearId: currentYear?.id,
                phase: 'MID_TERM_1',
                meetingDate: new Date().toISOString().slice(0, 10),
                startTime: '08:00',
                endTime: '10:30',
              });
              setCreateOpen(true);
            }}
          >
            Tạo lịch họp mới
          </Button>
        )}
      </div>

      {listQuery.error && (
        <UnifiedErrorAlert
          title="Không thể tải danh sách buổi họp phụ huynh"
          error={listQuery.error}
          onRetry={() => void listQuery.refetch()}
        />
      )}

      {actionError && (
        <Alert type="error" showIcon closable onClose={() => setActionError(null)} message={actionError} />
      )}

      <Row gutter={[12, 12]}>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic title="Tổng buổi họp" value={summary?.total ?? 0} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic title="Sắp diễn ra" value={summary?.scheduled ?? 0} valueStyle={{ color: '#0284C7' }} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic
              title="Đã hoàn thành & có biên bản"
              value={summary?.completed ?? 0}
              valueStyle={{ color: '#15803D' }}
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic
              title="Tỷ lệ tham dự trung bình"
              value={summary ? `${summary.averageAttendanceRate.toFixed(1)}%` : '—'}
            />
          </Card>
        </Col>
      </Row>

      <Card size="small">
        <Space wrap style={{ marginBottom: 12 }}>
          <Select
            aria-label="Lọc đợt họp phụ huynh"
            style={{ width: 190 }}
            value={phaseFilter}
            onChange={setPhaseFilter}
            options={[
              { value: '', label: 'Tất cả đợt họp' },
              ...Object.entries(PHASE_LABELS).map(([value, label]) => ({ value, label })),
            ]}
          />
          <Select
            aria-label="Lọc trạng thái họp phụ huynh"
            style={{ width: 175 }}
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: '', label: 'Tất cả trạng thái' },
              ...Object.entries(STATUS_LABELS).map(([value, label]) => ({ value, label })),
            ]}
          />
        </Space>

        <Table<ParentMeetingDto>
          rowKey="id"
          size="small"
          bordered
          loading={listQuery.isLoading}
          pagination={{ pageSize: 12, showSizeChanger: false }}
          scroll={{ x: 960 }}
          columns={columns}
          dataSource={meetings}
          locale={{ emptyText: 'Chưa có buổi họp phụ huynh phù hợp.' }}
        />
      </Card>

      <Drawer
        open={detailId !== null}
        title={activeMeeting ? `${activeMeeting.title} — Lớp ${activeMeeting.className}` : 'Chi tiết buổi họp'}
        width="min(760px, 100vw)"
        onClose={() => setDetailId(null)}
        destroyOnHidden
      >
        {activeMeeting && (
          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            <Descriptions
              bordered
              size="small"
              column={1}
              items={[
                { key: 'gvcn', label: 'GV Chủ nhiệm', children: activeMeeting.homeroomTeacherName || '—' },
                {
                  key: 'time',
                  label: 'Thời gian & Địa điểm',
                  children: `${formatDateVi(activeMeeting.meetingDate)} (${formatTimeVi(activeMeeting.startTime)}–${formatTimeVi(activeMeeting.endTime)}) · ${activeMeeting.location || '—'}`,
                },
                { key: 'agenda', label: 'Chương trình họp', children: activeMeeting.agenda || 'Đang cập nhật' },
                {
                  key: 'minutes',
                  label: 'Biên bản họp',
                  children: activeMeeting.minutes || 'Chưa cập nhật biên bản.',
                },
              ]}
            />

            {isGuardian && activeMeeting.participants.length > 0 && (
              <Card size="small" title="Xác nhận tham dự (RSVP) của Phụ huynh">
                <Space direction="vertical" style={{ width: '100%' }}>
                  <Select
                    style={{ width: 240 }}
                    value={rsvpStatus}
                    onChange={setRsvpStatus}
                    options={[
                      { value: 'ATTENDING', label: 'Xác nhận tham dự' },
                      { value: 'DELEGATED', label: 'Ủy quyền người thân dự' },
                      { value: 'NOT_ATTENDING', label: 'Báo vắng có lý do' },
                    ]}
                  />
                  <Input
                    placeholder="Ghi chú gửi GVCN (tùy chọn)..."
                    value={rsvpNote}
                    onChange={(e) => setRsvpNote(e.target.value)}
                  />
                  <Button
                    type="primary"
                    icon={<CheckCircle2 size={14} />}
                    loading={rsvpMutation.isPending}
                    onClick={() => rsvpMutation.mutate(activeMeeting.participants[0].studentId)}
                  >
                    Gửi xác nhận tham dự
                  </Button>
                </Space>
              </Card>
            )}

            {canEditMinutes && (
              <Card size="small" title="Cập nhật biên bản buổi họp">
                <Space direction="vertical" style={{ width: '100%' }}>
                  <Input.TextArea
                    rows={4}
                    placeholder="Ghi nội dung chính, thống nhất giữa GVCN và cha mẹ học sinh..."
                    value={minutesDraft}
                    onChange={(e) => setMinutesDraft(e.target.value)}
                  />
                  <Button
                    type="primary"
                    loading={minutesMutation.isPending}
                    disabled={!minutesDraft.trim()}
                    onClick={() => minutesMutation.mutate()}
                  >
                    Lưu biên bản & Chốt hoàn thành
                  </Button>
                </Space>
              </Card>
            )}

            <Card size="small" title={`Danh sách tham dự (${activeMeeting.participants.length})`}>
              <Table<MeetingParticipantDto>
                rowKey="id"
                size="small"
                bordered
                pagination={{ pageSize: 10, showSizeChanger: false }}
                scroll={{ x: 600 }}
                columns={participantColumns}
                dataSource={activeMeeting.participants}
              />
            </Card>
          </Space>
        )}
      </Drawer>

      <Modal
        open={createOpen}
        title="Tạo lịch họp phụ huynh mới"
        okText="Lưu lịch họp"
        cancelText="Hủy"
        confirmLoading={createMutation.isPending}
        onCancel={() => setCreateOpen(false)}
        onOk={() => void form.submit()}
        destroyOnHidden
      >
        <Form<CreateParentMeetingRequest>
          form={form}
          layout="vertical"
          onFinish={(vals) => createMutation.mutate(vals)}
        >
          <Form.Item name="yearId" hidden>
            <Input />
          </Form.Item>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="classId" label="Lớp" rules={[{ required: true }]}>
                <Select
                  showSearch
                  optionFilterProp="label"
                  options={(classesQuery.data?.items ?? []).map((c) => ({ value: c.id, label: c.name }))}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="phase" label="Đợt họp" rules={[{ required: true }]}>
                <Select
                  options={Object.entries(PHASE_LABELS).map(([value, label]) => ({ value, label }))}
                />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="title" label="Tiêu đề buổi họp" rules={[{ required: true }]}>
            <Input placeholder="VD: Họp cha mẹ học sinh giữa học kỳ I" />
          </Form.Item>
          <Row gutter={12}>
            <Col span={8}>
              <Form.Item name="meetingDate" label="Ngày họp" rules={[{ required: true }]}>
                <Input type="date" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="startTime" label="Bắt đầu">
                <Input type="time" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="endTime" label="Kết thúc">
                <Input type="time" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="location" label="Địa điểm">
            <Input placeholder="Phòng học lớp..." />
          </Form.Item>
          <Form.Item name="agenda" label="Chương trình họp">
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>
    </Space>
  );
};
