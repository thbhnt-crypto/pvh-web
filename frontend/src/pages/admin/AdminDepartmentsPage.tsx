import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Card, Button, Input, message } from 'antd';
import { Plus, RefreshCw, Search } from 'lucide-react';
import { orgApi } from '../../api/org';
import { DepartmentTable } from '../../components/admin/DepartmentTable';
import { DepartmentModal } from '../../components/admin/DepartmentModal';
import { DepartmentMembersModal } from '../../components/admin/DepartmentMembersModal';
import type { Department } from '../../types/org';

export const AdminDepartmentsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<Department | null>(null);
  const [memberDept, setMemberDept] = useState<Department | null>(null);

  const { data: departments = [], isLoading, refetch, error } = useQuery({
    queryKey: ['admin', 'departments'],
    queryFn: () => orgApi.getDepartments(),
  });

  const filteredDepts = departments.filter((d) => {
    if (!search.trim()) return true;
    const term = search.toLowerCase();
    return (
      d.name.toLowerCase().includes(term) ||
      d.code.toLowerCase().includes(term) ||
      (d.description && d.description.toLowerCase().includes(term))
    );
  });

  const handleEdit = (dept: Department) => {
    setEditingDept(dept);
    setModalOpen(true);
  };

  const handleCreate = () => {
    setEditingDept(null);
    setModalOpen(true);
  };

  const handleManageMembers = (dept: Department) => {
    setMemberDept(dept);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Page Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h1 style={{ fontSize: '22px', fontWeight: 700, color: '#173B5B', margin: '0 0 6px 0' }}>
            Phòng ban & Tổ chuyên môn
          </h1>
          <p style={{ fontSize: '13px', color: '#64748B', margin: 0 }}>
            Quản trị cơ cấu tổ chức nhà trường, các tổ bộ môn và phân công lãnh đạo đơn vị (HEAD/DEPUTY)
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <Button icon={<RefreshCw size={15} />} onClick={() => refetch()}>
            Làm mới
          </Button>
          <Button
            type="primary"
            icon={<Plus size={16} />}
            style={{ backgroundColor: '#173B5B' }}
            onClick={handleCreate}
          >
            Thêm phòng ban / Tổ mới
          </Button>
        </div>
      </div>

      {/* Search Bar */}
      <Card
        style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}
        styles={{ body: { padding: 16 } }}
      >
        <Input
          prefix={<Search size={16} color="#64748B" />}
          placeholder="Tìm kiếm theo mã tổ hoặc tên phòng ban..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          allowClear
          style={{ maxWidth: 400 }}
        />
      </Card>

      {/* Departments Table */}
      <Card
        style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}
        styles={{ body: { padding: 0 } }}
      >
        {error && <Alert type="error" message={error.message} action={<Button onClick={() => void refetch()}>Thử lại</Button>} />}
        <DepartmentTable
          departments={filteredDepts}
          loading={isLoading}
          onEdit={handleEdit}
          onManageMembers={handleManageMembers}
        />
      </Card>

      {/* Modals */}
      <DepartmentModal
        department={editingDept}
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingDept(null);
        }}
        onSuccess={() => {
          message.success('Cập nhật phòng ban thành công');
          queryClient.invalidateQueries({ queryKey: ['admin', 'departments'] });
        }}
      />

      <DepartmentMembersModal
        key={memberDept?.id ?? 'closed'}
        department={memberDept}
        open={!!memberDept}
        onClose={() => setMemberDept(null)}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ['admin', 'departments'] });
        }}
      />
    </div>
  );
};
