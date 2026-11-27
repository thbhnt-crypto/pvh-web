import React from 'react';
import { Breadcrumb } from 'antd';
import { Link } from 'react-router-dom';
import { Home } from 'lucide-react';
import { PublicProceduresForm } from '../components/public/PublicProceduresForm';

export const ProceduresPage: React.FC = () => {
  return (
    <div>
      <Breadcrumb
        style={{ marginBottom: 20 }}
        items={[
          { title: <Link to="/"><Home size={14} style={{ display: 'inline', marginRight: 4 }} />Trang chủ</Link> },
          { title: 'Dịch vụ công một cửa trực tuyến' },
        ]}
      />

      <PublicProceduresForm />
    </div>
  );
};
