import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Card,
  Descriptions,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
} from 'antd';
import { History, KeyRound, Lock, Plus, RefreshCw, Unlock } from 'lucide-react';
import {
  CARD_STATUS_COLORS,
  CARD_STATUS_LABELS,
  LOAN_STATUS_COLORS,
  LOAN_STATUS_LABELS,
  formatLibraryBusinessError,
  formatLibraryShortDate,
  schoolLibraryApi,
  type LibraryCardDto,
  type LibraryCardType,
  type PhysicalLoanDto,
} from '../physicalApi';

export interface LibrarianCardsPanelProps {
  readOnly?: boolean;
}

export const LibrarianCardsPanel: React.FC<LibrarianCardsPanelProps> = ({ readOnly = false }) => {
  const { message } = App.useApp();
  const queryClient = useQueryClient();

  const [queryText, setQueryText] = useState('');
  const [statusFilter, setStatusFilter] = useState<string | undefined>(undefined);
  const [cardTypeFilter, setCardTypeFilter] = useState<string | undefined>(undefined);
  const [page, setPage] = useState(1);

  const [issueOpen, setIssueOpen] = useState(false);
  const [reasonModal, setReasonModal] = useState<{
    card: LibraryCardDto;
    kind: 'LOCK' | 'REISSUE';
  } | null>(null);
  const [historyCard, setHistoryCard] = useState<LibraryCardDto | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [issueForm] = Form.useForm<{
    userId: number;
    cardType: LibraryCardType;
    cardNo?: string;
  }>();
  const [reasonForm] = Form.useForm<{ reason: string }>();

  const cardsQuery = useQuery({
    queryKey: ['library-admin', 'cards', queryText, statusFilter, cardTypeFilter, page],
    queryFn: () =>
      schoolLibraryApi.listCards({
        q: queryText || undefined,
        status: statusFilter,
        cardType: cardTypeFilter,
        page,
        size: 15,
      }),
    retry: false,
  });

  const historyLoansQuery = useQuery({
    queryKey: ['library-admin', 'card-loans', historyCard?.id, historyCard?.userId],
    queryFn: () =>
      schoolLibraryApi.listLoans({
        userId: historyCard!.userId,
        page: 1,
        size: 50,
      }),
    enabled: !!historyCard,
    retry: false,
  });

  const invalidateCards = () => {
    void queryClient.invalidateQueries({ queryKey: ['library-admin', 'cards'] });
    void queryClient.invalidateQueries({ queryKey: ['library-admin', 'dashboard'] });
  };

  const issueMutation = useMutation({
    mutationFn: (values: { userId: number; cardType: LibraryCardType; cardNo?: string }) =>
      schoolLibraryApi.issueCard({
        userId: values.userId,
        cardType: values.cardType,
        cardNo: values.cardNo?.trim() || undefined,
      }),
    onSuccess: (created) => {
      setActionError(null);
      setIssueOpen(false);
      issueForm.resetFields();
      invalidateCards();
      void message.success(`Đã cấp thẻ mới ${created.cardNo} cho ${created.fullName}`);
    },
    onError: (err) => setActionError(formatLibraryBusinessError(err)),
  });

  const renewCardMutation = useMutation({
    mutationFn: (cardId: number) => schoolLibraryApi.renewCard(cardId),
    onSuccess: (updated) => {
      setActionError(null);
      invalidateCards();
      void message.success(
        `Đã gia hạn thẻ ${updated.cardNo} đến ${formatLibraryShortDate(updated.expiresAt)}`
      );
    },
    onError: (err) => setActionError(formatLibraryBusinessError(err)),
  });

  const unlockCardMutation = useMutation({
    mutationFn: (cardId: number) => schoolLibraryApi.unlockCard(cardId),
    onSuccess: (updated) => {
      setActionError(null);
      invalidateCards();
      void message.success(`Đã mở khóa thẻ ${updated.cardNo}`);
    },
    onError: (err) => setActionError(formatLibraryBusinessError(err)),
  });

  const reasonMutation = useMutation({
    mutationFn: (values: { reason: string }) => {
      if (reasonModal!.kind === 'LOCK') {
        return schoolLibraryApi.lockCard(reasonModal!.card.id, values.reason);
      }
      return schoolLibraryApi.reissueCard(reasonModal!.card.id, values.reason);
    },
    onSuccess: (result) => {
      const wasReissue = reasonModal?.kind === 'REISSUE';
      const oldNo = reasonModal?.card.cardNo;
      setActionError(null);
      setReasonModal(null);
      reasonForm.resetFields();
      invalidateCards();
      if (wasReissue) {
        void message.success(
          `Đã vô hiệu thẻ cũ (${oldNo}) và cấp thẻ mới ${result.cardNo} ở trạng thái Hoạt động.`
        );
      } else {
        void message.success(`Đã khóa thẻ ${result.cardNo}.`);
      }
    },
    onError: (err) => setActionError(formatLibraryBusinessError(err)),
  });

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <Space wrap>
          <Input.Search
            aria-label="Tra cứu thẻ thư viện theo mã, họ tên hoặc lớp"
            allowClear
            placeholder="Tra cứu mã thẻ, họ tên, mã HS, lớp..."
            style={{ width: 290 }}
            onSearch={(val) => {
              setQueryText(val);
              setPage(1);
            }}
          />
          <Select
            aria-label="Lọc trạng thái thẻ thư viện"
            allowClear
            placeholder="Trạng thái thẻ"
            style={{ width: 175 }}
            value={statusFilter}
            onChange={(val) => {
              setStatusFilter(val);
              setPage(1);
            }}
            options={Object.entries(CARD_STATUS_LABELS).map(([value, label]) => ({
              value,
              label,
            }))}
          />
          <Select
            aria-label="Lọc loại thẻ bạn đọc"
            allowClear
            placeholder="Loại thẻ"
            style={{ width: 160 }}
            value={cardTypeFilter}
            onChange={(val) => {
              setCardTypeFilter(val);
              setPage(1);
            }}
            options={[
              { value: 'STUDENT', label: 'Học sinh' },
              { value: 'TEACHER', label: 'Giáo viên' },
              { value: 'STAFF', label: 'Nhân viên' },
            ]}
          />
        </Space>

        {!readOnly && (
          <Button
            type="primary"
            icon={<Plus size={15} />}
            onClick={() => {
              setActionError(null);
              issueForm.resetFields();
              issueForm.setFieldsValue({ cardType: 'STUDENT' });
              setIssueOpen(true);
            }}
          >
            Cấp thẻ bạn đọc mới
          </Button>
        )}
      </div>

      {actionError && (
        <Alert
          type="error"
          showIcon
          closable
          onClose={() => setActionError(null)}
          message={actionError}
        />
      )}

      <Card style={{ borderRadius: 8, border: '1px solid #D9E1EA' }} styles={{ body: { padding: 12 } }}>
        <Table<LibraryCardDto>
          rowKey="id"
          size="small"
          loading={cardsQuery.isLoading}
          scroll={{ x: 960 }}
          dataSource={cardsQuery.data?.items ?? []}
          pagination={{
            current: page,
            pageSize: 15,
            total: cardsQuery.data?.meta.totalElements ?? 0,
            showSizeChanger: false,
            onChange: setPage,
          }}
          columns={[
            {
              title: 'Mã thẻ',
              dataIndex: 'cardNo',
              width: 140,
              render: (no: string) => <code>{no}</code>,
            },
            {
              title: 'Họ và tên bạn đọc',
              key: 'reader',
              render: (_, r) => (
                <div>
                  <strong>{r.fullName}</strong>
                  <div style={{ fontSize: 12, color: '#64748B' }}>
                    {r.userCode || `ID #${r.userId}`}
                    {r.className ? ` · Lớp ${r.className}` : ''}
                  </div>
                  {r.lockedReason && (
                    <div style={{ fontSize: 12, color: '#DC2626' }}>
                      Lý do khóa: {r.lockedReason}
                    </div>
                  )}
                </div>
              ),
            },
            {
              title: 'Loại thẻ',
              dataIndex: 'cardType',
              width: 110,
              render: (t: string) =>
                t === 'STUDENT' ? 'Học sinh' : t === 'TEACHER' ? 'Giáo viên' : 'Nhân viên',
            },
            {
              title: 'Hạn thẻ',
              dataIndex: 'expiresAt',
              width: 120,
              render: (d: string) => formatLibraryShortDate(d),
            },
            {
              title: 'Đang mượn',
              key: 'counts',
              width: 130,
              align: 'center',
              render: (_, r) => (
                <span>
                  {r.activeLoansCount} / {r.maxLoans}
                  {r.overdueLoansCount > 0 ? ` (${r.overdueLoansCount} trễ)` : ''}
                </span>
              ),
            },
            {
              title: 'Trạng thái',
              dataIndex: 'status',
              width: 150,
              render: (st: string) => (
                <Tag color={CARD_STATUS_COLORS[st] ?? 'default'}>
                  {CARD_STATUS_LABELS[st] ?? st}
                </Tag>
              ),
            },
            {
              title: 'Thao tác',
              key: 'actions',
              width: readOnly ? 140 : 320,
              render: (_, r) => (
                <Space size={6} wrap>
                  <Button
                    size="small"
                    icon={<History size={13} />}
                    onClick={() => setHistoryCard(r)}
                  >
                    Lịch sử mượn
                  </Button>
                  {!readOnly && r.status !== 'REPLACED' && (
                    <>
                      <Popconfirm
                        title={`Gia hạn thẻ ${r.cardNo}?`}
                        onConfirm={() => renewCardMutation.mutate(r.id)}
                      >
                        <Button size="small" icon={<RefreshCw size={12} />}>
                          Gia hạn
                        </Button>
                      </Popconfirm>
                      {r.status === 'LOCKED' ? (
                        <Button
                          size="small"
                          type="primary"
                          ghost
                          icon={<Unlock size={12} />}
                          onClick={() => unlockCardMutation.mutate(r.id)}
                        >
                          Mở khóa
                        </Button>
                      ) : (
                        <Button
                          size="small"
                          danger
                          icon={<Lock size={12} />}
                          onClick={() => {
                            reasonForm.resetFields();
                            setReasonModal({ card: r, kind: 'LOCK' });
                          }}
                        >
                          Khóa
                        </Button>
                      )}
                      <Button
                        size="small"
                        icon={<KeyRound size={12} />}
                        onClick={() => {
                          reasonForm.resetFields();
                          setReasonModal({ card: r, kind: 'REISSUE' });
                        }}
                      >
                        Cấp lại
                      </Button>
                    </>
                  )}
                </Space>
              ),
            },
          ]}
        />
      </Card>

      {/* Modal Cấp thẻ mới */}
      <Modal
        open={issueOpen}
        title="Cấp thẻ thư viện mới cho Học sinh / Giáo viên / Nhân viên"
        onCancel={() => setIssueOpen(false)}
        onOk={() => issueForm.submit()}
        confirmLoading={issueMutation.isPending}
        okText="Cấp thẻ"
        cancelText="Hủy"
        destroyOnHidden
      >
        <Form
          form={issueForm}
          layout="vertical"
          onFinish={(values) => issueMutation.mutate(values)}
        >
          <Form.Item
            name="userId"
            label="Mã tài khoản người dùng (User ID)"
            rules={[{ required: true, message: 'Nhập User ID cần cấp thẻ' }]}
          >
            <InputNumber min={1} precision={0} style={{ width: '100%' }} placeholder="Ví dụ: 337" />
          </Form.Item>
          <Form.Item name="cardType" label="Loại thẻ bạn đọc" rules={[{ required: true }]}>
            <Select
              options={[
                { value: 'STUDENT', label: 'Thẻ Học sinh (tối đa 3 cuốn · 14 ngày)' },
                { value: 'TEACHER', label: 'Thẻ Giáo viên (tối đa 5 cuốn · 30 ngày)' },
                { value: 'STAFF', label: 'Thẻ Nhân viên' },
              ]}
            />
          </Form.Item>
          <Form.Item name="cardNo" label="Mã thẻ tùy chọn (để trống để tự sinh)">
            <Input maxLength={40} placeholder="Ví dụ: TV-HS-0337" />
          </Form.Item>
        </Form>
      </Modal>

      {/* Modal Khóa thẻ / Cấp lại thẻ */}
      <Modal
        open={!!reasonModal}
        title={
          reasonModal?.kind === 'LOCK'
            ? `Khóa thẻ thư viện ${reasonModal.card.cardNo}`
            : `Cấp lại thẻ mới (vô hiệu thẻ cũ ${reasonModal?.card.cardNo ?? ''})`
        }
        onCancel={() => setReasonModal(null)}
        onOk={() => reasonForm.submit()}
        confirmLoading={reasonMutation.isPending}
        okText={reasonModal?.kind === 'LOCK' ? 'Xác nhận khóa thẻ' : 'Vô hiệu thẻ cũ & Cấp thẻ mới'}
        okButtonProps={{ danger: reasonModal?.kind === 'LOCK' }}
        cancelText="Hủy"
        destroyOnHidden
      >
        {reasonModal?.kind === 'REISSUE' && (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 12 }}
            message="Khi cấp lại, mã thẻ cũ sẽ chuyển sang trạng thái Đã hủy / Cấp lại (vô hiệu hoàn toàn khi quét mượn tại quầy)."
          />
        )}
        <Form
          form={reasonForm}
          layout="vertical"
          onFinish={(values) => reasonMutation.mutate(values)}
        >
          <Form.Item
            name="reason"
            label="Lý do khóa / cấp lại thẻ"
            rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập lý do' }]}
          >
            <Input.TextArea
              aria-label="Lý do khóa hoặc cấp lại thẻ"
              rows={3}
              maxLength={500}
              placeholder={
                reasonModal?.kind === 'LOCK'
                  ? 'Ví dụ: Làm mất sách chưa bồi hoàn / Quá hạn nhiều lần...'
                  : 'Ví dụ: Học sinh báo mất thẻ bạn đọc...'
              }
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* Modal Xem lịch sử mượn trả của 1 bạn đọc */}
      <Modal
        open={!!historyCard}
        title={`Lịch sử mượn trả — ${historyCard?.fullName ?? ''} (${historyCard?.cardNo ?? ''})`}
        width={840}
        onCancel={() => setHistoryCard(null)}
        footer={[
          <Button key="close" type="primary" onClick={() => setHistoryCard(null)}>
            Đóng
          </Button>,
        ]}
        destroyOnHidden
      >
        {historyCard && (
          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            <Descriptions bordered size="small" column={{ xs: 1, sm: 3 }}>
              <Descriptions.Item label="Mã thẻ">
                <code>{historyCard.cardNo}</code>
              </Descriptions.Item>
              <Descriptions.Item label="Lớp / Đơn vị">
                {historyCard.className || '—'}
              </Descriptions.Item>
              <Descriptions.Item label="Trạng thái">
                <Tag color={CARD_STATUS_COLORS[historyCard.status] ?? 'default'}>
                  {CARD_STATUS_LABELS[historyCard.status] ?? historyCard.status}
                </Tag>
              </Descriptions.Item>
            </Descriptions>

            <Table<PhysicalLoanDto>
              rowKey="id"
              size="small"
              loading={historyLoansQuery.isLoading}
              scroll={{ x: 780 }}
              pagination={{ pageSize: 8, showSizeChanger: false }}
              dataSource={historyLoansQuery.data?.items ?? []}
              locale={{ emptyText: 'Bạn đọc chưa có lượt mượn sách giấy nào.' }}
              columns={[
                {
                  title: 'Nhan đề sách',
                  key: 'book',
                  render: (_, l) => <strong>{l.bookTitle || l.title}</strong>,
                },
                {
                  title: 'Mã vạch',
                  dataIndex: 'barcode',
                  width: 130,
                  render: (bc: string) => <code>{bc}</code>,
                },
                {
                  title: 'Ngày mượn',
                  dataIndex: 'borrowedAt',
                  width: 115,
                  render: (d: string) => formatLibraryShortDate(d),
                },
                {
                  title: 'Hạn trả',
                  dataIndex: 'dueAt',
                  width: 115,
                  render: (d: string) => formatLibraryShortDate(d),
                },
                {
                  title: 'Ngày trả',
                  dataIndex: 'returnedAt',
                  width: 115,
                  render: (d: string | null) => formatLibraryShortDate(d),
                },
                {
                  title: 'Trạng thái',
                  key: 'status',
                  width: 175,
                  render: (_, l) => (
                    <Space size={4}>
                      <Tag color={LOAN_STATUS_COLORS[l.status] ?? 'default'}>
                        {LOAN_STATUS_LABELS[l.status] ?? l.status}
                      </Tag>
                      {l.lateDays > 0 && <Tag color="red">Trễ {l.lateDays} ngày</Tag>}
                    </Space>
                  ),
                },
              ]}
            />
          </Space>
        )}
      </Modal>
    </Space>
  );
};
