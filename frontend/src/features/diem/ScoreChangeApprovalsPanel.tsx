import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
import { useAuth } from '@/context/useAuth';
import { diemApi } from './api';
import {
  COMMENT_GRADE_LABELS,
  SCORE_CHANGE_STATUS_COLORS,
  SCORE_CHANGE_STATUS_LABELS,
  formatScoreNumber,
} from './tt22Utils';
import type { ScoreChangeItem } from './types';

export interface ScoreChangeApprovalsPanelProps {
  canResolve: boolean;
}

export const ScoreChangeApprovalsPanel: React.FC<ScoreChangeApprovalsPanelProps> = ({
  canResolve,
}) => {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [status, setStatus] = useState<string | undefined>('PENDING');
  const [page, setPage] = useState(1);
  const [reviewing, setReviewing] = useState<ScoreChangeItem | null>(null);
  const [form] = Form.useForm<{ status: 'APPROVED' | 'REJECTED'; reviewNotes: string }>();

  const query = useQuery({
    queryKey: ['diem', 'score-changes', status, page, user?.id],
    queryFn: () => diemApi.listScoreChangeRequests({ status, page, size: 20 }, user),
  });

  const resolveMutation = useMutation({
    mutationFn: (values: { status: 'APPROVED' | 'REJECTED'; reviewNotes: string }) =>
      diemApi.resolveScoreChangeRequest(
        reviewing!.id,
        {
          version: reviewing!.version,
          status: values.status,
          reviewNotes: values.reviewNotes.trim(),
        },
        user
      ),
    onSuccess: () => {
      setReviewing(null);
      form.resetFields();
      void queryClient.invalidateQueries({ queryKey: ['diem'] });
      void message.success('Đã xử lý yêu cầu điều chỉnh điểm và ghi nhật ký kiểm toán');
    },
  });

  const formatChangeDiff = (item: ScoreChangeItem) => {
    if (item.oldCommentValue || item.newCommentValue) {
      const oldTxt = item.oldCommentValue ? COMMENT_GRADE_LABELS[item.oldCommentValue] : '—';
      const newTxt = item.newCommentValue ? COMMENT_GRADE_LABELS[item.newCommentValue] : '—';
      return `${oldTxt} → ${newTxt}`;
    }
    return `${formatScoreNumber(item.oldValue)} → ${formatScoreNumber(item.newValue)}`;
  };

  return (
    <Card
      title="Danh sách yêu cầu sửa điểm sau khóa sổ"
      style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}
      extra={
        <Space>
          <Select
            aria-label="Lọc trạng thái yêu cầu sửa điểm"
            allowClear
            placeholder="Tất cả trạng thái"
            style={{ width: 190 }}
            value={status}
            onChange={(val) => {
              setStatus(val);
              setPage(1);
            }}
            options={[
              { value: 'PENDING', label: 'Chờ phê duyệt' },
              { value: 'APPROVED', label: 'Đã phê duyệt' },
              { value: 'REJECTED', label: 'Đã từ chối' },
            ]}
          />
        </Space>
      }
    >
      {query.error && (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 12 }}
          message={query.error instanceof Error ? query.error.message : 'Lỗi tải danh sách'}
          action={
            <Button size="small" onClick={() => void query.refetch()}>
              Thử lại
            </Button>
          }
        />
      )}

      <Table<ScoreChangeItem>
        rowKey="id"
        loading={query.isPending}
        scroll={{ x: 860 }}
        dataSource={query.data?.items ?? []}
        pagination={{
          current: page,
          pageSize: 20,
          total: query.data?.meta.totalElements ?? 0,
          showSizeChanger: false,
          onChange: setPage,
        }}
        columns={[
          { title: 'Học sinh', dataIndex: 'studentName', width: 170 },
          { title: 'Môn học', dataIndex: 'subjectName', width: 120 },
          { title: 'Cột đánh giá', dataIndex: 'assessmentTitle', width: 150 },
          {
            title: 'Điều chỉnh',
            key: 'diff',
            width: 130,
            render: (_, r) => <strong>{formatChangeDiff(r)}</strong>,
          },
          { title: 'Lý do đề xuất', dataIndex: 'reason' },
          {
            title: 'Minh chứng',
            key: 'evidence',
            width: 120,
            render: (_, r) =>
              r.evidenceFileId ? (
                <a href={`/api/v1/files/${r.evidenceFileId}`} target="_blank" rel="noreferrer">
                  Xem tệp
                </a>
              ) : (
                '—'
              ),
          },
          {
            title: 'Trạng thái',
            dataIndex: 'status',
            width: 130,
            render: (st: string) => (
              <Tag color={SCORE_CHANGE_STATUS_COLORS[st] ?? 'default'}>
                {SCORE_CHANGE_STATUS_LABELS[st] ?? st}
              </Tag>
            ),
          },
          ...(canResolve
            ? [
                {
                  title: 'Thao tác',
                  key: 'actions',
                  width: 110,
                  render: (_: unknown, r: ScoreChangeItem) =>
                    r.status === 'PENDING' ? (
                      <Button
                        size="small"
                        type="primary"
                        ghost
                        onClick={() => {
                          setReviewing(r);
                          form.setFieldsValue({ status: 'APPROVED', reviewNotes: '' });
                        }}
                      >
                        Duyệt
                      </Button>
                    ) : null,
                },
              ]
            : []),
        ]}
      />

      <Modal
        open={!!reviewing}
        title="Phê duyệt điều chỉnh điểm sau khóa sổ"
        onCancel={() => setReviewing(null)}
        onOk={() => form.submit()}
        confirmLoading={resolveMutation.isPending}
        okText="Xác nhận quyết định"
        cancelText="Hủy"
        destroyOnHidden
      >
        {resolveMutation.error && (
          <Alert
            type="error"
            showIcon
            style={{ marginBottom: 12 }}
            message={
              resolveMutation.error instanceof Error
                ? resolveMutation.error.message
                : 'Không thể xử lý yêu cầu'
            }
          />
        )}
        {reviewing && (
          <Typography.Paragraph>
            <strong>{reviewing.studentName}</strong> · {reviewing.subjectName} (
            {reviewing.assessmentTitle}): <strong>{formatChangeDiff(reviewing)}</strong>
            <br />
            <Typography.Text type="secondary">Căn cứ: {reviewing.reason}</Typography.Text>
          </Typography.Paragraph>
        )}
        <Form form={form} layout="vertical" onFinish={(v) => { if (!resolveMutation.isPending) resolveMutation.mutate(v); }}>
          <Form.Item name="status" label="Quyết định" rules={[{ required: true }]}>
            <Select
              options={[
                { value: 'APPROVED', label: 'Phê duyệt — cập nhật điểm và tính lại ĐTB/Học bạ' },
                { value: 'REJECTED', label: 'Từ chối — giữ nguyên điểm hiện hành' },
              ]}
            />
          </Form.Item>
          <Form.Item
            name="reviewNotes"
            label="Ý kiến phê duyệt"
            rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập ý kiến xử lý' }]}
          >
            <Input.TextArea rows={3} maxLength={1500} placeholder="Ghi rõ căn cứ phê duyệt / từ chối..." />
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  );
};
