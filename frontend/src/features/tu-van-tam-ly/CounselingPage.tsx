import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Col,
  Descriptions,
  Form,
  Input,
  Modal,
  Popconfirm,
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
import { CalendarPlus, HeartHandshake, Lock, ShieldAlert, XCircle } from 'lucide-react';
import { academicApi } from '@/api/academic';
import {
  UnifiedAccessResult,
  UnifiedErrorAlert,
} from '@/components/common/UnifiedErrorState';
import { useAuth } from '@/context/useAuth';
import {
  OPS_PAGE_STYLE,
  formatDateTimeVi,
  hasAnyRole,
  hasGlobalRole,
  safeLabel,
  sanitizeOpsError,
} from '@/features/van-hanh/opsHelpers';
import { counselingApi } from './api';
import type { CounselingAppointmentDto, CounselorDto } from './types';

const EMPTY_APPOINTMENTS: CounselingAppointmentDto[] = [];
const EMPTY_COUNSELORS: CounselorDto[] = [];

const STATUS_LABELS: Record<string, string> = {
  BOOKED: 'Đã đặt lịch',
  COMPLETED: 'Đã tư vấn',
  CANCELLED: 'Đã hủy',
};

interface BookFormValues {
  counselorId: number;
  studentId?: number;
  date: string;
  startTime: string;
  endTime: string;
  location: string;
}

