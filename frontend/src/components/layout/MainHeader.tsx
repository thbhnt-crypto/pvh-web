import React from 'react';
import { Button } from 'antd';
import { Menu as MenuIcon, PhoneCall, ShieldCheck } from 'lucide-react';
import { SchoolLogo } from '../common/SchoolLogo';

interface MainHeaderProps {
  onToggleMobileMenu?: () => void;
}

export const MainHeader: React.FC<MainHeaderProps> = ({ onToggleMobileMenu }) => {
  return (
    <header
      style={{
        backgroundColor: '#FFFFFF',
        borderBottom: '1px solid #E8EEF5',
        padding: '14px 0',
      }}
    >
      <div
        style={{
          maxWidth: 1200,
          margin: '0 auto',
          padding: '0 16px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 16,
        }}
      >
        <SchoolLogo size="medium" />

        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div
            className="header-badge-desktop"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              backgroundColor: '#F3F5F8',
              padding: '8px 14px',
              border: '1px solid #D9E1EA',
              borderRadius: 4,
            }}
          >
            <ShieldCheck size={20} color="#0B57D0" />
            <div>
              <div style={{ fontSize: '11px', color: '#64748B', fontWeight: 600, textTransform: 'uppercase' }}>
                Cổng thông tin điện tử
              </div>
              <div style={{ fontSize: '13px', color: '#173B5B', fontWeight: 700 }}>
                Cổng thông tin trường học
              </div>
            </div>
          </div>

          <div
            className="header-hotline-desktop"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              backgroundColor: '#E8EEF5',
              padding: '8px 14px',
              border: '1px solid #D9E1EA',
              borderRadius: 4,
            }}
          >
            <PhoneCall size={18} color="#173B5B" />
            <div>
              <div style={{ fontSize: '11px', color: '#64748B', fontWeight: 600 }}>Đường dây nóng</div>
              <div style={{ fontSize: '13px', color: '#0B57D0', fontWeight: 700 }}>(028) 3712 5555</div>
            </div>
          </div>

          <Button
            className="mobile-menu-btn"
            type="text"
            icon={<MenuIcon size={24} />}
            onClick={onToggleMobileMenu}
            aria-label="Mở menu di động"
            style={{ display: 'none' }}
          />
        </div>
      </div>
    </header>
  );
};
