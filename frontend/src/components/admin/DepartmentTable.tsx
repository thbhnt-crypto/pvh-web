import React from 'react';
import { Table, Tag, Button, Space, Tooltip } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { Edit, Users } from 'lucide-react';
import type { Department } from '../../types/org';

interface DepartmentTableProps {
  departments: Department[];
  loading: boolean;
  onEdit: (dept: Department) => void;
  onManageMembers: (dept: Department) => void;
}

export const DepartmentTable: React.FC<DepartmentTableProps> = ({
  departments,
  loading,
  onEdit,
  onManageMembers,
}) => {
  const columns: ColumnsType<Department> = [
    {
      title: 'Mã (Code)',
      dataIndex: 'code',
      key: 'code',
      width: 120,
      render: (code: string) => (
        <code style={{ fontWeight: 600, color: '#173B5B', backgroundColor: '#F1F5F9', padding: '2px 6px', borderRadius: 4 }}>
          {code}
        </code>
      ),
    },
    {
      title: 'Tên phòng ban / Tổ chuyên môn',
      dataIndex: 'name',
      key: 'name',
      render: (name: string, record) => (
        <div>
          <span style={{ fontWeight: 600, color: '#173B5B' }}>{name}</span>
          {record.description && (
            <div style={{ fontSize: '12px', color: '#64748B', marginTop: 2 }}>{record.description}</div>
          )}
        </div>
      ),
    },
    {
      title: 'Phân loại',
      dataIndex: 'type',
      key: 'type',
      width: 160,
      render: (type: Department['type']) => {
        const isAcademic = type === 'ACADEMIC';
        return (
          <Tag color={isAcademic ? 'blue' : 'purple'}>
            {isAcademic ? 'Tổ chuyên môn' : 'Hành chính'}
          </Tag>
        );
      },
    },
    {
      title: 'Trưởng đơn vị',
      dataIndex: 'leaderId',
      key: 'leaderId',
      width: 140,
      render: (leaderId: number | null) =>
        leaderId ? (
          <Tag color="gold">ID #{leaderId}</Tag>
        ) : (
          <span style={{ color: '#94A3B8', fontSize: '12px' }}>Chưa bổ nhiệm</span>
        ),
    },
    {
      title: 'Thông tin liên hệ',
      key: 'contact',
      width: 200,
      render: (_: unknown, record: Department) => (
        <div style={{ fontSize: '12px', color: '#64748B' }}>
          {record.contactEmail && <div>{record.contactEmail}</div>}
          {record.contactPhone && <div>{record.contactPhone}</div>}
          {!record.contactEmail && !record.contactPhone && <span style={{ color: '#94A3B8' }}>-</span>}
        </div>
      ),
    },
    {
      title: 'Thao tác',
      key: 'action',
      width: 150,
      render: (_: unknown, record: Department) => (
        <Space size="small">
          <Tooltip title="Chỉnh sửa thông tin phòng ban">
            <Button
              type="text"
              size="small"
              style={{ minWidth: 32, minHeight: 32 }}
              icon={<Edit size={16} color="#1E4E79" />}
              onClick={() => onEdit(record)}
            />
          </Tooltip>
          <Tooltip title="Quản lý danh sách thành viên & chức vụ">
            <Button
              type="text"
              size="small"
              style={{ minWidth: 32, minHeight: 32 }}
              icon={<Users size={16} color="#15803D" />}
              onClick={() => onManageMembers(record)}
            />
          </Tooltip>
        </Space>
      ),
    },
  ];

  return (
    <Table
      columns={columns}
      dataSource={departments.map((d) => ({ ...d, key: d.id }))}
      loading={loading}
      pagination={false}
      scroll={{ x: 860 }}
      size="middle"
      style={{ backgroundColor: '#FFFFFF', borderRadius: 8 }}
      locale={{ emptyText: 'Chưa có phòng ban hoặc tổ chuyên môn nào' }}
    />
  );
};
