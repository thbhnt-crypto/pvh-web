import React from 'react';
import { Card, Breadcrumb, Empty } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Home, Award, Shield } from 'lucide-react';
import { SCHOOL_INFO } from '../data/demoData';
import { leadershipApi } from '../api/leadership';
import { AsyncStateView } from '../components/common/AsyncStateView';

export const AboutPage: React.FC = () => {
  const leaders=useQuery({ queryKey:['public','leadership'],queryFn:leadershipApi.published,staleTime:0 });
  return (
    <div>
      <Breadcrumb
        style={{ marginBottom: 20 }}
        items={[
          { title: <Link to="/"><Home size={14} style={{ display: 'inline', marginRight: 4 }} />Trang chủ</Link> },
          { title: 'Giới thiệu nhà trường' },
        ]}
      />

      <Card
        style={{ borderRadius: 8, border: '1px solid #D9E1EA', marginBottom: 24 }}
        styles={{ body: { padding: 32 } }}
      >
        <h1 style={{ fontSize: '26px', fontWeight: 800, color: '#173B5B', marginBottom: 16 }}>
          Giới thiệu Trường THPT Phan Văn Hớn
        </h1>
        <p style={{ color:'#64748B',fontSize:13 }}>Nội dung giới thiệu minh họa của bản DEMO; số liệu và cơ cấu tổ chức cần nhà trường xác nhận trước khi công bố chính thức.</p>

        <div style={{ fontSize: '15px', lineHeight: 1.8, color: '#334155' }}>
          <p>
            Trường THPT Phan Văn Hớn tọa lạc tại địa bàn Huyện Hóc Môn, Thành phố Hồ Chí Minh,
            vinh dự được mang tên người anh hùng nông dân lãnh đạo cuộc Khởi nghĩa 18 Thôn Vườn Trầu
            vẻ vang trong lịch sử đấu tranh chống thực dân Pháp.
          </p>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))',
              gap: 20,
              margin: '28px 0',
            }}
          >
            <div style={{ padding: 20, backgroundColor: '#F8FAFC', borderRadius: 6, border: '1px solid #E2E8F0' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                <Award size={22} color="#0B57D0" />
                <h3 style={{ margin: 0, fontSize: '16px', color: '#173B5B' }}>Sứ mạng Giáo dục</h3>
              </div>
              <p style={{ margin: 0, fontSize: '13px', color: '#64748B' }}>
                Xây dựng môi trường học tập nề nếp, kỷ cương, chất lượng cao; phát triển toàn diện phẩm chất
                và năng lực người học, sẵn sàng thích ứng với kỷ nguyên số và hội nhập quốc tế.
              </p>
            </div>

            <div style={{ padding: 20, backgroundColor: '#F8FAFC', borderRadius: 6, border: '1px solid #E2E8F0' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                <Shield size={22} color="#0E9F6E" />
                <h3 style={{ margin: 0, fontSize: '16px', color: '#173B5B' }}>Tầm nhìn Chiến lược</h3>
              </div>
              <p style={{ margin: 0, fontSize: '13px', color: '#64748B' }}>
                Trở thành trường THPT có uy tín hàng đầu khu vực Tây Bắc TP.HCM về chất lượng đào tạo,
                tiên phong trong ứng dụng công nghệ giáo dục và chuyển đổi số trường học.
              </p>
            </div>
          </div>

          <h2 style={{ fontSize: '20px', fontWeight: 700, color: '#173B5B', marginTop: 32, marginBottom: 16 }}>
            Cơ cấu Tổ chức & Đội ngũ Sư phạm
          </h2>
          <p>
            Nhà trường hiện có hơn 100 cán bộ quản lý, giáo viên và nhân viên. Đội ngũ giáo viên 100% đạt chuẩn
            và trên chuẩn đào tạo trình độ Thạc sĩ, có nhiều giáo viên dạy giỏi cấp Thành phố và chiến sĩ thi đua các cấp.
          </p>

          <ul style={{ paddingLeft: 20, margin: '16px 0' }}>
            <li><strong>Ban Giám Hiệu:</strong> Hiệu trưởng và 03 Phó Hiệu trưởng phụ trách chuyên môn, học vụ, phong trào.</li>
            <li><strong>Các Tổ Chuyên Môn:</strong> Toán - Tin học, Ngữ Văn, Ngoại ngữ, KHTN (Lý - Hóa - Sinh), KHXH (Sử - Địa - GDCD), Thể dục - GDQP.</li>
            <li><strong>Bộ phận Văn phòng & Giáo vụ:</strong> Văn thư, Kế toán, Y tế, Thư viện số và Giám thị học đường.</li>
            <li><strong>Tổ chức Đoàn thể:</strong> Chi bộ Đảng, Công đoàn cơ sở, Đoàn Thanh niên Cộng sản Hồ Chí Minh.</li>
          </ul>

          <h2 style={{ fontSize:20,marginTop:28 }}>Thông tin công vụ Ban Giám Hiệu đã công bố</h2>
          <AsyncStateView loading={leaders.isLoading} error={leaders.error} onRetry={() => void leaders.refetch()}>
            {leaders.data?.length ? <div style={{ display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(280px,100%),1fr))',gap:16 }}>{leaders.data.map((leader,index) => <Card key={index} title={<span style={{ display:'block',whiteSpace:'normal',overflowWrap:'anywhere' }}>{leader.displayName}</span>} styles={{ body:{ overflowWrap:'anywhere' } }}>
              <strong>{leader.title}</strong>
              {leader.publicEmail && <p style={{ overflowWrap:'anywhere' }}>Email: {leader.publicEmail}</p>}
              {leader.publicPhone && <p>Điện thoại: {leader.publicPhone}</p>}
              {leader.officeHours && <p style={{ whiteSpace:'pre-wrap',overflowWrap:'anywhere' }}>{leader.officeHours}</p>}
            </Card>)}</div> : <Empty description="Chưa có hồ sơ công vụ BGH được công bố." />}
          </AsyncStateView>

          <div style={{ marginTop: 28, padding: 16, backgroundColor: '#EFF6FF', borderRadius: 6, border: '1px solid #BFDBFE' }}>
            <strong style={{ color: '#1E40AF' }}>Địa chỉ liên hệ chính thức:</strong>
            <div style={{ marginTop: 4, color: '#1E3A8A' }}>
              {SCHOOL_INFO.address} — Điện thoại: {SCHOOL_INFO.phone}
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
};
