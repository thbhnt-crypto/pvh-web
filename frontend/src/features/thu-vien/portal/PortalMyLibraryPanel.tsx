import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Card,
  Descriptions,
  Empty,
  Input,
  Progress,
  Space,
  Table,
  Tag,
} from 'antd';
import { BookOpen, IdCard, RefreshCw } from 'lucide-react';
import { useAuth } from '@/context/useAuth';
import { libraryPath } from '../constants';
import {
  CARD_STATUS_COLORS,
  CARD_STATUS_LABELS,
  LOAN_STATUS_COLORS,
  LOAN_STATUS_LABELS,
  formatLibraryBusinessError,
  formatLibraryShortDate,
  schoolLibraryApi,
  type BookTitleDto,
  type DigitalLoanDto,
  type LoanRequestDto,
  type PhysicalLoanDto,
} from '../physicalApi';

export const PortalMyLibraryPanel: React.FC = () => {
  const { user } = useAuth();
  const { message } = App.useApp();
  const queryClient = useQueryClient();

  const [bookSearch, setBookSearch] = useState('');
  const [bookPage, setBookPage] = useState(1);
  const [actionError, setActionError] = useState<string | null>(null);

  const overviewQuery = useQuery({
    queryKey: ['thu-vien', 'my-overview', user?.id],
    queryFn: () => schoolLibraryApi.getMyOverview(),
    enabled: !!user,
    retry: false,
  });

  const titlesQuery = useQuery({
    queryKey: ['thu-vien', 'portal-physical-search', bookSearch, bookPage],
    queryFn: () =>
      schoolLibraryApi.listPhysicalTitles({
        q: bookSearch || undefined,
        page: bookPage,
        size: 8,
      }),
    retry: false,
  });

  const invalidateMine = () => {
    void queryClient.invalidateQueries({ queryKey: ['thu-vien', 'my-overview'] });
    void queryClient.invalidateQueries({ queryKey: ['thu-vien', 'portal-physical-search'] });
  };

  const requestLoanMutation = useMutation({
    mutationFn: (titleId: number) => schoolLibraryApi.createLoanRequest(titleId),
    onSuccess: () => {
      setActionError(null);
      invalidateMine();
      void message.success('Đã gửi yêu cầu đăng ký mượn sách giấy tới Thủ thư.');
    },
    onError: (err) => setActionError(formatLibraryBusinessError(err)),
  });

  const cancelReqMutation = useMutation({
    mutationFn: (reqId: number) => schoolLibraryApi.cancelLoanRequest(reqId),
    onSuccess: () => {
      setActionError(null);
      invalidateMine();
      void message.success('Đã hủy yêu cầu đăng ký mượn.');
    },
    onError: (err) => setActionError(formatLibraryBusinessError(err)),
  });

  const renewMutation = useMutation({
    mutationFn: (loanId: number) => schoolLibraryApi.renewPhysicalLoan(loanId),
    onSuccess: () => {
      setActionError(null);
      invalidateMine();
      void message.success('Đã gia hạn lượt mượn sách giấy.');
    },
    onError: (err) => setActionError(formatLibraryBusinessError(err)),
  });

  const overview = overviewQuery.data;
  const card = overview?.card ?? null;

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      {actionError && (
        <Alert
          type="error"
          showIcon
          closable
          onClose={() => setActionError(null)}
          message={actionError}
        />
      )}

      {overviewQuery.error && (
        <Alert
          type="error"
          showIcon
          message={formatLibraryBusinessError(overviewQuery.error)}
          action={
            <Button size="small" onClick={() => void overviewQuery.refetch()}>
              Thử lại
            </Button>
          }
        />
      )}

      {/* 1. Thẻ thư viện cá nhân */}
      <Card
        size="small"
        title={
          <Space>
            <IdCard size={17} color="#173B5B" />
            <span>Thẻ thư viện của tôi</span>
          </Space>
        }
        extra={
          <Link to={libraryPath('/')}>
            <Button size="small" type="primary" ghost icon={<BookOpen size={14} />}>
              Mở Thư viện số &amp; SGK trực tuyến
            </Button>
          </Link>
        }
        style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}
      >
        {!card ? (
          <Alert
            type="info"
            showIcon
            message="Tài khoản chưa kích hoạt thẻ mượn sách giấy (bạn vẫn đọc và mượn sách số miễn phí tại Thư viện số)."
          />
        ) : (
          <Descriptions bordered size="small" column={{ xs: 1, sm: 2, md: 4 }}>
            <Descriptions.Item label="Mã thẻ bạn đọc">
              <code>{card.cardNo}</code>
            </Descriptions.Item>
            <Descriptions.Item label="Trạng thái">
              <Tag color={CARD_STATUS_COLORS[card.status] ?? 'default'}>
                {CARD_STATUS_LABELS[card.status] ?? card.status}
              </Tag>
            </Descriptions.Item>
            <Descriptions.Item label="Hạn thẻ">
              {formatLibraryShortDate(card.expiresAt)}
            </Descriptions.Item>
            <Descriptions.Item label="Hạn mức">
              Đang giữ {card.activeLoansCount}/{card.maxLoans} cuốn ({card.loanDays} ngày/lượt)
            </Descriptions.Item>
            {card.lockedReason && (
              <Descriptions.Item label="Lý do khóa thẻ" span={4}>
                <span style={{ color: '#DC2626' }}>{card.lockedReason}</span>
              </Descriptions.Item>
            )}
          </Descriptions>
        )}
      </Card>

      {/* 2. Tra cứu & Đăng ký mượn sách giấy */}
      <Card
        size="small"
        title="Tra cứu & Đăng ký mượn sách giấy tại Thư viện trường"
        style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}
        extra={
          <Input.Search
            aria-label="Tìm sách giấy đăng ký mượn"
            allowClear
            placeholder="Tìm nhan đề, tác giả..."
            style={{ width: 250 }}
            onSearch={(val) => {
              setBookSearch(val);
              setBookPage(1);
            }}
          />
        }
      >
        <Table<BookTitleDto>
          rowKey="id"
          size="small"
          loading={titlesQuery.isLoading}
          scroll={{ x: 740 }}
          dataSource={titlesQuery.data?.items ?? []}
          pagination={{
            current: bookPage,
            pageSize: 8,
            total: titlesQuery.data?.meta.totalElements ?? 0,
            showSizeChanger: false,
            onChange: setBookPage,
          }}
          columns={[
            {
              title: 'Nhan đề sách giấy',
              dataIndex: 'title',
              render: (t: string, r) => (
                <div>
                  <strong>{t}</strong>
                  <div style={{ fontSize: 12, color: '#64748B' }}>
                    {r.authors || '—'} · Kệ: {r.shelfLocation || 'Phòng đọc'}
                  </div>
                </div>
              ),
            },
            {
              title: 'Số bản còn',
              key: 'avail',
              width: 140,
              align: 'center',
              render: (_, r) => (
                <Tag color={r.availableCopies > 0 ? 'success' : 'default'}>
                  Còn {r.availableCopies}/{r.totalCopies} bản
                </Tag>
              ),
            },
            {
              title: 'Thao tác',
              key: 'act',
              width: 150,
              render: (_, r) => (
                <Button
                  size="small"
                  type="primary"
                  disabled={r.availableCopies <= 0}
                  loading={requestLoanMutation.isPending}
                  onClick={() => requestLoanMutation.mutate(r.id)}
                >
                  Đăng ký mượn
                </Button>
              ),
            },
          ]}
        />
      </Card>

      {/* 3. Sách giấy đang mượn & Yêu cầu chờ duyệt */}
      <Card
        size="small"
        title={`Sách giấy đang mượn (${overview?.activeLoans.length ?? 0}) & Yêu cầu đang chờ (${overview?.loanRequests.length ?? 0})`}
        style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}
      >
        <Space direction="vertical" size="small" style={{ width: '100%' }}>
          {(overview?.activeLoans.length ?? 0) > 0 && (
            <Table<PhysicalLoanDto>
              rowKey="id"
              size="small"
              pagination={false}
              scroll={{ x: 680 }}
              dataSource={overview?.activeLoans ?? []}
              columns={[
                { title: 'Sách đang mượn', render: (_, l) => <strong>{l.bookTitle || l.title}</strong> },
                { title: 'Mã vạch', dataIndex: 'barcode', width: 130, render: (b: string) => <code>{b}</code> },
                { title: 'Hạn trả', dataIndex: 'dueAt', width: 120, render: (d: string) => formatLibraryShortDate(d) },
                {
                  title: 'Trạng thái',
                  key: 'st',
                  width: 165,
                  render: (_, l) => (
                    <Tag color={LOAN_STATUS_COLORS[l.status] ?? 'default'}>
                      {LOAN_STATUS_LABELS[l.status] ?? l.status}
                    </Tag>
                  ),
                },
                {
                  title: '',
                  key: 'renew',
                  width: 110,
                  render: (_, l) =>
                    l.status === 'BORROWED' ? (
                      <Button
                        size="small"
                        icon={<RefreshCw size={12} />}
                        onClick={() => renewMutation.mutate(l.id)}
                      >
                        Gia hạn
                      </Button>
                    ) : null,
                },
              ]}
            />
          )}

          {(overview?.loanRequests.length ?? 0) > 0 && (
            <Table<LoanRequestDto>
              rowKey="id"
              size="small"
              pagination={false}
              scroll={{ x: 640 }}
              dataSource={overview?.loanRequests ?? []}
              columns={[
                { title: 'Đầu sách đăng ký chờ nhận', render: (_, r) => r.bookTitle || r.title },
                {
                  title: 'Trạng thái',
                  dataIndex: 'status',
                  width: 190,
                  render: (s: string) => (
                    <Tag color={LOAN_STATUS_COLORS[s] ?? 'default'}>
                      {LOAN_STATUS_LABELS[s] ?? s}
                    </Tag>
                  ),
                },
                {
                  title: '',
                  key: 'cancel',
                  width: 110,
                  render: (_, r) =>
                    r.status === 'PENDING' ? (
                      <Button size="small" danger onClick={() => cancelReqMutation.mutate(r.id)}>
                        Hủy
                      </Button>
                    ) : null,
                },
              ]}
            />
          )}

          {(overview?.activeLoans.length ?? 0) === 0 &&
            (overview?.loanRequests.length ?? 0) === 0 && (
              <Empty description="Hiện không có sách giấy đang mượn hoặc yêu cầu đang chờ." />
            )}
        </Space>
      </Card>

      {/* 4. Sách số đang mượn & Tiến độ đọc */}
      <Card
        size="small"
        title={`Sách điện tử đang mượn & Tiến độ đọc (${overview?.digitalLoans.length ?? 0})`}
        style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}
      >
        {(overview?.digitalLoans.length ?? 0) === 0 ? (
          <Empty description="Chưa có lượt mượn sách điện tử." />
        ) : (
          <Table<DigitalLoanDto>
            rowKey="id"
            size="small"
            pagination={false}
            scroll={{ x: 640 }}
            dataSource={overview?.digitalLoans ?? []}
            columns={[
              { title: 'Nhan đề sách số', dataIndex: 'title', render: (t: string) => <strong>{t}</strong> },
              {
                title: 'Tiến độ đọc',
                key: 'prog',
                width: 180,
                render: (_, dl) => (
                  <Progress
                    percent={Math.round(dl.progress?.percent ?? 0)}
                    size="small"
                  />
                ),
              },
              {
                title: 'Hạn mượn',
                dataIndex: 'dueAt',
                width: 120,
                render: (d: string) => formatLibraryShortDate(d),
              },
              {
                title: '',
                key: 'read',
                width: 120,
                render: (_, dl) => (
                  <Link to={libraryPath(`doc-sach/${dl.postId}`)}>
                    <Button size="small" type="primary">
                      Đọc tiếp
                    </Button>
                  </Link>
                ),
              },
            ]}
          />
        )}
      </Card>
    </Space>
  );
};
