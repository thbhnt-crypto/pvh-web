import React, { useEffect, useState } from 'react';
import { Modal, Select, Button, Alert, Table, Space, Tag } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { Plus, Trash2, ShieldCheck } from 'lucide-react';
import { adminApi } from '../../api/admin';
import type { AdminUser } from '../../types/admin';
import type { Grant, RoleId, ScopeType } from '../../types/auth';
import { ApiError } from '../../types/api';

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
  STUDENT: 'Học sinh cụ thể',
};

const AVAILABLE_ROLES: { value: RoleId; label: string }[] = [
  { value: 'admin', label: 'Quản trị viên kỹ thuật (admin)' },
  { value: 'principal', label: 'Ban giám hiệu (principal)' },
  { value: 'giao_vu', label: 'Giáo vụ (giao_vu)' },
  { value: 'giam_thi', label: 'Giám thị (giam_thi)' },
  { value: 'gv_chunhiem', label: 'Giáo viên chủ nhiệm (gv_chunhiem)' },
  { value: 'gv_bomon', label: 'Giáo viên bộ môn (gv_bomon)' },
  { value: 'teacher', label: 'Giáo viên (teacher)' },
  { value: 'doan_truong', label: 'Bí thư đoàn trường (doan_truong)' },
  { value: 'thu_thu', label: 'Cán bộ thư viện (thu_thu)' },
  { value: 'van_phong', label: 'Văn phòng / Kế toán (van_phong)' },
  { value: 'student', label: 'Học sinh (student)' },
  { value: 'guardian', label: 'Phụ huynh học sinh (guardian)' },
  { value: 'guest', label: 'Khách (guest)' },
];

const SCOPE_TYPES: { value: ScopeType; label: string }[] = [
  { value: 'GLOBAL', label: 'Toàn trường (GLOBAL)' },
  { value: 'DEPARTMENT', label: 'Phòng ban / Tổ (DEPARTMENT)' },
  { value: 'CLASS', label: 'Lớp học (CLASS)' },
  { value: 'SUBJECT', label: 'Môn học (SUBJECT)' },
  { value: 'STUDENT', label: 'Học sinh cụ thể (STUDENT)' },
];

