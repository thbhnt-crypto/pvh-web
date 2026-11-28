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
  InputNumber,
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
import { CalendarCheck2, Eye, Plus, Search, Sparkles, UserMinus, UserPlus } from 'lucide-react';
import { academicApi } from '@/api/academic';
import {
  UnifiedAccessResult,
  UnifiedErrorAlert,
} from '@/components/common/UnifiedErrorState';
import { useAuth } from '@/context/useAuth';
import {
  OPS_PAGE_STYLE,
  PRINCIPAL_ROLE_IDS,
  formatDateTimeVi,
  hasAnyRole,
  hasGlobalRole,
  safeLabel,
  sanitizeOpsError,
} from '@/features/van-hanh/opsHelpers';
import { clubsApi } from './api';
import type {
  ClubAttendanceItemDto,
  ClubDto,
  ClubMeetingDto,
  CreateClubRequest,
} from './types';

const EMPTY_CLUBS: ClubDto[] = [];

const CLUB_STATUS_LABELS: Record<string, string> = {
  OPEN: 'Đang hoạt động',
  CLOSED: 'Đã đóng đăng ký',
};

const ATT_LABELS: Record<string, string> = {
  PRESENT: 'Có mặt',
  ABSENT: 'Vắng',
  EXCUSED: 'Vắng có phép',
  NOT_RECORDED: 'Chưa điểm danh',
};

