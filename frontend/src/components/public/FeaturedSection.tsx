import React from 'react';
import { Card, Button } from 'antd';
import { Link } from 'react-router-dom';
import { Award, BookOpen, Users, Compass, ChevronRight } from 'lucide-react';

export const FeaturedSection: React.FC = () => {
  const highlights = [
    {
      icon: <Award size={28} color="#0B57D0" />,
      title: 'Truyền thống vẻ vang',
      desc: 'Tự hào ngôi trường mang tên anh hùng Phan Văn Hớn, bề dày thành tích dạy tốt - học tốt trên vùng đất 18 Thôn Vườn Trầu.',
      link: '/gioi-thieu',
      linkText: 'Tìm hiểu lịch sử',
    },
    {
      icon: <Compass size={28} color="#0E9F6E" />,
      title: 'Không gian Văn hóa HCM',
      desc: 'Triển lãm tư liệu và không gian giáo dục truyền thống cách mạng, bồi dưỡng lý tưởng sống cao đẹp cho học sinh.',
      link: '/tin-tuc',
      linkText: 'Xem chuyên đề',
    },
    {
      icon: <Users size={28} color="#73CBE8" />,
      title: 'Đội ngũ Sư phạm',
      desc: '100% cán bộ, giáo viên đạt chuẩn và trên chuẩn, tâm huyết với nghề, đi đầu trong đổi mới phương pháp giảng dạy.',
      link: '/gioi-thieu',
      linkText: 'Cơ cấu tổ chức',
    },
    {
      icon: <BookOpen size={28} color="#F59E0B" />,
      title: 'Dịch vụ công Một cửa',
      desc: 'Hỗ trợ phụ huynh và học sinh nộp hồ sơ xin chuyển trường, cấp bản sao học bạ trực tuyến minh bạch, nhanh chóng.',
      link: '/dich-vu-cong',
      linkText: 'Nộp hồ sơ ngay',
    },
  ];

  return (
    <section style={{ marginBottom: 40 }}>
      <div style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: '22px', fontWeight: 700, margin: 0, color: '#173B5B' }}>
          Giá trị Cốt lõi & Điểm nhấn Giáo dục
        </h2>
        <span style={{ fontSize: '13px', color: '#64748B' }}>
          Xây dựng môi trường giáo dục an toàn, thân thiện, chất lượng cao
        </span>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 250px), 1fr))',
          gap: 20,
        }}
      >
        {highlights.map((item, idx) => (
          <Card
            key={idx}
            style={{
              borderRadius: 6,
              border: '1px solid #D9E1EA',
              backgroundColor: '#FFFFFF',
              boxShadow: '0 2px 4px rgba(0,0,0,0.02)',
            }}
            styles={{ body: { padding: 24, display: 'flex', flexDirection: 'column', height: '100%' } }}
          >
            <div style={{ marginBottom: 16 }}>{item.icon}</div>
            <h3 style={{ fontSize: '16px', fontWeight: 700, color: '#173B5B', marginBottom: 8 }}>
              {item.title}
            </h3>
            <p style={{ fontSize: '13px', color: '#475569', lineHeight: 1.6, flex: 1, margin: '0 0 16px 0' }}>
              {item.desc}
            </p>
            <Link to={item.link}>
              <Button
                type="link"
                style={{ padding: 0, fontWeight: 600, display: 'inline-flex', alignItems: 'center' }}
              >
                {item.linkText} <ChevronRight size={14} />
              </Button>
            </Link>
          </Card>
        ))}
      </div>
    </section>
  );
};
