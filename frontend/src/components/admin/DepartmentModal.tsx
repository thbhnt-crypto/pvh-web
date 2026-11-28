import React, { useState } from 'react';
import { Modal, Input, Select, Button, Alert } from 'antd';
import { useForm, Controller } from 'react-hook-form';
import { orgApi } from '../../api/org';
import { adminApi } from '../../api/admin';
import { useQuery } from '@tanstack/react-query';
import type { Department, DepartmentType, SaveDepartmentRequest } from '../../types/org';
import { ApiError } from '../../types/api';

const { TextArea } = Input;

interface DepartmentModalProps {
  department: Department | null;
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const TYPE_OPTIONS: { value: DepartmentType; label: string }[] = [
  { value: 'ADMINISTRATIVE', label: 'Hành chính / Văn phòng (ADMINISTRATIVE)' },
  { value: 'ACADEMIC', label: 'Tổ chuyên môn / Học vụ (ACADEMIC)' },
];

export const DepartmentModal: React.FC<DepartmentModalProps> = ({
  department,
  open,
  onClose,
  onSuccess,
}) => {
  const [serverError, setServerError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const leaders = useQuery({ queryKey: ['admin', 'leader-options', search], queryFn: () => adminApi.getUsers({ q: search, status: 'ACTIVE', size: 100 }), enabled: open });

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SaveDepartmentRequest>({
    values: department
      ? {
          code: department.code,
          name: department.name,
          type: department.type,
          leaderId: department.leaderId || null,
          description: department.description || '',
          contactEmail: department.contactEmail || '',
          contactPhone: department.contactPhone || '',
        }
      : {
          code: '',
          name: '',
          type: 'ACADEMIC',
          leaderId: null,
          description: '',
          contactEmail: '',
          contactPhone: '',
        },
  });

  const onSubmit = async (data: SaveDepartmentRequest) => {
    setServerError(null);
    const cleaned: SaveDepartmentRequest = {
      ...data,
      code: data.code.trim(),
      name: data.name.trim(),
      description: data.description?.trim() || '',
      contactEmail: data.contactEmail?.trim() || '',
      contactPhone: data.contactPhone?.trim() || '',
    };
    try {
      if (department) {
        await orgApi.updateDepartment(department.id, cleaned);
      } else {
        await orgApi.createDepartment(cleaned);
      }
      onSuccess();
      onClose();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setServerError(err.message || 'Không thể lưu thông tin phòng ban / tổ chuyên môn.');
      } else {
        setServerError('Không thể kết nối đến máy chủ.');
      }
    }
  };

  return (
    <Modal
      open={open}
      title={department ? `Chỉnh sửa: ${department.name}` : 'Thêm Phòng ban / Tổ chuyên môn mới'}
      onCancel={onClose}
      footer={null}
      destroyOnClose
      width={540}
    >
      {serverError && (
        <Alert
          type="error"
          message="Lỗi lưu thông tin"
          description={serverError}
          showIcon
          style={{ marginBottom: 16 }}
        />
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        {/* Code */}
        <div style={{ marginBottom: 14 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 4, fontSize: '13px', color: '#173B5B' }}>
            Mã định danh (Code) <span style={{ color: '#E02424' }}>*</span>
          </label>
          <Controller
            name="code"
            control={control}
            rules={{
              required: 'Vui lòng nhập mã phòng ban/tổ',
              validate: (v) => Boolean(v?.trim()) || 'Vui lòng nhập mã phòng ban/tổ',
            }}
            render={({ field }) => (
              <Input
                {...field}
                placeholder="Ví dụ: TOAN, VAN, BGH, VANPHONG"
                disabled={!!department}
                status={errors.code ? 'error' : ''}
              />
            )}
          />
          {errors.code && (
            <span style={{ color: '#E02424', fontSize: '12px', marginTop: 2, display: 'block' }}>
              {errors.code.message}
            </span>
          )}
        </div>

        {/* Name */}
        <div style={{ marginBottom: 14 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 4, fontSize: '13px', color: '#173B5B' }}>
            Tên phòng ban / Tổ chuyên môn <span style={{ color: '#E02424' }}>*</span>
          </label>
          <Controller
            name="name"
            control={control}
            rules={{
              required: 'Vui lòng nhập tên phòng ban',
              validate: (v) => Boolean(v?.trim()) || 'Vui lòng nhập tên phòng ban',
            }}
            render={({ field }) => (
              <Input {...field} placeholder="Ví dụ: Tổ Toán - Tin học" status={errors.name ? 'error' : ''} />
            )}
          />
          {errors.name && (
            <span style={{ color: '#E02424', fontSize: '12px', marginTop: 2, display: 'block' }}>
              {errors.name.message}
            </span>
          )}
        </div>

        {/* Type */}
        <div style={{ marginBottom: 14 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 4, fontSize: '13px', color: '#173B5B' }}>
            Phân loại cơ cấu <span style={{ color: '#E02424' }}>*</span>
          </label>
          <Controller
            name="type"
            control={control}
            rules={{ required: 'Vui lòng chọn loại phòng ban' }}
            render={({ field }) => (
              <Select {...field} options={TYPE_OPTIONS} style={{ width: '100%' }} />
            )}
          />
        </div>

        {/* Contact Email & Phone */}
        <div style={{ marginBottom: 14 }}>
          <label style={{ display: 'block', marginBottom: 4 }}>Trưởng phòng / Tổ trưởng</label>
          {leaders.error && <Alert type="error" message={leaders.error.message} />}
          <Controller name="leaderId" control={control} render={({ field }) => <Select {...field} allowClear showSearch filterOption={false} onSearch={setSearch} onChange={v => field.onChange(v ?? null)} placeholder="Chọn theo tên hoặc tài khoản" loading={leaders.isFetching} style={{ width: '100%' }} options={leaders.data?.data.map(u => ({ value: u.id, label: `${u.fullName} · ${u.username}` }))} />} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginBottom: 14 }}>
          <div>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: 4, fontSize: '13px', color: '#173B5B' }}>
              Email liên hệ
            </label>
            <Controller
              name="contactEmail"
              control={control}
              render={({ field }) => (
                <Input {...field} placeholder="toan@thptphanvanhon.edu.vn" />
              )}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontWeight: 600, marginBottom: 4, fontSize: '13px', color: '#173B5B' }}>
              Số điện thoại nội bộ
            </label>
            <Controller
              name="contactPhone"
              control={control}
              render={({ field }) => (
                <Input {...field} placeholder="028 3718 2xxx" />
              )}
            />
          </div>
        </div>

        {/* Description */}
        <div style={{ marginBottom: 20 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 4, fontSize: '13px', color: '#173B5B' }}>
            Mô tả chức năng & nhiệm vụ
          </label>
          <Controller
            name="description"
            control={control}
            render={({ field }) => (
              <TextArea {...field} rows={3} placeholder="Phụ trách giảng dạy và chuyên môn các môn..." />
            )}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <Button onClick={onClose}>Hủy bỏ</Button>
          <Button
            type="primary"
            htmlType="submit"
            loading={isSubmitting}
            style={{ backgroundColor: '#173B5B' }}
          >
            {department ? 'Lưu thay đổi' : 'Thêm mới'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
