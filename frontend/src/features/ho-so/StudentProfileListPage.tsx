import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Alert, Avatar, Button, Card, Input, Select, Space, Table, Tag, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { Eye, IdCard, UserCheck } from 'lucide-react';
import { useAuth } from '@/context/useAuth';
import { academicApi } from '@/api/academic';
import { profileApi } from './api';
import { FIXTURE_CLASS_OPTIONS } from './fixtures';
import {
  STUDENT_STATUS_LABELS,
  formatProfileDate,
  getGenderLabel,
  getStudentStatusColor,
  getStudentStatusLabel,
} from './labels';
import type { StudentProfileSummary } from './types';

export const StudentProfileListPage: React.FC = () => {
  const { user, hasRole, hasAnyRole } = useAuth();
  const [classId, setClassId] = useState<number | undefined>(undefined);
  const [grade, setGrade] = useState<number | undefined>(undefined);
  const [status, setStatus] = useState<string | undefined>(undefined);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);

  const isPersonalScope =
    (hasRole('student') || hasRole('guardian')) &&
    !hasAnyRole(['principal', 'hieu_truong', 'pho_hieu_truong', 'giao_vu', 'gv_chunhiem', 'gv_bomon', 'teacher']);

  const classesQuery = useQuery({
    queryKey: ['profiles', 'class-options', user?.id],
    queryFn: () => academicApi.classes({ size: 100 }),
    enabled: !isPersonalScope,
    retry: false,
  });

  const classOptions =
    classesQuery.data?.items && classesQuery.data.items.length > 0
      ? classesQuery.data.items
          .filter((c) => !grade || c.gradeLevel === grade)
          .map((c) => ({ value: c.id, label: c.name }))
      : FIXTURE_CLASS_OPTIONS.filter((c) => !grade || c.grade === grade).map((c) => ({
          value: c.id,
          label: c.name,
        }));

  const query = useQuery({
    queryKey: ['profiles', 'students', user?.id, classId, grade, status, q, page],
    queryFn: () =>
      profileApi.listStudents(
        {
          classId,
          grade,
          status,
          q: q || undefined,
          page,
          size: 20,
        },
        user
      ),
  });

  const columns: ColumnsType<StudentProfileSummary> = [
    {
      title: 'Mã học sinh',
      dataIndex: 'studentCode',
      key: 'studentCode',
      width: 140,
      render: (code: string) => <code style={{ fontWeight: 600 }}>{code}</code>,
    },
    {
      title: 'Mã định danh Bộ GD&ĐT',
      dataIndex: 'moetStudentId',
      key: 'moetStudentId',
      width: 170,
      render: (val: string | null) => val || '—',
    },
    {
      title: 'Họ và tên',
      dataIndex: 'fullName',
      key: 'fullName',
      render: (name: string, record) => (
        <Space>
          <Avatar
            size="small"
            src={record.photoUrl || undefined}
            style={{ backgroundColor: '#173B5B', fontSize: 12 }}
          >
            {name?.trim().slice(-1).toUpperCase() || 'HS'}
          </Avatar>
          <Link to={`/portal/ho-so-hoc-sinh/${record.id}`} style={{ fontWeight: 600, color: '#173B5B' }}>
            {name}
          </Link>
        </Space>
      ),
    },
    {
      title: 'Giới tính',
      dataIndex: 'gender',
      key: 'gender',
      width: 100,
      render: (gender: string) => getGenderLabel(gender),
    },
    {
      title: 'Ngày sinh',
      dataIndex: 'dateOfBirth',
      key: 'dateOfBirth',
      width: 125,
      render: (dob: string | null) => formatProfileDate(dob),
    },
    {
      title: 'Lớp',
      dataIndex: 'className',
      key: 'className',
      width: 100,
      render: (cls: string) => <Tag color="geekblue">{cls || '—'}</Tag>,
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      width: 145,
      render: (st: string) => <Tag color={getStudentStatusColor(st)}>{getStudentStatusLabel(st)}</Tag>,
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 135,
      render: (_, record) => (
        <Link to={`/portal/ho-so-hoc-sinh/${record.id}`}>
          <Button size="small" type="primary" ghost icon={<Eye size={14} />}>
            Xem hồ sơ
          </Button>
        </Link>
      ),
    },
  ];

  const items = query.data?.items ?? [];

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <Typography.Title level={2} style={{ margin: 0, color: '#173B5B', display: 'flex', alignItems: 'center', gap: 10 }}>
            <IdCard size={24} />
            Hồ sơ học sinh
          </Typography.Title>
          <Typography.Text type="secondary">
            Quản lý và tra cứu lý lịch học sinh, thông tin gia đình, quá trình học tập theo đúng phạm vi phân quyền.
          </Typography.Text>
        </div>
        {query.data?.fromFixture && (
          <Tag color="gold" style={{ marginTop: 4 }}>
            Dữ liệu mẫu hợp đồng · Tự chuyển API thật khi sẵn sàng
          </Tag>
        )}
      </div>

      {query.error && (
        <Alert
          type="error"
          showIcon
          message="Không thể tải danh sách hồ sơ học sinh"
          description={query.error instanceof Error ? query.error.message : 'Đã xảy ra lỗi truy cập.'}
        />
      )}

      {isPersonalScope && items.length === 1 && (
        <Card
          style={{
            borderRadius: 8,
            border: '1px solid #BFDBFE',
            background: 'linear-gradient(135deg, #EFF6FF 0%, #F8FAFC 100%)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
            <Space size="middle">
              <Avatar size={48} style={{ backgroundColor: '#173B5B', fontWeight: 700 }}>
                {items[0].fullName.trim().slice(-1).toUpperCase()}
              </Avatar>
              <div>
                <div style={{ fontWeight: 700, fontSize: 16, color: '#173B5B' }}>
                  {items[0].fullName} <Tag color="geekblue">{items[0].className}</Tag>
                </div>
                <div style={{ fontSize: 13, color: '#475569' }}>
                  Mã HS: <strong>{items[0].studentCode}</strong> · Ngày sinh: {formatProfileDate(items[0].dateOfBirth)}
                </div>
              </div>
            </Space>
            <Link to={`/portal/ho-so-hoc-sinh/${items[0].id}`}>
              <Button type="primary" icon={<UserCheck size={16} />}>
                {hasRole('student') ? 'Mở hồ sơ chi tiết của tôi' : 'Mở hồ sơ chi tiết của con'}
              </Button>
            </Link>
          </div>
        </Card>
      )}

      <Card style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}>
        {!isPersonalScope && (
          <Space wrap style={{ marginBottom: 16 }}>
            <Input.Search
              aria-label="Tìm kiếm hồ sơ học sinh"
              placeholder="Tìm theo mã HS, mã định danh, họ tên..."
              allowClear
              style={{ width: 290, maxWidth: '100%' }}
              onSearch={(val) => {
                setQ(val.trim());
                setPage(1);
              }}
            />
            <Select
              aria-label="Lọc theo khối"
              allowClear
              placeholder="Khối lớp"
              style={{ width: 130 }}
              value={grade}
              onChange={(val) => {
                setGrade(val);
                setPage(1);
              }}
              options={[10, 11, 12].map((g) => ({ value: g, label: `Khối ${g}` }))}
            />
            <Select
              aria-label="Lọc theo lớp"
              allowClear
              placeholder="Lớp học"
              style={{ width: 140 }}
              value={classId}
              onChange={(val) => {
                setClassId(val);
                setPage(1);
              }}
              options={classOptions}
            />
            <Select
              aria-label="Lọc theo trạng thái học tập"
              allowClear
              placeholder="Trạng thái"
              style={{ width: 170 }}
              value={status}
              onChange={(val) => {
                setStatus(val);
                setPage(1);
              }}
              options={Object.entries(STUDENT_STATUS_LABELS).map(([value, label]) => ({ value, label }))}
            />
          </Space>
        )}

        <Table<StudentProfileSummary>
          rowKey="id"
          loading={query.isLoading}
          columns={columns}
          dataSource={items}
          scroll={{ x: 880 }}
          pagination={{
            current: page,
            pageSize: 20,
            total: query.data?.meta.totalElements ?? items.length,
            showSizeChanger: false,
            onChange: setPage,
          }}
        />
      </Card>
    </Space>
  );
};
