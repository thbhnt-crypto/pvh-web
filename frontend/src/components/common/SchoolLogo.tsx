import React from 'react';
import { Link } from 'react-router-dom';

interface SchoolLogoProps {
  size?: 'small' | 'medium' | 'large';
  showSubtitle?: boolean;
}

export const SchoolLogo: React.FC<SchoolLogoProps> = ({ size = 'medium', showSubtitle = true }) => {
  const logoDimensions = {
    small: 42,
    medium: 56,
    large: 72,
  }[size];

  const titleSizes = {
    small: '14px',
    medium: '18px',
    large: '22px',
  }[size];

  return (
    <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: 14, textDecoration: 'none' }}>
      <img
        src="/logo.png"
        alt="Logo THPT Phan Văn Hớn"
        width={logoDimensions}
        height={logoDimensions}
        style={{ objectFit: 'contain', display: 'block', flexShrink: 0, borderRadius: '50%' }}
        onError={(e) => {
          // Fallback if image fails to load
          (e.currentTarget as HTMLElement).style.display = 'none';
        }}
      />
      <div>
        <div
          style={{
            color: '#173B5B',
            fontWeight: 700,
            fontSize: titleSizes,
            lineHeight: 1.25,
            textTransform: 'uppercase',
            letterSpacing: '0.02em',
          }}
        >
          THPT Phan Văn Hớn
        </div>
        {showSubtitle && (
          <div
            style={{
              color: '#0B57D0',
              fontSize: '12px',
              fontWeight: 600,
              letterSpacing: '0.03em',
              textTransform: 'uppercase',
              marginTop: 2,
            }}
          >
            Sở GD&ĐT TP. Hồ Chí Minh
          </div>
        )}
      </div>
    </Link>
  );
};
