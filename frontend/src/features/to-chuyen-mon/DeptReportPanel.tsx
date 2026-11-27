import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Card, Col, Empty, Row, Skeleton, Space, Statistic, Table, Tag } from 'antd';
import { useAuth } from '@/context/useAuth';
import { deptApi } from './api';
import { DEPT_PLAN_STATUS_COLORS, DEPT_PLAN_STATUS_LABELS } from './labels';
import type { DeptPlanStatusCode, DeptSubjectAverageItem } from './types';

export interface DeptReportPanelProps {
  deptId: string;
  academicYearId?: number;
}

export const DeptReportPanel: React.FC<DeptReportPanelProps> = ({ deptId, academicYearId }) => {
  const { user } = useAuth();

  const reportQuery = useQuery({
    queryKey: ['departments', 'report', deptId, academicYearId, user?.id],
    queryFn: () => deptApi.getReport(deptId, academicYearId),
    retry: false,
  });

  if (reportQuery.isLoading) {
    return (
      <Card style={{ borderRadius: 8 }}>
        <Skeleton active paragraph={{ rows: 6 }} />
      </Card>
    );
  }

  if (reportQuery.error || !reportQuery.data) {
    return (
      <Alert
        type="error"
        showIcon
        message="Không thể tải báo cáo tổng hợp của Tổ chuyên môn"
        description={
          reportQuery.error instanceof Error
            ? reportQuery.error.message
            : 'Lỗi tải báo cáo chuyên môn'
        }
        action={
          <Button size="small" onClick={() => void reportQuery.refetch()}>
            Thử lại
          </Button>
        }
      />
    );
  }

  const report = reportQuery.data;
  const statusOrder: DeptPlanStatusCode[] = [
    'DRAFT',
    'SUBMITTED',
    'APPROVED_BY_HEAD',
    'APPROVED_BY_VP',
    'REJECTED',
  ];

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} md={6}>
          <Card size="small" style={{ borderRadius: 8 }}>
            <Statistic
              title="Tổng số kế hoạch năm học"
              value={report.plansSummary.total}
              suffix="kế hoạch"
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card size="small" style={{ borderRadius: 8 }}>
            <Statistic
              title="Tiến độ kế hoạch trung bình"
              value={Number((report.plansSummary.averageProgressPercent ?? 0).toFixed(1))}
              suffix="%"
              valueStyle={{ color: '#0B57D0' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card size="small" style={{ borderRadius: 8 }}>
            <Statistic
              title="Buổi sinh hoạt đã hoàn thành"
              value={report.meetingsSummary.doneCount}
              suffix={`/ ${report.meetingsSummary.total} buổi`}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={6}>
          <Card size="small" style={{ borderRadius: 8 }}>
            <Statistic
              title="Tỉ lệ chuyên cần dự họp tổ"
              value={Number((report.meetingsSummary.attendanceRatePercent ?? 0).toFixed(1))}
              suffix="%"
              valueStyle={{ color: '#15803D' }}
            />
          </Card>
        </Col>
      </Row>

      <Card
        size="small"
        title={`Thống kê kế hoạch theo trạng thái — ${report.academicYearName}`}
        style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}
      >
        <Space wrap size="middle">
          {statusOrder.map((st) => (
            <Tag key={st} color={DEPT_PLAN_STATUS_COLORS[st]} style={{ fontSize: 13, padding: '4px 10px' }}>
              {DEPT_PLAN_STATUS_LABELS[st]}: <strong>{report.plansSummary.byStatus?.[st] ?? 0}</strong>
            </Tag>
          ))}
        </Space>
      </Card>

      <Card
        size="small"
        title="Chất lượng bộ môn thuộc Tổ chuyên môn phụ trách"
        style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}
      >
        {(report.subjectAverages?.length ?? 0) === 0 ? (
          <Empty description="Chưa có dữ liệu tổng kết điểm môn học trong năm học được chọn." />
        ) : (
          <Table<DeptSubjectAverageItem>
            rowKey="subjectId"
            size="small"
            bordered
            pagination={false}
            scroll={{ x: 640 }}
            dataSource={report.subjectAverages}
            columns={[
              {
                title: 'Mã môn',
                dataIndex: 'subjectId',
                width: 110,
                render: (id: string) => <code>{id}</code>,
              },
              {
                title: 'Môn học',
                dataIndex: 'subjectName',
                render: (name: string) => <strong>{name}</strong>,
              },
              {
                title: 'Hình thức đánh giá',
                dataIndex: 'evaluationMode',
                width: 165,
                render: (mode: string) =>
                  mode === 'COMMENT' ? (
                    <Tag>Nhận xét (Đạt/Chưa đạt)</Tag>
                  ) : (
                    <Tag color="blue">Điểm số + Nhận xét</Tag>
                  ),
              },
              {
                title: 'Số học sinh thống kê',
                dataIndex: 'studentCount',
                width: 150,
                align: 'right',
              },
              {
                title: 'Điểm TB môn toàn trường',
                dataIndex: 'averageScore',
                width: 170,
                align: 'center',
                render: (avg: number | null, row) =>
                  row.evaluationMode === 'COMMENT'
                    ? '—'
                    : typeof avg === 'number'
                      ? avg.toFixed(2)
                      : '—',
              },
              {
                title: 'Tỉ lệ Đạt (>= 5.0 / Đạt)',
                dataIndex: 'passRatePercent',
                width: 170,
                align: 'center',
                render: (rate: number | null) =>
                  typeof rate === 'number' ? (
                    <Tag color={rate >= 80 ? 'success' : 'warning'}>{rate.toFixed(1)}%</Tag>
                  ) : (
                    '—'
                  ),
              },
            ]}
          />
        )}
      </Card>
    </Space>
  );
};
