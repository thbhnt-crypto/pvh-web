import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Card,
  Descriptions,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Timeline,
} from 'antd';
import { administrationApi, type AdministrativeRequest } from '../../api/administration';
import { apiClient } from '../../api/client';
import { useAuth } from '../../context/useAuth';
import { ApiError } from '../../types/api';

const PROCEDURE_TYPE_LABELS: Record<string, string> = {
  XIN_CAP_BAN_SAO: 'Xin cấp bản sao học bạ / bằng cấp',
  XIN_CHUYEN_TRUONG: 'Xin chuyển trường',
  XIN_XAC_NHAN: 'Xin giấy xác nhận học sinh',
  XIN_NGHI_HOC_TAM_THOI: 'Xin bảo lưu / nghỉ học tạm thời',
  PHUC_KHAO: 'Đơn phúc khảo bài thi',
  CONTACT: 'Liên hệ / Góp ý công dân',
  GOP_Y: 'Góp ý / Phản ánh',
};

const states: Record<string, string> = {
  SUBMITTED: 'Đã gửi hồ sơ',
  PENDING: 'Chờ tiếp nhận',
  PROCESSING: 'Đang thẩm định',
  APPROVED: 'Đã hoàn thành',
  REJECTED: 'Từ chối',
};

const questionStates: Record<string, { label: string; color: string }> = {
  NEW: { label: 'Chờ trả lời', color: 'gold' },
  ANSWERED: { label: 'Đã trả lời công khai', color: 'green' },
  SPAM: { label: 'Đã đánh dấu Spam', color: 'red' },
};

interface PublicQuestionItem {
  id: number;
  createdAt: string;
  fullName: string;
  address: string | null;
  email: string | null;
  phone: string | null;
  subject: string;
  content: string;
  status: 'NEW' | 'ANSWERED' | 'SPAM';
  answeredBy: number | null;
  answeredByName: string | null;
  answer: string | null;
  answeredAt: string | null;
  version: number;
}

