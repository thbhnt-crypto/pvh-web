import React, { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Descriptions,
  Drawer,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Spin,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { ArrowRight, FileCheck2, History, Stamp } from 'lucide-react';
import type { SummerReassessmentAccess } from './access';
import { retestApi } from './api';
import {
  RETEST_CASE_STATUS_COLORS,
  SUMMER_CATEGORY_COLORS,
  deriveCaseCategory,
  formatDateTimeVi,
  formatLevelSafe,
  formatOutcomeLabel,
  formatRetestCaseStatus,
  formatSummerCategory,
  getLevelColorSafe,
  sanitizeRetestError,
} from './labels';
import type { RetestCaseDto, RetestPreviewDto, RetestRevisionDto } from './types';

export interface FinalPromotionReviewPanelProps {
  academicYearId: number;
  academicYearName: string;
  cases: RetestCaseDto[];
  access: SummerReassessmentAccess;
  onFinalized: () => void;
}

interface FinalizeFormValues {
  reason: string;
}

export const FinalPromotionReviewPanel: React.FC<FinalPromotionReviewPanelProps> = ({
  academicYearId,
  academicYearName,
  cases,
  access,
  onFinalized,
}) => {
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'FINALIZED'>('ALL');
  const [finalizeTarget, setFinalizeTarget] = useState<RetestCaseDto | null>(null);
  const [previewData, setPreviewData] = useState<RetestPreviewDto | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [historyTarget, setHistoryTarget] = useState<RetestCaseDto | null>(null);
  const [form] = Form.useForm<FinalizeFormValues>();

  const filteredCases = useMemo(
    () => cases.filter((c) => statusFilter === 'ALL' || c.status === statusFilter),
    [cases, statusFilter]
  );

  const previewMutation = useMutation({
    mutationFn: (item: RetestCaseDto) =>
      retestApi.previewFinalize(academicYearId, item.studentId, item.version),
    onSuccess: (res) => {
      setPreviewError(null);
      setPreviewData(res);
    },
    onError: (err) => {
      setPreviewData(null);
      setPreviewError(sanitizeRetestError(err, 'Không thể xem trước kết quả xét lại.'));
    },
  });

  const finalizeMutation = useMutation({
    mutationFn: (values: FinalizeFormValues) => {
      if (!finalizeTarget) throw new Error('Chưa chọn hồ sơ chốt xét lại.');
      return retestApi.finalizeCase(academicYearId, finalizeTarget.studentId, {
        version: finalizeTarget.version,
        reason: values.reason.trim(),
      });
    },
    onSuccess: (updated) => {
      setModalError(null);
      setFinalizeTarget(null);
      setPreviewData(null);
      form.resetFields();
      void message.success(
        `Đã chốt xét lại cho ${updated.fullName} — Học bạ tạo mới Phiên bản ${updated.latestRevision ?? 2}.`
      );
      onFinalized();
    },
    onError: (err) => {
      setModalError(sanitizeRetestError(err, 'Không thể chốt kết quả xét lại.'));
    },
  });

  const revisionsQuery = useQuery({
    queryKey: ['retest', 'revisions', academicYearId, historyTarget?.studentId],
    queryFn: () => retestApi.listRevisions(academicYearId, historyTarget!.studentId),
    enabled: Boolean(historyTarget) && academicYearId > 0,
    retry: false,
  });

  const openFinalizeModal = (item: RetestCaseDto) => {
    setFinalizeTarget(item);
    setPreviewData(null);
    setPreviewError(null);
    setModalError(null);
    form.setFieldsValue({
      reason: `Chốt xét lại kết quả sau kỳ nghỉ hè năm học ${academicYearName} theo Điều 12–14 Thông tư 22/2021/TT-BGDĐT (sửa đổi bởi Thông tư 89/2026/TT-BGDĐT, hiệu lực 01/12/2026).`,
    });
    if (access.canPreviewFinalize) {
      previewMutation.mutate(item);
    }
  };

  const columns: ColumnsType<RetestCaseDto> = [
    {
      title: 'STT',
      key: 'stt',
      width: 52,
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
            <code>{row.studentCode}</code> · Lớp <strong>{row.className}</strong>
          </Typography.Text>
        </div>
      ),
    },
    {
      title: 'Diện xét lại',
      key: 'category',
      width: 205,
      render: (_, row) => {
        const cat = deriveCaseCategory(row);
        return (
          <Tag color={SUMMER_CATEGORY_COLORS[cat]} style={{ margin: 0 }}>
            {formatSummerCategory(cat)}
          </Tag>
        );
      },
    },
    {
      title: 'Kết quả gốc trước hè',
      key: 'original',
      width: 215,
      render: (_, row) => (
        <Space direction="vertical" size={3}>
          <Space size={4} wrap>
            <Tag color={getLevelColorSafe(row.originalLearningResult)} style={{ margin: 0 }}>
              HT: {formatLevelSafe(row.originalLearningResult)}
            </Tag>
            <Tag color={getLevelColorSafe(row.originalConductResult)} style={{ margin: 0 }}>
              RL: {formatLevelSafe(row.originalConductResult)}
            </Tag>
          </Space>
          <Typography.Text type="secondary" style={{ fontSize: 11.5 }}>
            Nghỉ: {row.absenceSessions}/45 buổi · {formatOutcomeLabel(row.originalPromotionStatus, row.gradeLevel)}
          </Typography.Text>
        </Space>
      ),
    },
    {
      title: 'Trạng thái & Phiên bản Học bạ',
      key: 'statusRev',
      width: 235,
      render: (_, row) => (
        <Space direction="vertical" size={3}>
          <Tag color={RETEST_CASE_STATUS_COLORS[row.status]} style={{ margin: 0 }}>
            {formatRetestCaseStatus(row.status, row.statusLabel)}
          </Tag>
          {row.latestRevision !== null ? (
            <Tag icon={<FileCheck2 size={12} />} color="geekblue" style={{ margin: 0 }}>
              {' '}
              Học bạ Phiên bản {row.latestRevision}
            </Tag>
          ) : (
            <Typography.Text type="secondary" style={{ fontSize: 11.5 }}>
              Chưa phát sinh phiên bản xét lại
            </Typography.Text>
          )}
        </Space>
      ),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 225,
      align: 'center',
      render: (_, row) => (
        <Space size={6} wrap>
          <Button
            size="small"
            icon={<History size={13} />}
            aria-label={`Xem lịch sử xét lại ${row.studentCode}`}
            onClick={() => setHistoryTarget(row)}
          >
            Lịch sử Revision
          </Button>
          {access.canPreviewFinalize && row.status === 'PENDING' && (
            <Button
              type="primary"
              size="small"
              icon={<Stamp size={13} />}
              aria-label={`Chốt xét lại ${row.studentCode}`}
              onClick={() => openFinalizeModal(row)}
            >
              {access.canFinalizePromotion ? 'Xem trước & Chốt' : 'Xem trước xét lại'}
            </Button>
          )}
        </Space>
      ),
    },
  ];

  const revisionColumns: ColumnsType<RetestRevisionDto> = [
    {
      title: 'Phiên bản',
      dataIndex: 'revision',
      width: 95,
      render: (rev: number) => <Tag color="geekblue">Bản {rev}</Tag>,
    },
    {
      title: 'Kết quả trước → sau',
      key: 'diff',
      width: 250,
      render: (_, rev) => (
        <Space direction="vertical" size={4}>
          <Space size={4} wrap>
            <Tag color={getLevelColorSafe(rev.before?.annual?.learning_result)} style={{ margin: 0 }}>
              HT: {formatLevelSafe(rev.before?.annual?.learning_result)}
            </Tag>
            <ArrowRight size={12} />
            <Tag color={getLevelColorSafe(rev.after?.annual?.learning_result)} style={{ margin: 0 }}>
              HT: {formatLevelSafe(rev.after?.annual?.learning_result)}
            </Tag>
          </Space>
          <Space size={4} wrap>
            <Tag color={getLevelColorSafe(rev.before?.annual?.conduct_result)} style={{ margin: 0 }}>
              RL: {formatLevelSafe(rev.before?.annual?.conduct_result)}
            </Tag>
            <ArrowRight size={12} />
            <Tag color={getLevelColorSafe(rev.after?.annual?.conduct_result)} style={{ margin: 0 }}>
              RL: {formatLevelSafe(rev.after?.annual?.conduct_result)}
            </Tag>
          </Space>
        </Space>
      ),
    },
    {
      title: 'Kết luận xét lại',
      dataIndex: 'outcome',
      width: 195,
      render: (out: string) => (
        <Tag color={out === 'LEN_LOP' ? 'success' : 'error'}>
          {formatOutcomeLabel(out, historyTarget?.gradeLevel)}
        </Tag>
      ),
    },
    {
      title: 'Lý do & Thời điểm',
      key: 'reason',
      render: (_, rev) => (
        <div style={{ fontSize: 12.5 }}>
          <div>{rev.reason}</div>
          <Typography.Text type="secondary" style={{ fontSize: 11.5 }}>
            Chốt lúc: {formatDateTimeVi(rev.reviewedAt)}
          </Typography.Text>
        </div>
      ),
    },
  ];

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Alert
        type="warning"
        showIcon
        message="Chốt xét lại lên lớp / ở lại lớp & Lưu vết Học bạ (Snapshot trước/sau)"
        description="Hiệu trưởng / Ban Giám hiệu kiểm tra kết quả xem trước từ máy chủ và chốt xét lại kèm lý do; hệ thống giữ nguyên snapshot & chữ ký phiên bản học bạ cũ, đồng thời tạo phiên bản học bạ mới chờ ký theo luồng ký số nhà trường."
      />

      <Card
        title={
          <Space wrap>
            <span style={{ fontWeight: 700, color: '#173B5B' }}>
              Tổng hợp xét lại & Phiên bản Học bạ ({filteredCases.length}/{cases.length} hồ sơ)
            </span>
            <Select
              aria-label="Lọc trạng thái chốt xét lại"
              style={{ width: 220, maxWidth: '100%' }}
              value={statusFilter}
              onChange={(val) => setStatusFilter(val)}
              options={[
                { value: 'ALL', label: 'Tất cả hồ sơ' },
                { value: 'PENDING', label: 'Chờ chốt xét lại' },
                { value: 'FINALIZED', label: 'Đã chốt xét lại' },
              ]}
            />
          </Space>
        }
      >
        <Table<RetestCaseDto>
          rowKey="studentId"
          size="small"
          bordered
          pagination={{ pageSize: 12, showSizeChanger: false }}
          scroll={{ x: 960 }}
          dataSource={filteredCases}
          columns={columns}
          locale={{ emptyText: 'Không có hồ sơ xét lại phù hợp bộ lọc.' }}
        />
      </Card>

      <Modal
        open={Boolean(finalizeTarget)}
        title={
          finalizeTarget
            ? `Xem trước & Chốt xét lại — ${finalizeTarget.fullName} (${finalizeTarget.className})`
            : 'Xem trước & Chốt xét lại'
        }
        onCancel={() => {
          setFinalizeTarget(null);
          setPreviewData(null);
          setModalError(null);
        }}
        footer={
          access.canFinalizePromotion
            ? [
                <Button key="cancel" onClick={() => setFinalizeTarget(null)}>
                  Đóng
                </Button>,
                <Button
                  key="finalize"
                  type="primary"
                  disabled={!previewData?.canFinalize}
                  loading={finalizeMutation.isPending}
                  onClick={() => void form.submit()}
                >
                  Xác nhận chốt & Tạo Revision Học bạ
                </Button>,
              ]
            : [
                <Button key="close" onClick={() => setFinalizeTarget(null)}>
                  Đóng
                </Button>,
              ]
        }
        destroyOnHidden
      >
        {previewMutation.isPending && (
          <div style={{ textAlign: 'center', padding: 20 }}>
            <Spin />
            <div style={{ marginTop: 8, color: '#64748B' }}>Đang tính toán xem trước từ máy chủ...</div>
          </div>
        )}

        {previewError && (
          <Alert
            type="error"
            showIcon
            style={{ marginBottom: 12 }}
            message="Không thể tính xem trước xét lại"
            description={previewError}
          />
        )}

        {previewData && (
          <>
            {previewData.blockers.length > 0 && (
              <Alert
                type="warning"
                showIcon
                style={{ marginBottom: 12 }}
                message="Chưa đủ điều kiện chốt xét lại"
                description={previewData.blockers.join(' ')}
              />
            )}
            <Descriptions
              bordered
              size="small"
              column={1}
              style={{ marginBottom: 14 }}
              items={[
                {
                  key: 'learning',
                  label: 'Kết quả học tập sau xét lại',
                  children: (
                    <Tag color={getLevelColorSafe(previewData.learningResult)}>
                      {formatLevelSafe(previewData.learningResult)}
                    </Tag>
                  ),
                },
                {
                  key: 'conduct',
                  label: 'Kết quả rèn luyện sau xét lại',
                  children: (
                    <Tag color={getLevelColorSafe(previewData.conductResult)}>
                      {formatLevelSafe(previewData.conductResult)}
                    </Tag>
                  ),
                },
                {
                  key: 'absences',
                  label: 'Tổng buổi nghỉ cả năm',
                  children: `${previewData.absenceSessions} / 45 buổi`,
                },
                {
                  key: 'outcome',
                  label: 'Kết luận dự kiến',
                  children: (
                    <Tag color={previewData.outcome === 'LEN_LOP' ? 'success' : 'error'}>
                      {formatOutcomeLabel(previewData.outcome, finalizeTarget?.gradeLevel)}
                    </Tag>
                  ),
                },
              ]}
            />
          </>
        )}

        {modalError && (
          <Alert
            type="error"
            showIcon
            style={{ marginBottom: 12 }}
            message="Không thể chốt quyết định xét lại"
            description={modalError}
          />
        )}

        {access.canFinalizePromotion && (
          <Form<FinalizeFormValues>
            form={form}
            layout="vertical"
            onFinish={(vals) => finalizeMutation.mutate(vals)}
          >
            <Form.Item
              name="reason"
              label="Lý do chốt xét lại (ghi vào lịch sử Học bạ)"
              rules={[
                { required: true, whitespace: true, message: 'Vui lòng nhập lý do chốt xét lại' },
              ]}
            >
              <Input.TextArea
                rows={3}
                maxLength={1000}
                aria-label="Lý do chốt xét lại Học bạ"
                placeholder="Ghi rõ biên bản hội đồng xét duyệt sau kỳ nghỉ hè..."
              />
            </Form.Item>
          </Form>
        )}
      </Modal>

      <Drawer
        open={Boolean(historyTarget)}
        title={
          historyTarget
            ? `Lịch sử Revision Học bạ — ${historyTarget.fullName} (${historyTarget.studentCode})`
            : 'Lịch sử Revision Học bạ'
        }
        width="min(760px, 100vw)"
        onClose={() => setHistoryTarget(null)}
        destroyOnHidden
      >
        {revisionsQuery.error && (
          <Alert
            type="error"
            showIcon
            style={{ marginBottom: 12 }}
            message="Không thể tải lịch sử Revision xét lại"
            description={sanitizeRetestError(revisionsQuery.error, 'Lỗi kết nối máy chủ.')}
          />
        )}
        <Table<RetestRevisionDto>
          rowKey="revision"
          size="small"
          bordered
          loading={revisionsQuery.isLoading}
          pagination={false}
          scroll={{ x: 640 }}
          dataSource={revisionsQuery.data ?? []}
          columns={revisionColumns}
          locale={{ emptyText: 'Chưa có phiên bản xét lại học bạ nào được ghi nhận.' }}
        />
      </Drawer>
    </Space>
  );
};
