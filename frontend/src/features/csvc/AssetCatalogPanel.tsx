import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Input,
  Segmented,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
import { CalendarPlus, PackagePlus, RotateCcw, Search, Wrench } from 'lucide-react';
import { facilitiesApi } from './api';
import { AssetFormModal } from './AssetFormModal';
import {
  ASSET_CATEGORY_SELECT_OPTIONS,
  ASSET_STATUS_SELECT_OPTIONS,
  formatIllustrativeVnd,
  getAssetCategoryLabel,
  getAssetStatusColor,
  getAssetStatusLabel,
  getRoomStatusColor,
  getRoomStatusLabel,
  getRoomTypeLabel,
  sanitizeFacilityMessage,
} from './labels';
import type {
  FacilityAssetCategory,
  FacilityAssetDto,
  FacilityAssetStatus,
  FacilityRoomDto,
  UpsertFacilityAssetPayload,
} from './types';

export interface AssetCatalogPanelProps {
  rooms: FacilityRoomDto[];
  roomsLoading: boolean;
  canManageCatalog: boolean;
  canCreateBooking: boolean;
  canReportDamage: boolean;
  onQuickBookRoom: (room: FacilityRoomDto) => void;
  onQuickBookAsset: (asset: FacilityAssetDto) => void;
  onQuickReportDamage: (asset: FacilityAssetDto) => void;
}

