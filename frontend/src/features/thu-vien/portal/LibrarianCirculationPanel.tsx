import React, { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Card,
  Checkbox,
  Col,
  Empty,
  Input,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Statistic,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { InputRef } from 'antd';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  FileDown,
  PlayCircle,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import {
  exportLibraryOverdueExcel,
  exportLibraryStatisticsExcel,
} from '@/features/diem/excelTransfer';
import {
  COPY_CONDITION_LABELS,
  LOAN_STATUS_COLORS,
  LOAN_STATUS_LABELS,
  formatLibraryBusinessError,
  formatLibraryShortDate,
  schoolLibraryApi,
  type BookCopyCondition,
  type LoanRequestDto,
  type PhysicalLoanDto,
} from '../physicalApi';

export const LibrarianCirculationPanel: React.FC = () => {
  const { message } = App.useApp();
  const queryClient = useQueryClient();

  const checkoutBarcodeRef = useRef<InputRef>(null);
  const checkoutLockRef = useRef(false);
  const returnLockRef = useRef(false);

  // Quầy giao sách (Checkout)
  const [checkoutCardNo, setCheckoutCardNo] = useState('');
  const [checkoutBarcode, setCheckoutBarcode] = useState('');
  const [checkoutRequestId, setCheckoutRequestId] = useState<number | undefined>(undefined);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [lastCheckoutLoan, setLastCheckoutLoan] = useState<PhysicalLoanDto | null>(null);

  // Quầy nhận trả sách (Return)
  const [returnBarcode, setReturnBarcode] = useState('');
  const [returnCondition, setReturnCondition] = useState<BookCopyCondition>('GOOD');
  const [returnDateOverride, setReturnDateOverride] = useState('');
  const [returnNotes, setReturnNotes] = useState('');
  const [returnError, setReturnError] = useState<string | null>(null);
  const [lastReturnedLoan, setLastReturnedLoan] = useState<PhysicalLoanDto | null>(null);

  // Danh sách yêu cầu & lượt mượn
  const [reqStatus, setReqStatus] = useState<string | undefined>('PENDING');
  const [reqPage, setReqPage] = useState(1);
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [loanSearch, setLoanSearch] = useState('');
  const [loanPage, setLoanPage] = useState(1);

  // Báo mất sách
  const [lostTarget, setLostTarget] = useState<PhysicalLoanDto | null>(null);
  const [lostNotes, setLostNotes] = useState('');
  const [exportingOverdue, setExportingOverdue] = useState(false);
  const [exportingStats, setExportingStats] = useState(false);

  const dashboardQuery = useQuery({
    queryKey: ['library-admin', 'dashboard'],
    queryFn: () => schoolLibraryApi.getAdminDashboard(),
    retry: false,
  });

  const requestsQuery = useQuery({
    queryKey: ['library-admin', 'loan-requests', reqStatus, reqPage],
    queryFn: () => schoolLibraryApi.listLoanRequests({ status: reqStatus, page: reqPage, size: 10 }),
    retry: false,
  });

  const loansQuery = useQuery({
    queryKey: ['library-admin', 'loans', overdueOnly, loanSearch, loanPage],
    queryFn: () =>
      schoolLibraryApi.listLoans({
        overdueOnly: overdueOnly || undefined,
        q: loanSearch || undefined,
        page: loanPage,
        size: 10,
      }),
    retry: false,
  });

  const invalidateCirculation = () => {
    void queryClient.invalidateQueries({ queryKey: ['library-admin'] });
    void queryClient.invalidateQueries({ queryKey: ['thu-vien'] });
  };

  const maintenanceMutation = useMutation({
    mutationFn: () => schoolLibraryApi.runDailyMaintenance(),
    onSuccess: (res) => {
      invalidateCirculation();
      void message.success(
        `Đã quét hằng ngày: ${res.overdueMarked} lượt quá hạn, ${res.cardsExpired} thẻ hết hạn, ${res.remindersSent} nhắc hạn.`
      );
    },
    onError: (err) => void message.error(formatLibraryBusinessError(err)),
  });

  const checkoutMutation = useMutation({
    mutationFn: () =>
      schoolLibraryApi.checkoutAtDesk({
        cardNo: checkoutCardNo,
        barcode: checkoutBarcode,
        requestId: checkoutRequestId,
      }),
    onSuccess: (loan) => {
      setCheckoutError(null);
      setLastCheckoutLoan(loan);
      setCheckoutBarcode('');
      setCheckoutRequestId(undefined);
      invalidateCirculation();
      void message.success(
        `Đã giao sách "${loan.bookTitle || loan.title || loan.barcode}" cho thẻ ${loan.cardNo}`
      );
    },
    onError: (err) => {
      setCheckoutError(formatLibraryBusinessError(err));
    },
    onSettled: () => {
      checkoutLockRef.current = false;
    },
  });

  const returnMutation = useMutation({
    mutationFn: () =>
      schoolLibraryApi.returnAtDesk({
        barcode: returnBarcode,
        returnCondition,
        returnedAt: returnDateOverride
          ? returnDateOverride.includes('T')
            ? returnDateOverride
            : `${returnDateOverride}T10:00:00+07:00`
          : undefined,
        notes: returnNotes || undefined,
      }),
    onSuccess: (loan) => {
      setReturnError(null);
      setLastReturnedLoan(loan);
      setReturnBarcode('');
      setReturnNotes('');
      invalidateCirculation();
      void message.success(
        loan.lateDays > 0
          ? `Đã nhận trả sách (Trả trễ ${loan.lateDays} ngày)`
          : 'Đã nhận trả sách đúng hạn'
      );
    },
    onError: (err) => {
      setReturnError(formatLibraryBusinessError(err));
    },
    onSettled: () => {
      returnLockRef.current = false;
    },
  });

  const reviewReqMutation = useMutation({
    mutationFn: (params: { id: number; action: 'APPROVE' | 'REJECT'; notes?: string }) =>
      schoolLibraryApi.reviewLoanRequest(params.id, params.action, params.notes),
    onSuccess: () => {
      invalidateCirculation();
      void message.success('Đã cập nhật trạng thái yêu cầu mượn sách.');
    },
    onError: (err) => void message.error(formatLibraryBusinessError(err)),
  });

  const renewMutation = useMutation({
    mutationFn: (loanId: number) => schoolLibraryApi.renewPhysicalLoan(loanId),
    onSuccess: () => {
      invalidateCirculation();
      void message.success('Đã gia hạn lượt mượn.');
    },
    onError: (err) => void message.error(formatLibraryBusinessError(err)),
  });

  const reportLostMutation = useMutation({
    mutationFn: () => schoolLibraryApi.reportLostLoan(lostTarget!.id, lostNotes),
    onSuccess: () => {
      setLostTarget(null);
      setLostNotes('');
      invalidateCirculation();
      void message.success('Đã ghi nhận báo mất sách.');
    },
    onError: (err) => void message.error(formatLibraryBusinessError(err)),
  });

  const handleCheckoutSubmit = () => {
    if (checkoutLockRef.current || checkoutMutation.isPending) return;
    if (!checkoutCardNo.trim() || !checkoutBarcode.trim()) {
      setCheckoutError('Vui lòng nhập hoặc quét đầy đủ Mã thẻ bạn đọc và Mã vạch bản sách.');
      return;
    }
    checkoutLockRef.current = true;
    checkoutMutation.mutate();
  };

  const handleReturnSubmit = () => {
    if (returnLockRef.current || returnMutation.isPending) return;
    if (!returnBarcode.trim()) {
      setReturnError('Vui lòng nhập hoặc quét Mã vạch bản sách hoàn trả.');
      return;
    }
    returnLockRef.current = true;
    returnMutation.mutate();
  };

  const dash = dashboardQuery.data;

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      {/* Tổng quan nhanh & Nút chạy tác vụ quá hạn hằng ngày */}
      <Card
        size="small"
        style={{ borderRadius: 8, background: '#F8FAFC', border: '1px solid #D9E1EA' }}
        extra={
          <Space wrap>
            <Button
              size="small"
              icon={<FileDown size={14} />}
              loading={exportingOverdue}
              onClick={async () => {
                if (exportingOverdue) return;
                setExportingOverdue(true);
                try {
                  const { filename } = await exportLibraryOverdueExcel();
                  void message.success(`Đã xuất danh sách quá hạn: ${filename}`);
                } catch (err) {
                  void message.error(
                    err instanceof Error ? err.message : 'Không thể xuất danh sách quá hạn.'
                  );
                } finally {
                  setExportingOverdue(false);
                }
              }}
            >
              Xuất danh sách quá hạn
            </Button>
            <Button
              size="small"
              icon={<BarChart3 size={14} />}
              loading={exportingStats}
              onClick={async () => {
                if (exportingStats) return;
                setExportingStats(true);
                try {
                  const { filename } = await exportLibraryStatisticsExcel();
                  void message.success(`Đã xuất thống kê thư viện: ${filename}`);
                } catch (err) {
                  void message.error(
                    err instanceof Error ? err.message : 'Không thể xuất thống kê thư viện.'
                  );
                } finally {
                  setExportingStats(false);
                }
              }}
            >
              Xuất thống kê thư viện
            </Button>
            <Button
              size="small"
              icon={<PlayCircle size={14} />}
              loading={maintenanceMutation.isPending}
              onClick={() => maintenanceMutation.mutate()}
            >
              Chạy tác vụ kiểm tra quá hạn hằng ngày
            </Button>
          </Space>
        }
        title="Tổng quan hoạt động Thư viện"
      >
        <Row gutter={[16, 12]}>
          <Col xs={12} sm={6}>
            <Statistic
              title="Bản sách sẵn sàng"
              value={dash?.availableCopies ?? 0}
              suffix={`/ ${dash?.totalCopies ?? 0}`}
              valueStyle={{ color: '#15803D', fontSize: 20 }}
            />
          </Col>
          <Col xs={12} sm={6}>
            <Statistic
              title="Đang cho mượn"
              value={dash?.borrowedCopies ?? 0}
              valueStyle={{ color: '#0B57D0', fontSize: 20 }}
            />
          </Col>
          <Col xs={12} sm={6}>
            <Statistic
              title="Yêu cầu chờ duyệt"
              value={dash?.pendingRequestsCount ?? 0}
              valueStyle={{ color: '#D97706', fontSize: 20 }}
            />
          </Col>
          <Col xs={12} sm={6}>
            <Statistic
              title="Lượt mượn quá hạn"
              value={dash?.overdueLoansCount ?? 0}
              valueStyle={{
                color: (dash?.overdueLoansCount ?? 0) > 0 ? '#DC2626' : '#15803D',
                fontSize: 20,
              }}
            />
          </Col>
        </Row>
      </Card>

      {/* Hai quầy song song: Quầy Giao sách & Quầy Nhận trả sách (Hỗ trợ máy quét mã vạch + Enter) */}
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={12}>
          <Card
            title={
              <Space>
                <ArrowUpRight size={18} color="#0B57D0" />
                <span>Quầy Giao sách mượn (Quét thẻ + Mã vạch + Enter)</span>
              </Space>
            }
            style={{ borderRadius: 8, border: '1px solid #BFDBFE', height: '100%' }}
          >
            <Space direction="vertical" size="small" style={{ width: '100%' }}>
              {checkoutRequestId && (
                <Tag
                  color="blue"
                  closable
                  onClose={() => setCheckoutRequestId(undefined)}
                >
                  Đang giao theo Yêu cầu đăng ký #{checkoutRequestId}
                </Tag>
              )}

              {checkoutError && (
                <Alert
                  type="error"
                  showIcon
                  closable
                  onClose={() => setCheckoutError(null)}
                  message="Không thể giao sách mượn"
                  description={checkoutError}
                />
              )}

              {lastCheckoutLoan && !checkoutError && (
                <Alert
                  type="success"
                  showIcon
                  closable
                  onClose={() => setLastCheckoutLoan(null)}
                  message={`Đã giao: ${lastCheckoutLoan.bookTitle || lastCheckoutLoan.title || lastCheckoutLoan.barcode}`}
                  description={`Thẻ: ${lastCheckoutLoan.cardNo} · Hạn trả: ${formatLibraryShortDate(lastCheckoutLoan.dueAt)}`}
                />
              )}

              <div>
                <Typography.Text strong>1. Mã thẻ thư viện (Enter để sang ô mã vạch):</Typography.Text>
                <Input
                  aria-label="Quét mã thẻ bạn đọc"
                  placeholder="Ví dụ: TV-HS-0337"
                  value={checkoutCardNo}
                  onChange={(e) => setCheckoutCardNo(e.target.value)}
                  onPressEnter={(e) => {
                    e.preventDefault();
                    checkoutBarcodeRef.current?.focus();
                  }}
                />
              </div>

              <div>
                <Typography.Text strong>2. Mã vạch bản sách (Enter để giao sách ngay):</Typography.Text>
                <Input
                  ref={checkoutBarcodeRef}
                  aria-label="Quét mã vạch bản sách mượn"
                  placeholder="Ví dụ: BC-000125"
                  value={checkoutBarcode}
                  onChange={(e) => setCheckoutBarcode(e.target.value)}
                  onPressEnter={(e) => {
                    e.preventDefault();
                    handleCheckoutSubmit();
                  }}
                />
              </div>

              <Button
                type="primary"
                block
                loading={checkoutMutation.isPending}
                onClick={handleCheckoutSubmit}
              >
                Xác nhận giao sách tại quầy
              </Button>
            </Space>
          </Card>
        </Col>

        <Col xs={24} lg={12}>
          <Card
            title={
              <Space>
                <ArrowDownLeft size={18} color="#15803D" />
                <span>Quầy Nhận trả sách (Quét mã vạch + Enter)</span>
              </Space>
            }
            style={{ borderRadius: 8, border: '1px solid #BBF7D0', height: '100%' }}
          >
            <Space direction="vertical" size="small" style={{ width: '100%' }}>
              {returnError && (
                <Alert
                  type="error"
                  showIcon
                  closable
                  onClose={() => setReturnError(null)}
                  message="Không thể nhận trả sách"
                  description={returnError}
                />
              )}

              {lastReturnedLoan && !returnError && (
                <Alert
                  type={lastReturnedLoan.lateDays > 0 ? 'warning' : 'success'}
                  showIcon
                  closable
                  onClose={() => setLastReturnedLoan(null)}
                  message={`Đã nhận trả: ${lastReturnedLoan.bookTitle || lastReturnedLoan.title || lastReturnedLoan.barcode}`}
                  description={
                    lastReturnedLoan.lateDays > 0
                      ? `Số ngày trả trễ (late_days): ${lastReturnedLoan.lateDays} ngày (Hạn trả: ${formatLibraryShortDate(lastReturnedLoan.dueAt)})`
                      : `Hoàn trả đúng hạn · Số ngày trễ: 0 ngày`
                  }
                />
              )}

              <div>
                <Typography.Text strong>Mã vạch bản sách hoàn trả (Enter để nhận trả):</Typography.Text>
                <Input
                  aria-label="Quét mã vạch bản sách trả"
                  placeholder="Ví dụ: BC-000125"
                  value={returnBarcode}
                  onChange={(e) => setReturnBarcode(e.target.value)}
                  onPressEnter={(e) => {
                    e.preventDefault();
                    handleReturnSubmit();
                  }}
                />
              </div>

              <Space wrap style={{ width: '100%' }}>
                <div style={{ minWidth: 190, flex: 1 }}>
                  <Typography.Text strong>Tình trạng sách khi trả:</Typography.Text>
                  <Select<BookCopyCondition>
                    aria-label="Tình trạng sách khi trả"
                    style={{ width: '100%' }}
                    value={returnCondition}
                    onChange={setReturnCondition}
                    options={Object.entries(COPY_CONDITION_LABELS).map(([value, label]) => ({
                      value: value as BookCopyCondition,
                      label,
                    }))}
                  />
                </div>
                <div style={{ minWidth: 170 }}>
                  <Typography.Text strong>Ngày trả (mặc định hôm nay):</Typography.Text>
                  <Input
                    aria-label="Ngày trả thực tế"
                    type="date"
                    value={returnDateOverride}
                    onChange={(e) => setReturnDateOverride(e.target.value)}
                  />
                </div>
              </Space>

              <Input
                placeholder="Ghi chú tình trạng bìa / trang sách khi nhận trả (nếu có)..."
                value={returnNotes}
                onChange={(e) => setReturnNotes(e.target.value)}
              />

              <Button
                type="primary"
                style={{ backgroundColor: '#15803D' }}
                block
                loading={returnMutation.isPending}
                onClick={handleReturnSubmit}
              >
                Xác nhận nhận trả sách
              </Button>
            </Space>
          </Card>
        </Col>
      </Row>

      {/* Bảng Duyệt yêu cầu đăng ký mượn trực tuyến */}
      <Card
        size="small"
        title="Duyệt yêu cầu đăng ký mượn sách trực tuyến"
        style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}
        extra={
          <Select
            aria-label="Lọc trạng thái yêu cầu mượn sách"
            allowClear
            placeholder="Tất cả trạng thái"
            style={{ width: 210 }}
            value={reqStatus}
            onChange={(val) => {
              setReqStatus(val);
              setReqPage(1);
            }}
            options={[
              { value: 'PENDING', label: 'Chờ duyệt' },
              { value: 'APPROVED', label: 'Đã duyệt (Chờ giao)' },
              { value: 'FULFILLED', label: 'Đã giao tại quầy' },
              { value: 'REJECTED', label: 'Đã từ chối' },
            ]}
          />
        }
      >
        {(requestsQuery.data?.items.length ?? 0) === 0 && !requestsQuery.isLoading ? (
          <Empty description="Không có yêu cầu đăng ký mượn nào theo bộ lọc." />
        ) : (
          <Table<LoanRequestDto>
            rowKey="id"
            size="small"
            loading={requestsQuery.isLoading}
            scroll={{ x: 860 }}
            dataSource={requestsQuery.data?.items ?? []}
            pagination={{
              current: reqPage,
              pageSize: 10,
              total: requestsQuery.data?.meta.totalElements ?? 0,
              showSizeChanger: false,
              onChange: setReqPage,
            }}
            columns={[
              {
                title: 'Bạn đọc / Mã thẻ',
                key: 'reader',
                width: 210,
                render: (_, r) => (
                  <div>
                    <strong>{r.requesterName || r.fullName || `User #${r.userId ?? ''}`}</strong>
                    <div style={{ fontSize: 12, color: '#64748B' }}>
                      {r.cardNo ? <code>{r.cardNo}</code> : '—'}
                      {r.className ? ` · Lớp ${r.className}` : ''}
                    </div>
                  </div>
                ),
              },
              {
                title: 'Đầu sách đăng ký',
                key: 'book',
                render: (_, r) => (
                  <strong>{r.bookTitle || r.title || `Đầu sách #${r.titleId}`}</strong>
                ),
              },
              {
                title: 'Ngày gửi',
                key: 'date',
                width: 120,
                render: (_, r) => formatLibraryShortDate(r.createdAt || r.requestedAt),
              },
              {
                title: 'Trạng thái',
                dataIndex: 'status',
                width: 175,
                render: (st: string) => (
                  <Tag color={LOAN_STATUS_COLORS[st] ?? 'default'}>
                    {LOAN_STATUS_LABELS[st] ?? st}
                  </Tag>
                ),
              },
              {
                title: 'Thao tác',
                key: 'actions',
                width: 250,
                render: (_, r) => (
                  <Space size={6} wrap>
                    {r.status === 'PENDING' && (
                      <>
                        <Button
                          size="small"
                          type="primary"
                          icon={<CheckCircle2 size={13} />}
                          loading={reviewReqMutation.isPending}
                          onClick={() =>
                            reviewReqMutation.mutate({ id: r.id, action: 'APPROVE' })
                          }
                        >
                          Duyệt
                        </Button>
                        <Popconfirm
                          title="Từ chối yêu cầu mượn sách này?"
                          onConfirm={() =>
                            reviewReqMutation.mutate({
                              id: r.id,
                              action: 'REJECT',
                              notes: 'Bản sách đang phục vụ tại phòng đọc',
                            })
                          }
                        >
                          <Button size="small" danger icon={<XCircle size={13} />}>
                            Từ chối
                          </Button>
                        </Popconfirm>
                      </>
                    )}
                    {(r.status === 'APPROVED' || r.status === 'PENDING') && r.cardNo && (
                      <Button
                        size="small"
                        onClick={() => {
                          setCheckoutCardNo(r.cardNo || '');
                          setCheckoutRequestId(r.id);
                          checkoutBarcodeRef.current?.focus();
                        }}
                      >
                        Đưa lên quầy giao
                      </Button>
                    )}
                  </Space>
                ),
              },
            ]}
          />
        )}
      </Card>

      {/* Bảng Danh sách mượn & Theo dõi Quá hạn */}
      <Card
        size="small"
        title={
          <Space>
            <AlertTriangle size={16} color="#D97706" />
            <span>Theo dõi lượt mượn sách giấy &amp; Danh sách quá hạn</span>
          </Space>
        }
        style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}
        extra={
          <Space wrap>
            <Checkbox
              checked={overdueOnly}
              onChange={(e) => {
                setOverdueOnly(e.target.checked);
                setLoanPage(1);
              }}
            >
              Chỉ hiện quá hạn
            </Checkbox>
            <Input.Search
              aria-label="Tìm lượt mượn sách"
              allowClear
              placeholder="Mã thẻ, mã vạch, họ tên..."
              style={{ width: 230 }}
              onSearch={(val) => {
                setLoanSearch(val);
                setLoanPage(1);
              }}
            />
          </Space>
        }
      >
        <Table<PhysicalLoanDto>
          rowKey="id"
          size="small"
          loading={loansQuery.isLoading}
          scroll={{ x: 900 }}
          dataSource={loansQuery.data?.items ?? []}
          pagination={{
            current: loanPage,
            pageSize: 10,
            total: loansQuery.data?.meta.totalElements ?? 0,
            showSizeChanger: false,
            onChange: setLoanPage,
          }}
          columns={[
            {
              title: 'Mã thẻ & Bạn đọc',
              key: 'borrower',
              width: 200,
              render: (_, r) => (
                <div>
                  <strong>{r.borrowerName || r.fullName || r.cardNo}</strong>
                  <div style={{ fontSize: 12, color: '#64748B' }}>
                    <code>{r.cardNo}</code>
                    {r.className ? ` · ${r.className}` : ''}
                  </div>
                </div>
              ),
            },
            {
              title: 'Sách & Mã vạch',
              key: 'book',
              render: (_, r) => (
                <div>
                  <strong>{r.bookTitle || r.title}</strong>
                  <div style={{ fontSize: 12 }}>
                    <code>{r.barcode}</code>
                  </div>
                </div>
              ),
            },
            {
              title: 'Ngày mượn / Hạn trả',
              key: 'dates',
              width: 175,
              render: (_, r) => (
                <div style={{ fontSize: 12 }}>
                  <div>Mượn: {formatLibraryShortDate(r.borrowedAt)}</div>
                  <div>
                    Hạn: <strong>{formatLibraryShortDate(r.dueAt)}</strong>
                  </div>
                </div>
              ),
            },
            {
              title: 'Trạng thái & Ngày trễ',
              key: 'status',
              width: 185,
              render: (_, r) => (
                <Space size={4} wrap>
                  <Tag color={LOAN_STATUS_COLORS[r.status] ?? 'default'}>
                    {LOAN_STATUS_LABELS[r.status] ?? r.status}
                  </Tag>
                  {r.lateDays > 0 && <Tag color="red">Trễ {r.lateDays} ngày</Tag>}
                </Space>
              ),
            },
            {
              title: 'Thao tác',
              key: 'actions',
              width: 210,
              render: (_, r) => (
                <Space size={6} wrap>
                  {r.status === 'BORROWED' && (
                    <Button
                      size="small"
                      icon={<RefreshCw size={12} />}
                      onClick={() => renewMutation.mutate(r.id)}
                    >
                      Gia hạn
                    </Button>
                  )}
                  {(r.status === 'BORROWED' || r.status === 'OVERDUE') && (
                    <>
                      <Button
                        size="small"
                        type="primary"
                        ghost
                        onClick={() => setReturnBarcode(r.barcode)}
                      >
                        Nhận trả
                      </Button>
                      <Button
                        size="small"
                        danger
                        onClick={() => {
                          setLostTarget(r);
                          setLostNotes('');
                        }}
                      >
                        Báo mất
                      </Button>
                    </>
                  )}
                </Space>
              ),
            },
          ]}
        />
      </Card>

      <Modal
        open={!!lostTarget}
        title="Ghi nhận báo mất bản sách đang mượn"
        onCancel={() => setLostTarget(null)}
        onOk={() => reportLostMutation.mutate()}
        confirmLoading={reportLostMutation.isPending}
        okText="Xác nhận báo mất"
        okButtonProps={{ danger: true }}
        cancelText="Hủy"
        destroyOnHidden
      >
        {lostTarget && (
          <Typography.Paragraph>
            Bản sách: <strong>{lostTarget.bookTitle || lostTarget.title}</strong> (
            <code>{lostTarget.barcode}</code>) — Thẻ <code>{lostTarget.cardNo}</code>
          </Typography.Paragraph>
        )}
        <Input.TextArea
          rows={3}
          placeholder="Ghi chú biên bản bồi hoàn / xử lý mất sách..."
          value={lostNotes}
          onChange={(e) => setLostNotes(e.target.value)}
        />
      </Modal>
    </Space>
  );
};
