import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Col,
  Empty,
  Form,
  Input,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Spin,
  Statistic,
  Table,
  Tabs,
  Tag,
  Typography,
  message,
} from 'antd';
import {
  Bell,
  Bot,
  CalendarCheck,
  CalendarRange,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Link2,
  Plus,
  Send,
  Users,
  Wallet,
} from 'lucide-react';
import { useAuth } from '@/context/useAuth';
import { exportStudentReportCardPdf } from '@/features/diem/excelTransfer';
import type { LeaveInput, LeaveRequest } from '@/types/attendance';
import { taiKhoanHsPhApi } from './api';
import {
  ATTENDANCE_STATUS_LABELS,
  LEAVE_STATUS_COLORS,
  LEAVE_STATUS_LABELS,
  LEAVE_TYPE_LABELS,
  LINK_STATUS_COLORS,
  LINK_STATUS_LABELS,
  RELATIONSHIP_OPTIONS,
  SESSION_TYPE_LABELS,
  TT22_LEVEL_COLORS,
  formatCurrencyVnd,
  formatDateVn,
  formatGender,
  formatRelationship,
  formatTt22LevelLabel,
  todayIsoVietnam,
} from './labels';
import type { GuardianLinkRequestPayload } from './types';

const DAY_LABELS: Record<number, string> = {
  2: 'Thứ 2',
  3: 'Thứ 3',
  4: 'Thứ 4',
  5: 'Thứ 5',
  6: 'Thứ 6',
  7: 'Thứ 7',
};

const FEE_STATUS_LABELS: Record<string, string> = {
  PAID: 'Đã hoàn thành',
  PARTIAL: 'Đã nộp một phần',
  UNPAID: 'Chưa nộp',
  OVERDUE: 'Quá hạn',
  WAIVED: 'Được miễn 100%',
};

interface ParentMyChildrenDashboardProps {
  embedded?: boolean;
}

