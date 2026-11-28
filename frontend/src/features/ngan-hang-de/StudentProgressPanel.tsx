import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Descriptions,
  Empty,
  Select,
  Space,
  Table,
  Tag,
} from 'antd';
import { AlertTriangle, Eye, TrendingUp } from 'lucide-react';
import { academicApi } from '@/api/academic';
import type { Subject } from '@/types/academic';
import type { Principal } from '@/types/auth';
import { examBankApi } from './api';
import {
  ATTEMPT_STATUS_COLORS,
  ATTEMPT_STATUS_LABELS,
  formatPoints,
} from './labels';
import type { AttemptSummaryRowDto, SubjectProgressDto, WeakTopicDto } from './types';

interface StudentProgressPanelProps {
  mode: 'self' | 'guardian' | 'staff';
  subjects: Subject[];
  user: Principal | null;
}

export const StudentProgressPanel: React.FC<StudentProgressPanelProps> = ({
  mode,
  subjects,
  user,
}) => {
  const navigate = useNavigate();
  const [subjectId, setSubjectId] = useState<string | undefined>(undefined);
  const [selectedStudentId, setSelectedStudentId] = useState<number | undefined>(undefined);

  const guardianLinksQuery = useQuery({
    queryKey: ['academic', 'guardian-my-links-exambank', user?.id],
    queryFn: () => academicApi.links(true),
    enabled: mode === 'guardian',
  });

  const staffStudentsQuery = useQuery({
    queryKey: ['academic', 'students-exambank-progress', user?.id],
    queryFn: () => academicApi.students({ size: 100 }),
    enabled: mode === 'staff' || mode === 'guardian',
    retry: false,
  });

  const studentOptions =
    mode === 'guardian'
      ? (() => {
          const verifiedLinks = (guardianLinksQuery.data ?? []).filter(
            (l) => l.status === 'VERIFIED',
          );
          if (verifiedLinks.length > 0) {
            return verifiedLinks.map((l) => ({
              value: l.studentId,
              label: `${l.studentCode} — ${l.studentName}`,
            }));
          }
          return (staffStudentsQuery.data?.items ?? []).map((s) => ({
            value: s.id,
            label: `${s.studentCode} — ${s.fullName} (${s.className ?? 'THPT'})`,
          }));
        })()
      : mode === 'staff'
        ? (staffStudentsQuery.data?.items ?? []).map((s) => ({
            value: s.id,
            label: `${s.studentCode} — ${s.fullName} (${s.className ?? 'THPT'})`,
          }))
        : [];

  const effectiveStudentId = selectedStudentId ?? studentOptions[0]?.value;

  const progressQuery = useQuery({
    queryKey: ['exambank', 'progress', mode, effectiveStudentId, subjectId],
    queryFn: () =>
      mode === 'self'
        ? examBankApi.getMyProgress(subjectId)
        : examBankApi.getStudentProgress(effectiveStudentId!, subjectId),
    enabled: mode === 'self' || Boolean(effectiveStudentId),
    retry: false,
  });

  const progress = progressQuery.data;

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Card size="small" style={{ borderRadius: 8 }}>
        <Space wrap>
          {mode !== 'self' && (
            <Select
              showSearch
              optionFilterProp="label"
              aria-label="Chọn học sinh xem tiến độ ôn tập"
              placeholder={mode === 'guardian' ? 'Chọn con em đã liên kết' : 'Chọn học sinh'}
              style={{ width: 290, maxWidth: '100%' }}
              value={effectiveStudentId}
              onChange={setSelectedStudentId}
              options={studentOptions}
            />
          )}
          <Select
            allowClear
            placeholder="Tất cả môn học"
            style={{ width: 200 }}
            value={subjectId}
            onChange={setSubjectId}
            options={subjects.map((s) => ({ value: s.id, label: s.name }))}
          />
        </Space>
      </Card>

      {mode === 'guardian' &&
        guardianLinksQuery.isSuccess &&
        studentOptions.length === 0 && (
          <Alert
            type="info"
            showIcon
            message="Tài khoản Phụ huynh chưa có liên kết học sinh được xác minh (VERIFIED)."
          />
        )}

      {progressQuery.error && (
        <Alert
          type="error"
          showIcon
          message="Không thể tải tiến độ ôn tập"
          description={
            progressQuery.error instanceof Error
              ? progressQuery.error.message
              : 'Lỗi truy vấn tiến độ ôn tập.'
          }
          action={
            <Space>
              <Button size="small" onClick={() => window.history.back()}>
                Quay lại
              </Button>
              <Button size="small" type="primary" onClick={() => void progressQuery.refetch()}>
                Thử lại
              </Button>
            </Space>
          }
        />
      )}

      {progress && (
        <>
          <Card
            size="small"
            style={{ borderRadius: 8, background: '#F8FAFC', border: '1px solid #CBD5E1' }}
            title={
              <Space>
                <TrendingUp size={18} color="#0B57D0" />
                <span>
                  Tổng hợp tiến độ ôn tập — <strong>{progress.studentName}</strong> ({progress.studentCode}{' '}
                  {progress.className ? `· Lớp ${progress.className}` : ''})
                </span>
              </Space>
            }
          >
            <Descriptions bordered size="small" column={{ xs: 2, sm: 4 }}>
              <Descriptions.Item label="Đề đã hoàn thành">
                <strong>
                  {progress.completedExamsCount} / {progress.assignedExamsCount}
                </strong>{' '}
                ({progress.completionRatePercent.toFixed(1)}%)
              </Descriptions.Item>
              <Descriptions.Item label="Tổng số lượt làm">
                <strong>{progress.totalAttemptsCount}</strong>
              </Descriptions.Item>
              <Descriptions.Item label="Điểm TB ôn tập (thang 10)">
                <Tag color="blue" style={{ fontWeight: 700 }}>
                  {formatPoints(progress.overallAverageOn10)} / 10
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Chủ đề cần củng cố">
                <Tag color={progress.weakTopics.length > 0 ? 'warning' : 'success'}>
                  {progress.weakTopics.length} chủ đề
                </Tag>
              </Descriptions.Item>
            </Descriptions>
          </Card>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))',
              gap: 14,
            }}
          >
            <Card size="small" title="Kết quả ôn tập theo từng Môn học">
              <Table<SubjectProgressDto>
                rowKey="subjectId"
                size="small"
                pagination={false}
                scroll={{ x: 420 }}
                dataSource={progress.bySubject}
                columns={[
                  { title: 'Môn học', dataIndex: 'subjectName', render: (v: string) => <strong>{v}</strong> },
                  {
                    title: 'Hoàn thành',
                    width: 110,
                    align: 'center',
                    render: (_, s) => `${s.completedExamsCount}/${s.assignedCount}`,
                  },
                  { title: 'Số lượt', dataIndex: 'attemptsCount', width: 80, align: 'center' },
                  {
                    title: 'ĐTB (thang 10)',
                    dataIndex: 'averageScoreOn10',
                    width: 120,
                    align: 'center',
                    render: (avg: number | null) =>
                      avg !== null ? <Tag color="blue">{formatPoints(avg)}</Tag> : '—',
                  },
                ]}
              />
            </Card>

            <Card
              size="small"
              title={
                <Space>
                  <AlertTriangle size={16} color="#D97706" />
                  <span>Chủ đề cần củng cố (Tỉ lệ đúng &lt; 60%)</span>
                </Space>
              }
            >
              {progress.weakTopics.length === 0 ? (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description="Chưa ghi nhận chủ đề yếu dưới 60%."
                />
              ) : (
                <Table<WeakTopicDto>
                  rowKey={(r) => `${r.subjectId}-${r.topic}`}
                  size="small"
                  pagination={false}
                  scroll={{ x: 380 }}
                  dataSource={progress.weakTopics}
                  columns={[
                    { title: 'Môn', dataIndex: 'subjectId', width: 75 },
                    { title: 'Chủ đề', dataIndex: 'topic' },
                    { title: 'Số câu đã làm', dataIndex: 'questionsAttempted', width: 105, align: 'center' },
                    {
                      title: 'Tỉ lệ đúng',
                      dataIndex: 'accuracyPercent',
                      width: 95,
                      render: (pct: number) => <Tag color="warning">{pct.toFixed(1)}%</Tag>,
                    },
                  ]}
                />
              )}
            </Card>
          </div>

          <Card size="small" title="Lịch sử các lượt làm đề gần nhất">
            <Table<AttemptSummaryRowDto>
              rowKey="attemptId"
              size="small"
              pagination={{ pageSize: 8 }}
              scroll={{ x: 640 }}
              dataSource={progress.recentAttempts}
              columns={[
                { title: 'Mã lượt', dataIndex: 'attemptId', width: 85, render: (id: number) => `#${id}` },
                { title: 'Đề số', dataIndex: 'examId', width: 80, render: (id: number) => `Đề #${id}` },
                { title: 'Lượt', dataIndex: 'attemptNo', width: 70, align: 'center' },
                {
                  title: 'Thời điểm nộp',
                  dataIndex: 'submittedAt',
                  render: (dt: string | null) => (dt ? new Date(dt).toLocaleString('vi-VN') : 'Đang làm'),
                },
                {
                  title: 'Trạng thái',
                  dataIndex: 'status',
                  width: 175,
                  render: (st: AttemptSummaryRowDto['status']) => (
                    <Tag color={ATTEMPT_STATUS_COLORS[st]}>{ATTEMPT_STATUS_LABELS[st]}</Tag>
                  ),
                },
                {
                  title: 'Tổng điểm',
                  dataIndex: 'finalScore',
                  width: 105,
                  render: (sc: number | null) => <strong>{formatPoints(sc)}</strong>,
                },
                ...(mode !== 'guardian'
                  ? [
                      {
                        title: '',
                        key: 'view',
                        width: 150,
                        render: (_: unknown, r: AttemptSummaryRowDto) => (
                          <Button
                            size="small"
                            icon={<Eye size={14} />}
                            onClick={() => navigate(`/portal/ngan-hang-de/lam-bai/${r.attemptId}`)}
                          >
                            {r.status === 'IN_PROGRESS' ? 'Tiếp tục' : 'Bài làm & Lời giải'}
                          </Button>
                        ),
                      },
                    ]
                  : []),
              ]}
            />
          </Card>
        </>
      )}
    </Space>
  );
};
