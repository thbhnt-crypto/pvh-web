import React from 'react';
import { Button } from 'antd';
import { Link } from 'react-router-dom';
import { FileText, GraduationCap, ChevronRight } from 'lucide-react';

export const HeroSection: React.FC = () => {
  return (
    <div
      className="hero-banner"
      style={{
        position: 'relative',
        borderRadius: 8,
        overflow: 'hidden',
        marginBottom: 32,
        backgroundImage: 'linear-gradient(rgba(23, 59, 91, 0.85), rgba(23, 59, 91, 0.92)), url(/images/truong-toan-canh.jpg)',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        color: '#FFFFFF',
        padding: '56px 36px',
        boxShadow: '0 4px 12px rgba(23, 59, 91, 0.08)',
      }}
    >
      <div style={{ maxWidth: 800 }}>
        <div
          style={{
            display: 'inline-block',
            backgroundColor: 'rgba(115, 203, 232, 0.2)',
            color: '#73CBE8',
            padding: '4px 12px',
            borderRadius: 4,
            fontSize: '12px',
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            marginBottom: 16,
            border: '1px solid rgba(115, 203, 232, 0.4)',
          }}
        >
          Trường Chuẩn Quốc Gia — Huyện Hóc Môn
        </div>

        <h1
          style={{
            color: '#FFFFFF',
            fontSize: '32px',
            fontWeight: 800,
            lineHeight: 1.25,
            marginBottom: 16,
            letterSpacing: '-0.01em',
          }}
        >
          Chào mừng đến với Cổng thông tin điện tử Trường THPT Phan Văn Hớn
        </h1>

        <p
          style={{
            fontSize: '16px',
            lineHeight: 1.6,
            color: '#E8EEF5',
            marginBottom: 28,
            maxWidth: 680,
          }}
        >
          Nơi chắp cánh ước mơ, bồi đắp tri thức, rèn luyện nhân cách và kiến tạo tương lai.
          Tiên phong trong chuyển đổi số giáo dục và ứng dụng công nghệ hiện đại phục vụ nhà trường và cộng đồng.
        </p>

        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
          <Link to="/dich-vu-cong">
            <Button
              type="primary"
              size="large"
              icon={<FileText size={18} />}
              style={{
                backgroundColor: '#73CBE8',
                borderColor: '#73CBE8',
                color: '#173B5B',
                fontWeight: 700,
              }}
            >
              Nộp hồ sơ trực tuyến
            </Button>
          </Link>

          <Link to="/tuyen-sinh">
            <Button
              size="large"
              ghost
              icon={<GraduationCap size={18} />}
              style={{
                color: '#FFFFFF',
                borderColor: '#FFFFFF',
                fontWeight: 600,
              }}
            >
              Thông tin tuyển sinh 10
            </Button>
          </Link>

          <Link to="/tin-tuc">
            <Button
              size="large"
              type="link"
              style={{ color: '#E8EEF5', display: 'inline-flex', alignItems: 'center' }}
            >
              Xem tin tức mới <ChevronRight size={16} />
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
};