export const AssetCatalogPanel: React.FC<AssetCatalogPanelProps> = ({
  rooms,
  roomsLoading,
  canManageCatalog,
  canCreateBooking,
  canReportDamage,
  onQuickBookRoom,
  onQuickBookAsset,
  onQuickReportDamage,
}) => {
  const queryClient = useQueryClient();

  const [catalogView, setCatalogView] = useState<'ASSETS' | 'ROOMS'>('ASSETS');
  const [searchKeyword, setSearchKeyword] = useState('');
  const [selectedRoomId, setSelectedRoomId] = useState<number | undefined>(undefined);
  const [selectedCategory, setSelectedCategory] = useState<FacilityAssetCategory | undefined>(
    undefined
  );
  const [selectedStatus, setSelectedStatus] = useState<FacilityAssetStatus | undefined>(undefined);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<FacilityAssetDto | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const assetsQuery = useQuery({
    queryKey: [
      'facilities',
      'assets',
      {
        roomId: selectedRoomId,
        category: selectedCategory,
        status: selectedStatus,
        q: searchKeyword.trim() || undefined,
        page,
        size: pageSize,
      },
    ],
    queryFn: () =>
      facilitiesApi.listAssets({
        roomId: selectedRoomId,
        category: selectedCategory,
        status: selectedStatus,
        q: searchKeyword.trim() || undefined,
        page,
        size: pageSize,
      }),
    retry: false,
  });

  const saveAssetMutation = useMutation({
    mutationFn: (payload: UpsertFacilityAssetPayload) =>
      editingAsset
        ? facilitiesApi.updateAsset(editingAsset.id, payload)
        : facilitiesApi.createAsset(payload),
    onSuccess: (saved) => {
      setModalError(null);
      setModalOpen(false);
      setEditingAsset(null);
      void queryClient.invalidateQueries({ queryKey: ['facilities'] });
      void message.success(
        editingAsset
          ? `Đã cập nhật thiết bị "${saved.name}"`
          : `Đã thêm tài sản "${saved.name}" (${saved.assetCode})`
      );
    },
    onError: (err) => {
      setModalError(
        sanitizeFacilityMessage(
          err instanceof Error ? err.message : 'Không thể lưu thông tin thiết bị.'
        )
      );
    },
  });

  const assets = assetsQuery.data?.items ?? [];
  const totalAssets = assetsQuery.data?.meta.totalElements ?? assets.length;

  const filteredRooms = rooms.filter((r) => {
    if (!searchKeyword.trim()) return true;
    const kw = searchKeyword.trim().toLowerCase();
    return (
      r.code.toLowerCase().includes(kw) ||
      r.name.toLowerCase().includes(kw) ||
      getRoomTypeLabel(r.roomType).toLowerCase().includes(kw)
    );
  });

  const resetFilters = () => {
    setSearchKeyword('');
    setSelectedRoomId(undefined);
    setSelectedCategory(undefined);
    setSelectedStatus(undefined);
    setPage(1);
  };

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
          <Segmented
            aria-label="Chế độ xem danh mục cơ sở vật chất"
            value={catalogView}
            onChange={(val) => setCatalogView(val as 'ASSETS' | 'ROOMS')}
            options={[
              {
                value: 'ASSETS',
                label: `Thiết bị & Tài sản (${totalAssets})`,
              },
              {
                value: 'ROOMS',
                label: `Phòng học & Phòng chức năng (${rooms.length})`,
              },
            ]}
          />

          {canManageCatalog && (
            <Button
              type="primary"
              icon={<PackagePlus size={16} />}
              onClick={() => {
                setEditingAsset(null);
                setModalError(null);
                setModalOpen(true);
              }}
            >
              Thêm thiết bị / tài sản
            </Button>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 10,
            alignItems: 'center',
          }}
        >
          <Input
            aria-label="Tìm kiếm mã hoặc tên thiết bị"
            prefix={<Search size={15} color="#64748B" />}
            placeholder="Tìm theo mã TS, tên thiết bị, tên phòng..."
            allowClear
            value={searchKeyword}
            onChange={(e) => {
              setSearchKeyword(e.target.value);
              setPage(1);
            }}
            style={{ flex: '1 1 220px', minWidth: 0 }}
          />

          {catalogView === 'ASSETS' && (
            <>
              <Select
                aria-label="Lọc thiết bị theo phòng"
                allowClear
                placeholder="Tất cả phòng học / chức năng"
                value={selectedRoomId}
                onChange={(val) => {
                  setSelectedRoomId(val);
                  setPage(1);
                }}
                options={rooms.map((r) => ({
                  value: r.id,
                  label: `${r.code} — ${r.name}`,
                }))}
                style={{ flex: '1 1 200px', minWidth: 0 }}
              />

              <Select
                aria-label="Lọc thiết bị theo nhóm loại"
                allowClear
                placeholder="Tất cả nhóm thiết bị"
                value={selectedCategory}
                onChange={(val) => {
                  setSelectedCategory(val);
                  setPage(1);
                }}
                options={ASSET_CATEGORY_SELECT_OPTIONS}
                style={{ flex: '1 1 210px', minWidth: 0 }}
              />

              <Select
                aria-label="Lọc thiết bị theo tình trạng"
                allowClear
                placeholder="Tất cả tình trạng"
                value={selectedStatus}
                onChange={(val) => {
                  setSelectedStatus(val);
                  setPage(1);
                }}
                options={ASSET_STATUS_SELECT_OPTIONS}
                style={{ flex: '1 1 180px', minWidth: 0 }}
              />
            </>
          )}

          <Button icon={<RotateCcw size={14} />} onClick={resetFilters}>
            Xóa bộ lọc
          </Button>
        </div>
      </Card>

      {assetsQuery.error && catalogView === 'ASSETS' && (
        <Alert
          type="error"
          showIcon
          message="Không thể tải danh mục thiết bị từ máy chủ"
          description={sanitizeFacilityMessage(
            assetsQuery.error instanceof Error
              ? assetsQuery.error.message
              : 'Vui lòng kiểm tra kết nối mạng và thử lại.'
          )}
          action={
            <Button size="small" type="primary" onClick={() => void assetsQuery.refetch()}>
              Thử lại
            </Button>
          }
        />
      )}

      {catalogView === 'ASSETS' ? (
        <Card
          title="Danh mục thiết bị dạy học & tài sản gắn phòng"
          extra={
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Nguyên giá hiển thị là số liệu minh họa quản lý nội bộ
            </Typography.Text>
          }
          style={{ borderRadius: 8, border: '1px solid #D9E1EA', minWidth: 0 }}
          styles={{ body: { padding: 12 } }}
        >
          <Table<FacilityAssetDto>
            rowKey="id"
            loading={assetsQuery.isLoading}
            dataSource={assets}
            scroll={{ x: 940 }}
            pagination={{
              current: page,
              pageSize,
              total: totalAssets,
              showSizeChanger: true,
              pageSizeOptions: ['10', '12', '20', '50'],
              showTotal: (tot) => `Tổng cộng ${tot} thiết bị`,
              onChange: (nextPage, nextSize) => {
                setPage(nextPage);
                setPageSize(nextSize);
              },
            }}
            columns={[
              {
                title: 'Mã TS',
                dataIndex: 'assetCode',
                width: 125,
                render: (code: string) => <Typography.Text strong>{code}</Typography.Text>,
              },
              {
                title: 'Tên thiết bị / tài sản',
                dataIndex: 'name',
                width: 260,
                render: (name: string, record) => (
                  <div>
                    <div style={{ fontWeight: 600, color: '#173B5B' }}>{name}</div>
                    <Space size={4} wrap style={{ marginTop: 4 }}>
                      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                        {getAssetCategoryLabel(record.category)}
                      </Typography.Text>
                      {record.isBorrowable && (
                        <Tag color="blue" style={{ marginInlineEnd: 0, fontSize: 11 }}>
                          Cho mượn theo tiết
                        </Tag>
                      )}
                    </Space>
                  </div>
                ),
              },
              {
                title: 'Phòng gắn kèm',
                key: 'room',
                width: 190,
                render: (_, record) =>
                  record.roomName ? (
                    <span>
                      <strong>{record.roomCode ? `${record.roomCode} · ` : ''}</strong>
                      {record.roomName}
                    </span>
                  ) : (
                    <Typography.Text type="secondary">Kho thiết bị dùng chung</Typography.Text>
                  ),
              },
              {
                title: 'SL & Năm dùng',
                key: 'qtyYear',
                width: 130,
                render: (_, record) => (
                  <div>
                    <div>
                      {record.quantity} {record.unit}
                    </div>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      Năm {record.putIntoUseYear}
                    </Typography.Text>
                  </div>
                ),
              },
              {
                title: 'Nguyên giá (minh họa)',
                dataIndex: 'illustrativeOriginalCost',
                width: 155,
                render: (cost: number) => (
                  <Typography.Text>{formatIllustrativeVnd(cost)}</Typography.Text>
                ),
              },
              {
                title: 'Tình trạng',
                dataIndex: 'status',
                width: 155,
                render: (status: string) => (
                  <Tag color={getAssetStatusColor(status)}>{getAssetStatusLabel(status)}</Tag>
                ),
              },
              {
                title: 'Thao tác',
                key: 'actions',
                width: 210,
                render: (_, record) => (
                  <Space size={6} wrap>
                    {canCreateBooking && record.isBorrowable && record.status === 'GOOD' && (
                      <Button
                        size="small"
                        icon={<CalendarPlus size={13} />}
                        onClick={() => onQuickBookAsset(record)}
                      >
                        Đặt mượn
                      </Button>
                    )}
                    {canReportDamage && record.status !== 'BROKEN_PENDING_DISPOSAL' && (
                      <Button
                        size="small"
                        danger
                        icon={<Wrench size={13} />}
                        onClick={() => onQuickReportDamage(record)}
                      >
                        Báo hỏng
                      </Button>
                    )}
                    {canManageCatalog && (
                      <Button
                        size="small"
                        onClick={() => {
                          setEditingAsset(record);
                          setModalError(null);
                          setModalOpen(true);
                        }}
                      >
                        Sửa
                      </Button>
                    )}
                  </Space>
                ),
              },
            ]}
          />
        </Card>
      ) : (
        <Card
          title="Danh mục Phòng học chuẩn, Phòng bộ môn, Hội trường & Sân bãi"
          style={{ borderRadius: 8, border: '1px solid #D9E1EA', minWidth: 0 }}
          styles={{ body: { padding: 12 } }}
        >
          <Table<FacilityRoomDto>
            rowKey="id"
            loading={roomsLoading}
            dataSource={filteredRooms}
            scroll={{ x: 820 }}
            pagination={{ pageSize: 10, showSizeChanger: false }}
            columns={[
              {
                title: 'Mã phòng',
                dataIndex: 'code',
                width: 110,
                render: (code: string) => <Typography.Text strong>{code}</Typography.Text>,
              },
              {
                title: 'Tên phòng học / chức năng',
                dataIndex: 'name',
                width: 230,
              },
              {
                title: 'Loại phòng',
                dataIndex: 'roomType',
                width: 190,
                render: (rt: string) => <Tag color="geekblue">{getRoomTypeLabel(rt)}</Tag>,
              },
              {
                title: 'Vị trí & Sức chứa',
                key: 'loc',
                width: 170,
                render: (_, r) => (
                  <span>
                    {r.building ? `${r.building}${r.floor != null ? ` · Tầng ${r.floor}` : ''} · ` : ''}
                    {r.capacity} chỗ
                  </span>
                ),
              },
              {
                title: 'Thiết bị gắn kèm',
                dataIndex: 'assetCount',
                width: 130,
                render: (cnt: number) => `${cnt} thiết bị`,
              },
              {
                title: 'Trạng thái',
                dataIndex: 'status',
                width: 165,
                render: (st: string) => (
                  <Tag color={getRoomStatusColor(st)}>{getRoomStatusLabel(st)}</Tag>
                ),
              },
              {
                title: 'Thao tác',
                key: 'roomActions',
                width: 150,
                render: (_, r) => (
                  <Space size={6} wrap>
                    <Button
                      size="small"
                      onClick={() => {
                        setSelectedRoomId(r.id);
                        setCatalogView('ASSETS');
                        setPage(1);
                      }}
                    >
                      Xem thiết bị
                    </Button>
                    {canCreateBooking && r.isBookable && r.status === 'ACTIVE' && (
                      <Button
                        size="small"
                        type="primary"
                        onClick={() => onQuickBookRoom(r)}
                      >
                        Đặt phòng
                      </Button>
                    )}
                  </Space>
                ),
              },
            ]}
          />
        </Card>
      )}

      <AssetFormModal
        open={modalOpen}
        editingAsset={editingAsset}
        rooms={rooms}
        submitting={saveAssetMutation.isPending}
        errorMessage={modalError}
        onCancel={() => {
          setModalOpen(false);
          setEditingAsset(null);
          setModalError(null);
        }}
        onSubmit={async (payload) => {
          await saveAssetMutation.mutateAsync(payload);
        }}
      />
    </Space>
  );
};