export const ParentMyChildrenDashboard: React.FC<ParentMyChildrenDashboardProps> = ({
  embedded = false,
}) => {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [selectedStudentId, setSelectedStudentId] = useState<number | undefined>(undefined);
  const [activeTab, setActiveTab] = useState<string>('leaves');
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [leaveForm] = Form.useForm<LeaveInput>();
  const [linkForm] = Form.useForm<GuardianLinkRequestPayload>();

  const childrenQuery = useQuery({
    queryKey: ['m13', 'guardian-children', user?.id],
    queryFn: () => taiKhoanHsPhApi.getMyChildren(),
  });

  const myLinksQuery = useQuery({
    queryKey: ['m13', 'guardian-my-links', user?.id],
    queryFn: () => taiKhoanHsPhApi.getMyGuardianLinks(),
  });

  const children = useMemo(() => childrenQuery.data ?? [], [childrenQuery.data]);
  const activeChild = useMemo(() => {
    if (children.length === 0) return undefined;
    return children.find((c) => c.studentId === selectedStudentId) ?? children[0];
  }, [children, selectedStudentId]);

  const studentId = activeChild?.studentId;

  const overviewQuery = useQuery({
    queryKey: ['m13', 'child-overview', studentId],
    queryFn: () => taiKhoanHsPhApi.getChildOverview(studentId!),
    enabled: !!studentId,
  });

  const leavesQuery = useQuery({
    queryKey: ['m13', 'child-leaves', studentId],
    queryFn: () => taiKhoanHsPhApi.getChildLeaveRequests(studentId!),
    enabled: !!studentId && activeTab === 'leaves',
  });

  const attendanceQuery = useQuery({
    queryKey: ['m13', 'child-attendance', studentId],
    queryFn: () => taiKhoanHsPhApi.getChildAttendanceRecords(studentId!),
    enabled: !!studentId && activeTab === 'attendance',
  });

  const gradesQuery = useQuery({
    queryKey: ['m13', 'child-grades', studentId],
    queryFn: () => taiKhoanHsPhApi.getChildPublishedGrades(studentId!),
    enabled: !!studentId && activeTab === 'grades',
  });

  const timetableQuery = useQuery({
    queryKey: ['m13', 'child-timetable', studentId, overviewQuery.data?.currentTermId],
    queryFn: () =>
      taiKhoanHsPhApi.getChildTimetable(studentId!, overviewQuery.data?.currentTermId),
    enabled: !!studentId && activeTab === 'timetable',
  });

  const examsQuery = useQuery({
    queryKey: ['m13', 'child-exams', studentId],
    queryFn: () => taiKhoanHsPhApi.getChildExams(studentId!),
    enabled: !!studentId && activeTab === 'exams',
  });

  const feesQuery = useQuery({
    queryKey: ['m13', 'child-fees', studentId],
    queryFn: () => taiKhoanHsPhApi.getChildFees(studentId!),
    enabled: !!studentId && activeTab === 'fees',
  });

  const createLeaveMutation = useMutation({
    mutationFn: (payload: LeaveInput) =>
      taiKhoanHsPhApi.createLeaveRequest({
        ...payload,
        reason: payload.reason.trim(),
      }),
    onSuccess: () => {
      setLeaveModalOpen(false);
      leaveForm.resetFields();
      void queryClient.invalidateQueries({ queryKey: ['m13', 'child-leaves'] });
      void queryClient.invalidateQueries({ queryKey: ['m13', 'child-overview'] });
      void message.success('Đã gửi đơn xin nghỉ cho giáo viên chủ nhiệm.');
    },
    onError: (err: Error) => {
      void message.error(err.message);
    },
  });

  const cancelLeaveMutation = useMutation({
    mutationFn: (id: number) => taiKhoanHsPhApi.cancelLeaveRequest(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['m13', 'child-leaves'] });
      void queryClient.invalidateQueries({ queryKey: ['m13', 'child-overview'] });
      void message.success('Đã hủy đơn xin nghỉ chờ duyệt.');
    },
    onError: (err: Error) => {
      void message.error(err.message);
    },
  });

  const requestLinkMutation = useMutation({
    mutationFn: (payload: GuardianLinkRequestPayload) =>
      taiKhoanHsPhApi.requestGuardianLink({
        studentCode: payload.studentCode.trim().toUpperCase(),
        studentDateOfBirth: payload.studentDateOfBirth,
        relationship: payload.relationship,
      }),
    onSuccess: (created) => {
      setLinkModalOpen(false);
      linkForm.resetFields();
      void queryClient.invalidateQueries({ queryKey: ['m13', 'guardian-children'] });
      void queryClient.invalidateQueries({ queryKey: ['m13', 'guardian-my-links'] });
      if (created.status === 'VERIFIED') {
        void message.success(
          'Số điện thoại khớp hồ sơ gia đình — liên kết con đã được xác nhận ngay.'
        );
      } else {
        void message.success(
          'Đã gửi yêu cầu liên kết con. Giáo viên chủ nhiệm sẽ kiểm tra và xác nhận.'
        );
      }
    },
    onError: (err: Error) => {
      void message.error(err.message);
    },
  });

  const openLeaveModal = () => {
    if (!activeChild) return;
    const today = todayIsoVietnam();
    leaveForm.setFieldsValue({
      studentId: activeChild.studentId,
      requestType: 'ABSENCE',
      sessionType: 'ALL_DAY',
      fromDate: today,
      toDate: today,
      reason: '',
    });
    setLeaveModalOpen(true);
  };

  const overview = overviewQuery.data;
  const pendingLinks = (myLinksQuery.data ?? []).filter((l) => l.status === 'PENDING');

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      {/* Header & Bộ chọn con */}
      <Card
        style={{
          borderRadius: 8,
          border: '1px solid #D9E1EA',
          background: embedded ? '#FFFFFF' : 'linear-gradient(180deg, #F8FBFF 0%, #FFFFFF 100%)',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 16,
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Users size={20} color="#173B5B" />
              <Typography.Title level={embedded ? 4 : 3} style={{ margin: 0, color: '#173B5B' }}>
                Cổng theo dõi Con tôi
              </Typography.Title>
              {children.length > 1 && (
                <Tag color="blue">{children.length} con đã liên kết</Tag>
              )}
            </div>
            <Typography.Text type="secondary">
              Theo dõi điểm đã công bố, chuyên cần, thời khóa biểu, lịch thi, khoản thu và gửi đơn xin nghỉ trực tiếp cho GVCN.
            </Typography.Text>
          </div>

          <Space wrap>
            {children.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Typography.Text strong style={{ color: '#173B5B' }}>
                  Chọn con:
                </Typography.Text>
                <Select
                  aria-label="Chọn con"
                  style={{ minWidth: 260 }}
                  value={studentId}
                  onChange={(val) => setSelectedStudentId(val)}
                  options={children.map((c) => ({
                    value: c.studentId,
                    label: `${c.fullName} — Lớp ${c.className ?? '—'} (${c.studentCode})`,
                  }))}
                />
              </div>
            )}
            <Button
              icon={<Link2 size={15} />}
              onClick={() => {
                linkForm.setFieldsValue({ relationship: 'MOTHER' });
                setLinkModalOpen(true);
              }}
            >
              Liên kết thêm con
            </Button>
          </Space>
        </div>
      </Card>

      {childrenQuery.error && (
        <Alert
          type="error"
          showIcon
          message="Không tải được danh sách con đã liên kết"
          description={(childrenQuery.error as Error).message}
        />
      )}

      {pendingLinks.length > 0 && (
        <Alert
          type="warning"
          showIcon
          message={`Bạn đang có ${pendingLinks.length} yêu cầu liên kết con đang chờ giáo viên chủ nhiệm xác nhận.`}
          description="Thông tin chi tiết học sinh chỉ được mở sau khi giáo viên chủ nhiệm hoặc Giáo vụ xác nhận liên kết."
        />
      )}

      {childrenQuery.isPending ? (
        <Card>
          <div style={{ textAlign: 'center', padding: '32px 0' }}>
            <Spin />
          </div>
        </Card>
      ) : !activeChild ? (
        <Card>
          <Empty
            description={
              <span>
                Chưa có học sinh nào được xác nhận liên kết với tài khoản phụ huynh này.
              </span>
            }
          >
            <Button
              type="primary"
              icon={<Plus size={16} />}
              onClick={() => {
                linkForm.setFieldsValue({ relationship: 'MOTHER' });
                setLinkModalOpen(true);
              }}
            >
              Gửi yêu cầu liên kết bằng Mã HS & Ngày sinh
            </Button>
          </Empty>

          {(myLinksQuery.data?.length ?? 0) > 0 && (
            <div style={{ marginTop: 24 }}>
              <Typography.Title level={5}>Trạng thái yêu cầu liên kết đã gửi</Typography.Title>
              <Table
                size="small"
                rowKey="id"
                pagination={false}
                scroll={{ x: 520 }}
                dataSource={myLinksQuery.data}
                columns={[
                  {
                    title: 'Học sinh',
                    render: (_, r) =>
                      r.status === 'VERIFIED'
                        ? `${r.studentName ?? '—'} (${r.studentCode ?? '—'})`
                        : 'Ẩn đến khi được xác nhận',
                  },
                  {
                    title: 'Quan hệ',
                    render: (_, r) => formatRelationship(r.relationship),
                  },
                  {
                    title: 'Trạng thái',
                    render: (_, r) => (
                      <Tag color={LINK_STATUS_COLORS[r.status] ?? 'default'}>
                        {LINK_STATUS_LABELS[r.status] ?? r.status}
                      </Tag>
                    ),
                  },
                  {
                    title: 'Ghi chú',
                    dataIndex: 'verificationNotes',
                    render: (v: string | null) => v || '—',
                  },
                ]}
              />
            </div>
          )}
        </Card>
      ) : (
        <>
          {/* Thẻ thông tin con đang chọn */}
          <Card
            style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}
            title={
              <Space wrap>
                <GraduationCap size={18} color="#173B5B" />
                <span>{activeChild.fullName}</span>
                <Tag color="geekblue">{activeChild.studentCode}</Tag>
                {activeChild.className && <Tag color="blue">Lớp {activeChild.className}</Tag>}
                <Tag>{formatRelationship(activeChild.relationship)}</Tag>
              </Space>
            }
            extra={
              <Button type="primary" icon={<Send size={15} />} onClick={openLeaveModal}>
                Gửi đơn xin nghỉ học
              </Button>
            }
          >
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 20,
                fontSize: 13,
                color: '#334155',
                marginBottom: 16,
              }}
            >
              <span>
                <strong>Ngày sinh:</strong> {formatDateVn(activeChild.dateOfBirth)}
              </span>
              <span>
                <strong>Giới tính:</strong> {formatGender(activeChild.gender)}
              </span>
              <span>
                <strong>GV chủ nhiệm:</strong> {activeChild.homeroomTeacherName || 'Đang cập nhật'}
              </span>
              {overview?.currentTermName && (
                <span>
                  <strong>Học kỳ hiện tại:</strong> {overview.currentTermName}
                </span>
              )}
            </div>

            {overviewQuery.error && (
              <Alert
                type="error"
                showIcon
                style={{ marginBottom: 16 }}
                message="Không tải được bảng tổng hợp nhanh"
                description={(overviewQuery.error as Error).message}
              />
            )}

            <Row gutter={[12, 12]}>
              <Col xs={12} sm={8} lg={4}>
                <Card size="small" style={{ height: '100%' }}>
                  <Statistic
                    title="Điểm TB công bố"
                    value={
                      overview?.grades.averageScore != null
                        ? overview.grades.averageScore.toFixed(1)
                        : '—'
                    }
                    suffix={
                      overview ? `(${overview.grades.publishedSubjectsCount} môn)` : undefined
                    }
                    valueStyle={{ fontSize: 18, color: '#173B5B' }}
                  />
                  <div style={{ marginTop: 6 }}>
                    <Tag
                      color={
                        TT22_LEVEL_COLORS[overview?.grades.learningResult ?? ''] ?? 'default'
                      }
                    >
                      HT: {formatTt22LevelLabel(overview?.grades.learningResult)}
                    </Tag>
                    <Tag
                      color={
                        TT22_LEVEL_COLORS[overview?.grades.conductResult ?? ''] ?? 'default'
                      }
                    >
                      RL: {formatTt22LevelLabel(overview?.grades.conductResult)}
                    </Tag>
                  </div>
                </Card>
              </Col>

              <Col xs={12} sm={8} lg={4}>
                <Card size="small" style={{ height: '100%' }}>
                  <Statistic
                    title="Số buổi vắng"
                    value={overview?.attendance.totalAbsenceCount ?? 0}
                    suffix="buổi"
                    valueStyle={{
                      fontSize: 18,
                      color:
                        (overview?.attendance.unexcusedAbsenceCount ?? 0) > 0
                          ? '#DC2626'
                          : '#15803D',
                    }}
                  />
                  <div style={{ fontSize: 12, color: '#64748B', marginTop: 4 }}>
                    CP: {overview?.attendance.excusedAbsenceCount ?? 0} · KP:{' '}
                    {overview?.attendance.unexcusedAbsenceCount ?? 0} · Trễ:{' '}
                    {overview?.attendance.lateCount ?? 0}
                  </div>
                </Card>
              </Col>

              <Col xs={12} sm={8} lg={4}>
                <Card size="small" style={{ height: '100%' }}>
                  <Statistic
                    title="Lịch thi tập trung"
                    value={overview?.exams.upcomingCount ?? 0}
                    suffix="môn"
                    valueStyle={{ fontSize: 18, color: '#0B57D0' }}
                  />
                  <div style={{ fontSize: 12, color: '#64748B', marginTop: 4 }}>
                    SBD: <strong>{overview?.exams.registrationNo || '—'}</strong>
                    {overview?.exams.nextExamDate
                      ? ` · ${formatDateVn(overview.exams.nextExamDate)}`
                      : ''}
                  </div>
                </Card>
              </Col>

              <Col xs={12} sm={8} lg={4}>
                <Card size="small" style={{ height: '100%' }}>
                  <Statistic
                    title="Khoản thu còn lại"
                    value={formatCurrencyVnd(overview?.fees.remainingVnd ?? 0)}
                    valueStyle={{
                      fontSize: 16,
                      color:
                        (overview?.fees.remainingVnd ?? 0) > 0 ? '#D97706' : '#15803D',
                    }}
                  />
                  <div style={{ fontSize: 12, color: '#64748B', marginTop: 4 }}>
                    Đã nộp: {formatCurrencyVnd(overview?.fees.totalPaidVnd ?? 0)}
                  </div>
                </Card>
              </Col>

              <Col xs={12} sm={8} lg={4}>
                <Card size="small" style={{ height: '100%' }}>
                  <Statistic
                    title="Đơn xin nghỉ"
                    value={overview?.leaveRequests.pendingCount ?? 0}
                    suffix="chờ duyệt"
                    valueStyle={{ fontSize: 18, color: '#B45309' }}
                  />
                  <div style={{ fontSize: 12, color: '#64748B', marginTop: 4 }}>
                    Đã duyệt: {overview?.leaveRequests.approvedCount ?? 0} · Từ chối:{' '}
                    {overview?.leaveRequests.rejectedCount ?? 0}
                  </div>
                </Card>
              </Col>

              <Col xs={12} sm={8} lg={4}>
                <Card size="small" style={{ height: '100%' }}>
                  <Statistic
                    title="Thông báo mới"
                    value={overview?.unreadNotificationsCount ?? 0}
                    suffix="chưa đọc"
                    valueStyle={{ fontSize: 18, color: '#173B5B' }}
                  />
                  <div style={{ marginTop: 4 }}>
                    <Link to="/portal/thong-bao" style={{ fontSize: 12, fontWeight: 600 }}>
                      Mở hộp thông báo →
                    </Link>
                  </div>
                </Card>
              </Col>
            </Row>

            {/* Lối tắt đầy đủ các phân hệ theo con */}
            <div style={{ marginTop: 16, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <Link to={`/portal/hoc-ba/${activeChild.studentId}`}>
                <Button size="small" icon={<FileSpreadsheet size={14} />}>
                  Học bạ đầy đủ
                </Button>
              </Link>
              <Link to="/portal/thoi-khoa-bieu">
                <Button size="small" icon={<CalendarRange size={14} />}>
                  Thời khóa biểu
                </Button>
              </Link>
              <Link to="/portal/diem-danh">
                <Button size="small" icon={<CalendarCheck size={14} />}>
                  Chuyên cần & Đơn nghỉ
                </Button>
              </Link>
              <Link to="/portal/ky-thi">
                <Button size="small" icon={<FileCheck2 size={14} />}>
                  Phiếu báo dự thi
                </Button>
              </Link>
              <Link to="/portal/khoan-thu">
                <Button size="small" icon={<Wallet size={14} />}>
                  Khoản thu & Biên lai
                </Button>
              </Link>
              <Link to="/portal/thong-bao">
                <Button size="small" icon={<Bell size={14} />}>
                  Thông báo
                </Button>
              </Link>
              <Link to="/portal/tro-ly-ai">
                <Button size="small" icon={<Bot size={14} />}>
                  Hỏi Trợ lý AI về con tôi
                </Button>
              </Link>
            </div>
          </Card>

          {/* Bảng chi tiết theo từng mục cho con đang chọn */}
          <Card style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}>
            <Tabs
              activeKey={activeTab}
              onChange={setActiveTab}
              items={[
                {
                  key: 'leaves',
                  label: 'Đơn xin nghỉ phép',
                  children: (
                    <Space direction="vertical" style={{ width: '100%' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                        <Typography.Text type="secondary">
                          Đơn gửi sẽ chuyển trực tiếp tới giáo viên chủ nhiệm lớp {activeChild.className ?? ''}.
                        </Typography.Text>
                        <Button type="primary" size="small" icon={<Plus size={14} />} onClick={openLeaveModal}>
                          Tạo đơn xin nghỉ mới
                        </Button>
                      </div>
                      {leavesQuery.error && (
                        <Alert type="error" showIcon message={(leavesQuery.error as Error).message} />
                      )}
                      <Table<LeaveRequest>
                        rowKey="id"
                        size="small"
                        loading={leavesQuery.isPending}
                        dataSource={leavesQuery.data?.items ?? []}
                        scroll={{ x: 640 }}
                        pagination={false}
                        locale={{ emptyText: 'Chưa có đơn xin nghỉ nào của học sinh này' }}
                        columns={[
                          {
                            title: 'Từ ngày',
                            render: (_, r) => formatDateVn(r.fromDate),
                          },
                          {
                            title: 'Đến ngày',
                            render: (_, r) => formatDateVn(r.toDate),
                          },
                          {
                            title: 'Loại & Buổi',
                            render: (_, r) =>
                              `${LEAVE_TYPE_LABELS[r.requestType] ?? r.requestType} (${SESSION_TYPE_LABELS[r.sessionType] ?? r.sessionType})`,
                          },
                          {
                            title: 'Lý do',
                            dataIndex: 'reason',
                          },
                          {
                            title: 'Trạng thái',
                            render: (_, r) => (
                              <Tag color={LEAVE_STATUS_COLORS[r.status] ?? 'default'}>
                                {LEAVE_STATUS_LABELS[r.status] ?? r.status}
                              </Tag>
                            ),
                          },
                          {
                            title: 'Phản hồi GVCN',
                            dataIndex: 'reviewNotes',
                            render: (v: string | null) => v || '—',
                          },
                          {
                            title: 'Thao tác',
                            render: (_, r) =>
                              r.status === 'PENDING' ? (
                                <Popconfirm
                                  title="Hủy đơn xin nghỉ này?"
                                  okText="Hủy đơn"
                                  cancelText="Giữ lại"
                                  onConfirm={() => cancelLeaveMutation.mutate(r.id)}
                                >
                                  <Button
                                    size="small"
                                    danger
                                    loading={cancelLeaveMutation.isPending}
                                  >
                                    Hủy đơn
                                  </Button>
                                </Popconfirm>
                              ) : (
                                '—'
                              ),
                          },
                        ]}
                      />
                    </Space>
                  ),
                },
                {
                  key: 'grades',
                  label: 'Điểm đã công bố',
                  children: (
                    <Space direction="vertical" style={{ width: '100%' }}>
                      <Alert
                        type="info"
                        showIcon
                        message="Chỉ hiển thị kết quả từ các sổ điểm đã được nhà trường công bố chính thức theo Thông tư 22/2021/TT-BGDĐT."
                        action={
                          studentId ? (
                            <Button
                              size="small"
                              type="primary"
                              icon={<FileText size={14} />}
                              loading={exportingPdf}
                              onClick={async () => {
                                if (exportingPdf) return;
                                setExportingPdf(true);
                                try {
                                  const { filename } = await exportStudentReportCardPdf(
                                    studentId,
                                    overviewQuery.data?.currentTermId ?? undefined
                                  );
                                  void message.success(`Đã tải phiếu báo điểm: ${filename}`);
                                } catch (err) {
                                  void message.error(
                                    err instanceof Error
                                      ? err.message
                                      : 'Không thể xuất phiếu báo điểm PDF.'
                                  );
                                } finally {
                                  setExportingPdf(false);
                                }
                              }}
                            >
                              Xuất phiếu điểm (PDF)
                            </Button>
                          ) : undefined
                        }
                      />
                      {gradesQuery.error && (
                        <Alert type="error" showIcon message={(gradesQuery.error as Error).message} />
                      )}
                      <Table
                        rowKey={(r, idx) => `${r.subjectId ?? r.subjectName ?? 'sub'}-${idx}`}
                        size="small"
                        loading={gradesQuery.isPending}
                        dataSource={gradesQuery.data ?? []}
                        scroll={{ x: 560 }}
                        pagination={false}
                        locale={{ emptyText: 'Chưa có sổ điểm công bố trong học kỳ hiện tại' }}
                        columns={[
                          {
                            title: 'Môn học',
                            render: (_, r) => r.subjectName || r.subjectId || '—',
                          },
                          {
                            title: 'Giữa kỳ',
                            render: (_, r) => (r.gkScore != null ? String(r.gkScore) : '—'),
                          },
                          {
                            title: 'Cuối kỳ',
                            render: (_, r) => (r.ckScore != null ? String(r.ckScore) : '—'),
                          },
                          {
                            title: 'ĐTB môn',
                            render: (_, r) => {
                              const val = r.termAverage ?? r.yearAverage ?? r.average;
                              return val != null ? <strong>{String(val)}</strong> : '—';
                            },
                          },
                        ]}
                      />
                    </Space>
                  ),
                },
                {
                  key: 'attendance',
                  label: 'Chuyên cần gần đây',
                  children: (
                    <Space direction="vertical" style={{ width: '100%' }}>
                      {attendanceQuery.error && (
                        <Alert type="error" showIcon message={(attendanceQuery.error as Error).message} />
                      )}
                      <Table
                        rowKey="id"
                        size="small"
                        loading={attendanceQuery.isPending}
                        dataSource={attendanceQuery.data?.items ?? []}
                        scroll={{ x: 560 }}
                        pagination={false}
                        locale={{ emptyText: 'Chưa có dữ liệu điểm danh gần đây' }}
                        columns={[
                          {
                            title: 'Ngày',
                            render: (_, r) => formatDateVn(r.sessionDate),
                          },
                          {
                            title: 'Buổi',
                            render: (_, r) =>
                              SESSION_TYPE_LABELS[r.sessionType] ?? r.sessionType,
                          },
                          {
                            title: 'Trạng thái',
                            render: (_, r) => (
                              <Tag
                                color={
                                  r.status === 'PRESENT'
                                    ? 'green'
                                    : r.status === 'UNEXCUSED_ABSENCE'
                                      ? 'red'
                                      : r.status === 'EXCUSED_ABSENCE'
                                        ? 'gold'
                                        : 'blue'
                                }
                              >
                                {ATTENDANCE_STATUS_LABELS[r.status ?? ''] ?? 'Chưa ghi nhận'}
                              </Tag>
                            ),
                          },
                          {
                            title: 'Ghi chú / Lý do',
                            dataIndex: 'reason',
                            render: (v: string | null) => v || '—',
                          },
                        ]}
                      />
                    </Space>
                  ),
                },
                {
                  key: 'timetable',
                  label: 'Thời khóa biểu',
                  children: (
                    <Space direction="vertical" style={{ width: '100%' }}>
                      {timetableQuery.error && (
                        <Alert type="error" showIcon message={(timetableQuery.error as Error).message} />
                      )}
                      <Table
                        rowKey={(r, idx) =>
                          `${r.dayOfWeek ?? 0}-${r.periodNumber ?? r.period ?? idx}-${idx}`
                        }
                        size="small"
                        loading={timetableQuery.isPending}
                        dataSource={timetableQuery.data ?? []}
                        scroll={{ x: 520 }}
                        pagination={false}
                        locale={{ emptyText: 'Chưa có thời khóa biểu công bố cho học kỳ này' }}
                        columns={[
                          {
                            title: 'Thứ',
                            render: (_, r) =>
                              r.dayOfWeek ? (DAY_LABELS[r.dayOfWeek] ?? `Thứ ${r.dayOfWeek}`) : '—',
                          },
                          {
                            title: 'Tiết',
                            render: (_, r) => r.periodNumber ?? r.period ?? '—',
                          },
                          {
                            title: 'Môn học',
                            render: (_, r) => r.subjectName || r.subjectId || '—',
                          },
                          {
                            title: 'Giáo viên',
                            render: (_, r) => r.teacherName || '—',
                          },
                        ]}
                      />
                    </Space>
                  ),
                },
                {
                  key: 'exams',
                  label: 'Lịch thi & Phòng thi',
                  children: (
                    <Space direction="vertical" style={{ width: '100%' }}>
                      {examsQuery.error && (
                        <Alert type="error" showIcon message={(examsQuery.error as Error).message} />
                      )}
                      <Table
                        rowKey={(r, idx) =>
                          `${r.examSessionId ?? 'ex'}-${r.subjectId ?? r.subjectName ?? idx}-${idx}`
                        }
                        size="small"
                        loading={examsQuery.isPending}
                        dataSource={examsQuery.data ?? []}
                        scroll={{ x: 560 }}
                        pagination={false}
                        locale={{ emptyText: 'Chưa có lịch thi tập trung sắp tới' }}
                        columns={[
                          {
                            title: 'Kỳ thi / Môn',
                            render: (_, r) =>
                              [r.sessionName, r.subjectName || r.subjectId]
                                .filter(Boolean)
                                .join(' — ') || '—',
                          },
                          {
                            title: 'Ngày thi',
                            render: (_, r) => formatDateVn(r.examDate),
                          },
                          {
                            title: 'Giờ thi',
                            render: (_, r) =>
                              r.startTime
                                ? `${r.startTime}${r.endTime ? ` – ${r.endTime}` : ''}`
                                : '—',
                          },
                          {
                            title: 'Phòng thi',
                            render: (_, r) => r.roomName || r.roomCode || '—',
                          },
                          {
                            title: 'SBD',
                            render: (_, r) => (
                              <strong>{r.registrationNo || overview?.exams.registrationNo || '—'}</strong>
                            ),
                          },
                        ]}
                      />
                    </Space>
                  ),
                },
                {
                  key: 'fees',
                  label: 'Khoản thu',
                  children: (
                    <Space direction="vertical" style={{ width: '100%' }}>
                      <Alert
                        type="info"
                        showIcon
                        message="Học phí công lập được miễn 100% (0 đ) theo Nghị quyết 217/2025/QH15; các khoản thu dịch vụ/BHYT theo Nghị định 238/2025/NĐ-CP chỉ phục vụ theo dõi nội bộ."
                      />
                      {feesQuery.error && (
                        <Alert type="error" showIcon message={(feesQuery.error as Error).message} />
                      )}
                      <Table
                        rowKey={(r, idx) => String(r.id ?? r.invoiceCode ?? idx)}
                        size="small"
                        loading={feesQuery.isPending}
                        dataSource={feesQuery.data ?? []}
                        scroll={{ x: 560 }}
                        pagination={false}
                        locale={{ emptyText: 'Chưa có phiếu thu nào cho học sinh này' }}
                        columns={[
                          {
                            title: 'Mã phiếu',
                            render: (_, r) => r.invoiceCode || `#${r.id ?? '—'}`,
                          },
                          {
                            title: 'Tổng phải nộp',
                            render: (_, r) =>
                              formatCurrencyVnd(r.totalPayableVnd ?? r.totalAmountVnd ?? 0),
                          },
                          {
                            title: 'Đã nộp',
                            render: (_, r) => formatCurrencyVnd(r.paidAmountVnd ?? 0),
                          },
                          {
                            title: 'Còn lại',
                            render: (_, r) => formatCurrencyVnd(r.remainingVnd ?? 0),
                          },
                          {
                            title: 'Trạng thái',
                            render: (_, r) => (
                              <Tag color={r.status === 'PAID' || r.status === 'WAIVED' ? 'green' : 'gold'}>
                                {FEE_STATUS_LABELS[r.status ?? ''] ?? r.status ?? '—'}
                              </Tag>
                            ),
                          },
                        ]}
                      />
                    </Space>
                  ),
                },
              ]}
            />
          </Card>
        </>
      )}

      {/* Modal gửi đơn xin nghỉ */}
      <Modal
        open={leaveModalOpen}
        title={`Gửi đơn xin nghỉ học — ${activeChild?.fullName ?? ''}`}
        onCancel={() => {
          if (!createLeaveMutation.isPending) setLeaveModalOpen(false);
        }}
        footer={null}
        destroyOnHidden
      >
        <Form
          form={leaveForm}
          layout="vertical"
          onFinish={(values) => {
            if (!createLeaveMutation.isPending) {
              createLeaveMutation.mutate(values);
            }
          }}
        >
          <Form.Item name="studentId" hidden rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item
            name="requestType"
            label="Loại đơn"
            rules={[{ required: true, message: 'Vui lòng chọn loại đơn' }]}
          >
            <Select
              options={[
                { value: 'ABSENCE', label: 'Xin nghỉ học' },
                { value: 'LATE', label: 'Xin đi trễ' },
              ]}
            />
          </Form.Item>
          <Row gutter={12}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="fromDate"
                label="Từ ngày"
                rules={[{ required: true, message: 'Vui lòng chọn từ ngày' }]}
              >
                <Input type="date" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                name="toDate"
                label="Đến ngày"
                dependencies={['fromDate']}
                rules={[
                  { required: true, message: 'Vui lòng chọn đến ngày' },
                  ({ getFieldValue }) => ({
                    validator(_, val?: string) {
                      const fromVal = getFieldValue('fromDate') as string | undefined;
                      if (!val || !fromVal) return Promise.resolve();
                      if (val < fromVal) {
                        return Promise.reject(new Error('Đến ngày không được nhỏ hơn Từ ngày'));
                      }
                      return Promise.resolve();
                    },
                  }),
                ]}
              >
                <Input type="date" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item
            name="sessionType"
            label="Buổi"
            rules={[{ required: true, message: 'Vui lòng chọn buổi' }]}
          >
            <Select
              options={[
                { value: 'ALL_DAY', label: 'Cả ngày' },
                { value: 'MORNING', label: 'Buổi sáng' },
                { value: 'AFTERNOON', label: 'Buổi chiều' },
              ]}
            />
          </Form.Item>
          <Form.Item
            name="reason"
            label="Lý do xin nghỉ"
            rules={[
              { required: true, whitespace: true, message: 'Vui lòng nhập lý do xin nghỉ' },
            ]}
          >
            <Input.TextArea rows={3} maxLength={2000} placeholder="Ví dụ: Em bị sốt, gia đình đưa đi khám bệnh" />
          </Form.Item>
          <Button
            type="primary"
            htmlType="submit"
            loading={createLeaveMutation.isPending}
            block
          >
            Gửi đơn cho GVCN
          </Button>
        </Form>
      </Modal>

      {/* Modal gửi yêu cầu liên kết thêm con — CHỈ dùng Mã HS + Ngày sinh (KHÔNG dùng ID nội bộ) */}
      <Modal
        open={linkModalOpen}
        title="Gửi yêu cầu liên kết con"
        onCancel={() => {
          if (!requestLinkMutation.isPending) setLinkModalOpen(false);
        }}
        footer={null}
        destroyOnHidden
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="Nhập Mã học sinh và Ngày sinh của con theo hồ sơ nhà trường. Nếu SĐT tài khoản của bạn đã có trong hồ sơ gia đình, liên kết sẽ tự xác nhận ngay; nếu chưa có, yêu cầu sẽ chuyển tới GVCN xác nhận."
        />
        <Form
          form={linkForm}
          layout="vertical"
          onFinish={(values) => {
            if (!requestLinkMutation.isPending) {
              requestLinkMutation.mutate(values);
            }
          }}
        >
          <Form.Item
            name="studentCode"
            label="Mã học sinh"
            rules={[
              { required: true, whitespace: true, message: 'Vui lòng nhập mã học sinh' },
            ]}
          >
            <Input maxLength={32} placeholder="Ví dụ: DS-HS-0350" />
          </Form.Item>
          <Form.Item
            name="studentDateOfBirth"
            label="Ngày sinh học sinh"
            rules={[{ required: true, message: 'Vui lòng chọn ngày sinh của con' }]}
          >
            <Input type="date" max={todayIsoVietnam()} />
          </Form.Item>
          <Form.Item
            name="relationship"
            label="Quan hệ với học sinh"
            rules={[{ required: true, message: 'Vui lòng chọn quan hệ' }]}
          >
            <Select options={[...RELATIONSHIP_OPTIONS]} />
          </Form.Item>
          <Button
            type="primary"
            htmlType="submit"
            loading={requestLinkMutation.isPending}
            block
          >
            Gửi yêu cầu liên kết
          </Button>
        </Form>
      </Modal>
    </Space>
  );
};
