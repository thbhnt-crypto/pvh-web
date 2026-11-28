import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Col,
  Form,
  Input,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Statistic,
  Table,
  Tabs,
  Tag,
  Typography,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { CalendarDays, CheckCircle2, FileText, Plus, Search, Trash2 } from 'lucide-react';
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
  isStaffOrTeacher,
  safeLabel,
  sanitizeOpsError,
} from '@/features/van-hanh/opsHelpers';
import { correspondenceApi } from './api';
import type {
  CorrespondenceDocDto,
  CreateCorrespondenceRequest,
  UpsertWorkCalendarRequest,
  WorkCalendarEventDto,
} from './types';

const EMPTY_DOCS: CorrespondenceDocDto[] = [];
const EMPTY_EVENTS: WorkCalendarEventDto[] = [];

const STATUS_FALLBACK: Record<string, string> = {
  NEW: 'Mới tiếp nhận',
  IN_PROGRESS: 'Đang xử lý',
  COMPLETED: 'Đã hoàn thành',
};

const DIR_FALLBACK: Record<string, string> = {
  DEN: 'Công văn đến',
  DI: 'Công văn đi',
};

const SCOPE_FALLBACK: Record<string, string> = {
  BGH: 'Ban Giám hiệu',
  WHOLE_SCHOOL: 'Toàn trường',
  DEPARTMENT: 'Tổ chuyên môn',
};

