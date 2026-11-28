import React, { useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Col,
  Input,
  Row,
  Select,
  Space,
  Statistic,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { CheckCircle2, ClipboardCheck, FileWarning, RefreshCw, Search } from 'lucide-react';
import type { GraduationAccess } from './access';
import { totNghiepApi } from './api';
import {
  formatScore2,
  getCandidateStatusColor,
  getCandidateStatusLabel,
  getTt22RatingColor,
  getTt22RatingLabel,
  sanitizeGraduationError,
} from './labels';
import type { GraduationCandidateDto, GraduationExamDto } from './types';

export interface EligibilityCheckPanelProps {
  exam: GraduationExamDto;
  candidates: GraduationCandidateDto[];
  loading: boolean;
  access: GraduationAccess;
  onRefresh: () => void;
}

export const EligibilityCheckPanel: React.FC<EligibilityCheckPanelProps> = ({
  exam,
  candidates,
  loading,
  access,
  onRefresh,
}) => {
  const [searchText, setSearchText] = useState('');
  const [eligibilityFilter, setEligibilityFilter] = useState<string>('ALL');

  const generateMutation = useMutation({
    mutationFn: () => totNghiepApi.generateCandidates(exam.id),
    onSuccess: (res) => {
      void message.success(
        `Đã đối chiếu danh sách lớp 12: thêm mới ${res.created} hồ sơ, đã có ${res.existing} hồ sơ.`
      );
      onRefresh();
    },
    onError: (err) => {
      void message.error(sanitizeGraduationError(err, 'Không thể lập danh sách thí sinh lớp 12.'));
    },
  });

  const stats = useMemo(() => {
    const eligible = candidates.filter((c) => c.eligibility.eligible).length;
    const pending = candidates.filter((c) => !c.eligibility.eligible && c.eligibility.pending).length;
    const ineligible = candidates.filter((c) => !c.eligibility.eligible && !c.eligibility.pending).length;
    return { total: candidates.length, eligible, pending, ineligible };
  }, [candidates]);

  const filteredItems = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return candidates.filter((c) => {
      if (eligibilityFilter === 'ELIGIBLE' && !c.eligibility.eligible) return false;
      if (eligibilityFilter === 'PENDING' && (!c.eligibility.pending || c.eligibility.eligible)) {
        return false;
      }
      if (eligibilityFilter === 'INELIGIBLE' && (c.eligibility.eligible || c.eligibility.pending)) {
        return false;
      }
      if (!q) return true;
      return (
        c.studentCode.toLowerCase().includes(q) ||
        c.fullName.toLowerCase().includes(q) ||
        c.className.toLowerCase().includes(q)
      );
    });
  }, [candidates, searchText, eligibilityFilter]);

  const columns: ColumnsType<GraduationCandidateDto> = [
    {
      title: 'Mã HS',
      dataIndex: 'studentCode',
      key: 'studentCode',
      width: 120,
      render: (code: string) => <code>{code}</code>,
    },
    {
      title: 'Họ và tên & Lớp',
      key: 'student',
      width: 195,
      render: (_, r) => (
        <div>
          <div style={{ fontWeight: 600, color: '#173B5B' }}>{r.fullName}</div>
          <Tag color="geekblue" style={{ marginTop: 2 }}>
            {r.className}
          </Tag>
        </div>
      ),
    },
    {
      title: 'Học bạ 3 năm (10 · 11 · 12) & Nguồn dữ liệu',
      key: 'yearAverages',
      width: 280,
      render: (_, r) => (
        <Space direction="vertical" size={3}>
          {r.eligibility.yearAverages.length === 0 ? (
            <Typography.Text type="secondary">Chưa có dữ liệu điểm trung bình</Typography.Text>
          ) : (
            r.eligibility.yearAverages.map((ya) => (
              <div key={ya.gradeLevel} style={{ fontSize: 12 }}>
                <strong>Lớp {ya.gradeLevel}:</strong>{' '}
                <Tag color={ya.signed ? 'success' : 'warning'} style={{ margin: 0 }}>
                  {formatScore2(ya.average)} {ya.signed ? '(Đã ký)' : '(Chưa ký)'}
                </Tag>{' '}
                <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                  · {ya.sourceLabel}
                </Typography.Text>
              </div>
            ))
          )}
        </Space>
      ),
    },
    {
      title: 'Kết quả lớp 12 & Chuyên cần',
      key: 'grade12',
      width: 205,
      render: (_, r) => (
        <Space direction="vertical" size={3}>
          <Space size={4} wrap>
            <Tag color={getTt22RatingColor(r.eligibility.learningResult)} style={{ margin: 0 }}>
              HT: {getTt22RatingLabel(r.eligibility.learningResult)}
            </Tag>
            <Tag color={getTt22RatingColor(r.eligibility.conductResult)} style={{ margin: 0 }}>
              RL: {getTt22RatingLabel(r.eligibility.conductResult)}
            </Tag>
          </Space>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            Nghỉ học:{' '}
            <strong>
              {r.eligibility.absenceSessions !== null ? `${r.eligibility.absenceSessions}/45 buổi` : 'Chờ tổng kết'}
            </strong>
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: 'Trạng thái hồ sơ (độc lập)',
      key: 'docStatus',
      width: 170,
      render: (_, r) => (
        <Tag color={getCandidateStatusColor(r.status)} style={{ margin: 0 }}>
          {getCandidateStatusLabel(r.status, r.statusLabel)}
        </Tag>
      ),
    },
    {
      title: 'Điều kiện học vụ dự thi (độc lập)',
      key: 'academicEligibility',
      width: 260,
      render: (_, r) => (
        <div>
          {r.eligibility.eligible ? (
            <Tag color="success">Đủ điều kiện học vụ dự thi</Tag>
          ) : r.eligibility.pending ? (
            <Tag color="processing">Chờ hoàn tất khóa tổng kết / ký học bạ</Tag>
          ) : (
            <Tag color="error">Chưa đủ điều kiện học vụ</Tag>
          )}
          {r.eligibility.blockers.length > 0 && (
            <div style={{ fontSize: 11.5, color: '#B45309', marginTop: 4 }}>
              {r.eligibility.blockers.join(' ')}
            </div>
          )}
        </div>
      ),
    },
  ];

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%', minWidth: 0 }}>
      <Alert
        type="info"
        showIcon
        message="Căn cứ đối chiếu điều kiện dự thi Tốt nghiệp THPT (TT 24/2024, TT 13/2026 & 02/VBHN-BGDĐT)"
        description="Hai trạng thái Xác nhận hồ sơ đăng ký (Điều 19–20) và Điều kiện học vụ dự thi (đủ học bạ 3 năm lớp 10–11–12 đã ký, hoàn thành chương trình lớp 12, nghỉ không quá 45 buổi) được hiển thị độc lập để chuẩn bị hồ sơ sớm trong khi chờ khóa tổng kết."
      />

      <Row gutter={[12, 12]}>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic title="Tổng thí sinh lớp 12" value={stats.total} suffix="HS" />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic
              title="Đủ điều kiện học vụ"
              value={stats.eligible}
              valueStyle={{ color: '#15803D' }}
              prefix={<CheckCircle2 size={16} />}
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic
              title="Chờ khóa tổng kết / ký HB"
              value={stats.pending}
              valueStyle={{ color: '#0284C7' }}
              prefix={<ClipboardCheck size={16} />}
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic
              title="Chưa đủ điều kiện"
              value={stats.ineligible}
              valueStyle={{ color: '#DC2626' }}
              prefix={<FileWarning size={16} />}
            />
          </Card>
        </Col>
      </Row>

      <Card size="small">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
            marginBottom: 12,
          }}
        >
          <Space wrap style={{ maxWidth: '100%' }}>
            <Input
              aria-label="Tìm học sinh rà soát điều kiện dự thi"
              placeholder="Tìm mã HS, họ tên, lớp..."
              prefix={<Search size={15} />}
              allowClear
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              style={{ width: 250, maxWidth: '100%' }}
            />
            <Select
              aria-label="Lọc trạng thái điều kiện dự thi"
              value={eligibilityFilter}
              onChange={setEligibilityFilter}
              style={{ width: 245, maxWidth: '100%' }}
              options={[
                { value: 'ALL', label: 'Tất cả điều kiện học vụ' },
                { value: 'ELIGIBLE', label: 'Đủ điều kiện học vụ dự thi' },
                { value: 'PENDING', label: 'Chờ khóa tổng kết / ký học bạ' },
                { value: 'INELIGIBLE', label: 'Chưa đủ điều kiện học vụ' },
              ]}
            />
          </Space>

          {access.canGenerateCandidates && exam.status !== 'FINALIZED' && (
            <Button
              type="primary"
              icon={<RefreshCw size={15} />}
              loading={generateMutation.isPending}
              onClick={() => generateMutation.mutate()}
            >
              Đồng bộ danh sách học sinh lớp 12
            </Button>
          )}
        </div>

        <Table<GraduationCandidateDto>
          rowKey="studentId"
          size="small"
          bordered
          loading={loading}
          scroll={{ x: 1080 }}
          pagination={{ pageSize: 15, showSizeChanger: false }}
          columns={columns}
          dataSource={filteredItems}
          locale={{ emptyText: 'Chưa có hồ sơ học sinh lớp 12 phù hợp bộ lọc.' }}
        />
      </Card>
    </Space>
  );
};
