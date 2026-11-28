import { useRef, useState } from 'react';
import {
  Alert,
  App,
  Button,
  Card,
  Checkbox,
  Collapse,
  Form,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import { useAuth } from '../../context/useAuth';
import { AsyncStateView } from '../../components/common/AsyncStateView';
import { SchoolAiChatPanel } from '../../features/tro-ly-ai/SchoolAiChatPanel';
import { PersonalRecords } from './PersonalRecords';

interface Source {
  id: number;
  source_type: string;
  source_id: number;
  revision: number;
  title: string;
  enabled: boolean;
  ingest_status: string;
  ingest_error: string | null;
}

const SOURCE_TYPE_LABELS: Record<string, string> = {
  DOCUMENT: 'Tài liệu thư viện',
  CONTENT: 'Bài viết cổng thông tin',
};

const INGEST_STATUS_LABELS: Record<string, string> = {
  READY: 'Sẵn sàng',
  PENDING: 'Đang chờ nạp',
  FAILED: 'Lỗi nạp',
  DISABLED: 'Đã tắt',
};

export function AiChat({ publicView = false }: { publicView?: boolean }) {
  const { user } = useAuth();
  return <SchoolAiChatPanel key={user?.id ?? 'guest'} publicView={publicView} compact={publicView} />;
}

function KnowledgeAdmin() {
  const qc = useQueryClient();
  const { message } = App.useApp();
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [form] = Form.useForm();
  const [sourceType, setSourceType] = useState('DOCUMENT');
  const { user } = useAuth();
  const principal = user?.grants.some(
    (g) =>
      ['principal', 'hieu_truong', 'pho_hieu_truong'].includes(g.roleId) &&
      g.scopeType === 'GLOBAL' &&
      g.scopeId === '*'
  );
  const origins = useInfiniteQuery({
    queryKey: ['knowledge-origins', sourceType],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      apiClient.getPaginated<{
        id: number;
        title: string;
        status: string;
        revision: number;
        category: string;
      }>(sourceType === 'DOCUMENT' ? '/admin/documents' : '/admin/articles', {
        params: { status: 'PUBLISHED', size: 100, page: pageParam },
      }),
    getNextPageParam: (last) =>
      last.meta.page < last.meta.totalPages ? last.meta.page + 1 : undefined,
  });
  const q = useQuery({
    queryKey: ['knowledge'],
    queryFn: () => apiClient.get<Source[]>('/ai/knowledge'),
    refetchInterval: 15000,
  });

  return (
    <Card title="Quản lý kho tri thức quy chế & văn bản nhà trường">
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 14 }}
        message="Chỉ đưa vào kho các quy định, thủ tục, thông báo đã duyệt (không đưa hồ sơ, điểm số hay dữ liệu cá nhân). Trợ lý tự động tra cứu toàn văn trên PostgreSQL kèm trích dẫn nguồn ngay cả khi dịch vụ mô hình ngoài đang tắt."
      />
      <Form
        form={form}
        layout="inline"
        style={{ rowGap: 8, marginBottom: 12 }}
        initialValues={{ sourceType: 'DOCUMENT' }}
        onFinish={async (v) => {
          if (busyRef.current) return;
          busyRef.current = true;
          setBusy(true);
          try {
            await apiClient.post('/ai/knowledge', v);
            void qc.invalidateQueries({ queryKey: ['knowledge'] });
            void message.success('Đã ghi nhận nguồn vào kho tri thức');
          } catch (e) {
            void message.error((e as Error).message);
          } finally {
            busyRef.current = false;
            setBusy(false);
          }
        }}
      >
        <Form.Item name="sourceType">
          <Select
            disabled={busy}
            onChange={(v) => {
              setSourceType(v);
              form.resetFields(['sourceId']);
            }}
            options={[
              { value: 'DOCUMENT', label: 'Tài liệu thư viện' },
              {
                value: 'CONTENT',
                label: 'Bài viết cổng thông tin (BGH)',
                disabled: !principal,
              },
            ]}
          />
        </Form.Item>
        <Form.Item name="sourceId" label="Nguồn đã công bố" rules={[{ required: true }]}>
          <Select
            style={{ width: 300, maxWidth: '100%' }}
            showSearch
            optionFilterProp="label"
            placeholder="Chọn tên tài liệu hoặc bài viết"
            loading={origins.isFetching}
            disabled={busy}
            popupRender={(menu) => (
              <>
                {menu}
                {origins.hasNextPage && (
                  <Button
                    block
                    type="link"
                    loading={origins.isFetchingNextPage}
                    onClick={() => void origins.fetchNextPage()}
                  >
                    Tải thêm nguồn
                  </Button>
                )}
              </>
            )}
            options={origins.data?.pages
              .flatMap((page) => page.data)
              .filter(
                (o) =>
                  o.status === 'PUBLISHED' &&
                  (sourceType === 'CONTENT' ||
                    ['SCHOOL_POLICY', 'PROCEDURE', 'PUBLIC_NOTICE'].includes(o.category))
              )
              .map((o) => ({ value: o.id, label: `${o.title} · bản ${o.revision}` }))}
          />
        </Form.Item>
        <Form.Item
          name="noPersonalData"
          valuePropName="checked"
          rules={[
            {
              validator: (_, v) =>
                v ? Promise.resolve() : Promise.reject(new Error('Cần xác nhận nội dung')),
            },
          ]}
        >
          <Checkbox>Tôi đã kiểm tra không có dữ liệu cá nhân</Checkbox>
        </Form.Item>
        <Button htmlType="submit" loading={busy}>
          Đưa vào kho
        </Button>
      </Form>
      {origins.error && <Alert type="error" message={origins.error.message} />}
      <AsyncStateView loading={q.isLoading} error={q.error}>
        <Table
          rowKey="id"
          dataSource={q.data}
          scroll={{ x: 850 }}
          columns={[
            { title: 'ID', dataIndex: 'id' },
            { title: 'Tên', dataIndex: 'title' },
            {
              title: 'Nguồn',
              render: (_, s) =>
                `${SOURCE_TYPE_LABELS[s.source_type] ?? s.source_type} #${s.source_id}`,
            },
            { title: 'Bản', dataIndex: 'revision' },
            {
              title: 'Trạng thái',
              render: (_, s) => {
                const st = s.enabled ? s.ingest_status : 'DISABLED';
                return (
                  <Tag
                    color={
                      st === 'READY'
                        ? 'green'
                        : st === 'FAILED'
                          ? 'red'
                          : st === 'PENDING'
                            ? 'gold'
                            : 'default'
                    }
                  >
                    {INGEST_STATUS_LABELS[st] ?? st}
                  </Tag>
                );
              },
            },
            { title: 'Ghi chú', render: (_, s) => s.ingest_error || '—' },
            {
              title: 'Thao tác',
              render: (_, s) =>
                s.enabled && (
                  <Popconfirm
                    title="Loại nguồn khỏi kho AI?"
                    onConfirm={() =>
                      apiClient
                        .delete(`/ai/knowledge/${s.id}`)
                        .then(() => qc.invalidateQueries({ queryKey: ['knowledge'] }))
                        .catch((e) => message.error(e.message))
                    }
                  >
                    <Button danger size="small">
                      Vô hiệu hóa
                    </Button>
                  </Popconfirm>
                ),
            },
          ]}
        />
      </AsyncStateView>
    </Card>
  );
}

