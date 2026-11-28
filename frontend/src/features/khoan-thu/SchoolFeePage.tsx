import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Card,
  Col,
  Row,
  Select,
  Space,
  Statistic,
  Tabs,
  Tag,
  Typography,
  message,
} from 'antd';
import { Landmark } from 'lucide-react';
import { academicApi } from '@/api/academic';
import { useAuth } from '@/context/useAuth';
import { computeSchoolFeeAccess } from './access';
import { schoolFeeApi } from './api';
import { ClassDebtSummaryPanel } from './ClassDebtSummaryPanel';
import { FeeCatalogAndExemptionPanel } from './FeeCatalogAndExemptionPanel';
import { FeeReceiptPrintModal } from './FeeReceiptPrintModal';
import { GuardianFeeLookupPanel } from './GuardianFeeLookupPanel';
import {
  FEE_TERM_SCOPE_LABELS,
  formatVnd,
  SIMULATION_DISCLAIMER_BANNER_TEXT,
} from './labels';
import { RecordPaymentModal } from './RecordPaymentModal';
import { StudentInvoicesPanel } from './StudentInvoicesPanel';
import type {
  AssignStudentExemptionPayload,
  FeeInvoiceStatus,
  FeeReceiptDto,
  FeeTermScope,
  GenerateInvoicesPayload,
  RecordFeePaymentPayload,
  StudentFeeInvoiceDto,
  UpsertFeeCatalogItemPayload,
} from './types';

