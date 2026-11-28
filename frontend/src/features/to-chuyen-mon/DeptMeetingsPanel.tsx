import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Card,
  Empty,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import { CalendarPlus, ClipboardCheck, FileText } from 'lucide-react';
import { attendanceApi } from '@/api/attendance';
import { useAuth } from '@/context/useAuth';
import { deptApi } from './api';
import {
  DEPT_ATTENDANCE_LABELS,
  DEPT_MEETING_STATUS_COLORS,
  DEPT_MEETING_STATUS_LABELS,
  DEPT_MEMBER_ROLE_LABELS,
  formatDeptDateTime,
  toLocalDateTimeInput,
} from './labels';
import type {
  DepartmentMemberItem,
  DepartmentPermissions,
  DeptAttendanceStatusCode,
  DeptMeetingAttendee,
  DeptMeetingItem,
  DeptMeetingStatusCode,
} from './types';

export interface DeptMeetingsPanelProps {
  deptId: string;
  members: DepartmentMemberItem[];
  permissions: DepartmentPermissions;
}

export const DeptMeetingsPanel: React.FC<DeptMeetingsPanelProps> = ({
  deptId,
  members,
  permissions,
}) => {
  const { user } = useAuth();
  const { message } = App.useApp();
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<string | undefined>(undefined);
  const [createOpen, setCreateOpen] = useState(false);
  const [activeMeeting, setActiveMeeting] = useState<DeptMeetingItem | null>(null);
  const [attendeeRows, setAttendeeRows] = useState<DeptMeetingAttendee[]>([]);
  const [minutesFileName, setMinutesFileName] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const [createForm] = Form.useForm<{
    scheduledAt: string;
    location: string;
    title: string;
    agenda: string;
    secretaryId?: number;
  }>();

  const [detailForm] = Form.useForm<{
    scheduledAt: string;
    location: string;
    title: string;
    agenda: string;
    minutes: string;
    minutesFileId?: string | null;
    status: DeptMeetingStatusCode;
    secretaryId?: number | null;
  }>();

  const meetingsQuery = useQuery({
    queryKey: ['departments', 'meetings', deptId, statusFilter, user?.id],
    queryFn: () => deptApi.listMeetings(deptId, statusFilter),
    retry: false,
  });

  const invalidateMeetings = () => {
    void queryClient.invalidateQueries({ queryKey: ['departments', 'meetings', deptId] });
    void queryClient.invalidateQueries({ queryKey: ['departments', 'report', deptId] });
  };

  const uploadMinutesMutation = useMutation({
    mutationFn: attendanceApi.upload,
    onSuccess: (file) => {
      detailForm.setFieldValue('minutesFileId', file.id);
      setMinutesFileName(file.name);
      void message.success(`Đã tải tệp biên bản: ${file.name}`);
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Tải tệp biên bản thất bại.');
    },
  });

  const createMeetingMutation = useMutation({
    mutationFn: (values: {
      scheduledAt: string;
      location: string;
      title: string;
      agenda: string;
      secretaryId?: number;
    }) =>
      deptApi.createMeeting(deptId, {
        scheduledAt: values.scheduledAt.includes('+')
          ? values.scheduledAt
          : `${values.scheduledAt}:00+07:00`,
        location: values.location?.trim() || null,
        title: values.title.trim(),
        agenda: values.agenda?.trim() || null,
        secretaryId: values.secretaryId ?? null,
      }),
    onSuccess: () => {
      setActionError(null);
      setCreateOpen(false);
      createForm.resetFields();
      invalidateMeetings();
      void message.success('Đã tạo lịch họp chuyên môn và danh sách điểm danh thành viên.');
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Không thể tạo lịch họp.');
    },
  });

  const openMeetingDetail = async (item: DeptMeetingItem) => {
    setActionError(null);
    try {
      const full = await deptApi.getMeeting(deptId, item.id);
      setActiveMeeting(full);
      const initialAttendees: DeptMeetingAttendee[] =
        full.attendees && full.attendees.length > 0
          ? full.attendees
          : members.map((m) => ({
              userId: m.userId,
              fullName: m.fullName,
              roleInDept: m.roleInDept,
              attendance: 'PRESENT',
              note: null,
            }));
      setAttendeeRows(initialAttendees);
      setMinutesFileName(full.minutesFileId ? 'Đã đính kèm tệp biên bản' : '');
      detailForm.setFieldsValue({
        scheduledAt: toLocalDateTimeInput(full.scheduledAt),
        location: full.location ?? '',
        title: full.title,
        agenda: full.agenda ?? '',
        minutes: full.minutes ?? '',
        minutesFileId: full.minutesFileId ?? null,
        status: full.status,
        secretaryId: full.secretaryId ?? undefined,
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Không thể tải chi tiết buổi họp.');
    }
  };

  const updateMeetingMutation = useMutation({
    mutationFn: (values: {
      scheduledAt: string;
      location: string;
      title: string;
      agenda: string;
      minutes: string;
      minutesFileId?: string | null;
      status: DeptMeetingStatusCode;
      secretaryId?: number | null;
    }) =>
      deptApi.updateMeeting(deptId, activeMeeting!.id, {
        version: activeMeeting!.version,
        scheduledAt: values.scheduledAt.includes('+')
          ? values.scheduledAt
          : `${values.scheduledAt}:00+07:00`,
        location: values.location?.trim() || null,
        title: values.title.trim(),
        agenda: values.agenda?.trim() || null,
        minutes: values.minutes?.trim() || null,
        minutesFileId: values.minutesFileId || null,
        status: values.status,
        secretaryId: values.secretaryId ?? null,
        attendees: attendeeRows.map((a) => ({
          userId: a.userId,
          attendance: a.attendance,
          note: a.note?.trim() || null,
        })),
      }),
    onSuccess: () => {
      setActionError(null);
      setActiveMeeting(null);
      invalidateMeetings();
      void message.success('Đã lưu biên bản và danh sách điểm danh buổi họp tổ.');
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Không thể cập nhật biên bản buổi họp.');
    },
  });

  const canEditActiveMeeting =
    !!activeMeeting &&
    (permissions.canManageMeetings || activeMeeting.secretaryId === user?.id);

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <Select
          aria-label="Lọc trạng thái buổi họp tổ"
          allowClear
          placeholder="Tất cả trạng thái buổi họp"
          style={{ width: 230 }}
          value={statusFilter}
          onChange={setStatusFilter}
          options={Object.entries(DEPT_MEETING_STATUS_LABELS).map(([value, label]) => ({
            value,
            label,
          }))}
        />

        {permissions.canManageMeetings && (
          <Button
            type="primary"
            icon={<CalendarPlus size={15} />}
            onClick={() => {
              setActionError(null);
              createForm.resetFields();
              createForm.setFieldsValue({
                scheduledAt: '2026-10-15T14:00',
                location: 'Phòng họp chuyên môn 1',
                title: '',
                agenda: '',
                secretaryId: members.find((m) => m.roleInDept === 'DEPUTY')?.userId ?? members[0]?.userId,
              });
              setCreateOpen(true);
            }}
          >
            Lên lịch họp tổ mới
          </Button>
        )}
      </div>

      {actionError && (
        <Alert
          type="error"
          showIcon
          closable
          onClose={() => setActionError(null)}
          message={actionError}
        />
      )}

      {meetingsQuery.error && (
        <Alert
          type="error"
          showIcon
          message="Không thể tải lịch họp chuyên môn"
          description={
            meetingsQuery.error instanceof Error
              ? meetingsQuery.error.message
              : 'Lỗi truy cập danh sách buổi họp'
          }
          action={
            <Button size="small" onClick={() => void meetingsQuery.refetch()}>
              Thử lại
            </Button>
          }
        />
      )}

      <Card style={{ borderRadius: 8, border: '1px solid #D9E1EA' }} styles={{ body: { padding: 12 } }}>
        {(meetingsQuery.data?.length ?? 0) === 0 && !meetingsQuery.isLoading ? (
          <Empty description="Chưa có lịch sinh hoạt chuyên môn nào." />
        ) : (
          <Table<DeptMeetingItem>
            rowKey="id"
            size="small"
            loading={meetingsQuery.isLoading}
            pagination={{ pageSize: 10, showSizeChanger: false }}
            scroll={{ x: 880 }}
            dataSource={meetingsQuery.data ?? []}
            columns={[
              {
                title: 'Thời gian & Địa điểm',
                key: 'time',
                width: 195,
                render: (_, r) => (
                  <div>
                    <strong>{formatDeptDateTime(r.scheduledAt)}</strong>
                    <div style={{ fontSize: 12, color: '#64748B' }}>{r.location || '—'}</div>
                  </div>
                ),
              },
              {
                title: 'Chủ đề & Nội dung sinh hoạt',
                key: 'title',
                render: (_, r) => (
                  <div>
                    <strong>{r.title}</strong>
                    {r.agenda && (
                      <div style={{ fontSize: 12, color: '#64748B' }}>{r.agenda}</div>
                    )}
                    {r.minutesFileId && (
                      <a
                        href={`/api/v1/files/${r.minutesFileId}`}
                        target="_blank"
                        rel="noreferrer"
                        style={{ fontSize: 12 }}
                      >
                        <FileText size={13} style={{ verticalAlign: 'middle' }} /> Tệp biên bản
                      </a>
                    )}
                  </div>
                ),
              },
              {
                title: 'Thư ký',
                dataIndex: 'secretaryName',
                width: 150,
                render: (v: string | null) => v || '—',
              },
              {
                title: 'Chuyên cần dự họp',
                key: 'attendance',
                width: 140,
                align: 'center',
                render: (_, r) =>
                  r.status === 'SCHEDULED' && (r.presentCount ?? 0) === 0 ? (
                    <Tag>Chưa điểm danh</Tag>
                  ) : (
                    <Tag color="blue">
                      {r.presentCount ?? 0} / {r.totalAttendees ?? members.length} có mặt
                    </Tag>
                  ),
              },
              {
                title: 'Trạng thái',
                dataIndex: 'status',
                width: 165,
                render: (st: DeptMeetingStatusCode) => (
                  <Tag color={DEPT_MEETING_STATUS_COLORS[st] ?? 'default'}>
                    {DEPT_MEETING_STATUS_LABELS[st] ?? st}
                  </Tag>
                ),
              },
              {
                title: 'Thao tác',
                key: 'actions',
                width: 150,
                render: (_, r) => (
                  <Button
                    size="small"
                    type="primary"
                    ghost
                    icon={<ClipboardCheck size={13} />}
                    onClick={() => void openMeetingDetail(r)}
                  >
                    {permissions.canManageMeetings || r.secretaryId === user?.id
                      ? 'Biên bản & Điểm danh'
                      : 'Xem biên bản'}
                  </Button>
                ),
              },
            ]}
          />
        )}
      </Card>

      {/* Modal Tạo lịch họp mới */}
      <Modal
        open={createOpen}
        title="Lên lịch sinh hoạt Tổ chuyên môn"
        onCancel={() => {
          if (!createMeetingMutation.isPending) setCreateOpen(false);
        }}
        onOk={() => createForm.submit()}
        confirmLoading={createMeetingMutation.isPending}
        okText="Tạo lịch họp"
        cancelText="Hủy"
        destroyOnHidden
      >
        <Form
          form={createForm}
          layout="vertical"
          onFinish={(values) => createMeetingMutation.mutate(values)}
        >
          <Form.Item
            name="title"
            label="Chủ đề buổi họp chuyên môn"
            rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập chủ đề buổi họp' }]}
          >
            <Input maxLength={220} placeholder="Ví dụ: Sinh hoạt chuyên môn định kỳ tháng 11/2026" />
          </Form.Item>
          <Space wrap style={{ width: '100%' }}>
            <Form.Item
              name="scheduledAt"
              label="Thời gian bắt đầu (giờ VN)"
              rules={[{ required: true, message: 'Chọn thời gian họp' }]}
            >
              <Input type="datetime-local" />
            </Form.Item>
            <Form.Item name="location" label="Địa điểm">
              <Input maxLength={150} placeholder="Phòng họp tổ CM" />
            </Form.Item>
          </Space>
          <Form.Item name="secretaryId" label="Phân công Thư ký ghi biên bản">
            <Select
              allowClear
              placeholder="Chọn thành viên làm thư ký"
              options={members.map((m) => ({
                value: m.userId,
                label: `${m.fullName} (${DEPT_MEMBER_ROLE_LABELS[m.roleInDept] ?? m.roleInDept})`,
              }))}
            />
          </Form.Item>
          <Form.Item
            name="agenda"
            label="Nội dung dự kiến (Agenda)"
            rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập nội dung dự kiến buổi họp' }]}
          >
            <Input.TextArea rows={3} maxLength={2000} />
          </Form.Item>
        </Form>
      </Modal>

      {/* Modal Chi tiết Biên bản & Điểm danh */}
      <Modal
        open={!!activeMeeting}
        title={
          activeMeeting
            ? `Biên bản & Điểm danh dự họp — ${activeMeeting.title}`
            : 'Biên bản buổi họp'
        }
        width={820}
        onCancel={() => {
          if (!updateMeetingMutation.isPending && !uploadMinutesMutation.isPending) {
            setActiveMeeting(null);
          }
        }}
        footer={
          canEditActiveMeeting
            ? [
                <Button key="cancel" onClick={() => setActiveMeeting(null)}>
                  Đóng
                </Button>,
                <Button
                  key="save"
                  type="primary"
                  loading={updateMeetingMutation.isPending}
                  onClick={() => detailForm.submit()}
                >
                  Lưu biên bản &amp; điểm danh
                </Button>,
              ]
            : [
                <Button key="close" type="primary" onClick={() => setActiveMeeting(null)}>
                  Đóng
                </Button>,
              ]
        }
        destroyOnHidden
      >
        <Form
          form={detailForm}
          layout="vertical"
          disabled={!canEditActiveMeeting}
          onFinish={(values) => updateMeetingMutation.mutate(values)}
        >
          <Space wrap style={{ width: '100%' }}>
            <Form.Item
              name="title"
              label="Chủ đề buổi họp"
              rules={[{ required: true, whitespace: true }]}
              style={{ minWidth: 280, flex: 1 }}
            >
              <Input maxLength={220} />
            </Form.Item>
            <Form.Item name="scheduledAt" label="Thời gian" rules={[{ required: true }]}>
              <Input type="datetime-local" />
            </Form.Item>
            <Form.Item name="status" label="Trạng thái" rules={[{ required: true }]} style={{ width: 190 }}>
              <Select
                aria-label="Trạng thái buổi họp"
                options={Object.entries(DEPT_MEETING_STATUS_LABELS).map(([value, label]) => ({
                  value,
                  label,
                }))}
              />
            </Form.Item>
          </Space>

          <Space wrap style={{ width: '100%' }}>
            <Form.Item name="location" label="Địa điểm" style={{ width: 240 }}>
              <Input maxLength={150} />
            </Form.Item>
            <Form.Item name="secretaryId" label="Thư ký ghi biên bản" style={{ width: 260 }}>
              <Select
                allowClear
                options={members.map((m) => ({
                  value: m.userId,
                  label: m.fullName,
                }))}
              />
            </Form.Item>
            <Form.Item label="Tệp biên bản ký tên (PDF / Ảnh)">
              <Input
                type="file"
                accept="application/pdf,image/png,image/jpeg"
                disabled={!canEditActiveMeeting || uploadMinutesMutation.isPending}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) uploadMinutesMutation.mutate(file);
                  e.target.value = '';
                }}
              />
              {minutesFileName && <Tag color="green">{minutesFileName}</Tag>}
            </Form.Item>
          </Space>

          <Form.Item name="minutesFileId" hidden>
            <Input />
          </Form.Item>

          <Form.Item name="agenda" label="Nội dung chương trình họp">
            <Input.TextArea rows={2} maxLength={2000} />
          </Form.Item>

          <Form.Item name="minutes" label="Nội dung biên bản kết luận chuyên môn">
            <Input.TextArea
              aria-label="Nội dung biên bản họp"
              rows={4}
              maxLength={8000}
              placeholder="Ghi nhận ý kiến thảo luận, kết luận của Tổ trưởng về phân phối chương trình, ma trận đề, thao giảng..."
            />
          </Form.Item>
        </Form>

        <Typography.Title level={5} style={{ marginTop: 8, marginBottom: 8, color: '#173B5B' }}>
          Điểm danh thành viên tham dự ({attendeeRows.filter((a) => a.attendance === 'PRESENT').length}/
          {attendeeRows.length} có mặt)
        </Typography.Title>
        <Table<DeptMeetingAttendee>
          rowKey="userId"
          size="small"
          bordered
          pagination={false}
          scroll={{ x: 540 }}
          dataSource={attendeeRows}
          columns={[
            { title: 'Giáo viên / Thành viên', dataIndex: 'fullName', width: 200 },
            {
              title: 'Vai trò',
              dataIndex: 'roleInDept',
              width: 140,
              render: (r: string) =>
                DEPT_MEMBER_ROLE_LABELS[r as keyof typeof DEPT_MEMBER_ROLE_LABELS] ?? r,
            },
            {
              title: 'Trạng thái dự họp',
              key: 'attendance',
              width: 170,
              render: (_, row, idx) => (
                <Select<DeptAttendanceStatusCode>
                  size="small"
                  style={{ width: 150 }}
                  disabled={!canEditActiveMeeting}
                  value={row.attendance}
                  onChange={(nextVal) =>
                    setAttendeeRows((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, attendance: nextVal } : item))
                    )
                  }
                  options={(
                    Object.entries(DEPT_ATTENDANCE_LABELS) as Array<
                      [DeptAttendanceStatusCode, string]
                    >
                  ).map(([value, label]) => ({ value, label }))}
                />
              ),
            },
            {
              title: 'Ghi chú (lý do vắng / công tác)',
              key: 'note',
              render: (_, row, idx) => (
                <Input
                  size="small"
                  disabled={!canEditActiveMeeting}
                  value={row.note ?? ''}
                  placeholder="Ghi chú..."
                  onChange={(e) =>
                    setAttendeeRows((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, note: e.target.value } : item))
                    )
                  }
                />
              ),
            },
          ]}
        />
      </Modal>
    </Space>
  );
};
