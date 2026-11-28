import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Alert,
  Button,
  Card,
  Space,
  Statistic,
  Tabs,
  Tag,
  Typography,
} from 'antd';
import { ArrowLeft, Building2, CalendarCheck2, ClipboardList, Wrench } from 'lucide-react';
import { academicApi } from '@/api/academic';
import { useAuth } from '@/context/useAuth';
import { computeFacilitiesAccess } from './access';
import { AnnualInventoryPanel } from './AnnualInventoryPanel';
import { facilitiesApi } from './api';
import { AssetCatalogPanel } from './AssetCatalogPanel';
import { DamageReportWorkflowPanel } from './DamageReportWorkflowPanel';
import {
  getInventorySessionStatusColor,
  getInventorySessionStatusLabel,
  sanitizeFacilityMessage,
} from './labels';
import { RoomEquipmentBookingPanel } from './RoomEquipmentBookingPanel';
import type { FacilityAssetDto, FacilityRoomDto } from './types';

const DEFAULT_SCHOOL_CLASS_NAMES = [
  '10A1',
  '10A2',
  '10A3',
  '10A4',
  '11A1',
  '11A2',
  '11A3',
  '11A4',
  '12A1',
  '12A2',
  '12A3',
  '12A4',
];

export interface FacilitiesPageProps {
  defaultTab?: 'catalog' | 'bookings' | 'maintenance' | 'inventory';
}

