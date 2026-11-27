import React from 'react';
import { Card, Breadcrumb, Button, Tag, Alert } from 'antd';
import { Link } from 'react-router-dom';
import { Home, ExternalLink } from 'lucide-react';
import { SCHOOL_INFO } from '../data/demoData';

export const AdmissionsPage: React.FC = () => {
  return (
    <div>
      <Breadcrumb
        style={{ marginBottom: 20 }}
        items={[
          { title: <Link to="/"><Home size={14} style={{ display: 'inline', marginRight: 4 }} />Trang chủ</Link> },
          { title: 'Tuyển sinh vào lớp 10' },
        ]}
      />

      <Card
        style={{ borderRadius: 8, border: '1px solid #D9E1EA', marginBottom: 24 }}
        styles={{ body: { padding: 32 } }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16, marginBottom: 20 }}>
          <div>
            <Tag color="#E02424" style={{ marginBottom: 8, fontWeight: 600 }}>NĂM HỌC 2026 - 2027</Tag>
            <h1 style={{ fontSize: '24px', fontWeight: 800, color: '#173B5B', margin: 0 }}>
              Thông tin Tuyển sinh vào Lớp 10 THPT Công lập
            </h1>
          </div>

          <a href="https://ts10.hcm.edu.vn" target="_blank" rel="noopener noreferrer">
            <Button
              type="primary"
              size="large"
              icon={<ExternalLink size={16} />}
              style={{ backgroundColor: '#0B57D0', borderColor: '#0B57D0', fontWeight: 600 }}
            >
              Cổng tuyển sinh lớp 10
            </Button>
          </a>
        </div>

        <Alert
          type="info"
          showIcon
          message="Hướng dẫn đăng ký nguyện vọng trực tuyến"
          description="Học sinh lớp 9 các trường THCS trên địa bàn đăng ký nguyện vọng trực tiếp qua phần mềm tuyển sinh trực tuyến của Sở GD&ĐT TP.HCM theo hướng dẫn của trường THCS đang học."
          style={{ marginBottom: 24 }}
        />

        <div style={{ fontSize: '15px', lineHeight: 1.8, color: '#334155' }}>
          <h2 style={{ fontSize: '18px', fontWeight: 700, color: '#173B5B', marginBottom: 12 }}>
            1. Chỉ tiêu & Phương thức tuyển sinh
          </h2>
          <ul>
            <li><strong>Chỉ tiêu dự kiến:</strong> 15 lớp 10 (khoảng 675 học sinh).</li>
            <li><strong>Môn thi tuyển sinh:</strong> Toán, Ngữ Văn, Ngoại ngữ (Tiếng Anh).</li>
            <li><strong>Địa bàn tuyển sinh:</strong> Học sinh tốt nghiệp THCS tại TP. Hồ Chí Minh trong độ tuổi quy định.</li>
          </ul>

          <h2 style={{ fontSize: '18px', fontWeight: 700, color: '#173B5B', marginTop: 28, marginBottom: 12 }}>
            2. Các tổ hợp môn học lựa chọn theo Chương trình GDPT 2018
          </h2>
          <p>
            Nhà trường xây dựng đa dạng các tổ hợp môn học định hướng nghề nghiệp nhằm đáp ứng tốt nhất nguyện vọng
            của học sinh:
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: 16, margin: '16px 0' }}>
            <div style={{ padding: 16, backgroundColor: '#F8FAFC', borderRadius: 6, border: '1px solid #E2E8F0' }}>
              <strong style={{ color: '#0B57D0' }}>Tổ hợp Định hướng KHTN & Công nghệ:</strong>
              <div style={{ fontSize: '13px', marginTop: 6, color: '#475569' }}>
                Vật lý, Hóa học, Sinh học, Tin học. Phù hợp các ngành Kỹ thuật, Y Dược, Công nghệ Thông tin.
              </div>
            </div>
            <div style={{ padding: 16, backgroundColor: '#F8FAFC', borderRadius: 6, border: '1px solid #E2E8F0' }}>
              <strong style={{ color: '#0E9F6E' }}>Tổ hợp Định hướng Kinh tế & Xã hội:</strong>
              <div style={{ fontSize: '13px', marginTop: 6, color: '#475569' }}>
                Lịch sử, Địa lý, Kinh tế & Pháp luật, Tin học. Phù hợp các ngành Luật, Kinh tế, Báo chí, Ngôn ngữ.
              </div>
            </div>
          </div>

          <h2 style={{ fontSize: '18px', fontWeight: 700, color: '#173B5B', marginTop: 28, marginBottom: 12 }}>
            3. Tư vấn & Hỗ trợ tuyển sinh
          </h2>
          <p>
            Quý phụ huynh và học sinh cần tư vấn trực tiếp có thể liên hệ Ban Tuyển sinh qua đường dây nóng
            <strong> {SCHOOL_INFO.phone}</strong> hoặc gửi câu hỏi trực tuyến qua trang Liên hệ.
          </p>
        </div>
      </Card>
    </div>
  );
};
