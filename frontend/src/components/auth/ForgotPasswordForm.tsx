import React, { useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { Card, Input, Button, Alert } from 'antd';
import { Mail, ArrowLeft, CheckCircle2, AlertCircle, KeyRound } from 'lucide-react';
import { authApi } from '../../api/auth';
import type { ResetPasswordRequestPayload } from '../../types/auth';
import { ApiError } from '../../types/api';

export const ForgotPasswordForm: React.FC = () => {
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordRequestPayload>({
    defaultValues: {
      email: '',
    },
  });

  const onSubmit = async (data: ResetPasswordRequestPayload) => {
    setServerError(null);
    try {
      await authApi.getCsrf();
      await authApi.requestPasswordReset({ email: data.email.trim() });
      setSubmitted(true);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setServerError(err.message || 'Không thể gửi yêu cầu đặt lại mật khẩu.');
      } else {
        setServerError('Không thể kết nối đến máy chủ. Vui lòng kiểm tra kết nối mạng.');
      }
    }
  };

  if (submitted) {
    const submittedEmail = getValues('email');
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
          type="info"
          showIcon
          icon={<CheckCircle2 size={22} />}
          message="Yêu cầu đặt lại mật khẩu đã được tiếp nhận"
          description={
            <div style={{ marginTop: 8, fontSize: '13px', lineHeight: 1.6, color: '#334155' }}>
              <p>
                Nếu địa chỉ email <strong>{submittedEmail}</strong> tồn tại trong hệ thống, chúng tôi đã gửi thư hướng dẫn kèm mã thông báo (token) đặt lại mật khẩu.
              </p>
              <p style={{ color: '#64748B', fontSize: '12px' }}>
                * Liên kết đặt lại mật khẩu có hiệu lực tối đa 15 phút và chỉ được sử dụng một lần duy nhất.
              </p>
              <div style={{ marginTop: 16, display: 'flex', gap: 10 }}>
                <Link to="/dat-lai-mat-khau">
                  <Button type="primary" style={{ backgroundColor: '#173B5B' }}>
                    Nhập mã Token đặt lại
                  </Button>
                </Link>
                <Link to="/login">
                  <Button icon={<ArrowLeft size={16} />}>Quay lại Đăng nhập</Button>
                </Link>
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
        <div
          style={{
            width: 48,
            height: 48,
            borderRadius: 24,
            backgroundColor: '#EFF6FF',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 12,
            color: '#173B5B',
          }}
        >
          <KeyRound size={24} />
        </div>
        <h2 style={{ fontSize: '20px', fontWeight: 700, color: '#173B5B', margin: '0 0 6px 0' }}>
          Quên mật khẩu
        </h2>
        <p style={{ fontSize: '13px', color: '#64748B', margin: 0 }}>
          Nhập email đã đăng ký để nhận mã thông báo đặt lại mật khẩu
        </p>
      </div>

      {serverError && (
        <Alert
          type="error"
          showIcon
          icon={<AlertCircle size={18} />}
          style={{ marginBottom: 20 }}
          message="Lỗi gửi yêu cầu"
          description={serverError}
        />
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <div style={{ marginBottom: 20 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, color: '#173B5B', fontSize: '14px' }}>
            Địa chỉ Email tài khoản <span style={{ color: '#E02424' }}>*</span>
          </label>
          <Controller
            name="email"
            control={control}
            rules={{
              required: 'Vui lòng nhập địa chỉ email',
              pattern: {
                value: /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i,
                message: 'Địa chỉ email không đúng định dạng',
              },
            }}
            render={({ field }) => (
              <Input
                {...field}
                size="large"
                type="email"
                prefix={<Mail size={18} color="#64748B" />}
                placeholder="vidu@thptphanvanhon.edu.vn"
                status={errors.email ? 'error' : ''}
              />
            )}
          />
          {errors.email && (
            <span style={{ color: '#E02424', fontSize: '12px', marginTop: 4, display: 'block' }}>
              {errors.email.message}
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
          Gửi hướng dẫn đặt lại
        </Button>

        <div style={{ textAlign: 'center' }}>
          <Link
            to="/login"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: '13px',
              color: '#173B5B',
              fontWeight: 500,
              textDecoration: 'none',
            }}
          >
            <ArrowLeft size={14} /> Quay lại trang Đăng nhập
          </Link>
        </div>
      </form>
    </Card>
  );
};
