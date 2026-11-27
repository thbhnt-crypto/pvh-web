import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Menu } from 'antd';
import type { MenuProps } from 'antd';
import {
  Home,
  Info,
  Newspaper,
  GraduationCap,
  FileText,
  Phone,
  LogIn,
} from 'lucide-react';

const navItems = [
  { key: '/', label: 'Trang chủ', icon: <Home size={16} /> },
  { key: '/gioi-thieu', label: 'Giới thiệu', icon: <Info size={16} /> },
  { key: '/tin-tuc', label: 'Tin tức & Thông báo', icon: <Newspaper size={16} /> },
  { key: '/thu-vien', label: 'Thư viện', icon: <FileText size={16} /> },
  { key: '/tuyen-sinh', label: 'Tuyển sinh 10', icon: <GraduationCap size={16} /> },
  { key: '/dich-vu-cong', label: 'Dịch vụ công Một cửa', icon: <FileText size={16} /> },
  { key: '/lien-he', label: 'Liên hệ', icon: <Phone size={16} /> },
  { key: '/login', label: 'Cổng nội bộ', icon: <LogIn size={16} /> },
];

interface MainNavProps {
  mode?: 'horizontal' | 'vertical';
  onItemClick?: () => void;
}

export const MainNav: React.FC<MainNavProps> = ({ mode = 'horizontal', onItemClick }) => {
  const location = useLocation();
  const navigate = useNavigate();

  // Find matching menu key
  const selectedKey = navItems.find((item) => item.key === location.pathname)?.key || '/';

  const menuItems: MenuProps['items'] = navItems.map((item) => ({
    key: item.key,
    icon: item.icon,
    label: item.label,
  }));

  const handleMenuClick: MenuProps['onClick'] = (info) => {
    navigate(info.key);
    if (onItemClick) {
      onItemClick();
    }
  };

  return (
    <nav
      style={{
        backgroundColor: mode === 'horizontal' ? '#173B5B' : 'transparent',
      }}
    >
      <div
        style={{
          maxWidth: mode === 'horizontal' ? 1200 : '100%',
          margin: mode === 'horizontal' ? '0 auto' : undefined,
          padding: mode === 'horizontal' ? '0 16px' : undefined,
        }}
      >
        <Menu
          mode={mode}
          selectedKeys={[selectedKey]}
          items={menuItems}
          onClick={handleMenuClick}
          theme={mode === 'horizontal' ? 'dark' : 'light'}
          style={{
            backgroundColor: mode === 'horizontal' ? '#173B5B' : 'transparent',
            borderBottom: 'none',
            fontSize: '14px',
            fontWeight: 500,
          }}
        />
      </div>
    </nav>
  );
};