export const FacilitiesPage: React.FC<FacilitiesPageProps> = ({ defaultTab = 'catalog' }) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const access = computeFacilitiesAccess(user);

  const tabFromUrl = searchParams.get('tab');
  const resolvedDefaultTab =
    tabFromUrl === 'bookings' ||
    tabFromUrl === 'maintenance' ||
    (tabFromUrl === 'inventory' && access.canViewInventory) ||
    tabFromUrl === 'catalog'
      ? tabFromUrl
      : defaultTab === 'inventory' && !access.canViewInventory
      ? 'catalog'
      : defaultTab;

  const [activeTab, setActiveTab] = useState<string>(resolvedDefaultTab);
  const [quickBookingDraft, setQuickBookingDraft] = useState<{
    roomId?: number | null;
    assetId?: number | null;
  } | null>(null);
  const [quickDamageAsset, setQuickDamageAsset] = useState<FacilityAssetDto | null>(null);

  const overviewQuery = useQuery({
    queryKey: ['facilities', 'overview'],
    queryFn: () => facilitiesApi.getOverview(),
    enabled: access.canAccessFacilities && access.isFacilityManager,
    retry: false,
  });

  const roomsQuery = useQuery({
    queryKey: ['facilities', 'rooms'],
    queryFn: () => facilitiesApi.listRooms(),
    enabled: access.canAccessFacilities,
    retry: false,
  });

  const selectorAssetsQuery = useQuery({
    queryKey: ['facilities', 'assets-selector'],
    queryFn: () => facilitiesApi.listAssets({ page: 1, size: 100 }),
    enabled: access.canAccessFacilities,
    retry: false,
  });

  const yearsQuery = useQuery({
    queryKey: ['academic', 'years'],
    queryFn: academicApi.years,
    enabled: access.canAccessFacilities,
    retry: false,
  });

  const currentYearId =
    yearsQuery.data?.find((y) => y.isCurrent)?.id ?? yearsQuery.data?.[0]?.id;

  const classesQuery = useQuery({
    queryKey: ['academic', 'classes-for-facilities', currentYearId],
    queryFn: () => academicApi.classes({ academicYearId: currentYearId, size: 60 }),
    enabled: access.canAccessFacilities && Boolean(currentYearId),
    retry: false,
  });

  if (!access.canAccessFacilities) {
    return (
      <div style={{ width: '100%', maxWidth: 720, margin: '24px auto', paddingInline: 8 }}>
        <Alert
          data-testid="facilities-access-denied"
          type="warning"
          showIcon
          message="Bạn không có quyền truy cập phân hệ Cơ sở vật chất & Thiết bị dạy học"
          description={`Vai trò hiện tại (${access.viewerRoleSummary}) không thuộc phạm vi quản lý tài sản, đặt phòng chức năng hoặc báo hỏng thiết bị dạy học. Vui lòng quay về Bàn làm việc tổng quan.`}
          action={
            <Button
              type="primary"
              icon={<ArrowLeft size={15} />}
              onClick={() => navigate('/portal')}
            >
              Về trang tổng quan
            </Button>
          }
        />
      </div>
    );
  }

  const rooms = roomsQuery.data ?? [];
  const allLoadedAssets = selectorAssetsQuery.data?.items ?? [];
  const borrowableAssets = allLoadedAssets.filter(
    (a) => a.isBorrowable && a.status === 'GOOD'
  );
  const fetchedClassNames = (classesQuery.data?.items ?? [])
    .map((c) => c.name)
    .filter((name) => !name.startsWith('KT-') && !name.startsWith('DEMO-'));
  const classNames =
    fetchedClassNames.length > 0 ? fetchedClassNames : DEFAULT_SCHOOL_CLASS_NAMES;

  const overview = overviewQuery.data;

  const handleTabChange = (nextTab: string) => {
    setActiveTab(nextTab);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('tab', nextTab);
    setSearchParams(nextParams, { replace: true });
  };

  const handleQuickBookRoom = (room: FacilityRoomDto) => {
    setQuickBookingDraft({ roomId: room.id, assetId: null });
    handleTabChange('bookings');
  };

  const handleQuickBookAsset = (asset: FacilityAssetDto) => {
    setQuickBookingDraft({ roomId: asset.roomId, assetId: asset.id });
    handleTabChange('bookings');
  };

  const handleQuickReportDamage = (asset: FacilityAssetDto) => {
    setQuickDamageAsset(asset);
    handleTabChange('maintenance');
  };

  return (
    <Space
      direction="vertical"
      size="middle"
      style={{ width: '100%', minWidth: 0, maxWidth: '100%', overflowX: 'hidden' }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div style={{ minWidth: 0 }}>
          <Typography.Title
            level={2}
            style={{
              margin: 0,
              color: '#173B5B',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <Building2 size={24} />
            <span>Cơ sở vật chất & Thiết bị dạy học</span>
          </Typography.Title>
          <Typography.Text type="secondary">
            Quản lý danh mục phòng bộ môn & thiết bị dạy học, đăng ký sử dụng có kiểm trùng Thời
            khóa biểu, xử lý báo hỏng 3 bước và kiểm kê tài sản cuối năm.
          </Typography.Text>
        </div>

        <Space wrap>
          <Tag color={access.isFacilityManager ? 'geekblue' : 'blue'}>
            Quyền hạn: {access.viewerRoleSummary}
          </Tag>
          {overview?.latestInventoryStatus && access.canViewInventory && (
            <Tag color={getInventorySessionStatusColor(overview.latestInventoryStatus)}>
              Kiểm kê: {getInventorySessionStatusLabel(overview.latestInventoryStatus)}
            </Tag>
          )}
        </Space>
      </div>

      {(overviewQuery.error || roomsQuery.error) && (
        <Alert
          type="error"
          showIcon
          message="Không thể tải dữ liệu tổng quan Cơ sở vật chất từ máy chủ"
          description={sanitizeFacilityMessage(
            ((overviewQuery.error ?? roomsQuery.error) as Error)?.message ??
              'Vui lòng kiểm tra kết nối máy chủ và thử lại.'
          )}
          action={
            <Button
              size="small"
              type="primary"
              onClick={() => {
                void overviewQuery.refetch();
                void roomsQuery.refetch();
                void selectorAssetsQuery.refetch();
              }}
            >
              Thử lại
            </Button>
          }
        />
      )}

      {/* Thẻ chỉ số tổng quan co giãn 2 cột ở màn hình di động 390px */}
      {overview && (
        <div
          data-testid="facilities-overview-metrics"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))',
            gap: 10,
          }}
        >
          <Card size="small" style={{ borderRadius: 8 }}>
            <Statistic
              title="Tổng thiết bị dạy học"
              value={overview.totalAssets}
              suffix={`(${overview.goodAssets} tốt)`}
              valueStyle={{ color: '#173B5B', fontSize: 20 }}
            />
          </Card>
          <Card size="small" style={{ borderRadius: 8 }}>
            <Statistic
              title="Phòng học & chức năng"
              value={overview.totalRooms}
              suffix={`(${overview.bookableRooms} đặt lịch)`}
              valueStyle={{ color: '#0B57D0', fontSize: 20 }}
            />
          </Card>
          <Card size="small" style={{ borderRadius: 8 }}>
            <Statistic
              title="Lượt đặt phòng / thiết bị"
              value={overview.totalBookings}
              suffix={
                overview.pendingBookings > 0 ? `(${overview.pendingBookings} chờ duyệt)` : undefined
              }
              valueStyle={{ color: '#15803D', fontSize: 20 }}
            />
          </Card>
          <Card size="small" style={{ borderRadius: 8 }}>
            <Statistic
              title="Phiếu báo hỏng cần xử lý"
              value={overview.openMaintenanceTickets}
              suffix={`/ ${overview.totalMaintenanceTickets} phiếu`}
              valueStyle={{
                color: overview.openMaintenanceTickets > 0 ? '#DC2626' : '#15803D',
                fontSize: 20,
              }}
            />
          </Card>
        </div>
      )}

      <Tabs
        activeKey={activeTab}
        onChange={handleTabChange}
        items={[
          {
            key: 'catalog',
            label: (
              <Space size={6}>
                <Building2 size={15} />
                <span>Danh mục phòng & thiết bị</span>
              </Space>
            ),
            children: (
              <AssetCatalogPanel
                rooms={rooms}
                roomsLoading={roomsQuery.isLoading}
                canManageCatalog={access.canManageCatalog}
                canCreateBooking={access.canCreateBooking}
                canReportDamage={access.canReportDamage}
                onQuickBookRoom={handleQuickBookRoom}
                onQuickBookAsset={handleQuickBookAsset}
                onQuickReportDamage={handleQuickReportDamage}
              />
            ),
          },
          {
            key: 'bookings',
            label: (
              <Space size={6}>
                <CalendarCheck2 size={15} />
                <span>Đặt phòng & Mượn thiết bị</span>
              </Space>
            ),
            children: (
              <RoomEquipmentBookingPanel
                rooms={rooms}
                borrowableAssets={borrowableAssets}
                classNames={classNames}
                canCreateBooking={access.canCreateBooking}
                canReviewBooking={access.canReviewBooking}
                isTeacherOnly={!access.isFacilityManager}
                quickDraft={quickBookingDraft}
                onClearQuickDraft={() => setQuickBookingDraft(null)}
              />
            ),
          },
          {
            key: 'maintenance',
            label: (
              <Space size={6}>
                <Wrench size={15} />
                <span>Báo hỏng & Sửa chữa</span>
              </Space>
            ),
            children: (
              <DamageReportWorkflowPanel
                rooms={rooms}
                assets={allLoadedAssets}
                canReportDamage={access.canReportDamage}
                canAssignAndCompleteRepair={access.canAssignAndCompleteRepair}
                quickReportAsset={quickDamageAsset}
                onClearQuickReportAsset={() => setQuickDamageAsset(null)}
              />
            ),
          },
          ...(access.canViewInventory
            ? [
                {
                  key: 'inventory',
                  label: (
                    <Space size={6}>
                      <ClipboardList size={15} />
                      <span>Kiểm kê cuối năm</span>
                    </Space>
                  ),
                  children: (
                    <AnnualInventoryPanel
                      canManageInventory={access.canManageInventory}
                      academicYearId={currentYearId}
                    />
                  ),
                },
              ]
            : []),
        ]}
      />
    </Space>
  );
};
