import React, { useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { Input, Button, Alert, Card } from 'antd';
import { Lock, User, LogIn, AlertCircle } from 'lucide-react';
import { useAuth } from '../../context/useAuth';
import type { LoginRequest } from '../../types/auth';
import { ApiError } from '../../types/api';
import { isReactInternalDestination, resolveSafeRedirect } from '../../features/ho-so/loginRedirectUtils';

export const LoginForm: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [authError, setAuthError] = useState<string | null>(null);

  const stateFrom = (location.state as { from?: { pathname?: string; search?: string } } | null)?.from;
  const destination = resolveSafeRedirect(location.search, stateFrom);

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginRequest>({
    defaultValues: {
      username: '',
      password: '',
    },
  });

  const onSubmit = async (data: LoginRequest) => {
    setAuthError(null);
    try {
      const user = await login(data);
      if (user.mustChangePassword) {
        navigate('/doi-mat-khau-bat-buoc', { replace: true });
      } else if (isReactInternalDestination(destination)) {
        navigate(destination, { replace: true });
      } else {
        window.location.replace(destination);
      }
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setAuthError(err.message || 'Tên đăng nhập hoặc mật khẩu không chính xác');
      } else {
        setAuthError('Không thể kết nối đến máy chủ xác thực. Vui lòng kiểm tra lại kết nối mạng.');
      }
    }
  };

  return (
    <Card
      style={{
        maxWidth: 440,
        margin: '0 auto',
        borderRadius: 8,
        boxShadow: '0 4px 16px rgba(23, 59, 91, 0.08)',
        border: '1px solid #D9E1EA',
      }}
      styles={{ body: { padding: 32 } }}
    >
      <div style={{ textAlign: 'center', marginBottom: 24 }}>
        <h2 style={{ fontSize: '20px', fontWeight: 700, color: '#173B5B', margin: '0 0 6px 0' }}>
          Đăng nhập Hệ thống Nội bộ
        </h2>
        <p style={{ fontSize: '13px', color: '#64748B', margin: 0 }}>
          Dành cho Cán bộ quản lý, Giáo viên, Nhân viên, Học sinh và Phụ huynh
        </p>
      </div>

      {authError && (
        <Alert
          type="error"
          showIcon
          icon={<AlertCircle size={18} />}
          style={{ marginBottom: 20 }}
          message="Lỗi đăng nhập"
          description={authError}
        />
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        {/* Mã học sinh / Số điện thoại / Tên đăng nhập */}
        <div style={{ marginBottom: 18 }}>
          <label
            htmlFor="login-identifier-input"
            style={{ display: 'block', fontWeight: 600, marginBottom: 6, color: '#173B5B', fontSize: '14px' }}
          >
            Mã học sinh / Số điện thoại / Tên đăng nhập <span style={{ color: '#E02424' }}>*</span>
          </label>
          <Controller
            name="username"
            control={control}
            rules={{ required: 'Vui lòng nhập mã học sinh, số điện thoại hoặc tên đăng nhập' }}
            render={({ field }) => (
              <Input
                {...field}
                id="login-identifier-input"
                size="large"
                prefix={<User size={18} color="#64748B" />}
                placeholder="VD: DS-HS-0350, 0900033701 hoặc tên đăng nhập (gv_toan)"
                status={errors.username ? 'error' : ''}
                autoComplete="username"
              />
            )}
          />
          {errors.username && (
            <span style={{ color: '#E02424', fontSize: '12px', marginTop: 4, display: 'block' }}>
              {errors.username.message}
            </span>
          )}
        </div>

        {/* Password */}
        <div style={{ marginBottom: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <label style={{ fontWeight: 600, color: '#173B5B', fontSize: '14px' }}>
              Mật khẩu <span style={{ color: '#E02424' }}>*</span>
            </label>
            <Link to="/quen-mat-khau" style={{ fontSize: '12px', color: '#0B57D0', fontWeight: 600 }}>
              Quên mật khẩu?
            </Link>
          </div>
          <Controller
            name="password"
            control={control}
            rules={{ required: 'Vui lòng nhập mật khẩu' }}
            render={({ field }) => (
              <Input.Password
                {...field}
                size="large"
                prefix={<Lock size={18} color="#64748B" />}
                placeholder="Nhập mật khẩu"
                status={errors.password ? 'error' : ''}
                autoComplete="current-password"
              />
            )}
          />
          {errors.password && (
            <span style={{ color: '#E02424', fontSize: '12px', marginTop: 4, display: 'block' }}>
              {errors.password.message}
            </span>
          )}
        </div>

        <Button
          type="primary"
          size="large"
          htmlType="submit"
          loading={isSubmitting}
          icon={<LogIn size={18} />}
          style={{
            width: '100%',
            backgroundColor: '#173B5B',
            borderColor: '#173B5B',
            fontWeight: 700,
            marginTop: 8,
          }}
        >
          {isSubmitting ? 'Đang xác thực...' : 'Đăng nhập'}
        </Button>
      </form>

      <div style={{ marginTop: 20, textAlign: 'center', fontSize: '13px', color: '#64748B' }}>
        <span>Mới nhận mã kích hoạt từ nhà trường? </span>
        <Link to="/kich-hoat-tai-khoan" style={{ color: '#0B57D0', fontWeight: 700 }}>
          Kích hoạt tài khoản lần đầu
        </Link>
      </div>

      <div style={{ marginTop: 10, textAlign: 'center', fontSize: '13px', color: '#64748B' }}>
        <span>Phụ huynh chưa có tài khoản? </span>
        <Link to="/dang-ky-phu-huynh" style={{ color: '#0B57D0', fontWeight: 700 }}>
          Đăng ký bằng SĐT tại đây
        </Link>
      </div>

      <div style={{ marginTop: 16, textAlign: 'center' }}>
        <Link to="/" style={{ fontSize: '13px', color: '#64748B' }}>
          ← Quay lại Cổng thông tin công khai
        </Link>
      </div>
    </Card>
  );
};
