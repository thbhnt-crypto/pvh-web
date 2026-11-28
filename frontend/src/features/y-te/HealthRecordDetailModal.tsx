import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Descriptions,
  Divider,
  Form,
  Input,
  InputNumber,
  Modal,
  Row,
  Select,
  Skeleton,
  Space,
  Tag,
  Typography,
} from 'antd';
import { AlertTriangle, Edit3, FileText, HeartPulse, ShieldAlert } from 'lucide-react';
import type { SchoolHealthAccess } from './access';
import { schoolHealthApi } from './api';
import {
  BHYT_SIMULATION_DISCLAIMER,
  BLOOD_TYPE_LABELS,
  HEALTH_CLASSIFICATION_LABELS,
  SENSITIVE_HEALTH_AUDIT_BANNER,
  VISION_CATEGORY_LABELS,
  computeBmiValue,
  formatHealthDate,
  formatHealthDateTime,
  formatSchoolHealthError,
  getBhytStatusColor,
  getBhytStatusLabel,
  getBloodTypeLabel,
  getBmiCategoryColor,
  getBmiCategoryLabel,
  getHealthClassificationLabel,
  getHealthGenderLabel,
  getVisionCategoryColor,
  getVisionCategoryLabel,
} from './labels';
import type {
  GuardianHealthDeclarationPayload,
  StudentHealthRecordDto,
  UpsertHealthRecordPayload,
} from './types';

export interface HealthRecordDetailModalProps {
  open: boolean;
  studentId: number | null;
  summaryRecord?: StudentHealthRecordDto | null;
  access: SchoolHealthAccess;
  initialEditMode?: boolean;
  initialGuardianDeclareMode?: boolean;
  onClose: () => void;
}

