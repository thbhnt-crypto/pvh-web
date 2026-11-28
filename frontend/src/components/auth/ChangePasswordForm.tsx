import React, { useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { Card, Input, Button, Alert, message } from 'antd';
import { Lock, ShieldCheck, AlertCircle } from 'lucide-react';
import { authApi } from '../../api/auth';
import { useAuth } from '../../context/useAuth';
import type { ChangePasswordRequest } from '../../types/auth';
import { ApiError } from '../../types/api';

interface ChangePasswordFormProps {
  onSuccess?: () => void;
  isForced?: boolean;
}

export const ChangePasswordForm: React.FC<ChangePasswordFormProps> = ({
  onSuccess,
  isForced = false,
}) => {
  const { refreshSession } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    getValues,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordRequest & { confirmPassword: string }>({
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  const onSubmit = async (data: ChangePasswordRequest) => {
    setServerError(null);
    try {
      await authApi.changePassword({
        currentPassword: data.currentPassword,
        newPassword: data.newPassword,
      });
      message.success('Đổi mật khẩu thành công!');
      reset();
      await refreshSession();
      if (onSuccess) {
        onSuccess();
      }
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setServerError(err.message || 'Mật khẩu hiện tại không đúng hoặc mật khẩu mới không hợp lệ.');
      } else {
        setServerError('Không thể kết nối đến máy chủ. Vui lòng thử lại sau.');
      }
    }
  };

  return (
    <Card
      style={{
        maxWidth: isForced ? 460 : 540,
        margin: isForced ? '0 auto' : undefined,
        borderRadius: 8,
        border: '1px solid #D9E1EA',
        boxShadow: isForced ? '0 4px 16px rgba(23, 59, 91, 0.08)' : 'none',
      }}
      styles={{ body: { padding: isForced ? 32 : 24 } }}
    >
      <div style={{ marginBottom: 20 }}>
        <h3 style={{ fontSize: '18px', fontWeight: 700, color: '#173B5B', margin: '0 0 6px 0' }}>
          {isForced ? 'Thay đổi mật khẩu bắt buộc' : 'Đổi mật khẩu tài khoản'}
        </h3>
        <p style={{ fontSize: '13px', color: '#64748B', margin: 0 }}>
          {isForced
            ? 'Tài khoản của bạn được khởi tạo hoặc đặt lại bởi Quản trị viên. Vui lòng đổi mật khẩu mới để kích hoạt đầy đủ quyền hạn sử dụng.'
            : 'Mật khẩu mới yêu cầu tối thiểu 8 ký tự. Các phiên đăng nhập trên thiết bị khác sẽ tự động đăng xuất.'}
        </p>
      </div>

      {serverError && (
        <Alert
          type="error"
          showIcon
          icon={<AlertCircle size={18} />}
          style={{ marginBottom: 20 }}
          message="Đổi mật khẩu thất bại"
          description={serverError}
        />
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        {/* Current Password */}
        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, color: '#173B5B', fontSize: '14px' }}>
            Mật khẩu hiện tại <span style={{ color: '#E02424' }}>*</span>
          </label>
          <Controller
            name="currentPassword"
            control={control}
            rules={{
              required: 'Vui lòng nhập mật khẩu hiện tại',
              validate: (val) =>
                (Boolean(val) && /\S/.test(val)) || 'Vui lòng nhập mật khẩu hiện tại',
            }}
            render={({ field }) => (
              <Input.Password
                {...field}
                size="large"
                prefix={<Lock size={18} color="#64748B" />}
                placeholder="Mật khẩu đang sử dụng"
                status={errors.currentPassword ? 'error' : ''}
              />
            )}
          />
          {errors.currentPassword && (
            <span style={{ color: '#E02424', fontSize: '12px', marginTop: 4, display: 'block' }}>
              {errors.currentPassword.message}
            </span>
          )}
        </div>

        {/* New Password */}
        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, color: '#173B5B', fontSize: '14px' }}>
            Mật khẩu mới <span style={{ color: '#E02424' }}>*</span>
          </label>
          <Controller
            name="newPassword"
            control={control}
            rules={{
              required: 'Vui lòng nhập mật khẩu mới',
              minLength: {
                value: 8,
                message: 'Mật khẩu mới phải có ít nhất 8 ký tự',
              },
              validate: (val) =>
                (Boolean(val) && /\S/.test(val) && val.trim().length >= 8) ||
                'Mật khẩu mới phải có ít nhất 8 ký tự (không chỉ gồm khoảng trắng)',
            }}
            render={({ field }) => (
              <Input.Password
                {...field}
                size="large"
                prefix={<Lock size={18} color="#64748B" />}
                placeholder="Tối thiểu 8 ký tự"
                status={errors.newPassword ? 'error' : ''}
              />
            )}
          />
          {errors.newPassword && (
            <span style={{ color: '#E02424', fontSize: '12px', marginTop: 4, display: 'block' }}>
              {errors.newPassword.message}
            </span>
          )}
        </div>

        {/* Confirm Password */}
        <div style={{ marginBottom: 24 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, color: '#173B5B', fontSize: '14px' }}>
            Xác nhận mật khẩu mới <span style={{ color: '#E02424' }}>*</span>
          </label>
          <Controller
            name="confirmPassword"
            control={control}
            rules={{
              required: 'Vui lòng xác nhận mật khẩu mới',
              validate: (val) => val === getValues('newPassword') || 'Mật khẩu xác nhận không trùng khớp',
            }}
            render={({ field }) => (
              <Input.Password
                {...field}
                size="large"
                prefix={<Lock size={18} color="#64748B" />}
                placeholder="Nhập lại mật khẩu mới"
                status={errors.confirmPassword ? 'error' : ''}
              />
            )}
          />
          {errors.confirmPassword && (
            <span style={{ color: '#E02424', fontSize: '12px', marginTop: 4, display: 'block' }}>
              {errors.confirmPassword.message}
            </span>
          )}
        </div>

        <Button
          type="primary"
          htmlType="submit"
          size="large"
          loading={isSubmitting}
          block
          icon={<ShieldCheck size={18} />}
          style={{
            backgroundColor: '#173B5B',
            borderColor: '#173B5B',
            height: 44,
            fontWeight: 600,
          }}
        >
          {isForced ? 'Đổi mật khẩu & Kích hoạt tài khoản' : 'Lưu mật khẩu mới'}
        </Button>
      </form>
    </Card>
  );
};
