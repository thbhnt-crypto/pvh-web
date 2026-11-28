import React, { useState } from 'react';
import { Modal, Input, Select, Button, Alert } from 'antd';
import { useForm, Controller } from 'react-hook-form';
import { adminApi } from '../../api/admin';
import type { CreateUserRequest } from '../../types/admin';
import type { RoleId, ScopeType } from '../../types/auth';
import { ApiError } from '../../types/api';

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
  { value: 'GLOBAL', label: 'Toàn trường (GLOBAL - "*")' },
  { value: 'DEPARTMENT', label: 'Phòng ban / Tổ bộ môn (DEPARTMENT)' },
  { value: 'CLASS', label: 'Lớp học (CLASS)' },
  { value: 'SUBJECT', label: 'Môn học (SUBJECT)' },
  { value: 'STUDENT', label: 'Học sinh cụ thể (STUDENT)' },
];

interface UserModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

interface FormValues {
  username: string;
  email: string;
  fullName: string;
  password?: string;
  roleId: RoleId;
  scopeType: ScopeType;
  scopeId: string;
}

export const UserModal: React.FC<UserModalProps> = ({ open, onClose, onSuccess }) => {
  const [serverError, setServerError] = useState<string | null>(null);

  const [selectedScopeType, setSelectedScopeType] = useState<ScopeType>('GLOBAL');

  const {
    control,
    handleSubmit,
    reset,
    setValue,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    defaultValues: {
      username: '',
      email: '',
      fullName: '',
      password: '',
      roleId: 'teacher',
      scopeType: 'GLOBAL',
      scopeId: '*',
    },
  });

  const handleScopeTypeChange = (type: ScopeType) => {
    setSelectedScopeType(type);
    setValue('scopeType', type);
    clearErrors('scopeId');
    if (type === 'GLOBAL') {
      setValue('scopeId', '*');
    } else {
      setValue('scopeId', '');
    }
  };

  const onSubmit = async (values: FormValues) => {
    setServerError(null);
    const isGlobalScope =
      values.scopeType === 'GLOBAL' || (values.scopeType as string) === 'SCHOOL';
    if (!values.username.trim()) {
      setError('username', { type: 'validate', message: 'Vui lòng nhập tên đăng nhập' });
      return;
    }
    if (!values.fullName.trim()) {
      setError('fullName', { type: 'validate', message: 'Vui lòng nhập họ và tên' });
      return;
    }
    if (!isGlobalScope && !values.scopeId.trim()) {
      setError('scopeId', { type: 'validate', message: 'Vui lòng nhập mã phạm vi hợp lệ' });
      return;
    }

    try {
      const payload: CreateUserRequest = {
        username: values.username.trim(),
        email: values.email.trim(),
        fullName: values.fullName.trim(),
        password: values.password || undefined,
        grants: [
          {
            roleId: values.roleId,
            scopeType: values.scopeType,
            scopeId: isGlobalScope ? '*' : values.scopeId.trim(),
          },
        ],
      };
      await adminApi.createUser(payload);
      reset();
      setSelectedScopeType('GLOBAL');
      onSuccess();
      onClose();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setServerError(err.message || 'Không thể tạo người dùng. Vui lòng kiểm tra lại thông tin.');
      } else {
        setServerError('Không thể kết nối đến máy chủ.');
      }
    }
  };

  return (
    <Modal
      open={open}
      title="Thêm tài khoản người dùng mới"
      onCancel={onClose}
      footer={null}
      destroyOnClose
      width={560}
    >
      {serverError && (
        <Alert
          type="error"
          message="Lỗi khởi tạo tài khoản"
          description={serverError}
          showIcon
          style={{ marginBottom: 16 }}
        />
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        {/* Username */}
        <div style={{ marginBottom: 14 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 4, fontSize: '13px', color: '#173B5B' }}>
            Tên đăng nhập <span style={{ color: '#E02424' }}>*</span>
          </label>
          <Controller
            name="username"
            control={control}
            rules={{
              required: 'Vui lòng nhập tên đăng nhập',
              validate: (v) => Boolean(v?.trim()) || 'Vui lòng nhập tên đăng nhập',
            }}
            render={({ field }) => (
              <Input {...field} placeholder="Ví dụ: gv_nguyenvanan" status={errors.username ? 'error' : ''} />
            )}
          />
          {errors.username && (
            <span style={{ color: '#E02424', fontSize: '12px', marginTop: 2, display: 'block' }}>
              {errors.username.message}
            </span>
          )}
        </div>

        {/* Email */}
        <div style={{ marginBottom: 14 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 4, fontSize: '13px', color: '#173B5B' }}>
            Địa chỉ Email <span style={{ color: '#E02424' }}>*</span>
          </label>
          <Controller
            name="email"
            control={control}
            rules={{
              required: 'Vui lòng nhập email',
              pattern: {
                value: /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i,
                message: 'Email không hợp lệ',
              },
            }}
            render={({ field }) => (
              <Input {...field} type="email" placeholder="an.nv@thptphanvanhon.edu.vn" status={errors.email ? 'error' : ''} />
            )}
          />
          {errors.email && (
            <span style={{ color: '#E02424', fontSize: '12px', marginTop: 2, display: 'block' }}>
              {errors.email.message}
            </span>
          )}
        </div>

        {/* Full Name */}
        <div style={{ marginBottom: 14 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 4, fontSize: '13px', color: '#173B5B' }}>
            Họ và tên <span style={{ color: '#E02424' }}>*</span>
          </label>
          <Controller
            name="fullName"
            control={control}
            rules={{
              required: 'Vui lòng nhập họ và tên',
              validate: (v) => Boolean(v?.trim()) || 'Vui lòng nhập họ và tên',
            }}
            render={({ field }) => (
              <Input {...field} placeholder="Nguyễn Văn An" status={errors.fullName ? 'error' : ''} />
            )}
          />
          {errors.fullName && (
            <span style={{ color: '#E02424', fontSize: '12px', marginTop: 2, display: 'block' }}>
              {errors.fullName.message}
            </span>
          )}
        </div>

        {/* Password */}
        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 4, fontSize: '13px', color: '#173B5B' }}>
            Mật khẩu khởi tạo ban đầu <span style={{ color: '#E02424' }}>*</span>
          </label>
          <Controller
            name="password"
            control={control}
            rules={{
              required: 'Vui lòng nhập mật khẩu khởi tạo ban đầu',
              minLength: { value: 8, message: 'Mật khẩu tối thiểu 8 ký tự' },
              validate: (v) => {
                const pw = v ?? '';
                return (
                  (/\S/.test(pw) && pw.trim().length >= 8) ||
                  'Mật khẩu tối thiểu 8 ký tự (không chỉ gồm khoảng trắng)'
                );
              },
            }}
            render={({ field }) => (
              <Input.Password
                {...field}
                placeholder="Tối thiểu 8 ký tự (VD: Staff@123)"
                status={errors.password ? 'error' : ''}
              />
            )}
          />
          {errors.password && (
            <span style={{ color: '#E02424', fontSize: '12px', marginTop: 2, display: 'block' }}>
              {errors.password.message}
            </span>
          )}
          <span style={{ fontSize: '11px', color: '#64748B', display: 'block', marginTop: 4 }}>
            * Tài khoản do Admin khởi tạo sẽ có cờ <code>mustChangePassword: true</code> và yêu cầu đổi mật khẩu ở lần đăng nhập đầu tiên.
          </span>
        </div>

        {/* Initial Grant */}
        <div
          style={{
            backgroundColor: '#F8FAFC',
            border: '1px solid #E2E8F0',
            borderRadius: 6,
            padding: 12,
            marginBottom: 18,
          }}
        >
          <span style={{ fontWeight: 600, fontSize: '13px', color: '#173B5B', display: 'block', marginBottom: 8 }}>
            Phân quyền vai trò ban đầu (Grant)
          </span>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, marginBottom: 10 }}>
            <div>
              <label style={{ fontSize: '12px', color: '#475569', display: 'block', marginBottom: 2 }}>Vai trò</label>
              <Controller
                name="roleId"
                control={control}
                render={({ field }) => (
                  <Select {...field} style={{ width: '100%' }} options={AVAILABLE_ROLES} />
                )}
              />
            </div>
            <div>
              <label style={{ fontSize: '12px', color: '#475569', display: 'block', marginBottom: 2 }}>Phạm vi (Scope Type)</label>
              <Select
                value={selectedScopeType}
                onChange={handleScopeTypeChange}
                style={{ width: '100%' }}
                options={SCOPE_TYPES}
              />
            </div>
          </div>

          <div>
            <label style={{ fontSize: '12px', color: '#475569', display: 'block', marginBottom: 2 }}>
              Mã phạm vi áp dụng (Scope ID)
            </label>
            <Controller
              name="scopeId"
              control={control}
              rules={{
                validate: (v) => {
                  if (selectedScopeType === 'GLOBAL' || (selectedScopeType as string) === 'SCHOOL') {
                    return true;
                  }
                  return Boolean(v?.trim()) || 'Vui lòng nhập mã phạm vi hợp lệ';
                },
              }}
              render={({ field }) => (
                <Input
                  {...field}
                  disabled={selectedScopeType === 'GLOBAL'}
                  placeholder={selectedScopeType === 'GLOBAL' ? '*' : 'Ví dụ: TOAN hoặc 10A1'}
                  status={errors.scopeId ? 'error' : ''}
                />
              )}
            />
            {errors.scopeId && (
              <span style={{ color: '#E02424', fontSize: '12px', marginTop: 2, display: 'block' }}>
                {errors.scopeId.message}
              </span>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <Button onClick={onClose}>Hủy bỏ</Button>
          <Button
            type="primary"
            htmlType="submit"
            loading={isSubmitting}
            style={{ backgroundColor: '#173B5B' }}
          >
            Tạo tài khoản
          </Button>
        </div>
      </form>
    </Modal>
  );
};