interface UserRoleScopeModalProps {
  user: AdminUser | null;
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const UserRoleScopeModal: React.FC<UserRoleScopeModalProps> = ({
  user,
  open,
  onClose,
  onSuccess,
}) => {
  const [grants, setGrants] = useState<Grant[]>([]);
  const [newRole, setNewRole] = useState<RoleId>('teacher');
  const [newScopeType, setNewScopeType] = useState<ScopeType>('GLOBAL');
  const [newScopeId, setNewScopeId] = useState<string>('*');
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const [targetSearch, setTargetSearch] = useState('');
  const targets = useQuery({ queryKey: ['admin', 'grant-targets', newScopeType, targetSearch], queryFn: () => adminApi.grantTargets(newScopeType, targetSearch), enabled: open && newScopeType !== 'GLOBAL' });
  useEffect(() => { if (open && user) { setGrants([...user.grants]); setServerError(null); setNewScopeType('GLOBAL'); setNewScopeId('*'); setTargetSearch(''); } }, [open, user]);

  const handleAddGrant = () => {
    const finalScopeId = newScopeType === 'GLOBAL' ? '*' : newScopeId.trim();
    if (!finalScopeId) return;

    // Check duplicate
    const exists = grants.some(
      (g) => g.roleId === newRole && g.scopeType === newScopeType && g.scopeId === finalScopeId
    );
    if (!exists) {
      setGrants([...grants, { roleId: newRole, scopeType: newScopeType, scopeId: finalScopeId }]);
    }
  };

  const handleRemoveGrant = (index: number) => {
    setGrants(grants.filter((_, i) => i !== index));
  };

  const handleSave = async () => {
    if (!user) return;
    setLoading(true);
    setServerError(null);
    try {
      await adminApi.updateUserRoles(user.id, { grants });
      onSuccess();
      onClose();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setServerError(err.message || 'Không thể cập nhật phân quyền người dùng.');
      } else {
        setServerError('Không thể kết nối đến máy chủ.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={open}
      title={
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <ShieldCheck size={20} color="#173B5B" />
          <span>Cập nhật vai trò & phân quyền: {user?.fullName} ({user?.username})</span>
        </div>
      }
      onCancel={() => { if (!loading) onClose(); }}
      footer={[
        <Button key="cancel" disabled={loading} onClick={onClose}>
          Đóng
        </Button>,
        <Button
          key="submit"
          type="primary"
          loading={loading}
          onClick={handleSave}
          style={{ backgroundColor: '#173B5B' }}
        >
          Lưu thay đổi phân quyền
        </Button>,
      ]}
      width={680}
      destroyOnClose
    >
      {targets.error && <Alert type="error" message={targets.error.message} style={{ marginBottom: 12 }} />}
      {serverError && (
        <Alert
          type="error"
          message="Lỗi cập nhật vai trò"
          description={serverError}
          showIcon
          style={{ marginBottom: 16 }}
        />
      )}

      {/* Existing Grants Table */}
      <div style={{ marginBottom: 20 }}>
        <h4 style={{ fontSize: '14px', fontWeight: 600, color: '#173B5B', marginBottom: 8 }}>
          Danh sách quyền hạn hiện tại ({grants.length})
        </h4>
        <Table
          dataSource={grants.map((g, idx) => ({ ...g, key: idx }))}
          scroll={{ x: 520 }}
          columns={[
            {
              title: 'Vai trò (Role ID)',
              dataIndex: 'roleId',
              key: 'roleId',
              render: (r: string) => (
                <Tag color="blue">{ROLE_LABELS[r] ? `${ROLE_LABELS[r]} (${r})` : r}</Tag>
              ),
            },
            {
              title: 'Phạm vi (Scope)',
              dataIndex: 'scopeType',
              key: 'scopeType',
              render: (s: string) => (
                <Tag color="cyan">
                  {SCOPE_TYPE_LABELS[s] ? `${SCOPE_TYPE_LABELS[s]} (${s})` : s}
                </Tag>
              ),
            },
            {
              title: 'Mã đối tượng (Scope ID)',
              dataIndex: 'scopeId',
              key: 'scopeId',
              render: (id: string) => <code>{id}</code>,
            },
            {
              title: 'Thao tác',
              key: 'action',
              render: (_: unknown, __: unknown, idx: number) => (
                <Button
                  type="text"
                  danger
                  style={{ minWidth: 32, minHeight: 32 }}
                  icon={<Trash2 size={15} />}
                  onClick={() => handleRemoveGrant(idx)}
                  disabled={loading}
                />
              ),
            },
          ]}
          pagination={false}
          size="small"
          locale={{ emptyText: 'Chưa có quyền hạn nào được gán' }}
        />
      </div>

      {/* Add New Grant Section */}
      <div
        style={{
          backgroundColor: '#F8FAFC',
          border: '1px solid #E2E8F0',
          borderRadius: 6,
          padding: 16,
        }}
      >
        <span style={{ fontWeight: 600, fontSize: '13px', color: '#173B5B', display: 'block', marginBottom: 12 }}>
          Thêm quyền hạn mới vào danh sách
        </span>

        <Space direction="vertical" style={{ width: '100%' }} size="middle">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, alignItems: 'flex-end' }}>
            <div>
              <label style={{ fontSize: '12px', color: '#475569', display: 'block', marginBottom: 4 }}>Vai trò</label>
              <Select
                value={newRole}
                onChange={(val) => { setNewRole(val as RoleId); if (['admin', 'principal', 'giao_vu'].includes(val)) { setNewScopeType('GLOBAL'); setNewScopeId('*'); } }}
                disabled={loading}
                options={AVAILABLE_ROLES}
                style={{ width: '100%' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '12px', color: '#475569', display: 'block', marginBottom: 4 }}>Phạm vi</label>
              <Select
                value={newScopeType}
                onChange={(val) => {
                  setNewScopeType(val);
                  setNewScopeId(val === 'GLOBAL' ? '*' : '');
                  setTargetSearch('');
                }}
                disabled={loading || ['admin', 'principal', 'giao_vu'].includes(newRole)}
                options={SCOPE_TYPES}
                style={{ width: '100%' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '12px', color: '#475569', display: 'block', marginBottom: 4 }}>Đối tượng được cấp quyền</label>
              <Select style={{ width: '100%' }} showSearch filterOption={false} value={newScopeId || undefined} onSearch={setTargetSearch} onChange={setNewScopeId} loading={targets.isFetching} disabled={loading || newScopeType === 'GLOBAL'} placeholder="Tìm tên hoặc mã" options={newScopeType === 'GLOBAL' ? [{ value: '*', label: 'Toàn trường' }] : targets.data?.map(t => ({ value: t.id, label: t.label }))} />
            </div>
            <div>
              <Button
                type="dashed"
                icon={<Plus size={16} />}
                onClick={handleAddGrant}
                disabled={loading || !newScopeId || (newScopeType !== 'GLOBAL' && !targets.data?.some(t => t.id === newScopeId))}
              >
                Thêm
              </Button>
            </div>
          </div>
        </Space>
      </div>
    </Modal>
  );
};
