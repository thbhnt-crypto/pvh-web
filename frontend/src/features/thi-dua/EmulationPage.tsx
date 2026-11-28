import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Col,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Statistic,
  Table,
  Tabs,
  Tag,
  Typography,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { Award, Plus, Trash2, Trophy } from 'lucide-react';
import { academicApi } from '@/api/academic';
import {
  UnifiedAccessResult,
  UnifiedErrorAlert,
} from '@/components/common/UnifiedErrorState';
import { useAuth } from '@/context/useAuth';
import {
  OPS_PAGE_STYLE,
  PRINCIPAL_ROLE_IDS,
  formatDateVi,
  hasAnyRole,
  isStaffOrTeacher,
  sanitizeOpsError,
} from '@/features/van-hanh/opsHelpers';
import { emulationApi } from './api';
import type {
  ClassWeeklyRankingDto,
  CriteriaDto,
  EmulationEntryDto,
} from './types';

const EMPTY_CRITERIA: CriteriaDto[] = [];
const EMPTY_ENTRIES: EmulationEntryDto[] = [];
const EMPTY_RANKING: ClassWeeklyRankingDto[] = [];

const WEEK_OPTIONS = Array.from({ length: 18 }, (_, i) => ({
  value: i + 1,
  label: `Tuần ${i + 1}`,
}));

interface EntryFormValues {
  entryDate: string;
  weekNumber: number;
  classId: number;
  criteriaCode: string;
  points?: number;
  note?: string;
}

