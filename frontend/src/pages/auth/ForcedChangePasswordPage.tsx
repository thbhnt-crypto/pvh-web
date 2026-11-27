import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from 'antd';
import { LogOut, ShieldAlert } from 'lucide-react';
import { ChangePasswordForm } from '../../components/auth/ChangePasswordForm';
import { useAuth } from '../../context/useAuth';
import { SchoolLogo } from '../../components/common/SchoolLogo';

export const ForcedChangePasswordPage: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleSuccess = () => {
    navigate('/portal', { replace: true });
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        backgroundColor: '#F8FAFC',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <header
        style={{
          backgroundColor: '#FFFFFF',
          borderBottom: '1px solid #E2E8F0',
          padding: '12px 24px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <SchoolLogo />
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: '13px', color: '#64748B' }}>
            Đang đăng nhập: <strong>{user?.fullName || user?.username}</strong>
          </span>
          <Button
            size="small"
            danger
            icon={<LogOut size={14} />}
            onClick={handleLogout}
          >
            Đăng xuất
          </Button>
        </div>
      </header>

      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          padding: '40px 16px',
        }}
      >
        <div
          style={{
            maxWidth: 460,
            width: '100%',
            marginBottom: 16,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            backgroundColor: '#FEF3C7',
            border: '1px solid #F59E0B',
            borderRadius: 6,
            padding: '10px 16px',
            color: '#92400E',
            fontSize: '13px',
          }}
        >
          <ShieldAlert size={20} />
          <span>
            Yêu cầu bảo mật: Tài khoản của bạn được chỉ định cần cập nhật mật khẩu trước khi truy cập các phân hệ.
          </span>
        </div>

        <ChangePasswordForm isForced onSuccess={handleSuccess} />
      </div>

      <footer
        style={{
          backgroundColor: '#FFFFFF',
          borderTop: '1px solid #E2E8F0',
          padding: '16px 24px',
          textAlign: 'center',
          fontSize: '12px',
          color: '#64748B',
        }}
      >
        © 2026 Trường THPT Phan Văn Hớn — Cổng thông tin & Hệ thống quản lý giáo dục tích hợp
      </footer>
    </div>
  );
};
