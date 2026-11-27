import React from 'react';
import { Result, Tag, Card } from 'antd';
import { Clock, Info } from 'lucide-react';
import { useLocation } from 'react-router-dom';

interface ModuleMapInfo {
  code: string;
  name: string;
  milestone: string;
  description: string;
}

const MODULE_REGISTRY: Record<string, ModuleMapInfo> = {
  '/portal/hoc-vu': {
    code: 'M03',
    name: 'Học vụ, Lớp học & Phân công giảng dạy',
    milestone: 'Milestone 03',
    description: 'Quản lý niên khóa, học kỳ, khối, lớp học, phân công giáo viên chủ nhiệm & giáo viên bộ môn theo thời khóa biểu.',
  },
  '/portal/diem-danh': {
    code: 'M05',
    name: 'Điểm danh & Chuyên cần học sinh',
    milestone: 'Milestone 05',
    description: 'Sổ theo dõi nề nếp, điểm danh chuyên cần theo buổi/tiết học, thông báo tự động tới phụ huynh qua ứng dụng.',
  },
  '/portal/so-diem': {
    code: 'M04',
    name: 'Sổ điểm & Đánh giá học tập',
    milestone: 'Milestone 04',
    description: 'Nhập điểm thành phần, tính điểm trung bình môn, đánh giá hạnh kiểm và xếp loại học lực theo thông tư Bộ GD&ĐT.',
  },
  '/portal/bai-tap': {
    code: 'M06',
    name: 'Học trực tuyến & Bài tập (LMS)',
    milestone: 'Milestone 06',
    description: 'Giao bài tập, tổ chức thi trắc nghiệm trực tuyến, quản lý tài liệu học tập bộ môn.',
  },
  '/portal/doan-truong': {
    code: 'M07',
    name: 'Công tác Đoàn Đội & Phong trào',
    milestone: 'Milestone 07',
    description: 'Quản lý đoàn viên thanh niên, phong trào thi đua tuần, cộng trừ điểm nề nếp thi đua giữa các chi đoàn.',
  },
  '/portal/bao-cao': {
    code: 'M08',
    name: 'Báo cáo thống kê & EMIS',
    milestone: 'Milestone 08',
    description: 'Tổng hợp thống kê chất lượng giáo dục, xuất báo cáo chuẩn cơ sở dữ liệu ngành (Bộ GD&ĐT và Sở GD&ĐT TP.HCM).',
  },
  '/portal/tro-ly-ai': {
    code: 'M09',
    name: 'Trợ lý AI & Khuyến nghị học tập',
    milestone: 'Milestone 09',
    description: 'Hỗ trợ giáo viên soạn giáo án, giải đáp thắc mắc quy chế, tư vấn lộ trình học tập và cảnh báo học sinh yếu kém.',
  },
};

export const FutureModulePage: React.FC = () => {
  const location = useLocation();
  const info = MODULE_REGISTRY[location.pathname] || {
    code: 'MXX',
    name: 'Phân hệ chức năng nâng cao',
    milestone: 'Lộ trình phát triển tiếp theo',
    description: 'Chức năng đang được xây dựng theo kế hoạch phát triển của dự án.',
  };

  return (
    <div style={{ maxWidth: 720, margin: '40px auto 0 auto' }}>
      <Card
        style={{
          borderRadius: 8,
          border: '1px solid #D9E1EA',
          boxShadow: '0 4px 16px rgba(23, 59, 91, 0.06)',
        }}
        styles={{ body: { padding: '40px 32px' } }}
      >
        <Result
          icon={<Clock size={56} color="#1E4E79" />}
          title={
            <div style={{ fontSize: '22px', fontWeight: 700, color: '#173B5B' }}>
              {info.name}
            </div>
          }
          subTitle={
            <div style={{ marginTop: 8 }}>
              <div style={{ marginBottom: 12 }}>
                <Tag color="geekblue" style={{ fontSize: '13px', padding: '2px 8px' }}>
                  {info.milestone} ({info.code})
                </Tag>
                <Tag color="orange">ĐANG PHÁT TRIỂN</Tag>
              </div>
              <p style={{ fontSize: '14px', color: '#64748B', lineHeight: 1.6, maxWidth: 520, margin: '0 auto' }}>
                {info.description}
              </p>
            </div>
          }
          extra={
            <div
              style={{
                backgroundColor: '#EFF6FF',
                border: '1px solid #BFDBFE',
                borderRadius: 6,
                padding: '12px 16px',
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                textAlign: 'left',
                maxWidth: 520,
                margin: '0 auto',
                color: '#1E3A8A',
                fontSize: '13px',
              }}
            >
              <Info size={20} style={{ flexShrink: 0 }} />
              <span>
                Theo cam kết kiểm thử và bàn giao, chức năng này sẽ được triển khai đầy đủ giao diện và API tương ứng tại giai đoạn phân hệ {info.code}. Không sử dụng dữ liệu giả lập không kiểm soát.
              </span>
            </div>
          }
        />
      </Card>
    </div>
  );
};
