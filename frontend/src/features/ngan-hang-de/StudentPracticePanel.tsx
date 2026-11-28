import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Card,
  Empty,
  Segmented,
  Select,
  Space,
  Tag,
  Typography,
} from 'antd';
import { Clock, Download, Eye, PlayCircle } from 'lucide-react';
import type { Subject } from '@/types/academic';
import { examBankApi } from './api';
import {
  EXAM_TYPE_LABELS,
  WINDOW_STATUS_COLORS,
  WINDOW_STATUS_LABELS,
  formatPoints,
  getSubjectLabel,
} from './labels';
import type { AssignmentWindowStatus, StudentAssignedExamDto } from './types';

interface StudentPracticePanelProps {
  subjects: Subject[];
}

export const StudentPracticePanel: React.FC<StudentPracticePanelProps> = ({ subjects }) => {
  const { message } = App.useApp();
  const navigate = useNavigate();

  const [subjectId, setSubjectId] = useState<string | undefined>(undefined);
  const [windowFilter, setWindowFilter] = useState<'ALL' | AssignmentWindowStatus>('ALL');

  const assignmentsQuery = useQuery({
    queryKey: ['exambank', 'student-assignments', subjectId],
    queryFn: () => examBankApi.listStudentAssignments(subjectId),
  });

  const progressQuery = useQuery({
    queryKey: ['exambank', 'my-progress', subjectId],
    queryFn: () => examBankApi.getMyProgress(subjectId),
  });

  const startAttemptMutation = useMutation({
    mutationFn: (assignmentId: number) => examBankApi.startAttempt(assignmentId),
    onSuccess: (attempt) => {
      navigate(`/portal/ngan-hang-de/lam-bai/${attempt.attemptId}`);
    },
    onError: (err) => {
      void message.error(err instanceof Error ? err.message : 'Không thể bắt đầu lượt làm bài.');
    },
  });

  const items = (assignmentsQuery.data ?? []).filter((item) =>
    windowFilter === 'ALL' ? true : item.windowStatus === windowFilter,
  );

  const findLatestSubmittedAttemptId = (examId: number): number | null => {
    const found = (progressQuery.data?.recentAttempts ?? []).find(
      (a) => a.examId === examId && (a.status === 'SUBMITTED' || a.status === 'GRADED'),
    );
    return found ? found.attemptId : null;
  };

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Card size="small" style={{ borderRadius: 8 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <Segmented
            aria-label="Lọc trạng thái hạn nộp đề ôn tập"
            value={windowFilter}
            onChange={(val) => setWindowFilter(val as 'ALL' | AssignmentWindowStatus)}
            options={[
              { value: 'ALL', label: 'Tất cả đề' },
              { value: 'OPEN', label: 'Đang mở (Còn hạn)' },
              { value: 'UPCOMING', label: 'Sắp mở' },
              { value: 'CLOSED', label: 'Đã đóng' },
            ]}
          />
          <Select
            allowClear
            placeholder="Lọc theo môn học"
            style={{ width: 200 }}
            value={subjectId}
            onChange={setSubjectId}
            options={subjects.map((s) => ({ value: s.id, label: getSubjectLabel(s.name || s.id) }))}
          />
        </div>
      </Card>

      {assignmentsQuery.error && (
        <Alert
          type="error"
          showIcon
          message="Không thể tải danh sách đề ôn tập được giao"
          description={
            assignmentsQuery.error instanceof Error
              ? assignmentsQuery.error.message
              : 'Lỗi tải danh sách đề ôn tập.'
          }
          action={
            <Space>
              <Button size="small" onClick={() => window.history.back()}>
                Quay lại
              </Button>
              <Button size="small" type="primary" onClick={() => void assignmentsQuery.refetch()}>
                Thử lại
              </Button>
            </Space>
          }
        />
      )}

      {!assignmentsQuery.isLoading && items.length === 0 && !assignmentsQuery.error && (
        <Card style={{ borderRadius: 8 }}>
          <Empty description="Chưa có đề ôn tập nào trong mục này." />
        </Card>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))',
          gap: 14,
        }}
      >
        {items.map((exam: StudentAssignedExamDto) => {
          const canStartNew =
            exam.windowStatus === 'OPEN' &&
            (exam.activeAttemptId !== null || exam.attemptsUsed < exam.maxAttempts);
          const latestFinishedAttemptId = findLatestSubmittedAttemptId(exam.examId);

          return (
            <Card
              key={exam.assignmentId}
              size="small"
              style={{ borderRadius: 8, border: '1px solid #CBD5E1' }}
              title={
                <Space wrap size={6}>
                  <Tag color={WINDOW_STATUS_COLORS[exam.windowStatus]} style={{ margin: 0 }}>
                    {WINDOW_STATUS_LABELS[exam.windowStatus]}
                  </Tag>
                  <Tag color="blue" style={{ margin: 0 }}>
                    {getSubjectLabel(exam.subjectName || exam.subjectId)}
                  </Tag>
                </Space>
              }
              extra={
                exam.bestScore !== null && (
                  <Tag color="gold" style={{ margin: 0, fontWeight: 700 }}>
                    Điểm cao nhất: {formatPoints(exam.bestScore)}/{formatPoints(exam.totalPoints)}
                  </Tag>
                )
              }
            >
              <Typography.Title level={5} style={{ marginTop: 0, marginBottom: 6, color: '#173B5B' }}>
                {exam.title}
              </Typography.Title>
              {exam.description && (
                <Typography.Paragraph
                  type="secondary"
                  style={{ fontSize: 13, marginBottom: 8 }}
                  ellipsis={{ rows: 2 }}
                >
                  {exam.description}
                </Typography.Paragraph>
              )}

              <Space size={[6, 6]} wrap style={{ marginBottom: 10 }}>
                <Tag>{EXAM_TYPE_LABELS[exam.examType] ?? exam.examType}</Tag>
                <Tag icon={<Clock size={12} />}> {exam.durationMin} phút</Tag>
                <Tag>{exam.questionCount} câu · {formatPoints(exam.totalPoints)}đ</Tag>
                <Tag>
                  Lượt làm: {exam.attemptsUsed}/{exam.maxAttempts}
                </Tag>
              </Space>

              <div style={{ fontSize: 12, color: '#475569', marginBottom: 12 }}>
                <div>Mở: {new Date(exam.openAt).toLocaleString('vi-VN')}</div>
                <div>Hạn đóng: {new Date(exam.closeAt).toLocaleString('vi-VN')}</div>
              </div>

              <Space wrap>
                {exam.activeAttemptId ? (
                  <Button
                    type="primary"
                    icon={<PlayCircle size={15} />}
                    onClick={() => navigate(`/portal/ngan-hang-de/lam-bai/${exam.activeAttemptId}`)}
                  >
                    Tiếp tục bài đang làm
                  </Button>
                ) : (
                  <Button
                    type="primary"
                    disabled={!canStartNew}
                    loading={startAttemptMutation.isPending}
                    icon={<PlayCircle size={15} />}
                    onClick={() => startAttemptMutation.mutate(exam.assignmentId)}
                  >
                    {exam.windowStatus === 'UPCOMING'
                      ? 'Chưa tới giờ mở'
                      : exam.windowStatus === 'CLOSED'
                        ? 'Đã hết hạn'
                        : exam.attemptsUsed >= exam.maxAttempts
                          ? 'Đã hết lượt làm'
                          : 'Làm bài ngay'}
                  </Button>
                )}

                {latestFinishedAttemptId && (
                  <Button
                    icon={<Eye size={15} />}
                    onClick={() => navigate(`/portal/ngan-hang-de/lam-bai/${latestFinishedAttemptId}`)}
                  >
                    Xem kết quả & lời giải
                  </Button>
                )}

                {exam.fileId && (
                  <Button
                    icon={<Download size={14} />}
                    href={`/api/v1/files/${exam.fileId}`}
                    target="_blank"
                  >
                    Tệp đề
                  </Button>
                )}
              </Space>
            </Card>
          );
        })}
      </div>
    </Space>
  );
};
