import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Drawer } from 'antd';
import { FloatingChatbotWidget } from '../../features/tro-ly-ai/FloatingChatbotWidget';
import { TopBar } from './TopBar';
import { MainHeader } from './MainHeader';
import { MainNav } from './MainNav';
import { AppFooter } from './AppFooter';
import { PublicTools } from '../public/PublicTools';

export const AppShell: React.FC = () => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        minHeight: '100vh',
        backgroundColor: '#F3F5F8',
      }}
    >
      {/* 1. Top bar with contact info */}
      <TopBar />

      {/* 2. Main branded header */}
      <MainHeader onToggleMobileMenu={() => setMobileMenuOpen(true)} />

      {/* 3. Horizontal navigation bar */}
      <div className="desktop-nav-container">
        <MainNav mode="horizontal" />
      </div>

      {/* Mobile Drawer Navigation */}
      <Drawer
        title="Danh mục chuyển trang"
        placement="left"
        width={300}
        onClose={() => setMobileMenuOpen(false)}
        open={mobileMenuOpen}
        styles={{ body: { padding: 0 } }}
      >
        <MainNav mode="vertical" onItemClick={() => setMobileMenuOpen(false)} />
      </Drawer>

      {/* 4. Page content view */}
      <PublicTools />
      <main
        style={{
          flex: 1,
          maxWidth: 1200,
          width: '100%',
          margin: '0 auto',
          padding: '24px 16px',
        }}
      >
        <Outlet />
      </main>

      {/* 5. School Footer */}
      <AppFooter />
      <FloatingChatbotWidget publicView />

      <style>{`
        @media (max-width: 768px) {
          .desktop-nav-container {
            display: none !important;
          }
          .mobile-menu-btn {
            display: inline-flex !important;
          }
          .header-badge-desktop, .header-hotline-desktop {
            display: none !important;
          }
        }
      `}</style>
    </div>
  );
};
