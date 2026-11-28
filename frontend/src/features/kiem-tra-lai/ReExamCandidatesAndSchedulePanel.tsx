import React, { useMemo, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { CalendarClock, CalendarPlus, RefreshCw, Users } from 'lucide-react';
import type { SummerReassessmentAccess } from './access';
import { retestApi } from './api';
import {
  RETEST_CASE_STATUS_COLORS,
  SUMMER_CATEGORY_COLORS,
  SUMMER_CATEGORY_LABELS,
  deriveCaseCategory,
  formatDateTimeVi,
  formatLevelSafe,
  formatOutcomeLabel,
  formatRetestCaseStatus,
  formatSubjectValueVi,
  formatSummerCategory,
  getLevelColorSafe,
  isSubjectEvaluated,
  isSubjectPassedAfterRetest,
  sanitizeRetestError,
} from './labels';
import type {
  RetestCaseDto,
  RetestScheduleRowDto,
  RetestSubjectDto,
  SummerCaseCategory,
} from './types';

export interface ReExamCandidatesAndSchedulePanelProps {
  academicYearId: number;
  academicYearName: string;
  cases: RetestCaseDto[];
  schedules: RetestScheduleRowDto[];
  access: SummerReassessmentAccess;
  loadingCases: boolean;
  loadingSchedules: boolean;
  onRefresh: () => void;
}

interface ScheduleEditTarget {
  caseItem: RetestCaseDto;
  subject: RetestSubjectDto;
}

interface ScheduleFormValues {
  examDate: string;
  examTime: string;
  location: string;
}

function splitIsoToDateTime(iso: string | null): { date: string; time: string } {
  if (!iso) return { date: '2026-07-24', time: '07:30' };
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(iso);
  if (match) return { date: match[1], time: match[2] };
  return { date: '2026-07-24', time: '07:30' };
}

export const ReExamCandidatesAndSchedulePanel: React.FC<
  ReExamCandidatesAndSchedulePanelProps
> = ({
  academicYearId,
  academicYearName,
  cases,
  schedules,
  access,
  loadingCases,
  loadingSchedules,
  onRefresh,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<SummerCaseCategory | 'ALL'>('ALL');
  const [gradeFilter, setGradeFilter] = useState<number | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'FINALIZED'>('ALL');
  const [searchKeyword, setSearchKeyword] = useState('');

  const [editTarget, setEditTarget] = useState<ScheduleEditTarget | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [form] = Form.useForm<ScheduleFormValues>();

  const generateMutation = useMutation({
    mutationFn: () => retestApi.generateCases(academicYearId),
    onSuccess: (res) => {
      void message.success(
        `Đã đối chiếu tổng kết khóa: lập mới ${res.created} hồ sơ, đã có sẵn ${res.existing} hồ sơ.`
      );
      onRefresh();
    },
    onError: (err) => {
      void message.error(sanitizeRetestError(err, 'Không thể lập danh sách kiểm tra lại.'));
    },
  });

  const saveScheduleMutation = useMutation({
    mutationFn: (values: ScheduleFormValues) => {
      if (!editTarget) throw new Error('Chưa chọn môn học cần xếp lịch.');
      const startsAt = `${values.examDate.trim()}T${values.examTime.trim()}:00+07:00`;
      return retestApi.setSubjectSchedule(
        academicYearId,
        editTarget.caseItem.studentId,
        editTarget.subject.subjectId,
        {
          version: editTarget.caseItem.version,
          startsAt,
          location: values.location.trim(),
        }
      );
    },
    onSuccess: () => {
      setModalError(null);
      setEditTarget(null);
      form.resetFields();
      void message.success('Đã lưu lịch kiểm tra lại cho môn học.');
      onRefresh();
    },
    onError: (err) => {
      setModalError(sanitizeRetestError(err, 'Không thể lưu lịch kiểm tra lại.'));
    },
  });

  const openScheduleModal = (caseItem: RetestCaseDto, subject: RetestSubjectDto) => {
    const dt = splitIsoToDateTime(subject.startsAt);
    setEditTarget({ caseItem, subject });
    setModalError(null);
    form.setFieldsValue({
      examDate: dt.date,
      examTime: dt.time,
      location: subject.location || 'Phòng A101',
    });
  };

  const filteredCases = useMemo(() => {
    const q = searchKeyword.trim().toLowerCase();
    return cases.filter((c) => {
      const cat = deriveCaseCategory(c);
      if (categoryFilter !== 'ALL' && cat !== categoryFilter) return false;
      if (gradeFilter !== 'ALL' && c.gradeLevel !== gradeFilter) return false;
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (q) {
        const hay = `${c.studentCode} ${c.fullName} ${c.className}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [cases, categoryFilter, gradeFilter, statusFilter, searchKeyword]);

  const scheduleColumns: ColumnsType<RetestScheduleRowDto> = [
    {
      title: 'Học sinh',
      key: 'student',
      width: 210,
      render: (_, row) => (
        <div>
          <div style={{ fontWeight: 700, color: '#173B5B' }}>{row.fullName}</div>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            <code>{row.studentCode}</code> · Lớp <strong>{row.className}</strong>
          </Typography.Text>
        </div>
      ),
    },
    {
      title: 'Môn kiểm tra lại',
      dataIndex: 'subjectName',
      key: 'subjectName',
      width: 170,
      render: (name: string) => <strong style={{ color: '#173B5B' }}>{name}</strong>,
    },
    {
      title: 'Thời gian tổ chức',
      dataIndex: 'startsAt',
      key: 'startsAt',
      width: 180,
      render: (iso: string | null) =>
        iso ? <strong>{formatDateTimeVi(iso)}</strong> : <Tag>Chưa xếp lịch</Tag>,
    },
    {
      title: 'Phòng / Địa điểm',
      dataIndex: 'location',
      key: 'location',
      width: 160,
      render: (loc: string | null) =>
        loc ? <Tag color="geekblue">{loc}</Tag> : <Typography.Text type="secondary">Đang bố trí</Typography.Text>,
    },
  ];

  const caseColumns: ColumnsType<RetestCaseDto> = [
    {
      title: 'STT',
      key: 'stt',
      width: 54,
      align: 'center',
      render: (_, __, idx) => idx + 1,
    },
    {
      title: 'Học sinh & Lớp',
      key: 'student',
      width: 210,
      render: (_, row) => (
        <div>
          <div style={{ fontWeight: 700, color: '#173B5B' }}>{row.fullName}</div>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            <code>{row.studentCode}</code> · Lớp <strong>{row.className}</strong> (Khối {row.gradeLevel})
          </Typography.Text>
        </div>
      ),
    },
    {
      title: 'Diện đánh giá lại hè',
      key: 'category',
      width: 220,
      render: (_, row) => {
        const cat = deriveCaseCategory(row);
        return (
          <Space direction="vertical" size={2}>
            <Tag color={SUMMER_CATEGORY_COLORS[cat]} style={{ margin: 0 }}>
              {formatSummerCategory(cat)}
            </Tag>
            <Typography.Text type="secondary" style={{ fontSize: 11 }}>
              Gốc: {formatOutcomeLabel(row.originalPromotionStatus, row.gradeLevel)}
            </Typography.Text>
          </Space>
        );
      },
    },
    {
      title: 'Môn kiểm tra lại & Rèn luyện hè',
      key: 'subjects',
      width: 340,
      render: (_, row) => (
        <Space direction="vertical" size={4} style={{ width: '100%' }}>
          {row.subjects.map((sub) => {
            const oldVal = formatSubjectValueVi(
              sub.evaluationMode,
              sub.originalScore,
              sub.originalComment
            );
            const evaluated = isSubjectEvaluated(sub);
            const newVal = evaluated
              ? formatSubjectValueVi(sub.evaluationMode, sub.score, sub.commentResult)
              : null;
            const passed = evaluated && isSubjectPassedAfterRetest(sub);
            return (
              <div
                key={sub.subjectId}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 4,
                  fontSize: 12.5,
                }}
              >
                <strong>{sub.subjectName}:</strong>
                <Tag color="red" style={{ margin: 0 }}>
                  Cũ: {oldVal}
                </Tag>
                {newVal ? (
                  <Tag color={passed ? 'green' : 'volcano'} style={{ margin: 0 }}>
                    Mới: {newVal}
                  </Tag>
                ) : (
                  <Tag style={{ margin: 0 }}>Chờ chấm</Tag>
                )}
                {sub.startsAt && (
                  <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                    ({formatDateTimeVi(sub.startsAt)} · {sub.location || 'Chưa xếp phòng'})
                  </Typography.Text>
                )}
                {access.canManageSchedules && row.status === 'PENDING' && !evaluated && (
                  <Button
                    size="small"
                    type="link"
                    icon={<CalendarPlus size={12} />}
                    style={{ paddingInline: 4 }}
                    onClick={() => openScheduleModal(row, sub)}
                  >
                    Xếp lịch
                  </Button>
                )}
              </div>
            );
          })}
          {row.training.required && (
            <div style={{ fontSize: 12 }}>
              <strong>Rèn luyện hè:</strong>{' '}
              <Tag color="red" style={{ margin: 0 }}>
                Gốc: {formatLevelSafe(row.originalConductResult)}
              </Tag>{' '}
              {row.training.result ? (
                <Tag
                  color={row.training.result === 'DAT' ? 'green' : 'volcano'}
                  style={{ margin: 0 }}
                >
                  Sau hè: {formatLevelSafe(row.training.result)}
                </Tag>
              ) : (
                <Tag color="orange" style={{ margin: 0 }}>
                  Chờ đánh giá
                </Tag>
              )}
            </div>
          )}
        </Space>
      ),
    },
    {
      title: 'Tổng kết gốc',
      key: 'original',
      width: 175,
      render: (_, row) => (
        <div style={{ fontSize: 12 }}>
          <div>
            Học tập:{' '}
            <Tag color={getLevelColorSafe(row.originalLearningResult)} style={{ margin: 0 }}>
              {formatLevelSafe(row.originalLearningResult)}
            </Tag>
          </div>
          <div style={{ marginTop: 4 }}>
            Rèn luyện:{' '}
            <Tag color={getLevelColorSafe(row.originalConductResult)} style={{ margin: 0 }}>
              {formatLevelSafe(row.originalConductResult)}
            </Tag>
          </div>
          <div style={{ marginTop: 4, color: '#475569' }}>
            Nghỉ học: <strong>{row.absenceSessions}</strong>/45 buổi
          </div>
        </div>
      ),
    },
    {
      title: 'Trạng thái hồ sơ',
      key: 'status',
      width: 195,
      render: (_, row) => (
        <Space direction="vertical" size={2}>
          <Tag color={RETEST_CASE_STATUS_COLORS[row.status]} style={{ margin: 0 }}>
            {formatRetestCaseStatus(row.status, row.statusLabel)}
          </Tag>
          {row.latestRevision !== null && (
            <Typography.Text type="secondary" style={{ fontSize: 11.5 }}>
              Học bạ: Phiên bản {row.latestRevision}
            </Typography.Text>
          )}
        </Space>
      ),
    },
  ];

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      {access.canListCases && (
        <Card
          title={
            <Space wrap>
              <Users size={18} color="#173B5B" />
              <span style={{ fontWeight: 700, color: '#173B5B' }}>
                Danh sách học sinh diện kiểm tra lại & rèn luyện hè ({filteredCases.length}/{cases.length} hồ sơ — {academicYearName})
              </span>
            </Space>
          }
          extra={
            access.canGenerateCases ? (
              <Button
                type="primary"
                size="small"
                icon={<RefreshCw size={14} />}
                loading={generateMutation.isPending}
                onClick={() => generateMutation.mutate()}
              >
                Lập danh sách từ tổng kết đã khóa
              </Button>
            ) : null
          }
        >
          <Space wrap style={{ marginBottom: 14, width: '100%' }}>
            <Select
              aria-label="Lọc diện đánh giá lại"
              style={{ width: 250, maxWidth: '100%' }}
              value={categoryFilter}
              onChange={(val) => setCategoryFilter(val)}
              options={[
                { value: 'ALL', label: 'Tất cả diện đánh giá lại' },
                { value: 'RE_EXAM', label: SUMMER_CATEGORY_LABELS.RE_EXAM },
                { value: 'SUMMER_CONDUCT', label: SUMMER_CATEGORY_LABELS.SUMMER_CONDUCT },
                { value: 'BOTH', label: SUMMER_CATEGORY_LABELS.BOTH },
              ]}
            />
            <Select
              aria-label="Lọc khối kiểm tra lại"
              style={{ width: 145, maxWidth: '100%' }}
              value={gradeFilter}
              onChange={(val) => setGradeFilter(val)}
              options={[
                { value: 'ALL', label: 'Tất cả khối' },
                { value: 10, label: 'Khối 10' },
                { value: 11, label: 'Khối 11' },
                { value: 12, label: 'Khối 12' },
              ]}
            />
            <Select
              aria-label="Lọc trạng thái hồ sơ"
              style={{ width: 210, maxWidth: '100%' }}
              value={statusFilter}
              onChange={(val) => setStatusFilter(val)}
              options={[
                { value: 'ALL', label: 'Tất cả trạng thái' },
                { value: 'PENDING', label: 'Đang xét lại trong hè' },
                { value: 'FINALIZED', label: 'Đã chốt xét lại' },
              ]}
            />
            <Input.Search
              allowClear
              aria-label="Tìm kiếm học sinh kiểm tra lại"
              placeholder="Tìm mã học sinh, họ tên, lớp..."
              style={{ width: 250, maxWidth: '100%' }}
              value={searchKeyword}
              onChange={(e) => setSearchKeyword(e.target.value)}
            />
          </Space>

          <Table<RetestCaseDto>
            rowKey="studentId"
            size="small"
            bordered
            loading={loadingCases}
            pagination={{ pageSize: 12, showSizeChanger: false }}
            scroll={{ x: 1020 }}
            dataSource={filteredCases}
            columns={caseColumns}
            locale={{
              emptyText: 'Không có hồ sơ kiểm tra lại / rèn luyện hè nào trong năm học này.',
            }}
          />
        </Card>
      )}

      <Card
        title={
          <Space wrap>
            <CalendarClock size={18} color="#173B5B" />
            <span style={{ fontWeight: 700, color: '#173B5B' }}>
              Lịch dự kiểm tra lại theo môn ({schedules.length} lượt — {academicYearName})
            </span>
          </Space>
        }
      >
        <Table<RetestScheduleRowDto>
          rowKey={(r) => `${r.studentId}-${r.subjectId}`}
          size="small"
          bordered
          loading={loadingSchedules}
          pagination={{ pageSize: 12, showSizeChanger: false }}
          scroll={{ x: 760 }}
          dataSource={schedules}
          columns={scheduleColumns}
          locale={{
            emptyText: 'Chưa có lượt kiểm tra lại nào theo phạm vi phân công của bạn trong năm học này.',
          }}
        />
      </Card>

      <Modal
        open={Boolean(editTarget)}
        title={
          editTarget
            ? `Xếp lịch kiểm tra lại — ${editTarget.caseItem.fullName} · Môn ${editTarget.subject.subjectName}`
            : 'Xếp lịch kiểm tra lại'
        }
        okText="Lưu lịch kiểm tra lại"
        cancelText="Đóng"
        confirmLoading={saveScheduleMutation.isPending}
        onCancel={() => {
          setEditTarget(null);
          setModalError(null);
        }}
        onOk={() => void form.submit()}
        destroyOnHidden
      >
        {modalError && (
          <Alert
            type="error"
            showIcon
            style={{ marginBottom: 12 }}
            message="Không thể lưu lịch kiểm tra lại"
            description={modalError}
          />
        )}
        <Form<ScheduleFormValues>
          form={form}
          layout="vertical"
          onFinish={(vals) => saveScheduleMutation.mutate(vals)}
        >
          <Form.Item
            name="examDate"
            label="Ngày tổ chức kiểm tra lại (YYYY-MM-DD)"
            rules={[
              { required: true, message: 'Vui lòng nhập ngày kiểm tra lại' },
              { pattern: /^\d{4}-\d{2}-\d{2}$/, message: 'Định dạng chuẩn YYYY-MM-DD' },
            ]}
          >
            <Input aria-label="Ngày tổ chức kiểm tra lại" placeholder="2026-07-24" />
          </Form.Item>
          <Form.Item
            name="examTime"
            label="Giờ bắt đầu (HH:mm)"
            rules={[
              { required: true, message: 'Vui lòng nhập giờ bắt đầu' },
              { pattern: /^\d{2}:\d{2}$/, message: 'Định dạng chuẩn HH:mm (ví dụ 07:30)' },
            ]}
          >
            <Input aria-label="Giờ bắt đầu kiểm tra lại" placeholder="07:30" />
          </Form.Item>
          <Form.Item
            name="location"
            label="Phòng thi / Địa điểm tổ chức"
            rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập phòng thi' }]}
          >
            <Input aria-label="Phòng kiểm tra lại" placeholder="Phòng A101" maxLength={160} />
          </Form.Item>
        </Form>
      </Modal>
    </Space>
  );
};
