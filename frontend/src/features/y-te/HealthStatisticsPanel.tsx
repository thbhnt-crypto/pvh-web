import React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Col,
  Empty,
  Row,
  Skeleton,
  Space,
  Statistic,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { Activity, Eye, HeartPulse, ShieldCheck } from 'lucide-react';
import { schoolHealthApi } from './api';
import {
  formatHealthMonth,
  formatSchoolHealthError,
  getVisionCategoryColor,
  getVisionCategoryLabel,
} from './labels';
import type {
  GradeBmiDistributionDto,
  MonthlyClinicVisitStatDto,
  VisionBreakdownItemDto,
} from './types';

export interface HealthStatisticsPanelProps {
  academicYearId?: number;
}

export const HealthStatisticsPanel: React.FC<HealthStatisticsPanelProps> = ({
  academicYearId,
}) => {
  const statsQuery = useQuery({
    queryKey: ['school-health', 'statistics', academicYearId],
    queryFn: () => schoolHealthApi.getStatistics(academicYearId),
    retry: false,
  });

  if (statsQuery.isLoading) {
    return (
      <Card style={{ borderRadius: 8 }}>
        <Skeleton active paragraph={{ rows: 8 }} />
      </Card>
    );
  }

  if (statsQuery.error) {
    return (
      <Alert
        type="error"
        showIcon
        message="Không thể tải số liệu thống kê Y tế học đường"
        description={formatSchoolHealthError(statsQuery.error)}
        action={
          <Button size="small" onClick={() => void statsQuery.refetch()}>
            Thử lại
          </Button>
        }
      />
    );
  }

  const stats = statsQuery.data;
  if (!stats) {
    return <Empty description="Chưa có dữ liệu thống kê Y tế học đường." />;
  }

  const bmiColumns: ColumnsType<GradeBmiDistributionDto> = [
    {
      title: 'Khối lớp',
      dataIndex: 'gradeLevel',
      key: 'gradeLevel',
      width: 110,
      render: (g: number) => <strong>Khối {g}</strong>,
    },
    {
      title: 'Tổng HS khám',
      dataIndex: 'totalStudents',
      key: 'totalStudents',
      width: 120,
      align: 'right',
      render: (cnt: number) => `${cnt} HS`,
    },
    {
      title: 'Gầy',
      dataIndex: 'underweightCount',
      key: 'underweightCount',
      width: 95,
      align: 'right',
      render: (cnt: number) => <Tag color="gold">{cnt}</Tag>,
    },
    {
      title: 'Bình thường',
      dataIndex: 'normalCount',
      key: 'normalCount',
      width: 115,
      align: 'right',
      render: (cnt: number) => <Tag color="success">{cnt}</Tag>,
    },
    {
      title: 'Thừa cân',
      dataIndex: 'overweightCount',
      key: 'overweightCount',
      width: 105,
      align: 'right',
      render: (cnt: number) => <Tag color="orange">{cnt}</Tag>,
    },
    {
      title: 'Béo phì',
      dataIndex: 'obeseCount',
      key: 'obeseCount',
      width: 95,
      align: 'right',
      render: (cnt: number) => <Tag color="error">{cnt}</Tag>,
    },
    {
      title: 'Biểu đồ tỉ trọng BMI',
      key: 'bar',
      width: 220,
      render: (_, row) => {
        const total = Math.max(1, row.totalStudents);
        const uwPct = Math.round((row.underweightCount / total) * 100);
        const nmPct = Math.round((row.normalCount / total) * 100);
        const owPct = Math.round((row.overweightCount / total) * 100);
        const obPct = Math.max(0, 100 - uwPct - nmPct - owPct);
        return (
          <div
            aria-label={`Phân bố BMI Khối ${row.gradeLevel}`}
            style={{
              display: 'flex',
              height: 14,
              width: '100%',
              minWidth: 140,
              borderRadius: 7,
              overflow: 'hidden',
              backgroundColor: '#E2E8F0',
            }}
          >
            {uwPct > 0 && <div style={{ width: `${uwPct}%`, backgroundColor: '#F59E0B' }} />}
            {nmPct > 0 && <div style={{ width: `${nmPct}%`, backgroundColor: '#10B981' }} />}
            {owPct > 0 && <div style={{ width: `${owPct}%`, backgroundColor: '#F97316' }} />}
            {obPct > 0 && <div style={{ width: `${obPct}%`, backgroundColor: '#EF4444' }} />}
          </div>
        );
      },
    },
    {
      title: 'Tỉ lệ cận thị / khúc xạ',
      key: 'myopia',
      width: 160,
      align: 'right',
      render: (_, row) => (
        <span>
          {row.myopiaCount} HS (<strong>{row.myopiaRate.toFixed(1)}%</strong>)
        </span>
      ),
    },
  ];

  const visionColumns: ColumnsType<VisionBreakdownItemDto> = [
    {
      title: 'Phân loại thị lực',
      dataIndex: 'category',
      key: 'category',
      render: (cat: string) => (
        <Tag color={getVisionCategoryColor(cat)}>{getVisionCategoryLabel(cat)}</Tag>
      ),
    },
    {
      title: 'Số lượng học sinh',
      dataIndex: 'count',
      key: 'count',
      align: 'right',
      render: (cnt: number) => <strong>{cnt} HS</strong>,
    },
    {
      title: 'Tỉ lệ (%)',
      dataIndex: 'percentage',
      key: 'percentage',
      align: 'right',
      render: (pct: number) => `${pct.toFixed(1)}%`,
    },
  ];

  const monthlyColumns: ColumnsType<MonthlyClinicVisitStatDto> = [
    {
      title: 'Tháng năm học',
      dataIndex: 'month',
      key: 'month',
      render: (m: string) => <strong>{formatHealthMonth(m)}</strong>,
    },
    {
      title: 'Tổng lượt đến phòng y tế',
      dataIndex: 'visitCount',
      key: 'visitCount',
      align: 'right',
      render: (cnt: number) => <strong>{cnt} lượt</strong>,
    },
    {
      title: 'Đã báo phụ huynh',
      dataIndex: 'notifiedGuardianCount',
      key: 'notifiedGuardianCount',
      align: 'right',
      render: (cnt: number) => <Tag color="blue">{cnt} lượt</Tag>,
    },
    {
      title: 'Cho về nhà có người đón',
      dataIndex: 'sentHomeCount',
      key: 'sentHomeCount',
      align: 'right',
      render: (cnt: number) => <Tag color="warning">{cnt} lượt</Tag>,
    },
  ];

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%', minWidth: 0 }}>
      <Row gutter={[12, 12]}>
        <Col xs={24} sm={12} lg={6}>
          <Card size="small" style={{ borderRadius: 8, height: '100%' }}>
            <Statistic
              title={
                <Space size={6}>
                  <HeartPulse size={15} color="#0B57D0" />
                  <span>Hồ sơ sức khỏe đã lập</span>
                </Space>
              }
              value={stats.profiledStudents}
              suffix={`/ ${stats.totalStudents} HS`}
              valueStyle={{ color: '#173B5B', fontWeight: 700 }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card size="small" style={{ borderRadius: 8, height: '100%' }}>
            <Statistic
              title={
                <Space size={6}>
                  <ShieldCheck size={15} color="#059669" />
                  <span>Tỉ lệ tham gia BHYT</span>
                </Space>
              }
              value={stats.bhytCoverageRate.toFixed(1)}
              formatter={(val) => String(val)}
              suffix="%"
              valueStyle={{ color: '#059669', fontWeight: 700 }}
            />
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Còn hạn: {stats.bhytActiveCount} · Sắp hết/chưa có:{' '}
              {stats.bhytExpiringSoonCount + stats.bhytExpiredOrMissingCount}
            </Typography.Text>
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card size="small" style={{ borderRadius: 8, height: '100%' }}>
            <Statistic
              title={
                <Space size={6}>
                  <Eye size={15} color="#D97706" />
                  <span>Tỉ lệ tật khúc xạ / cận thị</span>
                </Space>
              }
              value={stats.refractiveErrorRate.toFixed(1)}
              formatter={(val) => String(val)}
              suffix="%"
              valueStyle={{ color: '#D97706', fontWeight: 700 }}
            />
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Cận thị: {stats.myopiaCount} HS · Loạn thị: {stats.astigmatismCount} HS
            </Typography.Text>
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card size="small" style={{ borderRadius: 8, height: '100%' }}>
            <Statistic
              title={
                <Space size={6}>
                  <Activity size={15} color="#DC2626" />
                  <span>Lượt khám phòng y tế</span>
                </Space>
              }
              value={stats.totalClinicVisits}
              suffix="lượt"
              valueStyle={{ color: '#173B5B', fontWeight: 700 }}
            />
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Cho về nhà có người đón: {stats.sentHomeCount} lượt
            </Typography.Text>
          </Card>
        </Col>
      </Row>

      <Card
        size="small"
        style={{ borderRadius: 8 }}
        styles={{ body: { padding: 12, overflowX: 'hidden' } }}
        title="1. Phân bố chỉ số BMI & Tật khúc xạ theo khối (Khối 10, Khối 11, Khối 12)"
      >
        <Table<GradeBmiDistributionDto>
          rowKey="gradeLevel"
          size="small"
          pagination={false}
          scroll={{ x: 820 }}
          dataSource={stats.bmiByGrade}
          columns={bmiColumns}
        />
      </Card>

      <Row gutter={[12, 12]}>
        <Col xs={24} lg={11}>
          <Card
            size="small"
            style={{ borderRadius: 8, height: '100%' }}
            styles={{ body: { padding: 12, overflowX: 'hidden' } }}
            title="2. Phân loại thị lực học đường"
          >
            <Table<VisionBreakdownItemDto>
              rowKey="category"
              size="small"
              pagination={false}
              scroll={{ x: 420 }}
              dataSource={stats.visionBreakdown}
              columns={visionColumns}
            />
          </Card>
        </Col>
        <Col xs={24} lg={13}>
          <Card
            size="small"
            style={{ borderRadius: 8, height: '100%' }}
            styles={{ body: { padding: 12, overflowX: 'hidden' } }}
            title="3. Số lượt đến phòng y tế theo tháng"
          >
            <Table<MonthlyClinicVisitStatDto>
              rowKey="month"
              size="small"
              pagination={false}
              scroll={{ x: 480 }}
              dataSource={stats.monthlyClinicVisits}
              columns={monthlyColumns}
            />
          </Card>
        </Col>
      </Row>
    </Space>
  );
};