export const SchoolFeePage: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const access = useMemo(() => computeSchoolFeeAccess(user), [user]);

  const [selectedYearId, setSelectedYearId] = useState<number | undefined>();
  const [selectedTermScope, setSelectedTermScope] = useState<FeeTermScope | ''>('');
  const [selectedClassId, setSelectedClassId] = useState<number | undefined>();
  const [selectedStatus, setSelectedStatus] = useState<FeeInvoiceStatus | ''>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(20);
  const [activeTab, setActiveTab] = useState<string>('summary');

  const [paymentModalInvoice, setPaymentModalInvoice] = useState<StudentFeeInvoiceDto | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [previewReceipt, setPreviewReceipt] = useState<FeeReceiptDto | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const yearsQuery = useQuery({
    queryKey: ['academic', 'years', 'school-fees'],
    queryFn: academicApi.years,
    enabled: access.hasAnyAccess,
    retry: false,
  });

  const effectiveYearId =
    selectedYearId ??
    yearsQuery.data?.find((y) => y.isCurrent)?.id ??
    yearsQuery.data?.[0]?.id;

  const classesQuery = useQuery({
    queryKey: ['academic', 'classes', 'school-fees', effectiveYearId],
    queryFn: () => academicApi.classes({ academicYearId: effectiveYearId, size: 100 }),
    enabled:
      access.hasAnyAccess &&
      !access.isPersonalLookupOnly &&
      effectiveYearId !== undefined,
    retry: false,
  });

  const availableClasses = useMemo(() => {
    const all = classesQuery.data?.items ?? [];
    if (!access.isHomeroomTeacher) return all;
    return all.filter(
      (c) =>
        c.homeroomTeacherId === user?.id ||
        access.homeroomClassIds.includes(c.id)
    );
  }, [classesQuery.data?.items, access.isHomeroomTeacher, access.homeroomClassIds, user?.id]);

  const effectiveClassFilter = access.isHomeroomTeacher
    ? selectedClassId && availableClasses.some((c) => c.id === selectedClassId)
      ? selectedClassId
      : availableClasses[0]?.id ?? access.homeroomClassIds[0]
    : selectedClassId;

  const canQueryStaffData =
    access.hasAnyAccess &&
    !access.isPersonalLookupOnly &&
    (!access.isHomeroomTeacher || effectiveClassFilter !== undefined);

  const classSummariesQuery = useQuery({
    queryKey: [
      'school-fees',
      'class-summaries',
      effectiveYearId,
      access.isHomeroomTeacher ? effectiveClassFilter : undefined,
      access.isHomeroomTeacher,
    ],
    queryFn: () =>
      schoolFeeApi.listClassSummaries({
        academicYearId: effectiveYearId,
        classId: access.isHomeroomTeacher ? effectiveClassFilter : undefined,
        homeroomOnly: access.isHomeroomTeacher,
      }),
    enabled: canQueryStaffData,
    retry: false,
  });

  const invoicesQuery = useQuery({
    queryKey: [
      'school-fees',
      'invoices',
      effectiveYearId,
      selectedTermScope,
      effectiveClassFilter,
      selectedStatus,
      searchQuery,
      page,
      pageSize,
    ],
    queryFn: () =>
      schoolFeeApi.listInvoices({
        academicYearId: effectiveYearId,
        termScope: selectedTermScope,
        classId: effectiveClassFilter,
        status: selectedStatus,
        q: searchQuery,
        page,
        size: pageSize,
      }),
    enabled: canQueryStaffData,
    retry: false,
  });

  const canViewCatalogTab = access.isAccountant || access.isBgh;

  const catalogQuery = useQuery({
    queryKey: ['school-fees', 'catalog', effectiveYearId],
    queryFn: () => schoolFeeApi.listCatalog(effectiveYearId),
    enabled: canViewCatalogTab && effectiveYearId !== undefined,
    retry: false,
  });

  const studentExemptionsQuery = useQuery({
    queryKey: ['school-fees', 'student-exemptions', effectiveYearId, effectiveClassFilter],
    queryFn: () =>
      schoolFeeApi.listStudentExemptions({
        academicYearId: effectiveYearId,
        classId: effectiveClassFilter,
      }),
    enabled: canViewCatalogTab && effectiveYearId !== undefined,
    retry: false,
  });

  const studentsForExemptionQuery = useQuery({
    queryKey: ['academic', 'students', 'school-fees-options', effectiveYearId],
    queryFn: () => academicApi.students({ academicYearId: effectiveYearId, size: 200 }),
    enabled: access.canAssignExemption && effectiveYearId !== undefined,
    retry: false,
  });

  const invalidateAllFeeQueries = async () => {
    await queryClient.invalidateQueries({ queryKey: ['school-fees'] });
  };

  const recordPaymentMutation = useMutation({
    mutationFn: (payload: RecordFeePaymentPayload) =>
      schoolFeeApi.recordPayment(paymentModalInvoice!.id, payload),
    onSuccess: async (res) => {
      setPaymentError(null);
      setActionError(null);
      setPaymentModalInvoice(null);
      setPreviewReceipt(res.receipt);
      void message.success(
        `Đã ghi sổ khoản thu thành công — Biên lai ${res.receipt.receiptNo}`
      );
      await invalidateAllFeeQueries();
    },
    onError: (err) => {
      setPaymentError(
        err instanceof Error ? err.message : 'Không thể ghi nhận thanh toán sổ sách.'
      );
    },
  });

  const exportExcelMutation = useMutation({
    mutationFn: () =>
      schoolFeeApi.exportDebtSummaryExcel({
        academicYearId: effectiveYearId,
        classId: effectiveClassFilter,
      }),
    onSuccess: (res) => {
      setActionError(null);
      void message.success(`Đã xuất tệp Excel công nợ (${res.filename}).`);
    },
    onError: (err) => {
      setActionError(
        err instanceof Error ? err.message : 'Không thể xuất tệp Excel công nợ.'
      );
    },
  });

  const handleSaveCatalog = async (
    payload: UpsertFeeCatalogItemPayload,
    editingId?: number
  ) => {
    if (editingId) {
      await schoolFeeApi.updateCatalogItem(editingId, payload);
      void message.success('Đã cập nhật khoản thu trong danh mục.');
    } else {
      await schoolFeeApi.createCatalogItem(payload);
      void message.success('Đã thêm khoản thu mới vào danh mục năm học.');
    }
    await invalidateAllFeeQueries();
  };

  const handleAssignExemption = async (payload: AssignStudentExemptionPayload) => {
    await schoolFeeApi.assignStudentExemption(payload);
    void message.success('Đã cập nhật hồ sơ miễn/giảm cho học sinh.');
    await invalidateAllFeeQueries();
  };

  const handleGenerateInvoices = async (payload: GenerateInvoicesPayload) => {
    const res = await schoolFeeApi.generateInvoices(payload);
    void message.success(
      `Đã phát hành phiếu báo thu (${res.createdCount} phiếu mới, cập nhật ${res.updatedCount} phiếu).`
    );
    await invalidateAllFeeQueries();
  };

  const summaries = useMemo(
    () => classSummariesQuery.data ?? [],
    [classSummariesQuery.data]
  );
  const overviewTotals = useMemo(() => {
    const totalStudents = summaries.reduce((s, r) => s + r.totalStudents, 0);
    const completedStudents = summaries.reduce(
      (s, r) => s + r.paidCount + r.exemptCount,
      0
    );
    const totalNetPayable = summaries.reduce((s, r) => s + r.totalNetPayable, 0);
    const totalCollected = summaries.reduce((s, r) => s + r.totalCollected, 0);
    const totalOutstanding = summaries.reduce((s, r) => s + r.totalOutstanding, 0);
    const completionRate =
      totalStudents > 0 ? Math.round((completedStudents * 1000) / totalStudents) / 10 : 0;
    return {
      totalStudents,
      completedStudents,
      totalNetPayable,
      totalCollected,
      totalOutstanding,
      completionRate,
    };
  }, [summaries]);

  const classOptions = availableClasses.map((c) => ({
    value: c.id,
    label: `Lớp ${c.name}`,
  }));

  const studentOptions = (studentsForExemptionQuery.data?.items ?? []).map((s) => ({
    value: s.id,
    label: `${s.studentCode} — ${s.fullName} (${s.className ?? 'THPT'})`,
  }));

  const firstQueryError =
    classSummariesQuery.error || invoicesQuery.error || catalogQuery.error;

  return (
    <Space
      className="pvh-school-fee-page"
      direction="vertical"
      size="large"
      style={{ width: '100%', maxWidth: '100%', minWidth: 0, overflowX: 'hidden' }}
    >
      <style>{`
        .pvh-school-fee-page .ant-card-head-wrapper {
          flex-wrap: wrap;
          gap: 8px;
        }
        .pvh-school-fee-page .ant-card-head-title,
        .pvh-school-fee-page .ant-card-extra {
          white-space: normal;
          min-width: 0;
          max-width: 100%;
        }
        .pvh-school-fee-page .ant-tabs-nav {
          max-width: 100%;
        }
        .pvh-school-fee-page .ant-descriptions-view {
          overflow-x: auto;
        }
        .pvh-school-fee-page code {
          word-break: break-all;
        }
      `}</style>

      {/* Banner quy chế minh họa bắt buộc cố định trên đầu trang */}
      <Alert
        data-testid="school-fee-simulation-banner"
        type="warning"
        showIcon
        banner
        style={{
          borderRadius: 8,
          border: '1px solid #F59E0B',
          fontWeight: 600,
        }}
        message={SIMULATION_DISCLAIMER_BANNER_TEXT}
      />

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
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
            <Landmark size={24} />
            <span>Quản lý Khoản thu & Miễn giảm nội bộ</span>
            <Tag color="blue" style={{ fontSize: 12, fontWeight: 500 }}>
              {access.roleBadgeLabel}
            </Tag>
          </Typography.Title>
          <Typography.Text type="secondary">
            Danh mục khoản thu theo quy định TP.HCM (minh họa), xét miễn/giảm chính sách, phiếu báo thu học sinh, đối soát thu nộp và biên lai A5/A4.
          </Typography.Text>
        </div>

        {access.hasAnyAccess && (
          <Space wrap>
            {(yearsQuery.data ?? []).length > 0 && (
              <Select
                aria-label="Chọn năm học khoản thu"
                style={{ width: 175, maxWidth: '100%' }}
                value={effectiveYearId}
                onChange={(val) => {
                  setSelectedYearId(val);
                  setPage(1);
                }}
                options={(yearsQuery.data ?? []).map((y) => ({
                  value: y.id,
                  label: `Năm học ${y.name}`,
                }))}
              />
            )}
            {!access.isPersonalLookupOnly && (
              <Select
                aria-label="Chọn kỳ áp dụng"
                style={{ width: 165, maxWidth: '100%' }}
                value={selectedTermScope}
                onChange={(val) => {
                  setSelectedTermScope(val as FeeTermScope | '');
                  setPage(1);
                }}
                options={[
                  { value: '', label: 'Tất cả các kỳ' },
                  { value: 'HK1', label: FEE_TERM_SCOPE_LABELS.HK1 },
                  { value: 'HK2', label: FEE_TERM_SCOPE_LABELS.HK2 },
                  { value: 'FULL_YEAR', label: FEE_TERM_SCOPE_LABELS.FULL_YEAR },
                ]}
              />
            )}
            {access.isHomeroomTeacher && availableClasses.length > 1 && (
              <Select
                aria-label="Chọn lớp chủ nhiệm"
                style={{ width: 150, maxWidth: '100%' }}
                value={effectiveClassFilter}
                onChange={(val) => {
                  setSelectedClassId(val);
                  setPage(1);
                }}
                options={classOptions}
              />
            )}
          </Space>
        )}
      </div>

      {!access.hasAnyAccess && (
        <Alert
          type="info"
          showIcon
          message="Phạm vi truy cập phân hệ Khoản thu nhà trường"
          description="Phân hệ Khoản thu nội bộ chỉ dành cho Kế toán, Ban Giám hiệu, Giáo viên chủ nhiệm (xem lớp mình), Phụ huynh và Học sinh. Tài khoản hiện tại không thuộc phạm vi nghiệp vụ này."
        />
      )}

      {actionError && (
        <Alert
          type="error"
          showIcon
          closable
          onClose={() => setActionError(null)}
          message={actionError}
        />
      )}

      {firstQueryError && !access.isPersonalLookupOnly && (
        <Alert
          type="error"
          showIcon
          message="Không thể tải dữ liệu khoản thu từ máy chủ"
          description={
            firstQueryError instanceof Error
              ? firstQueryError.message
              : 'Lỗi truy vấn dữ liệu khoản thu.'
          }
        />
      )}

      {access.hasAnyAccess && access.isPersonalLookupOnly && (
        <GuardianFeeLookupPanel
          academicYearId={effectiveYearId}
          isGuardian={access.isGuardian}
          onOpenPrintReceipt={(rc) => setPreviewReceipt(rc)}
        />
      )}

      {access.hasAnyAccess && !access.isPersonalLookupOnly && (
        <>
          <Row gutter={[12, 12]}>
            <Col xs={24} sm={12} lg={6}>
              <Card size="small" style={{ borderRadius: 8, border: '1px solid #CBD5E1' }}>
                <Statistic
                  title="Thực thu sau miễn giảm"
                  value={formatVnd(overviewTotals.totalNetPayable)}
                  valueStyle={{ color: '#173B5B', fontSize: 20, fontWeight: 700 }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card size="small" style={{ borderRadius: 8, border: '1px solid #BBF7D0' }}>
                <Statistic
                  title="Đã ghi nhận thu"
                  value={formatVnd(overviewTotals.totalCollected)}
                  valueStyle={{ color: '#15803D', fontSize: 20, fontWeight: 700 }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card size="small" style={{ borderRadius: 8, border: '1px solid #FED7AA' }}>
                <Statistic
                  title="Còn nợ chưa nộp"
                  value={formatVnd(overviewTotals.totalOutstanding)}
                  valueStyle={{ color: '#C2410C', fontSize: 20, fontWeight: 700 }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
              <Card size="small" style={{ borderRadius: 8, border: '1px solid #CBD5E1' }}>
                <Statistic
                  title="Hoàn thành nghĩa vụ thu nộp"
                  value={`${overviewTotals.completedStudents}/${overviewTotals.totalStudents} HS (${overviewTotals.completionRate}%)`}
                  valueStyle={{ color: '#0F172A', fontSize: 18, fontWeight: 700 }}
                />
              </Card>
            </Col>
          </Row>

          <Tabs
            activeKey={activeTab}
            onChange={setActiveTab}
            items={[
              {
                key: 'summary',
                label: access.isHomeroomTeacher
                  ? 'Tình hình lớp chủ nhiệm'
                  : 'Công nợ theo lớp',
                children: (
                  <ClassDebtSummaryPanel
                    summaries={summaries}
                    loading={classSummariesQuery.isLoading}
                    access={access}
                    exportingExcel={exportExcelMutation.isPending}
                    onExportExcel={() => exportExcelMutation.mutate()}
                    onSelectClassForInvoices={(cId) => {
                      setSelectedClassId(cId);
                      setPage(1);
                      setActiveTab('invoices');
                    }}
                  />
                ),
              },
              {
                key: 'invoices',
                label: 'Phiếu báo thu học sinh',
                children: (
                  <StudentInvoicesPanel
                    academicYearId={effectiveYearId ?? 1}
                    invoices={invoicesQuery.data?.items ?? []}
                    totalElements={invoicesQuery.data?.meta.totalElements ?? 0}
                    page={page}
                    pageSize={pageSize}
                    loading={invoicesQuery.isLoading}
                    access={access}
                    classOptions={classOptions}
                    selectedClassId={effectiveClassFilter}
                    selectedStatus={selectedStatus}
                    searchQuery={searchQuery}
                    onChangeClass={(cId) => {
                      setSelectedClassId(cId);
                      setPage(1);
                    }}
                    onChangeStatus={(st) => {
                      setSelectedStatus(st);
                      setPage(1);
                    }}
                    onChangeSearch={(q) => {
                      setSearchQuery(q);
                      setPage(1);
                    }}
                    onChangePage={(nextP, nextSize) => {
                      setPage(nextP);
                      setPageSize(nextSize);
                    }}
                    onOpenRecordPayment={(inv) => {
                      setPaymentError(null);
                      setPaymentModalInvoice(inv);
                    }}
                    onOpenPrintReceipt={(rc) => setPreviewReceipt(rc)}
                    onGenerateInvoices={handleGenerateInvoices}
                  />
                ),
              },
              ...(canViewCatalogTab
                ? [
                    {
                      key: 'catalog',
                      label: 'Danh mục khoản thu & Miễn giảm',
                      children: (
                        <FeeCatalogAndExemptionPanel
                          academicYearId={effectiveYearId ?? 1}
                          catalogItems={catalogQuery.data ?? []}
                          policies={[]}
                          studentExemptions={studentExemptionsQuery.data ?? []}
                          studentOptions={studentOptions}
                          loading={catalogQuery.isLoading || studentExemptionsQuery.isLoading}
                          access={access}
                          onSaveCatalog={handleSaveCatalog}
                          onAssignExemption={handleAssignExemption}
                        />
                      ),
                    },
                  ]
                : []),
            ]}
          />
        </>
      )}

      <RecordPaymentModal
        open={!!paymentModalInvoice}
        invoice={paymentModalInvoice}
        submitting={recordPaymentMutation.isPending}
        errorMessage={paymentError}
        onCancel={() => setPaymentModalInvoice(null)}
        onSubmit={(payload) => recordPaymentMutation.mutate(payload)}
      />

      <FeeReceiptPrintModal
        open={!!previewReceipt}
        receipt={previewReceipt}
        onClose={() => setPreviewReceipt(null)}
      />
    </Space>
  );
};
