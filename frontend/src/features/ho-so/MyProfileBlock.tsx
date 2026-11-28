import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Card, Descriptions, Skeleton, Space, Tag } from 'antd';
import { ArrowRight, IdCard } from 'lucide-react';
import { useAuth } from '@/context/useAuth';
import { getSubjectLabel } from '@/features/tkb/labels';
import { profileApi } from './api';
import {
  formatProfileDate,
  getDegreeLabel,
  getGenderLabel,
  getStaffPositionLabel,
  getStudentStatusColor,
  getStudentStatusLabel,
} from './labels';
import type { GuardianProfileData, StaffProfileDetail, StudentProfileDetail } from './types';

export const MyProfileBlock: React.FC = () => {
  const { user } = useAuth();

  const meQuery = useQuery({
    queryKey: ['profiles', 'me', user?.id],
    queryFn: () => profileApi.getMyProfile(user),
    enabled: !!user,
    retry: false,
  });

  const payload = meQuery.data?.data ?? null;

  return (
    <Card
      title={
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <IdCard size={18} color="#173B5B" />
            <span style={{ color: '#173B5B', fontWeight: 600 }}>Hồ sơ của tôi</span>
          </div>
        </div>
      }
      style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}
      styles={{ body: { padding: 24 } }}
    >
      {meQuery.isLoading ? (
        <Skeleton active paragraph={{ rows: 4 }} />
      ) : meQuery.error ? (
        <Alert
          type="warning"
          showIcon
          message="Chưa tải được hồ sơ nghiệp vụ cá nhân"
          description={meQuery.error instanceof Error ? meQuery.error.message : 'Vui lòng thử lại sau.'}
          action={
            <Button size="small" onClick={() => void meQuery.refetch()}>
              Thử lại
            </Button>
          }
        />
      ) : !payload ? (
        <Alert
          type="info"
          showIcon
          message="Tài khoản quản trị kỹ thuật hệ thống không gắn với hồ sơ học sinh hoặc hồ sơ sư phạm."
        />
      ) : payload.kind === 'STUDENT' ? (
        (() => {
          const student = payload.profile as StudentProfileDetail;
          return (
            <Space direction="vertical" size="middle" style={{ width: '100%' }}>
              <Descriptions bordered size="small" column={{ xs: 1, sm: 1, md: 2 }}>
                <Descriptions.Item label="Họ và tên">
                  <strong>{student.identity.fullName}</strong>
                </Descriptions.Item>
                <Descriptions.Item label="Mã học sinh">
                  <code>{student.studentCode}</code>
                </Descriptions.Item>
                <Descriptions.Item label="Lớp hiện tại">
                  <Tag color="geekblue">{student.schooling.currentClass?.name || '—'}</Tag>
                </Descriptions.Item>
                <Descriptions.Item label="Trạng thái">
                  <Tag color={getStudentStatusColor(student.schooling.status)}>
                    {getStudentStatusLabel(student.schooling.status)}
                  </Tag>
                </Descriptions.Item>
                <Descriptions.Item label="Giới tính">{getGenderLabel(student.identity.gender)}</Descriptions.Item>
                <Descriptions.Item label="Ngày sinh">{formatProfileDate(student.identity.dateOfBirth)}</Descriptions.Item>
              </Descriptions>
              <div>
                <Link to={`/portal/ho-so-hoc-sinh/${student.id}`}>
                  <Button type="primary" icon={<ArrowRight size={15} />}>
                    Xem hồ sơ học sinh đầy đủ
                  </Button>
                </Link>
              </div>
            </Space>
          );
        })()
      ) : payload.kind === 'STAFF' ? (
        (() => {
          const staff = payload.profile as StaffProfileDetail;
          const rawSecondary = (staff.job as { secondarySubjects?: string[] | string | null })
            .secondarySubjects;
          const secondaryLabel = Array.isArray(rawSecondary)
            ? rawSecondary.length > 0
              ? rawSecondary.map((s) => getSubjectLabel(s)).join(', ')
              : null
            : rawSecondary
              ? getSubjectLabel(rawSecondary)
              : null;
          return (
            <Space direction="vertical" size="middle" style={{ width: '100%' }}>
              <Descriptions bordered size="small" column={{ xs: 1, sm: 1, md: 2 }}>
                <Descriptions.Item label="Họ và tên">
                  <strong>{staff.identity.fullName}</strong>
                </Descriptions.Item>
                <Descriptions.Item label="Mã cán bộ">
                  <code>{staff.staffCode}</code>
                </Descriptions.Item>
                <Descriptions.Item label="Chức vụ">
                  <Tag color="blue">{getStaffPositionLabel(staff.job.position)}</Tag>
                </Descriptions.Item>
                <Descriptions.Item label="Tổ / Đơn vị">
                  {staff.job.department?.name ? getSubjectLabel(staff.job.department.name) : 'Chưa thuộc tổ'}
                </Descriptions.Item>
                <Descriptions.Item label="Trình độ">{getDegreeLabel(staff.qualifications.degree)}</Descriptions.Item>
                <Descriptions.Item label="Môn chính">{getSubjectLabel(staff.job.mainSubject)}</Descriptions.Item>
                {secondaryLabel && (
                  <Descriptions.Item label="Môn kiêm nhiệm">{secondaryLabel}</Descriptions.Item>
                )}
              </Descriptions>
              <div>
                <Link to={`/portal/ho-so-can-bo/${staff.userId}`}>
                  <Button type="primary" icon={<ArrowRight size={15} />}>
                    Xem hồ sơ cán bộ đầy đủ
                  </Button>
                </Link>
              </div>
            </Space>
          );
        })()
      ) : (
        (() => {
          const guardian = payload.profile as GuardianProfileData;
          const children = guardian.children ?? guardian.linkedStudents ?? [];
          return (
            <Space direction="vertical" size="middle" style={{ width: '100%' }}>
              <Descriptions bordered size="small" column={{ xs: 1, sm: 1, md: 2 }}>
                <Descriptions.Item label="Phụ huynh">
                  <strong>{guardian.fullName || user?.fullName}</strong>
                </Descriptions.Item>
                <Descriptions.Item label="Điện thoại">
                  {guardian.phone ? <code>{String(guardian.phone)}</code> : '—'}
                </Descriptions.Item>
                <Descriptions.Item label="Học sinh đã xác minh liên kết">
                  {children.length > 0 ? (
                    <Space wrap>
                      {children.map((child) => {
                        const targetId = child.id ?? child.studentId;
                        return (
                          <Link key={String(targetId)} to={`/portal/ho-so-hoc-sinh/${targetId}`}>
                            <Tag color="geekblue" style={{ cursor: 'pointer' }}>
                              {child.fullName} {child.className ? `(${child.className})` : ''}
                            </Tag>
                          </Link>
                        );
                      })}
                    </Space>
                  ) : (
                    'Chưa có học sinh xác minh liên kết.'
                  )}
                </Descriptions.Item>
              </Descriptions>
            </Space>
          );
        })()
      )}
    </Card>
  );
};
