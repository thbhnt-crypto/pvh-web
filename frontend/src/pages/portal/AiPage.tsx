import { useRef, useState } from 'react';
import { Alert, App, Button, Card, Checkbox, Form, Input, Popconfirm, Select, Space, Table, Tag } from 'antd';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../api/client';
import { authApi } from '../../api/auth';
import { useAuth } from '../../context/useAuth';
import { AsyncStateView } from '../../components/common/AsyncStateView';
import { PersonalRecords } from './PersonalRecords';

interface Answer {
  receiptId: string | null;
  answer: string;
  citations: { chunkId: string; sourceId: number; revision: number; title: string; url: string }[];
  refused: boolean;
  draft: boolean;
  status?: string;
  answerMode?: string;
  policyVersion?: string;
}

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

function AiChatSession({ publicView = false }: { publicView?: boolean }) {
  const [turns, setTurns] = useState<Array<{ question: string; answer: Answer }>>([]);
  const [ratedReceipts, setRatedReceipts] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<Error>();
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState('ask');
  const { user } = useAuth();
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const labels: Record<string, string> = {
    WELCOME: 'Trợ lý DEMO',
    OUT_OF_SCOPE: 'Ngoài phạm vi',
    POLICY_REFUSAL: 'Yêu cầu không được hỗ trợ',
    AUTH_REQUIRED: 'Cần đăng nhập',
    PERSONAL_TOOL_REQUIRED: 'Dùng tra cứu cá nhân',
    CLARIFY: 'Cần làm rõ',
    INSUFFICIENT_EVIDENCE: 'Chưa đủ thông tin',
  };
  const tools = !publicView && user?.grants.some(g => g.scopeType === 'GLOBAL' && g.scopeId === '*' && ['principal', 'hieu_truong', 'pho_hieu_truong', 'giao_vu', 'van_phong'].includes(g.roleId));

  const submitFeedback = (receiptId: string, helpful: boolean) => {
    if (ratedReceipts[receiptId]) return;
    setRatedReceipts(prev => ({ ...prev, [receiptId]: true }));
    void apiClient
      .post('/ai/feedback', { receiptId, helpful })
      .then(() => message.success('Đã nhận phản hồi'))
      .catch(e => {
        setRatedReceipts(prev => ({ ...prev, [receiptId]: false }));
        void message.error((e as Error).message);
      });
  };

  return (
    <Card title="Trợ lý nhà trường — DEMO">
      <Alert
        type="info"
        showIcon
        message="Đang dùng hướng dẫn DEMO, chưa phải quy định chính thức của trường."
        description="Chưa bật API: trích hướng dẫn từ cơ sở dữ liệu. Đã cấu hình và bật API: tổng hợp câu trả lời từ nguồn được phép. Điểm và hồ sơ cá nhân chỉ xem qua công cụ đã kiểm quyền."
      />
      <Space wrap style={{ margin: '16px 0' }}>
        {['Đăng nhập tài khoản ở đâu?', 'Xem điểm học tập ở đâu?', 'Đăng ký mượn sách thư viện thế nào?'].map(question => (
          <Button key={question} disabled={busy} style={{ whiteSpace: 'normal', height: 'auto', textAlign: 'left' }} onClick={() => { form.setFieldValue('question', question); form.submit(); }}>
            {question}
          </Button>
        ))}
      </Space>
      <div aria-live="polite">
        {turns.map((turn, i) => (
          <section key={i} style={{ marginBottom: 20, overflowWrap: 'anywhere' }}>
            <p><strong>Bạn:</strong> {turn.question}</p>
            <Tag color={turn.answer.refused ? 'orange' : 'blue'}>
              {labels[turn.answer.status || ''] || (turn.answer.answerMode === 'DEMO_EXCERPT' ? 'Trích hướng dẫn DEMO' : turn.answer.answerMode === 'SEARCH' ? 'Trích đoạn tài liệu' : 'Có nguồn tham khảo')}
            </Tag>
            {turn.answer.draft && <Alert type="warning" message="Bản nháp cần cán bộ biên tập và duyệt trước khi công bố" />}
            <p style={{ whiteSpace: 'pre-wrap' }}>{turn.answer.answer}</p>
            <Space wrap>
              {turn.answer.citations.map(c => (
                <a key={c.chunkId} href={c.url} target="_blank" rel="noopener noreferrer">
                  <Tag style={{ whiteSpace: 'normal' }}>{c.title} · bản {c.revision}</Tag>
                </a>
              ))}
            </Space>
            {turn.answer.receiptId && (
              <Space>
                <Button disabled={!!ratedReceipts[turn.answer.receiptId]} onClick={() => submitFeedback(turn.answer.receiptId!, true)}>Hữu ích</Button>
                <Button disabled={!!ratedReceipts[turn.answer.receiptId]} onClick={() => submitFeedback(turn.answer.receiptId!, false)}>Chưa hữu ích</Button>
              </Space>
            )}
            {turn.answer.status === 'AUTH_REQUIRED' && <p><a href="/login">Đăng nhập để tra cứu học tập</a></p>}
            {turn.answer.status === 'PERSONAL_TOOL_REQUIRED' && <p><a href="/portal/tro-ly-ai">Mở tra cứu học tập cá nhân</a></p>}
          </section>
        ))}
      </div>
      <Form
        form={form}
        layout="vertical"
        onFinish={async ({ question }) => {
          if (busy) return;
          setBusy(true);
          setError(undefined);
          try {
            await authApi.getCsrf();
            const answer = await apiClient.post<Answer>(publicView ? '/public/ai/' + mode : `/ai/${mode}`, { question: question.trim() });
            setTurns(previous => [...previous.slice(-9), { question, answer }]);
            form.resetFields(['question']);
          } catch (e) {
            setError(e as Error);
          } finally {
            setBusy(false);
          }
        }}
      >
        <Select aria-label="Công cụ AI" disabled={busy} value={mode} style={{ width: 290, maxWidth: '100%' }} onChange={v => setMode(v)} options={[{ value: 'ask', label: 'Hỏi đáp có nguồn — tự động' }, { value: 'search', label: 'Tìm trích đoạn tài liệu' }, ...(tools ? [{ value: 'summarize', label: 'Tóm tắt (cần LLM)' }, { value: 'draft-announcement', label: 'Soạn nháp (cần LLM)' }] : [])]} />
        <Form.Item name="question" label="Bạn cần hỗ trợ việc gì?" rules={[{ required: true, whitespace: true, min: 1, max: 1000 }]}>
          <Input.TextArea aria-label="Câu hỏi cho trợ lý" disabled={busy} rows={3} maxLength={1000} showCount />
        </Form.Item>
        <Space wrap>
          <Button htmlType="submit" type="primary" loading={busy}>Gửi câu hỏi</Button>
          <Button disabled={busy || !turns.length} onClick={() => { setTurns([]); setError(undefined); }}>Xóa hội thoại</Button>
        </Space>
      </Form>
      {error && <Alert style={{ marginTop: 16 }} type="error" message="Chưa gửi được câu hỏi, bạn thử lại sau." description={error.message} />}
    </Card>
  );
}

