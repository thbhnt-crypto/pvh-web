import React, { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Col,
  Empty,
  Popconfirm,
  Row,
  Space,
  Statistic,
  Table,
  Tabs,
  Tag,
  Typography,
  message,
} from 'antd';
import { CheckCircle2, Unlock, XCircle } from 'lucide-react';
import { lessonLogApi } from './api';
import {
  formatFriendlyLessonLogError,
  formatVnDateTime,
  getUnlockRequestStatusColor,
  getUnlockRequestStatusLabel,
  getWeekApprovalColor,
  getWeekApprovalLabel,
} from './labels';
import type {
  LessonLogClassStatDto,
  LessonLogTeacherStatDto,
  LessonWeekDto,
  UnlockRequestDto,
  WeekApprovalDto,
} from './types';

export interface LessonLogReviewStatsPanelProps {
  termId?: number;
  selectedWeek?: LessonWeekDto;
  canApproveAndUnlock: boolean;
}

export const LessonLogReviewStatsPanel: React.FC<LessonLogReviewStatsPanelProps> = ({
  termId,
  selectedWeek,
  canApproveAndUnlock,
}) => {
  const queryClient = useQueryClient();
  const actionLockRef = useRef(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const statsQuery = useQuery({
    queryKey: [
      'lesson-logs',
      'stats',
      termId,
      selectedWeek?.weekNumber,
      selectedWeek?.startDate,
      selectedWeek?.endDate,
    ],
    queryFn: () =>
      lessonLogApi.getStats({
        termId: termId!,
        weekNumber: selectedWeek?.weekNumber ?? 1,
        fromDate: selectedWeek?.startDate,
        toDate: selectedWeek?.endDate,
      }),
    enabled: Boolean(termId),
    retry: false,
  });

  const stats = statsQuery.data;

  const handleApproveClassWeek = async (row: WeekApprovalDto) => {
    if (actionLockRef.current) return;
    actionLockRef.current = true;
    setBusyKey(`approve-${row.classId}`);
    setActionError(null);
    try {
      await lessonLogApi.approveClassWeek({
        termId,
        weekNumber: selectedWeek?.weekNumber ?? row.weekNumber,
        classId: row.classId,
      });
      void message.success(`Đã duyệt khóa tuần ${selectedWeek?.weekNumber ?? row.weekNumber} lớp ${row.className}.`);
      void queryClient.invalidateQueries({ queryKey: ['lesson-logs'] });
    } catch (err) {
      setActionError(formatFriendlyLessonLogError(err));
    } finally {
      actionLockRef.current = false;
      setBusyKey(null);
    }
  };

  const handleUnlockClassWeek = async (row: WeekApprovalDto) => {
    if (actionLockRef.current) return;
    actionLockRef.current = true;
    setBusyKey(`unlock-${row.classId}`);
    setActionError(null);
    try {
      await lessonLogApi.unlockClassWeek({
        termId,
        weekNumber: selectedWeek?.weekNumber ?? row.weekNumber,
        classId: row.classId,
        reason: 'Mở khóa tuần từ bảng điều hành Sổ đầu bài',
      });
      void message.success(`Đã mở khóa tuần ${selectedWeek?.weekNumber ?? row.weekNumber} lớp ${row.className}.`);
      void queryClient.invalidateQueries({ queryKey: ['lesson-logs'] });
    } catch (err) {
      setActionError(formatFriendlyLessonLogError(err));
    } finally {
      actionLockRef.current = false;
      setBusyKey(null);
    }
  };

  const handleReviewUnlockRequest = async (
    req: UnlockRequestDto,
    decision: 'APPROVED' | 'REJECTED'
  ) => {
    if (actionLockRef.current) return;
    actionLockRef.current = true;
    setBusyKey(`req-${req.id}`);
    setActionError(null);
    try {
      await lessonLogApi.reviewUnlockRequest(req.id, { decision });
      void message.success(
        decision === 'APPROVED'
          ? `Đã chấp thuận mở khóa tuần lớp ${req.className}.`
          : `Đã từ chối yêu cầu mở khóa của ${req.requesterName}.`
      );
      void queryClient.invalidateQueries({ queryKey: ['lesson-logs'] });
    } catch (err) {
      setActionError(formatFriendlyLessonLogError(err));
    } finally {
      actionLockRef.current = false;
      setBusyKey(null);
    }
  };

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%', minWidth: 0 }}>
      {actionError && (
        <Alert
          type="error"
          showIcon
          closable
          onClose={() => setActionError(null)}
          message={actionError}
        />
      )}

      {statsQuery.error && (
        <Alert
          type="error"
          showIcon
          message="Không thể tải dữ liệu duyệt tuần & thống kê Sổ đầu bài"
          description={formatFriendlyLessonLogError(statsQuery.error)}
          action={
            <Button size="small" type="primary" onClick={() => void statsQuery.refetch()}>
              Thử tải lại
            </Button>
          }
        />
      )}

      {stats && (
        <>
          <Row gutter={[12, 12]}>
            <Col xs={12} sm={8} lg={4}>
              <Card size="small" style={{ borderRadius: 8 }}>
                <Statistic
                  title="Tổng số tiết trong tuần"
                  value={stats.totalScheduledPeriods}
                />
              </Card>
            </Col>
            <Col xs={12} sm={8} lg={4}>
              <Card size="small" style={{ borderRadius: 8 }}>
                <Statistic
                  title="Đã ký sổ"
                  value={stats.totalSignedPeriods}
                  valueStyle={{ color: '#15803D' }}
                />
              </Card>
            </Col>
            <Col xs={12} sm={8} lg={4}>
              <Card size="small" style={{ borderRadius: 8 }}>
                <Statistic
                  title="Tiết chưa ghi"
                  value={stats.totalUnrecordedPeriods}
                  valueStyle={{
                    color: stats.totalUnrecordedPeriods > 0 ? '#DC2626' : '#15803D',
                  }}
                />
              </Card>
            </Col>
            <Col xs={12} sm={8} lg={4}>
              <Card size="small" style={{ borderRadius: 8 }}>
                <Statistic
                  title="Tiết dạy thay"
                  value={stats.totalSubstitutePeriods}
                  valueStyle={{ color: '#EA580C' }}
                />
              </Card>
            </Col>
            <Col xs={12} sm={8} lg={4}>
              <Card size="small" style={{ borderRadius: 8 }}>
                <Statistic
                  title="Tiết dạy bù"
                  value={stats.totalMakeupPeriods}
                  valueStyle={{ color: '#7C3AED' }}
                />
              </Card>
            </Col>
            <Col xs={12} sm={8} lg={4}>
              <Card size="small" style={{ borderRadius: 8 }}>
                <Statistic
                  title="Số lớp đã duyệt tuần"
                  value={stats.approvedClassCount}
                  suffix={`/ ${stats.totalClassCount}`}
                  valueStyle={{ color: '#173B5B' }}
                />
              </Card>
            </Col>
          </Row>

          {/* Danh sách yêu cầu mở khóa từ giáo viên */}
          <Card
            size="small"
            title={`Yêu cầu mở khóa từ giáo viên (${stats.unlockRequests.length})`}
            style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}
          >
            {stats.unlockRequests.length === 0 ? (
              <Typography.Text type="secondary">
                Hiện không có yêu cầu mở khóa tuần nào đang chờ xử lý.
              </Typography.Text>
            ) : (
              <Table<UnlockRequestDto>
                rowKey="id"
                size="small"
                pagination={false}
                scroll={{ x: 740 }}
                dataSource={stats.unlockRequests}
                columns={[
                  {
                    title: 'Lớp / Tuần',
                    key: 'classWeek',
                    width: 120,
                    render: (_, r) => (
                      <strong>
                        Lớp {r.className} · Tuần {r.weekNumber}
                      </strong>
                    ),
                  },
                  {
                    title: 'Giáo viên gửi yêu cầu',
                    dataIndex: 'requesterName',
                    width: 170,
                  },
                  {
                    title: 'Lý do xin chỉnh sửa',
                    dataIndex: 'reason',
                  },
                  {
                    title: 'Trạng thái',
                    dataIndex: 'status',
                    width: 165,
                    render: (st: UnlockRequestDto['status']) => (
                      <Tag color={getUnlockRequestStatusColor(st)}>
                        {getUnlockRequestStatusLabel(st)}
                      </Tag>
                    ),
                  },
                  ...(canApproveAndUnlock
                    ? [
                        {
                          title: 'Thao tác',
                          key: 'actions',
                          width: 215,
                          render: (_: unknown, r: UnlockRequestDto) =>
                            r.status === 'PENDING' ? (
                              <Space size={6} wrap>
                                <Button
                                  size="small"
                                  type="primary"
                                  icon={<Unlock size={13} />}
                                  loading={busyKey === `req-${r.id}`}
                                  onClick={() => void handleReviewUnlockRequest(r, 'APPROVED')}
                                >
                                  Chấp thuận
                                </Button>
                                <Button
                                  size="small"
                                  danger
                                  icon={<XCircle size={13} />}
                                  loading={busyKey === `req-${r.id}`}
                                  onClick={() => void handleReviewUnlockRequest(r, 'REJECTED')}
                                >
                                  Từ chối
                                </Button>
                              </Space>
                            ) : (
                              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                                {r.reviewedAt ? formatVnDateTime(r.reviewedAt) : 'Đã xử lý'}
                              </Typography.Text>
                            ),
                        },
                      ]
                    : []),
                ]}
              />
            )}
          </Card>

          {/* Bảng trạng thái duyệt khóa tuần của 12 lớp */}
          <Card
            size="small"
            title="Trạng thái duyệt khóa sổ đầu bài tuần theo Lớp"
            style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}
          >
            {stats.weekApprovals.length === 0 ? (
              <Empty description="Chưa có dữ liệu tổng hợp lớp trong tuần đang chọn." />
            ) : (
              <Table<WeekApprovalDto>
                rowKey="classId"
                size="small"
                pagination={false}
                scroll={{ x: 780 }}
                dataSource={stats.weekApprovals}
                columns={[
                  {
                    title: 'Lớp',
                    dataIndex: 'className',
                    width: 90,
                    render: (name: string) => <strong>Lớp {name}</strong>,
                  },
                  {
                    title: 'GV chủ nhiệm',
                    dataIndex: 'homeroomTeacherName',
                    width: 175,
                    render: (v: string | null | undefined) => v || '—',
                  },
                  {
                    title: 'Đã ký / Tổng tiết',
                    key: 'progress',
                    width: 130,
                    align: 'center',
                    render: (_, r) => (
                      <strong>
                        {r.signedPeriods} / {r.totalPeriods}
                      </strong>
                    ),
                  },
                  {
                    title: 'Chưa ghi',
                    dataIndex: 'unrecordedPeriods',
                    width: 95,
                    align: 'center',
                    render: (cnt: number) =>
                      cnt > 0 ? <Tag color="error">{cnt} tiết</Tag> : <Tag color="success">0</Tag>,
                  },
                  {
                    title: 'Dạy thay / Dạy bù',
                    key: 'subMakeup',
                    width: 140,
                    align: 'center',
                    render: (_, r) => `${r.substitutePeriods} thay · ${r.makeupPeriods} bù`,
                  },
                  {
                    title: 'Trạng thái tuần',
                    dataIndex: 'status',
                    width: 170,
                    render: (st: WeekApprovalDto['status']) => (
                      <Tag color={getWeekApprovalColor(st)}>{getWeekApprovalLabel(st)}</Tag>
                    ),
                  },
                  ...(canApproveAndUnlock
                    ? [
                        {
                          title: 'Điều hành',
                          key: 'manage',
                          width: 165,
                          render: (_: unknown, r: WeekApprovalDto) => {
                            const locked =
                              r.status === 'APPROVED' || r.status === 'UNLOCK_REQUESTED';
                            return locked ? (
                              <Popconfirm
                                title={`Mở khóa lại sổ đầu bài tuần ${r.weekNumber} của lớp ${r.className}?`}
                                onConfirm={() => void handleUnlockClassWeek(r)}
                              >
                                <Button
                                  size="small"
                                  icon={<Unlock size={13} />}
                                  loading={busyKey === `unlock-${r.classId}`}
                                  aria-label={`Mở khóa tuần lớp ${r.className}`}
                                >
                                  Mở khóa tuần
                                </Button>
                              </Popconfirm>
                            ) : (
                              <Popconfirm
                                title={`Duyệt và khóa sổ đầu bài tuần ${r.weekNumber} của lớp ${r.className}?`}
                                onConfirm={() => void handleApproveClassWeek(r)}
                              >
                                <Button
                                  size="small"
                                  type="primary"
                                  icon={<CheckCircle2 size={13} />}
                                  loading={busyKey === `approve-${r.classId}`}
                                  aria-label={`Duyệt tuần lớp ${r.className}`}
                                >
                                  Duyệt tuần
                                </Button>
                              </Popconfirm>
                            );
                          },
                        },
                      ]
                    : []),
                ]}
              />
            )}
          </Card>

          {/* Thống kê chi tiết theo Giáo viên & theo Lớp */}
          <Card size="small" style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}>
            <Tabs
              items={[
                {
                  key: 'by-teacher',
                  label: `Thống kê theo Giáo viên (${stats.byTeacher.length})`,
                  children: (
                    <Table<LessonLogTeacherStatDto>
                      rowKey="teacherId"
                      size="small"
                      pagination={{ pageSize: 10, showSizeChanger: false }}
                      scroll={{ x: 680 }}
                      dataSource={stats.byTeacher}
                      columns={[
                        {
                          title: 'Giáo viên',
                          dataIndex: 'teacherName',
                          render: (name: string) => <strong>{name}</strong>,
                        },
                        {
                          title: 'Tổ chuyên môn',
                          dataIndex: 'departmentName',
                          render: (d: string | null | undefined) => d || '—',
                        },
                        {
                          title: 'Tổng tiết TKB',
                          dataIndex: 'scheduledPeriods',
                          align: 'center',
                          width: 120,
                        },
                        {
                          title: 'Đã ký sổ',
                          dataIndex: 'signedPeriods',
                          align: 'center',
                          width: 110,
                        },
                        {
                          title: 'Tiết chưa ghi',
                          dataIndex: 'unrecordedPeriods',
                          align: 'center',
                          width: 120,
                          render: (cnt: number) =>
                            cnt > 0 ? (
                              <Tag color="error">{cnt} tiết</Tag>
                            ) : (
                              <Tag color="success">Đủ</Tag>
                            ),
                        },
                        {
                          title: 'Dạy thay',
                          dataIndex: 'substitutePeriods',
                          align: 'center',
                          width: 100,
                        },
                        {
                          title: 'Dạy bù',
                          dataIndex: 'makeupPeriods',
                          align: 'center',
                          width: 100,
                        },
                      ]}
                    />
                  ),
                },
                {
                  key: 'by-class',
                  label: `Thống kê theo Lớp (${stats.byClass.length})`,
                  children: (
                    <Table<LessonLogClassStatDto>
                      rowKey="classId"
                      size="small"
                      pagination={false}
                      scroll={{ x: 680 }}
                      dataSource={stats.byClass}
                      columns={[
                        {
                          title: 'Lớp',
                          dataIndex: 'className',
                          render: (name: string) => <strong>Lớp {name}</strong>,
                        },
                        {
                          title: 'GV chủ nhiệm',
                          dataIndex: 'homeroomTeacherName',
                          render: (v: string | null | undefined) => v || '—',
                        },
                        {
                          title: 'Tổng tiết',
                          dataIndex: 'scheduledPeriods',
                          align: 'center',
                        },
                        {
                          title: 'Đã ký',
                          dataIndex: 'signedPeriods',
                          align: 'center',
                        },
                        {
                          title: 'Chưa ghi',
                          dataIndex: 'unrecordedPeriods',
                          align: 'center',
                          render: (cnt: number) =>
                            cnt > 0 ? <Tag color="error">{cnt}</Tag> : <Tag color="success">0</Tag>,
                        },
                        {
                          title: 'Dạy thay',
                          dataIndex: 'substitutePeriods',
                          align: 'center',
                        },
                        {
                          title: 'Dạy bù',
                          dataIndex: 'makeupPeriods',
                          align: 'center',
                        },
                      ]}
                    />
                  ),
                },
              ]}
            />
          </Card>
        </>
      )}
    </Space>
  );
};