export function AiPage() {
  const { user } = useAuth();
  const manage = user?.grants.some(
    (g) =>
      g.scopeType === 'GLOBAL' &&
      g.scopeId === '*' &&
      ['principal', 'hieu_truong', 'pho_hieu_truong', 'thu_thu'].includes(g.roleId)
  );
  const personal = user?.grants.some((g) =>
    [
      'student',
      'guardian',
      'principal',
      'hieu_truong',
      'pho_hieu_truong',
      'giao_vu',
      'teacher',
      'gv_bomon',
      'gv_chunhiem',
      'to_truong',
      'to_pho',
    ].includes(g.roleId)
  );

  return (
    <Space direction="vertical" style={{ width: '100%', minWidth: 0 }} size="large">
      <div>
        <Typography.Title level={2} style={{ margin: 0, color: '#173B5B' }}>
          Trợ lý AI Nhà trường
        </Typography.Title>
        <Typography.Text type="secondary">
          Hỏi đáp dữ liệu học tập / giảng dạy theo phân quyền, tra cứu quy chế Thông tư 22 có trích dẫn nguồn và hỗ trợ học đường.
        </Typography.Text>
      </div>

      <SchoolAiChatPanel key={user?.id ?? 'guest'} />

      {personal && (
        <Collapse
          items={[
            {
              key: 'personal-records',
              label: 'Bảng tra cứu nhanh hồ sơ & lịch công tác theo biểu mẫu',
              children: <PersonalRecords key={user?.id} />,
            },
          ]}
        />
      )}

      {manage && <KnowledgeAdmin />}
    </Space>
  );
}