export const ClubsPage: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [searchQ, setSearchQ] = useState('');
  const [detailClubId, setDetailClubId] = useState<number | null>(null);
  const [attendanceMeetingId, setAttendanceMeetingId] = useState<number | null>(null);
  const [attendanceDraft, setAttendanceDraft] = useState<Record<number, 'PRESENT' | 'ABSENT' | 'EXCUSED'>>({});
  const [createClubOpen, setCreateClubOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [clubForm] = Form.useForm<CreateClubRequest>();

  const isClubManager = hasGlobalRole(user, [...PRINCIPAL_ROLE_IDS, 'doan_truong']);
  const isStudent = hasAnyRole(user, ['student']);
  const canView =
    isClubManager ||
    isStudent ||
    hasAnyRole(user, ['teacher', 'gv_bomon', 'gv_chunhiem', 'to_truong', 'to_pho']);

  const yearsQuery = useQuery({
    queryKey: ['academic', 'years', 'clubs'],
    queryFn: () => academicApi.years(),
    enabled: canView,
    retry: false,
  });

  const currentYear = useMemo(() => {
    const list = yearsQuery.data ?? [];
    return list.find((y) => y.isCurrent) ?? list[0];
  }, [yearsQuery.data]);

  const listQuery = useQuery({
    queryKey: ['clubs', 'list', currentYear?.id, statusFilter, searchQ],
    queryFn: () =>
      clubsApi.listClubs({
        yearId: currentYear?.id,
        status: statusFilter || undefined,
        q: searchQ.trim() || undefined,
        page: 1,
        size: 50,
      }),
    enabled: canView,
    retry: false,
  });

  const detailQuery = useQuery({
    queryKey: ['clubs', 'detail', detailClubId],
    queryFn: () => clubsApi.getClubDetail(detailClubId!),
    enabled: canView && detailClubId !== null,
    retry: false,
  });

  const canManageActiveClub = Boolean(
    detailQuery.data &&
      (isClubManager || detailQuery.data.club.leaderId === user?.id)
  );

  const attendanceQuery = useQuery({
    queryKey: ['clubs', 'attendance', detailClubId, attendanceMeetingId],
    queryFn: () => clubsApi.getAttendance(detailClubId!, attendanceMeetingId!),
    enabled: canManageActiveClub && detailClubId !== null && attendanceMeetingId !== null,
    retry: false,
  });

  const membershipMutation = useMutation({
    mutationFn: ({ id, joined }: { id: number; joined: boolean }) =>
      clubsApi.setMembership(id, joined),
    onSuccess: (updated) => {
      setActionError(null);
      void message.success(
        updated.joined
          ? `Đã đăng ký tham gia ${updated.name}.`
          : `Đã rời khỏi ${updated.name}.`
      );
      void queryClient.invalidateQueries({ queryKey: ['clubs'] });
    },
    onError: (err) => setActionError(sanitizeOpsError(err, 'Không thể cập nhật đăng ký Câu lạc bộ.')),
  });

  const createClubMutation = useMutation({
    mutationFn: (vals: CreateClubRequest) => clubsApi.createClub(vals),
    onSuccess: () => {
      setActionError(null);
      setCreateClubOpen(false);
      clubForm.resetFields();
      void message.success('Đã tạo Câu lạc bộ mới.');
      void queryClient.invalidateQueries({ queryKey: ['clubs'] });
    },
    onError: (err) => setActionError(sanitizeOpsError(err, 'Không thể tạo Câu lạc bộ mới.')),
  });

  const saveAttendanceMutation = useMutation({
    mutationFn: () => {
      const att = attendanceQuery.data;
      if (!att || detailClubId === null || attendanceMeetingId === null) {
        throw new Error('Chưa tải danh sách điểm danh buổi sinh hoạt.');
      }
      const items = att.items.map((it) => {
        const chosen =
          attendanceDraft[it.studentId] ??
          (it.status === 'ABSENT' || it.status === 'EXCUSED' ? it.status : 'PRESENT');
        return { studentId: it.studentId, status: chosen };
      });
      return clubsApi.saveAttendance(detailClubId, attendanceMeetingId, {
        version: att.meeting.version,
        items,
      });
    },
    onSuccess: () => {
      setActionError(null);
      void message.success('Đã lưu điểm danh buổi sinh hoạt Câu lạc bộ.');
      void queryClient.invalidateQueries({ queryKey: ['clubs'] });
    },
    onError: (err) => setActionError(sanitizeOpsError(err, 'Không thể lưu điểm danh buổi sinh hoạt.')),
  });

  if (!canView) {
    return (
      <div data-testid="clubs-access-denied">
        <UnifiedAccessResult
          status="403"
          title="403 — Không có quyền truy cập"
          subTitle="Phân hệ Câu lạc bộ học sinh chỉ dành cho Ban Giám hiệu, Đoàn trường, Giáo viên phụ trách và Học sinh."
        />
      </div>
    );
  }

  const clubs = listQuery.data?.items ?? EMPTY_CLUBS;
  const summary = listQuery.data?.summary;

  const columns: ColumnsType<ClubDto> = [
    {
      title: 'Câu lạc bộ & Lịch sinh hoạt',
      key: 'club',
      width: 280,
      render: (_, r) => (
        <div>
          <div style={{ fontWeight: 700, color: '#173B5B' }}>{r.name}</div>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {r.scheduleText}
          </Typography.Text>
        </div>
      ),
    },
    { title: 'Phụ trách', dataIndex: 'leaderName', key: 'leaderName', width: 175 },
    {
      title: 'Thành viên',
      key: 'capacity',
      width: 135,
      align: 'center',
      render: (_, r) => (
        <Tag color={r.memberCount >= r.capacity ? 'volcano' : 'blue'}>
          {r.memberCount} / {r.capacity} HS
        </Tag>
      ),
    },
    {
      title: 'Trạng thái',
      key: 'status',
      width: 145,
      render: (_, r) => (
        <Space direction="vertical" size={4}>
          <Tag color={r.status === 'OPEN' ? 'success' : 'default'}>
            {safeLabel(r.statusLabel, CLUB_STATUS_LABELS, r.status)}
          </Tag>
          {isStudent && r.joined && <Tag color="cyan">Đang tham gia</Tag>}
        </Space>
      ),
    },
    {
      title: 'Thao tác',
      key: 'action',
      width: 225,
      align: 'center',
      render: (_, r) => (
        <Space size={6} wrap>
          <Button
            size="small"
            icon={<Eye size={13} />}
            aria-label={`Chi tiết CLB ${r.id}`}
            onClick={() => {
              setDetailClubId(r.id);
              setAttendanceMeetingId(null);
            }}
          >
            Chi tiết & Buổi SH
          </Button>
          {isStudent && r.status === 'OPEN' && (
            <Button
              size="small"
              type={r.joined ? 'default' : 'primary'}
              danger={r.joined}
              icon={r.joined ? <UserMinus size={13} /> : <UserPlus size={13} />}
              disabled={!r.joined && r.memberCount >= r.capacity}
              loading={membershipMutation.isPending}
              onClick={() => membershipMutation.mutate({ id: r.id, joined: !r.joined })}
            >
              {r.joined ? 'Rời CLB' : 'Tham gia'}
            </Button>
          )}
        </Space>
      ),
    },
  ];

  const meetingColumns: ColumnsType<ClubMeetingDto> = [
    { title: 'Chủ đề buổi sinh hoạt', dataIndex: 'title' },
    {
      title: 'Thời gian',
      key: 'time',
      width: 170,
      render: (_, m) => formatDateTimeVi(m.startsAt),
    },
    { title: 'Địa điểm', dataIndex: 'location', width: 140 },
    ...(canManageActiveClub
      ? [
          {
            title: 'Điểm danh',
            key: 'att',
            width: 120,
            align: 'center' as const,
            render: (_: unknown, m: ClubMeetingDto) => (
              <Button
                size="small"
                type="primary"
                icon={<CalendarCheck2 size={13} />}
                onClick={() => {
                  setAttendanceMeetingId(m.id);
                  setAttendanceDraft({});
                }}
              >
                Điểm danh
              </Button>
            ),
          },
        ]
      : []),
  ];

  const attColumns: ColumnsType<ClubAttendanceItemDto> = [
    { title: 'Học sinh thành viên', dataIndex: 'studentName' },
    {
      title: 'Trạng thái',
      key: 'status',
      width: 170,
      render: (_, it) => (
        <Select
          size="small"
          style={{ width: 150 }}
          value={
            attendanceDraft[it.studentId] ??
            (it.status === 'ABSENT' || it.status === 'EXCUSED' ? it.status : 'PRESENT')
          }
          onChange={(val: 'PRESENT' | 'ABSENT' | 'EXCUSED') =>
            setAttendanceDraft((prev) => ({ ...prev, [it.studentId]: val }))
          }
          options={[
            { value: 'PRESENT', label: ATT_LABELS.PRESENT },
            { value: 'ABSENT', label: ATT_LABELS.ABSENT },
            { value: 'EXCUSED', label: ATT_LABELS.EXCUSED },
          ]}
        />
      ),
    },
  ];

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
            <Sparkles size={24} />
            Câu lạc bộ học sinh & Sinh hoạt ngoại khóa
          </Typography.Title>
          <Typography.Text type="secondary">
            Danh mục câu lạc bộ nhà trường (bảo vệ quyền riêng tư: học sinh không thấy danh sách cá nhân thành viên khác), đăng ký tự nguyện theo sức chứa và điểm danh buổi sinh hoạt.
          </Typography.Text>
        </div>

        {isClubManager && (
          <Button
            type="primary"
            icon={<Plus size={15} />}
            onClick={() => {
              clubForm.setFieldsValue({
                yearId: currentYear?.id,
                leaderId: user?.id,
                capacity: 35,
                status: 'OPEN',
              });
              setCreateClubOpen(true);
            }}
          >
            Tạo Câu lạc bộ mới
          </Button>
        )}
      </div>

      {listQuery.error && (
        <UnifiedErrorAlert
          title="Không thể tải danh sách Câu lạc bộ"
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
            <Statistic title="Tổng Câu lạc bộ" value={summary?.clubs ?? 0} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic
              title="Đang mở đăng ký"
              value={summary?.open ?? 0}
              valueStyle={{ color: '#15803D' }}
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic title="Tổng lượt HS đang tham gia" value={summary?.activeMemberships ?? 0} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic title="Tổng buổi sinh hoạt" value={summary?.meetings ?? 0} />
          </Card>
        </Col>
      </Row>

      <Card size="small">
        <Space wrap style={{ marginBottom: 12 }}>
          <Input
            aria-label="Tìm tên Câu lạc bộ"
            placeholder="Tìm tên câu lạc bộ..."
            prefix={<Search size={14} />}
            allowClear
            style={{ width: 250, maxWidth: '100%' }}
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
          />
          <Select
            aria-label="Lọc trạng thái Câu lạc bộ"
            style={{ width: 185 }}
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: '', label: 'Tất cả trạng thái' },
              { value: 'OPEN', label: 'Đang hoạt động' },
              { value: 'CLOSED', label: 'Đã đóng đăng ký' },
            ]}
          />
        </Space>

        <Table<ClubDto>
          rowKey="id"
          size="small"
          bordered
          loading={listQuery.isLoading}
          pagination={{ pageSize: 12, showSizeChanger: false }}
          scroll={{ x: 920 }}
          columns={columns}
          dataSource={clubs}
          locale={{ emptyText: 'Chưa có Câu lạc bộ phù hợp.' }}
        />
      </Card>

      <Drawer
        open={detailClubId !== null}
        title={detailQuery.data ? `Chi tiết ${detailQuery.data.club.name}` : 'Chi tiết Câu lạc bộ'}
        width="min(780px, 100vw)"
        onClose={() => {
          setDetailClubId(null);
          setAttendanceMeetingId(null);
        }}
        destroyOnHidden
      >
        {detailQuery.data && (
          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            <Descriptions
              bordered
              size="small"
              column={1}
              items={[
                { key: 'leader', label: 'Phụ trách CLB', children: detailQuery.data.club.leaderName },
                { key: 'sched', label: 'Lịch sinh hoạt', children: detailQuery.data.club.scheduleText },
                {
                  key: 'cap',
                  label: 'Sĩ số thành viên',
                  children: `${detailQuery.data.club.memberCount} / ${detailQuery.data.club.capacity} học sinh`,
                },
                {
                  key: 'desc',
                  label: 'Giới thiệu',
                  children: detailQuery.data.club.description || 'Đang cập nhật.',
                },
              ]}
            />

            <Card size="small" title={`Lịch buổi sinh hoạt (${detailQuery.data.meetings.length})`}>
              <Table<ClubMeetingDto>
                rowKey="id"
                size="small"
                bordered
                pagination={false}
                scroll={{ x: 560 }}
                columns={meetingColumns}
                dataSource={detailQuery.data.meetings}
                locale={{ emptyText: 'Chưa có buổi sinh hoạt được lên lịch.' }}
              />
            </Card>

            {canManageActiveClub && attendanceMeetingId !== null && attendanceQuery.data && (
              <Card
                size="small"
                title={`Điểm danh: ${attendanceQuery.data.meeting.title} (${attendanceQuery.data.items.length} thành viên)`}
                extra={
                  <Button
                    size="small"
                    type="primary"
                    loading={saveAttendanceMutation.isPending}
                    onClick={() => saveAttendanceMutation.mutate()}
                  >
                    Lưu điểm danh
                  </Button>
                }
              >
                <Table<ClubAttendanceItemDto>
                  rowKey="studentId"
                  size="small"
                  bordered
                  pagination={{ pageSize: 10, showSizeChanger: false }}
                  columns={attColumns}
                  dataSource={attendanceQuery.data.items}
                />
              </Card>
            )}
          </Space>
        )}
      </Drawer>

      <Modal
        open={createClubOpen}
        title="Tạo Câu lạc bộ học sinh mới"
        okText="Tạo CLB"
        cancelText="Hủy"
        confirmLoading={createClubMutation.isPending}
        onCancel={() => setCreateClubOpen(false)}
        onOk={() => void clubForm.submit()}
        destroyOnHidden
      >
        <Form<CreateClubRequest>
          form={clubForm}
          layout="vertical"
          onFinish={(vals) => createClubMutation.mutate(vals)}
        >
          <Form.Item name="yearId" hidden>
            <Input />
          </Form.Item>
          <Form.Item name="leaderId" hidden>
            <Input />
          </Form.Item>
          <Form.Item name="name" label="Tên Câu lạc bộ" rules={[{ required: true }]}>
            <Input placeholder="VD: Câu lạc bộ Robotics & STEM" />
          </Form.Item>
          <Form.Item name="scheduleText" label="Lịch sinh hoạt định kỳ" rules={[{ required: true }]}>
            <Input placeholder="VD: Thứ 6 hàng tuần, 16:00 – 17:30 tại Phòng Tin học" />
          </Form.Item>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="capacity" label="Sức chứa tối đa" rules={[{ required: true }]}>
                <InputNumber min={1} max={500} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="status" label="Trạng thái" rules={[{ required: true }]}>
                <Select
                  options={[
                    { value: 'OPEN', label: 'Đang hoạt động' },
                    { value: 'CLOSED', label: 'Đã đóng đăng ký' },
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="description" label="Mô tả hoạt động">
            <Input.TextArea rows={2} maxLength={1000} />
          </Form.Item>
        </Form>
      </Modal>
    </Space>
  );
};
