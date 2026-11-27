import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Alert, Card, Input, Select, Button, Row, Col, message } from 'antd';
import { Search, UserPlus, RefreshCw } from 'lucide-react';
import { adminApi } from '../../api/admin';
import { UserTable } from '../../components/admin/UserTable';
import { UserModal } from '../../components/admin/UserModal';
import { UserRoleScopeModal } from '../../components/admin/UserRoleScopeModal';
import { AdminResetPasswordModal } from '../../components/admin/AdminResetPasswordModal';
import { useAuth } from '../../context/useAuth';
import type { AdminUser } from '../../types/admin';
import type { UserStatus } from '../../types/auth';

const ROLE_FILTER_OPTIONS = [
  { value: '', label: 'Tất cả vai trò' },
  { value: 'admin', label: 'Quản trị viên (admin)' },
  { value: 'principal', label: 'Ban giám hiệu (principal)' },
  { value: 'teacher', label: 'Giáo viên (teacher)' },
  { value: 'gv_chunhiem', label: 'GV Chủ nhiệm' },
  { value: 'gv_bomon', label: 'GV Bộ môn' },
  { value: 'giao_vu', label: 'Giáo vụ' },
  { value: 'giam_thi', label: 'Giám thị' },
  { value: 'van_phong', label: 'Văn phòng' },
  { value: 'student', label: 'Học sinh' },
  { value: 'guardian', label: 'Phụ huynh' },
];

const STATUS_FILTER_OPTIONS = [
  { value: '', label: 'Tất cả trạng thái' },
  { value: 'ACTIVE', label: 'Đang hoạt động (ACTIVE)' },
  { value: 'PENDING_VERIFICATION', label: 'Chờ xác thực (PENDING)' },
  { value: 'DISABLED', label: 'Đã khóa (DISABLED)' },
  { value: 'LOCKED', label: 'Tạm khóa (LOCKED)' },
];

export const AdminUsersPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  const admin = currentUser?.grants.some(g => g.roleId === 'admin');
  const canWrite = !!admin || !!currentUser?.permissions.includes('USER_WRITE');
  const canRoles = !!admin || !!currentUser?.permissions.includes('ROLE_WRITE');
  const canDelete = !!admin || !!currentUser?.permissions.includes('USER_DELETE');

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Modals state
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [selectedUserForRole, setSelectedUserForRole] = useState<AdminUser | null>(null);
  const [selectedUserForReset, setSelectedUserForReset] = useState<AdminUser | null>(null);

  // Fetch paginated users
  const { data, isLoading, refetch, error } = useQuery({
    queryKey: ['admin', 'users', { page, pageSize, q: searchQuery, role: roleFilter, status: statusFilter }],
    queryFn: () =>
      adminApi.getUsers({
        page,
        size: pageSize,
        q: searchQuery || undefined,
        role: roleFilter || undefined,
        status: statusFilter || undefined,
      }),
  });

  // Toggle user status mutation
  const toggleStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: UserStatus }) =>
      adminApi.updateUser(id, { status }),
    onSuccess: () => {
      message.success('Cập nhật trạng thái người dùng thành công');
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
    onError: (err: Error) => {
      message.error(err.message || 'Không thể cập nhật trạng thái người dùng');
    },
  });

  // Delete user mutation
  const deleteMutation = useMutation({
    mutationFn: (id: number) => adminApi.deleteUser(id),
    onSuccess: () => {
      message.success('Đã vô hiệu hóa tài khoản thành công');
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
    onError: (err: Error) => {
      message.error(err.message || 'Không thể xóa tài khoản');
    },
  });

  const handlePageChange = (newPage: number, newPageSize: number) => {
    setPage(newPage);
    setPageSize(newPageSize);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Page Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h1 style={{ fontSize: '22px', fontWeight: 700, color: '#173B5B', margin: '0 0 6px 0' }}>
            Quản trị Người dùng & Phân quyền
          </h1>
          <p style={{ fontSize: '13px', color: '#64748B', margin: 0 }}>
            Quản lý tài khoản giáo viên, cán bộ, học sinh và phân bổ phạm vi thẩm quyền theo chuẩn RBAC
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <Button icon={<RefreshCw size={15} />} onClick={() => refetch()}>
            Làm mới
          </Button>
          {canWrite && <Button
            type="primary"
            icon={<UserPlus size={16} />}
            style={{ backgroundColor: '#173B5B' }}
            onClick={() => setCreateModalOpen(true)}
          >
            Thêm tài khoản mới
          </Button>}
        </div>
      </div>

      {/* Filter Bar */}
      <Card
        style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}
        styles={{ body: { padding: 16 } }}
      >
        <Row gutter={[12, 12]} align="middle">
          <Col xs={24} md={10}>
            <Input
              prefix={<Search size={16} color="#64748B" />}
              placeholder="Tìm theo tên đăng nhập, họ tên hoặc email..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              allowClear
            />
          </Col>
          <Col xs={12} md={7}>
            <Select
              style={{ width: '100%' }}
              options={ROLE_FILTER_OPTIONS}
              value={roleFilter}
              onChange={(val) => {
                setRoleFilter(val);
                setPage(1);
              }}
              placeholder="Lọc theo vai trò"
            />
          </Col>
          <Col xs={12} md={7}>
            <Select
              style={{ width: '100%' }}
              options={STATUS_FILTER_OPTIONS}
              value={statusFilter}
              onChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
              placeholder="Lọc theo trạng thái"
            />
          </Col>
        </Row>
      </Card>

      {/* Users Table */}
      <Card
        style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}
        styles={{ body: { padding: 0 } }}
      >
        {error && <Alert type="error" message={error.message} action={<Button onClick={() => void refetch()}>Thử lại</Button>} />}
        <UserTable
          users={data?.data || []}
          loading={isLoading}
          page={page}
          pageSize={pageSize}
          total={data?.meta?.totalElements || 0}
          onPageChange={handlePageChange}
          onEditRoles={(user) => setSelectedUserForRole(user)}
          onResetPassword={(user) => setSelectedUserForReset(user)}
          onToggleStatus={(user, newStatus) =>
            toggleStatusMutation.mutate({ id: user.id, status: newStatus })
          }
          onDeleteUser={(user) => deleteMutation.mutate(user.id)}
          currentUserId={currentUser?.id}
          canWrite={canWrite} canRoles={canRoles} canDelete={canDelete}
        />
      </Card>

      {/* Modals */}
      <UserModal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onSuccess={() => {
          message.success('Tạo tài khoản người dùng thành công');
          queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
        }}
      />

      <UserRoleScopeModal
        user={selectedUserForRole}
        open={!!selectedUserForRole}
        onClose={() => setSelectedUserForRole(null)}
        onSuccess={() => {
          message.success('Cập nhật vai trò người dùng thành công');
          queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
        }}
      />

      <AdminResetPasswordModal
        user={selectedUserForReset}
        open={!!selectedUserForReset}
        onClose={() => setSelectedUserForReset(null)}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
        }}
      />
    </div>
  );
};