export function AiChat({ publicView = false }: { publicView?: boolean }) {
  const { user } = useAuth();
  return <AiChatSession key={user?.id ?? 'guest'} publicView={publicView} />;
}

function KnowledgeAdmin() {
  const qc = useQueryClient();
  const { message } = App.useApp();
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [form] = Form.useForm();
  const [sourceType, setSourceType] = useState('DOCUMENT');
  const { user } = useAuth();
  const principal = user?.grants.some(g => ['principal', 'hieu_truong', 'pho_hieu_truong'].includes(g.roleId) && g.scopeType === 'GLOBAL' && g.scopeId === '*');
  const origins = useInfiniteQuery({
    queryKey: ['knowledge-origins', sourceType],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => apiClient.getPaginated<{ id: number; title: string; status: string; revision: number; category: string }>(sourceType === 'DOCUMENT' ? '/admin/documents' : '/admin/articles', { params: { status: 'PUBLISHED', size: 100, page: pageParam } }),
    getNextPageParam: last => last.meta.page < last.meta.totalPages ? last.meta.page + 1 : undefined,
  });
  const q = useQuery({ queryKey: ['knowledge'], queryFn: () => apiClient.get<Source[]>('/ai/knowledge'), refetchInterval: 15000 });
  return (
    <Card title="Quản lý kho tri thức">
      <Alert
        type="info"
        message="Chỉ nhập quy định, thủ tục, thông báo đã duyệt. Không nhập hồ sơ, điểm, chuyên cần hoặc dữ liệu cá nhân. Tài liệu thư viện thuộc nhóm Quy định nhà trường, Thủ tục hành chính hoặc Thông báo công khai. Việc nạp tri thức cần bật cấu hình và các dịch vụ nền sẵn sàng."
      />
      <Form
        form={form}
        layout="inline"
        initialValues={{ sourceType: 'DOCUMENT' }}
        onFinish={async v => {
          if (busyRef.current) return;
          busyRef.current = true;
          setBusy(true);
          try {
            await apiClient.post('/ai/knowledge', v);
            void qc.invalidateQueries({ queryKey: ['knowledge'] });
            void message.success('Đã ghi nhận nguồn chờ nhập');
          } catch (e) {
            void message.error((e as Error).message);
          } finally {
            busyRef.current = false;
            setBusy(false);
          }
        }}
      >
        <Form.Item name="sourceType"><Select disabled={busy} onChange={v => { setSourceType(v); form.resetFields(['sourceId']); }} options={[{ value: 'DOCUMENT', label: 'Tài liệu thư viện' }, { value: 'CONTENT', label: 'Bài viết cổng thông tin (BGH)', disabled: !principal }]} /></Form.Item>
        <Form.Item name="sourceId" label="Nguồn đã công bố" rules={[{ required: true }]}>
          <Select
            style={{ width: 300 }}
            showSearch
            optionFilterProp="label"
            placeholder="Chọn tên tài liệu hoặc bài viết"
            loading={origins.isFetching}
            disabled={busy}
            popupRender={menu => <>{menu}{origins.hasNextPage && <Button block type="link" loading={origins.isFetchingNextPage} onClick={() => void origins.fetchNextPage()}>Tải thêm nguồn</Button>}</>}
            options={origins.data?.pages.flatMap(page => page.data).filter(o => o.status === 'PUBLISHED' && (sourceType === 'CONTENT' || ['SCHOOL_POLICY', 'PROCEDURE', 'PUBLIC_NOTICE'].includes(o.category))).map(o => ({ value: o.id, label: o.title + ' · bản ' + o.revision }))}
          />
        </Form.Item>
        <Form.Item name="noPersonalData" valuePropName="checked" rules={[{ validator: (_, v) => v ? Promise.resolve() : Promise.reject(new Error('Cần xác nhận nội dung')) }]}>
          <Checkbox>Tôi đã kiểm tra không có dữ liệu cá nhân</Checkbox>
        </Form.Item>
        <Button htmlType="submit" loading={busy}>Đưa vào kho</Button>
      </Form>
      {origins.error && <Alert type="error" message={origins.error.message} />}
      <AsyncStateView loading={q.isLoading} error={q.error}>
        <Table rowKey="id" dataSource={q.data} scroll={{ x: 850 }} columns={[
          { title: 'ID', dataIndex: 'id' },
          { title: 'Tên', dataIndex: 'title' },
          { title: 'Nguồn', render: (_, s) => `${SOURCE_TYPE_LABELS[s.source_type] ?? s.source_type} #${s.source_id}` },
          { title: 'Bản', dataIndex: 'revision' },
          {
            title: 'Trạng thái',
            render: (_, s) => {
              const st = s.enabled ? s.ingest_status : 'DISABLED';
              return (
                <Tag color={st === 'READY' ? 'green' : st === 'FAILED' ? 'red' : st === 'PENDING' ? 'gold' : 'default'}>
                  {INGEST_STATUS_LABELS[st] ?? st}
                </Tag>
              );
            },
          },
          { title: 'Lỗi', dataIndex: 'ingest_error' },
          {
            title: 'Thao tác',
            render: (_, s) => s.enabled && (
              <Popconfirm title="Loại nguồn khỏi kho AI?" onConfirm={() => apiClient.delete(`/ai/knowledge/${s.id}`).then(() => qc.invalidateQueries({ queryKey: ['knowledge'] })).catch(e => message.error(e.message))}>
                <Button danger>Vô hiệu hóa</Button>
              </Popconfirm>
            ),
          },
        ]} />
      </AsyncStateView>
    </Card>
  );
}

export function AiPage() {
  const { user } = useAuth();
  const manage = user?.grants.some(g => g.scopeType === 'GLOBAL' && g.scopeId === '*' && ['principal', 'hieu_truong', 'pho_hieu_truong', 'thu_thu'].includes(g.roleId));
  const personal = user?.grants.some(g => ['student', 'guardian', 'principal', 'hieu_truong', 'pho_hieu_truong', 'giao_vu', 'teacher', 'gv_bomon', 'gv_chunhiem'].includes(g.roleId));
  return <Space direction="vertical" style={{ width: '100%' }} size="large">{personal && <PersonalRecords key={user?.id} />}<AiChat />{manage && <KnowledgeAdmin />}</Space>;
}
