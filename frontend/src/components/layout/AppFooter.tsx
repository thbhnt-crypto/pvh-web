import React from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Phone, Mail, Globe, ExternalLink } from 'lucide-react';
import { SCHOOL_INFO } from '../../data/demoData';
import { HealthBadge } from '../common/HealthBadge';
import { SiteStatistics } from '../public/SiteStatistics';

export const AppFooter: React.FC = () => {
  return (
    <footer
      style={{
        backgroundColor: '#173B5B',
        color: '#E8EEF5',
        marginTop: 'auto',
        borderTop: '3px solid #73CBE8',
      }}
    >
      <div
        style={{
          maxWidth: 1200,
          margin: '0 auto',
          padding: '48px 16px 24px 16px',
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
            gap: 32,
            marginBottom: 36,
          }}
        >
          {/* Col 1: School Identity */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
              <img
                src="/logo.png"
                alt="Logo THPT Phan Văn Hớn"
                width={48}
                height={48}
                style={{ objectFit: 'contain', borderRadius: '50%' }}
              />
              <div>
                <h3 style={{ color: '#FFFFFF', margin: 0, fontSize: '16px', fontWeight: 700 }}>
                  {SCHOOL_INFO.name}
                </h3>
                <div style={{ color: '#73CBE8', fontSize: '12px', fontWeight: 600 }}>
                  {SCHOOL_INFO.subTitle}
                </div>
              </div>
            </div>
            <p style={{ color: '#CBD5E1', fontSize: '13px', lineHeight: 1.6, margin: '0 0 16px 0' }}>
              Ngôi trường vinh dự mang tên người anh hùng lãnh đạo cuộc khởi nghĩa 18 Thôn Vườn Trầu.
              Đoàn kết - Kỷ cương - Đổi mới sáng tạo - Nâng cao chất lượng giáo dục toàn diện.
            </p>
            <div style={{ marginTop: 12 }}>
              <HealthBadge />
              <SiteStatistics />
            </div>
          </div>

          {/* Col 2: Contact Details */}
          <div>
            <h4
              style={{
                color: '#FFFFFF',
                fontSize: '15px',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
                marginBottom: 16,
                borderBottom: '2px solid #73CBE8',
                paddingBottom: 6,
                display: 'inline-block',
              }}
            >
              Thông tin liên hệ
            </h4>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, fontSize: '13px', lineHeight: 2 }}>
              <li style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                <MapPin size={16} color="#73CBE8" style={{ marginTop: 4, flexShrink: 0 }} />
                <span>{SCHOOL_INFO.address}</span>
              </li>
              <li style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Phone size={16} color="#73CBE8" style={{ flexShrink: 0 }} />
                <span>Điện thoại: {SCHOOL_INFO.phone}</span>
              </li>
              <li style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Mail size={16} color="#73CBE8" style={{ flexShrink: 0 }} />
                <span>Email: {SCHOOL_INFO.email}</span>
              </li>
              <li style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Globe size={16} color="#73CBE8" style={{ flexShrink: 0 }} />
                <span>Website: {SCHOOL_INFO.website}</span>
              </li>
            </ul>
          </div>

          {/* Col 3: Useful Links */}
          <div>
            <h4
              style={{
                color: '#FFFFFF',
                fontSize: '15px',
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.04em',
                marginBottom: 16,
                borderBottom: '2px solid #73CBE8',
                paddingBottom: 6,
                display: 'inline-block',
              }}
            >
              Liên kết hữu ích
            </h4>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, fontSize: '13px', lineHeight: 2.2 }}>
              <li>
                <a
                  href="https://hcm.edu.vn"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: '#E8EEF5', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <ExternalLink size={14} color="#73CBE8" />
                  Sở Giáo dục và Đào tạo TP. Hồ Chí Minh
                </a>
              </li>
              <li>
                <a
                  href="https://moet.gov.vn"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: '#E8EEF5', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <ExternalLink size={14} color="#73CBE8" />
                  Bộ Giáo dục và Đào tạo
                </a>
              </li>
              <li>
                <a
                  href="https://ts10.hcm.edu.vn"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: '#E8EEF5', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <ExternalLink size={14} color="#73CBE8" />
                  Cổng Tuyển sinh Lớp 10 TP.HCM
                </a>
              </li>
              <li>
                <Link to="/dich-vu-cong" style={{ color: '#73CBE8' }}>
                  → Tiếp nhận Thủ tục Hành chính Trực tuyến
                </Link>
              </li>
              <li>
                <a
                  href="/nghiem-thu/gallery.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: '#93C5FD', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  <ExternalLink size={14} color="#73CBE8" />
                  Xem trực tiếp nghiệm thu video &amp; hình ảnh dự án
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom bar */}
        <div
          style={{
            borderTop: '1px solid rgba(255, 255, 255, 0.1)',
            paddingTop: 18,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
            fontSize: '12px',
            color: '#A0AEC0',
          }}
        >
          <div>
            © 2026 {SCHOOL_INFO.name}. Tất cả quyền được bảo lưu.
          </div>
          <div>
            Hệ thống Quản lý Giáo dục số tích hợp AI & Nested Learning (M01 Foundation)
          </div>
        </div>
      </div>
    </footer>
  );
};
