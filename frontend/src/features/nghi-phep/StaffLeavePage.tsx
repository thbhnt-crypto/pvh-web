import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Checkbox,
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
import { CalendarOff, CheckCircle2, Eye, Plus, UserCheck, XCircle } from 'lucide-react';
import {
  UnifiedAccessResult,
  UnifiedErrorAlert,
} from '@/components/common/UnifiedErrorState';
import { useAuth } from '@/context/useAuth';
import {
  OPS_PAGE_STYLE,
  PRINCIPAL_ROLE_IDS,
  formatDateVi,
  hasAnyRole,
  isStaffOrTeacher,
  safeLabel,
  sanitizeOpsError,
} from '@/features/van-hanh/opsHelpers';
import { staffLeaveApi } from './api';
import type {
  CreateStaffLeaveRequest,
  ImpactedLessonSuggestionDto,
  StaffLeaveDto,
  StaffSubstitutionDto,
} from './types';

const EMPTY_LEAVES: StaffLeaveDto[] = [];
const EMPTY_SUGGESTIONS: ImpactedLessonSuggestionDto[] = [];

const STATUS_LABELS: Record<string, string> = {
  PENDING: 'Chờ BGH duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Từ chối',
};

const LEAVE_TYPE_LABELS: Record<string, string> = {
  SICK: 'Nghỉ ốm',
  PERSONAL: 'Việc riêng',
  OFFICIAL_DUTY: 'Công tác / Tập huấn',
  MATERNITY: 'Thai sản',
  OTHER: 'Lý do khác',
};

const SESSION_LABELS: Record<string, string> = {
  MORNING: 'Buổi sáng',
  AFTERNOON: 'Buổi chiều',
  ALL_DAY: 'Cả ngày',
};

