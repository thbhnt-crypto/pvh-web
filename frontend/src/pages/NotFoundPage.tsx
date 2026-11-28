import React from 'react';
import { UnifiedAccessResult } from '../components/common/UnifiedErrorState';

export const NotFoundPage: React.FC = () => {
  return (
    <UnifiedAccessResult
      status="404"
      title="404 — Không tìm thấy trang yêu cầu"
      subTitle="Xin lỗi, đường dẫn bạn truy cập không tồn tại hoặc đã được chuyển sang địa chỉ mới."
      homePath="/"
      homeLabel="Về Trang chủ"
    />
  );
};
