import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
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
import { Download, FileSpreadsheet, Lock, Plus } from 'lucide-react';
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
  formatDateVi,
  hasAnyRole,
  safeLabel,
  sanitizeOpsError,
} from '@/features/van-hanh/opsHelpers';
import { sdoReportApi } from './api';
import type {
  CreateSdoPeriodRequest,
  SdoPeriodDto,
  SdoReportFormDto,
} from './types';

const EMPTY_PERIODS: SdoPeriodDto[] = [];

const KIND_LABELS: Record<string, string> = {
  START_YEAR: 'Đầu năm học',
  MID_YEAR: 'Giữa năm học',
  END_YEAR: 'Cuối năm học',
};

const STATUS_LABELS: Record<string, string> = {
  OPEN: 'Đang mở',
  LOCKED: 'Đã khóa snapshot',
};

function renderReportCell(row: Record<string, unknown>, key: string): string {
  const labeled = row[`${key}Label`];
  if (typeof labeled === 'string' && labeled.trim()) {
    return labeled;
  }
  const raw = row[key];
  if (raw === null || raw === undefined || raw === '') return '—';
  return String(raw);
}

export const SdoReportPage: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [selectedPeriodId, setSelectedPeriodId] = useState<number | undefined>(undefined);
  const [createOpen, setCreateOpen] = useState(false);
  const [exportingCode, setExportingCode] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [form] = Form.useForm<CreateSdoPeriodRequest>();

  const canManage = hasAnyRole(user, [...PRINCIPAL_ROLE_IDS, 'giao_vu']);
  const canLock = hasAnyRole(user, PRINCIPAL_ROLE_IDS);

  const yearsQuery = useQuery({
    queryKey: ['academic', 'years', 'sdo-reports'],
    queryFn: () => academicApi.years(),
    enabled: canManage,
    retry: false,
  });

  const periodsQuery = useQuery({
    queryKey: ['sdo-reports', 'periods'],
    queryFn: () => sdoReportApi.listPeriods({ page: 1, size: 50 }),
    enabled: canManage,
    retry: false,
  });

  const periods = periodsQuery.data?.items ?? EMPTY_PERIODS;
  const summary = periodsQuery.data?.summary;

  const activePeriod = useMemo(() => {
    if (selectedPeriodId) {
      const found = periods.find((p) => p.id === selectedPeriodId);
      if (found) return found;
    }
    return periods[0] ?? null;
  }, [periods, selectedPeriodId]);

  const detailQuery = useQuery({
    queryKey: ['sdo-reports', 'detail', activePeriod?.id],
    queryFn: () => sdoReportApi.getPeriodDetail(activePeriod!.id),
    enabled: canManage && Boolean(activePeriod?.id),
    retry: false,
  });

  const createMutation = useMutation({
    mutationFn: (vals: CreateSdoPeriodRequest) => sdoReportApi.createPeriod(vals),
    onSuccess: (created) => {
      setActionError(null);
      setCreateOpen(false);
      setSelectedPeriodId(created.id);
      form.resetFields();
      void message.success(`Đã mở kỳ báo cáo Sở GD&ĐT: ${created.title}.`);
      void queryClient.invalidateQueries({ queryKey: ['sdo-reports'] });
    },
    onError: (err) => setActionError(sanitizeOpsError(err, 'Không thể mở kỳ báo cáo mới.')),
  });

  const lockMutation = useMutation({
    mutationFn: () => {
      const p = detailQuery.data?.period;
      if (!p) throw new Error('Chưa tải kỳ báo cáo.');
      return sdoReportApi.lockPeriod(p.id, p.version);
    },
    onSuccess: () => {
      setActionError(null);
      void message.success('Đã khóa kỳ báo cáo & lưu cứng snapshot 4 biểu thống kê.');
      void queryClient.invalidateQueries({ queryKey: ['sdo-reports'] });
    },
    onError: (err) => setActionError(sanitizeOpsError(err, 'Không thể khóa kỳ báo cáo.')),
  });

  const handleExport = async (reportCode?: string) => {
    if (!activePeriod) return;
    setExportingCode(reportCode ?? 'ALL');
    setActionError(null);
    try {
      const res = await sdoReportApi.exportXlsx(activePeriod.id, reportCode);
      void message.success(`Đã xuất tệp Excel thống kê: ${res.filename}`);
    } catch (err) {
      setActionError(sanitizeOpsError(err, 'Không thể xuất tệp Excel báo cáo Sở GD&ĐT.'));
    } finally {
      setExportingCode(null);
    }
  };

  if (!canManage) {
    return (
      <div data-testid="sdo-reports-access-denied">
        <UnifiedAccessResult
          status="403"
          title="403 — Không có quyền truy cập"
          subTitle="Phân hệ Báo cáo thống kê gửi Sở GD&ĐT (TT03/2024 & TT25/2024) chỉ dành cho Ban Giám hiệu và Giáo vụ."
        />
      </div>
    );
  }

  const periodDetail = detailQuery.data;
  const reports: SdoReportFormDto[] = periodDetail?.reports ?? [];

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
            <FileSpreadsheet size={24} />
            Báo cáo thống kê gửi Sở GD&ĐT (04 biểu tổng hợp)
          </Typography.Title>
          <Typography.Text type="secondary">
            Đối chiếu Thông tư 03/2024/TT-BGDĐT & Thông tư 25/2024/TT-BGDĐT — tổng hợp nội bộ không lộ danh tính cá nhân, khóa snapshot và xuất Excel (.xlsx).
          </Typography.Text>
        </div>

        <Space wrap>
          {periods.length > 0 && (
            <Select
              aria-label="Chọn kỳ báo cáo Sở"
              style={{ width: 290, maxWidth: '100%' }}
              value={activePeriod?.id}
              onChange={setSelectedPeriodId}
              options={periods.map((p) => ({
                value: p.id,
                label: `${p.title} (${safeLabel(p.statusLabel, STATUS_LABELS, p.status)})`,
              }))}
            />
          )}
          <Button
            icon={<Plus size={15} />}
            onClick={() => {
              const cur = (yearsQuery.data ?? []).find((y) => y.isCurrent) ?? yearsQuery.data?.[0];
              form.setFieldsValue({
                yearId: cur?.id,
                kind: 'MID_YEAR',
                asOfDate: new Date().toISOString().slice(0, 10),
              });
              setCreateOpen(true);
            }}
          >
            Mở kỳ báo cáo
          </Button>
          {activePeriod && (
            <Button
              data-testid="sdo-export-all-xlsx-btn"
              type="primary"
              icon={<Download size={15} />}
              loading={exportingCode === 'ALL'}
              onClick={() => void handleExport()}
            >
              Xuất trọn bộ 4 biểu (.xlsx)
            </Button>
          )}
        </Space>
      </div>

      {periodsQuery.error && (
        <UnifiedErrorAlert
          title="Không thể tải danh sách kỳ báo cáo Sở GD&ĐT"
          error={periodsQuery.error}
          onRetry={() => void periodsQuery.refetch()}
        />
      )}

      {actionError && (
        <Alert type="error" showIcon closable onClose={() => setActionError(null)} message={actionError} />
      )}

      <Row gutter={[12, 12]}>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic title="Tổng kỳ báo cáo" value={summary?.periods ?? 0} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic title="Kỳ đang mở" value={summary?.open ?? 0} valueStyle={{ color: '#0284C7' }} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic
              title="Kỳ đã khóa snapshot"
              value={summary?.locked ?? 0}
              valueStyle={{ color: '#15803D' }}
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic title="Số biểu mẫu tổng hợp" value={summary?.forms ?? 4} suffix="biểu" />
          </Card>
        </Col>
      </Row>

      {periodDetail && (
        <Card
          size="small"
          style={{
            border: '1px solid #BFDBFE',
            background: 'linear-gradient(135deg, #F8FAFC 0%, #EFF6FF 100%)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <Space wrap>
              <strong style={{ color: '#173B5B' }}>{periodDetail.period.title}</strong>
              <Tag color={periodDetail.period.status === 'LOCKED' ? 'success' : 'processing'}>
                {safeLabel(periodDetail.period.statusLabel, STATUS_LABELS, periodDetail.period.status)}
              </Tag>
              <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                Loại kỳ: <strong>{safeLabel(periodDetail.period.kindLabel, KIND_LABELS, periodDetail.period.kind)}</strong> · Chốt số liệu ngày{' '}
                <strong>{formatDateVi(periodDetail.period.asOfDate)}</strong>
                {periodDetail.period.lockedAt
                  ? ` · Đã khóa lúc ${formatDateTimeVi(periodDetail.period.lockedAt)}`
                  : ''}
              </Typography.Text>
            </Space>

            {canLock && periodDetail.period.status === 'OPEN' && (
              <Popconfirm
                title="Khóa kỳ báo cáo này và đóng băng snapshot 4 biểu?"
                okText="Khóa kỳ"
                cancelText="Hủy"
                onConfirm={() => lockMutation.mutate()}
              >
                <Button size="small" type="primary" danger icon={<Lock size={13} />} loading={lockMutation.isPending}>
                  Khóa kỳ & Lưu snapshot
                </Button>
              </Popconfirm>
            )}
          </div>
        </Card>
      )}

      {reports.length > 0 && (
        <Tabs
          items={reports.map((rep) => ({
            key: rep.code,
            label: `${rep.label} (${rep.rows.length})`,
            children: (
              <Card
                size="small"
                title={rep.label}
                extra={
                  <Space wrap>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      Ngày số liệu: {formatDateVi(rep.asOfDate)} · Nguồn: {rep.source}
                    </Typography.Text>
                    <Button
                      size="small"
                      icon={<Download size={13} />}
                      loading={exportingCode === rep.code}
                      onClick={() => void handleExport(rep.code)}
                    >
                      Xuất riêng biểu này (.xlsx)
                    </Button>
                  </Space>
                }
              >
                <Table<Record<string, unknown>>
                  rowKey="_rowKey"
                  size="small"
                  bordered
                  loading={detailQuery.isLoading}
                  pagination={false}
                  scroll={{ x: 640 }}
                  dataSource={rep.rows.map((r, i) => ({ ...r, _rowKey: `${rep.code}-${i}` }))}
                  columns={rep.columns.map((col) => ({
                    title: col.label,
                    key: col.key,
                    render: (_, row) => renderReportCell(row, col.key),
                  }))}
                />
                {rep.notes.length > 0 && (
                  <Alert
                    type="info"
                    showIcon
                    style={{ marginTop: 12 }}
                    message="Ghi chú nguồn dữ liệu tổng hợp"
                    description={rep.notes.join(' ')}
                  />
                )}
              </Card>
            ),
          }))}
        />
      )}

      <Modal
        open={createOpen}
        title="Mở kỳ báo cáo thống kê gửi Sở GD&ĐT mới"
        okText="Tạo kỳ báo cáo"
        cancelText="Hủy"
        confirmLoading={createMutation.isPending}
        onCancel={() => setCreateOpen(false)}
        onOk={() => void form.submit()}
        destroyOnHidden
      >
        <Form<CreateSdoPeriodRequest>
          form={form}
          layout="vertical"
          onFinish={(vals) => createMutation.mutate(vals)}
        >
          <Form.Item name="yearId" label="Năm học" rules={[{ required: true }]}>
            <Select
              options={(yearsQuery.data ?? []).map((y) => ({ value: y.id, label: y.name }))}
            />
          </Form.Item>
          <Form.Item name="title" label="Tên kỳ báo cáo" rules={[{ required: true }]}>
            <Input placeholder="VD: Báo cáo thống kê đầu năm học 2026–2027" />
          </Form.Item>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="kind" label="Loại kỳ" rules={[{ required: true }]}>
                <Select
                  options={Object.entries(KIND_LABELS).map(([value, label]) => ({ value, label }))}
                />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="asOfDate" label="Ngày chốt số liệu" rules={[{ required: true }]}>
                <Input type="date" />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>
    </Space>
  );
};
