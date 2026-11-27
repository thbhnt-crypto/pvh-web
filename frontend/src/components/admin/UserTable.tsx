import React from 'react';
import { Table, Tag, Button, Space, Popconfirm, Tooltip } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { Shield, KeyRound, UserCheck, UserX, Trash2 } from 'lucide-react';
import type { AdminUser } from '../../types/admin';
import type { UserStatus } from '../../types/auth';

interface UserTableProps {
  users: AdminUser[];
  loading: boolean;
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number, pageSize: number) => void;
  onEditRoles: (user: AdminUser) => void;
  onResetPassword: (user: AdminUser) => void;
  onToggleStatus: (user: AdminUser, newStatus: UserStatus) => void;
  onDeleteUser: (user: AdminUser) => void;
  currentUserId?: number;
  canWrite?: boolean;
  canRoles?: boolean;
  canDelete?: boolean;
}

export const UserTable: React.FC<UserTableProps> = ({
  users,
  loading,
  page,
  pageSize,
  total,
  onPageChange,
  onEditRoles,
  onResetPassword,
  onToggleStatus,
  onDeleteUser,
  currentUserId,
  canWrite = true, canRoles = true, canDelete = true,
}) => {
  const columns: ColumnsType<AdminUser> = [
    {
      title: 'ID',
      dataIndex: 'id',
      key: 'id',
      width: 70,
      render: (id: number) => <span style={{ color: '#64748B', fontWeight: 500 }}>#{id}</span>,
    },
    {
      title: 'Tài khoản',
      dataIndex: 'username',
      key: 'username',
      render: (username: string, record) => (
        <div>
          <span style={{ fontWeight: 600, color: '#173B5B', display: 'block' }}>{record.fullName}</span>
          <code style={{ fontSize: '12px', color: '#64748B' }}>{username}</code>
          <div style={{ fontSize: '12px', color: '#94A3B8' }}>{record.email}</div>
        </div>
      ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      width: 140,
      render: (status: UserStatus, record) => {
        let color = 'default';
        let label: string = status;
        if (status === 'ACTIVE') {
          color = 'success';
          label = 'Hoạt động';
        } else if (status === 'PENDING_VERIFICATION') {
          color = 'warning';
          label = 'Chờ xác thực';
        } else if (status === 'DISABLED') {
          color = 'error';
          label = 'Đã khóa';
        } else if (status === 'LOCKED') {
          color = 'volcano';
          label = 'Tạm khóa';
        }
        return (
          <Space direction="vertical" size={2}>
            <Tag color={color}>{label}</Tag>
            {record.mustChangePassword && (
              <Tag color="magenta" style={{ fontSize: '11px', margin: 0 }}>
                Cần đổi MK
              </Tag>
            )}
          </Space>
        );
      },
    },
    {
      title: 'Vai trò & Phạm vi (Grants)',
      dataIndex: 'grants',
      key: 'grants',
      render: (grants: AdminUser['grants']) => {
        if (!grants || grants.length === 0) {
          return <span style={{ color: '#94A3B8', fontSize: '12px' }}>Chưa cấp quyền</span>;
        }
        return (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {grants.map((g, idx) => (
              <Tag key={idx} color="blue" style={{ fontSize: '11px' }}>
                <strong>{g.roleId}</strong> ({g.scopeType}: {g.scopeId})
              </Tag>
            ))}
          </div>
        );
      },
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 220,
      render: (_: unknown, record: AdminUser) => {
        const isSelf = currentUserId === record.id;
        return (
          <Space size="small">
            {canRoles && <Tooltip title="Cập nhật vai trò & phân quyền">
              <Button
                type="text"
                size="small"
                icon={<Shield size={16} color="#1E4E79" />}
                onClick={() => onEditRoles(record)}
              />
            </Tooltip>}

            {canWrite && <Tooltip title="Đặt lại mật khẩu tạm thời">
              <Button
                type="text"
                size="small"
                icon={<KeyRound size={16} color="#B45309" />}
                onClick={() => onResetPassword(record)}
              />
            </Tooltip>}

            {canWrite && (record.status === 'ACTIVE' ? (
              <Tooltip title="Khóa tài khoản">
                <Button
                  type="text"
                  size="small"
                  danger
                  disabled={isSelf}
                  icon={<UserX size={16} />}
                  onClick={() => onToggleStatus(record, 'DISABLED')}
                />
              </Tooltip>
            ) : (
              <Tooltip title="Mở khóa tài khoản">
                <Button
                  type="text"
                  size="small"
                  style={{ color: '#15803D' }}
                  icon={<UserCheck size={16} />}
                  onClick={() => onToggleStatus(record, 'ACTIVE')}
                />
              </Tooltip>
            ))}

            {canDelete && <Tooltip title={isSelf ? 'Không thể tự xóa chính mình' : 'Xóa tài khoản'}>
              <Popconfirm
                title="Xóa tài khoản người dùng"
                description={`Bạn có chắc chắn muốn hủy kích hoạt người dùng ${record.username}? Lịch sử thao tác vẫn được lưu giữ.`}
                onConfirm={() => onDeleteUser(record)}
                okText="Xác nhận xóa"
                cancelText="Hủy"
                disabled={isSelf}
                okButtonProps={{ danger: true }}
              >
                <Button
                  type="text"
                  size="small"
                  danger
                  disabled={isSelf}
                  icon={<Trash2 size={16} />}
                />
              </Popconfirm>
            </Tooltip>}
          </Space>
        );
      },
    },
  ];

  return (
    <Table
      columns={columns}
      dataSource={users.map((u) => ({ ...u, key: u.id }))}
      loading={loading}
      pagination={{
        current: page,
        pageSize: pageSize,
        total: total,
        showSizeChanger: true,
        pageSizeOptions: ['10', '20', '50'],
        showTotal: (t, range) => `${range[0]}-${range[1]} trong tổng số ${t} người dùng`,
        onChange: onPageChange,
      }}
      size="middle"
      style={{ backgroundColor: '#FFFFFF', borderRadius: 8 }}
      locale={{ emptyText: 'Không tìm thấy tài khoản người dùng phù hợp' }}
    />
  );
};
