import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Card,
  Checkbox,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Progress,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import { CheckCircle2, Edit3, FileText, Plus, RotateCcw, Send, XCircle } from 'lucide-react';
import { attendanceApi } from '@/api/attendance';
import { useAuth } from '@/context/useAuth';
import { deptApi } from './api';
import {
  DEPT_PLAN_PERIOD_LABELS,
  DEPT_PLAN_STATUS_COLORS,
  DEPT_PLAN_STATUS_LABELS,
  DEPT_PLAN_TYPE_LABELS,
  formatDeptDateTime,
} from './labels';
import type {
  DepartmentPermissions,
  DeptPlanItem,
  DeptPlanPeriodCode,
  DeptPlanReviewAction,
  DeptPlanStatusCode,
  DeptPlanTypeCode,
} from './types';

export interface DeptPlansPanelProps {
  deptId: string;
  academicYearId?: number;
  permissions: DepartmentPermissions;
}

interface PlanFormValues {
  planType: DeptPlanTypeCode;
  period: DeptPlanPeriodCode;
  periodValue: string;
  title: string;
  content: string;
  fileId?: string | null;
  progressPercent: number;
  submitImmediately?: boolean;
}

export const DeptPlansPanel: React.FC<DeptPlansPanelProps> = ({
  deptId,
  academicYearId,
  permissions,
}) => {
  const { user, hasAnyRole } = useAuth();
  const { message } = App.useApp();
  const queryClient = useQueryClient();

  const [filterType, setFilterType] = useState<string | undefined>(undefined);
  const [filterStatus, setFilterStatus] = useState<string | undefined>(undefined);
  const [editorState, setEditorState] = useState<{
    open: boolean;
    editing: DeptPlanItem | null;
  }>({ open: false, editing: null });
  const [reviewModal, setReviewModal] = useState<{
    plan: DeptPlanItem;
    action: DeptPlanReviewAction;
  } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string>('');

  const [planForm] = Form.useForm<PlanFormValues>();
  const [reviewForm] = Form.useForm<{ reviewNotes: string }>();

  const isDeputyInDept = hasAnyRole(['to_pho']);

  const plansQuery = useQuery({
    queryKey: ['departments', 'plans', deptId, academicYearId, filterType, filterStatus, user?.id],
    queryFn: () =>
      deptApi.listPlans(deptId, {
        academicYearId,
        planType: filterType,
        status: filterStatus,
      }),
    retry: false,
  });

  const invalidateDept = () => {
    void queryClient.invalidateQueries({ queryKey: ['departments', 'plans', deptId] });
    void queryClient.invalidateQueries({ queryKey: ['departments', 'report', deptId] });
  };

  const uploadMutation = useMutation({
    mutationFn: attendanceApi.upload,
    onSuccess: (uploaded) => {
      planForm.setFieldValue('fileId', uploaded.id);
      setUploadedFileName(uploaded.name);
      void message.success(`Đã đính kèm tệp: ${uploaded.name}`);
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Tải tệp đính kèm thất bại.');
    },
  });

  const savePlanMutation = useMutation({
    mutationFn: (values: PlanFormValues) => {
      if (editorState.editing) {
        return deptApi.updatePlan(deptId, editorState.editing.id, {
          version: editorState.editing.version,
          planType: values.planType,
          period: values.period,
          periodValue: values.periodValue.trim(),
          title: values.title.trim(),
          content: values.content.trim(),
          fileId: values.fileId || null,
          progressPercent: values.progressPercent ?? 0,
        });
      }
      if (!academicYearId) {
        throw new Error('Vui lòng chọn năm học trước khi tạo kế hoạch.');
      }
      return deptApi.createPlan(deptId, {
        academicYearId,
        planType: values.planType,
        period: values.period,
        periodValue: values.periodValue.trim(),
        title: values.title.trim(),
        content: values.content.trim(),
        fileId: values.fileId || null,
        progressPercent: values.progressPercent ?? 0,
        submitImmediately: Boolean(values.submitImmediately),
      });
    },
    onSuccess: () => {
      setActionError(null);
      setEditorState({ open: false, editing: null });
      setUploadedFileName('');
      planForm.resetFields();
      invalidateDept();
      void message.success('Đã lưu kế hoạch chuyên môn.');
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Không thể lưu kế hoạch.');
    },
  });

  const reviewMutation = useMutation({
    mutationFn: (params: {
      plan: DeptPlanItem;
      action: DeptPlanReviewAction;
      reviewNotes?: string | null;
    }) =>
      deptApi.reviewPlan(deptId, params.plan.id, {
        version: params.plan.version,
        action: params.action,
        reviewNotes: params.reviewNotes?.trim() || null,
      }),
    onSuccess: (updated) => {
      setActionError(null);
      setReviewModal(null);
      reviewForm.resetFields();
      invalidateDept();
      void message.success(
        `Đã chuyển trạng thái kế hoạch sang: ${DEPT_PLAN_STATUS_LABELS[updated.status] ?? updated.status}`
      );
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Thao tác duyệt kế hoạch thất bại.');
    },
  });

  const openCreateModal = () => {
    setActionError(null);
    setUploadedFileName('');
    planForm.resetFields();
    planForm.setFieldsValue({
      planType: 'TEACHING',
      period: 'MONTH',
      periodValue: '2026-10',
      title: '',
      content: '',
      fileId: null,
      progressPercent: 0,
      submitImmediately: false,
    });
    setEditorState({ open: true, editing: null });
  };

  const openEditModal = (plan: DeptPlanItem) => {
    setActionError(null);
    setUploadedFileName(plan.fileId ? 'Đã có tệp đính kèm' : '');
    planForm.resetFields();
    planForm.setFieldsValue({
      planType: plan.planType,
      period: plan.period,
      periodValue: plan.periodValue,
      title: plan.title,
      content: plan.content,
      fileId: plan.fileId,
      progressPercent: plan.progressPercent ?? 0,
    });
    setEditorState({ open: true, editing: plan });
  };

  const openReviewModal = (plan: DeptPlanItem, action: DeptPlanReviewAction) => {
    setActionError(null);
    reviewForm.resetFields();
    setReviewModal({ plan, action });
  };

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
        <Space wrap>
          <Select
            aria-label="Lọc loại kế hoạch tổ chuyên môn"
            allowClear
            placeholder="Tất cả loại kế hoạch"
            style={{ width: 220 }}
            value={filterType}
            onChange={setFilterType}
            options={Object.entries(DEPT_PLAN_TYPE_LABELS).map(([value, label]) => ({
              value,
              label,
            }))}
          />
          <Select
            aria-label="Lọc trạng thái kế hoạch tổ chuyên môn"
            allowClear
            placeholder="Tất cả trạng thái"
            style={{ width: 220 }}
            value={filterStatus}
            onChange={setFilterStatus}
            options={Object.entries(DEPT_PLAN_STATUS_LABELS).map(([value, label]) => ({
              value,
              label,
            }))}
          />
        </Space>

        {permissions.canCreatePlan && (
          <Button type="primary" icon={<Plus size={15} />} onClick={openCreateModal}>
            Soạn kế hoạch mới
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

      {plansQuery.error && (
        <Alert
          type="error"
          showIcon
          message="Không thể tải danh sách kế hoạch của tổ"
          description={
            plansQuery.error instanceof Error
              ? plansQuery.error.message
              : 'Lỗi truy cập danh sách kế hoạch'
          }
          action={
            <Button size="small" onClick={() => void plansQuery.refetch()}>
              Thử lại
            </Button>
          }
        />
      )}

      <Card style={{ borderRadius: 8, border: '1px solid #D9E1EA' }} styles={{ body: { padding: 12 } }}>
        {(plansQuery.data?.length ?? 0) === 0 && !plansQuery.isLoading ? (
          <Empty description="Chưa có kế hoạch giảng dạy / sinh hoạt chuyên môn nào theo bộ lọc hiện tại." />
        ) : (
          <Table<DeptPlanItem>
            rowKey="id"
            size="small"
            loading={plansQuery.isLoading}
            pagination={{ pageSize: 10, showSizeChanger: false }}
            scroll={{ x: 1020 }}
            dataSource={plansQuery.data ?? []}
            columns={[
              {
                title: 'Kế hoạch & Nội dung',
                key: 'title',
                width: 280,
                render: (_, r) => (
                  <div>
                    <Space wrap size={4}>
                      <strong>{r.title}</strong>
                      {r.fileId && (
                        <a
                          href={`/api/v1/files/${r.fileId}`}
                          target="_blank"
                          rel="noreferrer"
                          style={{ fontSize: 12 }}
                        >
                          <FileText size={13} style={{ verticalAlign: 'middle' }} /> Tệp đính kèm
                        </a>
                      )}
                    </Space>
                    <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>
                      {DEPT_PLAN_TYPE_LABELS[r.planType] ?? r.planType} ·{' '}
                      {DEPT_PLAN_PERIOD_LABELS[r.period] ?? r.period} ({r.periodValue})
                    </div>
                    {r.reviewNotes && (
                      <div
                        style={{
                          fontSize: 12,
                          marginTop: 4,
                          color: r.status === 'REJECTED' ? '#DC2626' : '#0F766E',
                        }}
                      >
                        <strong>Ý kiến duyệt:</strong> {r.reviewNotes}
                      </div>
                    )}
                  </div>
                ),
              },
              {
                title: 'Người soạn',
                dataIndex: 'authorName',
                width: 155,
                render: (name: string, r) => (
                  <div>
                    <div>{name}</div>
                    <div style={{ fontSize: 11, color: '#64748B' }}>
                      Cập nhật: {formatDeptDateTime(r.updatedAt)}
                    </div>
                  </div>
                ),
              },
              {
                title: 'Trạng thái phê duyệt',
                dataIndex: 'status',
                width: 215,
                render: (st: DeptPlanStatusCode, r) => (
                  <Space direction="vertical" size={2}>
                    <Tag color={DEPT_PLAN_STATUS_COLORS[st] ?? 'default'}>
                      {DEPT_PLAN_STATUS_LABELS[st] ?? st}
                    </Tag>
                    {r.headReviewerName && (
                      <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                        Tổ duyệt: {r.headReviewerName}
                      </Typography.Text>
                    )}
                    {r.reviewerName && r.status === 'APPROVED_BY_VP' && (
                      <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                        BGH duyệt: {r.reviewerName}
                      </Typography.Text>
                    )}
                  </Space>
                ),
              },
              {
                title: 'Tiến độ thực hiện',
                dataIndex: 'progressPercent',
                width: 150,
                render: (pct: number) => (
                  <Progress
                    percent={Math.max(0, Math.min(100, Math.round(pct ?? 0)))}
                    size="small"
                  />
                ),
              },
              {
                title: 'Thao tác quy trình',
                key: 'actions',
                width: 260,
                render: (_, r) => {
                  const isAuthor = r.authorId === user?.id;
                  const canEditContentOrProgress =
                    isAuthor || permissions.canReviewPlanAsHead || isDeputyInDept;
                  const canSubmit =
                    (r.status === 'DRAFT' || r.status === 'REJECTED') &&
                    (isAuthor || permissions.canReviewPlanAsHead || isDeputyInDept);
                  // Quy tắc Claude M4 #2: Tổ trưởng không tự APPROVE_HEAD kế hoạch do chính mình soạn
                  const canHeadApprove =
                    r.status === 'SUBMITTED' &&
                    (permissions.canReviewPlanAsHead || isDeputyInDept) &&
                    !isAuthor;
                  const canVpApprove =
                    r.status === 'APPROVED_BY_HEAD' && permissions.canReviewPlanAsVp;
                  const canReject =
                    (r.status === 'SUBMITTED' &&
                      (permissions.canReviewPlanAsHead ||
                        isDeputyInDept ||
                        permissions.canReviewPlanAsVp) &&
                      !isAuthor) ||
                    (r.status === 'APPROVED_BY_HEAD' && permissions.canReviewPlanAsVp);

                  return (
                    <Space wrap size={6}>
                      {canEditContentOrProgress && (
                        <Button
                          size="small"
                          icon={<Edit3 size={13} />}
                          onClick={() => openEditModal(r)}
                        >
                          {r.status === 'DRAFT' || r.status === 'REJECTED'
                            ? 'Sửa'
                            : 'Cập nhật tiến độ'}
                        </Button>
                      )}
                      {canSubmit && (
                        <Button
                          size="small"
                          type="primary"
                          ghost
                          icon={r.status === 'REJECTED' ? <RotateCcw size={13} /> : <Send size={13} />}
                          loading={reviewMutation.isPending}
                          onClick={() =>
                            reviewMutation.mutate({
                              plan: r,
                              action: 'SUBMIT',
                              reviewNotes:
                                r.status === 'REJECTED' ? 'Đã chỉnh sửa và gửi duyệt lại' : null,
                            })
                          }
                        >
                          {r.status === 'REJECTED' ? 'Gửi lại' : 'Gửi duyệt'}
                        </Button>
                      )}
                      {r.status === 'SUBMITTED' &&
                        permissions.canReviewPlanAsHead &&
                        isAuthor && (
                          <Tooltip title="Tổ trưởng không tự phê duyệt cấp Tổ kế hoạch do chính mình soạn (chờ Tổ phó hoặc BGH)">
                            <Tag color="gold">Chờ Tổ phó / BGH</Tag>
                          </Tooltip>
                        )}
                      {canHeadApprove && (
                        <Button
                          size="small"
                          type="primary"
                          icon={<CheckCircle2 size={13} />}
                          onClick={() => openReviewModal(r, 'APPROVE_HEAD')}
                        >
                          Tổ trưởng duyệt
                        </Button>
                      )}
                      {canVpApprove && (
                        <Button
                          size="small"
                          type="primary"
                          icon={<CheckCircle2 size={13} />}
                          onClick={() => openReviewModal(r, 'APPROVE_VP')}
                        >
                          BGH phê duyệt
                        </Button>
                      )}
                      {canReject && (
                        <Button
                          size="small"
                          danger
                          icon={<XCircle size={13} />}
                          onClick={() => openReviewModal(r, 'REJECT')}
                        >
                          Từ chối
                        </Button>
                      )}
                    </Space>
                  );
                },
              },
            ]}
          />
        )}
      </Card>

      {/* Modal Soạn / Sửa Kế hoạch & Tiến độ */}
      <Modal
        open={editorState.open}
        title={
          editorState.editing
            ? `Cập nhật kế hoạch — ${editorState.editing.title}`
            : 'Soạn kế hoạch giảng dạy / sinh hoạt chuyên môn'
        }
        width={680}
        onCancel={() => {
          if (!savePlanMutation.isPending && !uploadMutation.isPending) {
            setEditorState({ open: false, editing: null });
          }
        }}
        onOk={() => planForm.submit()}
        confirmLoading={savePlanMutation.isPending}
        okText="Lưu kế hoạch"
        cancelText="Hủy"
        destroyOnHidden
      >
        <Form
          form={planForm}
          layout="vertical"
          onFinish={(values) => savePlanMutation.mutate(values)}
        >
          <Space wrap style={{ width: '100%' }}>
            <Form.Item
              name="planType"
              label="Loại kế hoạch"
              rules={[{ required: true, message: 'Chọn loại kế hoạch' }]}
              style={{ width: 250 }}
            >
              <Select
                aria-label="Loại kế hoạch"
                options={Object.entries(DEPT_PLAN_TYPE_LABELS).map(([value, label]) => ({
                  value,
                  label,
                }))}
              />
            </Form.Item>
            <Form.Item
              name="period"
              label="Kỳ kế hoạch"
              rules={[{ required: true, message: 'Chọn kỳ kế hoạch' }]}
              style={{ width: 170 }}
            >
              <Select
                aria-label="Kỳ kế hoạch"
                options={Object.entries(DEPT_PLAN_PERIOD_LABELS).map(([value, label]) => ({
                  value,
                  label,
                }))}
              />
            </Form.Item>
            <Form.Item
              name="periodValue"
              label="Giá trị kỳ (VD: 2026-10)"
              rules={[{ required: true, whitespace: true, message: 'Nhập kỳ áp dụng' }]}
              style={{ width: 190 }}
            >
              <Input maxLength={32} placeholder="2026-2027 / 2026-10 / Tuần 8" />
            </Form.Item>
          </Space>

          <Form.Item
            name="title"
            label="Tiêu đề kế hoạch"
            rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập tiêu đề kế hoạch' }]}
          >
            <Input
              maxLength={240}
              placeholder="Ví dụ: Kế hoạch dạy học môn Toán khối 12 học kỳ I"
            />
          </Form.Item>

          <Form.Item
            name="content"
            label="Nội dung trọng tâm & Phân phối thực hiện"
            rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập nội dung kế hoạch' }]}
          >
            <Input.TextArea
              rows={5}
              maxLength={8000}
              placeholder="Nêu mục tiêu, phân phối chương trình, chuyên đề sinh hoạt chuyên môn, kiểm tra đánh giá..."
            />
          </Form.Item>

          <Space wrap align="center" style={{ width: '100%', justifyContent: 'space-between' }}>
            <Form.Item
              name="progressPercent"
              label="Tiến độ hoàn thành (%)"
              rules={[{ required: true, message: 'Nhập tiến độ 0–100%' }]}
            >
              <InputNumber min={0} max={100} precision={0} addonAfter="%" style={{ width: 150 }} />
            </Form.Item>

            <Form.Item label="Tệp kế hoạch đính kèm (PDF / Ảnh)">
              <Input
                type="file"
                accept="application/pdf,image/png,image/jpeg"
                disabled={uploadMutation.isPending}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) uploadMutation.mutate(file);
                  e.target.value = '';
                }}
              />
              {uploadedFileName && <Tag color="green">{uploadedFileName}</Tag>}
            </Form.Item>
          </Space>

          <Form.Item name="fileId" hidden>
            <Input />
          </Form.Item>

          {!editorState.editing && (
            <Form.Item name="submitImmediately" valuePropName="checked" style={{ marginBottom: 0 }}>
              <Checkbox>Gửi trình Tổ trưởng phê duyệt ngay sau khi tạo</Checkbox>
            </Form.Item>
          )}
        </Form>
      </Modal>

      {/* Modal Phê duyệt / Từ chối Kế hoạch */}
      <Modal
        open={!!reviewModal}
        title={
          reviewModal?.action === 'REJECT'
            ? 'Từ chối kế hoạch — Yêu cầu chỉnh sửa bổ sung'
            : reviewModal?.action === 'APPROVE_HEAD'
              ? 'Tổ trưởng phê duyệt kế hoạch chuyên môn'
              : 'Ban Giám hiệu phê duyệt kế hoạch chuyên môn'
        }
        onCancel={() => {
          if (!reviewMutation.isPending) setReviewModal(null);
        }}
        onOk={() => reviewForm.submit()}
        confirmLoading={reviewMutation.isPending}
        okText={reviewModal?.action === 'REJECT' ? 'Xác nhận từ chối' : 'Xác nhận phê duyệt'}
        okButtonProps={{ danger: reviewModal?.action === 'REJECT' }}
        cancelText="Hủy"
        destroyOnHidden
      >
        {reviewModal && (
          <Typography.Paragraph>
            Kế hoạch: <strong>{reviewModal.plan.title}</strong> ({reviewModal.plan.authorName})
          </Typography.Paragraph>
        )}
        <Form
          form={reviewForm}
          layout="vertical"
          onFinish={(values) => {
            if (!reviewModal) return;
            reviewMutation.mutate({
              plan: reviewModal.plan,
              action: reviewModal.action,
              reviewNotes: values.reviewNotes,
            });
          }}
        >
          <Form.Item
            name="reviewNotes"
            label={
              reviewModal?.action === 'REJECT'
                ? 'Lý do từ chối & Yêu cầu chỉnh sửa (bắt buộc)'
                : 'Ý kiến nhận xét / phê duyệt'
            }
            rules={
              reviewModal?.action === 'REJECT'
                ? [{ required: true, whitespace: true, message: 'Vui lòng nhập lý do từ chối' }]
                : []
            }
          >
            <Input.TextArea
              aria-label="Ý kiến nhận xét phê duyệt"
              rows={4}
              maxLength={2000}
              placeholder={
                reviewModal?.action === 'REJECT'
                  ? 'Ghi rõ nội dung cần bổ sung để giáo viên chỉnh sửa và gửi lại...'
                  : 'Ví dụ: Nhất trí thông qua kế hoạch chuyên môn, trình BGH phê duyệt...'
              }
            />
          </Form.Item>
        </Form>
      </Modal>
    </Space>
  );
};
