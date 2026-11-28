import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App as AntdApp,
  Button,
  Card,
  Checkbox,
  Col,
  Descriptions,
  Input,
  Modal,
  Popconfirm,
  Radio,
  Row,
  Select,
  Space,
  Statistic,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { CheckSquare, ClipboardCheck, ClockAlert, Search, UserCheck, UserX } from 'lucide-react';
import { admissionApi } from './api';
import {
  APPLICATION_STATUS_COLORS,
  APPLICATION_STATUS_LABELS,
  CHECKLIST_ITEM_LABELS,
  DECLINE_REASON_SUGGESTIONS,
  formatApplicationStatus,
  formatDateTimeVi,
  formatDateVi,
  formatScore,
} from './labels';
import type {
  AdmissionApplication,
  AdmissionApplicationStatus,
  AdmissionCampaign,
  UpdateEnrollmentPayload,
} from './types';

export interface EnrollmentChecklistPanelProps {
  campaign: AdmissionCampaign;
  canVerifyChecklist: boolean;
  onCampaignChanged: () => void;
}

function countVerifiedItems(app: AdmissionApplication): number {
  const c = app.checklist;
  return [c?.transcript, c?.birthCertificate, c?.graduationCertificate, c?.photo].filter(Boolean)
    .length;
}

