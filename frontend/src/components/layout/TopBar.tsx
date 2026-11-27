import React from 'react';
import { Phone, Mail, Clock, MapPin } from 'lucide-react';
import { SCHOOL_INFO } from '../../data/demoData';

export const TopBar: React.FC = () => {
  return (
    <div
      style={{
        backgroundColor: '#173B5B',
        color: '#E8EEF5',
        fontSize: '13px',
        padding: '6px 0',
        borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
      }}
    >
      <div
        style={{
          maxWidth: 1200,
          margin: '0 auto',
          padding: '0 16px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
          <span className="topbar-hide-mobile" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <MapPin size={14} color="#73CBE8" />
            <span>Huyện Hóc Môn, TP. Hồ Chí Minh</span>
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Phone size={14} color="#73CBE8" />
            <a href={`tel:${SCHOOL_INFO.phone}`} style={{ color: '#E8EEF5' }}>
              {SCHOOL_INFO.phone}
            </a>
          </span>
          <span className="topbar-hide-mobile" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Mail size={14} color="#73CBE8" />
            <a href={`mailto:${SCHOOL_INFO.email}`} style={{ color: '#E8EEF5' }}>
              {SCHOOL_INFO.email}
            </a>
          </span>
        </div>

        <div className="topbar-hide-mobile" style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#A0AEC0' }}>
            <Clock size={14} color="#73CBE8" />
            <span>Giờ làm việc: 07:00 - 17:00</span>
          </span>
        </div>
      </div>
    </div>
  );
};
