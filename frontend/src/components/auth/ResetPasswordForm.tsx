import React, { useState, useEffect } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { Card, Input, Button, Alert } from 'antd';
import { Lock, KeyRound, CheckCircle2, AlertCircle } from 'lucide-react';
import { authApi } from '../../api/auth';
import type { ResetPasswordConfirmPayload } from '../../types/auth';
import { ApiError } from '../../types/api';

export const ResetPasswordForm: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [success, setSuccess] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const tokenParam = searchParams.get('token') || '';

  const {
    control,
    handleSubmit,
    getValues,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordConfirmPayload & { confirmPassword: string }>({
    defaultValues: {
      token: tokenParam,
      newPassword: '',
      confirmPassword: '',
    },
  });

  useEffect(() => {
    if (tokenParam) {
      setValue('token', tokenParam);
    }
  }, [tokenParam, setValue]);

  const onSubmit = async (data: ResetPasswordConfirmPayload) => {
    setServerError(null);
    try {
      await authApi.getCsrf();
      await authApi.confirmPasswordReset({
        token: data.token.trim(),
        newPassword: data.newPassword,
      });
      setSuccess(true);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setServerError(err.message || 'Mã xác thực không hợp lệ hoặc đã hết hạn (tối đa 15 phút).');
      } else {
        setServerError('Không thể kết nối đến máy chủ. Vui lòng thử lại sau.');
      }
    }
  };

  if (success) {
    return (
      <Card
        style={{
          maxWidth: 440,
          margin: '0 auto',
          borderRadius: 8,
          border: '1px solid #D9E1EA',
          boxShadow: '0 4px 16px rgba(23, 59, 91, 0.08)',
        }}
        styles={{ body: { padding: 32 } }}
      >
        <Alert
          type="success"
          showIcon
          icon={<CheckCircle2 size={24} />}
          message="Đặt lại mật khẩu thành công!"
          description={
            <div style={{ marginTop: 8, fontSize: '13px', lineHeight: 1.6, color: '#334155' }}>
              <p>Mật khẩu của bạn đã được cập nhật thành công. Mọi phiên đăng nhập trước đó đã bị thu hồi để đảm bảo an toàn.</p>
              <div style={{ marginTop: 16 }}>
                <Button
                  type="primary"
                  style={{ backgroundColor: '#173B5B' }}
                  onClick={() => navigate('/login')}
                  block
                >
                  Đăng nhập ngay bằng mật khẩu mới
                </Button>
              </div>
            </div>
          }
        />
      </Card>
    );
  }

  return (
    <Card
      style={{
        maxWidth: 440,
        margin: '0 auto',
        borderRadius: 8,
        border: '1px solid #D9E1EA',
        boxShadow: '0 4px 16px rgba(23, 59, 91, 0.08)',
      }}
      styles={{ body: { padding: 32 } }}
    >
      <div style={{ textAlign: 'center', marginBottom: 24 }}>
        <h2 style={{ fontSize: '20px', fontWeight: 700, color: '#173B5B', margin: '0 0 6px 0' }}>
          Đặt lại mật khẩu mới
        </h2>
        <p style={{ fontSize: '13px', color: '#64748B', margin: 0 }}>
          Nhập mã token từ email và thiết lập mật khẩu mới (tối thiểu 8 ký tự)
        </p>
      </div>

      {serverError && (
        <Alert
          type="error"
          showIcon
          icon={<AlertCircle size={18} />}
          style={{ marginBottom: 20 }}
          message="Đặt lại mật khẩu thất bại"
          description={serverError}
        />
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        {/* Token */}
        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, color: '#173B5B', fontSize: '14px' }}>
            Mã Token xác nhận <span style={{ color: '#E02424' }}>*</span>
          </label>
          <Controller
            name="token"
            control={control}
            rules={{ required: 'Vui lòng nhập mã token từ email' }}
            render={({ field }) => (
              <Input
                {...field}
                size="large"
                prefix={<KeyRound size={18} color="#64748B" />}
                placeholder="Nhập hoặc dán chuỗi token"
                status={errors.token ? 'error' : ''}
              />
            )}
          />
          {errors.token && (
            <span style={{ color: '#E02424', fontSize: '12px', marginTop: 4, display: 'block' }}>
              {errors.token.message}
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
                message: 'Mật khẩu phải chứa tối thiểu 8 ký tự',
              },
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
        <div style={{ marginBottom: 20 }}>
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
          style={{
            backgroundColor: '#173B5B',
            borderColor: '#173B5B',
            height: 44,
            fontWeight: 600,
            marginBottom: 16,
          }}
        >
          Xác nhận đổi mật khẩu
        </Button>

        <div style={{ textAlign: 'center' }}>
          <Link
            to="/login"
            style={{
              fontSize: '13px',
              color: '#173B5B',
              fontWeight: 500,
              textDecoration: 'none',
            }}
          >
            Quay lại trang Đăng nhập
          </Link>
        </div>
      </form>
    </Card>
  );
};
