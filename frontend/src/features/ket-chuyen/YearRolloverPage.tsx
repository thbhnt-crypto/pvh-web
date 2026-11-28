import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { App, Card, Space, Steps, Tag, Typography } from 'antd';
import { CalendarSync } from 'lucide-react';
import {
  UnifiedAccessResult,
  UnifiedErrorAlert,
} from '@/components/common/UnifiedErrorState';
import { useAuth } from '@/context/useAuth';
import { computeYearRolloverAccess } from './access';
import { yearRolloverApi } from './api';
import {
  canUndoRunSameDay,
  deriveDefaultTerms,
  deriveNextAcademicYearDefaults,
} from './labels';
import { RolloverConfirmModal } from './RolloverConfirmModal';
import { RolloverDryRunPreviewPanel } from './RolloverDryRunPreviewPanel';
import { RolloverHistoryAndRollbackPanel } from './RolloverHistoryAndRollbackPanel';
import { RolloverPrecheckPanel } from './RolloverPrecheckPanel';
import type {
  RolloverPreviewPayload,
  RolloverPreviewResponse,
  RolloverRunEntry,
  RolloverTermInput,
} from './types';

function serializePreviewConfig(config: RolloverPreviewPayload): string {
  return JSON.stringify({
    sourceYearId: config.sourceYearId,
    targetYearName: config.targetYearName.trim(),
    startDate: config.startDate,
    endDate: config.endDate,
    terms: config.terms.map((t) => ({
      name: t.name.trim(),
      startDate: t.startDate,
      endDate: t.endDate,
    })),
  });
}

