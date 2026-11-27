import React from 'react';
import { Result, Button } from 'antd';
import { Link } from 'react-router-dom';
import { Home } from 'lucide-react';

export const NotFoundPage: React.FC = () => {
  return (
    <div style={{ padding: '60px 16px', textAlign: 'center' }}>
      <Result
        status="404"
        title="404"
        subTitle="Xin lỗi, trang bạn đang tìm kiếm không tồn tại hoặc đã được chuyển sang địa chỉ khác."
        extra={
          <Link to="/">
            <Button
              type="primary"
              size="large"
              icon={<Home size={16} />}
              style={{ backgroundColor: '#173B5B', borderColor: '#173B5B' }}
            >
              Trở về Trang chủ
            </Button>
          </Link>
        }
      />
    </div>
  );
};
