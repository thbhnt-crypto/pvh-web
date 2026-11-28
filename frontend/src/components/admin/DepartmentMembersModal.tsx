import React, { useState, useEffect } from 'react';
import { Modal, Select, Button, Table, Alert, Tag, message, Spin } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { adminApi } from '../../api/admin';
import { Plus, Trash2, Users } from 'lucide-react';
import { orgApi } from '../../api/org';
import type { Department, DepartmentMember, MemberRoleInDept } from '../../types/org';
import { ApiError } from '../../types/api';

interface DepartmentMembersModalProps {
  department: Department | null;
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const MEMBER_ROLES: { orientation?: string; value: MemberRoleInDept; label: string; color: string }[] = [
  { value: 'HEAD', label: 'Trưởng ban / Tổ trưởng (HEAD)', color: 'gold' },
  { value: 'DEPUTY', label: 'Phó ban / Tổ phó (DEPUTY)', color: 'geekblue' },
  { value: 'MEMBER', label: 'Thành viên (MEMBER)', color: 'default' },
];

export const DepartmentMembersModal: React.FC<DepartmentMembersModalProps> = ({
  department,
  open,
  onClose,
  onSuccess,
}) => {
  const [members, setMembers] = useState<DepartmentMember[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  // New member inputs
  const [newUserId, setNewUserId] = useState<number | null>(null);
  const [newRole, setNewRole] = useState<MemberRoleInDept>('MEMBER');
  const [search, setSearch] = useState('');
  const users = useQuery({ queryKey: ['admin', 'member-options', search], queryFn: () => adminApi.getUsers({ q: search, status: 'ACTIVE', size: 100 }), enabled: open });

  useEffect(() => {
    let ignore = false;
    if (department && open) {
      setLoading(true); setLoaded(false); setServerError(null); setMembers([]); setNewUserId(null);
      orgApi
        .getDepartmentMembers(department.id)
        .then((data) => {
          if (!ignore) {
            setMembers(data || []);
            setLoaded(true);
            setLoading(false);
          }
        })
        .catch((err: unknown) => {
          if (!ignore) {
            if (err instanceof ApiError) {
              setServerError(err.message || 'Không thể tải danh sách thành viên.');
            } else {
              setServerError('Lỗi kết nối khi tải danh sách thành viên.');
            }
            setLoading(false);
          }
        });
    }
    return () => {
      ignore = true;
    };
  }, [department, open]);

  const handleAddMember = () => {
    if (!newUserId) return;
    if (members.some((m) => m.userId === newUserId)) {
      message.warning('Người dùng này đã có trong danh sách thành viên.');
      return;
    }
    setMembers([
      ...members,
      {
        userId: newUserId,
        roleInDept: newRole,
        fullName: users.data?.data.find(u => u.id === newUserId)?.fullName,
      },
    ]);
    setNewUserId(null);
  };

  const handleRemoveMember = (userId: number) => {
    setMembers(members.filter((m) => m.userId !== userId));
  };

  const handleRoleChange = (userId: number, role: MemberRoleInDept) => {
    setMembers(
      members.map((m) => (m.userId === userId ? { ...m, roleInDept: role } : m))
    );
  };

  const handleSave = async () => {
    if (!department || loading || !loaded) return;
    setSaving(true);
    setServerError(null);
    try {
      await orgApi.updateDepartmentMembers(department.id, {
        members: members.map((m) => ({
          userId: m.userId,
          roleInDept: m.roleInDept,
        })),
      });
      message.success('Cập nhật nhân sự phòng ban thành công!');
      onSuccess();
      onClose();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setServerError(err.message || 'Không thể cập nhật nhân sự phòng ban.');
      } else {
        setServerError('Không thể kết nối đến máy chủ.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      title={
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Users size={20} color="#173B5B" />
          <span>Quản lý thành viên: {department?.name} ({department?.code})</span>
        </div>
      }
      onCancel={() => { if (!saving) onClose(); }}
      footer={[
        <Button key="cancel" disabled={saving} onClick={onClose}>
          Đóng
        </Button>,
        <Button
          key="save"
          type="primary"
          loading={saving}
          disabled={loading || !loaded}
          onClick={handleSave}
          style={{ backgroundColor: '#173B5B' }}
        >
          Lưu danh sách thành viên
        </Button>,
      ]}
      width={680}
      destroyOnClose
    >
      {users.error && <Alert type="error" message={users.error.message} style={{ marginBottom: 12 }} />}
      {serverError && (
        <Alert
          type="error"
          message="Lỗi thao tác nhân sự"
          description={serverError}
          showIcon
          style={{ marginBottom: 16 }}
        />
      )}

      {loading ? (
        <div style={{ textAlign: 'center', padding: '32px 0', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
          <Spin size="large" />
          <span style={{ fontSize: '13px', color: '#64748B' }}>Đang tải danh sách thành viên...</span>
        </div>
      ) : (
        <>
          {/* Members Table */}
          <div style={{ marginBottom: 20 }}>
            <h4 style={{ fontSize: '13px', fontWeight: 600, color: '#173B5B', marginBottom: 8 }}>
              Danh sách thành viên hiện tại ({members.length})
            </h4>
            <Table
              dataSource={members.map((m) => ({ ...m, key: m.userId }))}
              scroll={{ x: 560 }}
              columns={[
                {
                  title: 'User ID',
                  dataIndex: 'userId',
                  key: 'userId',
                  width: 90,
                  render: (id: number) => <strong>#{id}</strong>,
                },
                {
                  title: 'Họ và tên',
                  dataIndex: 'fullName',
                  key: 'fullName',
                  render: (name: string, record) => name || `Người dùng #${record.userId}`,
                },
                {
                  title: 'Chức vụ trong tổ/phòng ban',
                  dataIndex: 'roleInDept',
                  key: 'roleInDept',
                  width: 220,
                  render: (role: MemberRoleInDept, record) => (
                    <Select
                      value={role}
                      disabled={saving}
                      onChange={(newR) => handleRoleChange(record.userId, newR as MemberRoleInDept)}
                      style={{ width: '100%' }}
                      options={MEMBER_ROLES.map((r) => ({
                        value: r.value,
                        label: (
                          <Tag color={r.color} style={{ margin: 0 }}>
                            {r.label}
                          </Tag>
                        ),
                      }))}
                    />
                  ),
                },
                {
                  title: 'Thao tác',
                  key: 'action',
                  width: 80,
                  render: (_: unknown, record: DepartmentMember) => (
                    <Button
                      type="text"
                      danger
                      style={{ minWidth: 32, minHeight: 32 }}
                      icon={<Trash2 size={15} />}
                      onClick={() => handleRemoveMember(record.userId)}
                    />
                  ),
                },
              ]}
              pagination={false}
              size="small"
              locale={{ emptyText: 'Chưa có thành viên nào trong đơn vị này' }}
            />
          </div>

          {/* Add Member Bar */}
          <div
            style={{
              backgroundColor: '#F8FAFC',
              border: '1px solid #E2E8F0',
              borderRadius: 6,
              padding: 16,
            }}
          >
            <span style={{ fontWeight: 600, fontSize: '13px', color: '#173B5B', display: 'block', marginBottom: 10 }}>
              Thêm cán bộ / giáo viên vào tổ
            </span>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10, alignItems: 'end' }}>
              <div>
                <label style={{ fontSize: '12px', color: '#475569', display: 'block', marginBottom: 4 }}>
                  Tìm cán bộ / giáo viên
                </label>
                <Select
                  style={{ width: '100%' }}
                  placeholder="Tìm theo tên hoặc tài khoản"
                  showSearch filterOption={false} onSearch={setSearch} loading={users.isFetching} disabled={saving}
                  options={users.data?.data.filter(u => !members.some(m => m.userId === u.id)).map(u => ({ value: u.id, label: `${u.fullName} · ${u.username}` }))}
                  value={newUserId}
                  onChange={(val) => setNewUserId(val)}
                />
              </div>
              <div>
                <label style={{ fontSize: '12px', color: '#475569', display: 'block', marginBottom: 4 }}>
                  Chức vụ được gán
                </label>
                <Select
                  value={newRole}
                  onChange={(val) => setNewRole(val as MemberRoleInDept)}
                  options={MEMBER_ROLES}
                  style={{ width: '100%' }}
                />
              </div>
              <div>
                <Button
                  type="dashed"
                  icon={<Plus size={16} />}
                  onClick={handleAddMember}
                  disabled={!newUserId || saving}
                >
                  Gán vào tổ
                </Button>
              </div>
            </div>
          </div>
        </>
      )}
    </Modal>
  );
};
