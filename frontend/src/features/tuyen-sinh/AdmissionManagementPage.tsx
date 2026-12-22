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
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Spin,
  Steps,
  Table,
  Tag,
  Typography,
} from 'antd';
import {
  CalendarClock,
  FlaskConical,
  GraduationCap,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { useAuth } from '@/context/useAuth';
import { computeAdmissionAccess } from './access';
import { admissionApi } from './api';
import { AdmissionFinalizePanel } from './AdmissionFinalizePanel';
import { AdmissionSourcePanel } from './AdmissionSourcePanel';
import { AutoClassPlacementPanel } from './AutoClassPlacementPanel';
import { EnrollmentChecklistPanel } from './EnrollmentChecklistPanel';
import {
  CAMPAIGN_STATUS_COLORS,
  DEFAULT_CT2018_OFFERS,
  MAX_CLASS_SIZE,
  formatCampaignStatus,
  formatCombinationName,
  formatDateTimeVi,
} from './labels';
import { SubjectCombinationSurveyPanel } from './SubjectCombinationSurveyPanel';
import type {
  AdmissionCampaign,
  AdmissionCampaignOffer,
  AdmissionChoicePriority,
  CreateAdmissionCampaignPayload,
} from './types';

interface OfferFormItem {
  combinationCode: string;
  combinationName: string;
  quota: number;
  specializationCodesText: string;
}

interface CampaignFormValues {
  intakeYear: number;
  academicYearId?: number | null;
  demo: boolean;
  quota: number;
  plannedClasses: number;
  enrollmentDeadline: string;
  choiceDeadline: string;
  diversifyFeederSchools: boolean;
  choicePriority: AdmissionChoicePriority;
}

function getCampaignLabel(campaign: AdmissionCampaign): string {
  if (campaign.name && campaign.name.trim()) return campaign.name;
  const yearRange = `${campaign.intakeYear}–${campaign.intakeYear + 1}`;
  return campaign.demo
    ? `Tuyển sinh lớp 10 khóa ${yearRange} (Đợt mô phỏng)`
    : `Tuyển sinh lớp 10 khóa ${yearRange}`;
}

function defaultStepForCampaign(campaign: AdmissionCampaign, isHomeroomViewerOnly: boolean): number {
  if (isHomeroomViewerOnly) return 5;
  switch (campaign.status) {
    case 'OPEN':
      return (campaign.counts?.total ?? 0) > 0 ? 2 : 1;
    case 'PLACEMENT':
      return 4;
    case 'APPROVED':
    case 'COMPLETED':
      return 5;
    default:
      return 0;
  }
}

export const AdmissionManagementPage: React.FC = () => {
  const { user } = useAuth();
  const access = computeAdmissionAccess(user);
  const { message } = AntdApp.useApp();
  const queryClient = useQueryClient();

  const [selectedCampaignId, setSelectedCampaignId] = useState<number | null>(null);
  const [stepByCampaign, setStepByCampaign] = useState<Record<number, number>>({});

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [form] = Form.useForm<CampaignFormValues>();
  const [offerDrafts, setOfferDrafts] = useState<OfferFormItem[]>([]);

  const campaignsQuery = useQuery({
    queryKey: ['admission-campaigns'],
    queryFn: () => admissionApi.listCampaigns(),
    enabled: access.canViewModule && !access.isHomeroomViewerOnly,
  });

  const campaigns = campaignsQuery.data ?? [];
  const activeCampaign =
    campaigns.find((c) => c.id === selectedCampaignId) ?? campaigns[0] ?? null;

  const activeStep = activeCampaign
    ? (stepByCampaign[activeCampaign.id] ??
      defaultStepForCampaign(activeCampaign, access.isHomeroomViewerOnly))
    : 0;

  const setActiveStep = (nextStep: number) => {
    if (!activeCampaign) return;
    setStepByCampaign((prev) => ({ ...prev, [activeCampaign.id]: nextStep }));
  };

  const refreshCampaigns = () => {
    void queryClient.invalidateQueries({ queryKey: ['admission-campaigns'] });
  };

  const openCreateSimulationModal = () => {
    setCreateModalOpen(true);
    form.setFieldsValue({
      intakeYear: 2027,
      academicYearId: null,
      demo: false,
      quota: 180,
      plannedClasses: 4,
      enrollmentDeadline: '2027-07-15',
      choiceDeadline: '2027-07-31',
      diversifyFeederSchools: true,
      choicePriority: 'SCORE_APP_CODE',
    });
    setOfferDrafts(
      DEFAULT_CT2018_OFFERS.map((c) => ({
        combinationCode: c.combinationCode,
        combinationName: c.combinationName,
        quota: c.quota,
        specializationCodesText: c.specializationCodes.join(', '),
      }))
    );
  };

  const createCampaignMutation = useMutation({
    mutationFn: async (values: CampaignFormValues) => {
      if (values.plannedClasses * MAX_CLASS_SIZE < values.quota) {
        throw new Error(
          `Tổng sức chứa (${values.plannedClasses} lớp × ${MAX_CLASS_SIZE} HS = ${values.plannedClasses * MAX_CLASS_SIZE} HS) nhỏ hơn chỉ tiêu ${values.quota} HS.`
        );
      }
      const payload: CreateAdmissionCampaignPayload = {
        academicYearId: values.academicYearId ?? null,
        intakeYear: Number(values.intakeYear),
        quota: Number(values.quota),
        plannedClasses: Number(values.plannedClasses),
        enrollmentDeadline: values.enrollmentDeadline.trim().slice(0, 10),
        choiceDeadline: values.choiceDeadline.trim().slice(0, 10),
        demo: Boolean(values.demo),
        diversifyFeederSchools: Boolean(values.diversifyFeederSchools),
        choicePriority: values.choicePriority || 'SCORE_APP_CODE',
        offers: offerDrafts.map((item) => ({
          combinationCode: item.combinationCode.trim(),
          quota: Number(item.quota) || 0,
          specializationCodes: item.specializationCodesText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        })),
      };
      return admissionApi.createCampaign(payload);
    },
    onSuccess: (saved) => {
      void message.success(`Đã khởi tạo đợt tuyển sinh mới khóa ${saved.intakeYear}.`);
      setCreateModalOpen(false);
      setSelectedCampaignId(saved.id);
      refreshCampaigns();
    },
    onError: (err) => {
      void message.error(
        err instanceof Error ? err.message : 'Không thể khởi tạo đợt tuyển sinh.'
      );
    },
  });

  const deleteSimulationMutation = useMutation({
    mutationFn: (campaignId: number) => admissionApi.deleteSimulationCampaign(campaignId),
    onSuccess: () => {
      void message.success(
        'Đã xóa sạch đợt tuyển sinh mô phỏng — dữ liệu năm hiện tại được giữ nguyên.'
      );
      setSelectedCampaignId(null);
      refreshCampaigns();
    },
    onError: (err) => {
      void message.error(
        err instanceof Error ? err.message : 'Không thể xóa đợt tuyển sinh mô phỏng.'
      );
    },
  });

  if (!access.canViewModule) {
    return (
      <Alert
        type="error"
        showIcon
        message="Bạn không có quyền truy cập phân hệ Quản lý Tuyển sinh lớp 10"
        description="Phân hệ nội bộ này dành riêng cho Giáo vụ, Ban Giám hiệu và Giáo viên chủ nhiệm (xem lớp 10 mới khi đã công bố). Phụ huynh và học sinh vui lòng sử dụng Cổng tra cứu xác nhận nhập học công khai."
      />
    );
  }

  const enrolledCount = activeCampaign?.counts?.DA_NHAP_HOC ?? 0;
  const maxAllowedByClasses = (activeCampaign?.plannedClasses ?? 0) * MAX_CLASS_SIZE;
  const hasCapacityWarning = Boolean(
    activeCampaign && activeCampaign.plannedClasses > 0 && enrolledCount > maxAllowedByClasses
  );

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Card
        style={{
          borderRadius: 10,
          border: '1px solid #BFDBFE',
          background: 'linear-gradient(135deg, #F8FAFC 0%, #EFF6FF 100%)',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div>
            <Space align="center" size={8}>
              <GraduationCap size={22} color="#1D4ED8" />
              <Typography.Title level={4} style={{ margin: 0, color: '#0F172A' }}>
                Tuyển sinh lớp 10 & Xếp lớp đầu năm học
              </Typography.Title>
            </Space>
            <div style={{ marginTop: 4, color: '#475569', fontSize: 13 }}>
              Quy trình khép kín 6 bước theo Chương trình GDPT 2018 · Vai trò hiện tại:{' '}
              <strong>{access.viewerRoleSummary}</strong>
            </div>
          </div>

          <Space wrap>
            {campaigns.length > 0 && (
              <Select
                aria-label="Chọn đợt tuyển sinh lớp 10"
                style={{ minWidth: 330 }}
                value={activeCampaign?.id}
                onChange={(id) => setSelectedCampaignId(id)}
                options={campaigns.map((c) => ({
                  value: c.id,
                  label: getCampaignLabel(c),
                }))}
              />
            )}

            {access.canManageCampaign && (
              <Button
                type="primary"
                icon={<Plus size={15} />}
                onClick={openCreateSimulationModal}
              >
                Tạo đợt tuyển sinh / Mô phỏng
              </Button>
            )}

            {access.canManageCampaign &&
              activeCampaign &&
              activeCampaign.demo &&
              activeCampaign.status !== 'COMPLETED' && (
                <Popconfirm
                  title="Xóa đợt tuyển sinh mô phỏng này?"
                  description="Toàn bộ hồ sơ thử nghiệm của đợt mô phỏng sẽ được dọn sạch, không ảnh hưởng 168 học sinh lớp 10 năm 2026–2027."
                  okText="Xóa đợt mô phỏng"
                  okButtonProps={{ danger: true }}
                  cancelText="Giữ lại"
                  onConfirm={() => deleteSimulationMutation.mutate(activeCampaign.id)}
                >
                  <Button
                    danger
                    icon={<Trash2 size={15} />}
                    loading={deleteSimulationMutation.isPending}
                  >
                    Xóa đợt mô phỏng
                  </Button>
                </Popconfirm>
              )}
          </Space>
        </div>

        {activeCampaign && (
          <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <Tag color={CAMPAIGN_STATUS_COLORS[activeCampaign.status] ?? 'default'}>
              Trạng thái: {formatCampaignStatus(activeCampaign.status, activeCampaign.statusLabel)}
            </Tag>
            {activeCampaign.demo ? (
              <Tag color="purple" icon={<FlaskConical size={12} style={{ marginRight: 4 }} />}>
                Đợt mô phỏng thử nghiệm (cho phép chạy lại & xóa sạch)
              </Tag>
            ) : (
              <Tag color="green">Đợt tuyển sinh chính thức (đối chiếu biên chế thật)</Tag>
            )}
            <Tag icon={<CalendarClock size={12} style={{ marginRight: 4 }} />}>
              Hạn xác nhận nhập học: {formatDateTimeVi(activeCampaign.enrollmentDeadline)}
            </Tag>
            <Tag>
              Chỉ tiêu: {activeCampaign.quota} HS / {activeCampaign.plannedClasses} lớp (tối đa{' '}
              {MAX_CLASS_SIZE} HS/lớp) · Đã nhập học: <strong>{enrolledCount}</strong> HS
            </Tag>
          </div>
        )}
      </Card>

      {hasCapacityWarning && activeCampaign && (
        <Alert
          type="error"
          showIcon
          message="Cảnh báo vượt trần sĩ số 45 HS/lớp"
          description={`Số lớp dự kiến (${activeCampaign.plannedClasses} lớp × ${MAX_CLASS_SIZE} HS = ${maxAllowedByClasses} chỗ) đang nhỏ hơn số học sinh đã nhập học (${enrolledCount} HS). Không thể phê duyệt xếp lớp cho tới khi bổ sung số lớp dự kiến hoặc điều chỉnh dữ liệu.`}
        />
      )}

      {!access.isHomeroomViewerOnly && campaignsQuery.isLoading && (
        <Card style={{ textAlign: 'center', padding: 32 }}>
          <Spin tip="Đang tải danh sách đợt tuyển sinh lớp 10..." />
        </Card>
      )}

      {!access.isHomeroomViewerOnly && campaignsQuery.error && (
        <Alert
          type="error"
          showIcon
          message="Không thể tải dữ liệu đợt tuyển sinh"
          description={
            campaignsQuery.error instanceof Error
              ? campaignsQuery.error.message
              : 'Lỗi kết nối máy chủ tuyển sinh.'
          }
          action={
            <Button size="small" onClick={() => void campaignsQuery.refetch()}>
              Thử lại
            </Button>
          }
        />
      )}

      {!access.isHomeroomViewerOnly &&
        !campaignsQuery.isLoading &&
        !activeCampaign &&
        !campaignsQuery.error && (
        <Card>
          <Empty description="Chưa có đợt tuyển sinh lớp 10 nào trong hệ thống">
            {access.canManageCampaign && (
              <Button type="primary" icon={<Plus size={15} />} onClick={openCreateSimulationModal}>
                Khởi tạo đợt tuyển sinh đầu tiên
              </Button>
            )}
          </Empty>
        </Card>
      )}

      {access.isHomeroomViewerOnly ? (
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <Alert
            type="info"
            showIcon
            message="Chế độ xem dành cho Giáo viên chủ nhiệm"
            description="Giáo viên chủ nhiệm chỉ xem được các lớp 10 được phân công sau khi hoàn tất công bố."
          />
          <AdmissionFinalizePanel
            campaign={activeCampaign}
            canFinalizeAdmission={false}
            canPrintAndExportRoster={access.canPrintAndExportRoster}
            isHomeroomViewerOnly={true}
            onCampaignChanged={refreshCampaigns}
          />
        </Space>
      ) : (
        activeCampaign && (
          <>
            <Card size="small">
              <Steps
                current={activeStep}
                onChange={setActiveStep}
                size="small"
                responsive
                items={[
                  { title: '1. Đợt & Chỉ tiêu' },
                  { title: '2. Nguồn trúng tuyển' },
                  { title: '3. Hồ sơ nhập học' },
                  { title: '4. Khảo sát tổ hợp' },
                  { title: '5. Xếp lớp & Duyệt' },
                  { title: '6. Cấp mã & Xuất lớp' },
                ]}
              />
            </Card>

            {activeStep === 0 && (
              <Card title="Bước 1 — Cấu hình đợt tuyển sinh lớp 10, Chỉ tiêu tổ hợp CT 2018 & Thời hạn">
                <Space direction="vertical" size="middle" style={{ width: '100%' }}>
                  <Descriptions bordered size="small" column={{ xs: 1, sm: 2, md: 3 }}>
                    <Descriptions.Item label="Khóa tuyển sinh">
                      <strong>
                        Khóa {activeCampaign.intakeYear}–{activeCampaign.intakeYear + 1}
                      </strong>
                    </Descriptions.Item>
                    <Descriptions.Item label="Trạng thái đợt">
                      {formatCampaignStatus(activeCampaign.status, activeCampaign.statusLabel)}
                    </Descriptions.Item>
                    <Descriptions.Item label="Tổng chỉ tiêu / Số lớp dự kiến">
                      <strong>
                        {activeCampaign.quota} HS / {activeCampaign.plannedClasses} lớp (≤{' '}
                        {MAX_CLASS_SIZE} HS/lớp)
                      </strong>
                    </Descriptions.Item>
                    <Descriptions.Item label="Hạn xác nhận nhập học">
                      {formatDateTimeVi(activeCampaign.enrollmentDeadline)}
                    </Descriptions.Item>
                    <Descriptions.Item label="Hạn khảo sát chọn tổ hợp">
                      {formatDateTimeVi(activeCampaign.choiceDeadline)}
                    </Descriptions.Item>
                    <Descriptions.Item label="Phân tán cùng trường THCS">
                      {activeCampaign.diversifyFeederSchools
                        ? 'Có bật phân tán đều'
                        : 'Không ràng buộc'}
                    </Descriptions.Item>
                  </Descriptions>

                  <Table<AdmissionCampaignOffer>
                    rowKey="combinationCode"
                    size="small"
                    bordered
                    pagination={false}
                    dataSource={activeCampaign.offers}
                    columns={[
                      {
                        title: 'Mã tổ hợp',
                        dataIndex: 'combinationCode',
                        key: 'combinationCode',
                        width: 150,
                        render: (c: string) => <code>{c}</code>,
                      },
                      {
                        title: 'Tên tổ hợp tự chọn (CT GDPT 2018)',
                        key: 'combinationName',
                        render: (_, row) => (
                          <div>
                            <strong>
                              {formatCombinationName(row.combinationCode, row.combinationName)}
                            </strong>
                            {row.subjects && row.subjects.length > 0 && (
                              <div style={{ fontSize: 12, color: '#64748B' }}>
                                Môn lựa chọn: {row.subjects.join(', ')}
                              </div>
                            )}
                          </div>
                        ),
                      },
                      {
                        title: 'Mã chuyên đề / ưu tiên',
                        dataIndex: 'specializationCodes',
                        key: 'specializationCodes',
                        render: (codes: string[]) =>
                          codes && codes.length > 0 ? (
                            <Space wrap size={4}>
                              {codes.map((code) => (
                                <Tag key={code}>{code}</Tag>
                              ))}
                            </Space>
                          ) : (
                            '—'
                          ),
                      },
                      {
                        title: 'Chỉ tiêu mở',
                        dataIndex: 'quota',
                        key: 'quota',
                        width: 120,
                        align: 'right',
                        render: (q: number) => <strong>{q} HS</strong>,
                      },
                      {
                        title: 'Chỗ còn nhận',
                        dataIndex: 'remainingQuota',
                        key: 'remainingQuota',
                        width: 130,
                        align: 'right',
                        render: (rem: number | undefined, row) => {
                          const remaining =
                            typeof rem === 'number'
                              ? rem
                              : Math.max(0, row.quota - (row.assignedCount ?? 0));
                          return <Tag color={remaining > 0 ? 'success' : 'default'}>{remaining} chỗ</Tag>;
                        },
                      },
                    ]}
                  />
                </Space>
              </Card>
            )}

            {activeStep === 1 && (
              <AdmissionSourcePanel
                campaign={activeCampaign}
                canImportOrSync={access.canImportOrSync}
                onCampaignChanged={refreshCampaigns}
              />
            )}

            {activeStep === 2 && (
              <EnrollmentChecklistPanel
                campaign={activeCampaign}
                canVerifyChecklist={access.canVerifyChecklist}
                onCampaignChanged={refreshCampaigns}
              />
            )}

            {activeStep === 3 && (
              <SubjectCombinationSurveyPanel
                campaign={activeCampaign}
                canManageSurvey={access.canManageSurvey}
                onCampaignChanged={refreshCampaigns}
                onGoToPlacement={() => setActiveStep(4)}
              />
            )}

            {activeStep === 4 && (
              <AutoClassPlacementPanel
                campaign={activeCampaign}
                canEditPlacement={access.canEditPlacement}
                canApprovePlacement={access.canApprovePlacement}
                onCampaignChanged={refreshCampaigns}
              />
            )}

            {activeStep === 5 && (
              <AdmissionFinalizePanel
                campaign={activeCampaign}
                canFinalizeAdmission={access.canFinalizeAdmission}
                canPrintAndExportRoster={access.canPrintAndExportRoster}
                isHomeroomViewerOnly={false}
                onCampaignChanged={refreshCampaigns}
              />
            )}
          </>
        )
      )}

      <Modal
        open={createModalOpen}
        title="Khởi tạo đợt tuyển sinh lớp 10 mới"
        width={800}
        onCancel={() => setCreateModalOpen(false)}
        onOk={() => void form.submit()}
        okText="Lưu cấu hình đợt"
        cancelText="Đóng"
        okButtonProps={{ icon: <Save size={14} />, loading: createCampaignMutation.isPending }}
        destroyOnHidden
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={(vals) => createCampaignMutation.mutate(vals)}
        >
          <Row gutter={12}>
            <Col xs={12} md={6}>
              <Form.Item
                name="intakeYear"
                label="Năm tuyển sinh"
                rules={[{ required: true, message: 'Vui lòng nhập năm tuyển sinh.' }]}
              >
                <InputNumber min={2024} max={2035} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col xs={12} md={6}>
              <Form.Item name="quota" label="Tổng chỉ tiêu (HS)" rules={[{ required: true }]}>
                <InputNumber min={10} max={1500} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col xs={12} md={6}>
              <Form.Item
                name="plannedClasses"
                label={`Số lớp mở (≤ ${MAX_CLASS_SIZE} HS/lớp)`}
                rules={[{ required: true }]}
              >
                <InputNumber min={1} max={30} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col xs={12} md={6}>
              <Form.Item name="demo" valuePropName="checked" label="Chế độ mô phỏng">
                <Checkbox>Đợt mô phỏng thử nghiệm</Checkbox>
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={12}>
            <Col xs={24} md={8}>
              <Form.Item
                name="enrollmentDeadline"
                label="Hạn xác nhận nhập học"
                rules={[{ required: true }]}
              >
                <Input type="date" />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item
                name="choiceDeadline"
                label="Hạn chọn tổ hợp"
                rules={[{ required: true }]}
              >
                <Input type="date" />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item
                name="choicePriority"
                label="Thứ tự ưu tiên xét tổ hợp"
              >
                <Select
                  options={[
                    {
                      value: 'SCORE_APP_CODE',
                      label: 'Điểm tổng giảm dần → Mã hồ sơ (mặc định)',
                    },
                    {
                      value: 'SCORE_EXAM_NUMBER',
                      label: 'Điểm tổng giảm dần → Số báo danh',
                    },
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>

          <Form.Item
            name="diversifyFeederSchools"
            valuePropName="checked"
            style={{ marginBottom: 12 }}
          >
            <Checkbox>Phân tán học sinh cùng trường THCS khi xếp lớp</Checkbox>
          </Form.Item>

          <Typography.Text strong style={{ display: 'block', marginBottom: 6 }}>
            Chỉ tiêu từng tổ hợp môn Chương trình GDPT 2018:
          </Typography.Text>
          <Space direction="vertical" size={8} style={{ width: '100%' }}>
            {offerDrafts.map((offer, idx) => (
              <Row gutter={8} key={offer.combinationCode || idx} align="middle">
                <Col xs={8} md={5}>
                  <Input
                    aria-label={`Mã tổ hợp dòng ${idx + 1}`}
                    value={offer.combinationCode}
                    placeholder="Mã tổ hợp"
                    onChange={(e) => {
                      const next = [...offerDrafts];
                      next[idx] = { ...next[idx], combinationCode: e.target.value };
                      setOfferDrafts(next);
                    }}
                  />
                </Col>
                <Col xs={16} md={9}>
                  <Input
                    aria-label={`Tên hiển thị tổ hợp dòng ${idx + 1}`}
                    value={offer.combinationName}
                    disabled
                  />
                </Col>
                <Col xs={14} md={6}>
                  <Input
                    aria-label={`Mã chuyên đề dòng ${idx + 1}`}
                    value={offer.specializationCodesText}
                    placeholder="Mã chuyên đề (phân tách dấu phẩy)"
                    onChange={(e) => {
                      const next = [...offerDrafts];
                      next[idx] = { ...next[idx], specializationCodesText: e.target.value };
                      setOfferDrafts(next);
                    }}
                  />
                </Col>
                <Col xs={10} md={4}>
                  <InputNumber
                    aria-label={`Chỉ tiêu tổ hợp dòng ${idx + 1}`}
                    min={1}
                    max={500}
                    value={offer.quota}
                    style={{ width: '100%' }}
                    onChange={(val) => {
                      const next = [...offerDrafts];
                      next[idx] = { ...next[idx], quota: Number(val) || 45 };
                      setOfferDrafts(next);
                    }}
                  />
                </Col>
              </Row>
            ))}
          </Space>
        </Form>
      </Modal>
    </Space>
  );
};
