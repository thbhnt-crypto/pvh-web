import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Empty,
  Form,
  Input,
  Modal,
  Progress,
  Row,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { CalendarCheck2, PlusCircle, ShieldCheck } from 'lucide-react';
import type { SchoolClass } from '@/types/academic';
import type { SchoolHealthAccess } from './access';
import { schoolHealthApi } from './api';
import {
  BHYT_SIMULATION_DISCLAIMER,
  BHYT_STATUS_LABELS,
  formatHealthDate,
  formatSchoolHealthError,
  getBhytStatusColor,
  getBhytStatusLabel,
  getCheckupStatusColor,
  getCheckupStatusLabel,
} from './labels';
import type {
  PeriodicHealthCheckDto,
  PersonalHealthDetailResult,
  SavePeriodicHealthCheckPayload,
  StudentHealthRecordDto,
} from './types';

export interface PeriodicCheckupAndBhytPanelProps {
  access: SchoolHealthAccess;
  academicYearId?: number;
  classes: SchoolClass[];
  studentOptions?: StudentHealthRecordDto[];
  selectedStudentId?: number;
  personalHealth?: PersonalHealthDetailResult | null;
  personalLoading?: boolean;
  personalError?: unknown;
}

export const PeriodicCheckupAndBhytPanel: React.FC<PeriodicCheckupAndBhytPanelProps> = ({
  access,
  academicYearId,
  classes,
  studentOptions = [],
  selectedStudentId,
  personalHealth,
  personalLoading = false,
  personalError = null,
}) => {
  const { message } = App.useApp();
  const queryClient = useQueryClient();

  const [bhytStatusFilter, setBhytStatusFilter] = useState<string | undefined>(undefined);
  const [classFilter, setClassFilter] = useState<number | undefined>(undefined);
  const [searchText, setSearchText] = useState('');
  const [page, setPage] = useState(1);

  const [campaignModalOpen, setCampaignModalOpen] = useState(false);
  const [campaignForm] = Form.useForm<SavePeriodicHealthCheckPayload>();

  const scopedClasses =
    access.roleMode === 'HOMEROOM' && access.homeroomClassIds.length > 0
      ? classes.filter((c) => access.homeroomClassIds.includes(c.id))
      : classes;

  const effectiveClassFilter =
    classFilter ??
    (access.roleMode === 'HOMEROOM' && scopedClasses.length === 1 ? scopedClasses[0].id : undefined);

  const periodicQuery = useQuery({
    queryKey: ['school-health', 'periodic-checks', academicYearId, effectiveClassFilter],
    queryFn: () =>
      schoolHealthApi.listPeriodicChecks({
        academicYearId,
        classId: effectiveClassFilter,
      }),
    enabled: !access.isPersonalOrChildScope && access.roleMode !== 'HOMEROOM',
    retry: false,
  });

  const bhytQuery = useQuery({
    queryKey: [
      'school-health',
      'records',
      'bhyt-lookup',
      access.roleMode,
      academicYearId,
      effectiveClassFilter,
      bhytStatusFilter,
      searchText,
      page,
    ],
    queryFn: () =>
      schoolHealthApi.listRecords(
        {
          academicYearId,
          classId: effectiveClassFilter,
          bhytStatus: bhytStatusFilter,
          q: searchText || undefined,
          page,
          size: 20,
        },
        access
      ),
    enabled: !access.isPersonalOrChildScope && access.roleMode !== 'HOMEROOM',
    retry: false,
  });

  const saveCampaignMutation = useMutation({
    mutationFn: (values: SavePeriodicHealthCheckPayload) =>
      schoolHealthApi.createPeriodicCheck({
        ...values,
        academicYearId: academicYearId ?? null,
        studentId: values.studentId ?? studentOptions[0]?.studentId ?? null,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['school-health', 'periodic-checks'] });
      void queryClient.invalidateQueries({ queryKey: ['school-health', 'records'] });
      setCampaignModalOpen(false);
      void message.success('Đã ghi nhận phiếu khám sức khỏe định kỳ mới.');
    },
  });

  const checkupRows = access.isPersonalOrChildScope
    ? (personalHealth?.checkups ?? [])
    : (periodicQuery.data ?? []);

  const campaignColumns: ColumnsType<PeriodicHealthCheckDto> = [
    {
      title: 'Học sinh / Phiếu khám định kỳ',
      dataIndex: 'title',
      key: 'title',
      width: 240,
      render: (title: string, r) => (
        <div>
          <div style={{ fontWeight: 600, color: '#173B5B' }}>
            {r.studentName ? `${r.studentName}${r.className ? ` (${r.className})` : ''}` : title}
          </div>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {r.studentCode ? `${r.studentCode} · ` : ''}Năm học {r.academicYearName}
          </Typography.Text>
        </div>
      ),
    },
    {
      title: 'Ngày khám',
      key: 'checkupDate',
      width: 135,
      render: (_, r) => <span>{formatHealthDate(r.checkupDate)}</span>,
    },
    {
      title: 'Thể lực & Thị lực',
      key: 'metrics',
      width: 220,
      render: (_, r) =>
        r.heightCm != null || r.weightKg != null ? (
          <div>
            <div>
              {r.heightCm ?? '—'} cm · {r.weightKg ?? '—'} kg
              {r.bmi != null ? ` (BMI ${r.bmi.toFixed(1)})` : ''}
            </div>
            {(r.visionLeft || r.visionRight) && (
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                Thị lực T: {r.visionLeft ?? '—'} · P: {r.visionRight ?? '—'}
              </Typography.Text>
            )}
          </div>
        ) : (
          <div style={{ minWidth: 120 }}>
            <strong>{r.examinedCount}</strong> / {r.totalStudents} HS
            <Progress
              percent={
                r.totalStudents > 0
                  ? Math.min(100, Math.round((r.examinedCount / r.totalStudents) * 100))
                  : 0
              }
              size="small"
              showInfo={false}
            />
          </div>
        ),
    },
    {
      title: 'Cán bộ / Đơn vị khám',
      dataIndex: 'medicalUnit',
      key: 'medicalUnit',
      width: 200,
    },
    {
      title: 'Kết luận / Ghi chú',
      key: 'conclusion',
      width: 210,
      render: (_, r) => r.conclusion || r.notes || 'Sức khỏe bình thường',
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      width: 135,
      render: (st: string) => (
        <Tag color={getCheckupStatusColor(st)}>{getCheckupStatusLabel(st)}</Tag>
      ),
    },
  ];

  const rawBhytList = access.isPersonalOrChildScope
    ? personalHealth?.profile
      ? [personalHealth.profile]
      : []
    : (bhytQuery.data?.items ?? []);
  const bhytList =
    selectedStudentId != null && !access.isPersonalOrChildScope
      ? rawBhytList.filter((r) => r.studentId === selectedStudentId)
      : rawBhytList;
  const bhytLoading = access.isPersonalOrChildScope ? personalLoading : bhytQuery.isLoading;
  const bhytError = access.isPersonalOrChildScope ? personalError : bhytQuery.error;

  const bhytColumns: ColumnsType<StudentHealthRecordDto> = [
    {
      title: 'Mã HS',
      dataIndex: 'studentCode',
      key: 'studentCode',
      width: 115,
      render: (code: string) => <code>{code}</code>,
    },
    {
      title: 'Họ và tên học sinh',
      dataIndex: 'fullName',
      key: 'fullName',
      width: 190,
      render: (name: string) => <strong style={{ color: '#173B5B' }}>{name}</strong>,
    },
    {
      title: 'Lớp',
      dataIndex: 'className',
      key: 'className',
      width: 95,
      render: (cls: string | null) => (cls ? <Tag color="geekblue">{cls}</Tag> : '—'),
    },
    {
      title: 'Số thẻ BHYT (giả lập)',
      dataIndex: 'bhytCardNumber',
      key: 'bhytCardNumber',
      width: 180,
      render: (no: string | null) =>
        no ? <code>{no}</code> : <Typography.Text type="secondary">Chưa cập nhật</Typography.Text>,
    },
    {
      title: 'Nơi ĐKKCB ban đầu',
      dataIndex: 'bhytPrimaryFacility',
      key: 'bhytPrimaryFacility',
      width: 240,
      render: (fac: string | null) => fac || '—',
    },
    {
      title: 'Hạn sử dụng thẻ',
      dataIndex: 'bhytExpiryDate',
      key: 'bhytExpiryDate',
      width: 135,
      render: (dt: string | null) => formatHealthDate(dt),
    },
    {
      title: 'Tình trạng thẻ BHYT',
      dataIndex: 'bhytStatus',
      key: 'bhytStatus',
      width: 165,
      render: (st: string) => (
        <Tag color={getBhytStatusColor(st)}>{getBhytStatusLabel(st)}</Tag>
      ),
    },
  ];

  return (
    <Space direction="vertical" size="large" style={{ width: '100%', minWidth: 0 }}>
      <Card
        style={{ borderRadius: 8 }}
        styles={{ body: { padding: 12, overflowX: 'hidden' } }}
        title={
          <Space>
            <CalendarCheck2 size={18} color="#0B57D0" />
            <span>Phiếu khám sức khỏe định kỳ (TTLT 13/2016/TTLT-BYT-BGDĐT)</span>
          </Space>
        }
        extra={
          access.canManagePeriodicChecks ? (
            <Button
              type="primary"
              size="small"
              icon={<PlusCircle size={15} />}
              onClick={() => {
                campaignForm.resetFields();
                campaignForm.setFieldsValue({
                  studentId: studentOptions[0]?.studentId,
                  checkupDate: '2026-09-15',
                  heightCm: 162,
                  weightKg: 52,
                  visionLeft: 10,
                  visionRight: 10,
                  examinerName: 'Phòng Y tế Trường THPT Phan Văn Hớn',
                  conclusion: 'Sức khỏe bình thường',
                });
                setCampaignModalOpen(true);
              }}
            >
              Ghi phiếu khám định kỳ
            </Button>
          ) : null
        }
      >
        {(access.isPersonalOrChildScope ? personalError : periodicQuery.error) ? (
          <Alert
            type="error"
            showIcon
            style={{ marginBottom: 12 }}
            message="Không thể tải danh sách khám sức khỏe định kỳ"
            description={formatSchoolHealthError(
              access.isPersonalOrChildScope ? personalError : periodicQuery.error
            )}
          />
        ) : null}

        {!(access.isPersonalOrChildScope ? personalLoading : periodicQuery.isLoading) &&
        checkupRows.length === 0 ? (
          <Empty description="Chưa có phiếu khám sức khỏe định kỳ nào được ghi nhận trong năm học này." />
        ) : (
          <Table<PeriodicHealthCheckDto>
            rowKey="id"
            size="small"
            loading={access.isPersonalOrChildScope ? personalLoading : periodicQuery.isLoading}
            pagination={checkupRows.length > 15 ? { pageSize: 15, showSizeChanger: false } : false}
            scroll={{ x: 900 }}
            dataSource={checkupRows}
            columns={campaignColumns}
          />
        )}
      </Card>

      <Card
        style={{ borderRadius: 8 }}
        styles={{ body: { padding: 12, overflowX: 'hidden' } }}
        title={
          <Space>
            <ShieldCheck size={18} color="#059669" />
            <span>Tra cứu hạn sử dụng thẻ Bảo hiểm y tế (BHYT) học sinh</span>
          </Space>
        }
      >
        <Space direction="vertical" size="middle" style={{ width: '100%', minWidth: 0 }}>
          <Alert type="info" showIcon message={BHYT_SIMULATION_DISCLAIMER} />

          {!access.isPersonalOrChildScope && (
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 8,
                alignItems: 'center',
                width: '100%',
                minWidth: 0,
              }}
            >
              <Input.Search
                allowClear
                aria-label="Tìm kiếm thẻ BHYT học sinh"
                placeholder="Tìm tên HS, mã HS hoặc số thẻ BHYT..."
                style={{ width: 260, maxWidth: '100%' }}
                value={searchText}
                onChange={(e) => {
                  setSearchText(e.target.value);
                  setPage(1);
                }}
              />
              <Select
                allowClear={scopedClasses.length > 1}
                aria-label="Lọc lớp tra cứu BHYT"
                placeholder="Lọc theo lớp"
                style={{ width: 150, maxWidth: '100%' }}
                value={effectiveClassFilter}
                onChange={(val) => {
                  setClassFilter(val);
                  setPage(1);
                }}
                options={scopedClasses.map((c) => ({ value: c.id, label: `Lớp ${c.name}` }))}
              />
              <Select
                allowClear
                aria-label="Lọc tình trạng hạn thẻ BHYT"
                placeholder="Tình trạng hạn thẻ"
                style={{ width: 195, maxWidth: '100%' }}
                value={bhytStatusFilter}
                onChange={(val) => {
                  setBhytStatusFilter(val);
                  setPage(1);
                }}
                options={[
                  { value: 'ACTIVE', label: BHYT_STATUS_LABELS.ACTIVE },
                  { value: 'EXPIRING_SOON', label: BHYT_STATUS_LABELS.EXPIRING_SOON },
                  { value: 'EXPIRED', label: BHYT_STATUS_LABELS.EXPIRED },
                  { value: 'MISSING', label: BHYT_STATUS_LABELS.MISSING },
                ]}
              />
            </div>
          )}

          {bhytError ? (
            <Alert
              type="error"
              showIcon
              message="Không thể tải dữ liệu thẻ BHYT học sinh"
              description={formatSchoolHealthError(bhytError)}
            />
          ) : null}

          {!bhytLoading && bhytList.length === 0 ? (
            <Empty description="Không có dữ liệu thẻ BHYT phù hợp với điều kiện lọc." />
          ) : (
            <Table<StudentHealthRecordDto>
              rowKey="studentId"
              size="small"
              loading={bhytLoading}
              scroll={{ x: 880 }}
              dataSource={bhytList}
              columns={bhytColumns}
              pagination={
                access.isPersonalOrChildScope
                  ? false
                  : {
                      current: page,
                      pageSize: 20,
                      total: bhytQuery.data?.totalElements ?? bhytList.length,
                      showSizeChanger: false,
                      onChange: (next) => setPage(next),
                    }
              }
            />
          )}
        </Space>
      </Card>

      <Modal
        open={campaignModalOpen}
        width={620}
        style={{ maxWidth: 'calc(100vw - 24px)' }}
        destroyOnHidden
        title="Ghi nhận phiếu khám sức khỏe định kỳ"
        onCancel={() => {
          if (!saveCampaignMutation.isPending) {
            setCampaignModalOpen(false);
          }
        }}
        onOk={() => campaignForm.submit()}
        confirmLoading={saveCampaignMutation.isPending}
        okText="Lưu phiếu khám"
        cancelText="Hủy"
      >
        {saveCampaignMutation.error && (
          <Alert
            type="error"
            showIcon
            style={{ marginBottom: 12 }}
            message="Chưa lưu được phiếu khám định kỳ"
            description={formatSchoolHealthError(saveCampaignMutation.error)}
          />
        )}
        <Form<SavePeriodicHealthCheckPayload>
          form={campaignForm}
          layout="vertical"
          onFinish={(values) => {
            if (saveCampaignMutation.isPending) return;
            saveCampaignMutation.mutate(values);
          }}
        >
          <Form.Item
            name="studentId"
            label="Học sinh khám định kỳ"
            rules={[{ required: true, message: 'Vui lòng chọn học sinh' }]}
          >
            <Select
              showSearch
              optionFilterProp="label"
              options={studentOptions.map((st) => ({
                value: st.studentId,
                label: `${st.fullName} (${st.studentCode}${st.className ? ` — ${st.className}` : ''})`,
              }))}
            />
          </Form.Item>
          <Row gutter={12}>
            <Col xs={24} sm={8}>
              <Form.Item
                name="checkupDate"
                label="Ngày khám (YYYY-MM-DD)"
                rules={[{ required: true, message: 'Vui lòng nhập ngày khám' }]}
              >
                <Input placeholder="2026-09-15" maxLength={16} />
              </Form.Item>
            </Col>
            <Col xs={12} sm={8}>
              <Form.Item
                name="heightCm"
                label="Chiều cao (cm)"
                rules={[{ required: true, message: 'Nhập chiều cao' }]}
              >
                <Input type="number" step="0.5" />
              </Form.Item>
            </Col>
            <Col xs={12} sm={8}>
              <Form.Item
                name="weightKg"
                label="Cân nặng (kg)"
                rules={[{ required: true, message: 'Nhập cân nặng' }]}
              >
                <Input type="number" step="0.5" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="examinerName" label="Cán bộ / Đơn vị y tế thực hiện">
            <Input maxLength={120} />
          </Form.Item>
          <Form.Item name="conclusion" label="Kết luận khám sức khỏe">
            <Input maxLength={300} />
          </Form.Item>
          <Form.Item name="generalNote" label="Ghi chú chuyên môn">
            <Input.TextArea rows={2} maxLength={500} />
          </Form.Item>
        </Form>
      </Modal>
    </Space>
  );
};