export const HealthRecordDetailModal: React.FC<HealthRecordDetailModalProps> = ({
  open,
  studentId,
  summaryRecord,
  access,
  initialEditMode = false,
  initialGuardianDeclareMode = false,
  onClose,
}) => {
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [editMode, setEditMode] = useState(
    () => initialEditMode && access.canEditHealthRecords
  );
  const [guardianDeclareMode, setGuardianDeclareMode] = useState(
    () => initialGuardianDeclareMode && access.canGuardianDeclareAllergy
  );

  const [editForm] = Form.useForm<UpsertHealthRecordPayload>();
  const [guardianForm] = Form.useForm<GuardianHealthDeclarationPayload>();

  const watchedHeight = Form.useWatch('heightCm', editForm);
  const watchedWeight = Form.useWatch('weightKg', editForm);
  const previewBmi = computeBmiValue(watchedHeight, watchedWeight);

  const detailQuery = useQuery({
    queryKey: ['school-health', 'record-detail', studentId, access.roleMode],
    queryFn: () => schoolHealthApi.getRecordDetail(studentId!, access),
    enabled:
      open &&
      studentId !== null &&
      access.canViewSensitiveMedical &&
      !access.isPersonalOrChildScope,
    retry: false,
  });

  const record = detailQuery.data ?? summaryRecord ?? null;

  useEffect(() => {
    if (!open || !record) return;
    if (editMode) {
      editForm.setFieldsValue({
        heightCm: record.heightCm,
        weightKg: record.weightKg,
        visionLeft: record.visionLeft ?? '',
        visionRight: record.visionRight ?? '',
        visionCategory: record.visionCategory ?? 'NORMAL',
        bloodPressure: record.bloodPressure ?? '',
        heartRate: record.heartRate,
        bloodType: record.bloodType ?? undefined,
        healthClassification: record.healthClassification ?? 'TYPE_1',
        dentalStatus: record.dentalStatus ?? '',
        entStatus: record.entStatus ?? '',
        musculoskeletalStatus: record.musculoskeletalStatus ?? '',
        bhytCardNumber: record.bhytCardNumber ?? '',
        bhytExpiryDate: record.bhytExpiryDate ?? '',
        bhytPrimaryFacility: record.bhytPrimaryFacility ?? '',
        allergyWarnings: record.allergyWarnings ?? '',
        exerciseNotes: record.exerciseNotes ?? '',
        emergencyContactName: record.emergencyContactName ?? '',
        emergencyContactPhone: record.emergencyContactPhone ?? '',
        chronicDiseases: record.sensitiveMedical?.chronicDiseases ?? '',
        medicalHistory: record.sensitiveMedical?.medicalHistory ?? '',
        currentMedications: record.sensitiveMedical?.currentMedications ?? '',
        doctorPrivateNotes: record.sensitiveMedical?.doctorPrivateNotes ?? '',
        lastCheckupDate: record.lastCheckupDate ?? '',
        version: record.version,
      });
    }
    if (guardianDeclareMode) {
      guardianForm.setFieldsValue({
        allergyWarnings: record.allergyWarnings ?? '',
        exerciseNotes: record.exerciseNotes ?? '',
        emergencyContactName: record.emergencyContactName ?? '',
        emergencyContactPhone: record.emergencyContactPhone ?? '',
      });
    }
  }, [open, record, editMode, guardianDeclareMode, editForm, guardianForm]);

  const upsertMutation = useMutation({
    mutationFn: (values: UpsertHealthRecordPayload) =>
      schoolHealthApi.upsertRecord(studentId!, values, access),
    onSuccess: (updated) => {
      queryClient.setQueryData(
        ['school-health', 'record-detail', studentId, access.roleMode],
        updated
      );
      void queryClient.invalidateQueries({ queryKey: ['school-health', 'records'] });
      void queryClient.invalidateQueries({ queryKey: ['school-health', 'statistics'] });
      setEditMode(false);
      void message.success('Đã lưu cập nhật hồ sơ sức khỏe học sinh.');
    },
  });

  const guardianDeclareMutation = useMutation({
    mutationFn: async (_values: GuardianHealthDeclarationPayload) => {
      throw new Error('Khai báo thay đổi dị ứng cần liên hệ trực tiếp Phòng Y tế nhà trường.');
    },
  });

  const handleClose = () => {
    if (upsertMutation.isPending || guardianDeclareMutation.isPending) return;
    setEditMode(false);
    setGuardianDeclareMode(false);
    onClose();
  };

  return (
    <Modal
      open={open}
      onCancel={handleClose}
      width={780}
      style={{ maxWidth: 'calc(100vw - 24px)' }}
      destroyOnHidden
      title={
        <Space wrap>
          <HeartPulse size={18} color="#0B57D0" />
          <span>
            Hồ sơ sức khỏe học sinh
            {record ? ` — ${record.fullName} (${record.studentCode})` : ''}
          </span>
        </Space>
      }
      footer={
        editMode ? (
          <Space wrap>
            <Button onClick={() => setEditMode(false)} disabled={upsertMutation.isPending}>
              Hủy chỉnh sửa
            </Button>
            <Button
              type="primary"
              loading={upsertMutation.isPending}
              onClick={() => editForm.submit()}
            >
              Lưu hồ sơ sức khỏe
            </Button>
          </Space>
        ) : guardianDeclareMode ? (
          <Space wrap>
            <Button
              onClick={() => setGuardianDeclareMode(false)}
              disabled={guardianDeclareMutation.isPending}
            >
              Hủy
            </Button>
            <Button
              type="primary"
              loading={guardianDeclareMutation.isPending}
              onClick={() => guardianForm.submit()}
            >
              Lưu khai báo phụ huynh
            </Button>
          </Space>
        ) : (
          <Space wrap>
            {access.canEditHealthRecords && record && (
              <Button
                type="primary"
                ghost
                icon={<Edit3 size={15} />}
                onClick={() => setEditMode(true)}
              >
                Cập nhật hồ sơ sức khỏe
              </Button>
            )}
            {access.canGuardianDeclareAllergy && record && (
              <Button
                type="primary"
                ghost
                icon={<Edit3 size={15} />}
                onClick={() => setGuardianDeclareMode(true)}
              >
                Khai báo dị ứng / lưu ý đầu năm
              </Button>
            )}
            <Button onClick={handleClose}>Đóng</Button>
          </Space>
        )
      }
    >
      <Space direction="vertical" size="middle" style={{ width: '100%', minWidth: 0 }}>
        {access.showSensitiveAuditBanner && (
          <Alert
            type="warning"
            showIcon
            icon={<ShieldAlert size={18} />}
            data-testid="modal-sensitive-audit-banner"
            message={SENSITIVE_HEALTH_AUDIT_BANNER}
            description={
              record?.sensitiveMedical?.lastAuditedAt
                ? `Lượt truy cập bệnh án được ghi nhận lúc ${formatHealthDateTime(record.sensitiveMedical.lastAuditedAt)}.`
                : 'Hệ thống tự động lưu vết người xem, thời điểm và mã hồ sơ theo quy định bảo mật dữ liệu y tế học đường.'
            }
          />
        )}

        {detailQuery.isLoading && !record && <Skeleton active paragraph={{ rows: 6 }} />}

        {detailQuery.error && (
          <Alert
            type="error"
            showIcon
            message="Không tải được chi tiết hồ sơ sức khỏe"
            description={formatSchoolHealthError(detailQuery.error)}
          />
        )}

        {upsertMutation.error && (
          <Alert
            type="error"
            showIcon
            message="Chưa lưu được hồ sơ sức khỏe"
            description={formatSchoolHealthError(upsertMutation.error)}
          />
        )}

        {guardianDeclareMutation.error && (
          <Alert
            type="error"
            showIcon
            message="Chưa gửi được khai báo sức khỏe đầu năm"
            description={formatSchoolHealthError(guardianDeclareMutation.error)}
          />
        )}

        {record && !editMode && !guardianDeclareMode && (
          <>
            <Descriptions
              bordered
              size="small"
              column={{ xs: 1, sm: 2 }}
              title="1. Thông tin hành chính & Thể lực chung"
            >
              <Descriptions.Item label="Họ và tên">
                <strong>{record.fullName}</strong>
              </Descriptions.Item>
              <Descriptions.Item label="Mã học sinh">
                <code>{record.studentCode}</code>
              </Descriptions.Item>
              <Descriptions.Item label="Lớp / Khối">
                {record.className ? (
                  <Tag color="geekblue">
                    {record.className}
                    {record.gradeLevel ? ` (Khối ${record.gradeLevel})` : ''}
                  </Tag>
                ) : (
                  '—'
                )}
              </Descriptions.Item>
              <Descriptions.Item label="Giới tính / Ngày sinh">
                {getHealthGenderLabel(record.gender)} · {formatHealthDate(record.dateOfBirth)}
              </Descriptions.Item>
              <Descriptions.Item label="Chiều cao / Cân nặng">
                {record.heightCm != null ? `${record.heightCm} cm` : '—'} ·{' '}
                {record.weightKg != null ? `${record.weightKg} kg` : '—'}
              </Descriptions.Item>
              <Descriptions.Item label="Chỉ số BMI & Thể trạng">
                <Space wrap size={6}>
                  <strong>{record.bmi != null ? record.bmi.toFixed(1) : '—'}</strong>
                  <Tag color={getBmiCategoryColor(record.bmiCategory)}>
                    {getBmiCategoryLabel(record.bmiCategory)}
                  </Tag>
                </Space>
              </Descriptions.Item>
              <Descriptions.Item label="Thị lực (Trái / Phải)">
                Trái: <strong>{record.visionLeft || '—'}</strong> · Phải:{' '}
                <strong>{record.visionRight || '—'}</strong>
              </Descriptions.Item>
              <Descriptions.Item label="Phân loại thị lực">
                <Tag color={getVisionCategoryColor(record.visionCategory)}>
                  {getVisionCategoryLabel(record.visionCategory)}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Nhóm máu / Huyết áp">
                {getBloodTypeLabel(record.bloodType)} · Huyết áp: {record.bloodPressure || '—'}
              </Descriptions.Item>
              <Descriptions.Item label="Xếp loại sức khỏe">
                {getHealthClassificationLabel(record.healthClassification)} (Khám gần nhất:{' '}
                {formatHealthDate(record.lastCheckupDate)})
              </Descriptions.Item>
            </Descriptions>

            <Card
              size="small"
              style={{ borderColor: '#FCD34D', backgroundColor: '#FFFBEB' }}
              title={
                <Space>
                  <AlertTriangle size={16} color="#D97706" />
                  <span style={{ color: '#92400E' }}>
                    2. Cảnh báo dị ứng &amp; Lưu ý vận động (Chia sẻ với GVCN &amp; GV Thể dục)
                  </span>
                </Space>
              }
            >
              <Descriptions size="small" column={1}>
                <Descriptions.Item label="Cảnh báo dị ứng">
                  {record.allergyWarnings ? (
                    <Typography.Text strong style={{ color: '#B45309' }}>
                      {record.allergyWarnings}
                    </Typography.Text>
                  ) : (
                    'Không ghi nhận tiền sử dị ứng thức ăn / thuốc.'
                  )}
                </Descriptions.Item>
                <Descriptions.Item label="Lưu ý vận động">
                  {record.exerciseNotes || 'Tham gia học tập và vận động thể chất bình thường.'}
                </Descriptions.Item>
                {(record.emergencyContactName || record.emergencyContactPhone) && (
                  <Descriptions.Item label="Liên hệ khẩn cấp">
                    {[record.emergencyContactName, record.emergencyContactPhone]
                      .filter(Boolean)
                      .join(' — ')}
                  </Descriptions.Item>
                )}
              </Descriptions>
            </Card>

            <Descriptions
              bordered
              size="small"
              column={{ xs: 1, sm: 2 }}
              title="3. Bảo hiểm y tế học sinh (Dữ liệu mô phỏng)"
            >
              <Descriptions.Item label="Số thẻ BHYT (giả lập)">
                {record.bhytCardNumber ? <code>{record.bhytCardNumber}</code> : 'Chưa cập nhật'}
              </Descriptions.Item>
              <Descriptions.Item label="Trạng thái hạn thẻ">
                <Tag color={getBhytStatusColor(record.bhytStatus)}>
                  {getBhytStatusLabel(record.bhytStatus)}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Thời hạn sử dụng">
                {record.bhytValidFrom ? `${formatHealthDate(record.bhytValidFrom)} → ` : 'Đến '}
                {formatHealthDate(record.bhytExpiryDate)}
              </Descriptions.Item>
              <Descriptions.Item label="Nơi ĐKKCB ban đầu">
                {record.bhytPrimaryFacility || '—'}
              </Descriptions.Item>
            </Descriptions>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {BHYT_SIMULATION_DISCLAIMER}
            </Typography.Text>

            <Divider style={{ margin: '4px 0' }} />

            {access.canViewSensitiveMedical ? (
              <Card
                size="small"
                data-testid="sensitive-medical-section"
                style={{ borderColor: '#FCA5A5', backgroundColor: '#FEF2F2' }}
                title={
                  <Space wrap>
                    <FileText size={16} color="#DC2626" />
                    <span style={{ color: '#991B1B' }}>
                      4. Bệnh án chi tiết &amp; Điều trị (Dữ liệu nhạy cảm — Có ghi nhật ký kiểm toán)
                    </span>
                    <Tag color="red">Đã ghi nhật ký kiểm toán</Tag>
                  </Space>
                }
              >
                <Descriptions size="small" column={1}>
                  <Descriptions.Item label="Bệnh mãn tính">
                    {record.sensitiveMedical?.chronicDiseases || 'Không ghi nhận bệnh mãn tính.'}
                  </Descriptions.Item>
                  <Descriptions.Item label="Tiền sử bệnh án chi tiết">
                    {record.sensitiveMedical?.medicalHistory || 'Không có tiền sử bệnh án đặc biệt.'}
                  </Descriptions.Item>
                  <Descriptions.Item label="Thuốc đang điều trị">
                    {record.sensitiveMedical?.currentMedications || 'Không dùng thuốc điều trị định kỳ.'}
                  </Descriptions.Item>
                  {record.sensitiveMedical?.doctorPrivateNotes && (
                    <Descriptions.Item label="Ghi chú chuyên môn y tế">
                      {record.sensitiveMedical.doctorPrivateNotes}
                    </Descriptions.Item>
                  )}
                </Descriptions>
              </Card>
            ) : (
              <Alert
                type="info"
                showIcon
                data-testid="sensitive-medical-redacted-notice"
                message="Bệnh án chi tiết được bảo mật theo phân quyền Y tế học đường"
                description="Tài khoản Giáo viên chủ nhiệm chỉ xem chỉ số thể chất chung, thẻ BHYT và cảnh báo dị ứng / lưu ý vận động. Thông tin bệnh mãn tính, tiền sử bệnh án và thuốc điều trị chỉ dành cho Nhân viên Y tế, Ban Giám hiệu và Phụ huynh của học sinh."
              />
            )}
          </>
        )}

        {record && editMode && access.canEditHealthRecords && (
          <Form<UpsertHealthRecordPayload>
            form={editForm}
            layout="vertical"
            onFinish={(values) => {
              if (upsertMutation.isPending) return;
              upsertMutation.mutate({
                ...values,
                version: record.version,
              });
            }}
          >
            <Row gutter={12}>
              <Col xs={24} sm={8}>
                <Form.Item name="heightCm" label="Chiều cao (cm)">
                  <InputNumber min={80} max={230} step={0.5} style={{ width: '100%' }} />
                </Form.Item>
              </Col>
              <Col xs={24} sm={8}>
                <Form.Item name="weightKg" label="Cân nặng (kg)">
                  <InputNumber min={15} max={180} step={0.5} style={{ width: '100%' }} />
                </Form.Item>
              </Col>
              <Col xs={24} sm={8}>
                <Form.Item label="BMI tự tính">
                  <Input
                    readOnly
                    value={previewBmi != null ? `${previewBmi.toFixed(1)} kg/m²` : '—'}
                  />
                </Form.Item>
              </Col>
              <Col xs={12} sm={8}>
                <Form.Item name="visionLeft" label="Thị lực mắt trái">
                  <Input placeholder="Ví dụ: 10/10 hoặc 7/10" maxLength={32} />
                </Form.Item>
              </Col>
              <Col xs={12} sm={8}>
                <Form.Item name="visionRight" label="Thị lực mắt phải">
                  <Input placeholder="Ví dụ: 10/10 hoặc 8/10" maxLength={32} />
                </Form.Item>
              </Col>
              <Col xs={24} sm={8}>
                <Form.Item name="visionCategory" label="Phân loại thị lực">
                  <Select
                    options={[
                      { value: 'NORMAL', label: VISION_CATEGORY_LABELS.NORMAL },
                      { value: 'MILD_MYOPIA', label: VISION_CATEGORY_LABELS.MILD_MYOPIA },
                      { value: 'MODERATE_MYOPIA', label: VISION_CATEGORY_LABELS.MODERATE_MYOPIA },
                      { value: 'SEVERE_MYOPIA', label: VISION_CATEGORY_LABELS.SEVERE_MYOPIA },
                      { value: 'ASTIGMATISM', label: VISION_CATEGORY_LABELS.ASTIGMATISM },
                    ]}
                  />
                </Form.Item>
              </Col>
              <Col xs={12} sm={8}>
                <Form.Item name="bloodType" label="Nhóm máu">
                  <Select
                    allowClear
                    options={['A', 'B', 'AB', 'O', 'UNKNOWN'].map((k) => ({
                      value: k,
                      label: BLOOD_TYPE_LABELS[k],
                    }))}
                  />
                </Form.Item>
              </Col>
              <Col xs={12} sm={8}>
                <Form.Item name="bloodPressure" label="Huyết áp (mmHg)">
                  <Input placeholder="Ví dụ: 110/70" maxLength={24} />
                </Form.Item>
              </Col>
              <Col xs={24} sm={8}>
                <Form.Item name="healthClassification" label="Phân loại sức khỏe">
                  <Select
                    options={['TYPE_1', 'TYPE_2', 'TYPE_3', 'TYPE_4', 'TYPE_5'].map((k) => ({
                      value: k,
                      label: HEALTH_CLASSIFICATION_LABELS[k],
                    }))}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={8}>
                <Form.Item name="bhytCardNumber" label="Số thẻ BHYT (giả lập)">
                  <Input placeholder="Ví dụ: HS4797938000123" maxLength={30} />
                </Form.Item>
              </Col>
              <Col xs={24} sm={8}>
                <Form.Item name="bhytExpiryDate" label="Hạn sử dụng BHYT (YYYY-MM-DD)">
                  <Input placeholder="2027-12-31" maxLength={16} />
                </Form.Item>
              </Col>
              <Col xs={24} sm={8}>
                <Form.Item name="bhytPrimaryFacility" label="Nơi ĐKKCB ban đầu">
                  <Input placeholder="BV Đa khoa Khu vực Hóc Môn" maxLength={160} />
                </Form.Item>
              </Col>
            </Row>

            <Form.Item name="allergyWarnings" label="Cảnh báo dị ứng (chia sẻ cho GVCN)">
              <Input.TextArea rows={2} maxLength={500} placeholder="Ghi rõ dị ứng thức ăn, thuốc, phấn hoa..." />
            </Form.Item>
            <Form.Item name="exerciseNotes" label="Lưu ý vận động thể chất (chia sẻ cho GVCN & GV Thể dục)">
              <Input.TextArea rows={2} maxLength={500} placeholder="Lưu ý khi học Thể dục, hoạt động ngoài trời..." />
            </Form.Item>

            <Divider orientation="left" plain>
              Phần bệnh án nhạy cảm (Có ghi nhật ký kiểm toán — Ẩn với GVCN)
            </Divider>
            <Form.Item name="chronicDiseases" label="Bệnh mãn tính">
              <Input.TextArea rows={2} maxLength={600} />
            </Form.Item>
            <Form.Item name="medicalHistory" label="Tiền sử bệnh án chi tiết">
              <Input.TextArea rows={2} maxLength={1000} />
            </Form.Item>
            <Form.Item name="currentMedications" label="Thuốc đang điều trị">
              <Input.TextArea rows={2} maxLength={600} />
            </Form.Item>
          </Form>
        )}

        {record && guardianDeclareMode && access.canGuardianDeclareAllergy && (
          <Form<GuardianHealthDeclarationPayload>
            form={guardianForm}
            layout="vertical"
            onFinish={(values) => {
              if (guardianDeclareMutation.isPending) return;
              guardianDeclareMutation.mutate({
                allergyWarnings: values.allergyWarnings?.trim() || null,
                exerciseNotes: values.exerciseNotes?.trim() || null,
                emergencyContactName: values.emergencyContactName?.trim() || null,
                emergencyContactPhone: values.emergencyContactPhone?.trim() || null,
              });
            }}
          >
            <Alert
              type="info"
              showIcon
              style={{ marginBottom: 12 }}
              message="Khai báo sức khỏe & dị ứng đầu năm dành cho Phụ huynh"
              description="Thông tin dị ứng và lưu ý vận động sẽ được chuyển đến Phòng Y tế và Giáo viên chủ nhiệm để phối hợp chăm sóc học sinh tại trường."
            />
            <Form.Item name="allergyWarnings" label="Cảnh báo dị ứng của con">
              <Input.TextArea
                rows={3}
                maxLength={500}
                placeholder="Ví dụ: Dị ứng tôm cua, đậu phộng, kháng sinh nhóm Penicillin..."
              />
            </Form.Item>
            <Form.Item name="exerciseNotes" label="Lưu ý vận động / sinh hoạt tại trường">
              <Input.TextArea
                rows={3}
                maxLength={500}
                placeholder="Ví dụ: Hạn chế chạy bền dưới trời nắng gắt..."
              />
            </Form.Item>
            <Row gutter={12}>
              <Col xs={24} sm={12}>
                <Form.Item name="emergencyContactName" label="Người liên hệ khẩn cấp">
                  <Input maxLength={120} placeholder="Họ tên cha/mẹ" />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item name="emergencyContactPhone" label="Số điện thoại khẩn cấp">
                  <Input maxLength={24} placeholder="09xxxxxxxx" />
                </Form.Item>
              </Col>
            </Row>
          </Form>
        )}
      </Space>
    </Modal>
  );
};
