import React from 'react';
import { Link } from 'react-router-dom';
import { RegisterGuardianForm } from '../../components/auth/RegisterGuardianForm';
import { SchoolLogo } from '../../components/common/SchoolLogo';
import { ArrowLeft, LogIn } from 'lucide-react';

export const RegisterPage: React.FC = () => {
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
        <Link
          to="/"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            color: '#173B5B',
            textDecoration: 'none',
            fontSize: '13px',
            fontWeight: 500,
          }}
        >
          <ArrowLeft size={16} /> Về trang chủ
        </Link>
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
        <RegisterGuardianForm />

        <div style={{ marginTop: 24, textAlign: 'center', fontSize: '13px', color: '#64748B' }}>
          <span>Đã có tài khoản? </span>
          <Link
            to="/login"
            style={{
              color: '#173B5B',
              fontWeight: 600,
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            <LogIn size={14} /> Đăng nhập tại đây
          </Link>
        </div>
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