export const EmulationPage: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [selectedYearId, setSelectedYearId] = useState<number | undefined>(undefined);
  const [selectedWeek, setSelectedWeek] = useState<number>(12);
  const [selectedClassId, setSelectedClassId] = useState<number | undefined>(undefined);
  const [createOpen, setCreateOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [form] = Form.useForm<EntryFormValues>();

  const canWrite = hasAnyRole(user, [...PRINCIPAL_ROLE_IDS, 'giam_thi', 'doan_truong']);
  const canView = isStaffOrTeacher(user) || hasAnyRole(user, ['student', 'guardian', 'parent']);

  const yearsQuery = useQuery({
    queryKey: ['academic', 'years', 'emulation'],
    queryFn: () => academicApi.years(),
    enabled: canView,
    retry: false,
  });

  const activeYear = useMemo(() => {
    const list = yearsQuery.data ?? [];
    return list.find((y) => y.id === selectedYearId) ?? list.find((y) => y.isCurrent) ?? list[0];
  }, [yearsQuery.data, selectedYearId]);

  const effectiveYearId = activeYear?.id;

  const classesQuery = useQuery({
    queryKey: ['academic', 'classes', 'emulation', effectiveYearId],
    queryFn: () => academicApi.classes({ academicYearId: effectiveYearId, size: 100 }),
    enabled: canView && isStaffOrTeacher(user) && Boolean(effectiveYearId),
    retry: false,
  });

  const criteriaQuery = useQuery({
    queryKey: ['emulation', 'criteria'],
    queryFn: () => emulationApi.listCriteria(),
    enabled: canView,
    retry: false,
  });

  const rankingQuery = useQuery({
    queryKey: ['emulation', 'ranking', effectiveYearId, selectedWeek],
    queryFn: () =>
      emulationApi.getWeeklyRanking({
        yearId: effectiveYearId,
        weekNumber: selectedWeek,
      }),
    enabled: canView,
    retry: false,
  });

  const entriesQuery = useQuery({
    queryKey: ['emulation', 'entries', effectiveYearId, selectedWeek, selectedClassId],
    queryFn: () =>
      emulationApi.listEntries({
        yearId: effectiveYearId,
        weekNumber: selectedWeek,
        classId: selectedClassId,
        page: 1,
        size: 100,
      }),
    enabled: canView,
    retry: false,
  });

  const createMutation = useMutation({
    mutationFn: (values: EntryFormValues) =>
      emulationApi.createEntry({
        yearId: effectiveYearId,
        weekNumber: values.weekNumber,
        entryDate: values.entryDate,
        classId: values.classId,
        criteriaCode: values.criteriaCode,
        points: values.points,
        note: values.note?.trim() || undefined,
      }),
    onSuccess: () => {
      setActionError(null);
      setCreateOpen(false);
      form.resetFields();
      void message.success('Đã lưu phiếu chấm điểm thi đua nề nếp.');
      void queryClient.invalidateQueries({ queryKey: ['emulation'] });
    },
    onError: (err) => {
      setActionError(sanitizeOpsError(err, 'Không thể lưu phiếu chấm điểm thi đua.'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (row: EmulationEntryDto) => emulationApi.deleteEntry(row.id, row.version),
    onSuccess: () => {
      setActionError(null);
      void message.success('Đã xóa phiếu chấm điểm thi đua.');
      void queryClient.invalidateQueries({ queryKey: ['emulation'] });
    },
    onError: (err) => {
      setActionError(sanitizeOpsError(err, 'Không thể xóa phiếu chấm điểm thi đua.'));
    },
  });

  const criteria = criteriaQuery.data ?? EMPTY_CRITERIA;
  const rankingItems = rankingQuery.data?.items ?? EMPTY_RANKING;
  const rankingSummary = rankingQuery.data?.summary;
  const entryItems = entriesQuery.data?.items ?? EMPTY_ENTRIES;
  const entrySummary = entriesQuery.data?.summary;

  if (!canView) {
    return (
      <div data-testid="emulation-access-denied">
        <UnifiedAccessResult
          status="403"
          title="403 — Không có quyền truy cập"
          subTitle="Phân hệ Thi đua nề nếp lớp dành cho Ban Giám hiệu, Giám thị, Đoàn trường, Giáo viên, Học sinh và Phụ huynh."
        />
      </div>
    );
  }

  const rankingColumns: ColumnsType<ClassWeeklyRankingDto> = [
    {
      title: 'Hạng',
      dataIndex: 'rank',
      key: 'rank',
      width: 72,
      align: 'center',
      render: (r: number) => (
        <Tag color={r === 1 ? 'gold' : r <= 3 ? 'blue' : 'default'} style={{ fontWeight: 700 }}>
          #{r}
        </Tag>
      ),
    },
    {
      title: 'Lớp',
      dataIndex: 'className',
      key: 'className',
      width: 95,
      render: (v: string, row) => (
        <span>
          <strong>{v}</strong> (K{row.gradeLevel})
        </span>
      ),
    },
    { title: 'Điểm gốc', dataIndex: 'basePoints', key: 'basePoints', width: 90, align: 'center' },
    {
      title: 'Cộng tay',
      dataIndex: 'manualBonus',
      key: 'manualBonus',
      width: 95,
      align: 'center',
      render: (v: number) => <Tag color="success">+{v}</Tag>,
    },
    {
      title: 'Trừ nề nếp',
      dataIndex: 'manualPenalty',
      key: 'manualPenalty',
      width: 105,
      align: 'center',
      render: (v: number) => <Tag color={v < 0 ? 'error' : 'default'}>{v}</Tag>,
    },
    {
      title: 'Sổ đầu bài (M8)',
      key: 'lessonLog',
      width: 210,
      render: (_, row) => (
        <Space size={4} wrap>
          <Tag color={row.lessonLogPoints >= 0 ? 'processing' : 'volcano'}>
            {row.lessonLogPoints >= 0 ? `+${row.lessonLogPoints}` : row.lessonLogPoints} đ
          </Tag>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            A:{row.lessonLogGradeA} · B:{row.lessonLogGradeB} · C:{row.lessonLogGradeC} · D:{row.lessonLogGradeD}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: 'Tổng điểm',
      dataIndex: 'totalPoints',
      key: 'totalPoints',
      width: 105,
      align: 'center',
      render: (v: number) => <strong style={{ color: '#173B5B', fontSize: 15 }}>{v}</strong>,
    },
    {
      title: 'Xếp loại tuần',
      dataIndex: 'ratingLabel',
      key: 'ratingLabel',
      width: 130,
      render: (v: string) => (
        <Tag color={v.includes('Xuất sắc') ? 'green' : v.includes('Tốt') ? 'blue' : 'gold'}>
          {v}
        </Tag>
      ),
    },
  ];

  const entryColumns: ColumnsType<EmulationEntryDto> = [
    {
      title: 'Ngày',
      dataIndex: 'entryDate',
      key: 'entryDate',
      width: 105,
      render: (v: string) => formatDateVi(v),
    },
    { title: 'Lớp', dataIndex: 'className', key: 'className', width: 85 },
    {
      title: 'Tiêu chí thi đua',
      dataIndex: 'criteriaLabel',
      key: 'criteriaLabel',
      width: 210,
    },
    {
      title: 'Điểm',
      dataIndex: 'points',
      key: 'points',
      width: 85,
      align: 'center',
      render: (pts: number) => (
        <Tag color={pts >= 0 ? 'success' : 'error'} style={{ fontWeight: 700 }}>
          {pts >= 0 ? `+${pts}` : pts}
        </Tag>
      ),
    },
    {
      title: 'Ghi chú',
      dataIndex: 'note',
      key: 'note',
      render: (v: string | null) => v || '—',
    },
    {
      title: 'Người ghi nhận',
      dataIndex: 'recordedByName',
      key: 'recordedByName',
      width: 165,
    },
    ...(canWrite
      ? [
          {
            title: 'Thao tác',
            key: 'action',
            width: 85,
            align: 'center' as const,
            render: (_: unknown, row: EmulationEntryDto) => (
              <Popconfirm
                title="Xóa phiếu chấm điểm này?"
                okText="Xóa"
                cancelText="Hủy"
                onConfirm={() => deleteMutation.mutate(row)}
              >
                <Button
                  size="small"
                  danger
                  icon={<Trash2 size={13} />}
                  aria-label={`Xóa phiếu thi đua ${row.id}`}
                />
              </Popconfirm>
            ),
          },
        ]
      : []),
  ];

  const firstError = rankingQuery.error ?? entriesQuery.error;

  return (
    <Space
      className="pvh-ops-page"
      direction="vertical"
      size="middle"
      style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'hidden' }}
    >
      <style>{OPS_PAGE_STYLE}</style>

      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <Typography.Title
            level={2}
            style={{ margin: 0, color: '#173B5B', display: 'flex', alignItems: 'center', gap: 10 }}
          >
            <Trophy size={24} />
            Thi đua nề nếp lớp & Xếp hạng tuần
          </Typography.Title>
          <Typography.Text type="secondary">
            Tổng hợp điểm thi đua hàng tuần tự động liên kết xếp loại giờ học A/B/C/D từ Sổ đầu bài M8.
          </Typography.Text>
        </div>

        <Space wrap>
          <Select
            aria-label="Chọn năm học thi đua"
            style={{ width: 205, maxWidth: '100%' }}
            value={effectiveYearId}
            onChange={(val) => setSelectedYearId(val)}
            options={(yearsQuery.data ?? []).map((y) => ({ value: y.id, label: `Năm học ${y.name}` }))}
          />
          <Select
            aria-label="Chọn tuần thi đua"
            style={{ width: 130 }}
            value={selectedWeek}
            onChange={(val) => setSelectedWeek(val)}
            options={WEEK_OPTIONS}
          />
          {canWrite && (
            <Button
              type="primary"
              icon={<Plus size={15} />}
              onClick={() => {
                setActionError(null);
                form.setFieldsValue({
                  entryDate: new Date().toISOString().slice(0, 10),
                  weekNumber: selectedWeek,
                });
                setCreateOpen(true);
              }}
            >
              Ghi phiếu thi đua
            </Button>
          )}
        </Space>
      </div>

      <Alert
        type="info"
        showIcon
        message="Quy chế thi đua nề nếp nội bộ (liên kết Sổ đầu bài M8)"
        description={
          rankingSummary?.regulationNote ||
          'Thang điểm gốc 100 điểm/tuần; tự động cộng/trừ điểm giờ học A (+2), B (+1), C (-2), D (-5) từ Sổ đầu bài đã ký và các tiêu chí nề nếp do Giám thị / Đoàn trường ghi nhận.'
        }
      />

      {firstError && (
        <UnifiedErrorAlert
          title="Không thể tải dữ liệu thi đua nề nếp"
          error={firstError}
          onRetry={() => {
            void rankingQuery.refetch();
            void entriesQuery.refetch();
          }}
        />
      )}

      {actionError && (
        <Alert type="error" showIcon closable onClose={() => setActionError(null)} message={actionError} />
      )}

      <Row gutter={[12, 12]}>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic
              title="Lớp dẫn đầu tuần"
              value={rankingSummary?.topClassName ?? '—'}
              prefix={<Award size={16} color="#D97706" />}
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic
              title="Điểm trung bình toàn khối"
              value={rankingSummary ? rankingSummary.averagePoints.toFixed(1) : '—'}
              suffix="đ"
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic
              title="Số phiếu ghi nhận tuần"
              value={entrySummary?.totalEntries ?? 0}
              suffix="phiếu"
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic
              title="Tổng điểm cộng / trừ"
              value={`+${entrySummary?.bonusPoints ?? 0} / ${entrySummary?.penaltyPoints ?? 0}`}
            />
          </Card>
        </Col>
      </Row>

      <Tabs
        items={[
          {
            key: 'ranking',
            label: `Bảng xếp hạng Tuần ${selectedWeek} (${rankingItems.length} lớp)`,
            children: (
              <Card size="small">
                <Table<ClassWeeklyRankingDto>
                  rowKey="classId"
                  size="small"
                  bordered
                  loading={rankingQuery.isLoading}
                  pagination={false}
                  scroll={{ x: 880 }}
                  columns={rankingColumns}
                  dataSource={rankingItems}
                  locale={{ emptyText: 'Chưa có dữ liệu xếp hạng thi đua cho tuần này.' }}
                />
              </Card>
            ),
          },
          {
            key: 'entries',
            label: `Sổ phiếu chấm điểm (${entryItems.length})`,
            children: (
              <Card
                size="small"
                extra={
                  isStaffOrTeacher(user) && (classesQuery.data?.items?.length ?? 0) > 0 ? (
                    <Select
                      aria-label="Lọc lớp thi đua"
                      allowClear
                      placeholder="Tất cả lớp"
                      style={{ width: 150 }}
                      value={selectedClassId}
                      onChange={(val) => setSelectedClassId(val)}
                      options={(classesQuery.data?.items ?? []).map((c) => ({
                        value: c.id,
                        label: `Lớp ${c.name}`,
                      }))}
                    />
                  ) : null
                }
              >
                <Table<EmulationEntryDto>
                  rowKey="id"
                  size="small"
                  bordered
                  loading={entriesQuery.isLoading}
                  pagination={{ pageSize: 15, showSizeChanger: false }}
                  scroll={{ x: 860 }}
                  columns={entryColumns}
                  dataSource={entryItems}
                  locale={{ emptyText: 'Chưa có phiếu chấm điểm nề nếp trong tuần này.' }}
                />
              </Card>
            ),
          },
          {
            key: 'criteria',
            label: `Bảng tiêu chí cố định (${criteria.length})`,
            children: (
              <Card size="small">
                <Table<CriteriaDto>
                  rowKey="code"
                  size="small"
                  bordered
                  pagination={false}
                  scroll={{ x: 560 }}
                  dataSource={criteria}
                  columns={[
                    { title: 'Tên tiêu chí', dataIndex: 'label', key: 'label' },
                    {
                      title: 'Nhóm',
                      dataIndex: 'categoryLabel',
                      key: 'categoryLabel',
                      width: 170,
                      render: (v: string, r) => (
                        <Tag color={r.category === 'BONUS' ? 'success' : 'error'}>{v}</Tag>
                      ),
                    },
                    {
                      title: 'Điểm chuẩn',
                      dataIndex: 'defaultPoints',
                      key: 'defaultPoints',
                      width: 110,
                      align: 'center',
                      render: (pts: number) => (
                        <strong>{pts >= 0 ? `+${pts}` : pts}</strong>
                      ),
                    },
                  ]}
                />
              </Card>
            ),
          },
        ]}
      />

      <Modal
        open={createOpen}
        title="Ghi nhận phiếu chấm điểm thi đua lớp"
        okText="Lưu phiếu"
        cancelText="Hủy"
        confirmLoading={createMutation.isPending}
        onCancel={() => setCreateOpen(false)}
        onOk={() => void form.submit()}
        destroyOnHidden
      >
        <Form<EntryFormValues>
          form={form}
          layout="vertical"
          onFinish={(vals) => createMutation.mutate(vals)}
        >
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item name="entryDate" label="Ngày ghi nhận" rules={[{ required: true }]}>
                <Input type="date" />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="weekNumber" label="Tuần học" rules={[{ required: true }]}>
                <Select options={WEEK_OPTIONS} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="classId" label="Lớp" rules={[{ required: true, message: 'Vui lòng chọn lớp' }]}>
            <Select
              showSearch
              optionFilterProp="label"
              placeholder="Chọn lớp"
              options={(classesQuery.data?.items ?? []).map((c) => ({ value: c.id, label: c.name }))}
            />
          </Form.Item>
          <Form.Item
            name="criteriaCode"
            label="Tiêu chí thi đua"
            rules={[{ required: true, message: 'Vui lòng chọn tiêu chí' }]}
          >
            <Select
              placeholder="Chọn tiêu chí"
              options={criteria.map((c) => ({
                value: c.code,
                label: `${c.label} (${c.defaultPoints >= 0 ? `+${c.defaultPoints}` : c.defaultPoints}đ)`,
              }))}
              onChange={(code) => {
                const found = criteria.find((c) => c.code === code);
                if (found) form.setFieldValue('points', found.defaultPoints);
              }}
            />
          </Form.Item>
          <Form.Item name="points" label="Số điểm (mặc định theo tiêu chí)">
            <InputNumber style={{ width: '100%' }} min={-20} max={20} />
          </Form.Item>
          <Form.Item name="note" label="Ghi chú biên bản (không ghi tên cá nhân HS nhạy cảm)">
            <Input.TextArea rows={2} maxLength={500} placeholder="Ghi nhận ngắn gọn sự việc..." />
          </Form.Item>
        </Form>
      </Modal>
    </Space>
  );
};