export function RequestsPage() {
  const { hasAnyRole } = useAuth();
  const canModeratePortalQa = hasAnyRole(['van_phong', 'principal', 'hieu_truong', 'pho_hieu_truong']);
  const [activeTab, setActiveTab] = useState<string>('requests');

  // Tab 1: Hồ sơ hành chính một cửa (HSC)
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<string>();
  const [selected, setSelected] = useState<AdministrativeRequest>();
  const [busy, setBusy] = useState(false);
  const [form] = Form.useForm();

  // Tab 2: Hỏi đáp cổng thông tin (HDA — TH-08)
  const [qaPage, setQaPage] = useState(1);
  const [qaStatus, setQaStatus] = useState<string>();
  const [qaKeyword, setQaKeyword] = useState('');
  const [selectedQa, setSelectedQa] = useState<PublicQuestionItem>();
  const [qaBusy, setQaBusy] = useState(false);
  const [qaForm] = Form.useForm<{ answer: string }>();

  const { message } = App.useApp();
  const cache = useQueryClient();

  const q = useQuery({
    queryKey: ['admin-requests', status, page],
    queryFn: () => administrationApi.list(status, page),
  });
  const staff = useQuery({ queryKey: ['office-staff'], queryFn: administrationApi.staff });
  const history = useQuery({
    queryKey: ['request-messages', selected?.id],
    queryFn: () => administrationApi.messages(selected!.id),
    enabled: !!selected,
  });

  const qaQuery = useQuery({
    queryKey: ['portal-questions', qaStatus, qaKeyword, qaPage],
    queryFn: () =>
      apiClient.getPaginated<PublicQuestionItem>('/admin/portal-questions', {
        params: { status: qaStatus, q: qaKeyword.trim() || undefined, page: qaPage, size: 20 },
      }),
    enabled: canModeratePortalQa && activeTab === 'questions',
  });

  async function markQuestionSpam(item: PublicQuestionItem) {
    setQaBusy(true);
    try {
      await apiClient.put<PublicQuestionItem>(`/admin/portal-questions/${item.id}/spam`, {
        version: item.version,
      });
      if (selectedQa?.id === item.id) setSelectedQa(undefined);
      await cache.invalidateQueries({ queryKey: ['portal-questions'] });
      void message.success('Đã đánh dấu câu hỏi là Spam (ẩn khỏi trang công khai).');
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        await cache.invalidateQueries({ queryKey: ['portal-questions'] });
        void message.warning('Câu hỏi vừa được cập nhật ở phiên khác. Đã tải lại danh sách.');
      } else {
        void message.error(e instanceof Error ? e.message : 'Không thể đánh dấu Spam.');
      }
    } finally {
      setQaBusy(false);
    }
  }

  return (
    <Space direction="vertical" style={{ width: '100%' }}>
      <h1>Tiếp nhận hồ sơ &amp; Góp ý</h1>

      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        items={[
          {
            key: 'requests',
            label: 'Hồ sơ hành chính một cửa',
            children: (
              <Card>
                <Select
                  placeholder="Tất cả trạng thái"
                  allowClear
                  value={status}
                  style={{ width: 240, marginBottom: 16 }}
                  options={Object.entries(states).map(([value, label]) => ({ value, label }))}
                  onChange={(s) => {
                    setStatus(s);
                    setPage(1);
                  }}
                />
                {q.error && (
                  <Alert
                    type="error"
                    message={q.error.message}
                    action={<Button onClick={() => void q.refetch()}>Thử lại</Button>}
                  />
                )}
                <Table
                  rowKey="id"
                  loading={q.isLoading}
                  dataSource={q.data?.data}
                  scroll={{ x: 800 }}
                  pagination={{
                    current: page,
                    pageSize: 20,
                    total: q.data?.meta.totalElements,
                    onChange: setPage,
                  }}
                  columns={[
                    { title: 'Người nộp', dataIndex: 'fullName' },
                    {
                      title: 'Loại',
                      dataIndex: 'procedureType',
                      render: (v: string) => PROCEDURE_TYPE_LABELS[v] ?? v,
                    },
                    {
                      title: 'Ngày nộp',
                      render: (_, r) => new Date(r.submittedAt).toLocaleString('vi-VN'),
                    },
                    { title: 'Trạng thái', render: (_, r) => states[r.status] ?? r.status },
                    {
                      title: 'Cán bộ',
                      render: (_, r) =>
                        staff.data?.find((s) => s.id === r.assignedTo)?.fullName || 'Chưa phân công',
                    },
                    {
                      title: 'Ngày hẹn trả',
                      render: (_, r) =>
                        r.appointmentDate
                          ? new Date(`${r.appointmentDate}T00:00:00`).toLocaleDateString('vi-VN')
                          : 'Chưa hẹn',
                    },
                    {
                      title: 'Xử lý',
                      render: (_, r) => (
                        <Button
                          onClick={() => {
                            setSelected(r);
                            form.setFieldsValue({
                              status: r.status,
                              assignedTo: r.assignedTo,
                              note: r.note,
                              appointmentDate: r.appointmentDate,
                            });
                          }}
                        >
                          Mở hồ sơ
                        </Button>
                      ),
                    },
                  ]}
                />
              </Card>
            ),
          },
          ...(canModeratePortalQa
            ? [
                {
                  key: 'questions',
                  label: 'Hỏi đáp cổng thông tin',
                  children: (
                    <Card>
                      <Space wrap style={{ marginBottom: 16 }}>
                        <Select
                          placeholder="Tất cả trạng thái câu hỏi"
                          allowClear
                          value={qaStatus}
                          style={{ width: 230 }}
                          options={Object.entries(questionStates).map(([value, cfg]) => ({
                            value,
                            label: cfg.label,
                          }))}
                          onChange={(s) => {
                            setQaStatus(s);
                            setQaPage(1);
                          }}
                        />
                        <Input.Search
                          allowClear
                          placeholder="Tìm tiêu đề, người gửi, nội dung..."
                          style={{ width: 300 }}
                          onSearch={(val) => {
                            setQaKeyword(val);
                            setQaPage(1);
                          }}
                        />
                      </Space>
                      {qaQuery.error && (
                        <Alert
                          type="error"
                          showIcon
                          style={{ marginBottom: 16 }}
                          message={qaQuery.error.message}
                          action={<Button onClick={() => void qaQuery.refetch()}>Thử lại</Button>}
                        />
                      )}
                      <Table<PublicQuestionItem>
                        rowKey="id"
                        loading={qaQuery.isLoading}
                        dataSource={qaQuery.data?.data}
                        scroll={{ x: 860 }}
                        pagination={{
                          current: qaPage,
                          pageSize: 20,
                          total: qaQuery.data?.meta.totalElements,
                          onChange: setQaPage,
                        }}
                        columns={[
                          { title: 'Người hỏi', dataIndex: 'fullName', width: 180 },
                          { title: 'Chủ đề câu hỏi', dataIndex: 'subject' },
                          {
                            title: 'Ngày gửi',
                            width: 165,
                            render: (_, r) => new Date(r.createdAt).toLocaleString('vi-VN'),
                          },
                          {
                            title: 'Trạng thái',
                            width: 165,
                            render: (_, r) => {
                              const cfg = questionStates[r.status] ?? {
                                label: r.status,
                                color: 'default',
                              };
                              return <Tag color={cfg.color}>{cfg.label}</Tag>;
                            },
                          },
                          {
                            title: 'Thao tác',
                            width: 220,
                            render: (_, r) => (
                              <Space wrap>
                                <Button
                                  type="primary"
                                  size="small"
                                  onClick={() => {
                                    setSelectedQa(r);
                                    qaForm.setFieldsValue({ answer: r.answer ?? '' });
                                  }}
                                >
                                  {r.status === 'ANSWERED' ? 'Xem / Sửa trả lời' : 'Trả lời'}
                                </Button>
                                {r.status !== 'SPAM' && (
                                  <Popconfirm
                                    title="Đánh dấu câu hỏi này là Spam và ẩn khỏi trang Hỏi đáp công khai?"
                                    onConfirm={() => void markQuestionSpam(r)}
                                  >
                                    <Button size="small" danger loading={qaBusy}>
                                      Đánh dấu Spam
                                    </Button>
                                  </Popconfirm>
                                )}
                              </Space>
                            ),
                          },
                        ]}
                      />
                    </Card>
                  ),
                },
              ]
            : []),
        ]}
      />

      <Modal
        title="Tiếp nhận / Thẩm định hồ sơ"
        open={!!selected}
        onCancel={() => {
          if (!busy) setSelected(undefined);
        }}
        closable={!busy}
        maskClosable={!busy}
        keyboard={!busy}
        cancelButtonProps={{ disabled: busy }}
        width={850}
        onOk={() => form.submit()}
        confirmLoading={busy}
        okText="Lưu trạng thái"
      >
        {selected && (
          <>
            <Descriptions
              bordered
              column={2}
              items={[
                { key: 'name', label: 'Họ tên', children: selected.fullName },
                {
                  key: 'procedureType',
                  label: 'Loại thủ tục',
                  children: PROCEDURE_TYPE_LABELS[selected.procedureType] ?? selected.procedureType,
                },
                {
                  key: 'phone',
                  label: 'Liên hệ',
                  children: `${selected.phone} / ${selected.email || ''}`,
                },
                {
                  key: 'student',
                  label: 'Học sinh / Lớp',
                  children: `${selected.studentCode || ''} / ${selected.studentClass || ''}`,
                },
                {
                  key: 'reason',
                  label: 'Nội dung',
                  span: 2,
                  children: <p style={{ whiteSpace: 'pre-wrap' }}>{selected.reason}</p>,
                },
              ]}
            />
            <p>
              Tệp đính kèm:{' '}
              {selected.attachmentIds.map((id, i) => (
                <a key={id} href={`/api/v1/files/${id}`} style={{ marginRight: 12 }}>
                  Tải tệp {i + 1}
                </a>
              ))}
            </p>
            <Form
              form={form}
              layout="vertical"
              disabled={busy}
              onFinish={async (v) => {
                if (busy) return;
                setBusy(true);
                try {
                  await administrationApi.update(
                    selected,
                    v.status,
                    v.note,
                    v.assignedTo,
                    v.appointmentDate || null,
                  );
                  setSelected(undefined);
                  await cache.invalidateQueries({ queryKey: ['admin-requests'] });
                  void message.success('Đã cập nhật hồ sơ');
                } catch (e) {
                  if (e instanceof ApiError && e.status === 409) {
                    setSelected(undefined);
                    await cache.invalidateQueries({ queryKey: ['admin-requests'] });
                    void message.warning(
                      'Hồ sơ vừa được cán bộ khác cập nhật. Danh sách đã tải lại; hãy mở hồ sơ để xem phiên bản mới.',
                    );
                  } else {
                    void message.error(e instanceof Error ? e.message : 'Lưu thất bại');
                  }
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Form.Item name="status" label="Trạng thái" rules={[{ required: true }]}>
                <Select
                  options={(selected.status === 'PENDING' || selected.status === 'SUBMITTED'
                    ? [selected.status, 'PROCESSING', 'REJECTED']
                    : selected.status === 'PROCESSING'
                      ? ['PROCESSING', 'APPROVED', 'REJECTED']
                      : [selected.status]
                  ).map((value) => ({ value, label: states[value] ?? value }))}
                />
              </Form.Item>
              <Form.Item name="assignedTo" label="Phân công cán bộ">
                <Select
                  allowClear
                  showSearch
                  optionFilterProp="label"
                  options={staff.data?.map((s) => ({ value: s.id, label: s.fullName }))}
                />
              </Form.Item>
              <Form.Item name="appointmentDate" label="Ngày hẹn trả kết quả (có thể để trống)">
                <Input type="date" />
              </Form.Item>
              <Form.Item
                name="note"
                label="Phản hồi người nộp (người giữ mã tra cứu sẽ thấy)"
                rules={[{ required: true, whitespace: true }]}
              >
                <Input.TextArea rows={3} maxLength={2000} />
              </Form.Item>
            </Form>
            {history.error && <Alert type="error" message={history.error.message} />}
            <h3>Lịch sử tiếp nhận &amp; phân công</h3>
            <Timeline
              items={history.data?.map((m) => ({
                children: (
                  <span>
                    {new Date(m.createdAt).toLocaleString('vi-VN')} · {states[m.action] || m.action}{' '}
                    · {staff.data?.find((s) => s.id === m.actorId)?.fullName || 'Cán bộ'}:{' '}
                    {m.message}
                  </span>
                ),
              }))}
            />
          </>
        )}
      </Modal>

      <Modal
        title="Trả lời câu hỏi Cổng thông tin (Hỏi đáp Liên hệ)"
        open={!!selectedQa}
        onCancel={() => {
          if (!qaBusy) setSelectedQa(undefined);
        }}
        width={780}
        onOk={() => qaForm.submit()}
        confirmLoading={qaBusy}
        okText="Đăng câu trả lời"
        cancelText="Đóng"
        destroyOnClose
      >
        {selectedQa && (
          <>
            <Descriptions
              bordered
              size="small"
              column={2}
              style={{ marginBottom: 16 }}
              items={[
                { key: 'name', label: 'Người gửi', children: selectedQa.fullName },
                {
                  key: 'contact',
                  label: 'Liên hệ',
                  children: `${selectedQa.phone || '—'} / ${selectedQa.email || '—'}`,
                },
                { key: 'addr', label: 'Địa chỉ', children: selectedQa.address || '—', span: 2 },
                { key: 'subj', label: 'Tiêu đề', children: selectedQa.subject, span: 2 },
                {
                  key: 'content',
                  label: 'Nội dung câu hỏi',
                  span: 2,
                  children: <div style={{ whiteSpace: 'pre-wrap' }}>{selectedQa.content}</div>,
                },
              ]}
            />
            <Form
              form={qaForm}
              layout="vertical"
              disabled={qaBusy}
              onFinish={async (v) => {
                if (qaBusy || !selectedQa) return;
                setQaBusy(true);
                try {
                  await apiClient.put<PublicQuestionItem>(
                    `/admin/portal-questions/${selectedQa.id}/answer`,
                    {
                      version: selectedQa.version,
                      answer: v.answer.trim(),
                    },
                  );
                  setSelectedQa(undefined);
                  await cache.invalidateQueries({ queryKey: ['portal-questions'] });
                  void message.success('Đã lưu và công bố câu trả lời trên trang Hỏi đáp.');
                } catch (e) {
                  if (e instanceof ApiError && e.status === 409) {
                    setSelectedQa(undefined);
                    await cache.invalidateQueries({ queryKey: ['portal-questions'] });
                    void message.warning(
                      'Câu hỏi đã được cập nhật bởi phiên khác. Danh sách đã được làm mới.',
                    );
                  } else {
                    void message.error(e instanceof Error ? e.message : 'Không thể lưu câu trả lời.');
                  }
                } finally {
                  setQaBusy(false);
                }
              }}
            >
              <Form.Item
                name="answer"
                label="Nội dung phản hồi chính thức của Nhà trường (hiển thị tại /Hoidap)"
                rules={[
                  { required: true, whitespace: true, message: 'Vui lòng nhập nội dung câu trả lời' },
                ]}
              >
                <Input.TextArea
                  rows={4}
                  maxLength={4000}
                  placeholder="Nhập câu trả lời hướng dẫn phụ huynh / học sinh..."
                />
              </Form.Item>
            </Form>
          </>
        )}
      </Modal>
    </Space>
  );
}
