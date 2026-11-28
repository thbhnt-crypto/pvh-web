import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  Avatar,
  Button,
  Card,
  Checkbox,
  Descriptions,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Skeleton,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'antd';
import { ArrowLeft, Edit3, Plus, ShieldAlert, Trash2, Users } from 'lucide-react';
import { useAuth } from '@/context/useAuth';
import { UnifiedErrorAlert } from '@/components/common/UnifiedErrorState';
import { LOAN_STATUS_COLORS, LOAN_STATUS_LABELS } from '@/features/thu-vien/physicalApi';
import { profileApi } from './api';
import { StudentAffairsTab } from './StudentAffairsTab';
import {
  FAMILY_RELATION_LABELS,
  formatProfileDate,
  getAdmissionMethodLabel,
  getFamilyRelationLabel,
  getGenderLabel,
  getPolicyFlagLabel,
  getStudentStatusColor,
  getStudentStatusLabel,
} from './labels';
import type {
  StudentFamilyMember,
  StudentFamilyMemberInput,
  StudentProfileDetail,
  UpdateStudentContactPayload,
} from './types';

interface FamilyFormValues {
  members: Array<StudentFamilyMemberInput & { hasAccount?: boolean }>;
}

const STUDENT_LOAN_STATUS_LABELS: Record<string, string> = {
  ...LOAN_STATUS_LABELS,
  ACTIVE: 'Đang mượn',
  EXPIRED: 'Đã hết hạn',
};

const STUDENT_LOAN_STATUS_COLORS: Record<string, string> = {
  ...LOAN_STATUS_COLORS,
  ACTIVE: 'processing',
  EXPIRED: 'default',
};

