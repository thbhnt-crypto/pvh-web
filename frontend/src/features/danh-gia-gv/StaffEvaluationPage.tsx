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
  Progress,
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
import { Award, BookOpen, ClipboardCheck, Eye, Plus } from 'lucide-react';
import { academicApi } from '@/api/academic';
import {
  UnifiedAccessResult,
  UnifiedErrorAlert,
} from '@/components/common/UnifiedErrorState';
import { useAuth } from '@/context/useAuth';
import {
  OPS_PAGE_STYLE,
  formatDateVi,
  hasAnyRole,
  hasGlobalRole,
  safeLabel,
  sanitizeOpsError,
} from '@/features/van-hanh/opsHelpers';
import { staffEvaluationApi } from './api';
import type {
  CreateTrainingEntryRequest,
  EvalLevel,
  StaffEvalCriterionDto,
  StaffEvalRowDto,
  StaffTrainingEntryDto,
} from './types';

const EMPTY_ROWS: StaffEvalRowDto[] = [];

const STATUS_LABELS: Record<string, string> = {
  NOT_STARTED: 'Chưa đánh giá',
  SUBMITTED: 'Đã tự đánh giá',
  REVIEWED: 'Đã chốt',
};

const LEVEL_LABELS: Record<string, string> = {
  TOT: 'Tốt',
  KHA: 'Khá',
  DAT: 'Đạt',
  CHUA_DAT: 'Chưa đạt',
};

const LEVEL_OPTIONS: Array<{ value: EvalLevel; label: string }> = [
  { value: 'TOT', label: 'Tốt' },
  { value: 'KHA', label: 'Khá' },
  { value: 'DAT', label: 'Đạt' },
  { value: 'CHUA_DAT', label: 'Chưa đạt' },
];

