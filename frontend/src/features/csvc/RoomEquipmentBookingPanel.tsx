import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Input,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
import { CalendarPlus, ShieldAlert, XCircle } from 'lucide-react';
import { facilitiesApi } from './api';
import { BookingRequestModal } from './BookingRequestModal';
import {
  BOOKING_SESSION_SELECT_OPTIONS,
  BOOKING_STATUS_SELECT_OPTIONS,
  formatPeriodRange,
  formatVietnameseDate,
  getBookingConflictTypeLabel,
  getBookingStatusColor,
  getBookingStatusLabel,
  sanitizeFacilityMessage,
} from './labels';
import type {
  BookingSession,
  CreateFacilityBookingPayload,
  FacilityAssetDto,
  FacilityBookingDto,
  FacilityBookingStatus,
  FacilityRoomDto,
} from './types';

export interface RoomEquipmentBookingPanelProps {
  rooms: FacilityRoomDto[];
  borrowableAssets: FacilityAssetDto[];
  classNames: string[];
  canCreateBooking: boolean;
  canReviewBooking: boolean;
  isTeacherOnly: boolean;
  quickDraft?: { roomId?: number | null; assetId?: number | null } | null;
  onClearQuickDraft?: () => void;
}

export const RoomEquipmentBookingPanel: React.FC<RoomEquipmentBookingPanelProps> = ({
  rooms,
  borrowableAssets,
  classNames,
  canCreateBooking,
  canReviewBooking,
  isTeacherOnly,
  quickDraft,
  onClearQuickDraft,
}) => {
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<FacilityBookingStatus | undefined>(undefined);
  const [roomFilter, setRoomFilter] = useState<number | undefined>(undefined);
  const [sessionFilter, setSessionFilter] = useState<BookingSession | undefined>(undefined);
  const [mineOnly, setMineOnly] = useState<boolean>(false);
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);

  const [requestModalOpen, setRequestModalOpen] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const isModalOpen = requestModalOpen || Boolean(quickDraft);

  const bookingsQuery = useQuery({
    queryKey: [
      'facilities',
      'bookings',
      {
        status: statusFilter,
        roomId: roomFilter,
        session: sessionFilter,
        mineOnly: mineOnly || undefined,
        q: keyword.trim() || undefined,
        page,
      },
    ],
    queryFn: () =>
      facilitiesApi.listBookings({
        status: statusFilter,
        roomId: roomFilter,
        session: sessionFilter,
        mineOnly: mineOnly || undefined,
        q: keyword.trim() || undefined,
        page,
        size: 12,
      }),
    retry: false,
  });

  const createBookingMutation = useMutation({
    mutationFn: (payload: CreateFacilityBookingPayload) => facilitiesApi.createBooking(payload),
    onSuccess: (created) => {
      setSubmitError(null);
      setRequestModalOpen(false);
      onClearQuickDraft?.();
      void queryClient.invalidateQueries({ queryKey: ['facilities'] });
      void message.success(
        `Đã gửi phiếu đăng ký ${created.bookingCode} (${getBookingStatusLabel(created.status)})`
      );
    },
    onError: (err) => {
      setSubmitError(
        sanitizeFacilityMessage(
          err instanceof Error
            ? err.message
            : 'Không thể tạo lượt đặt phòng/mượn thiết bị do trùng lịch.'
        )
      );
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (bookingId: number) => facilitiesApi.cancelBooking(bookingId),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: ['facilities'] });
      void message.success(`Đã hủy phiếu đặt lịch ${updated.bookingCode}.`);
    },
    onError: (err) => {
      void message.error(
        sanitizeFacilityMessage(
          err instanceof Error ? err.message : 'Không thể hủy lịch đặt phòng.'
        )
      );
    },
  });

  const bookings = bookingsQuery.data?.items ?? [];
  const totalBookings = bookingsQuery.data?.meta.totalElements ?? bookings.length;

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%', minWidth: 0 }}>
      <Card
        size="small"
        style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}
        styles={{ body: { padding: 12 } }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
            marginBottom: 12,
          }}
        >
          <Space wrap>
            <Typography.Text strong>
              Sổ đăng ký phòng chức năng & mượn thiết bị dạy học ({totalBookings} lượt)
            </Typography.Text>
            {isTeacherOnly && (
              <Checkbox
                checked={mineOnly}
                onChange={(e) => {
                  setMineOnly(e.target.checked);
                  setPage(1);
                }}
              >
                Chỉ lượt đăng ký của tôi
              </Checkbox>
            )}
          </Space>

          {canCreateBooking && (
            <Button
              type="primary"
              icon={<CalendarPlus size={16} />}
              onClick={() => {
                setSubmitError(null);
                setRequestModalOpen(true);
              }}
            >
              Đăng ký đặt phòng / mượn thiết bị
            </Button>
          )}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <Input
            aria-label="Tìm kiếm lượt đặt phòng"
            placeholder="Tìm theo mã phiếu, lớp, giáo viên, bài dạy..."
            allowClear
            value={keyword}
            onChange={(e) => {
              setKeyword(e.target.value);
              setPage(1);
            }}
            style={{ flex: '1 1 210px', minWidth: 0 }}
          />
          <Select
            aria-label="Lọc lượt đặt theo trạng thái"
            allowClear
            placeholder="Tất cả trạng thái duyệt"
            value={statusFilter}
            onChange={(val) => {
              setStatusFilter(val);
              setPage(1);
            }}
            options={BOOKING_STATUS_SELECT_OPTIONS}
            style={{ flex: '1 1 175px', minWidth: 0 }}
          />
          <Select
            aria-label="Lọc lượt đặt theo phòng"
            allowClear
            placeholder="Tất cả phòng chức năng"
            value={roomFilter}
            onChange={(val) => {
              setRoomFilter(val);
              setPage(1);
            }}
            options={rooms
              .filter((r) => r.isBookable)
              .map((r) => ({ value: r.id, label: `${r.code} — ${r.name}` }))}
            style={{ flex: '1 1 195px', minWidth: 0 }}
          />
          <Select
            aria-label="Lọc lượt đặt theo buổi"
            allowClear
            placeholder="Cả hai buổi"
            value={sessionFilter}
            onChange={(val) => {
              setSessionFilter(val);
              setPage(1);
            }}
            options={BOOKING_SESSION_SELECT_OPTIONS}
            style={{ flex: '1 1 150px', minWidth: 0 }}
          />
        </div>
      </Card>

      {bookingsQuery.error && (
        <Alert
          type="error"
          showIcon
          message="Không thể tải danh sách đặt phòng / mượn thiết bị"
          description={sanitizeFacilityMessage(
            bookingsQuery.error instanceof Error
              ? bookingsQuery.error.message
              : 'Vui lòng thử lại sau.'
          )}
        />
      )}

      <Card
        style={{ borderRadius: 8, border: '1px solid #D9E1EA', minWidth: 0 }}
        styles={{ body: { padding: 12 } }}
      >
        <Table<FacilityBookingDto>
          rowKey="id"
          loading={bookingsQuery.isLoading}
          dataSource={bookings}
          scroll={{ x: 960 }}
          pagination={{
            current: page,
            pageSize: 12,
            total: totalBookings,
            showSizeChanger: false,
            onChange: setPage,
          }}
          columns={[
            {
              title: 'Mã phiếu & Ngày tiết',
              key: 'slot',
              width: 185,
              render: (_, b) => (
                <div>
                  <Typography.Text strong>{b.bookingCode}</Typography.Text>
                  <div style={{ fontSize: 13, color: '#173B5B' }}>
                    {formatVietnameseDate(b.bookingDate)}
                  </div>
                  <Tag color="blue" style={{ marginTop: 3 }}>
                    {formatPeriodRange(b.session, b.periodNo, b.endPeriodNo)}
                  </Tag>
                </div>
              ),
            },
            {
              title: 'Phòng chức năng / Thiết bị',
              key: 'target',
              width: 230,
              render: (_, b) => (
                <Space direction="vertical" size={2}>
                  {b.roomName && (
                    <div>
                      <strong>{b.roomCode ? `${b.roomCode} · ` : ''}</strong>
                      {b.roomName}
                    </div>
                  )}
                  {b.assetName && (
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      Thiết bị: {b.assetCode ? `${b.assetCode} — ` : ''}
                      {b.assetName}
                    </Typography.Text>
                  )}
                </Space>
              ),
            },
            {
              title: 'Lớp & Mục đích bài dạy',
              key: 'purpose',
              width: 250,
              render: (_, b) => (
                <div>
                  <div>
                    <Tag color="geekblue">Lớp {b.className}</Tag>
                    {b.subjectName && <Typography.Text strong>{b.subjectName}</Typography.Text>}
                  </div>
                  <div style={{ marginTop: 4, fontSize: 13 }}>{b.lessonPurpose}</div>
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    GV đăng ký: {b.requesterName}
                  </Typography.Text>
                </div>
              ),
            },
            {
              title: 'Kiểm trùng TKB & Lịch đặt',
              key: 'conflict',
              width: 205,
              render: (_, b) =>
                b.hasConflict || b.conflictWarnings.length > 0 ? (
                  <Space direction="vertical" size={4}>
                    {b.conflictWarnings.map((w, idx) => (
                      <div key={idx}>
                        <Tag color="warning" icon={<ShieldAlert size={12} />}>
                          {getBookingConflictTypeLabel(w.conflictType)}
                        </Tag>
                        <div style={{ fontSize: 12, color: '#9A3412' }}>
                          {sanitizeFacilityMessage(w.message)}
                        </div>
                      </div>
                    ))}
                  </Space>
                ) : (
                  <Tag color="success">Không trùng lịch TKB</Tag>
                ),
            },
            {
              title: 'Trạng thái',
              dataIndex: 'status',
              width: 135,
              render: (status: string, b) => (
                <div>
                  <Tag color={getBookingStatusColor(status)}>{getBookingStatusLabel(status)}</Tag>
                  {b.reviewNote && (
                    <div style={{ fontSize: 11, color: '#64748B', marginTop: 3 }}>
                      {sanitizeFacilityMessage(b.reviewNote)}
                    </div>
                  )}
                </div>
              ),
            },
            {
              title: 'Thao tác',
              key: 'actions',
              width: 140,
              render: (_, b) =>
                (canReviewBooking || canCreateBooking) &&
                (b.status === 'CONFIRMED' || b.status === 'APPROVED') ? (
                  <Popconfirm
                    title={`Hủy lịch đặt ${b.bookingCode}?`}
                    okText="Hủy lịch"
                    cancelText="Giữ lại"
                    onConfirm={() => cancelMutation.mutate(b.id)}
                  >
                    <Button
                      size="small"
                      danger
                      icon={<XCircle size={13} />}
                      loading={cancelMutation.isPending && cancelMutation.variables === b.id}
                    >
                      Hủy đặt
                    </Button>
                  </Popconfirm>
                ) : (
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    —
                  </Typography.Text>
                ),
            },
          ]}
        />
      </Card>

      <BookingRequestModal
        open={isModalOpen}
        rooms={rooms}
        borrowableAssets={borrowableAssets}
        classNames={classNames}
        initialRoomId={quickDraft?.roomId}
        initialAssetId={quickDraft?.assetId}
        submitting={createBookingMutation.isPending}
        submitError={submitError}
        onCancel={() => {
          setRequestModalOpen(false);
          setSubmitError(null);
          onClearQuickDraft?.();
        }}
        onSubmit={async (payload) => {
          await createBookingMutation.mutateAsync(payload);
        }}
      />
    </Space>
  );
};