export const StudentProfileDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { message } = App.useApp();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState('identity');
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [familyModalOpen, setFamilyModalOpen] = useState(false);

  const numericId = id && /^\d+$/.test(id) ? Number(id) : NaN;
  const validId = Number.isSafeInteger(numericId) && numericId > 0;

  const detailQuery = useQuery({
    queryKey: ['profiles', 'student-detail', user?.id, numericId],
    queryFn: () => profileApi.getStudentDetail(numericId, user),
    enabled: validId,
    retry: false,
  });

  const attendanceQuery = useQuery({
    queryKey: ['profiles', 'student-attendance', user?.id, numericId],
    queryFn: () => profileApi.getStudentAttendanceSummary(numericId, user),
    enabled: validId && activeTab === 'attendance' && detailQuery.isSuccess,
    retry: false,
  });

  const libraryQuery = useQuery({
    queryKey: ['profiles', 'student-library', user?.id, numericId],
    queryFn: () => profileApi.getStudentLibrary(numericId, user),
    enabled: validId && activeTab === 'library' && detailQuery.isSuccess,
    retry: false,
  });

  const contactMutation = useMutation({
    mutationFn: (payload: UpdateStudentContactPayload) =>
      profileApi.updateStudentContact(numericId, payload, user),
    onSuccess: (result) => {
      queryClient.setQueryData(['profiles', 'student-detail', user?.id, numericId], result);
      void queryClient.invalidateQueries({ queryKey: ['profiles', 'students'] });
      void queryClient.invalidateQueries({ queryKey: ['profiles', 'me'] });
      setContactModalOpen(false);
      void message.success('Đã lưu thông tin liên lạc học sinh.');
    },
  });

  const familyMutation = useMutation({
    mutationFn: (members: StudentFamilyMemberInput[]) =>
      profileApi.updateStudentFamily(
        numericId,
        {
          version: detailQuery.data?.data.version ?? 0,
          members,
        },
        user
      ),
    onSuccess: (result) => {
      queryClient.setQueryData(['profiles', 'student-detail', user?.id, numericId], result);
      void queryClient.invalidateQueries({ queryKey: ['profiles', 'me'] });
      setFamilyModalOpen(false);
      void message.success('Đã cập nhật danh sách thành viên gia đình.');
    },
  });

  if (!validId) {
    return (
      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        <Alert type="error" showIcon message="Mã hồ sơ học sinh không hợp lệ." />
        <Link to="/portal/ho-so-hoc-sinh">
          <Button icon={<ArrowLeft size={16} />}>Quay lại danh sách học sinh</Button>
        </Link>
      </Space>
    );
  }

  if (detailQuery.isLoading) {
    return (
      <Card style={{ borderRadius: 8 }}>
        <Skeleton active avatar paragraph={{ rows: 8 }} />
      </Card>
    );
  }

  if (detailQuery.error || !detailQuery.data) {
    return (
      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        <UnifiedErrorAlert
          title="Không có quyền truy cập hoặc không tìm thấy hồ sơ học sinh"
          error={detailQuery.error}
          fallbackDescription="Hồ sơ học sinh nằm ngoài phạm vi phân quyền của tài khoản hiện tại."
          backPath="/portal/ho-so-hoc-sinh"
          backLabel="Quay lại danh sách"
          onRetry={() => void detailQuery.refetch()}
        />
      </Space>
    );
  }

  const profile: StudentProfileDetail = detailQuery.data.data;
  const currentVersion = profile.version ?? 0;

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <Link to="/portal/ho-so-hoc-sinh">
          <Button icon={<ArrowLeft size={16} />}>Danh sách học sinh</Button>
        </Link>
      </div>

      {/* Header Summary Card */}
      <Card
        style={{
          borderRadius: 10,
          border: '1px solid #D9E1EA',
          background: 'linear-gradient(135deg, #173B5B 0%, #1E4E79 100%)',
          color: '#FFFFFF',
        }}
        styles={{ body: { padding: '22px 24px' } }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
          <Space size="middle" wrap>
            <Avatar
              size={64}
              src={profile.identity.photoUrl || undefined}
              style={{ backgroundColor: '#0B57D0', fontSize: 24, fontWeight: 700, border: '2px solid #93C5FD' }}
            >
              {profile.identity.firstName?.slice(0, 1).toUpperCase() ||
                profile.identity.fullName.trim().slice(-1).toUpperCase()}
            </Avatar>
            <div>
              <Space wrap align="center">
                <Typography.Title level={3} style={{ margin: 0, color: '#FFFFFF' }}>
                  {profile.identity.fullName}
                </Typography.Title>
                <Tag color={getStudentStatusColor(profile.schooling.status)}>
                  {getStudentStatusLabel(profile.schooling.status)}
                </Tag>
              </Space>
              <div style={{ marginTop: 6, color: '#E2E8F0', fontSize: 13 }}>
                Mã HS: <strong>{profile.studentCode}</strong> · Mã Bộ GD&ĐT:{' '}
                <strong>{profile.moetStudentId || '—'}</strong> · Lớp:{' '}
                <strong>{profile.schooling.currentClass?.name || '—'}</strong>
                {profile.schooling.currentClass?.homeroomTeacher
                  ? ` (GVCN: ${profile.schooling.currentClass.homeroomTeacher})`
                  : ''}
              </div>
            </div>
          </Space>
          <Tag color="cyan" style={{ fontSize: 12 }}>
            Phiên bản hồ sơ #{currentVersion}
          </Tag>
        </div>
      </Card>

      {/* 7 Detail Tabs */}
      <Card style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}>
        <Tabs
          activeKey={activeTab}
          onChange={setActiveTab}
          destroyOnHidden
          items={[
            {
              key: 'identity',
              label: 'Lý lịch',
              children: (
                <Space direction="vertical" size="large" style={{ width: '100%' }}>
                  <Descriptions
                    title="Thông tin nhân thân & Định danh"
                    bordered
                    size="middle"
                    column={{ xs: 1, sm: 1, md: 2 }}
                  >
                    <Descriptions.Item label="Họ và tên đầy đủ">
                      <strong>{profile.identity.fullName}</strong>
                    </Descriptions.Item>
                    <Descriptions.Item label="Tách họ / đệm / tên">
                      {[profile.identity.lastName, profile.identity.middleName, profile.identity.firstName]
                        .filter(Boolean)
                        .join(' · ') || '—'}
                    </Descriptions.Item>
                    <Descriptions.Item label="Giới tính">{getGenderLabel(profile.identity.gender)}</Descriptions.Item>
                    <Descriptions.Item label="Ngày sinh">
                      {formatProfileDate(profile.identity.dateOfBirth)}
                    </Descriptions.Item>
                    <Descriptions.Item label="Nơi sinh">{profile.identity.birthPlace || '—'}</Descriptions.Item>
                    <Descriptions.Item label="Quê quán">{profile.identity.hometown || '—'}</Descriptions.Item>
                    <Descriptions.Item label="Dân tộc">{profile.identity.ethnicity || '—'}</Descriptions.Item>
                    <Descriptions.Item label="Tôn giáo">{profile.identity.religion || '—'}</Descriptions.Item>
                    <Descriptions.Item label="Quốc tịch">{profile.identity.nationality || '—'}</Descriptions.Item>
                    <Descriptions.Item label="Số định danh cá nhân / CCCD">
                      {profile.identity.identityNumber ? <code>{profile.identity.identityNumber}</code> : '—'}
                    </Descriptions.Item>
                  </Descriptions>

                  {/* Khối sensitive CHỈ hiển thị khi API trả về khác null */}
                  {profile.sensitive !== null && profile.sensitive !== undefined && (
                    <Card
                      size="small"
                      title={
                        <Space>
                          <ShieldAlert size={16} color="#B45309" />
                          <span style={{ color: '#92400E', fontWeight: 600 }}>
                            Thông tin chính sách & Bảo hiểm y tế (Nhạy cảm)
                          </span>
                        </Space>
                      }
                      style={{ borderColor: '#FCD34D', backgroundColor: '#FFFBEB' }}
                    >
                      <Descriptions column={{ xs: 1, sm: 1, md: 2 }} size="small" bordered>
                        <Descriptions.Item label="Diện chính sách ưu tiên">
                          {profile.sensitive.policyFlags.length > 0 ? (
                            <Space wrap>
                              {profile.sensitive.policyFlags.map((flag) => (
                                <Tag key={flag} color="volcano">
                                  {getPolicyFlagLabel(flag)}
                                </Tag>
                              ))}
                            </Space>
                          ) : (
                            'Không thuộc diện ưu tiên đặc biệt'
                          )}
                        </Descriptions.Item>
                        <Descriptions.Item label="Mã số Bảo hiểm y tế">
                          {profile.sensitive.healthInsuranceNo ? (
                            <code>{profile.sensitive.healthInsuranceNo}</code>
                          ) : (
                            '—'
                          )}
                        </Descriptions.Item>
                        <Descriptions.Item label="Ghi chú hỗ trợ nội bộ">
                          {profile.sensitive.notesPrivate || 'Không có ghi chú riêng.'}
                        </Descriptions.Item>
                      </Descriptions>
                    </Card>
                  )}
                </Space>
              ),
            },
            {
              key: 'contact',
              label: 'Liên lạc',
              children:
                profile.contact === null ? (
                  <Alert
                    type="info"
                    showIcon
                    message="Thông tin liên lạc chi tiết không hiển thị đối với phạm vi giảng dạy bộ môn."
                  />
                ) : (
                  <Space direction="vertical" size="middle" style={{ width: '100%' }}>
                    {profile.permissions.canEditContact && (
                      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                        <Button
                          type="primary"
                          icon={<Edit3 size={15} />}
                          onClick={() => {
                            contactMutation.reset();
                            setContactModalOpen(true);
                          }}
                        >
                          Chỉnh sửa liên lạc
                        </Button>
                      </div>
                    )}
                    <Descriptions bordered size="middle" column={{ xs: 1, sm: 1, md: 2 }}>
                      <Descriptions.Item label="Địa chỉ thường trú">
                        {profile.contact.permanentAddress || '—'}
                      </Descriptions.Item>
                      <Descriptions.Item label="Chỗ ở hiện nay">
                        {profile.contact.currentAddress || '—'}
                      </Descriptions.Item>
                      <Descriptions.Item label="Điện thoại liên hệ">
                        {profile.contact.phone ? <code>{profile.contact.phone}</code> : '—'}
                      </Descriptions.Item>
                      <Descriptions.Item label="Email cá nhân">
                        {profile.contact.personalEmail || '—'}
                      </Descriptions.Item>
                    </Descriptions>
                  </Space>
                ),
            },
            {
              key: 'family',
              label: 'Gia đình',
              children: (
                <Space direction="vertical" size="middle" style={{ width: '100%' }}>
                  {profile.permissions.canEditContact && (
                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <Button
                        type="primary"
                        icon={<Users size={15} />}
                        onClick={() => {
                          familyMutation.reset();
                          setFamilyModalOpen(true);
                        }}
                      >
                        Cập nhật thông tin gia đình
                      </Button>
                    </div>
                  )}
                  {profile.family.length === 0 ? (
                    <Empty description="Không có thông tin thành viên gia đình hiển thị trong phạm vi này." />
                  ) : (
                    <Table<StudentFamilyMember>
                      rowKey={(row, idx) => String(row.id ?? `${row.relation}-${idx}`)}
                      pagination={false}
                      scroll={{ x: 820 }}
                      dataSource={profile.family}
                      columns={[
                        {
                          title: 'Quan hệ',
                          dataIndex: 'relation',
                          width: 130,
                          render: (rel: string) => <Tag color="blue">{getFamilyRelationLabel(rel)}</Tag>,
                        },
                        {
                          title: 'Họ và tên',
                          dataIndex: 'fullName',
                          render: (name: string, r) => (
                            <Space wrap>
                              <strong>{name}</strong>
                              {r.isPrimaryContact && <Tag color="green">Liên hệ chính</Tag>}
                              {r.hasAccount && <Tag color="purple">Đã có tài khoản PH</Tag>}
                            </Space>
                          ),
                        },
                        {
                          title: 'Năm sinh',
                          dataIndex: 'birthYear',
                          width: 95,
                          render: (y: number | null) => y || '—',
                        },
                        {
                          title: 'Nghề nghiệp',
                          dataIndex: 'occupation',
                          render: (occ: string | null) => occ || '—',
                        },
                        {
                          title: 'Nơi làm việc',
                          dataIndex: 'workplace',
                          render: (wp: string | null) => wp || '—',
                        },
                        {
                          title: 'Điện thoại',
                          dataIndex: 'phone',
                          width: 135,
                          render: (ph: string | null) => (ph ? <code>{ph}</code> : '—'),
                        },
                        {
                          title: 'Email',
                          dataIndex: 'email',
                          render: (em: string | null) => em || '—',
                        },
                      ]}
                    />
                  )}
                </Space>
              ),
            },
            {
              key: 'schooling',
              label: 'Quá trình học',
              children: (
                <Space direction="vertical" size="large" style={{ width: '100%' }}>
                  <Descriptions
                    title="Thông tin học vụ & Tuyển sinh"
                    bordered
                    size="middle"
                    column={{ xs: 1, sm: 1, md: 2 }}
                  >
                    <Descriptions.Item label="Năm nhập học">{profile.schooling.enrollmentYear}</Descriptions.Item>
                    <Descriptions.Item label="Trạng thái hiện tại">
                      <Tag color={getStudentStatusColor(profile.schooling.status)}>
                        {getStudentStatusLabel(profile.schooling.status)}
                      </Tag>
                    </Descriptions.Item>
                    <Descriptions.Item label="Lớp hiện tại">
                      {profile.schooling.currentClass?.name || '—'}
                    </Descriptions.Item>
                    <Descriptions.Item label="Giáo viên chủ nhiệm">
                      {profile.schooling.currentClass?.homeroomTeacher || '—'}
                    </Descriptions.Item>
                    <Descriptions.Item label="Tổ hợp môn CT 2018">
                      {profile.schooling.combination
                        ? `${profile.schooling.combination.code} — ${profile.schooling.combination.name}`
                        : 'Chưa phân tổ hợp'}
                    </Descriptions.Item>
                    <Descriptions.Item label="Trường THCS tốt nghiệp">
                      {profile.schooling.previousSchool || '—'}
                    </Descriptions.Item>
                    <Descriptions.Item label="Hình thức & Điểm tuyển sinh 10">
                      {getAdmissionMethodLabel(profile.schooling.admissionMethod)}
                      {profile.schooling.admissionScore !== null
                        ? ` · ${profile.schooling.admissionScore} điểm`
                        : ''}
                    </Descriptions.Item>
                    <Descriptions.Item label="Ngày kết nạp Đoàn TNCS">
                      {formatProfileDate(profile.schooling.youthUnionJoinedAt)}
                    </Descriptions.Item>
                  </Descriptions>

                  <Card size="small" title="Lịch sử xếp lớp & Biến động học vụ">
                    <Table
                      rowKey={(r, i) => `${r.effectiveDate}-${r.toClass}-${i}`}
                      pagination={false}
                      scroll={{ x: 680 }}
                      dataSource={profile.schooling.history}
                      locale={{ emptyText: 'Chưa ghi nhận biến động chuyển lớp / trạng thái.' }}
                      columns={[
                        {
                          title: 'Ngày hiệu lực',
                          dataIndex: 'effectiveDate',
                          width: 130,
                          render: (d: string) => formatProfileDate(d),
                        },
                        {
                          title: 'Chuyển lớp',
                          render: (_, r) => `${r.fromClass || 'Đầu cấp'} → ${r.toClass || '—'}`,
                        },
                        {
                          title: 'Trạng thái',
                          render: (_, r) =>
                            `${r.fromStatus ? getStudentStatusLabel(r.fromStatus) : '—'} → ${getStudentStatusLabel(
                              r.toStatus
                            )}`,
                        },
                        {
                          title: 'Số quyết định',
                          dataIndex: 'decisionNo',
                          render: (no: string | null) => no || '—',
                        },
                        {
                          title: 'Lý do',
                          dataIndex: 'reason',
                          render: (rs: string | null) => rs || '—',
                        },
                      ]}
                    />
                  </Card>
                </Space>
              ),
            },
            {
              key: 'attendance',
              label: 'Chuyên cần',
              children: attendanceQuery.error ? (
                <Alert type="error" showIcon message={(attendanceQuery.error as Error).message} />
              ) : (attendanceQuery.data?.data.length ?? 0) === 0 ? (
                <Empty description="Chưa có dữ liệu tổng hợp chuyên cần ở giai đoạn hiện tại." />
              ) : (
                <Table
                  rowKey={(r, i) => `${r.termName}-${i}`}
                  loading={attendanceQuery.isLoading}
                  dataSource={attendanceQuery.data?.data ?? []}
                  pagination={false}
                  scroll={{ x: 600 }}
                  columns={[
                    { title: 'Học kỳ', dataIndex: 'termName' },
                    { title: 'Vắng có phép', dataIndex: 'excusedAbsences' },
                    { title: 'Vắng không phép', dataIndex: 'unexcusedAbsences' },
                    { title: 'Đi trễ', dataIndex: 'lateCount' },
                    { title: 'Ghi chú', dataIndex: 'note', render: (v: string | null | undefined) => v || '—' },
                  ]}
                />
              ),
            },
            {
              key: 'rewards',
              label: 'Khen thưởng/Kỷ luật',
              children: (
                <StudentAffairsTab
                  studentId={profile.id}
                  studentName={profile.identity.fullName}
                />
              ),
            },
            {
              key: 'library',
              label: 'Thư viện',
              children: libraryQuery.error ? (
                <Alert
                  type="error"
                  showIcon
                  message={(libraryQuery.error as Error).message}
                  action={
                    <Button size="small" onClick={() => void libraryQuery.refetch()}>
                      Thử lại
                    </Button>
                  }
                />
              ) : (libraryQuery.data?.data.length ?? 0) === 0 ? (
                <Empty description="Chưa phát sinh lượt mượn sách tại thư viện trường ở giai đoạn hiện tại." />
              ) : (
                <Table
                  rowKey={(r, i) => String(r.id ?? i)}
                  loading={libraryQuery.isLoading}
                  dataSource={libraryQuery.data?.data ?? []}
                  pagination={false}
                  scroll={{ x: 680 }}
                  columns={[
                    {
                      title: 'Loại sách',
                      dataIndex: 'kind',
                      width: 120,
                      render: (k: string | undefined) =>
                        k === 'DIGITAL' ? (
                          <Tag color="blue">Sách số</Tag>
                        ) : (
                          <Tag color="geekblue">Sách giấy</Tag>
                        ),
                    },
                    { title: 'Nhan đề sách', dataIndex: 'title' },
                    {
                      title: 'Mã vạch / Mã sách',
                      key: 'ref',
                      width: 145,
                      render: (_, r) =>
                        r.barcodeOrRef || r.barcode || r.bookCode ? (
                          <code>{r.barcodeOrRef || r.barcode || r.bookCode}</code>
                        ) : (
                          '—'
                        ),
                    },
                    {
                      title: 'Ngày mượn',
                      dataIndex: 'borrowedAt',
                      width: 120,
                      render: (d: string) => formatProfileDate(d),
                    },
                    {
                      title: 'Hạn trả',
                      dataIndex: 'dueAt',
                      width: 120,
                      render: (d: string | null | undefined) => formatProfileDate(d),
                    },
                    {
                      title: 'Trạng thái',
                      key: 'status',
                      width: 160,
                      render: (_, r) => (
                        <Space size={4}>
                          <Tag color={STUDENT_LOAN_STATUS_COLORS[r.status] ?? 'default'}>
                            {STUDENT_LOAN_STATUS_LABELS[r.status] ?? r.status}
                          </Tag>
                          {typeof r.lateDays === 'number' && r.lateDays > 0 && (
                            <Tag color="red">Trễ {r.lateDays} ngày</Tag>
                          )}
                        </Space>
                      ),
                    },
                  ]}
                />
              ),
            },
          ]}
        />
      </Card>

      {/* Modal sửa liên lạc */}
      {profile.contact && (
        <Modal
          open={contactModalOpen}
          title={`Chỉnh sửa thông tin liên lạc — ${profile.identity.fullName}`}
          onCancel={() => {
            if (!contactMutation.isPending) setContactModalOpen(false);
          }}
          footer={null}
          destroyOnHidden
        >
          {contactMutation.error && (
            <Alert
              type="error"
              showIcon
              style={{ marginBottom: 16 }}
              message={contactMutation.error instanceof Error ? contactMutation.error.message : 'Cập nhật thất bại'}
            />
          )}
          <Form
            key={`contact-${profile.id}-${currentVersion}`}
            layout="vertical"
            initialValues={{
              permanentAddress: profile.contact.permanentAddress,
              currentAddress: profile.contact.currentAddress,
              phone: profile.contact.phone ?? '',
              personalEmail: profile.contact.personalEmail ?? '',
            }}
            onFinish={(values: {
              permanentAddress: string;
              currentAddress: string;
              phone: string;
              personalEmail?: string;
            }) => {
              contactMutation.mutate({
                version: currentVersion,
                permanentAddress: values.permanentAddress,
                currentAddress: values.currentAddress,
                phone: values.phone,
                personalEmail: values.personalEmail?.trim() ? values.personalEmail.trim() : null,
              });
            }}
          >
            <Form.Item
              name="permanentAddress"
              label="Địa chỉ thường trú"
              rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập địa chỉ thường trú' }]}
            >
              <Input maxLength={300} />
            </Form.Item>
            <Form.Item
              name="currentAddress"
              label="Chỗ ở hiện nay"
              rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập chỗ ở hiện nay' }]}
            >
              <Input maxLength={300} />
            </Form.Item>
            <Form.Item
              name="phone"
              label="Điện thoại liên hệ"
              rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập số điện thoại' }]}
            >
              <Input maxLength={32} />
            </Form.Item>
            <Form.Item name="personalEmail" label="Email cá nhân">
              <Input type="email" maxLength={160} />
            </Form.Item>
            <Space style={{ justifyContent: 'flex-end', width: '100%' }}>
              <Button onClick={() => setContactModalOpen(false)} disabled={contactMutation.isPending}>
                Hủy
              </Button>
              <Button type="primary" htmlType="submit" loading={contactMutation.isPending}>
                Lưu liên lạc
              </Button>
            </Space>
          </Form>
        </Modal>
      )}

      {/* Modal cập nhật gia đình */}
      <Modal
        open={familyModalOpen}
        title={`Cập nhật thông tin gia đình — ${profile.identity.fullName}`}
        width={760}
        onCancel={() => {
          if (!familyMutation.isPending) setFamilyModalOpen(false);
        }}
        footer={null}
        destroyOnHidden
      >
        {familyMutation.error && (
          <Alert
            type="error"
            showIcon
            style={{ marginBottom: 16 }}
            message={familyMutation.error instanceof Error ? familyMutation.error.message : 'Cập nhật thất bại'}
          />
        )}
        <Form<FamilyFormValues>
          key={`family-${profile.id}-${currentVersion}`}
          layout="vertical"
          initialValues={{
            members: profile.family.map((m) => ({
              id: m.id,
              relation: m.relation,
              fullName: m.fullName,
              birthYear: m.birthYear,
              occupation: m.occupation ?? '',
              workplace: m.workplace ?? '',
              phone: m.phone ?? '',
              email: m.email ?? '',
              isPrimaryContact: m.isPrimaryContact,
              hasAccount: m.hasAccount,
            })),
          }}
          onFinish={(values) => {
            const cleaned: StudentFamilyMemberInput[] = (values.members || []).map((m) => ({
              ...(m.id !== undefined ? { id: m.id } : {}),
              relation: m.relation,
              fullName: m.fullName,
              birthYear: m.birthYear ?? null,
              occupation: m.occupation?.trim() || null,
              workplace: m.workplace?.trim() || null,
              phone: m.phone?.trim() || null,
              email: m.email?.trim() || null,
              isPrimaryContact: Boolean(m.isPrimaryContact),
            }));
            familyMutation.mutate(cleaned);
          }}
        >
          <Form.List name="members">
            {(fields, { add, remove }) => (
              <Space direction="vertical" style={{ width: '100%' }} size="middle">
                {fields.map((field) => {
                  const memberRecord = profile.family[field.name];
                  const lockedAccount = Boolean(memberRecord?.hasAccount);
                  return (
                    <Card
                      key={field.key}
                      size="small"
                      style={{ backgroundColor: '#F8FAFC', borderColor: '#E2E8F0' }}
                      extra={
                        <Button
                          size="small"
                          danger
                          icon={<Trash2 size={14} />}
                          disabled={lockedAccount}
                          title={
                            lockedAccount
                              ? 'Thành viên đã liên kết tài khoản phụ huynh không thể xóa trực tiếp'
                              : 'Xóa thành viên'
                          }
                          onClick={() => remove(field.name)}
                        >
                          Xóa
                        </Button>
                      }
                    >
                      <Form.Item name={[field.name, 'id']} hidden>
                        <InputNumber />
                      </Form.Item>
                      <Space wrap style={{ width: '100%' }}>
                        <Form.Item
                          name={[field.name, 'relation']}
                          label="Quan hệ"
                          rules={[{ required: true, message: 'Chọn quan hệ' }]}
                          style={{ width: 150 }}
                        >
                          <Select
                            options={Object.entries(FAMILY_RELATION_LABELS).map(([value, label]) => ({
                              value,
                              label,
                            }))}
                          />
                        </Form.Item>
                        <Form.Item
                          name={[field.name, 'fullName']}
                          label="Họ và tên"
                          rules={[{ required: true, whitespace: true, message: 'Nhập họ tên' }]}
                          style={{ minWidth: 220, flex: 1 }}
                        >
                          <Input maxLength={128} />
                        </Form.Item>
                        <Form.Item name={[field.name, 'birthYear']} label="Năm sinh" style={{ width: 110 }}>
                          <InputNumber
                            min={1930}
                            max={new Date().getFullYear()}
                            precision={0}
                            style={{ width: '100%' }}
                          />
                        </Form.Item>
                      </Space>
                      <Space wrap style={{ width: '100%' }}>
                        <Form.Item name={[field.name, 'occupation']} label="Nghề nghiệp" style={{ minWidth: 180 }}>
                          <Input maxLength={120} />
                        </Form.Item>
                        <Form.Item name={[field.name, 'workplace']} label="Nơi làm việc" style={{ minWidth: 200 }}>
                          <Input maxLength={200} />
                        </Form.Item>
                        <Form.Item name={[field.name, 'phone']} label="Điện thoại" style={{ width: 150 }}>
                          <Input maxLength={32} />
                        </Form.Item>
                      </Space>
                      <Form.Item name={[field.name, 'isPrimaryContact']} valuePropName="checked" style={{ marginBottom: 0 }}>
                        <Checkbox>Là đầu mối liên hệ chính với nhà trường</Checkbox>
                      </Form.Item>
                    </Card>
                  );
                })}
                <Button
                  type="dashed"
                  block
                  icon={<Plus size={15} />}
                  onClick={() =>
                    add({
                      relation: 'GUARDIAN',
                      fullName: '',
                      birthYear: 1982,
                      occupation: '',
                      workplace: '',
                      phone: '',
                      email: '',
                      isPrimaryContact: false,
                    })
                  }
                >
                  Thêm thành viên gia đình
                </Button>
              </Space>
            )}
          </Form.List>

          <Space style={{ justifyContent: 'flex-end', width: '100%', marginTop: 20 }}>
            <Button onClick={() => setFamilyModalOpen(false)} disabled={familyMutation.isPending}>
              Hủy
            </Button>
            <Button type="primary" htmlType="submit" loading={familyMutation.isPending}>
              Lưu danh sách gia đình
            </Button>
          </Space>
        </Form>
      </Modal>
    </Space>
  );
};
