import React from 'react';
import { Card, Col, Row, Table, Tag, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import type { AiStructuredData } from './types';

export interface StructuredAnswerBlockProps {
  data?: AiStructuredData | null;
}

export const StructuredAnswerBlock: React.FC<StructuredAnswerBlockProps> = ({ data }) => {
  if (!data) return null;

  const kind = (data.kind || '').toUpperCase();

  if (kind === 'TABLE' && Array.isArray(data.columns) && data.columns.length > 0 && Array.isArray(data.rows) && data.rows.length > 0) {
    const columns: ColumnsType<{ __rowKey: string; cells: string[] }> = data.columns.map(
      (colTitle, colIdx) => ({
        title: colTitle,
        key: `col-${colIdx}`,
        render: (_, record) => (
          <span style={{ whiteSpace: 'pre-wrap' }}>{record.cells[colIdx] ?? '—'}</span>
        ),
      })
    );

    const dataSource = data.rows.map((cells, rowIdx) => ({
      __rowKey: `r-${rowIdx}`,
      cells: Array.isArray(cells) ? cells : [],
    }));

    return (
      <div
        data-testid="ai-structured-table"
        style={{
          marginTop: 10,
          width: '100%',
          maxWidth: '100%',
          overflowX: 'auto',
          border: '1px solid #E2E8F0',
          borderRadius: 8,
          background: '#FFFFFF',
        }}
      >
        {data.title && (
          <div
            style={{
              padding: '8px 12px',
              borderBottom: '1px solid #E2E8F0',
              background: '#F8FAFC',
              fontWeight: 600,
              color: '#173B5B',
              fontSize: 13,
            }}
          >
            {data.title}
          </div>
        )}
        <Table
          rowKey="__rowKey"
          size="small"
          pagination={false}
          scroll={{ x: 'max-content' }}
          columns={columns}
          dataSource={dataSource}
        />
      </div>
    );
  }

  if (kind === 'METRICS' && Array.isArray(data.items) && data.items.length > 0) {
    return (
      <div data-testid="ai-structured-metrics" style={{ marginTop: 10 }}>
        {data.title && (
          <Typography.Text strong style={{ display: 'block', marginBottom: 6, color: '#173B5B' }}>
            {data.title}
          </Typography.Text>
        )}
        <Row gutter={[8, 8]}>
          {data.items.map((item, idx) => (
            <Col xs={12} sm={8} key={`${item.label}-${idx}`}>
              <Card
                size="small"
                style={{
                  borderRadius: 8,
                  border: '1px solid #E2E8F0',
                  background: '#FFFFFF',
                  height: '100%',
                }}
                styles={{ body: { padding: '8px 10px' } }}
              >
                <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
                  {item.label}
                </Typography.Text>
                <Typography.Text strong style={{ fontSize: 16, color: '#0F172A' }}>
                  {item.value}
                </Typography.Text>
                {item.badge && (
                  <div style={{ marginTop: 4 }}>
                    <Tag color="blue" style={{ margin: 0, fontSize: 11 }}>
                      {item.badge}
                    </Tag>
                  </div>
                )}
              </Card>
            </Col>
          ))}
        </Row>
      </div>
    );
  }

  if (Array.isArray(data.items) && data.items.length > 0) {
    return (
      <div
        data-testid="ai-structured-list"
        style={{
          marginTop: 10,
          border: '1px solid #E2E8F0',
          borderRadius: 8,
          background: '#FFFFFF',
          padding: '8px 12px',
        }}
      >
        {data.title && (
          <Typography.Text strong style={{ display: 'block', marginBottom: 6, color: '#173B5B' }}>
            {data.title}
          </Typography.Text>
        )}
        <ul style={{ margin: 0, paddingLeft: 18 }}>
          {data.items.map((item, idx) => (
            <li key={`${item.label}-${idx}`} style={{ marginBottom: 4 }}>
              <strong>{item.label}:</strong> <span>{item.value}</span>
              {item.badge && (
                <Tag color="geekblue" style={{ marginLeft: 6, fontSize: 11 }}>
                  {item.badge}
                </Tag>
              )}
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return null;
};
