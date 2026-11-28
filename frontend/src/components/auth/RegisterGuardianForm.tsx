import React, { useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { Card, Input, Button, Alert } from 'antd';
import { UserPlus, User, Mail, Lock, CheckCircle2, AlertCircle } from 'lucide-react';
import { authApi } from '../../api/auth';
import type { RegisterGuardianRequest } from '../../types/auth';
import { ApiError } from '../../types/api';

export const RegisterGuardianForm: React.FC = () => {
  const [success, setSuccess] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<RegisterGuardianRequest & { confirmPassword: string }>({
    defaultValues: {
      username: '',
      email: '',
      fullName: '',
      password: '',
      confirmPassword: '',
    },
  });

  const onSubmit = async (data: RegisterGuardianRequest) => {
    setServerError(null);
    try {
      await authApi.getCsrf();
      await authApi.registerGuardian({
        username: data.username.trim(),
        email: data.email.trim(),
        fullName: data.fullName.trim(),
        password: data.password,
      });
      setSuccess(true);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setServerError(err.message || 'Đăng ký không thành công. Vui lòng kiểm tra lại thông tin.');
      } else {
        setServerError('Không thể kết nối đến máy chủ. Vui lòng thử lại sau.');
      }
    }
  };

  if (success) {
    return (
      <Card
        style={{
          maxWidth: 480,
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
          message="Tiếp nhận đăng ký tài khoản Phụ huynh"
          description={
            <div style={{ marginTop: 8, fontSize: '13px', lineHeight: 1.6, color: '#334155' }}>
              <p>
                Hệ thống đã ghi nhận yêu cầu và gửi email chứa liên kết kích hoạt tới hòm thư của bạn.
              </p>
              <p>
                Tài khoản mới ở trạng thái <strong>Chờ xác thực email</strong>. Vui lòng kiểm tra hộp thư (hoặc Mailpit) và thực hiện xác thực để kích hoạt tài khoản.
              </p>
              <p style={{ fontSize: '12px', color: '#64748B' }}>
                * Lưu ý: Quyền truy cập hồ sơ học bạ của học sinh sẽ được kích hoạt tại Văn phòng nhà trường sau khi đối chiếu giấy tờ hợp lệ.
              </p>
              <div style={{ marginTop: 16 }}>
                <Link to="/xac-thuc-email">
                  <Button type="primary" style={{ backgroundColor: '#173B5B', marginRight: 10 }}>
                    Nhập mã xác thực email
                  </Button>
                </Link>
                <Link to="/login">
                  <Button>Đến trang Đăng nhập</Button>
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
        maxWidth: 480,
        margin: '0 auto',
        borderRadius: 8,
        border: '1px solid #D9E1EA',
        boxShadow: '0 4px 16px rgba(23, 59, 91, 0.08)',
      }}
      styles={{ body: { padding: 32 } }}
    >
      <div style={{ textAlign: 'center', marginBottom: 24 }}>
        <h2 style={{ fontSize: '20px', fontWeight: 700, color: '#173B5B', margin: '0 0 6px 0' }}>
          Đăng ký Tài khoản Phụ huynh
        </h2>
        <p style={{ fontSize: '13px', color: '#64748B', margin: 0 }}>
          Đăng ký tài khoản công khai để theo dõi thông tin học tập và liên lạc với nhà trường
        </p>
      </div>

      {serverError && (
        <Alert
          type="error"
          showIcon
          icon={<AlertCircle size={18} />}
          style={{ marginBottom: 20 }}
          message="Lỗi đăng ký"
          description={serverError}
        />
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        {/* Full Name */}
        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, color: '#173B5B', fontSize: '13px' }}>
            Họ và tên Phụ huynh <span style={{ color: '#E02424' }}>*</span>
          </label>
          <Controller
            name="fullName"
            control={control}
            rules={{
              required: 'Vui lòng nhập họ và tên',
              validate: (v) =>
                (v ?? '').trim().length >= 2 || 'Họ và tên phải có ít nhất 2 ký tự',
            }}
            render={({ field }) => (
              <Input
                {...field}
                size="large"
                prefix={<User size={16} color="#64748B" />}
                placeholder="Ví dụ: Trần Văn Nam"
                status={errors.fullName ? 'error' : ''}
              />
            )}
          />
          {errors.fullName && (
            <span style={{ color: '#E02424', fontSize: '12px', marginTop: 4, display: 'block' }}>
              {errors.fullName.message}
            </span>
          )}
        </div>

        {/* Username */}
        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, color: '#173B5B', fontSize: '13px' }}>
            Tên đăng nhập <span style={{ color: '#E02424' }}>*</span>
          </label>
          <Controller
            name="username"
            control={control}
            rules={{
              required: 'Vui lòng nhập tên đăng nhập',
              minLength: { value: 3, message: 'Tối thiểu 3 ký tự' },
              validate: (v) =>
                (v ?? '').trim().length >= 3 || 'Tối thiểu 3 ký tự (không chỉ gồm khoảng trắng)',
            }}
            render={({ field }) => (
              <Input
                {...field}
                size="large"
                prefix={<User size={16} color="#64748B" />}
                placeholder="Ví dụ: ph_tranthib"
                status={errors.username ? 'error' : ''}
              />
            )}
          />
          {errors.username && (
            <span style={{ color: '#E02424', fontSize: '12px', marginTop: 4, display: 'block' }}>
              {errors.username.message}
            </span>
          )}
        </div>

        {/* Email */}
        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, color: '#173B5B', fontSize: '13px' }}>
            Địa chỉ Email nhận mã xác thực <span style={{ color: '#E02424' }}>*</span>
          </label>
          <Controller
            name="email"
            control={control}
            rules={{
              required: 'Vui lòng nhập email',
              pattern: {
                value: /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i,
                message: 'Địa chỉ email không hợp lệ',
              },
            }}
            render={({ field }) => (
              <Input
                {...field}
                size="large"
                prefix={<Mail size={16} color="#64748B" />}
                placeholder="phuhuynh@gmail.com"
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

        {/* Password */}
        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, color: '#173B5B', fontSize: '13px' }}>
            Mật khẩu (tối thiểu 8 ký tự) <span style={{ color: '#E02424' }}>*</span>
          </label>
          <Controller
            name="password"
            control={control}
            rules={{
              required: 'Vui lòng nhập mật khẩu',
              minLength: { value: 8, message: 'Mật khẩu phải từ 8 ký tự trở lên' },
              validate: (v) =>
                (Boolean(v) && /\S/.test(v) && v.trim().length >= 8) ||
                'Mật khẩu phải từ 8 ký tự trở lên (không chỉ gồm khoảng trắng)',
            }}
            render={({ field }) => (
              <Input.Password
                {...field}
                size="large"
                prefix={<Lock size={16} color="#64748B" />}
                placeholder="Tối thiểu 8 ký tự"
                status={errors.password ? 'error' : ''}
              />
            )}
          />
          {errors.password && (
            <span style={{ color: '#E02424', fontSize: '12px', marginTop: 4, display: 'block' }}>
              {errors.password.message}
            </span>
          )}
        </div>

        {/* Confirm Password */}
        <div style={{ marginBottom: 24 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, color: '#173B5B', fontSize: '13px' }}>
            Xác nhận mật khẩu <span style={{ color: '#E02424' }}>*</span>
          </label>
          <Controller
            name="confirmPassword"
            control={control}
            rules={{
              required: 'Vui lòng xác nhận lại mật khẩu',
              validate: (val) => val === getValues('password') || 'Mật khẩu xác nhận không khớp',
            }}
            render={({ field }) => (
              <Input.Password
                {...field}
                size="large"
                prefix={<Lock size={16} color="#64748B" />}
                placeholder="Nhập lại mật khẩu"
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
          size="large"
          htmlType="submit"
          loading={isSubmitting}
          icon={<UserPlus size={18} />}
          style={{
            width: '100%',
            backgroundColor: '#173B5B',
            borderColor: '#173B5B',
            fontWeight: 700,
          }}
        >
          {isSubmitting ? 'Đang gửi đăng ký...' : 'Xác nhận Đăng ký'}
        </Button>
      </form>

      <div style={{ marginTop: 20, textAlign: 'center', fontSize: '13px', color: '#64748B' }}>
        <span>Đã có tài khoản? </span>
        <Link to="/login" style={{ color: '#0B57D0', fontWeight: 700 }}>
          Đăng nhập ngay
        </Link>
      </div>
    </Card>
  );
};
