import React from 'react';
import { Button, Card, Empty, Progress, Space, Table, Tag, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { FileSpreadsheet, Users } from 'lucide-react';
import type { SchoolFeeAccess } from './access';
import { formatVnd } from './labels';
import type { ClassFeeSummaryDto } from './types';

export interface ClassDebtSummaryPanelProps {
  summaries: ClassFeeSummaryDto[];
  loading: boolean;
  access: SchoolFeeAccess;
  exportingExcel: boolean;
  onExportExcel: () => void;
  onSelectClassForInvoices?: (classId: number) => void;
}

export const ClassDebtSummaryPanel: React.FC<ClassDebtSummaryPanelProps> = ({
  summaries,
  loading,
  access,
  exportingExcel,
  onExportExcel,
  onSelectClassForInvoices,
}) => {
  const columns: ColumnsType<ClassFeeSummaryDto> = [
    {
      title: 'Lớp',
      dataIndex: 'className',
      key: 'className',
      width: 96,
      render: (name: string, row) => (
        <Space size={4}>
          <strong>{name}</strong>
          <Tag style={{ margin: 0, fontSize: 11 }}>K{row.gradeLevel}</Tag>
        </Space>
      ),
    },
    {
      title: 'Giáo viên chủ nhiệm',
      dataIndex: 'homeroomTeacherName',
      key: 'homeroomTeacherName',
      width: 180,
      render: (val: string | null) => val || '—',
    },
    {
      title: 'Sĩ số',
      dataIndex: 'totalStudents',
      key: 'totalStudents',
      width: 72,
      align: 'center',
    },
    {
      title: 'Tình hình nộp (HS)',
      key: 'statusCounts',
      width: 245,
      render: (_, r) => (
        <Space size={4} wrap>
          <Tag color="green" style={{ margin: 0 }}>
            Đã hoàn thành: {r.paidCount}
          </Tag>
          {r.exemptCount > 0 && (
            <Tag color="purple" style={{ margin: 0 }}>
              Miễn 100%: {r.exemptCount}
            </Tag>
          )}
          {r.partialCount > 0 && (
            <Tag color="gold" style={{ margin: 0 }}>
              Nộp một phần: {r.partialCount}
            </Tag>
          )}
          {r.unpaidCount > 0 && (
            <Tag color="volcano" style={{ margin: 0 }}>
              Chưa nộp: {r.unpaidCount}
            </Tag>
          )}
        </Space>
      ),
    },
    {
      title: 'Tỷ lệ hoàn thành',
      dataIndex: 'completionRatePercent',
      key: 'completionRatePercent',
      width: 150,
      render: (pct: number) => (
        <Progress
          percent={Math.round(pct * 10) / 10}
          size="small"
          status={pct >= 100 ? 'success' : 'active'}
        />
      ),
    },
    {
      title: 'Thực thu sau miễn giảm',
      dataIndex: 'totalNetPayable',
      key: 'totalNetPayable',
      width: 145,
      align: 'right',
      render: (v: number) => <strong>{formatVnd(v)}</strong>,
    },
    {
      title: 'Đã ghi nhận thu',
      dataIndex: 'totalCollected',
      key: 'totalCollected',
      width: 140,
      align: 'right',
      render: (v: number) => <span style={{ color: '#15803D', fontWeight: 600 }}>{formatVnd(v)}</span>,
    },
    {
      title: 'Còn nợ chưa nộp',
      dataIndex: 'totalOutstanding',
      key: 'totalOutstanding',
      width: 140,
      align: 'right',
      render: (v: number) => (
        <span style={{ color: v > 0 ? '#C2410C' : '#64748B', fontWeight: v > 0 ? 700 : 400 }}>
          {formatVnd(v)}
        </span>
      ),
    },
    ...(onSelectClassForInvoices
      ? [
          {
            title: 'Chi tiết',
            key: 'action',
            width: 115,
            align: 'center' as const,
            render: (_: unknown, r: ClassFeeSummaryDto) => (
              <Button size="small" onClick={() => onSelectClassForInvoices(r.classId)}>
                Xem phiếu lớp
              </Button>
            ),
          },
        ]
      : []),
  ];

  return (
    <Card
      style={{ borderRadius: 8, border: '1px solid #CBD5E1' }}
      title={
        <Space>
          <Users size={18} color="#173B5B" />
          <span style={{ fontWeight: 700, color: '#173B5B' }}>
            {access.isHomeroomTeacher
              ? 'Tình hình hoàn thành khoản thu của lớp chủ nhiệm'
              : 'Tổng hợp thu nộp & công nợ theo lớp'}
          </span>
        </Space>
      }
      extra={
        access.canExportDebtExcel ? (
          <Button
            data-testid="export-fee-debt-excel-btn"
            type="primary"
            icon={<FileSpreadsheet size={16} />}
            loading={exportingExcel}
            onClick={onExportExcel}
          >
            Xuất Excel công nợ
          </Button>
        ) : (
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            Chế độ chỉ xem phục vụ GVCN nhắc nhở phụ huynh
          </Typography.Text>
        )
      }
    >
      {summaries.length === 0 && !loading ? (
        <Empty description="Chưa có số liệu tổng hợp khoản thu cho bộ lọc hiện tại." />
      ) : (
        <Table<ClassFeeSummaryDto>
          rowKey="classId"
          size="small"
          bordered
          loading={loading}
          pagination={false}
          scroll={{ x: 1080 }}
          columns={columns}
          dataSource={summaries}
        />
      )}
    </Card>
  );
};
