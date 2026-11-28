import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Button, Drawer } from 'antd';
const AiChat = React.lazy(() => import('../../pages/portal/AiPage').then(m => ({ default: m.AiChat })));
import { TopBar } from './TopBar';
import { MainHeader } from './MainHeader';
import { MainNav } from './MainNav';
import { AppFooter } from './AppFooter';
import { PublicTools } from '../public/PublicTools';

export const AppShell: React.FC = () => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);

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
      <Button type="primary" style={{ position: 'fixed', right: 20, bottom: 20, zIndex: 100 }} onClick={() => setChatOpen(true)}>Hỏi trợ lý nhà trường</Button>
      <Drawer title="Trợ lý AI" open={chatOpen} onClose={() => setChatOpen(false)} width="min(520px, 100vw)">{chatOpen && <React.Suspense fallback={<p role="status">Đang tải trợ lý…</p>}><AiChat publicView /></React.Suspense>}</Drawer>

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
