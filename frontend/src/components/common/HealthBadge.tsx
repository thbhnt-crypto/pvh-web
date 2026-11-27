import React, { useEffect, useState } from 'react';
import { Tag } from 'antd';
import { getActuatorHealth } from '../../api/health';
import type { HealthResponse } from '../../types/api';

export const HealthBadge: React.FC = () => {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    getActuatorHealth()
      .then((res) => {
        if (mounted) {
          setHealth(res);
          setLoading(false);
        }
      })
      .catch(() => {
        if (mounted) {
          setHealth({ status: 'DOWN' });
          setLoading(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, []);

  if (loading) {
    return <Tag color="default">Hạ tầng: Đang kiểm tra...</Tag>;
  }

  const isUp = health?.status === 'UP';

  return (
    <Tag color={isUp ? 'success' : 'warning'} style={{ cursor: 'default' }}>
      Backend Java: {isUp ? 'Đang hoạt động' : 'Chưa kết nối'}
    </Tag>
  );
};