export const StaffLeavePage: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [mineOnly, setMineOnly] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [reviewTarget, setReviewTarget] = useState<{
    leave: StaffLeaveDto;
    decision: 'APPROVED' | 'REJECTED';
  } | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [selectedSubs, setSelectedSubs] = useState<Record<string, number>>({});
  const [actionError, setActionError] = useState<string | null>(null);
  const [form] = Form.useForm<CreateStaffLeaveRequest>();

  const canView = isStaffOrTeacher(user);
  const canReview = hasAnyRole(user, PRINCIPAL_ROLE_IDS);
  const canAssignSubstitutes = hasAnyRole(user, [...PRINCIPAL_ROLE_IDS, 'giao_vu']);

  const listQuery = useQuery({
    queryKey: ['staff-leaves', 'list', statusFilter, mineOnly],
    queryFn: () =>
      staffLeaveApi.listLeaves({
        status: statusFilter || undefined,
        mine: mineOnly || undefined,
        page: 1,
        size: 50,
      }),
    enabled: canView,
    retry: false,
  });

  const detailQuery = useQuery({
    queryKey: ['staff-leaves', 'detail', detailId],
    queryFn: () => staffLeaveApi.getLeave(detailId!),
    enabled: canView && detailId !== null,
    retry: false,
  });

  const suggestQuery = useQuery({
    queryKey: ['staff-leaves', 'suggest', detailId],
    queryFn: () => staffLeaveApi.suggestSubstitutes(detailId!),
    enabled:
      canAssignSubstitutes &&
      detailId !== null &&
      detailQuery.data?.status === 'APPROVED',
    retry: false,
  });

  const createMutation = useMutation({
    mutationFn: (vals: CreateStaffLeaveRequest) => staffLeaveApi.createLeave(vals),
    onSuccess: () => {
      setActionError(null);
      setCreateOpen(false);
      form.resetFields();
      void message.success('Đã gửi đơn xin nghỉ phép chờ Ban Giám hiệu phê duyệt.');
      void queryClient.invalidateQueries({ queryKey: ['staff-leaves'] });
    },
    onError: (err) => setActionError(sanitizeOpsError(err, 'Không thể gửi đơn xin nghỉ phép.')),
  });

  const reviewMutation = useMutation({
    mutationFn: () => {
      if (!reviewTarget) throw new Error('Chưa chọn đơn.');
      return staffLeaveApi.reviewLeave(reviewTarget.leave.id, {
        decision: reviewTarget.decision,
        reviewNote: reviewNote.trim() || undefined,
        version: reviewTarget.leave.version,
      });
    },
    onSuccess: () => {
      setActionError(null);
      const dec = reviewTarget?.decision;
      setReviewTarget(null);
      setReviewNote('');
      void message.success(
        dec === 'APPROVED'
          ? 'Đã duyệt đơn nghỉ phép — có thể phân công GV dạy thay.'
          : 'Đã từ chối đơn xin nghỉ phép.'
      );
      void queryClient.invalidateQueries({ queryKey: ['staff-leaves'] });
    },
    onError: (err) => setActionError(sanitizeOpsError(err, 'Không thể duyệt đơn nghỉ phép.')),
  });

  const assignSubMutation = useMutation({
    mutationFn: (item: { slot: ImpactedLessonSuggestionDto; teacherId: number }) =>
      staffLeaveApi.assignSubstitution(detailId!, {
        lessonDate: item.slot.lessonDate,
        session: item.slot.session,
        periodNo: item.slot.periodNo,
        classId: item.slot.classId,
        subjectId: item.slot.subjectId,
        substituteTeacherId: item.teacherId,
      }),
    onSuccess: () => {
      setActionError(null);
      void message.success('Đã phân công GV dạy thay & đồng bộ Sổ đầu bài M8.');
      void queryClient.invalidateQueries({ queryKey: ['staff-leaves'] });
    },
    onError: (err) =>
      setActionError(sanitizeOpsError(err, 'Không thể phân công giáo viên dạy thay.')),
  });

  if (!canView) {
    return (
      <div data-testid="staff-leave-access-denied">
        <UnifiedAccessResult
          status="403"
          title="403 — Không có quyền truy cập"
          subTitle="Phân hệ Nghỉ phép giáo viên & Bố trí dạy thay chỉ dành cho Cán bộ, Giáo viên và Ban Giám hiệu."
        />
      </div>
    );
  }

  const leaves = listQuery.data?.items ?? EMPTY_LEAVES;
  const summary = listQuery.data?.summary;
  const suggestions = suggestQuery.data ?? EMPTY_SUGGESTIONS;

  const columns: ColumnsType<StaffLeaveDto> = [
    {
      title: 'Giáo viên / Tổ',
      key: 'teacher',
      width: 205,
      render: (_, r) => (
        <div>
          <div style={{ fontWeight: 700, color: '#173B5B' }}>{r.teacherName}</div>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {r.departmentName || 'Khối hành chính / chuyên môn'}
          </Typography.Text>
        </div>
      ),
    },
    {
      title: 'Loại & Thời gian nghỉ',
      key: 'dates',
      width: 215,
      render: (_, r) => (
        <div>
          <Tag color="blue" style={{ marginBottom: 4 }}>
            {safeLabel(r.leaveTypeLabel, LEAVE_TYPE_LABELS, r.leaveType)}
          </Tag>
          <div style={{ fontSize: 12.5 }}>
            {formatDateVi(r.fromDate)} → {formatDateVi(r.toDate)} (
            {safeLabel(r.sessionLabel, SESSION_LABELS, r.session)})
          </div>
        </div>
      ),
    },
    { title: 'Lý do', dataIndex: 'reason', key: 'reason', width: 220 },
    {
      title: 'Trạng thái & Dạy thay',
      key: 'status',
      width: 175,
      render: (_, r) => (
        <Space direction="vertical" size={4}>
          <Tag
            color={
              r.status === 'APPROVED'
                ? 'success'
                : r.status === 'REJECTED'
                  ? 'error'
                  : 'processing'
            }
          >
            {safeLabel(r.statusLabel, STATUS_LABELS, r.status)}
          </Tag>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            Đã xếp dạy thay: <strong>{r.substitutionCount}</strong> tiết
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: 'Thao tác',
      key: 'action',
      width: 230,
      align: 'center',
      render: (_, r) => (
        <Space size={6} wrap>
          <Button
            size="small"
            icon={<Eye size={13} />}
            aria-label={`Chi tiết đơn nghỉ phép ${r.id}`}
            onClick={() => setDetailId(r.id)}
          >
            Chi tiết / Dạy thay
          </Button>
          {canReview && r.status === 'PENDING' && (
            <>
              <Button
                size="small"
                type="primary"
                icon={<CheckCircle2 size={13} />}
                onClick={() => {
                  setReviewTarget({ leave: r, decision: 'APPROVED' });
                  setReviewNote('');
                }}
              >
                Duyệt
              </Button>
              <Button
                size="small"
                danger
                icon={<XCircle size={13} />}
                onClick={() => {
                  setReviewTarget({ leave: r, decision: 'REJECTED' });
                  setReviewNote('');
                }}
              >
                Từ chối
              </Button>
            </>
          )}
        </Space>
      ),
    },
  ];

  const subColumns: ColumnsType<StaffSubstitutionDto> = [
    { title: 'Ngày', dataIndex: 'lessonDate', width: 100, render: (v: string) => formatDateVi(v) },
    {
      title: 'Buổi / Tiết',
      key: 'slot',
      width: 120,
      render: (_, s) => `${safeLabel(s.sessionLabel, SESSION_LABELS, s.session)} · Tiết ${s.periodNo}`,
    },
    { title: 'Lớp & Môn', key: 'cm', width: 155, render: (_, s) => `${s.className} · ${s.subjectName}` },
    { title: 'GV dạy thay', dataIndex: 'substituteTeacherName', width: 170 },
    {
      title: 'Đồng bộ SĐB M8',
      dataIndex: 'lessonLogId',
      width: 120,
      render: (id: number | null) =>
        id ? <Tag color="success">Đã đồng bộ M8</Tag> : <Tag>Đã phân công</Tag>,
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
            <CalendarOff size={24} />
            Nghỉ phép giáo viên & Bố trí dạy thay
          </Typography.Title>
          <Typography.Text type="secondary">
            Quy trình duyệt 1 cấp bởi Ban Giám hiệu; gợi ý giáo viên cùng môn không trùng TKB và tự đồng bộ Sổ đầu bài M8.
          </Typography.Text>
        </div>

        <Button
          type="primary"
          icon={<Plus size={15} />}
          onClick={() => {
            const today = new Date().toISOString().slice(0, 10);
            form.setFieldsValue({
              leaveType: 'PERSONAL',
              fromDate: today,
              toDate: today,
              session: 'ALL_DAY',
            });
            setCreateOpen(true);
          }}
        >
          Tạo đơn nghỉ phép
        </Button>
      </div>

      {!canReview && hasAnyRole(user, ['to_truong', 'to_pho']) && (
        <Alert
          data-testid="staff-leave-dept-readonly-banner"
          type="info"
          showIcon
          message="Chế độ xem tổ chuyên môn (Tổ trưởng / Tổ phó)"
          description="Bạn có thể theo dõi đơn nghỉ phép của giáo viên trong tổ chuyên môn để nắm lịch giảng dạy; quyền phê duyệt đơn thuộc Ban Giám hiệu (Hiệu trưởng / Phó Hiệu trưởng)."
        />
      )}

      {listQuery.error && (
        <UnifiedErrorAlert
          title="Không thể tải danh sách đơn nghỉ phép"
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
            <Statistic title="Tổng đơn nghỉ phép" value={summary?.total ?? 0} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic
              title="Đơn chờ duyệt"
              value={summary?.pending ?? 0}
              valueStyle={{ color: '#D97706' }}
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic
              title="Đơn đã duyệt"
              value={summary?.approved ?? 0}
              valueStyle={{ color: '#15803D' }}
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic
              title="Tiết đã phân công dạy thay"
              value={summary?.assignedSubstitutions ?? 0}
              prefix={<UserCheck size={16} />}
            />
          </Card>
        </Col>
      </Row>

      <Card size="small">
        <Space wrap style={{ marginBottom: 12 }}>
          <Select
            aria-label="Lọc trạng thái đơn nghỉ phép"
            style={{ width: 185 }}
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: '', label: 'Tất cả trạng thái' },
              { value: 'PENDING', label: 'Chờ BGH duyệt' },
              { value: 'APPROVED', label: 'Đã duyệt' },
              { value: 'REJECTED', label: 'Từ chối' },
            ]}
          />
          <Checkbox checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)}>
            Chỉ xem đơn của tôi
          </Checkbox>
        </Space>

        <Table<StaffLeaveDto>
          rowKey="id"
          size="small"
          bordered
          loading={listQuery.isLoading}
          pagination={{ pageSize: 12, showSizeChanger: false }}
          scroll={{ x: 960 }}
          columns={columns}
          dataSource={leaves}
          locale={{ emptyText: 'Chưa có đơn nghỉ phép phù hợp bộ lọc.' }}
        />
      </Card>

      <Drawer
        open={detailId !== null}
        title={
          detailQuery.data
            ? `Chi tiết nghỉ phép & Dạy thay — ${detailQuery.data.teacherName}`
            : 'Chi tiết đơn nghỉ phép'
        }
        width="min(780px, 100vw)"
        onClose={() => setDetailId(null)}
        destroyOnHidden
      >
        {detailQuery.data && (
          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            <Descriptions
              bordered
              size="small"
              column={1}
              items={[
                { key: 'teacher', label: 'Giáo viên', children: detailQuery.data.teacherName },
                {
                  key: 'range',
                  label: 'Thời gian nghỉ',
                  children: `${formatDateVi(detailQuery.data.fromDate)} → ${formatDateVi(detailQuery.data.toDate)} (${safeLabel(detailQuery.data.sessionLabel, SESSION_LABELS, detailQuery.data.session)})`,
                },
                {
                  key: 'status',
                  label: 'Trạng thái',
                  children: safeLabel(detailQuery.data.statusLabel, STATUS_LABELS, detailQuery.data.status),
                },
                { key: 'reason', label: 'Lý do', children: detailQuery.data.reason },
                {
                  key: 'reviewer',
                  label: 'Phê duyệt BGH',
                  children: detailQuery.data.reviewerName
                    ? `${detailQuery.data.reviewerName} — ${detailQuery.data.reviewNote || 'Đã xử lý'}`
                    : 'Chưa duyệt',
                },
              ]}
            />

            <Card size="small" title={`Các tiết đã phân công dạy thay (${detailQuery.data.substitutions.length})`}>
              <Table<StaffSubstitutionDto>
                rowKey="id"
                size="small"
                bordered
                pagination={false}
                scroll={{ x: 600 }}
                columns={subColumns}
                dataSource={detailQuery.data.substitutions}
                locale={{ emptyText: 'Chưa có tiết dạy thay được phân công.' }}
              />
            </Card>

            {canAssignSubstitutes && detailQuery.data.status === 'APPROVED' && (
              <Card
                size="small"
                title={`Gợi ý giáo viên dạy thay không trùng TKB (${suggestions.length} tiết ảnh hưởng)`}
                loading={suggestQuery.isLoading}
              >
                {suggestions.length === 0 ? (
                  <Typography.Text type="secondary">
                    Không có tiết giảng dạy nào trên TKB chính thức bị ảnh hưởng trong khoảng nghỉ.
                  </Typography.Text>
                ) : (
                  <Space direction="vertical" size="small" style={{ width: '100%' }}>
                    {suggestions.map((slot) => {
                      const slotKey = `${slot.lessonDate}-${slot.session}-${slot.periodNo}-${slot.classId}`;
                      const available = slot.candidates.filter((c) => c.available);
                      return (
                        <Card key={slotKey} size="small" type="inner">
                          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                            <div>
                              <strong>
                                {formatDateVi(slot.lessonDate)} ·{' '}
                                {safeLabel(slot.sessionLabel, SESSION_LABELS, slot.session)} Tiết{' '}
                                {slot.periodNo}
                              </strong>{' '}
                              — Lớp <strong>{slot.className}</strong> ({slot.subjectName})
                            </div>
                            {slot.alreadyAssigned ? (
                              <Tag color="success">
                                Đã phân công: {slot.assignedSubstituteName}
                              </Tag>
                            ) : (
                              <Space wrap>
                                <Select
                                  size="small"
                                  style={{ width: 220 }}
                                  placeholder="Chọn GV cùng môn rảnh tiết"
                                  value={selectedSubs[slotKey]}
                                  onChange={(tid) =>
                                    setSelectedSubs((prev) => ({ ...prev, [slotKey]: tid }))
                                  }
                                  options={available.map((c) => ({
                                    value: c.teacherId,
                                    label: `${c.teacherName} (đã dạy thay ${c.priorSubCount} tiết)`,
                                  }))}
                                />
                                <Button
                                  size="small"
                                  type="primary"
                                  disabled={!selectedSubs[slotKey]}
                                  loading={assignSubMutation.isPending}
                                  onClick={() =>
                                    assignSubMutation.mutate({
                                      slot,
                                      teacherId: selectedSubs[slotKey],
                                    })
                                  }
                                >
                                  Gán dạy thay
                                </Button>
                              </Space>
                            )}
                          </div>
                        </Card>
                      );
                    })}
                  </Space>
                )}
              </Card>
            )}
          </Space>
        )}
      </Drawer>

      <Modal
        open={createOpen}
        title="Tạo đơn xin nghỉ phép giáo viên / cán bộ"
        okText="Gửi đơn"
        cancelText="Hủy"
        confirmLoading={createMutation.isPending}
        onCancel={() => setCreateOpen(false)}
        onOk={() => void form.submit()}
        destroyOnHidden
      >
        <Form<CreateStaffLeaveRequest>
          form={form}
          layout="vertical"
          onFinish={(vals) => createMutation.mutate(vals)}
        >
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="leaveType" label="Loại nghỉ phép" rules={[{ required: true }]}>
                <Select
                  options={Object.entries(LEAVE_TYPE_LABELS).map(([value, label]) => ({
                    value,
                    label,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="session" label="Buổi nghỉ" rules={[{ required: true }]}>
                <Select
                  options={Object.entries(SESSION_LABELS).map(([value, label]) => ({
                    value,
                    label,
                  }))}
                />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="fromDate" label="Từ ngày" rules={[{ required: true }]}>
                <Input type="date" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="toDate" label="Đến ngày" rules={[{ required: true }]}>
                <Input type="date" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item
            name="reason"
            label="Lý do xin nghỉ"
            rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập lý do xin nghỉ' }]}
          >
            <Input.TextArea rows={3} maxLength={500} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={Boolean(reviewTarget)}
        title={
          reviewTarget?.decision === 'APPROVED'
            ? `Phê duyệt đơn nghỉ phép — ${reviewTarget.leave.teacherName}`
            : `Từ chối đơn nghỉ phép — ${reviewTarget?.leave.teacherName ?? ''}`
        }
        okText={reviewTarget?.decision === 'APPROVED' ? 'Xác nhận duyệt' : 'Xác nhận từ chối'}
        cancelText="Hủy"
        confirmLoading={reviewMutation.isPending}
        onCancel={() => setReviewTarget(null)}
        onOk={() => reviewMutation.mutate()}
        destroyOnHidden
      >
        <Input.TextArea
          rows={3}
          placeholder="Ghi chú phê duyệt của Ban Giám hiệu..."
          value={reviewNote}
          onChange={(e) => setReviewNote(e.target.value)}
        />
      </Modal>
    </Space>
  );
};
