import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button, Space, Tabs, Typography } from 'antd';
import { BookOpen } from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { libraryPath } from '../features/thu-vien/constants';
import { LibrarianBooksPanel } from '../features/thu-vien/portal/LibrarianBooksPanel';
import { LibrarianCardsPanel } from '../features/thu-vien/portal/LibrarianCardsPanel';
import { LibrarianCirculationPanel } from '../features/thu-vien/portal/LibrarianCirculationPanel';
import { PortalMyLibraryPanel } from '../features/thu-vien/portal/PortalMyLibraryPanel';

export function LibraryPage() {
  const { hasAnyRole, hasRole } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const isLibrarianOrBgh = hasAnyRole([
    'thu_thu',
    'principal',
    'hieu_truong',
    'pho_hieu_truong',
  ]);
  const isGiaoVu = hasRole('giao_vu');

  const defaultTab = isLibrarianOrBgh ? 'desk' : 'mine';
  const [localTab, setLocalTab] = useState<string>(searchParams.get('tab') || defaultTab);
  const activeTab = searchParams.get('tab') || localTab;

  const handleTabChange = (nextKey: string) => {
    setLocalTab(nextKey);
    const next = new URLSearchParams(searchParams);
    next.set('tab', nextKey);
    setSearchParams(next, { replace: true });
  };

  return (
    <Space
      className="pvh-library-portal"
      direction="vertical"
      style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'hidden' }}
      size="large"
    >
      <style>{`
        @media (max-width: 767.98px) {
          .pvh-library-portal .ant-input,
          .pvh-library-portal .ant-select-selector,
          .pvh-library-portal .ant-btn:not(.ant-btn-sm) {
            min-height: 40px;
          }
          .pvh-library-portal .ant-btn-sm {
            min-height: 32px;
            padding-inline: 10px;
          }
        }
      `}</style>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <Typography.Title level={2} style={{ margin: 0, color: '#173B5B' }}>
            Thư viện Nhà trường &amp; Quản lý Mượn trả
          </Typography.Title>
          <Typography.Text type="secondary">
            {isLibrarianOrBgh
              ? 'Quầy mượn trả mã vạch, quản lý đầu sách & bản sách vật lý, cấp/khóa/cấp lại thẻ bạn đọc và theo dõi quá hạn.'
              : 'Tra cứu sách giấy, theo dõi thẻ thư viện cá nhân, hạn trả sách và tiến độ đọc sách điện tử.'}
          </Typography.Text>
        </div>

        <Link to={libraryPath('/')}>
          <Button type="primary" ghost icon={<BookOpen size={16} />}>
            Cổng Thư viện số &amp; SGK 10–12
          </Button>
        </Link>
      </div>

      <Tabs
        activeKey={activeTab}
        onChange={handleTabChange}
        destroyOnHidden
        items={[
          ...(isLibrarianOrBgh
            ? [
                {
                  key: 'desk',
                  label: 'Quầy Mượn / Trả & Quá hạn',
                  children: <LibrarianCirculationPanel />,
                },
                {
                  key: 'books',
                  label: 'Quản lý Đầu sách & Bản sách',
                  children: <LibrarianBooksPanel />,
                },
                {
                  key: 'cards',
                  label: 'Quản lý Thẻ & Lịch sử bạn đọc',
                  children: <LibrarianCardsPanel />,
                },
              ]
            : []),
          ...(isGiaoVu && !isLibrarianOrBgh
            ? [
                {
                  key: 'cards',
                  label: 'Tra cứu Thẻ & Lịch sử HS',
                  children: <LibrarianCardsPanel readOnly />,
                },
              ]
            : []),
          {
            key: 'mine',
            label: 'Thẻ & Sách của tôi',
            children: <PortalMyLibraryPanel />,
          },
        ]}
      />
    </Space>
  );
}
