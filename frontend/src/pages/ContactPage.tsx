import React from 'react';
import { Alert, Card, Breadcrumb, Tag } from 'antd';
import { Link } from 'react-router-dom';
import { Home, MapPin, Phone, Mail, Clock, Calendar } from 'lucide-react';
import { SCHOOL_INFO } from '../data/demoData';

export const ContactPage: React.FC = () => {
  return (
    <div>
      <Breadcrumb
        style={{ marginBottom: 20 }}
        items={[
          { title: <Link to="/"><Home size={14} style={{ display: 'inline', marginRight: 4 }} />Trang chủ</Link> },
          { title: 'Liên hệ & Tiếp công dân' },
        ]}
      />

      <Alert type="info" showIcon style={{ marginBottom: 20 }} message="Thông tin liên hệ và lịch tiếp dân bên dưới là dữ liệu minh họa cho đồ án, cần nhà trường xác nhận trước khi sử dụng thực tế." />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: 24 }}>
        <Card
          title={
            <span style={{ fontSize: '18px', fontWeight: 700, color: '#173B5B' }}>
              Thông tin liên hệ Nhà trường
            </span>
          }
          style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}
          styles={{ body: { padding: 24 } }}
        >
          <div style={{ fontSize: '14px', lineHeight: 2, color: '#334155' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 12 }}>
              <MapPin size={18} color="#0B57D0" style={{ marginTop: 4, flexShrink: 0 }} />
              <div>
                <strong>Địa chỉ:</strong>
                <div>{SCHOOL_INFO.address}</div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
              <Phone size={18} color="#0B57D0" style={{ flexShrink: 0 }} />
              <div>
                <strong>Điện thoại:</strong> {SCHOOL_INFO.phone}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
              <Mail size={18} color="#0B57D0" style={{ flexShrink: 0 }} />
              <div>
                <strong>Hòm thư điện tử:</strong> {SCHOOL_INFO.email}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
              <Clock size={18} color="#0B57D0" style={{ flexShrink: 0 }} />
              <div>
                <strong>Thời gian làm việc hành chính:</strong>
                <div>{SCHOOL_INFO.workingHours}</div>
              </div>
            </div>
          </div>
        </Card>

        <Card
          title={
            <span style={{ fontSize: '18px', fontWeight: 700, color: '#173B5B' }}>
              Lịch Tiếp Công Dân của Ban Giám Hiệu
            </span>
          }
          extra={<Tag color="blue">ĐỊNH KỲ HÀNG TUẦN</Tag>}
          style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}
          styles={{ body: { padding: 24 } }}
        >
          <div style={{ fontSize: '14px', lineHeight: 1.8, color: '#334155' }}>
            <p>
              Thực hiện Luật Tiếp công dân, Ban Giám Hiệu Trường THPT Phan Văn Hớn duy trì lịch tiếp phụ huynh,
              học sinh và công dân định kỳ:
            </p>

            <div style={{ padding: 16, backgroundColor: '#F8FAFC', borderRadius: 6, border: '1px solid #E2E8F0', margin: '16px 0' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: '#173B5B', marginBottom: 6 }}>
                <Calendar size={18} color="#0E9F6E" />
                Thời gian tiếp dân:
              </div>
              <div>{SCHOOL_INFO.receptionSchedule}</div>
            </div>

            <p style={{ fontSize: '13px', color: '#64748B' }}>
              * Lưu ý: Công dân khi đến liên hệ công tác hoặc phản ánh ý kiến vui lòng xuất trình giấy tờ tùy thân
              (CCCD) tại phòng thường trực bảo vệ cổng trường để được hướng dẫn vào phòng tiếp dân.
            </p>
          </div>
        </Card>
      </div>
      <Card style={{ marginTop: 24 }} title="Hộp thư liên hệ & Góp ý"><p>Bạn có thể gửi phản ánh kèm tài liệu và theo dõi phản hồi bằng mã biên nhận bí mật.</p><Link to="/dich-vu-cong">Mở biểu mẫu — chọn “Liên hệ / Phản ánh / Góp ý”</Link></Card>
    </div>
  );
};
