import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App as AntdApp,
  Button,
  Card,
  Col,
  Empty,
  Input,
  Row,
  Segmented,
  Select,
  Space,
  Statistic,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  BellRing,
  CheckCircle2,
  CloudDownload,
  Download,
  FileSpreadsheet,
  Newspaper,
  RefreshCw,
  Search,
  Upload,
} from 'lucide-react';
import { ExcelImportModal } from '@/features/diem/ExcelImportModal';
import { admissionApi } from './api';
import {
  APPLICATION_STATUS_COLORS,
  APPLICATION_STATUS_LABELS,
  SYNC_STATUS_COLORS,
  formatApplicationStatus,
  formatDateTimeVi,
  formatDateVi,
  formatGender,
  formatScore,
  formatSyncStatus,
} from './labels';
import type {
  AdmissionApplication,
  AdmissionApplicationStatus,
  AdmissionCampaign,
  AdmissionImportPreviewDto,
  AdmissionSyncLog,
} from './types';

export interface AdmissionSourcePanelProps {
  campaign: AdmissionCampaign;
  canImportOrSync: boolean;
  onCampaignChanged: () => void;
}

type SourceTabMode = 'EXCEL' | 'API';

export const AdmissionSourcePanel: React.FC<AdmissionSourcePanelProps> = ({
  campaign,
  canImportOrSync,
  onCampaignChanged,
}) => {
  const { message } = AntdApp.useApp();
  const queryClient = useQueryClient();

  const [sourceMode, setSourceMode] = useState<SourceTabMode>('EXCEL');
  const [excelModalOpen, setExcelModalOpen] = useState(false);
  const [downloadingTpl, setDownloadingTpl] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState<AdmissionApplicationStatus | ''>('');

  const syncLogsQuery = useQuery({
    queryKey: ['admission-sync-logs', campaign.id],
    queryFn: () => admissionApi.listSyncLogs(campaign.id),
  });

  const applicationsQuery = useQuery({
    queryKey: ['admission-applications', campaign.id, searchText, statusFilter],
    queryFn: () =>
      admissionApi.listApplications(campaign.id, {
        q: searchText,
        status: statusFilter,
      }),
  });

  const syncDeptMutation = useMutation({
    mutationFn: () => admissionApi.syncFromDepartmentApi(campaign.id),
    onSuccess: (res) => {
      const dupText =
        res.duplicates > 0 ? `, bỏ qua ${res.duplicates} hồ sơ trùng mã/SBD` : '';
      void message.success(
        `Đồng bộ API nguồn Sở hoàn tất: thêm mới +${res.inserted} hồ sơ${dupText}.`
      );
      void queryClient.invalidateQueries({ queryKey: ['admission-sync-logs', campaign.id] });
      void queryClient.invalidateQueries({ queryKey: ['admission-applications', campaign.id] });
      onCampaignChanged();
    },
    onError: (err) => {
      void message.error(
        err instanceof Error
          ? err.message
          : 'Không thể đồng bộ dữ liệu từ AdmissionSource API (kiểm tra cấu hình ADMISSION_SOURCE_URL).'
      );
    },
  });

  const queueNotificationsMutation = useMutation({
    mutationFn: () => admissionApi.queueLookupNotifications(campaign.id),
    onSuccess: (res) => {
      void message.success(
        `Đã đưa ${res.queued} thông báo mã tra cứu vào hàng đợi gửi phụ huynh/thí sinh.`
      );
    },
    onError: (err) => {
      void message.error(
        err instanceof Error ? err.message : 'Không thể xếp hàng đợi thông báo mã tra cứu.'
      );
    },
  });

  const syncNewsMutation = useMutation({
    mutationFn: () => admissionApi.syncPublicNews(),
    onSuccess: () => {
      void message.success('Đã làm mới tin tuyển sinh công khai từ nguồn Sở GD&ĐT (K1).');
    },
    onError: (err) => {
      void message.error(
        err instanceof Error ? err.message : 'Không thể làm mới tin công khai Sở GD&ĐT.'
      );
    },
  });

  const reloadAllAfterImport = () => {
    void queryClient.invalidateQueries({ queryKey: ['admission-sync-logs', campaign.id] });
    void queryClient.invalidateQueries({ queryKey: ['admission-applications', campaign.id] });
    onCampaignChanged();
  };

  const handleDownloadTemplate = async (sample: boolean) => {
    setDownloadingTpl(true);
    try {
      await admissionApi.downloadImportTemplateExcel(campaign.id, sample);
      void message.success(
        sample
          ? 'Đã tải tệp mẫu giả lập 2027 (.xlsx) khớp dữ liệu Máy chủ Sở.'
          : 'Đã tải tệp mẫu rỗng danh sách trúng tuyển lớp 10 (.xlsx).'
      );
    } catch (err) {
      void message.error(
        err instanceof Error ? err.message : 'Không thể tải tệp mẫu Excel từ máy chủ.'
      );
    } finally {
      setDownloadingTpl(false);
    }
  };

  const syncLogs = syncLogsQuery.data ?? [];
  const applications = applicationsQuery.data ?? [];
  const isCompleted = campaign.status === 'COMPLETED';
  const totalAdmitted = campaign.counts?.total ?? applications.length;
  const confirmedCount =
    campaign.counts?.confirmed ?? applications.filter((a) => Boolean(a.confirmedAt)).length;

  const logColumns: ColumnsType<AdmissionSyncLog> = [
    {
      title: 'Thời điểm thực hiện',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 165,
      render: (val: string) => formatDateTimeVi(val),
    },
    {
      title: 'Nguồn tiếp nhận',
      dataIndex: 'source',
      key: 'source',
      width: 210,
      render: (src: string) => {
        const upper = (src ?? '').trim().toUpperCase();
        const label =
          upper === 'EXCEL'
            ? 'Tệp Excel (.xlsx)'
            : upper === 'ADMISSION_MOCK_API' || upper === 'MOCK_API' || upper === 'MOCK'
              ? 'API Máy chủ Sở (giả lập)'
              : upper === 'API' || upper === 'ADMISSION_SOURCE_API' || upper === 'DEPARTMENT_API'
                ? 'API Máy chủ Sở'
                : /^[A-Z0-9_]+$/.test(upper)
                  ? 'Nguồn đồng bộ Sở'
                  : src;
        return <Tag color="geekblue">{label}</Tag>;
      },
    },
    {
      title: 'Đã thêm mới',
      dataIndex: 'inserted',
      key: 'inserted',
      width: 115,
      align: 'right',
      render: (n: number) => <strong style={{ color: '#15803D' }}>+{n}</strong>,
    },
    {
      title: 'Bỏ qua trùng',
      dataIndex: 'duplicates',
      key: 'duplicates',
      width: 120,
      align: 'right',
      render: (n: number) => (n > 0 ? <Tag color="orange">{n} trùng</Tag> : '0'),
    },
    {
      title: 'Trạng thái',
      key: 'status',
      width: 195,
      render: (_, row) => (
        <Tag color={SYNC_STATUS_COLORS[row.status] ?? 'default'}>
          {formatSyncStatus(row.status, row.statusLabel)}
        </Tag>
      ),
    },
    {
      title: 'Thông báo chi tiết',
      dataIndex: 'message',
      key: 'message',
      render: (msg: string | null | undefined) => msg || '—',
    },
  ];

  const applicationColumns: ColumnsType<AdmissionApplication> = [
    {
      title: 'Mã hồ sơ / SBD',
      key: 'codes',
      width: 165,
      render: (_, r) => (
        <div>
          <code>{r.applicationCode}</code>
          <div style={{ fontSize: 12, color: '#64748B' }}>SBD: {r.examNumber}</div>
        </div>
      ),
    },
    {
      title: 'Họ và tên thí sinh',
      dataIndex: 'fullName',
      key: 'fullName',
      width: 195,
      render: (name: string, r) => (
        <div>
          <strong>{name}</strong>
          <div style={{ fontSize: 12, color: '#64748B' }}>
            {formatDateVi(r.birthDate)} · {formatGender(r.gender)}
          </div>
        </div>
      ),
    },
    {
      title: 'Trường THCS',
      dataIndex: 'middleSchool',
      key: 'middleSchool',
      width: 190,
    },
    {
      title: 'Điểm thi (Toán · Văn · NN)',
      key: 'scores',
      width: 205,
      align: 'center',
      render: (_, r) => (
        <div>
          <strong>Tổng: {formatScore(r.totalScore)}</strong>
          <div style={{ fontSize: 12, color: '#475569' }}>
            T {formatScore(r.mathScore)} · V {formatScore(r.literatureScore)} · NN{' '}
            {formatScore(r.languageScore)}
          </div>
        </div>
      ),
    },
    {
      title: 'Nguyện vọng TT',
      dataIndex: 'winningPreference',
      key: 'winningPreference',
      width: 120,
      align: 'center',
      render: (w: number) => <Tag color="blue">Nguyện vọng {w}</Tag>,
    },
    {
      title: 'Xác nhận trực tuyến',
      dataIndex: 'confirmedAt',
      key: 'confirmedAt',
      width: 165,
      render: (val: string | null | undefined) =>
        val ? (
          <Tag color="cyan">{formatDateTimeVi(val)}</Tag>
        ) : (
          <Typography.Text type="secondary">Chưa xác nhận</Typography.Text>
        ),
    },
    {
      title: 'Trạng thái tiếp nhận',
      key: 'status',
      width: 220,
      render: (_, row) => (
        <Tag color={APPLICATION_STATUS_COLORS[row.status] ?? 'default'}>
          {formatApplicationStatus(row.status, row.statusLabel)}
        </Tag>
      ),
    },
  ];

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Card
        title="Bước 2 — Nguồn danh sách trúng tuyển lớp 10 (Excel & Bộ kết nối K2)"
        extra={
          <Segmented
            aria-label="Chọn chế độ nguồn danh sách trúng tuyển"
            value={sourceMode}
            onChange={(val) => setSourceMode(val as SourceTabMode)}
            options={[
              { label: 'Chế độ 1: Tệp Excel (.xlsx)', value: 'EXCEL' },
              { label: 'Chế độ 2: API Máy chủ Sở (K2)', value: 'API' },
            ]}
          />
        }
      >
        <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
          <Col xs={12} md={6}>
            <Statistic title="Chỉ tiêu đợt tuyển" value={campaign.quota} suffix="HS" />
          </Col>
          <Col xs={12} md={6}>
            <Statistic title="Đã nạp trúng tuyển" value={totalAdmitted} suffix="HS" />
          </Col>
          <Col xs={12} md={6}>
            <Statistic
              title="Đã xác nhận trực tuyến"
              value={confirmedCount}
              valueStyle={{ color: '#0284C7' }}
            />
          </Col>
          <Col xs={12} md={6}>
            <Statistic title="Số lần nhập / đồng bộ" value={syncLogs.length} suffix="lượt" />
          </Col>
        </Row>

        {sourceMode === 'EXCEL' ? (
          <div
            style={{
              padding: 16,
              background: '#F8FAFC',
              border: '1px solid #CBD5E1',
              borderRadius: 8,
            }}
          >
            <Space direction="vertical" size={10} style={{ width: '100%' }}>
              <Space wrap>
                <FileSpreadsheet size={18} color="#15803D" />
                <Typography.Text strong>
                  Nhập danh sách trúng tuyển từ tệp Excel do Sở GD&ĐT cung cấp (.xlsx ≤ 5 MB)
                </Typography.Text>
                <Tag color="green">Kiểm tra SHA-256 & lỗi từng dòng trước khi ghi</Tag>
              </Space>
              <Typography.Text type="secondary">
                Hệ thống kiểm tra tự động trùng Mã hồ sơ / Số báo danh, ngày sinh, thang điểm và định dạng tiêu đề chuẩn. Chỉ khi 100% dòng hợp lệ mới ghi nhận hồ sơ trạng thái Trúng tuyển.
              </Typography.Text>
              <Space wrap>
                <Button
                  icon={<Download size={15} />}
                  loading={downloadingTpl}
                  onClick={() => void handleDownloadTemplate(false)}
                >
                  Tải file mẫu (.xlsx)
                </Button>
                {campaign.demo && (
                  <Button
                    icon={<Download size={15} />}
                    loading={downloadingTpl}
                    onClick={() => void handleDownloadTemplate(true)}
                  >
                    Tải file mẫu giả lập 2027
                  </Button>
                )}
                {canImportOrSync && !isCompleted && (
                  <Button
                    type="primary"
                    icon={<Upload size={15} />}
                    onClick={() => setExcelModalOpen(true)}
                  >
                    Nhập danh sách trúng tuyển từ Excel
                  </Button>
                )}
              </Space>
            </Space>
          </div>
        ) : (
          <div
            style={{
              padding: 16,
              background: '#EFF6FF',
              border: '1px solid #BFDBFE',
              borderRadius: 8,
            }}
          >
            <Space direction="vertical" size={10} style={{ width: '100%' }}>
              <Space wrap>
                <CloudDownload size={18} color="#1D4ED8" />
                <Typography.Text strong>
                  Đồng bộ trực tiếp qua AdmissionSource API (K2 — Chống nhập trùng Mã hồ sơ & SBD)
                </Typography.Text>
                <Tag color="cyan">Khớp 100% dữ liệu với tệp Excel mẫu</Tag>
              </Space>

              <Typography.Text type="secondary">
                Kết nối trực tiếp tới nguồn dữ liệu trúng tuyển của Sở GD&amp;ĐT đã cấu hình trên máy chủ (đồng bộ lặp lại tự động đếm và bỏ qua bản ghi trùng, không tạo hồ sơ trùng).
              </Typography.Text>

              {canImportOrSync && !isCompleted && (
                <Space wrap>
                  <Button
                    type="primary"
                    icon={<RefreshCw size={15} />}
                    loading={syncDeptMutation.isPending}
                    onClick={() => syncDeptMutation.mutate()}
                  >
                    Đồng bộ từ Máy chủ Sở
                  </Button>
                </Space>
              )}
            </Space>
          </div>
        )}

        {canImportOrSync && (
          <Space wrap style={{ marginTop: 12 }}>
            {!isCompleted && (
              <Button
                icon={<BellRing size={15} />}
                loading={queueNotificationsMutation.isPending}
                onClick={() => queueNotificationsMutation.mutate()}
              >
                Gửi thông báo mã tra cứu (hàng đợi)
              </Button>
            )}
            <Button
              icon={<Newspaper size={15} />}
              loading={syncNewsMutation.isPending}
              onClick={() => syncNewsMutation.mutate()}
            >
              Làm mới tin tuyển sinh Sở (K1)
            </Button>
          </Space>
        )}
      </Card>

      <Card
        size="small"
        title="Nhật ký các lần nhập tệp Excel & đồng bộ API Máy chủ Sở"
        extra={
          <Tag icon={<CheckCircle2 size={12} style={{ marginRight: 4 }} />} color="blue">
            Chống ghi trùng Mã hồ sơ / SBD tự động
          </Tag>
        }
      >
        <Table<AdmissionSyncLog>
          rowKey="id"
          size="small"
          loading={syncLogsQuery.isLoading}
          pagination={{ pageSize: 5, showSizeChanger: false }}
          scroll={{ x: 820 }}
          columns={logColumns}
          dataSource={syncLogs}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="Chưa có lượt nhập Excel hoặc đồng bộ API nào trong đợt này"
              />
            ),
          }}
        />
      </Card>

      <Card
        size="small"
        title={`Danh sách hồ sơ trúng tuyển trong đợt (${applications.length} thí sinh)`}
        extra={
          <Space wrap>
            <Input
              allowClear
              aria-label="Tìm thí sinh trúng tuyển"
              placeholder="Tìm tên, mã hồ sơ, SBD, THCS..."
              prefix={<Search size={14} />}
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              style={{ width: 250 }}
            />
            <Select
              aria-label="Lọc trạng thái hồ sơ trúng tuyển"
              style={{ width: 230 }}
              value={statusFilter}
              onChange={(val) => setStatusFilter(val)}
              options={[
                { value: '', label: 'Tất cả trạng thái hồ sơ' },
                ...(Object.keys(APPLICATION_STATUS_LABELS) as AdmissionApplicationStatus[]).map(
                  (st) => ({
                    value: st,
                    label: APPLICATION_STATUS_LABELS[st],
                  })
                ),
              ]}
            />
          </Space>
        }
      >
        {applicationsQuery.error && (
          <Alert
            type="error"
            showIcon
            style={{ marginBottom: 12 }}
            message="Không thể tải danh sách hồ sơ trúng tuyển"
            description={
              applicationsQuery.error instanceof Error
                ? applicationsQuery.error.message
                : 'Lỗi truy vấn danh sách thí sinh.'
            }
          />
        )}

        <Table<AdmissionApplication>
          rowKey="id"
          size="small"
          bordered
          loading={applicationsQuery.isLoading}
          scroll={{ x: 1020 }}
          columns={applicationColumns}
          dataSource={applications}
          pagination={{ pageSize: 20, showSizeChanger: false }}
          locale={{ emptyText: 'Chưa có hồ sơ trúng tuyển nào phù hợp bộ lọc' }}
        />
      </Card>

      <ExcelImportModal<AdmissionImportPreviewDto>
        open={excelModalOpen}
        title={`Nhập danh sách trúng tuyển lớp 10 — Khóa ${campaign.intakeYear}`}
        subtitle="Tải lên tệp .xlsx danh sách trúng tuyển do Sở GD&ĐT cung cấp. Hệ thống kiểm tra trùng SBD/Mã hồ sơ, ngày sinh và điểm thi trước khi tạo hồ sơ."
        identifierColumnTitle="Mã hồ sơ / SBD"
        labelColumnTitle="Họ tên thí sinh"
        summaryColumnTitle="Kiểm tra định dạng"
        onDownloadTemplate={() =>
          admissionApi.downloadImportTemplateExcel(campaign.id, campaign.demo).then(() => undefined)
        }
        onPreview={(file) => admissionApi.previewImportExcel(campaign.id, file)}
        onConfirm={(file, preview) => admissionApi.confirmImportExcel(campaign.id, file, preview)}
        onClose={() => setExcelModalOpen(false)}
        onSuccessReload={reloadAllAfterImport}
      />
    </Space>
  );
};
