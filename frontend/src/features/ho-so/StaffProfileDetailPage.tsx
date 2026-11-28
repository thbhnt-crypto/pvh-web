import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Avatar,
  Button,
  Card,
  Descriptions,
  Empty,
  Skeleton,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'antd';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '@/context/useAuth';
import { UnifiedErrorAlert } from '@/components/common/UnifiedErrorState';
import { getSubjectLabel } from '@/features/tkb/labels';
import { profileApi } from './api';
import {
  formatProfileDate,
  getDegreeLabel,
  getEmploymentTypeLabel,
  getGenderLabel,
  getPoliticalTheoryLabel,
  getProfessionalRankLabel,
  getRewardLevelLabel,
  getRoleInDeptLabel,
  getStaffPositionLabel,
} from './labels';
import type { StaffProfileDetail } from './types';

export const StaffProfileDetailPage: React.FC = () => {
  const { userId } = useParams<{ userId: string }>();
  const { user } = useAuth();

  const numericUserId = userId && /^\d+$/.test(userId) ? Number(userId) : NaN;
  const validId = Number.isSafeInteger(numericUserId) && numericUserId > 0;

  const detailQuery = useQuery({
    queryKey: ['profiles', 'staff-detail', user?.id, numericUserId],
    queryFn: () => profileApi.getStaffDetail(numericUserId, user),
    enabled: validId,
    retry: false,
  });

  if (!validId) {
    return (
      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        <Alert type="error" showIcon message="Mã hồ sơ cán bộ không hợp lệ." />
        <Link to="/portal/ho-so-can-bo">
          <Button icon={<ArrowLeft size={16} />}>Quay lại danh sách cán bộ</Button>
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
          title="Không có quyền truy cập hoặc không tìm thấy hồ sơ cán bộ"
          error={detailQuery.error}
          fallbackDescription="Hồ sơ cán bộ nằm ngoài phạm vi phân quyền của tài khoản hiện tại."
          backPath="/portal/ho-so-can-bo"
          backLabel="Quay lại danh sách"
          onRetry={() => void detailQuery.refetch()}
        />
      </Space>
    );
  }

  const profile: StaffProfileDetail = detailQuery.data.data;
  const rawSecondary = (profile.job as { secondarySubjects?: string[] | string | null }).secondarySubjects;
  const secondarySubjectsLabel = Array.isArray(rawSecondary)
    ? rawSecondary.length > 0
      ? rawSecondary.map((s) => getSubjectLabel(s)).join(', ')
      : null
    : rawSecondary
      ? getSubjectLabel(rawSecondary)
      : null;

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <Link to="/portal/ho-so-can-bo">
          <Button icon={<ArrowLeft size={16} />}>Danh sách cán bộ</Button>
        </Link>
      </div>

      {/* Header Summary Card */}
      <Card
        style={{
          borderRadius: 10,
          border: '1px solid #D9E1EA',
          background: 'linear-gradient(135deg, #173B5B 0%, #0F3D68 100%)',
          color: '#FFFFFF',
        }}
        styles={{ body: { padding: '22px 24px' } }}
      >
        <Space size="middle" wrap>
          <Avatar
            size={64}
            src={profile.identity.photoUrl || undefined}
            style={{ backgroundColor: '#0B57D0', fontSize: 22, fontWeight: 700, border: '2px solid #93C5FD' }}
          >
            {profile.identity.fullName.trim().slice(-1).toUpperCase()}
          </Avatar>
          <div>
            <Space wrap align="center">
              <Typography.Title level={3} style={{ margin: 0, color: '#FFFFFF' }}>
                {profile.identity.fullName}
              </Typography.Title>
              <Tag color="gold">{getStaffPositionLabel(profile.job.position)}</Tag>
            </Space>
            <div style={{ marginTop: 6, color: '#E2E8F0', fontSize: 13 }}>
              Mã cán bộ: <strong>{profile.staffCode}</strong> · Đơn vị:{' '}
              <strong>
                {profile.job.department?.name ? getSubjectLabel(profile.job.department.name) : 'Chưa thuộc tổ'}
              </strong>
              {profile.job.mainSubject ? ` · Môn chính: ${getSubjectLabel(profile.job.mainSubject)}` : ''}
              {secondarySubjectsLabel ? ` · Kiêm nhiệm: ${secondarySubjectsLabel}` : ''}
            </div>
          </div>
        </Space>
      </Card>

      {/* 6 Detail Tabs */}
      <Card style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}>
        <Tabs
          destroyOnHidden
          items={[
            {
              key: 'identity',
              label: 'Lý lịch',
              children: (
                <Space direction="vertical" size="large" style={{ width: '100%' }}>
                  <Descriptions
                    title="Thông tin lý lịch & Liên hệ công vụ"
                    bordered
                    size="middle"
                    column={{ xs: 1, sm: 1, md: 2 }}
                  >
                    <Descriptions.Item label="Họ và tên">
                      <strong>{profile.identity.fullName}</strong>
                    </Descriptions.Item>
                    <Descriptions.Item label="Mã cán bộ">
                      <code>{profile.staffCode}</code>
                    </Descriptions.Item>
                    <Descriptions.Item label="Giới tính">{getGenderLabel(profile.identity.gender)}</Descriptions.Item>
                    <Descriptions.Item label="Ngày sinh">
                      {formatProfileDate(profile.identity.dateOfBirth)}
                    </Descriptions.Item>
                    <Descriptions.Item label="Dân tộc">{profile.identity.ethnicity || '—'}</Descriptions.Item>
                    <Descriptions.Item label="Quê quán">{profile.identity.hometown || '—'}</Descriptions.Item>
                    <Descriptions.Item label="Số CCCD">
                      {profile.identity.identityNumber ? <code>{profile.identity.identityNumber}</code> : '—'}
                    </Descriptions.Item>
                    <Descriptions.Item label="Điện thoại">
                      {profile.contact.phone ? <code>{profile.contact.phone}</code> : '—'}
                    </Descriptions.Item>
                    <Descriptions.Item label="Email công vụ">{profile.contact.email || '—'}</Descriptions.Item>
                    <Descriptions.Item label="Chỗ ở hiện nay">{profile.contact.currentAddress || '—'}</Descriptions.Item>
                  </Descriptions>
                </Space>
              ),
            },
            {
              key: 'job',
              label: 'Công việc',
              children: (
                <Descriptions
                  title="Vị trí việc làm & Chức danh nghề nghiệp"
                  bordered
                  size="middle"
                  column={{ xs: 1, sm: 1, md: 2 }}
                >
                  <Descriptions.Item label="Chức vụ">
                    <Tag color="blue">{getStaffPositionLabel(profile.job.position)}</Tag>
                  </Descriptions.Item>
                  <Descriptions.Item label="Tổ chuyên môn / Phòng ban">
                    {profile.job.department ? (
                      <Space wrap>
                        <span>{getSubjectLabel(profile.job.department.name)}</span>
                        {profile.job.department.roleInDept && (
                          <Tag color="geekblue">{getRoleInDeptLabel(profile.job.department.roleInDept)}</Tag>
                        )}
                      </Space>
                    ) : (
                      'Chưa thuộc tổ'
                    )}
                  </Descriptions.Item>
                  <Descriptions.Item label="Môn giảng dạy chính">
                    {getSubjectLabel(profile.job.mainSubject)}
                  </Descriptions.Item>
                  {secondarySubjectsLabel && (
                    <Descriptions.Item label="Môn kiêm nhiệm">
                      {secondarySubjectsLabel}
                    </Descriptions.Item>
                  )}
                  <Descriptions.Item label="Loại hình tuyển dụng">
                    {getEmploymentTypeLabel(profile.job.employmentType)}
                  </Descriptions.Item>
                  <Descriptions.Item label="Hạng chức danh nghề nghiệp">
                    <Tag color="cyan">{getProfessionalRankLabel(profile.job.professionalRank)}</Tag>
                  </Descriptions.Item>
                  <Descriptions.Item label="Ngày vào ngành giáo dục">
                    {formatProfileDate(profile.job.joinedSectorAt)}
                  </Descriptions.Item>
                  <Descriptions.Item label="Ngày về trường THPT Phan Văn Hớn">
                    {formatProfileDate(profile.job.joinedSchoolAt)}
                  </Descriptions.Item>
                </Descriptions>
              ),
            },
            {
              key: 'qualifications',
              label: 'Trình độ',
              children: (
                <Descriptions
                  title="Trình độ đào tạo & Bồi dưỡng"
                  bordered
                  size="middle"
                  column={{ xs: 1, sm: 1, md: 2 }}
                >
                  <Descriptions.Item label="Trình độ chuyên môn">
                    <strong>{getDegreeLabel(profile.qualifications.degree)}</strong>
                  </Descriptions.Item>
                  <Descriptions.Item label="Chuyên ngành đào tạo">{profile.qualifications.major || '—'}</Descriptions.Item>
                  <Descriptions.Item label="Cơ sở đào tạo">
                    {profile.qualifications.trainingInstitution || '—'}
                  </Descriptions.Item>
                  <Descriptions.Item label="Lý luận chính trị">
                    {getPoliticalTheoryLabel(profile.qualifications.politicalTheory)}
                  </Descriptions.Item>
                  <Descriptions.Item label="Ngày vào Đảng">
                    {formatProfileDate(profile.qualifications.partyJoinedAt)}
                  </Descriptions.Item>
                  <Descriptions.Item label="Chứng chỉ ngoại ngữ">
                    {profile.qualifications.foreignLanguageCert || '—'}
                  </Descriptions.Item>
                  <Descriptions.Item label="Chứng chỉ Tin học / CNTT">
                    {profile.qualifications.itCert || '—'}
                  </Descriptions.Item>
                </Descriptions>
              ),
            },
            {
              key: 'work-history',
              label: 'Quá trình công tác',
              children:
                profile.workHistory.length === 0 ? (
                  <Empty description="Chưa ghi nhận lịch sử quá trình công tác." />
                ) : (
                  <Table
                    rowKey={(r, i) => `${r.fromDate}-${r.unit}-${i}`}
                    pagination={false}
                    scroll={{ x: 640 }}
                    dataSource={profile.workHistory}
                    columns={[
                      {
                        title: 'Từ ngày',
                        dataIndex: 'fromDate',
                        width: 135,
                        render: (d: string) => formatProfileDate(d),
                      },
                      {
                        title: 'Đến ngày',
                        dataIndex: 'toDate',
                        width: 135,
                        render: (d: string | null) => (d ? formatProfileDate(d) : 'Nay'),
                      },
                      { title: 'Đơn vị công tác', dataIndex: 'unit' },
                      {
                        title: 'Chức vụ / Nhiệm vụ',
                        dataIndex: 'position',
                        render: (pos: string) => getStaffPositionLabel(pos),
                      },
                    ]}
                  />
                ),
            },
            {
              key: 'rewards',
              label: 'Khen thưởng',
              children:
                profile.rewards.length === 0 ? (
                  <Empty description="Chưa có dữ liệu khen thưởng / danh hiệu thi đua." />
                ) : (
                  <Table
                    rowKey={(r, i) => `${r.year}-${r.title}-${i}`}
                    pagination={false}
                    scroll={{ x: 620 }}
                    dataSource={profile.rewards}
                    columns={[
                      { title: 'Năm', dataIndex: 'year', width: 90 },
                      { title: 'Danh hiệu / Hình thức khen thưởng', dataIndex: 'title' },
                      {
                        title: 'Cấp khen thưởng',
                        dataIndex: 'level',
                        width: 150,
                        render: (lv: string) => <Tag color="green">{getRewardLevelLabel(lv)}</Tag>,
                      },
                      {
                        title: 'Số quyết định',
                        dataIndex: 'decisionNo',
                        render: (no: string | null) => no || '—',
                      },
                    ]}
                  />
                ),
            },
            {
              key: 'teaching',
              label: 'Phân công giảng dạy',
              children:
                profile.teaching.length === 0 ? (
                  <Empty description="Không có phân công giảng dạy lớp bộ môn trong học kỳ hiện hành." />
                ) : (
                  <Table
                    rowKey={(r, i) => `${r.className}-${r.subject}-${r.termName}-${i}`}
                    pagination={false}
                    scroll={{ x: 520 }}
                    dataSource={profile.teaching}
                    columns={[
                      {
                        title: 'Lớp giảng dạy',
                        dataIndex: 'className',
                        width: 140,
                        render: (cls: string) => <Tag color="geekblue">{cls}</Tag>,
                      },
                      {
                        title: 'Môn học',
                        dataIndex: 'subject',
                        render: (subj: string) => getSubjectLabel(subj),
                      },
                      { title: 'Học kỳ / Năm học', dataIndex: 'termName' },
                    ]}
                  />
                ),
            },
          ]}
        />
      </Card>
    </Space>
  );
};
