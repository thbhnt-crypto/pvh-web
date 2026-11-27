import React from 'react';
import { Breadcrumb } from 'antd';
import { Link } from 'react-router-dom';
import { Home } from 'lucide-react';
import { NewsSection } from '../components/public/NewsSection';

export const NewsPage: React.FC = () => {
  return (
    <div>
      <Breadcrumb
        style={{ marginBottom: 20 }}
        items={[
          { title: <Link to="/"><Home size={14} style={{ display: 'inline', marginRight: 4 }} />Trang chủ</Link> },
          { title: 'Tin tức & Thông báo' },
        ]}
      />

      <NewsSection />
    </div>
  );
};
