import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Alert, Avatar, Button, Card, Input, Select, Space, Table, Tag, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { Briefcase, Eye } from 'lucide-react';
import { useAuth } from '@/context/useAuth';
import { apiClient } from '@/api/client';
import { getSubjectLabel } from '@/features/tkb/labels';
import { profileApi } from './api';
import { STAFF_POSITION_LABELS, getStaffPositionLabel } from './labels';
import type { StaffProfileSummary } from './types';

export const StaffProfileListPage: React.FC = () => {
  const { user, hasAnyRole } = useAuth();
  const [departmentId, setDepartmentId] = useState<string | undefined>(undefined);
  const [position, setPosition] = useState<string | undefined>(undefined);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);

  const canFilterDirectory = hasAnyRole(['principal', 'hieu_truong', 'pho_hieu_truong', 'giao_vu', 'to_truong', 'to_pho']);

  const departmentsQuery = useQuery({
    queryKey: ['profiles', 'department-options', user?.id],
    queryFn: () => apiClient.get<Array<{ id: string; name: string }>>('/departments'),
    enabled: canFilterDirectory,
    retry: false,
  });

  const departmentOptions = (departmentsQuery.data ?? []).map((d) => ({
    value: d.id,
    label: getSubjectLabel(d.name),
  }));

  const query = useQuery({
    queryKey: ['profiles', 'staff', user?.id, departmentId, position, q, page],
    queryFn: () =>
      profileApi.listStaff(
        {
          departmentId,
          position,
          q: q || undefined,
          page,
          size: 20,
        },
        user
      ),
  });

  const columns: ColumnsType<StaffProfileSummary> = [
    {
      title: 'Mã cán bộ',
      dataIndex: 'staffCode',
      key: 'staffCode',
      width: 130,
      render: (code: string) => <code style={{ fontWeight: 600 }}>{code}</code>,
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
            style={{ backgroundColor: '#1E4E79', fontSize: 12 }}
          >
            {name?.trim().slice(-1).toUpperCase() || 'CB'}
          </Avatar>
          <Link to={`/portal/ho-so-can-bo/${record.userId}`} style={{ fontWeight: 600, color: '#173B5B' }}>
            {name}
          </Link>
        </Space>
      ),
    },
    {
      title: 'Chức vụ',
      dataIndex: 'position',
      key: 'position',
      width: 170,
      render: (pos: string) => <Tag color="blue">{getStaffPositionLabel(pos)}</Tag>,
    },
    {
      title: 'Tổ / Đơn vị',
      key: 'department',
      width: 200,
      render: (_, record) => (record.department?.name ? getSubjectLabel(record.department.name) : '—'),
    },
    {
      title: 'Môn giảng dạy chính',
      dataIndex: 'mainSubject',
      key: 'mainSubject',
      width: 160,
      render: (subj: string | null, record) => {
        const extra = (record as { secondarySubjects?: string[] | string | null }).secondarySubjects;
        const extraLabel = Array.isArray(extra)
          ? extra
              .map((s) => getSubjectLabel(s))
              .filter((s) => s !== '—')
              .join(', ')
          : extra
            ? getSubjectLabel(extra)
            : '';
        const mainLabel = getSubjectLabel(subj);
        if (extraLabel && extraLabel !== '—') {
          return `${mainLabel} (${extraLabel})`;
        }
        return mainLabel;
      },
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 135,
      render: (_, record) => (
        <Link to={`/portal/ho-so-can-bo/${record.userId}`}>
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
            <Briefcase size={24} />
            Hồ sơ cán bộ, giáo viên & nhân viên
          </Typography.Title>
          <Typography.Text type="secondary">
            Thông tin công tác, trình độ chuyên môn và phân công giảng dạy của đội ngũ sư phạm nhà trường.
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
          message="Không thể tải danh sách hồ sơ cán bộ"
          description={query.error instanceof Error ? query.error.message : 'Đã xảy ra lỗi truy cập.'}
          action={
            <Button size="small" onClick={() => void query.refetch()}>
              Thử lại
            </Button>
          }
        />
      )}

      <Card style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}>
        {canFilterDirectory && (
          <Space wrap style={{ marginBottom: 16 }}>
            <Input.Search
              aria-label="Tìm kiếm cán bộ"
              placeholder="Tìm theo mã cán bộ, họ tên, bộ môn..."
              allowClear
              style={{ width: 290, maxWidth: '100%' }}
              onSearch={(val) => {
                setQ(val.trim());
                setPage(1);
              }}
            />
            <Select
              aria-label="Lọc theo tổ chuyên môn"
              allowClear
              placeholder="Tổ / Đơn vị"
              style={{ width: 200 }}
              value={departmentId}
              onChange={(val) => {
                setDepartmentId(val);
                setPage(1);
              }}
              options={departmentOptions}
            />
            <Select
              aria-label="Lọc theo chức vụ"
              allowClear
              placeholder="Chức vụ"
              style={{ width: 180 }}
              value={position}
              onChange={(val) => {
                setPosition(val);
                setPage(1);
              }}
              options={Object.entries(STAFF_POSITION_LABELS).map(([value, label]) => ({ value, label }))}
            />
          </Space>
        )}

        <Table<StaffProfileSummary>
          rowKey="userId"
          loading={query.isLoading}
          columns={columns}
          dataSource={items}
          scroll={{ x: 820 }}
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