export const StaffEvaluationPage: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [selectedYearId, setSelectedYearId] = useState<number | undefined>(undefined);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [selectedRow, setSelectedRow] = useState<StaffEvalRowDto | null>(null);
  const [draftRatings, setDraftRatings] = useState<Record<string, EvalLevel>>({});
  const [noteDraft, setNoteDraft] = useState('');
  const [trainingModalOpen, setTrainingModalOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [trainingForm] = Form.useForm<CreateTrainingEntryRequest>();

  const isHeadPrincipal = hasGlobalRole(user, ['hieu_truong']);
  const isTeacherRole = hasAnyRole(user, [
    'teacher',
    'gv_bomon',
    'gv_chunhiem',
    'to_truong',
    'to_pho',
    'hieu_truong',
  ]);
  const canView = isHeadPrincipal || isTeacherRole;

  const yearsQuery = useQuery({
    queryKey: ['academic', 'years', 'staff-eval'],
    queryFn: () => academicApi.years(),
    enabled: canView,
    retry: false,
  });

  const activeYear = useMemo(() => {
    const list = yearsQuery.data ?? [];
    if (selectedYearId) {
      const f = list.find((y) => y.id === selectedYearId);
      if (f) return f;
    }
    return list.find((y) => y.isCurrent) ?? list[0];
  }, [yearsQuery.data, selectedYearId]);

  const effectiveYearId = activeYear?.id;

  const listQuery = useQuery({
    queryKey: ['staff-evaluations', 'list', effectiveYearId, statusFilter],
    queryFn: () =>
      staffEvaluationApi.list({
        yearId: effectiveYearId,
        status: statusFilter || undefined,
        page: 1,
        size: 100,
      }),
    enabled: canView,
    retry: false,
  });

  const detailQuery = useQuery({
    queryKey: ['staff-evaluations', 'detail', selectedRow?.yearId, selectedRow?.teacherId],
    queryFn: () => staffEvaluationApi.detail(selectedRow!.yearId, selectedRow!.teacherId),
    enabled: canView && Boolean(selectedRow),
    retry: false,
  });

  const submitReviewMutation = useMutation({
    mutationFn: (mode: 'SELF' | 'PRINCIPAL') => {
      const detail = detailQuery.data;
      if (!detail) throw new Error('Chưa tải chi tiết phiếu đánh giá.');
      const ratings = detail.criteria.map((c) => {
        const chosen =
          draftRatings[c.code] ??
          (mode === 'SELF' ? c.selfLevel : c.reviewLevel ?? c.selfLevel) ??
          'KHA';
        return { criterionCode: c.code, level: chosen };
      });
      const payload = {
        version: detail.evaluation.version,
        ratings,
        note: noteDraft.trim() || undefined,
      };
      return mode === 'SELF'
        ? staffEvaluationApi.submitSelfReview(
            detail.evaluation.yearId,
            detail.evaluation.teacherId,
            payload
          )
        : staffEvaluationApi.submitPrincipalReview(
            detail.evaluation.yearId,
            detail.evaluation.teacherId,
            payload
          );
    },
    onSuccess: (_, mode) => {
      setActionError(null);
      void message.success(
        mode === 'SELF'
          ? 'Đã gửi bản tự đánh giá chuẩn nghề nghiệp giáo viên.'
          : 'Hiệu trưởng đã chốt đánh giá & xếp loại chuẩn nghề nghiệp.'
      );
      void queryClient.invalidateQueries({ queryKey: ['staff-evaluations'] });
    },
    onError: (err) => setActionError(sanitizeOpsError(err, 'Không thể lưu phiếu đánh giá.')),
  });

  const addTrainingMutation = useMutation({
    mutationFn: (vals: CreateTrainingEntryRequest) => {
      if (!selectedRow) throw new Error('Chưa chọn giáo viên.');
      return staffEvaluationApi.addTraining(selectedRow.yearId, selectedRow.teacherId, vals);
    },
    onSuccess: () => {
      setActionError(null);
      setTrainingModalOpen(false);
      trainingForm.resetFields();
      void message.success('Đã ghi nhận hoạt động bồi dưỡng thường xuyên (BDTX).');
      void queryClient.invalidateQueries({ queryKey: ['staff-evaluations'] });
    },
    onError: (err) => setActionError(sanitizeOpsError(err, 'Không thể ghi nhận tiết BDTX.')),
  });

  if (!canView) {
    return (
      <div data-testid="staff-eval-access-denied">
        <UnifiedAccessResult
          status="403"
          title="403 — Không có quyền truy cập"
          subTitle="Phân hệ Đánh giá chuẩn nghề nghiệp giáo viên & Bồi dưỡng thường xuyên chỉ dành cho Hiệu trưởng và Giáo viên."
        />
      </div>
    );
  }

  const rows = listQuery.data?.items ?? EMPTY_ROWS;
  const summary = listQuery.data?.summary;
  const detail = detailQuery.data;

  const columns: ColumnsType<StaffEvalRowDto> = [
    {
      title: 'Giáo viên & Tổ chuyên môn',
      key: 'teacher',
      width: 215,
      render: (_, r) => (
        <div>
          <div style={{ fontWeight: 700, color: '#173B5B' }}>{r.teacherName}</div>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {r.departmentName || 'Ban Giám hiệu'} · {r.rankLabel}
          </Typography.Text>
        </div>
      ),
    },
    {
      title: 'Khung đánh giá',
      dataIndex: 'frameworkLabel',
      key: 'framework',
      width: 210,
      render: (v: string, r) => (
        <Space direction="vertical" size={2}>
          <Tag color={r.framework === 'TT20_2018' ? 'geekblue' : 'cyan'} style={{ margin: 0 }}>
            {v}
          </Tag>
          {r.externalReviewRequired && (
            <Typography.Text type="secondary" style={{ fontSize: 11.5 }}>
              {r.reviewAuthorityLabel}
            </Typography.Text>
          )}
        </Space>
      ),
    },
    {
      title: 'Trạng thái & Kết quả',
      key: 'status',
      width: 175,
      render: (_, r) => (
        <Space direction="vertical" size={4}>
          <Tag
            color={
              r.status === 'REVIEWED'
                ? 'success'
                : r.status === 'SUBMITTED'
                  ? 'processing'
                  : 'default'
            }
          >
            {safeLabel(r.statusLabel, STATUS_LABELS, r.status)}
          </Tag>
          {r.level && (
            <Tag color="gold" style={{ margin: 0 }}>
              Xếp mức: {safeLabel(r.levelLabel, LEVEL_LABELS, r.level)}
            </Tag>
          )}
        </Space>
      ),
    },
    {
      title: 'Tiến độ BDTX (chuẩn 120 tiết)',
      key: 'bdtx',
      width: 205,
      render: (_, r) => {
        const pct = Math.min(100, Math.round((r.trainingPeriods / Math.max(1, r.targetPeriods)) * 100));
        return (
          <div>
            <Progress
              percent={pct}
              size="small"
              status={r.trainingPeriods >= r.targetPeriods ? 'success' : 'active'}
            />
            <Typography.Text type="secondary" style={{ fontSize: 11.5 }}>
              {r.trainingPeriods} / {r.targetPeriods} tiết thực nhận
            </Typography.Text>
          </div>
        );
      },
    },
    {
      title: 'Thao tác',
      key: 'action',
      width: 145,
      align: 'center',
      render: (_, r) => (
        <Button
          size="small"
          type="primary"
          icon={<Eye size={13} />}
          aria-label={`Mở phiếu đánh giá ${r.teacherId}`}
          onClick={() => {
            setSelectedRow(r);
            setDraftRatings({});
            setNoteDraft('');
          }}
        >
          Phiếu & BDTX
        </Button>
      ),
    },
  ];

  const criteriaColumns: ColumnsType<StaffEvalCriterionDto> = [
    {
      title: 'Tiêu chí',
      key: 'label',
      render: (_, c) => (
        <div>
          <strong>{c.label}</strong>
          <div style={{ fontSize: 11.5, color: '#64748B' }}>{c.groupLabel}</div>
        </div>
      ),
    },
    {
      title: 'GV tự đánh giá',
      key: 'self',
      width: 150,
      render: (_, c) => {
        const canSelf =
          detail &&
          detail.evaluation.teacherId === user?.id &&
          detail.evaluation.status !== 'REVIEWED';
        if (canSelf) {
          return (
            <Select
              size="small"
              style={{ width: 120 }}
              value={draftRatings[c.code] ?? c.selfLevel ?? 'KHA'}
              onChange={(val) => setDraftRatings((prev) => ({ ...prev, [c.code]: val }))}
              options={LEVEL_OPTIONS}
            />
          );
        }
        return c.selfLevel ? (
          <Tag color="blue">{safeLabel(c.selfLevelLabel, LEVEL_LABELS, c.selfLevel)}</Tag>
        ) : (
          '—'
        );
      },
    },
    {
      title: 'Hiệu trưởng chốt',
      key: 'review',
      width: 150,
      render: (_, c) => {
        const canPrincipal =
          detail &&
          isHeadPrincipal &&
          !detail.evaluation.externalReviewRequired &&
          detail.evaluation.teacherId !== user?.id &&
          detail.evaluation.status === 'SUBMITTED';
        if (canPrincipal) {
          return (
            <Select
              size="small"
              style={{ width: 120 }}
              value={draftRatings[c.code] ?? c.reviewLevel ?? c.selfLevel ?? 'KHA'}
              onChange={(val) => setDraftRatings((prev) => ({ ...prev, [c.code]: val }))}
              options={LEVEL_OPTIONS}
            />
          );
        }
        return c.reviewLevel ? (
          <Tag color="success">{safeLabel(c.reviewLevelLabel, LEVEL_LABELS, c.reviewLevel)}</Tag>
        ) : (
          '—'
        );
      },
    },
  ];

  const trainingColumns: ColumnsType<StaffTrainingEntryDto> = [
    { title: 'Chương trình', dataIndex: 'programLabel', width: 130 },
    { title: 'Nội dung bồi dưỡng', dataIndex: 'title' },
    {
      title: 'Ngày hoàn thành',
      dataIndex: 'completedOn',
      width: 115,
      render: (v: string) => formatDateVi(v),
    },
    { title: 'Số tiết', dataIndex: 'periods', width: 80, align: 'center' },
    {
      title: 'Tên minh chứng',
      dataIndex: 'evidenceName',
      width: 150,
      render: (v: string | null) => v || '—',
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
            <ClipboardCheck size={24} />
            Đánh giá chuẩn nghề nghiệp GV & Bồi dưỡng thường xuyên (BDTX)
          </Typography.Title>
          <Typography.Text type="secondary">
            Theo dõi tự đánh giá, chốt xếp loại của Hiệu trưởng và nhật ký bồi dưỡng thường xuyên 120 tiết/năm.
          </Typography.Text>
        </div>

        <Select
          aria-label="Chọn năm học đánh giá GV"
          style={{ width: 220, maxWidth: '100%' }}
          value={effectiveYearId}
          onChange={setSelectedYearId}
          options={(yearsQuery.data ?? []).map((y) => ({ value: y.id, label: `Năm học ${y.name}` }))}
        />
      </div>

      <Alert
        data-testid="staff-eval-legal-banner"
        type="info"
        showIcon
        message="Căn cứ pháp lý & Phạm vi đánh giá nội bộ"
        description="Năm học 2025–2026 áp dụng Thông tư 20/2018/TT-BGDĐT (chuyển tiếp theo khoản 2 Điều 20 Thông tư 30/2026/TT-BGDĐT); từ 2026–2027 áp dụng Thông tư 30/2026 (nhãn đánh giá nội bộ không thay thế quyết định bổ nhiệm/xếp hạng nhà giáo). BDTX tính tiết thực nhận theo chuẩn 120 tiết/năm (TT17/2019, TT19/2019 sửa đổi bởi TT17/2022) — đủ tiết là chỉ báo tiến độ."
      />

      {listQuery.error && (
        <UnifiedErrorAlert
          title="Không thể tải dữ liệu đánh giá giáo viên"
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
            <Statistic title="Tổng giáo viên thuộc diện" value={summary?.teachers ?? 0} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic
              title="Đã tự đánh giá"
              value={summary?.submitted ?? 0}
              valueStyle={{ color: '#0284C7' }}
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic
              title="Hiệu trưởng đã chốt"
              value={summary?.reviewed ?? 0}
              valueStyle={{ color: '#15803D' }}
              prefix={<Award size={16} />}
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic
              title="Đạt chỉ báo ≥ 120 tiết BDTX"
              value={summary?.onTrainingTarget ?? 0}
              prefix={<BookOpen size={16} />}
            />
          </Card>
        </Col>
      </Row>

      <Card size="small">
        <Space wrap style={{ marginBottom: 12 }}>
          <Select
            aria-label="Lọc trạng thái đánh giá GV"
            style={{ width: 200 }}
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: '', label: 'Tất cả trạng thái' },
              { value: 'NOT_STARTED', label: 'Chưa đánh giá' },
              { value: 'SUBMITTED', label: 'Đã tự đánh giá' },
              { value: 'REVIEWED', label: 'Đã chốt' },
            ]}
          />
        </Space>

        <Table<StaffEvalRowDto>
          rowKey={(r) => `${r.yearId}-${r.teacherId}`}
          size="small"
          bordered
          loading={listQuery.isLoading}
          pagination={{ pageSize: 12, showSizeChanger: false }}
          scroll={{ x: 960 }}
          columns={columns}
          dataSource={rows}
          locale={{ emptyText: 'Chưa có phiếu đánh giá giáo viên trong năm học đã chọn.' }}
        />
      </Card>

      <Drawer
        open={Boolean(selectedRow)}
        title={
          selectedRow
            ? `Phiếu chuẩn nghề nghiệp & Nhật ký BDTX — ${selectedRow.teacherName}`
            : 'Chi tiết phiếu đánh giá'
        }
        width="min(820px, 100vw)"
        onClose={() => setSelectedRow(null)}
        destroyOnHidden
      >
        {detail && (
          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            <Descriptions
              bordered
              size="small"
              column={1}
              items={[
                { key: 'fw', label: 'Khung đánh giá', children: detail.evaluation.frameworkLabel },
                { key: 'rank', label: 'Hạng chức danh', children: detail.evaluation.rankLabel },
                {
                  key: 'authority',
                  label: 'Thẩm quyền chốt',
                  children: detail.evaluation.reviewAuthorityLabel,
                },
                {
                  key: 'bdtx',
                  label: 'Tiến độ BDTX',
                  children: `${detail.evaluation.trainingPeriods} / ${detail.evaluation.targetPeriods} tiết thực nhận`,
                },
              ]}
            />

            <Card size="small" title={`Bộ tiêu chí đánh giá (${detail.criteria.length} tiêu chí)`}>
              <Table<StaffEvalCriterionDto>
                rowKey="code"
                size="small"
                bordered
                pagination={false}
                scroll={{ x: 560 }}
                columns={criteriaColumns}
                dataSource={detail.criteria}
              />

              {detail.evaluation.teacherId === user?.id && detail.evaluation.status !== 'REVIEWED' && (
                <Space direction="vertical" style={{ width: '100%', marginTop: 12 }}>
                  <Input.TextArea
                    rows={2}
                    placeholder="Ghi chú tự đánh giá của giáo viên..."
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                  />
                  <Button
                    type="primary"
                    loading={submitReviewMutation.isPending}
                    onClick={() => submitReviewMutation.mutate('SELF')}
                  >
                    Gửi bản tự đánh giá
                  </Button>
                </Space>
              )}

              {isHeadPrincipal &&
                !detail.evaluation.externalReviewRequired &&
                detail.evaluation.teacherId !== user?.id &&
                detail.evaluation.status === 'SUBMITTED' && (
                  <Space direction="vertical" style={{ width: '100%', marginTop: 12 }}>
                    <Input.TextArea
                      rows={2}
                      placeholder="Ý kiến tổ chuyên môn / minh chứng & nhận xét Hiệu trưởng..."
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                    />
                    <Button
                      type="primary"
                      loading={submitReviewMutation.isPending}
                      onClick={() => submitReviewMutation.mutate('PRINCIPAL')}
                    >
                      Hiệu trưởng chốt xếp loại
                    </Button>
                  </Space>
                )}
            </Card>

            <Card
              size="small"
              title={`Nhật ký Bồi dưỡng thường xuyên (${detail.training.length} mục)`}
              extra={
                isHeadPrincipal || detail.evaluation.teacherId === user?.id ? (
                  <Button
                    size="small"
                    type="primary"
                    icon={<Plus size={13} />}
                    onClick={() => {
                      trainingForm.setFieldsValue({
                        program: 'P1',
                        periods: 15,
                        completedOn: new Date().toISOString().slice(0, 10),
                      });
                      setTrainingModalOpen(true);
                    }}
                  >
                    Ghi hoạt động BDTX
                  </Button>
                ) : null
              }
            >
              <Table<StaffTrainingEntryDto>
                rowKey="id"
                size="small"
                bordered
                pagination={false}
                scroll={{ x: 600 }}
                columns={trainingColumns}
                dataSource={detail.training}
                locale={{ emptyText: 'Chưa có nhật ký bồi dưỡng thường xuyên trong năm học này.' }}
              />
            </Card>
          </Space>
        )}
      </Drawer>

      <Modal
        open={trainingModalOpen}
        title="Ghi nhận hoạt động Bồi dưỡng thường xuyên (BDTX)"
        okText="Lưu hoạt động"
        cancelText="Hủy"
        confirmLoading={addTrainingMutation.isPending}
        onCancel={() => setTrainingModalOpen(false)}
        onOk={() => void trainingForm.submit()}
        destroyOnHidden
      >
        <Form<CreateTrainingEntryRequest>
          form={trainingForm}
          layout="vertical"
          onFinish={(vals) => addTrainingMutation.mutate(vals)}
        >
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="program" label="Chương trình BDTX" rules={[{ required: true }]}>
                <Select
                  options={[
                    { value: 'P1', label: 'Chương trình 1 (Bắt buộc)' },
                    { value: 'P2', label: 'Chương trình 2 (Địa phương / Trường)' },
                    { value: 'P3', label: 'Chương trình 3 (Tự chọn)' },
                  ]}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="periods" label="Số tiết thực nhận" rules={[{ required: true }]}>
                <InputNumber min={1} max={120} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="title" label="Tên chuyên đề / khóa bồi dưỡng" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="completedOn" label="Ngày hoàn thành" rules={[{ required: true }]}>
                <Input type="date" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="evidenceName" label="Tên minh chứng (không đường dẫn)">
                <Input placeholder="VD: chung-nhan-bdtx-2026.pdf" />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>
    </Space>
  );
};
