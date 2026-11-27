import { Card, Col, Row, Statistic } from 'antd';
import { metricLabels } from '../../api/reporting';
export function Metrics({ values }: { values: Record<string, number> }) {
  return <Row gutter={[16, 16]}>{Object.entries(values).map(([key, value]) => <Col xs={12} md={8} lg={6} key={key}><Card><Statistic title={metricLabels[key] || key} value={value} /></Card></Col>)}</Row>;
}