export const CounselingPage: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [bookOpen, setBookOpen] = useState(false);
  const [viewRecordTarget, setViewRecordTarget] = useState<CounselingAppointmentDto | null>(null);
  const [editRecordTarget, setEditRecordTarget] = useState<CounselingAppointmentDto | null>(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [followUpDraft, setFollowUpDraft] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [form] = Form.useForm<BookFormValues>();

  const isHeadPrincipal = hasGlobalRole(user, ['hieu_truong']);
  const isCounselor = hasGlobalRole(user, ['tu_van_tam_ly']);
  const isHomeroom = hasAnyRole(user, ['gv_chunhiem']);
  const isStudent = hasAnyRole(user, ['student']);
  const canView = isHeadPrincipal || isCounselor || isHomeroom || isStudent;
  const canBook = isHeadPrincipal || isHomeroom || isStudent;

  const yearsQuery = useQuery({
    queryKey: ['academic', 'years', 'counseling'],
    queryFn: () => academicApi.years(),
    enabled: canView,
    retry: false,
  });

  const currentYear = useMemo(() => {
    const list = yearsQuery.data ?? [];
    return list.find((y) => y.isCurrent) ?? list[0];
  }, [yearsQuery.data]);

  const listQuery = useQuery({
    queryKey: ['counseling', 'appointments', currentYear?.id, statusFilter],
    queryFn: () =>
      counselingApi.listAppointments({
        yearId: currentYear?.id,
        status: statusFilter || undefined,
        page: 1,
        size: 50,
      }),
    enabled: canView,
    retry: false,
  });

  const counselorsQuery = useQuery({
    queryKey: ['counseling', 'counselors'],
    queryFn: () => counselingApi.listCounselors(),
    enabled: canView,
    retry: false,
  });

  const recordQuery = useQuery({
    queryKey: ['counseling', 'record', viewRecordTarget?.id],
    queryFn: () => counselingApi.getRecord(viewRecordTarget!.id),
    enabled: Boolean(viewRecordTarget),
    retry: false,
  });

  const bookMutation = useMutation({
    mutationFn: (vals: BookFormValues) => {
      const studentId = isStudent && !isHomeroom && !isHeadPrincipal ? user!.id : Number(vals.studentId);
      return counselingApi.bookAppointment({
        yearId: currentYear!.id,
        studentId,
        counselorId: vals.counselorId,
        startsAt: `${vals.date}T${vals.startTime}:00+07:00`,
        endsAt: `${vals.date}T${vals.endTime}:00+07:00`,
        location: vals.location.trim(),
      });
    },
    onSuccess: () => {
      setActionError(null);
      setBookOpen(false);
      form.resetFields();
      void message.success('Đã đặt lịch hẹn tư vấn tâm lý (không lưu nội dung nhạy cảm ở bước đặt lịch).');
      void queryClient.invalidateQueries({ queryKey: ['counseling', 'appointments'] });
    },
    onError: (err) => setActionError(sanitizeOpsError(err, 'Không thể đặt lịch tư vấn tâm lý.')),
  });

  const saveRecordMutation = useMutation({
    mutationFn: () => {
      if (!editRecordTarget) throw new Error('Chưa chọn buổi tư vấn.');
      return counselingApi.saveRecord(editRecordTarget.id, {
        version: editRecordTarget.version,
        notes: notesDraft.trim(),
        followUp: followUpDraft.trim() || undefined,
      });
    },
    onSuccess: () => {
      setActionError(null);
      setEditRecordTarget(null);
      setNotesDraft('');
      setFollowUpDraft('');
      void message.success('Đã lưu hồ sơ buổi tư vấn bảo mật & chuyển trạng thái Đã tư vấn.');
      void queryClient.invalidateQueries({ queryKey: ['counseling'] });
    },
    onError: (err) => setActionError(sanitizeOpsError(err, 'Không thể lưu hồ sơ tư vấn.')),
  });

  const cancelMutation = useMutation({
    mutationFn: (appt: CounselingAppointmentDto) =>
      counselingApi.cancelAppointment(appt.id, appt.version),
    onSuccess: () => {
      setActionError(null);
      void message.success('Đã hủy lịch hẹn tư vấn.');
      void queryClient.invalidateQueries({ queryKey: ['counseling', 'appointments'] });
    },
    onError: (err) => setActionError(sanitizeOpsError(err, 'Không thể hủy lịch hẹn.')),
  });

  if (!canView) {
    return (
      <div data-testid="counseling-access-denied">
        <UnifiedAccessResult
          status="403"
          title="403 — Khu vực bảo mật Tư vấn tâm lý"
          subTitle="Phân hệ Tư vấn tâm lý học đường (TT18/2025) giới hạn nghiêm ngặt cho Cán bộ tư vấn được phân công, Hiệu trưởng, GVCN (chỉ xem lịch tối thiểu của lớp) và Học sinh (lịch cá nhân)."
        />
      </div>
    );
  }

  const appointments = listQuery.data?.items ?? EMPTY_APPOINTMENTS;
  const summary = listQuery.data?.summary;
  const counselors = counselorsQuery.data ?? EMPTY_COUNSELORS;

  const canAccessRecord = (row: CounselingAppointmentDto) =>
    isHeadPrincipal || (isCounselor && user?.id === row.counselorId);

  const columns: ColumnsType<CounselingAppointmentDto> = [
    {
      title: 'Thời gian hẹn',
      key: 'time',
      width: 215,
      render: (_, r) => (
        <div>
          <div style={{ fontWeight: 700, color: '#173B5B' }}>{formatDateTimeVi(r.startsAt)}</div>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            Kết thúc: {formatDateTimeVi(r.endsAt)} · {r.location}
          </Typography.Text>
        </div>
      ),
    },
    {
      title: 'Học sinh & Lớp',
      key: 'student',
      width: 195,
      render: (_, r) => (
        <div>
          <strong>{r.studentName}</strong>
          <div>
            <Tag color="geekblue" style={{ marginTop: 2 }}>
              Lớp {r.className}
            </Tag>
          </div>
        </div>
      ),
    },
    { title: 'Cán bộ tư vấn', dataIndex: 'counselorName', key: 'counselor', width: 185 },
    {
      title: 'Trạng thái',
      key: 'status',
      width: 135,
      render: (_, r) => (
        <Tag
          color={
            r.status === 'COMPLETED'
              ? 'success'
              : r.status === 'CANCELLED'
                ? 'default'
                : 'processing'
          }
        >
          {safeLabel(r.statusLabel, STATUS_LABELS, r.status)}
        </Tag>
      ),
    },
    {
      title: 'Hồ sơ bảo mật & Thao tác',
      key: 'action',
      width: 245,
      align: 'center',
      render: (_, r) => {
        const allowRecord = canAccessRecord(r);
        return (
          <Space size={6} wrap>
            {allowRecord && r.status === 'COMPLETED' && (
              <Button
                size="small"
                type="primary"
                icon={<Lock size={13} />}
                aria-label={`Xem hồ sơ bảo mật buổi ${r.id}`}
                onClick={() => setViewRecordTarget(r)}
              >
                Xem hồ sơ (Audit)
              </Button>
            )}
            {allowRecord && r.status === 'BOOKED' && (
              <Button
                size="small"
                type="primary"
                icon={<Lock size={13} />}
                onClick={() => {
                  setEditRecordTarget(r);
                  setNotesDraft('');
                  setFollowUpDraft('');
                }}
              >
                Ghi hồ sơ tư vấn
              </Button>
            )}
            {!allowRecord && (
              <Tag icon={<Lock size={11} />} color="default">
                {' '}
                Chỉ hiện lịch tối thiểu
              </Tag>
            )}
            {r.status === 'BOOKED' && (
              <Popconfirm
                title="Xác nhận hủy lịch hẹn tư vấn này?"
                okText="Hủy lịch"
                cancelText="Đóng"
                onConfirm={() => cancelMutation.mutate(r)}
              >
                <Button size="small" danger icon={<XCircle size={13} />}>
                  Hủy lịch
                </Button>
              </Popconfirm>
            )}
          </Space>
        );
      },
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
            <HeartHandshake size={24} />
            Tư vấn tâm lý học đường (Bảo mật nghiêm ngặt)
          </Typography.Title>
          <Typography.Text type="secondary">
            Tham chiếu Thông tư 18/2025/TT-BGDĐT — cách ly hoàn toàn hồ sơ tư vấn khỏi thông báo ngoài, SMS/Zalo và Trợ lý AI.
          </Typography.Text>
        </div>

        {canBook && (
          <Button
            type="primary"
            icon={<CalendarPlus size={15} />}
            onClick={() => {
              form.setFieldsValue({
                counselorId: counselors[0]?.id,
                location: 'Phòng Tư vấn tâm lý học đường',
                startTime: '14:00',
                endTime: '14:45',
              });
              setBookOpen(true);
            }}
          >
            Đặt lịch hẹn tư vấn
          </Button>
        )}
      </div>

      <Alert
        data-testid="counseling-privacy-banner"
        type="warning"
        showIcon
        icon={<ShieldAlert size={18} />}
        message="Nguyên tắc bảo mật & Kiểm toán truy cập (TT18/2025)"
        description="Danh sách lịch hẹn chỉ hiển thị thông tin lịch tối thiểu, không chứa lý do hay ghi chú nhạy cảm. Chỉ Cán bộ tư vấn được phân công và Hiệu trưởng mới có quyền xem/ghi hồ sơ chi tiết; mọi lượt đọc đều được ghi nhật ký kiểm toán (COUNSELING_RECORD_READ — không lưu nội dung). Dữ liệu tuyệt đối không gửi qua Email/SMS/Zalo hay AI."
      />

      {listQuery.error && (
        <UnifiedErrorAlert
          title="Không thể tải lịch tư vấn tâm lý"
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
            <Statistic title="Tổng lịch hẹn trong phạm vi" value={summary?.total ?? 0} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic title="Đã đặt lịch" value={summary?.booked ?? 0} valueStyle={{ color: '#0284C7' }} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic
              title="Đã hoàn tất tư vấn"
              value={summary?.completed ?? 0}
              valueStyle={{ color: '#15803D' }}
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic title="Đã hủy" value={summary?.cancelled ?? 0} />
          </Card>
        </Col>
      </Row>

      <Card size="small">
        <Space wrap style={{ marginBottom: 12 }}>
          <Select
            aria-label="Lọc trạng thái lịch tư vấn"
            style={{ width: 185 }}
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: '', label: 'Tất cả trạng thái' },
              { value: 'BOOKED', label: 'Đã đặt lịch' },
              { value: 'COMPLETED', label: 'Đã tư vấn' },
              { value: 'CANCELLED', label: 'Đã hủy' },
            ]}
          />
        </Space>

        <Table<CounselingAppointmentDto>
          rowKey="id"
          size="small"
          bordered
          loading={listQuery.isLoading}
          pagination={{ pageSize: 12, showSizeChanger: false }}
          scroll={{ x: 920 }}
          columns={columns}
          dataSource={appointments}
          locale={{ emptyText: 'Chưa có lịch hẹn tư vấn trong phạm vi truy cập của bạn.' }}
        />
      </Card>

      <Modal
        open={Boolean(viewRecordTarget)}
        title={
          viewRecordTarget
            ? `Hồ sơ buổi tư vấn bảo mật — ${viewRecordTarget.studentName} (${viewRecordTarget.className})`
            : 'Hồ sơ buổi tư vấn bảo mật'
        }
        footer={[
          <Button key="close" type="primary" onClick={() => setViewRecordTarget(null)}>
            Đóng hồ sơ
          </Button>,
        ]}
        onCancel={() => setViewRecordTarget(null)}
        destroyOnHidden
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 12 }}
          message="Lượt xem hồ sơ này đã được ghi nhận vào nhật ký kiểm toán bảo mật (không ghi nội dung)."
        />
        {recordQuery.error && (
          <Alert
            type="error"
            showIcon
            message={sanitizeOpsError(recordQuery.error, 'Không có quyền đọc hồ sơ buổi tư vấn này.')}
          />
        )}
        {recordQuery.data && (
          <Descriptions
            data-testid="counseling-record-detail"
            bordered
            size="small"
            column={1}
            items={[
              {
                key: 'recordedAt',
                label: 'Thời điểm ghi hồ sơ',
                children: formatDateTimeVi(recordQuery.data.recordedAt),
              },
              { key: 'notes', label: 'Ghi chép chuyên môn', children: recordQuery.data.notes },
              {
                key: 'followUp',
                label: 'Hướng hỗ trợ tiếp theo',
                children: recordQuery.data.followUp || 'Chưa có ghi chú theo dõi tiếp.',
              },
            ]}
          />
        )}
      </Modal>

      <Modal
        open={Boolean(editRecordTarget)}
        title={`Ghi nhận hồ sơ buổi tư vấn — ${editRecordTarget?.studentName ?? ''}`}
        okText="Lưu hồ sơ bảo mật"
        cancelText="Hủy"
        confirmLoading={saveRecordMutation.isPending}
        onCancel={() => setEditRecordTarget(null)}
        onOk={() => saveRecordMutation.mutate()}
        destroyOnHidden
      >
        <Space direction="vertical" style={{ width: '100%' }}>
          <Input.TextArea
            rows={4}
            placeholder="Nội dung chuyên môn buổi tư vấn (chỉ Cán bộ tư vấn được phân công & Hiệu trưởng đọc được)..."
            value={notesDraft}
            onChange={(e) => setNotesDraft(e.target.value)}
          />
          <Input.TextArea
            rows={2}
            placeholder="Kế hoạch theo dõi tiếp (tùy chọn)..."
            value={followUpDraft}
            onChange={(e) => setFollowUpDraft(e.target.value)}
          />
        </Space>
      </Modal>

      <Modal
        open={bookOpen}
        title="Đặt lịch hẹn tư vấn tâm lý (không nhập nội dung nhạy cảm)"
        okText="Đặt lịch"
        cancelText="Hủy"
        confirmLoading={bookMutation.isPending}
        onCancel={() => setBookOpen(false)}
        onOk={() => void form.submit()}
        destroyOnHidden
      >
        <Form<BookFormValues>
          form={form}
          layout="vertical"
          onFinish={(vals) => bookMutation.mutate(vals)}
        >
          <Form.Item
            name="counselorId"
            label="Cán bộ tư vấn tâm lý"
            rules={[{ required: true, message: 'Vui lòng chọn cán bộ tư vấn' }]}
          >
            <Select
              options={counselors.map((c) => ({ value: c.id, label: c.fullName }))}
              placeholder="Chọn cán bộ tư vấn"
            />
          </Form.Item>
          {(!isStudent || isHomeroom || isHeadPrincipal) && (
            <Form.Item
              name="studentId"
              label="Mã ID học sinh cần giới thiệu"
              rules={[{ required: true, message: 'Vui lòng nhập ID học sinh' }]}
            >
              <Input type="number" placeholder="Nhập ID học sinh đang học..." />
            </Form.Item>
          )}
          <Row gutter={12}>
            <Col span={10}>
              <Form.Item name="date" label="Ngày hẹn" rules={[{ required: true }]}>
                <Input type="date" />
              </Form.Item>
            </Col>
            <Col span={7}>
              <Form.Item name="startTime" label="Từ giờ" rules={[{ required: true }]}>
                <Input type="time" />
              </Form.Item>
            </Col>
            <Col span={7}>
              <Form.Item name="endTime" label="Đến giờ" rules={[{ required: true }]}>
                <Input type="time" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="location" label="Địa điểm gặp mặt" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
        </Form>
      </Modal>
    </Space>
  );
};