export const YearRolloverPage: React.FC = () => {
  const { user } = useAuth();
  const { message } = App.useApp();
  const queryClient = useQueryClient();

  const access = computeYearRolloverAccess(user);

  const [selectedSourceYearId, setSelectedSourceYearId] = useState<number | undefined>(
    undefined
  );
  const [customTargetYearName, setCustomTargetYearName] = useState<string | null>(null);
  const [customStartDate, setCustomStartDate] = useState<string | null>(null);
  const [customEndDate, setCustomEndDate] = useState<string | null>(null);
  const [customTerms, setCustomTerms] = useState<RolloverTermInput[] | null>(null);

  const [dryRunPreview, setDryRunPreview] = useState<RolloverPreviewResponse | null>(null);
  const [lastDryRunConfig, setLastDryRunConfig] = useState<RolloverPreviewPayload | null>(
    null
  );
  const [confirmModalOpen, setConfirmModalOpen] = useState<boolean>(false);

  const [selectedRunDetail, setSelectedRunDetail] = useState<RolloverRunEntry | null>(null);

  // 1. Danh sách năm học
  const yearsQuery = useQuery({
    queryKey: ['year-rollover', 'academic-years', user?.id],
    queryFn: () => yearRolloverApi.listAcademicYears(),
    enabled: access.canViewRollover,
    retry: false,
  });

  const academicYears = yearsQuery.data ?? [];
  const activeSourceYear =
    academicYears.find((y) => y.id === selectedSourceYearId) ??
    academicYears.find((y) => y.isCurrent) ??
    academicYears[0];
  const effectiveSourceYearId = activeSourceYear?.id;

  const derivedDefaults = deriveNextAcademicYearDefaults(activeSourceYear?.name);
  const effectiveTargetYearName =
    customTargetYearName ?? derivedDefaults.targetYearName;
  const effectiveStartDate = customStartDate ?? derivedDefaults.startDate;
  const effectiveEndDate = customEndDate ?? derivedDefaults.endDate;
  const effectiveTerms =
    customTerms ?? deriveDefaultTerms(effectiveStartDate, effectiveEndDate);

  const currentPayload: RolloverPreviewPayload | null = effectiveSourceYearId
    ? {
        sourceYearId: effectiveSourceYearId,
        targetYearName: effectiveTargetYearName.trim(),
        startDate: effectiveStartDate,
        endDate: effectiveEndDate,
        terms: effectiveTerms,
      }
    : null;

  // 2. Bước 1 — Kiểm tra điều kiện tiên quyết qua POST /rollover/preview (không ghi DB)
  const precheckQuery = useQuery({
    queryKey: [
      'year-rollover',
      'precheck',
      effectiveSourceYearId,
      effectiveTargetYearName.trim(),
      user?.id,
    ],
    queryFn: () => yearRolloverApi.previewRollover(currentPayload!),
    enabled: access.canViewRollover && Boolean(currentPayload),
    retry: false,
  });

  // 3. Bước 4 — Nhật ký lịch sử kết chuyển các năm (GET /rollover/runs)
  const historyQuery = useQuery({
    queryKey: ['year-rollover', 'runs', user?.id],
    queryFn: () => yearRolloverApi.listRuns(),
    enabled: access.canViewRollover,
    retry: false,
  });

  // 4. Bước 2 — Chạy thử xem trước (POST /rollover/preview, không ghi DB)
  const dryRunMutation = useMutation({
    mutationFn: () => {
      const payload: RolloverPreviewPayload = {
        sourceYearId: effectiveSourceYearId!,
        targetYearName: effectiveTargetYearName.trim(),
        startDate: effectiveStartDate,
        endDate: effectiveEndDate,
        terms: effectiveTerms,
      };
      return yearRolloverApi.previewRollover(payload).then((res) => ({
        res,
        payload,
      }));
    },
    onSuccess: ({ res, payload }) => {
      setDryRunPreview(res);
      setLastDryRunConfig(payload);
      const srcName = activeSourceYear?.name ?? `Năm học #${payload.sourceYearId}`;
      void message.success(
        `Đã hoàn tất chạy thử xem trước ${srcName} → ${payload.targetYearName} (chưa ghi dữ liệu thật).`
      );
    },
  });

  // 5. Bước 3 — Thực thi kết chuyển chính thức (POST /rollover/confirm)
  const confirmMutation = useMutation({
    mutationFn: () => {
      if (!dryRunPreview || !currentPayload) {
        throw new Error('Vui lòng chạy thử xem trước trước khi xác nhận kết chuyển.');
      }
      return yearRolloverApi.confirmRollover({
        ...currentPayload,
        previewToken: dryRunPreview.previewToken,
      });
    },
    onSuccess: (createdRun) => {
      setConfirmModalOpen(false);
      setDryRunPreview(null);
      setLastDryRunConfig(null);
      void queryClient.invalidateQueries({ queryKey: ['year-rollover'] });
      void queryClient.invalidateQueries({ queryKey: ['academic'] });
      const targetName =
        academicYears.find((y) => y.id === createdRun.targetYearId)?.name ??
        createdRun.targetYearName ??
        effectiveTargetYearName;
      void message.success(
        `Đã kết chuyển chính thức sang năm học ${targetName} và mở 2 học kỳ mới.`
      );
    },
  });

  // 6. Bước 4 — Xem chi tiết phiên kết chuyển (GET /rollover/runs/{id})
  const detailMutation = useMutation({
    mutationFn: (runId: number) => yearRolloverApi.getRunDetail(runId),
    onSuccess: (detail) => {
      setSelectedRunDetail(detail);
    },
  });

  // 7. Bước 4 — Hoàn tác kết chuyển trong ngày (POST /rollover/runs/{id}/undo)
  const undoMutation = useMutation({
    mutationFn: (params: {
      runId: number;
      reason: string;
      onSuccessClose: () => void;
    }) =>
      yearRolloverApi
        .undoRun(params.runId, { reason: params.reason })
        .then((updated) => ({ updated, onSuccessClose: params.onSuccessClose })),
    onSuccess: ({ onSuccessClose }) => {
      onSuccessClose();
      void queryClient.invalidateQueries({ queryKey: ['year-rollover'] });
      void queryClient.invalidateQueries({ queryKey: ['academic'] });
      void message.success(
        'Đã hoàn tác phiên kết chuyển về trạng thái trước kết chuyển trong ngày.'
      );
    },
  });

  if (!access.canViewRollover) {
    return (
      <UnifiedAccessResult
        status="403"
        title={access.deniedTitle}
        subTitle={access.deniedSubTitle}
      />
    );
  }

  const isPreviewStale = Boolean(
    dryRunPreview &&
      lastDryRunConfig &&
      currentPayload &&
      serializePreviewConfig(lastDryRunConfig) !== serializePreviewConfig(currentPayload)
  );

  const latestPreviewForStep1 = dryRunPreview ?? precheckQuery.data;
  const precheckReady = Boolean(
    latestPreviewForStep1?.canConfirm && latestPreviewForStep1.blockers.length === 0
  );
  const hasSameDaySession = (historyQuery.data ?? []).some((h) => canUndoRunSameDay(h));

  const activeStepIndex = hasSameDaySession
    ? 3
    : confirmModalOpen
      ? 2
      : dryRunPreview && !isPreviewStale
        ? 2
        : precheckReady
          ? 1
          : 0;

  const handleSourceYearChange = (nextYearId: number) => {
    const nextYearObj = academicYears.find((y) => y.id === nextYearId);
    const nextDefaults = deriveNextAcademicYearDefaults(nextYearObj?.name);
    setSelectedSourceYearId(nextYearId);
    setCustomTargetYearName(nextDefaults.targetYearName);
    setCustomStartDate(nextDefaults.startDate);
    setCustomEndDate(nextDefaults.endDate);
    setCustomTerms(nextDefaults.terms);
  };

  const handleStartDateChange = (nextStart: string) => {
    setCustomStartDate(nextStart);
    if (!customTerms) {
      setCustomTerms(deriveDefaultTerms(nextStart, effectiveEndDate));
    }
  };

  const handleEndDateChange = (nextEnd: string) => {
    setCustomEndDate(nextEnd);
    if (!customTerms) {
      setCustomTerms(deriveDefaultTerms(effectiveStartDate, nextEnd));
    }
  };

  const handleTermFieldChange = (
    termIndex: number,
    field: 'name' | 'startDate' | 'endDate',
    value: string
  ) => {
    const next = effectiveTerms.map((term, idx) =>
      idx === termIndex ? { ...term, [field]: value } : term
    );
    setCustomTerms(next);
  };

  return (
    <Space
      direction="vertical"
      size="large"
      style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'hidden' }}
    >
      {/* Tiêu đề trang */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: 12,
          width: '100%',
        }}
      >
        <div style={{ minWidth: 0, flex: 1 }}>
          <Typography.Title
            level={2}
            style={{
              margin: 0,
              color: '#173B5B',
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 10,
              fontSize: 'clamp(20px, 4vw, 26px)',
            }}
          >
            <CalendarSync size={24} style={{ flexShrink: 0 }} />
            <span>Kết chuyển năm học mới</span>
          </Typography.Title>
          <Typography.Text type="secondary">
            Quy trình khép kín 4 bước dành cho Ban Giám hiệu và Giáo vụ: kiểm tra khóa sổ điểm &amp; học bạ cuối năm, chạy thử xem trước sĩ số từng lớp mới, xác nhận 2 lớp mở năm học mới và hoàn tác an toàn trong ngày.
          </Typography.Text>
        </div>

        <Tag color="blue" style={{ fontSize: 13, padding: '4px 10px', margin: 0 }}>
          Thẩm quyền: {access.operatorRoleLabel}
        </Tag>
      </div>

      {yearsQuery.error !== null && yearsQuery.error !== undefined && (
        <UnifiedErrorAlert
          title="Không thể tải danh mục năm học"
          error={yearsQuery.error}
          onRetry={() => void yearsQuery.refetch()}
        />
      )}

      {/* Thanh tiến trình 4 bước */}
      <Card
        size="small"
        style={{
          borderRadius: 10,
          border: '1px solid #D9E1EA',
          background: 'linear-gradient(135deg, #F8FAFC 0%, #EFF6FF 100%)',
          width: '100%',
          maxWidth: '100%',
        }}
      >
        <Steps
          size="small"
          responsive
          current={activeStepIndex}
          items={[
            {
              title: 'Kiểm tra điều kiện',
              description: 'Sổ điểm, tổng kết, học bạ',
            },
            {
              title: 'Chạy thử xem trước',
              description: 'Sĩ số lớp mới & tốt nghiệp',
            },
            {
              title: 'Xác nhận 2 lớp',
              description: 'Đóng năm cũ, mở năm mới',
            },
            {
              title: 'Nhật ký & Hoàn tác',
              description: 'Lưu vết & hoàn tác trong ngày',
            },
          ]}
        />
      </Card>

      {/* Bước 1: Kiểm tra điều kiện tiên quyết */}
      <RolloverPrecheckPanel
        sourceYearName={activeSourceYear?.name ?? ''}
        preview={latestPreviewForStep1}
        isLoading={
          (precheckQuery.isLoading || yearsQuery.isLoading) && !latestPreviewForStep1
        }
        isFetching={precheckQuery.isFetching || dryRunMutation.isPending}
        error={!latestPreviewForStep1 ? precheckQuery.error : null}
        onRefresh={() => {
          setDryRunPreview(null);
          void precheckQuery.refetch();
        }}
      />

      {/* Bước 2: Chạy thử xem trước */}
      <RolloverDryRunPreviewPanel
        academicYears={academicYears}
        sourceYearId={effectiveSourceYearId}
        targetYearName={effectiveTargetYearName}
        startDate={effectiveStartDate}
        endDate={effectiveEndDate}
        terms={effectiveTerms}
        onChangeSourceYear={handleSourceYearChange}
        onChangeTargetYearName={setCustomTargetYearName}
        onChangeStartDate={handleStartDateChange}
        onChangeEndDate={handleEndDateChange}
        onChangeTermField={handleTermFieldChange}
        onRunDryRun={() => {
          if (!effectiveSourceYearId || dryRunMutation.isPending) return;
          dryRunMutation.mutate();
        }}
        isRunningDryRun={dryRunMutation.isPending}
        dryRunError={dryRunMutation.error}
        preview={dryRunPreview}
        isPreviewStale={isPreviewStale}
        canConfirmRollover={access.canConfirmRollover}
        onOpenConfirmModal={() => {
          confirmMutation.reset();
          setConfirmModalOpen(true);
        }}
      />

      {/* Bước 3: Hộp thoại Xác nhận kết chuyển chính thức 2 lớp */}
      <RolloverConfirmModal
        open={confirmModalOpen}
        sourceYearName={activeSourceYear?.name ?? 'Năm học nguồn'}
        targetYearName={effectiveTargetYearName.trim()}
        startDate={effectiveStartDate}
        endDate={effectiveEndDate}
        terms={effectiveTerms}
        preview={dryRunPreview}
        operatorRoleLabel={access.operatorRoleLabel}
        isSubmitting={confirmMutation.isPending}
        submitError={confirmMutation.error}
        onCancel={() => setConfirmModalOpen(false)}
        onConfirm={() => {
          if (confirmMutation.isPending || !access.canConfirmRollover) return;
          confirmMutation.mutate();
        }}
      />

      {/* Bước 4: Nhật ký lịch sử & Hoàn tác trong ngày */}
      <RolloverHistoryAndRollbackPanel
        history={historyQuery.data ?? []}
        academicYears={academicYears}
        isLoading={historyQuery.isLoading}
        error={historyQuery.error}
        canRollback={access.canRollbackSameDay}
        isRollingBack={undoMutation.isPending}
        rollbackError={undoMutation.error}
        selectedDetail={selectedRunDetail}
        isLoadingDetail={detailMutation.isPending}
        detailError={detailMutation.error}
        onRetryLoad={() => void historyQuery.refetch()}
        onViewDetail={(runId) => {
          setSelectedRunDetail(null);
          detailMutation.reset();
          detailMutation.mutate(runId);
        }}
        onCloseDetail={() => {
          setSelectedRunDetail(null);
          detailMutation.reset();
        }}
        onConfirmRollback={(runId, reason, onSuccessClose) => {
          if (undoMutation.isPending || !access.canRollbackSameDay) return;
          undoMutation.mutate({ runId, reason, onSuccessClose });
        }}
      />
    </Space>
  );
};
