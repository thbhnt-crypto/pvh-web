import React from 'react';
import { Table, Tag, Button, Space, Popconfirm, Tooltip } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { Shield, KeyRound, UserCheck, UserX, Trash2 } from 'lucide-react';
import type { AdminUser } from '../../types/admin';
import type { UserStatus } from '../../types/auth';

const ROLE_LABELS: Record<string, string> = {
  admin: 'Quản trị viên kỹ thuật',
  principal: 'Ban giám hiệu',
  hieu_truong: 'Hiệu trưởng',
  pho_hieu_truong: 'Phó hiệu trưởng',
  giao_vu: 'Giáo vụ',
  giam_thi: 'Giám thị',
  to_truong: 'Tổ trưởng',
  to_pho: 'Tổ phó',
  gv_chunhiem: 'Giáo viên chủ nhiệm',
  gv_bomon: 'Giáo viên bộ môn',
  teacher: 'Giáo viên',
  doan_truong: 'Bí thư đoàn trường',
  thu_thu: 'Cán bộ thư viện',
  van_phong: 'Văn phòng / Kế toán',
  student: 'Học sinh',
  guardian: 'Phụ huynh học sinh',
  guest: 'Khách',
};

const SCOPE_TYPE_LABELS: Record<string, string> = {
  GLOBAL: 'Toàn trường',
  SCHOOL: 'Toàn trường',
  DEPARTMENT: 'Phòng ban / Tổ',
  CLASS: 'Lớp học',
  SUBJECT: 'Môn học',
  STUDENT: 'Học sinh',
};

const USER_STATUS_LABELS: Record<string, { label: string; color: string }> = {
  ACTIVE: { label: 'Hoạt động', color: 'success' },
  PENDING_VERIFICATION: { label: 'Chờ xác thực', color: 'warning' },
  DISABLED: { label: 'Đã khóa', color: 'error' },
  LOCKED: { label: 'Tạm khóa', color: 'volcano' },
  INACTIVE: { label: 'Ngừng hoạt động', color: 'default' },
};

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
        const mapped = USER_STATUS_LABELS[status] ?? { label: status, color: 'default' };
        return (
          <Space direction="vertical" size={2}>
            <Tag color={mapped.color}>{mapped.label}</Tag>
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
            {grants.map((g, idx) => {
              const roleLabel = ROLE_LABELS[g.roleId]
                ? `${ROLE_LABELS[g.roleId]} (${g.roleId})`
                : g.roleId;
              const scopeLabel =
                g.scopeType === 'GLOBAL' || g.scopeId === '*'
                  ? 'Toàn trường'
                  : `${SCOPE_TYPE_LABELS[g.scopeType] ?? g.scopeType}: ${g.scopeId}`;
              return (
                <Tag key={idx} color="blue" style={{ fontSize: '11px' }}>
                  <strong>{roleLabel}</strong> · {scopeLabel}
                </Tag>
              );
            })}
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
                style={{ minWidth: 32, minHeight: 32 }}
                icon={<Shield size={16} color="#1E4E79" />}
                onClick={() => onEditRoles(record)}
              />
            </Tooltip>}

            {canWrite && <Tooltip title="Đặt lại mật khẩu tạm thời">
              <Button
                type="text"
                size="small"
                style={{ minWidth: 32, minHeight: 32 }}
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
                  style={{ minWidth: 32, minHeight: 32 }}
                  icon={<UserX size={16} />}
                  onClick={() => onToggleStatus(record, 'DISABLED')}
                />
              </Tooltip>
            ) : (
              <Tooltip title="Mở khóa tài khoản">
                <Button
                  type="text"
                  size="small"
                  style={{ color: '#15803D', minWidth: 32, minHeight: 32 }}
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
                  style={{ minWidth: 32, minHeight: 32 }}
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
      scroll={{ x: 860 }}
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
