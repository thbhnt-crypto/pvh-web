import React from 'react';
import { HeroSection } from '../components/public/HeroSection';
import { NewsSection } from '../components/public/NewsSection';
import { FeaturedSection } from '../components/public/FeaturedSection';
import { Alert } from 'antd';
import { Bell } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { publicApi } from '../api/public';
import { PublicGallery } from '../components/public/PublicGallery';

export const HomePage: React.FC = () => {
  const announcements = useQuery({ queryKey: ['public-announcements'], queryFn: publicApi.getAnnouncements });
  const urgentAnnouncement = announcements.data?.find(a => a.urgency !== 'NORMAL');

  return (
    <div>
      {urgentAnnouncement && (
        <Alert
          banner
          showIcon
          icon={<Bell size={18} color="#E02424" />}
          message={
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '14px' }}>
              <span style={{ fontWeight: 700, color: '#E02424' }}>[THÔNG BÁO KHẨN]:</span>
              <span>{urgentAnnouncement.title}</span>
            </div>
          }
          style={{
            marginBottom: 24,
            borderRadius: 6,
            border: '1px solid #FECACA',
            backgroundColor: '#FEF2F2',
          }}
        />
      )}

      {/* Hero section */}
      <HeroSection />

      {/* Featured highlights */}
      <FeaturedSection />

      {/* News and activities */}
      <NewsSection />
      <NewsSection channel="DEPARTMENT_FEED" title="Thông tin từ Sở GD&ĐT — nguồn do nhà trường cập nhật" />
      <NewsSection channel="CULTURE" title="Không gian văn hóa Hồ Chí Minh & Truyền thống" />
      <PublicGallery />
    </div>
  );
};