export const CorrespondencePage: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [direction, setDirection] = useState<string>('');
  const [status, setStatus] = useState<string>('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [searchQ, setSearchQ] = useState('');
  const [calendarScope, setCalendarScope] = useState<string>('');
  const [docModalOpen, setDocModalOpen] = useState(false);
  const [calModalOpen, setCalModalOpen] = useState(false);
  const [completeTarget, setCompleteTarget] = useState<CorrespondenceDocDto | null>(null);
  const [resolutionNote, setResolutionNote] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const [docForm] = Form.useForm<CreateCorrespondenceRequest>();
  const [calForm] = Form.useForm<UpsertWorkCalendarRequest>();

  const canView = isStaffOrTeacher(user);
  const canManageDocs = hasAnyRole(user, [...PRINCIPAL_ROLE_IDS, 'van_phong']);
  const canManageCalendar = hasAnyRole(user, [...PRINCIPAL_ROLE_IDS, 'van_phong', 'giao_vu']);

  const docsQuery = useQuery({
    queryKey: ['correspondence', 'docs', direction, status, overdueOnly, searchQ],
    queryFn: () =>
      correspondenceApi.listDocuments({
        direction: direction || undefined,
        status: status || undefined,
        overdueOnly: overdueOnly || undefined,
        q: searchQ.trim() || undefined,
        page: 1,
        size: 50,
      }),
    enabled: canView,
    retry: false,
  });

  const calendarQuery = useQuery({
    queryKey: ['correspondence', 'calendar', calendarScope],
    queryFn: () =>
      correspondenceApi.listCalendar({
        scope: calendarScope || undefined,
        page: 1,
        size: 50,
      }),
    enabled: canView,
    retry: false,
  });

  const createDocMutation = useMutation({
    mutationFn: (vals: CreateCorrespondenceRequest) => correspondenceApi.createDocument(vals),
    onSuccess: () => {
      setActionError(null);
      setDocModalOpen(false);
      docForm.resetFields();
      void message.success('Đã vào sổ công văn thành công.');
      void queryClient.invalidateQueries({ queryKey: ['correspondence', 'docs'] });
    },
    onError: (err) => setActionError(sanitizeOpsError(err, 'Không thể tạo công văn mới.')),
  });

  const completeDocMutation = useMutation({
    mutationFn: () => {
      if (!completeTarget) throw new Error('Chưa chọn công văn.');
      return correspondenceApi.completeDocument(completeTarget.id, {
        resolutionNote: resolutionNote.trim() || 'Đã hoàn thành xử lý theo yêu cầu.',
        version: completeTarget.version,
      });
    },
    onSuccess: () => {
      setActionError(null);
      setCompleteTarget(null);
      setResolutionNote('');
      void message.success('Đã đánh dấu hoàn thành xử lý công văn.');
      void queryClient.invalidateQueries({ queryKey: ['correspondence', 'docs'] });
    },
    onError: (err) => setActionError(sanitizeOpsError(err, 'Không thể cập nhật hoàn thành công văn.')),
  });

  const createCalMutation = useMutation({
    mutationFn: (vals: UpsertWorkCalendarRequest) => correspondenceApi.createCalendarEvent(vals),
    onSuccess: () => {
      setActionError(null);
      setCalModalOpen(false);
      calForm.resetFields();
      void message.success('Đã thêm sự kiện vào Lịch công tác tuần.');
      void queryClient.invalidateQueries({ queryKey: ['correspondence', 'calendar'] });
    },
    onError: (err) => setActionError(sanitizeOpsError(err, 'Không thể thêm lịch công tác.')),
  });

  const deleteCalMutation = useMutation({
    mutationFn: (ev: WorkCalendarEventDto) =>
      correspondenceApi.deleteCalendarEvent(ev.id, ev.version),
    onSuccess: () => {
      setActionError(null);
      void message.success('Đã xóa sự kiện lịch công tác.');
      void queryClient.invalidateQueries({ queryKey: ['correspondence', 'calendar'] });
    },
    onError: (err) => setActionError(sanitizeOpsError(err, 'Không thể xóa sự kiện lịch công tác.')),
  });

  if (!canView) {
    return (
      <div data-testid="correspondence-access-denied">
        <UnifiedAccessResult
          status="403"
          title="403 — Không có quyền truy cập"
          subTitle="Phân hệ Văn thư & Lịch công tác tuần chỉ dành cho Cán bộ, Giáo viên và Ban Giám hiệu nhà trường."
        />
      </div>
    );
  }

  const docs = docsQuery.data?.items ?? EMPTY_DOCS;
  const docSummary = docsQuery.data?.summary;
  const events = calendarQuery.data?.items ?? EMPTY_EVENTS;
  const calSummary = calendarQuery.data?.summary;

  const docColumns: ColumnsType<CorrespondenceDocDto> = [
    {
      title: 'Số sổ & Ký hiệu',
      key: 'code',
      width: 175,
      render: (_, r) => (
        <div>
          <Tag color={r.direction === 'DEN' ? 'blue' : 'purple'} style={{ marginBottom: 4 }}>
            {safeLabel(r.directionLabel, DIR_FALLBACK, r.direction)}
          </Tag>
          <div style={{ fontWeight: 700, color: '#173B5B' }}>{r.registerNo}</div>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {r.documentCode}
          </Typography.Text>
        </div>
      ),
    },
    {
      title: 'Cơ quan ban hành / Trích yếu',
      key: 'summary',
      width: 320,
      render: (_, r) => (
        <div>
          <div style={{ fontWeight: 600 }}>{r.summary}</div>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {r.agency} · Ngày VB: {formatDateVi(r.documentDate)}
            {r.attachmentName ? ` · Tệp: ${r.attachmentName}` : ''}
          </Typography.Text>
        </div>
      ),
    },
    {
      title: 'Xử lý & Hạn',
      key: 'assignee',
      width: 175,
      render: (_, r) => (
        <div>
          <div>{r.assigneeName || 'Chưa phân công'}</div>
          <Typography.Text type={r.overdue ? 'danger' : 'secondary'} style={{ fontSize: 12 }}>
            Hạn: {formatDateVi(r.dueDate)}
            {r.overdue ? ' (Quá hạn)' : ''}
          </Typography.Text>
        </div>
      ),
    },
    {
      title: 'Trạng thái',
      key: 'status',
      width: 145,
      render: (_, r) => (
        <Space direction="vertical" size={4}>
          <Tag
            color={
              r.status === 'COMPLETED' ? 'success' : r.overdue ? 'error' : 'processing'
            }
          >
            {safeLabel(r.statusLabel, STATUS_FALLBACK, r.status)}
          </Tag>
          {r.overdue && <Tag color="red">Cảnh báo quá hạn</Tag>}
        </Space>
      ),
    },
    {
      title: 'Thao tác',
      key: 'action',
      width: 125,
      align: 'center',
      render: (_, r) => {
        const canComplete =
          r.status !== 'COMPLETED' && (canManageDocs || r.assigneeId === user?.id);
        return canComplete ? (
          <Button
            size="small"
            type="primary"
            icon={<CheckCircle2 size={13} />}
            onClick={() => {
              setCompleteTarget(r);
              setResolutionNote('');
            }}
          >
            Hoàn thành
          </Button>
        ) : (
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {r.completedAt ? formatDateVi(r.completedAt) : '—'}
          </Typography.Text>
        );
      },
    },
  ];

  const calColumns: ColumnsType<WorkCalendarEventDto> = [
    {
      title: 'Ngày & Giờ',
      key: 'time',
      width: 155,
      render: (_, ev) => (
        <div>
          <strong>{formatDateVi(ev.eventDate)}</strong>
          <div style={{ fontSize: 12, color: '#64748B' }}>
            {formatTimeVi(ev.startTime)} – {formatTimeVi(ev.endTime)}
          </div>
        </div>
      ),
    },
    {
      title: 'Nội dung công tác',
      key: 'title',
      width: 280,
      render: (_, ev) => (
        <div>
          <div style={{ fontWeight: 600, color: '#173B5B' }}>{ev.title}</div>
          {ev.notes && (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {ev.notes}
            </Typography.Text>
          )}
        </div>
      ),
    },
    { title: 'Địa điểm', dataIndex: 'location', key: 'location', width: 155, render: (v: string | null) => v || '—' },
    {
      title: 'Thành phần & Phạm vi',
      key: 'scope',
      width: 210,
      render: (_, ev) => (
        <div>
          <Tag color={ev.scope === 'BGH' ? 'volcano' : 'blue'}>
            {safeLabel(ev.scopeLabel, SCOPE_FALLBACK, ev.scope)}
          </Tag>
          <div style={{ fontSize: 12, color: '#475569' }}>
            {ev.participants || ev.leadName || '—'}
          </div>
        </div>
      ),
    },
    ...(canManageCalendar
      ? [
          {
            title: 'Thao tác',
            key: 'action',
            width: 80,
            align: 'center' as const,
            render: (_: unknown, ev: WorkCalendarEventDto) => (
              <Popconfirm
                title="Xóa sự kiện lịch công tác này?"
                okText="Xóa"
                cancelText="Hủy"
                onConfirm={() => deleteCalMutation.mutate(ev)}
              >
                <Button size="small" danger icon={<Trash2 size={13} />} aria-label={`Xóa lịch ${ev.id}`} />
              </Popconfirm>
            ),
          },
        ]
      : []),
  ];

  const firstError = docsQuery.error ?? calendarQuery.error;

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
            <FileText size={24} />
            Văn thư (Công văn đi/đến) & Lịch công tác tuần
          </Typography.Title>
          <Typography.Text type="secondary">
            Tham chiếu Nghị định 30/2020/NĐ-CP (bản gọn nội bộ lưu tên tệp đính kèm, theo dõi hạn xử lý & lịch tuần BGH/toàn trường).
          </Typography.Text>
        </div>

        <Space wrap>
          {canManageDocs && (
            <Button
              type="primary"
              icon={<Plus size={15} />}
              onClick={() => {
                docForm.setFieldsValue({
                  direction: 'DEN',
                  documentDate: new Date().toISOString().slice(0, 10),
                });
                setDocModalOpen(true);
              }}
            >
              Vào sổ công văn
            </Button>
          )}
          {canManageCalendar && (
            <Button
              icon={<CalendarDays size={15} />}
              onClick={() => {
                calForm.setFieldsValue({
                  eventDate: new Date().toISOString().slice(0, 10),
                  scope: 'WHOLE_SCHOOL',
                });
                setCalModalOpen(true);
              }}
            >
              Thêm lịch công tác
            </Button>
          )}
        </Space>
      </div>

      {firstError && (
        <UnifiedErrorAlert
          title="Không thể tải dữ liệu Văn thư & Lịch công tác"
          error={firstError}
          onRetry={() => {
            void docsQuery.refetch();
            void calendarQuery.refetch();
          }}
        />
      )}

      {actionError && (
        <Alert type="error" showIcon closable onClose={() => setActionError(null)} message={actionError} />
      )}

      <Row gutter={[12, 12]}>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic title="Tổng công văn trong sổ" value={docSummary?.total ?? 0} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic
              title="Công văn đến / đi"
              value={`${docSummary?.incomingCount ?? 0} / ${docSummary?.outgoingCount ?? 0}`}
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic
              title="Công văn quá hạn xử lý"
              value={docSummary?.overdueCount ?? 0}
              valueStyle={{ color: (docSummary?.overdueCount ?? 0) > 0 ? '#DC2626' : '#15803D' }}
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic title="Sự kiện lịch công tác" value={calSummary?.totalEvents ?? 0} />
          </Card>
        </Col>
      </Row>

      <Tabs
        items={[
          {
            key: 'docs',
            label: `Sổ công văn đi / đến (${docSummary?.total ?? docs.length})`,
            children: (
              <Card size="small">
                <Space wrap style={{ marginBottom: 12, width: '100%' }}>
                  <Input
                    aria-label="Tìm công văn"
                    placeholder="Tìm số sổ, ký hiệu, cơ quan, trích yếu..."
                    prefix={<Search size={14} />}
                    allowClear
                    style={{ width: 280, maxWidth: '100%' }}
                    value={searchQ}
                    onChange={(e) => setSearchQ(e.target.value)}
                  />
                  <Select
                    aria-label="Lọc chiều công văn"
                    style={{ width: 155 }}
                    value={direction}
                    onChange={setDirection}
                    options={[
                      { value: '', label: 'Tất cả đi / đến' },
                      { value: 'DEN', label: 'Công văn đến' },
                      { value: 'DI', label: 'Công văn đi' },
                    ]}
                  />
                  <Select
                    aria-label="Lọc trạng thái công văn"
                    style={{ width: 165 }}
                    value={status}
                    onChange={setStatus}
                    options={[
                      { value: '', label: 'Tất cả trạng thái' },
                      { value: 'NEW', label: 'Mới tiếp nhận' },
                      { value: 'IN_PROGRESS', label: 'Đang xử lý' },
                      { value: 'COMPLETED', label: 'Đã hoàn thành' },
                    ]}
                  />
                  <Checkbox checked={overdueOnly} onChange={(e) => setOverdueOnly(e.target.checked)}>
                    Chỉ hiện quá hạn
                  </Checkbox>
                </Space>

                <Table<CorrespondenceDocDto>
                  rowKey="id"
                  size="small"
                  bordered
                  loading={docsQuery.isLoading}
                  pagination={{ pageSize: 12, showSizeChanger: false }}
                  scroll={{ x: 960 }}
                  columns={docColumns}
                  dataSource={docs}
                  locale={{ emptyText: 'Không có công văn phù hợp bộ lọc.' }}
                />
              </Card>
            ),
          },
          {
            key: 'calendar',
            label: `Lịch công tác tuần (${calSummary?.totalEvents ?? events.length})`,
            children: (
              <Card
                size="small"
                extra={
                  <Select
                    aria-label="Lọc phạm vi lịch công tác"
                    style={{ width: 180 }}
                    value={calendarScope}
                    onChange={setCalendarScope}
                    options={[
                      { value: '', label: 'Tất cả phạm vi' },
                      { value: 'BGH', label: 'Ban Giám hiệu' },
                      { value: 'WHOLE_SCHOOL', label: 'Toàn trường' },
                      { value: 'DEPARTMENT', label: 'Tổ chuyên môn' },
                    ]}
                  />
                }
              >
                <Table<WorkCalendarEventDto>
                  rowKey="id"
                  size="small"
                  bordered
                  loading={calendarQuery.isLoading}
                  pagination={{ pageSize: 12, showSizeChanger: false }}
                  scroll={{ x: 860 }}
                  columns={calColumns}
                  dataSource={events}
                  locale={{ emptyText: 'Chưa có sự kiện lịch công tác phù hợp.' }}
                />
              </Card>
            ),
          },
        ]}
      />

      <Modal
        open={docModalOpen}
        title="Vào sổ công văn mới"
        okText="Lưu công văn"
        cancelText="Hủy"
        confirmLoading={createDocMutation.isPending}
        onCancel={() => setDocModalOpen(false)}
        onOk={() => void docForm.submit()}
        destroyOnHidden
      >
        <Form<CreateCorrespondenceRequest>
          form={docForm}
          layout="vertical"
          onFinish={(vals) => createDocMutation.mutate(vals)}
        >
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="direction" label="Loại sổ" rules={[{ required: true }]}>
                <Select
                  options={[
                    { value: 'DEN', label: 'Công văn đến' },
                    { value: 'DI', label: 'Công văn đi' },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="documentDate" label="Ngày văn bản" rules={[{ required: true }]}>
                <Input type="date" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="documentCode" label="Số / Ký hiệu văn bản" rules={[{ required: true }]}>
                <Input placeholder="VD: 125/SGDĐT-GDTrH" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="dueDate" label="Hạn xử lý">
                <Input type="date" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="agency" label="Cơ quan ban hành / nơi nhận" rules={[{ required: true }]}>
            <Input placeholder="Sở GD&ĐT TP.HCM" />
          </Form.Item>
          <Form.Item name="summary" label="Trích yếu nội dung" rules={[{ required: true }]}>
            <Input.TextArea rows={2} maxLength={500} />
          </Form.Item>
          <Form.Item name="attachmentName" label="Tên tệp đính kèm (bản gọn)">
            <Input placeholder="VD: cong-van-125.pdf" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={Boolean(completeTarget)}
        title={`Xác nhận hoàn thành công văn ${completeTarget?.registerNo ?? ''}`}
        okText="Xác nhận hoàn thành"
        cancelText="Hủy"
        confirmLoading={completeDocMutation.isPending}
        onCancel={() => setCompleteTarget(null)}
        onOk={() => completeDocMutation.mutate()}
        destroyOnHidden
      >
        <Typography.Paragraph>{completeTarget?.summary}</Typography.Paragraph>
        <Input.TextArea
          rows={3}
          placeholder="Nhập kết quả xử lý văn bản..."
          value={resolutionNote}
          onChange={(e) => setResolutionNote(e.target.value)}
        />
      </Modal>

      <Modal
        open={calModalOpen}
        title="Thêm sự kiện Lịch công tác tuần"
        okText="Lưu sự kiện"
        cancelText="Hủy"
        confirmLoading={createCalMutation.isPending}
        onCancel={() => setCalModalOpen(false)}
        onOk={() => void calForm.submit()}
        destroyOnHidden
      >
        <Form<UpsertWorkCalendarRequest>
          form={calForm}
          layout="vertical"
          onFinish={(vals) => createCalMutation.mutate(vals)}
        >
          <Form.Item name="title" label="Nội dung công tác" rules={[{ required: true }]}>
            <Input placeholder="VD: Giao ban Ban Giám hiệu đầu tuần" />
          </Form.Item>
          <Row gutter={12}>
            <Col span={8}>
              <Form.Item name="eventDate" label="Ngày" rules={[{ required: true }]}>
                <Input type="date" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="startTime" label="Giờ bắt đầu">
                <Input type="time" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="endTime" label="Giờ kết thúc">
                <Input type="time" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="scope" label="Phạm vi" rules={[{ required: true }]}>
                <Select
                  options={[
                    { value: 'BGH', label: 'Ban Giám hiệu' },
                    { value: 'WHOLE_SCHOOL', label: 'Toàn trường' },
                    { value: 'DEPARTMENT', label: 'Tổ chuyên môn' },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="location" label="Địa điểm">
                <Input placeholder="Phòng họp Hội đồng" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="participants" label="Thành phần tham dự">
            <Input placeholder="BGH, Tổ trưởng chuyên môn..." />
          </Form.Item>
        </Form>
      </Modal>
    </Space>
  );
};
