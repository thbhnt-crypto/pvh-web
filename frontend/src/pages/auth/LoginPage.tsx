import React from 'react';
import { Link } from 'react-router-dom';
import { LoginForm } from '../../components/auth/LoginForm';
import { SchoolLogo } from '../../components/common/SchoolLogo';
import { ArrowLeft, UserPlus, PlayCircle } from 'lucide-react';

export const LoginPage: React.FC = () => {
  return (
    <div
      style={{
        minHeight: '100vh',
        backgroundColor: '#F8FAFC',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Mini Header */}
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
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <a
            href="/nghiem-thu/gallery.html"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '6px 12px',
              borderRadius: 6,
              backgroundColor: '#EFF6FF',
              border: '1px solid #BFDBFE',
              color: '#0F3D7A',
              textDecoration: 'none',
              fontSize: '13px',
              fontWeight: 600,
            }}
          >
            <PlayCircle size={15} /> Kiểm tra nghiệm thu (Video & Ảnh)
          </a>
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
        </div>
      </header>

      {/* Main Content */}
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
        <LoginForm />

        <div style={{ marginTop: 24, textAlign: 'center', fontSize: '13px', color: '#64748B' }}>
          <span>Phụ huynh học sinh chưa có tài khoản? </span>
          <Link
            to="/dang-ky-phu-huynh"
            style={{
              color: '#173B5B',
              fontWeight: 600,
              textDecoration: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            <UserPlus size={14} /> Đăng ký trực tuyến
          </Link>
        </div>
      </div>

      {/* Mini Footer */}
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