export const EnrollmentChecklistPanel: React.FC<EnrollmentChecklistPanelProps> = ({
  campaign,
  canVerifyChecklist,
  onCampaignChanged,
}) => {
  const { message } = AntdApp.useApp();
  const queryClient = useQueryClient();

  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState<AdmissionApplicationStatus | ''>('');

  const [editingApp, setEditingApp] = useState<AdmissionApplication | null>(null);
  const [transcript, setTranscript] = useState(false);
  const [birthCertificate, setBirthCertificate] = useState(false);
  const [graduationCertificate, setGraduationCertificate] = useState(false);
  const [photo, setPhoto] = useState(false);
  const [targetStatus, setTargetStatus] = useState<AdmissionApplicationStatus>('DA_NHAP_HOC');
  const [reason, setReason] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const applicationsQuery = useQuery({
    queryKey: ['admission-checklist-applications', campaign.id, searchText, statusFilter],
    queryFn: () =>
      admissionApi.listApplications(campaign.id, {
        q: searchText,
        status: statusFilter,
      }),
  });

  const openChecklistModal = (app: AdmissionApplication) => {
    setEditingApp(app);
    setTranscript(Boolean(app.checklist?.transcript));
    setBirthCertificate(Boolean(app.checklist?.birthCertificate));
    setGraduationCertificate(Boolean(app.checklist?.graduationCertificate));
    setPhoto(Boolean(app.checklist?.photo));
    setTargetStatus(app.status === 'KHONG_NHAP_HOC' ? 'KHONG_NHAP_HOC' : 'DA_NHAP_HOC');
    setReason(app.reason ?? '');
    setValidationError(null);
  };

  const updateEnrollmentMutation = useMutation({
    mutationFn: ({
      applicationId,
      payload,
    }: {
      applicationId: number;
      payload: UpdateEnrollmentPayload;
    }) => admissionApi.updateApplicationEnrollment(campaign.id, applicationId, payload),
    onSuccess: (updated) => {
      void message.success(
        `Đã cập nhật hồ sơ thí sinh ${updated.fullName}: ${formatApplicationStatus(updated.status, updated.statusLabel)}.`
      );
      setEditingApp(null);
      void queryClient.invalidateQueries({
        queryKey: ['admission-checklist-applications', campaign.id],
      });
      void queryClient.invalidateQueries({ queryKey: ['admission-applications', campaign.id] });
      onCampaignChanged();
    },
    onError: (err) => {
      setValidationError(
        err instanceof Error ? err.message : 'Không thể lưu trạng thái tiếp nhận hồ sơ.'
      );
    },
  });

  const closeEnrollmentMutation = useMutation({
    mutationFn: () => admissionApi.closeEnrollment(campaign.id),
    onSuccess: (res) => {
      void message.success(
        `Đã chốt hạn xác nhận nhập học: chuyển ${res.updated} hồ sơ chưa xác nhận sang Không nhập học.`
      );
      void queryClient.invalidateQueries({
        queryKey: ['admission-checklist-applications', campaign.id],
      });
      void queryClient.invalidateQueries({ queryKey: ['admission-applications', campaign.id] });
      onCampaignChanged();
    },
    onError: (err) => {
      void message.error(
        err instanceof Error ? err.message : 'Chưa thể chốt hạn xác nhận nhập học.'
      );
    },
  });

  const handleSaveChecklist = () => {
    if (!editingApp) return;
    setValidationError(null);

    const allChecked = transcript && birthCertificate && graduationCertificate && photo;

    if (targetStatus === 'DA_NHAP_HOC' && !allChecked) {
      setValidationError(
        'Đủ 4 loại giấy tờ bắt buộc mới được chuyển sang trạng thái Đã nhập học chính thức.'
      );
      return;
    }

    if (targetStatus === 'KHONG_NHAP_HOC' && !reason.trim()) {
      setValidationError(
        'Bắt buộc ghi rõ lý do không nhập học hoặc rút hồ sơ (ví dụ: nhập học trường khác, quá hạn xác nhận...).'
      );
      return;
    }

    updateEnrollmentMutation.mutate({
      applicationId: editingApp.id,
      payload: {
        status: targetStatus,
        reason: targetStatus === 'KHONG_NHAP_HOC' ? reason.trim() : reason.trim() || null,
        checklist: {
          transcript,
          birthCertificate,
          graduationCertificate,
          photo,
        },
      },
    });
  };

  const applications = applicationsQuery.data ?? [];
  const isCompleted = campaign.status === 'COMPLETED';
  const totalAdmitted = campaign.counts?.total ?? applications.length;
  const enrolledCount =
    campaign.counts?.DA_NHAP_HOC ??
    applications.filter((a) => a.status === 'DA_NHAP_HOC').length;
  const declinedCount =
    campaign.counts?.KHONG_NHAP_HOC ??
    applications.filter((a) => a.status === 'KHONG_NHAP_HOC').length;
  const pendingCount =
    campaign.counts?.TRUNG_TUYEN ??
    applications.filter((a) => a.status === 'TRUNG_TUYEN').length;

  const columns: ColumnsType<AdmissionApplication> = [
    {
      title: 'Mã hồ sơ / SBD',
      key: 'code',
      width: 155,
      render: (_, r) => (
        <div>
          <code>{r.applicationCode}</code>
          <div style={{ fontSize: 12, color: '#64748B' }}>SBD: {r.examNumber}</div>
        </div>
      ),
    },
    {
      title: 'Thí sinh trúng tuyển',
      key: 'student',
      width: 205,
      render: (_, r) => (
        <div>
          <strong>{r.fullName}</strong>
          <div style={{ fontSize: 12, color: '#64748B' }}>
            {formatDateVi(r.birthDate)} · Tổng điểm {formatScore(r.totalScore)}
          </div>
        </div>
      ),
    },
    {
      title: 'Xác nhận trực tuyến',
      key: 'online',
      width: 175,
      render: (_, r) =>
        r.confirmedAt ? (
          <Tag color="cyan">Đã XN: {formatDateTimeVi(r.confirmedAt)}</Tag>
        ) : (
          <Typography.Text type="secondary">Chưa xác nhận online</Typography.Text>
        ),
    },
    {
      title: 'Hồ sơ giấy (4 mục)',
      key: 'checklist',
      width: 185,
      render: (_, r) => {
        const done = countVerifiedItems(r);
        return (
          <Tag color={done === 4 ? 'success' : done > 0 ? 'processing' : 'default'}>
            Đã thu {done}/4 giấy tờ
          </Tag>
        );
      },
    },
    {
      title: 'Trạng thái & Lý do',
      key: 'status',
      width: 255,
      render: (_, r) => (
        <div>
          <Tag color={APPLICATION_STATUS_COLORS[r.status] ?? 'default'}>
            {formatApplicationStatus(r.status, r.statusLabel)}
          </Tag>
          {r.status === 'KHONG_NHAP_HOC' && r.reason && (
            <div style={{ fontSize: 12, color: '#DC2626', marginTop: 4 }}>Lý do: {r.reason}</div>
          )}
        </div>
      ),
    },
    {
      title: 'Thao tác',
      key: 'action',
      width: 150,
      align: 'center',
      render: (_, r) =>
        canVerifyChecklist && !isCompleted ? (
          <Button
            size="small"
            type={r.status === 'DA_NHAP_HOC' ? 'default' : 'primary'}
            icon={<ClipboardCheck size={14} />}
            onClick={() => openChecklistModal(r)}
          >
            Kiểm hồ sơ
          </Button>
        ) : (
          <Typography.Text type="secondary">Chỉ xem</Typography.Text>
        ),
    },
  ];

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Card
        title="Bước 3 — Xác nhận nhập học & Tiếp nhận hồ sơ giấy tại trường"
        extra={
          canVerifyChecklist &&
          !isCompleted && (
            <Popconfirm
              title="Chốt hạn xác nhận nhập học?"
              description="Các hồ sơ chưa xác nhận sau hạn sẽ được đánh dấu Không nhập học và ghi rõ lý do quá hạn."
              okText="Chốt hạn nhập học"
              cancelText="Đóng"
              onConfirm={() => closeEnrollmentMutation.mutate()}
            >
              <Button
                danger
                icon={<ClockAlert size={15} />}
                loading={closeEnrollmentMutation.isPending}
              >
                Chốt hạn xác nhận nhập học
              </Button>
            </Popconfirm>
          )
        }
      >
        <Row gutter={[16, 16]}>
          <Col xs={12} md={6}>
            <Statistic title="Tổng trúng tuyển" value={totalAdmitted} suffix="HS" />
          </Col>
          <Col xs={12} md={6}>
            <Statistic
              title="Đã nhập học chính thức"
              value={enrolledCount}
              suffix="HS"
              valueStyle={{ color: '#15803D' }}
            />
          </Col>
          <Col xs={12} md={6}>
            <Statistic
              title="Không nhập học / Rút hồ sơ"
              value={declinedCount}
              suffix="HS"
              valueStyle={{ color: '#DC2626' }}
            />
          </Col>
          <Col xs={12} md={6}>
            <Statistic
              title="Đang chờ hoàn tất hồ sơ"
              value={pendingCount}
              suffix="HS"
              valueStyle={{ color: '#D97706' }}
            />
          </Col>
        </Row>

        <Alert
          type="info"
          showIcon
          style={{ marginTop: 14 }}
          message={`Thời hạn xác nhận nhập học: ${formatDateTimeVi(campaign.enrollmentDeadline)}`}
          description="Xác nhận ý định trực tuyến (qua Mã tra cứu) và nộp hồ sơ giấy là hai bước tách biệt. Giáo vụ chỉ chuyển sang Đã nhập học chính thức khi đã thu đủ 4 loại giấy tờ."
        />
      </Card>

      <Card
        size="small"
        title="Danh sách đối chiếu hồ sơ giấy & quyết định tiếp nhận"
        extra={
          <Space wrap>
            <Input
              allowClear
              aria-label="Tìm thí sinh kiểm hồ sơ"
              placeholder="Tìm họ tên, mã hồ sơ, SBD..."
              prefix={<Search size={14} />}
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              style={{ width: 240 }}
            />
            <Select
              aria-label="Lọc trạng thái tiếp nhận hồ sơ"
              style={{ width: 235 }}
              value={statusFilter}
              onChange={(val) => setStatusFilter(val)}
              options={[
                { value: '', label: 'Tất cả trạng thái tiếp nhận' },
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
        <Table<AdmissionApplication>
          rowKey="id"
          size="small"
          bordered
          loading={applicationsQuery.isLoading}
          scroll={{ x: 960 }}
          columns={columns}
          dataSource={applications}
          pagination={{ pageSize: 20, showSizeChanger: false }}
          locale={{ emptyText: 'Không có hồ sơ thí sinh nào' }}
        />
      </Card>

      <Modal
        open={!!editingApp}
        title={
          editingApp
            ? `Kiểm tra hồ sơ nhập học — ${editingApp.fullName} (${editingApp.applicationCode})`
            : 'Kiểm tra hồ sơ nhập học'
        }
        width={680}
        onCancel={() => setEditingApp(null)}
        onOk={handleSaveChecklist}
        okText="Lưu kết quả tiếp nhận"
        cancelText="Đóng"
        confirmLoading={updateEnrollmentMutation.isPending}
        destroyOnHidden
      >
        {editingApp && (
          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            <Descriptions size="small" bordered column={2}>
              <Descriptions.Item label="Số báo danh">{editingApp.examNumber}</Descriptions.Item>
              <Descriptions.Item label="Tổng điểm xét tuyển">
                <strong>{formatScore(editingApp.totalScore)}</strong>
              </Descriptions.Item>
              <Descriptions.Item label="Trường THCS">{editingApp.middleSchool}</Descriptions.Item>
              <Descriptions.Item label="Xác nhận trực tuyến">
                {editingApp.confirmedAt
                  ? formatDateTimeVi(editingApp.confirmedAt)
                  : 'Chưa xác nhận'}
              </Descriptions.Item>
            </Descriptions>

            <div
              style={{
                padding: 12,
                background: '#F8FAFC',
                border: '1px solid #E2E8F0',
                borderRadius: 8,
              }}
            >
              <Space style={{ justifyContent: 'space-between', width: '100%', marginBottom: 8 }}>
                <Typography.Text strong>Checklist 4 loại giấy tờ nhập học bắt buộc:</Typography.Text>
                <Button
                  size="small"
                  icon={<CheckSquare size={14} />}
                  onClick={() => {
                    setTranscript(true);
                    setBirthCertificate(true);
                    setGraduationCertificate(true);
                    setPhoto(true);
                  }}
                >
                  Đánh dấu đủ cả 4 mục
                </Button>
              </Space>

              <Space direction="vertical" size={8} style={{ width: '100%' }}>
                <Checkbox checked={transcript} onChange={(e) => setTranscript(e.target.checked)}>
                  {CHECKLIST_ITEM_LABELS.transcript}
                </Checkbox>
                <Checkbox
                  checked={birthCertificate}
                  onChange={(e) => setBirthCertificate(e.target.checked)}
                >
                  {CHECKLIST_ITEM_LABELS.birthCertificate}
                </Checkbox>
                <Checkbox
                  checked={graduationCertificate}
                  onChange={(e) => setGraduationCertificate(e.target.checked)}
                >
                  {CHECKLIST_ITEM_LABELS.graduationCertificate}
                </Checkbox>
                <Checkbox checked={photo} onChange={(e) => setPhoto(e.target.checked)}>
                  {CHECKLIST_ITEM_LABELS.photo}
                </Checkbox>
              </Space>
            </div>

            <div>
              <Typography.Text strong style={{ display: 'block', marginBottom: 8 }}>
                Quyết định tiếp nhận hồ sơ:
              </Typography.Text>
              <Radio.Group
                value={targetStatus}
                onChange={(e) => setTargetStatus(e.target.value as AdmissionApplicationStatus)}
              >
                <Space direction="vertical">
                  <Radio value="DA_NHAP_HOC">
                    <Space size={6}>
                      <UserCheck size={15} color="#15803D" />
                      <strong>Xác nhận Đã nhập học chính thức (yêu cầu đủ 4/4 giấy tờ)</strong>
                    </Space>
                  </Radio>
                  <Radio value="TRUNG_TUYEN">
                    Chỉ lưu tiến độ thu giấy tờ (giữ trạng thái Trúng tuyển chờ bổ sung)
                  </Radio>
                  <Radio value="KHONG_NHAP_HOC">
                    <Space size={6}>
                      <UserX size={15} color="#DC2626" />
                      <strong style={{ color: '#B91C1C' }}>
                        Ghi nhận Không nhập học / Rút hồ sơ (bắt buộc nêu lý do)
                      </strong>
                    </Space>
                  </Radio>
                </Space>
              </Radio.Group>
            </div>

            {targetStatus === 'KHONG_NHAP_HOC' && (
              <div
                style={{
                  padding: 12,
                  background: '#FEF2F2',
                  border: '1px solid #FECACA',
                  borderRadius: 8,
                }}
              >
                <Typography.Text strong style={{ display: 'block', marginBottom: 6 }}>
                  Lý do không nhập học / rút hồ sơ:
                </Typography.Text>
                <Select
                  allowClear
                  aria-label="Chọn nhanh lý do không nhập học"
                  placeholder="Chọn nhanh lý do phổ biến..."
                  style={{ width: '100%', marginBottom: 8 }}
                  options={DECLINE_REASON_SUGGESTIONS.map((s) => ({ value: s, label: s }))}
                  onChange={(val) => {
                    if (val) setReason(val);
                  }}
                />
                <Input.TextArea
                  rows={2}
                  aria-label="Chi tiết lý do không nhập học"
                  placeholder="Nhập lý do cụ thể..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>
            )}

            {validationError && <Alert type="error" showIcon message={validationError} />}
          </Space>
        )}
      </Modal>
    </Space>
  );
};
