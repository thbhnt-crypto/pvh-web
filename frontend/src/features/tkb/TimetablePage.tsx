import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Dropdown,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography,
  message,
} from 'antd';
import {
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  DoorOpen,
  Download,
  FileDown,
  GraduationCap,
  Lock,
  Maximize2,
  Minimize2,
  Send,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import { useAuth } from '@/context/useAuth';
import { academicApi } from '@/api/academic';
import {
  exportPublishedTimetableExcel,
  exportTimetableVersionExcel,
  type TimetableExportMode,
} from '@/features/diem/excelTransfer';
import { timetableApi } from './api';
import { TimetableWeeklyGrid } from './TimetableWeeklyGrid';
import { TimetableConfigPanel } from './TimetableConfigPanel';
import {
  formatTimetableDateTime,
  getSubjectLabel,
  getTimetableStatusColor,
  getTimetableStatusLabel,
} from './labels';
import type { MoveTimetableEntryPayload, TimetableEntryItem } from './types';

function formatTermDisplayLabel(termName: string, yearName?: string): string {
  const trimmed = termName.trim();
  const yearFromText = /(\d{4})\s*[-–]\s*(\d{4})/.exec(trimmed) ?? /(\d{4})\s*[-–]\s*(\d{4})/.exec(yearName ?? '');
  const formattedYear = yearFromText ? `${yearFromText[1]} – ${yearFromText[2]}` : (yearName?.trim() || '');

  const hkMatch = /^(?:HK|Học\s*kỳ)\s*(1|2|I|II)\b/i.exec(trimmed);
  if (hkMatch) {
    const rawNo = hkMatch[1].toUpperCase();
    const roman = rawNo === '1' || rawNo === 'I' ? 'I' : 'II';
    return formattedYear ? `Học kỳ ${roman}, ${formattedYear}` : `Học kỳ ${roman}`;
  }
  return trimmed;
}

export const TimetablePage: React.FC = () => {
  const { user, hasAnyRole, hasRole } = useAuth();
  const queryClient = useQueryClient();

  const isManagerOrLeadership = hasAnyRole([
    'giao_vu',
    'principal',
    'hieu_truong',
    'pho_hieu_truong',
  ]);
  const isGiaoVu = hasRole('giao_vu');
  const isPersonalViewer = hasAnyRole([
    'student',
    'guardian',
    'teacher',
    'gv_bomon',
    'gv_chunhiem',
    'to_truong',
    'to_pho',
  ]);
  const isGuardian = hasRole('guardian');

  const [activeMainTab, setActiveMainTab] = useState<string>(
    isManagerOrLeadership ? 'manage' : 'mine'
  );

  // Năm học & Học kỳ
  const yearsQuery = useQuery({
    queryKey: ['academic', 'years'],
    queryFn: academicApi.years,
    retry: false,
  });
  const currentYear = yearsQuery.data?.find((y) => y.isCurrent) ?? yearsQuery.data?.[0];
  const currentYearId = currentYear?.id;

  const termsQuery = useQuery({
    queryKey: ['academic', 'terms', currentYearId],
    queryFn: () => academicApi.terms(currentYearId!),
    enabled: !!currentYearId,
    retry: false,
  });

  const termOptions = (termsQuery.data ?? []).map((t) => ({
    value: t.id,
    label: formatTermDisplayLabel(t.name, currentYear?.name),
  }));

  const [selectedTermId, setSelectedTermId] = useState<number | undefined>(undefined);
  const termId =
    selectedTermId ??
    termsQuery.data?.find((t) => t.isCurrent)?.id ??
    termsQuery.data?.[0]?.id;

  // Chọn con cho Phụ huynh
  const guardianLinksQuery = useQuery({
    queryKey: ['academic', 'my-guardian-links', user?.id],
    queryFn: () => academicApi.links(true),
    enabled: isGuardian,
    retry: false,
  });
  const verifiedChildren = (guardianLinksQuery.data ?? []).filter((l) => l.status === 'VERIFIED');
  const [selectedStudentId, setSelectedStudentId] = useState<number | undefined>(undefined);
  const effectiveStudentId = selectedStudentId ?? verifiedChildren[0]?.studentId;

  // 1. Dữ liệu TKB của tôi
  const myTimetableQuery = useQuery({
    queryKey: ['timetable', 'me', user?.id, termId, effectiveStudentId],
    queryFn: () =>
      timetableApi.getMyTimetable(
        { termId, studentId: isGuardian ? effectiveStudentId : undefined },
        user
      ),
    enabled:
      isPersonalViewer &&
      !!termId &&
      (!isGuardian || (guardianLinksQuery.isSuccess && !!effectiveStudentId)),
    retry: false,
  });

  // 2. Dữ liệu Cấu hình & Danh sách phiên bản (cho Giáo vụ / BGH)
  const configQuery = useQuery({
    queryKey: ['timetable', 'config', termId, user?.id],
    queryFn: () => timetableApi.getConfig(termId!, user),
    enabled: isManagerOrLeadership && !!termId,
    retry: false,
  });

  const versionsQuery = useQuery({
    queryKey: ['timetable', 'versions', termId, user?.id],
    queryFn: () => timetableApi.listVersions(termId!, user),
    enabled: isManagerOrLeadership && !!termId,
    retry: false,
  });

  const versions = versionsQuery.data?.data ?? [];
  const [selectedVersionId, setSelectedVersionId] = useState<number | undefined>(undefined);
  const defaultVersionId =
    versions.find((v) => v.status === 'PUBLISHED')?.id ?? versions[0]?.id;
  const activeVersionId =
    selectedVersionId != null && versions.some((v) => v.id === selectedVersionId)
      ? selectedVersionId
      : defaultVersionId;

  const [filterMode, setFilterMode] = useState<'CLASS' | 'TEACHER' | 'ROOM'>('CLASS');
  const [filterClassId, setFilterClassId] = useState<number | undefined>(undefined);
  const [filterTeacherId, setFilterTeacherId] = useState<number | undefined>(undefined);
  const [filterRoomId, setFilterRoomId] = useState<number | undefined>(undefined);

  useEffect(() => {
    const cfg = configQuery.data?.data;
    if (!cfg) return;
    if (!filterClassId && cfg.classes.length > 0) {
      setFilterClassId(cfg.classes[0].id);
    }
    if (!filterTeacherId && cfg.teachers.length > 0) {
      setFilterTeacherId(cfg.teachers[0].id);
    }
    if (!filterRoomId && cfg.rooms.length > 0) {
      setFilterRoomId(cfg.rooms[0].id);
    }
  }, [configQuery.data, filterClassId, filterRoomId, filterTeacherId]);

  const versionDetailQuery = useQuery({
    queryKey: [
      'timetable',
      'version-detail',
      activeVersionId,
      filterMode,
      filterClassId,
      filterTeacherId,
      filterRoomId,
      user?.id,
    ],
    queryFn: () =>
      timetableApi.getVersionDetail(
        activeVersionId!,
        {
          classId: filterMode === 'CLASS' ? filterClassId : undefined,
          teacherId: filterMode === 'TEACHER' ? filterTeacherId : undefined,
          roomId: filterMode === 'ROOM' ? filterRoomId : undefined,
        },
        user
      ),
    enabled: isManagerOrLeadership && !!activeVersionId,
  });

  const [actionError, setActionError] = useState<string | null>(null);
  const [generateOpen, setGenerateOpen] = useState(false);
  const [gridExpanded, setGridExpanded] = useState(false);
  const [exportMode, setExportMode] = useState<TimetableExportMode>('CLASS');
  const [exportingTkb, setExportingTkb] = useState(false);
  const canExportPublishedTkb =
    isManagerOrLeadership ||
    hasAnyRole(['teacher', 'gv_bomon', 'gv_chunhiem', 'to_truong', 'to_pho']);
  const [generateForm] = Form.useForm<{
    name: string;
    seed: number;
    keepLockedFromCurrent: boolean;
  }>();

  const generateMutation = useMutation({
    mutationFn: (values: { name: string; seed: number; keepLockedFromCurrent: boolean }) =>
      timetableApi.generate(
        {
          termId: termId!,
          name: values.name.trim(),
          seed: values.seed,
          baseVersionId: values.keepLockedFromCurrent && activeVersionId ? activeVersionId : undefined,
        },
        user
      ),
    onSuccess: (res) => {
      setActionError(null);
      setGenerateOpen(false);
      setSelectedVersionId(res.data.versionId);
      void queryClient.invalidateQueries({ queryKey: ['timetable'] });
      void message.success(`Đã xếp tự động phiên bản "${res.data.version.name}"`);
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Xếp TKB tự động thất bại.');
    },
  });

  const moveEntryMutation = useMutation({
    mutationFn: ({ entry, payload }: { entry: TimetableEntryItem; payload: MoveTimetableEntryPayload }) =>
      timetableApi.moveEntry(activeVersionId!, entry.id, payload, user),
    onSuccess: (res) => {
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['timetable', 'version-detail', activeVersionId] });
      void queryClient.invalidateQueries({ queryKey: ['timetable', 'versions', termId] });
      void message.success(
        res.data.entry.isLocked
          ? `Đã cập nhật và khóa tiết ${getSubjectLabel(res.data.entry.subjectName || res.data.entry.subjectId)}`
          : `Đã bỏ khóa tiết ${getSubjectLabel(res.data.entry.subjectName || res.data.entry.subjectId)}`
      );
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Không thể di chuyển tiết học do xung đột.');
    },
  });

  const workflowMutation = useMutation({
    mutationFn: async (kind: 'SUBMIT' | 'APPROVE' | 'PUBLISH') => {
      const currentVer = versionDetailQuery.data?.data.version;
      if (!currentVer) throw new Error('Chưa chọn phiên bản thời khóa biểu.');
      if (kind === 'SUBMIT') return timetableApi.submitVersion(currentVer.id, currentVer.version, user);
      if (kind === 'APPROVE') return timetableApi.approveVersion(currentVer.id, currentVer.version, user);
      return timetableApi.publishVersion(currentVer.id, currentVer.version, user);
    },
    onSuccess: (res) => {
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['timetable'] });
      void message.success(`Trạng thái phiên bản: ${getTimetableStatusLabel(res.data.status)}`);
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Thao tác chuyển trạng thái thất bại.');
    },
  });

  const deleteVersionMutation = useMutation({
    mutationFn: async (targetVersionId?: number) => {
      const idToDelete = targetVersionId ?? versionDetailQuery.data?.data.version?.id;
      if (!idToDelete) throw new Error('Chưa chọn phiên bản thời khóa biểu.');
      return timetableApi.deleteVersion(idToDelete, user);
    },
    onSuccess: (_res, targetVersionId) => {
      setActionError(null);
      if (!targetVersionId || targetVersionId === activeVersionId) {
        setSelectedVersionId(undefined);
      }
      void queryClient.invalidateQueries({ queryKey: ['timetable'] });
      void message.success('Đã xóa phiên bản Thời khóa biểu');
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Không thể xóa phiên bản Thời khóa biểu.');
    },
  });

  const detail = versionDetailQuery.data?.data;
  const currentVersion = detail?.version;
  const hardViolationCount = (detail?.violations ?? []).filter((v) => v.severity === 'HARD').length;
  const lockedEntryCount = (detail?.entries ?? []).filter((e) => e.isLocked || e.kind !== 'LESSON').length;
  const expectedClassPeriods = (() => {
    if (filterMode !== 'CLASS' || !filterClassId) return null;
    const reqs = (configQuery.data?.data.requirements ?? []).filter((r) => r.classId === filterClassId);
    const subjectTotal = reqs.reduce((sum, r) => sum + (r.periodsPerWeek || 0), 0);
    return subjectTotal > 0 ? subjectTotal + 2 : null;
  })();

  const handleExportVersion = async (mode: TimetableExportMode) => {
    if (!activeVersionId || exportingTkb) return;
    setExportMode(mode);
    setExportingTkb(true);
    setActionError(null);
    try {
      const { filename } = await exportTimetableVersionExcel(activeVersionId, mode);
      void message.success(`Đã xuất Thời khóa biểu: ${filename}`);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Không thể xuất Thời khóa biểu ra Excel.'
      );
    } finally {
      setExportingTkb(false);
    }
  };

  const statusPillStyle = (status: string | undefined): { bg: string; color: string; dot: string } => {
    switch (status) {
      case 'PUBLISHED':
        return { bg: '#ECFDF5', color: '#047857', dot: '#10B981' };
      case 'APPROVED':
        return { bg: '#ECFEFF', color: '#0E7490', dot: '#06B6D4' };
      case 'SUBMITTED':
        return { bg: '#EFF6FF', color: '#1D4ED8', dot: '#3B82F6' };
      case 'ARCHIVED':
        return { bg: '#F1F5F9', color: '#475569', dot: '#94A3B8' };
      default:
        return { bg: '#FEF3C7', color: '#B45309', dot: '#F59E0B' };
    }
  };

  return (
    <Space direction="vertical" size="large" style={{ width: '100%', minWidth: 0 }}>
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
            style={{ margin: 0, color: '#173B5B', display: 'flex', alignItems: 'center', gap: 10 }}
          >
            <CalendarRange size={24} />
            Thời khóa biểu nhà trường
          </Typography.Title>
          <Typography.Text type="secondary">
            Xếp thời khóa biểu tự động theo CT 2018, kiểm tra xung đột tức thì, phê duyệt và tra cứu lịch học / giảng dạy.
          </Typography.Text>
        </div>

        <Space wrap>
          <Select
            aria-label="Chọn học kỳ thời khóa biểu"
            style={{ width: 245, height: 40 }}
            placeholder="Chọn học kỳ"
            value={termId}
            onChange={(val) => {
              setSelectedTermId(val);
              setSelectedVersionId(undefined);
            }}
            labelRender={(props) => (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  fontWeight: 500,
                  color: '#0F172A',
                }}
              >
                <CalendarDays size={16} color="#64748B" style={{ flexShrink: 0 }} />
                <span>{props.label}</span>
              </span>
            )}
            options={termOptions}
          />
        </Space>
      </div>

      {(yearsQuery.error || termsQuery.error || configQuery.error || versionsQuery.error || versionDetailQuery.error) && (
        <Alert
          type="error"
          showIcon
          message="Không thể tải dữ liệu Thời khóa biểu từ máy chủ"
          description={
            ((yearsQuery.error ??
              termsQuery.error ??
              configQuery.error ??
              versionsQuery.error ??
              versionDetailQuery.error) as Error)?.message ?? 'Vui lòng kiểm tra kết nối và thử lại.'
          }
          action={
            <Space size={6}>
              <Button size="small" onClick={() => window.history.back()}>
                Quay lại
              </Button>
              <Button
                size="small"
                type="primary"
                onClick={() => {
                  void yearsQuery.refetch();
                  void termsQuery.refetch();
                  void configQuery.refetch();
                  void versionsQuery.refetch();
                  void versionDetailQuery.refetch();
                }}
              >
                Thử lại
              </Button>
            </Space>
          }
        />
      )}

      {actionError && (
        <Alert
          type="error"
          showIcon
          closable
          onClose={() => setActionError(null)}
          message="Thông báo kiểm tra xung đột / thao tác Thời khóa biểu"
          description={actionError}
        />
      )}

      <Tabs
        activeKey={!isPersonalViewer && activeMainTab === 'mine' && isManagerOrLeadership ? 'manage' : activeMainTab}
        onChange={setActiveMainTab}
        items={[
          ...(isManagerOrLeadership
            ? [
                {
                  key: 'manage',
                  label: 'Xếp lịch, Chỉnh tay & Phê duyệt',
                  children: (
                    <div
                      style={
                        gridExpanded
                          ? {
                              position: 'fixed',
                              inset: 0,
                              zIndex: 1050,
                              background: '#F8FAFC',
                              padding: '20px 24px',
                              overflowY: 'auto',
                            }
                          : undefined
                      }
                    >
                      {/* Tiêu đề, tóm tắt trạng thái & thanh hành động chính */}
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'flex-start',
                          flexWrap: 'wrap',
                          gap: 14,
                          marginBottom: 16,
                        }}
                      >
                        <div>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              flexWrap: 'wrap',
                              gap: 10,
                            }}
                          >
                            <Typography.Title
                              level={3}
                              style={{ margin: 0, fontWeight: 700, color: '#0F172A', lineHeight: 1.25 }}
                            >
                              Thời khóa biểu
                            </Typography.Title>
                            {currentVersion && (() => {
                              const pill = statusPillStyle(currentVersion.status);
                              return (
                                <span
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 6,
                                    padding: '3px 10px',
                                    borderRadius: 999,
                                    background: pill.bg,
                                    color: pill.color,
                                    fontSize: 12.5,
                                    fontWeight: 600,
                                  }}
                                >
                                  <span
                                    style={{
                                      width: 7,
                                      height: 7,
                                      borderRadius: '50%',
                                      background: pill.dot,
                                    }}
                                  />
                                  {getTimetableStatusLabel(currentVersion.status)}
                                </span>
                              );
                            })()}
                          </div>

                          {detail && (
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                flexWrap: 'wrap',
                                gap: 10,
                                marginTop: 8,
                                color: '#475569',
                                fontSize: 13.5,
                              }}
                            >
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                <CheckCircle2 size={15} color="#10B981" />
                                <strong style={{ color: '#0F172A' }}>
                                  {expectedClassPeriods
                                    ? `${detail.entries.length}/${expectedClassPeriods}`
                                    : detail.entries.length}
                                </strong>
                                <span>tiết đã xếp</span>
                              </span>
                              <span style={{ color: '#CBD5E1' }}>|</span>
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                <Lock size={14} color="#64748B" />
                                <strong style={{ color: '#0F172A' }}>{lockedEntryCount}</strong>
                                <span>tiết đã khóa</span>
                              </span>
                              <span style={{ color: '#CBD5E1' }}>|</span>
                              {hardViolationCount === 0 ? (
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                  <CheckCircle2 size={15} color="#64748B" />
                                  <span>Không có cảnh báo trùng lịch</span>
                                </span>
                              ) : (
                                <span
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 5,
                                    color: '#DC2626',
                                    fontWeight: 600,
                                  }}
                                >
                                  <span>{hardViolationCount} xung đột trùng lịch cần xử lý</span>
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        <Space wrap size={10}>
                          {activeVersionId && (
                            <Dropdown
                              trigger={['click']}
                              menu={{
                                items: [
                                  {
                                    key: 'CLASS',
                                    label: 'Xuất Excel theo từng lớp',
                                    onClick: () => void handleExportVersion('CLASS'),
                                  },
                                  {
                                    key: 'TEACHER',
                                    label: 'Xuất Excel theo giáo viên',
                                    onClick: () => void handleExportVersion('TEACHER'),
                                  },
                                  {
                                    key: 'SCHOOL',
                                    label: 'Xuất Excel tổng hợp toàn trường',
                                    onClick: () => void handleExportVersion('SCHOOL'),
                                  },
                                ],
                              }}
                            >
                              <Button
                                loading={exportingTkb}
                                style={{
                                  borderRadius: 10,
                                  height: 40,
                                  paddingInline: 14,
                                  fontWeight: 500,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 7,
                                }}
                              >
                                <Download size={15} />
                                <span>Xuất lịch</span>
                                <ChevronDown size={14} />
                              </Button>
                            </Dropdown>
                          )}

                          {currentVersion?.permissions.canSubmit && (
                            <Popconfirm
                              title="Gửi phiên bản TKB này lên Ban Giám hiệu phê duyệt?"
                              onConfirm={() => workflowMutation.mutate('SUBMIT')}
                            >
                              <Button
                                type="primary"
                                icon={<Send size={15} />}
                                loading={workflowMutation.isPending}
                                style={{
                                  borderRadius: 10,
                                  height: 40,
                                  paddingInline: 18,
                                  fontWeight: 600,
                                }}
                              >
                                Gửi duyệt
                              </Button>
                            </Popconfirm>
                          )}

                          {currentVersion?.permissions.canApprove && (
                            <Popconfirm
                              title="Phê duyệt phiên bản Thời khóa biểu này?"
                              onConfirm={() => workflowMutation.mutate('APPROVE')}
                            >
                              <Button
                                type="primary"
                                icon={<CheckCircle2 size={15} />}
                                loading={workflowMutation.isPending}
                                style={{
                                  borderRadius: 10,
                                  height: 40,
                                  paddingInline: 18,
                                  fontWeight: 600,
                                }}
                              >
                                Phê duyệt TKB
                              </Button>
                            </Popconfirm>
                          )}

                          {currentVersion?.permissions.canPublish && (
                            <Popconfirm
                              title="Công bố áp dụng phiên bản TKB này cho toàn trường? Bản công bố trước sẽ chuyển sang lưu trữ."
                              onConfirm={() => workflowMutation.mutate('PUBLISH')}
                            >
                              <Button
                                type="primary"
                                icon={<Send size={15} />}
                                loading={workflowMutation.isPending}
                                style={{
                                  borderRadius: 10,
                                  height: 40,
                                  paddingInline: 18,
                                  fontWeight: 600,
                                }}
                              >
                                Công bố lịch
                              </Button>
                            </Popconfirm>
                          )}

                          {currentVersion?.permissions.canDelete && (
                            <Popconfirm
                              title={`Xóa ${currentVersion.status === 'DRAFT' ? 'bản nháp' : 'phiên bản'} "${currentVersion.name}"?`}
                              description="Hành động này sẽ xóa vĩnh viễn phiên bản TKB này và không thể hoàn tác."
                              okText="Xóa"
                              cancelText="Hủy"
                              okButtonProps={{ danger: true }}
                              onConfirm={() => deleteVersionMutation.mutate(undefined)}
                            >
                              <Tooltip
                                title={
                                  currentVersion.status === 'DRAFT'
                                    ? 'Xóa bản nháp đang mở'
                                    : 'Xóa phiên bản đang mở'
                                }
                              >
                                <Button
                                  danger
                                  aria-label={
                                    currentVersion.status === 'DRAFT'
                                      ? 'Xóa bản nháp'
                                      : 'Xóa phiên bản'
                                  }
                                  icon={<Trash2 size={15} />}
                                  loading={deleteVersionMutation.isPending}
                                  style={{
                                    borderRadius: 10,
                                    height: 40,
                                    width: 40,
                                  }}
                                />
                              </Tooltip>
                            </Popconfirm>
                          )}
                        </Space>
                      </div>

                      {/* Thẻ lưới Thời khóa biểu tuần */}
                      <Card
                        style={{
                          borderRadius: 12,
                          border: '1px solid #E2E8F0',
                          overflow: 'hidden',
                        }}
                        styles={{ body: { padding: 0 } }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: 12,
                            padding: '14px 18px',
                            borderBottom: '1px solid #E2E8F0',
                            background: '#FFFFFF',
                          }}
                        >
                          <Space wrap size={12}>
                            <div
                              role="tablist"
                              aria-label="Chế độ xem lưới thời khóa biểu"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 2,
                                padding: 4,
                                borderRadius: 10,
                                background: '#F1F5F9',
                              }}
                            >
                              {(
                                [
                                  {
                                    value: 'CLASS' as const,
                                    label: 'Theo lớp',
                                    icon: <GraduationCap size={15} />,
                                  },
                                  {
                                    value: 'TEACHER' as const,
                                    label: 'Giáo viên',
                                    icon: <User size={15} />,
                                  },
                                  {
                                    value: 'ROOM' as const,
                                    label: 'Phòng học',
                                    icon: <DoorOpen size={15} />,
                                  },
                                ] as const
                              ).map((tab) => {
                                const active = filterMode === tab.value;
                                return (
                                  <button
                                    key={tab.value}
                                    type="button"
                                    role="tab"
                                    aria-selected={active}
                                    onClick={() => setFilterMode(tab.value)}
                                    style={{
                                      border: 'none',
                                      borderRadius: 8,
                                      padding: '6px 12px',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: 6,
                                      fontSize: 13.5,
                                      fontWeight: active ? 600 : 500,
                                      color: active ? '#2563EB' : '#475569',
                                      background: active ? '#FFFFFF' : 'transparent',
                                      boxShadow: active
                                        ? '0 1px 2px rgba(15, 23, 42, 0.08)'
                                        : 'none',
                                      cursor: 'pointer',
                                      transition: 'all 0.15s ease',
                                    }}
                                  >
                                    {tab.icon}
                                    <span>{tab.label}</span>
                                  </button>
                                );
                              })}
                            </div>

                            {filterMode === 'CLASS' && (
                              <Select
                                aria-label="Chọn lớp xem thời khóa biểu"
                                style={{ width: 145, height: 38 }}
                                value={filterClassId}
                                onChange={setFilterClassId}
                                options={(configQuery.data?.data.classes ?? []).map((c) => ({
                                  value: c.id,
                                  label: `Lớp ${c.name}`,
                                }))}
                              />
                            )}
                            {filterMode === 'TEACHER' && (
                              <Select
                                aria-label="Chọn giáo viên xem thời khóa biểu"
                                style={{ width: 220, height: 38 }}
                                showSearch
                                optionFilterProp="label"
                                value={filterTeacherId}
                                onChange={setFilterTeacherId}
                                options={(configQuery.data?.data.teachers ?? []).map((t) => ({
                                  value: t.id,
                                  label: t.name,
                                }))}
                              />
                            )}
                            {filterMode === 'ROOM' && (
                              <Select
                                aria-label="Chọn phòng xem thời khóa biểu"
                                style={{ width: 195, height: 38 }}
                                value={filterRoomId}
                                onChange={setFilterRoomId}
                                options={(configQuery.data?.data.rooms ?? []).map((r) => ({
                                  value: r.id,
                                  label: `${r.code} — ${r.name}`,
                                }))}
                              />
                            )}
                          </Space>

                          <Space size={8}>
                            {(isGiaoVu || currentVersion?.permissions.canEdit) && (
                              <Button
                                icon={<Sparkles size={15} />}
                                onClick={() => {
                                  generateForm.setFieldsValue({
                                    name: `TKB tự động #${versions.length + 1}`,
                                    seed: 202611 + versions.length,
                                    keepLockedFromCurrent: !!activeVersionId,
                                  });
                                  setGenerateOpen(true);
                                }}
                                style={{
                                  borderRadius: 10,
                                  height: 38,
                                  paddingInline: 14,
                                  background: '#EFF6FF',
                                  borderColor: '#BFDBFE',
                                  color: '#2563EB',
                                  fontWeight: 600,
                                }}
                              >
                                Xếp tự động
                              </Button>
                            )}

                            <Tooltip
                              title={gridExpanded ? 'Thu gọn lưới thời khóa biểu' : 'Phóng to toàn màn hình'}
                            >
                              <Button
                                type="text"
                                aria-label={
                                  gridExpanded ? 'Thu gọn lưới thời khóa biểu' : 'Phóng to toàn màn hình'
                                }
                                icon={gridExpanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                                onClick={() => setGridExpanded((prev) => !prev)}
                                style={{
                                  height: 38,
                                  width: 38,
                                  borderRadius: 8,
                                  color: '#475569',
                                }}
                              />
                            </Tooltip>
                          </Space>
                        </div>

                        <TimetableWeeklyGrid
                          periods={detail?.periods ?? []}
                          entries={detail?.entries ?? []}
                          rooms={configQuery.data?.data.rooms ?? []}
                          viewMode={filterMode}
                          classSession={
                            filterMode === 'CLASS'
                              ? configQuery.data?.data.classes.find((c) => c.id === filterClassId)?.session
                              : undefined
                          }
                          editable={!!currentVersion?.permissions.canEdit}
                          currentVersionNumber={currentVersion?.version ?? 1}
                          loading={moveEntryMutation.isPending}
                          onMoveEntry={async (entry, payload) => {
                            await moveEntryMutation.mutateAsync({ entry, payload });
                          }}
                        />
                      </Card>
                    </div>
                  ),
                },
                {
                  key: 'config',
                  label: 'Cấu hình đầu vào & Ràng buộc',
                  children: configQuery.data?.data ? (
                    <TimetableConfigPanel
                      config={configQuery.data.data}
                      canManage={isGiaoVu || hasAnyRole(['principal', 'hieu_truong'])}
                    />
                  ) : (
                    <Alert type="info" message="Đang tải cấu hình đầu vào thời khóa biểu..." />
                  ),
                },
                {
                  key: 'history',
                  label: 'Lịch sử phiên bản Thời khóa biểu',
                  children: (
                    <Card
                      title="Lịch sử phiên bản Thời khóa biểu"
                      size="small"
                      style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}
                    >
                      <Table
                        rowKey="id"
                        pagination={false}
                        scroll={{ x: 720 }}
                        dataSource={versions}
                        columns={[
                          { title: 'Tên phiên bản', dataIndex: 'name' },
                          {
                            title: 'Trạng thái',
                            dataIndex: 'status',
                            render: (st: string) => (
                              <Tag color={getTimetableStatusColor(st)}>{getTimetableStatusLabel(st)}</Tag>
                            ),
                          },
                          {
                            title: 'Thời điểm xếp',
                            dataIndex: 'generatedAt',
                            render: (v: string) => formatTimetableDateTime(v),
                          },
                          {
                            title: 'Thao tác',
                            key: 'select',
                            width: 170,
                            render: (_, r) => (
                              <Space size={6}>
                                <Button
                                  size="small"
                                  type={r.id === activeVersionId ? 'primary' : 'default'}
                                  onClick={() => {
                                    setSelectedVersionId(r.id);
                                    setActiveMainTab('manage');
                                  }}
                                >
                                  {r.id === activeVersionId ? 'Đang mở' : 'Xem'}
                                </Button>
                                {r.permissions?.canDelete && (
                                  <Popconfirm
                                    title={`Xóa ${r.status === 'DRAFT' ? 'bản nháp' : 'phiên bản'} "${r.name}"?`}
                                    description="Hành động này sẽ xóa vĩnh viễn phiên bản TKB này và không thể hoàn tác."
                                    okText="Xóa"
                                    cancelText="Hủy"
                                    okButtonProps={{ danger: true }}
                                    onConfirm={() => deleteVersionMutation.mutate(r.id)}
                                  >
                                    <Button
                                      size="small"
                                      danger
                                      icon={<Trash2 size={13} />}
                                      loading={deleteVersionMutation.isPending}
                                    >
                                      Xóa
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
          ...(isPersonalViewer
            ? [
                {
                  key: 'mine',
                  label: isGuardian ? 'Thời khóa biểu của con' : 'Thời khóa biểu của tôi',
                  children: (
                    <Card style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: 12,
                          marginBottom: 16,
                        }}
                      >
                        <Space wrap>
                          {isGuardian && verifiedChildren.length > 0 && (
                            <Select
                              aria-label="Chọn con xem thời khóa biểu"
                              style={{ width: 250 }}
                              value={effectiveStudentId}
                              onChange={setSelectedStudentId}
                              options={verifiedChildren.map((c) => ({
                                value: c.studentId,
                                label: `${c.studentCode ?? ''} — ${c.studentName ?? `HS #${c.studentId}`}`,
                              }))}
                            />
                          )}
                          {myTimetableQuery.data?.data.version ? (
                            <Tag color="success">
                              Phiên bản công bố: {myTimetableQuery.data.data.version.name}
                            </Tag>
                          ) : (
                            <Tag color="default">Chưa có phiên bản công bố trong học kỳ này</Tag>
                          )}
                        </Space>

                        {canExportPublishedTkb && myTimetableQuery.data?.data.version && termId && (
                          <Space wrap>
                            <Select<TimetableExportMode>
                              aria-label="Kiểu xuất Excel thời khóa biểu công bố"
                              style={{ width: 185 }}
                              value={exportMode}
                              onChange={setExportMode}
                              options={[
                                { value: 'TEACHER', label: 'Xuất theo giáo viên' },
                                { value: 'CLASS', label: 'Xuất theo lớp' },
                                { value: 'SCHOOL', label: 'Tổng hợp toàn trường' },
                              ]}
                            />
                            <Button
                              icon={<FileDown size={15} />}
                              loading={exportingTkb}
                              onClick={async () => {
                                if (!termId || exportingTkb) return;
                                setExportingTkb(true);
                                setActionError(null);
                                try {
                                  const { filename } = await exportPublishedTimetableExcel(
                                    termId,
                                    exportMode,
                                    !isManagerOrLeadership && exportMode === 'TEACHER'
                                      ? { teacherId: user?.id }
                                      : undefined
                                  );
                                  void message.success(`Đã xuất Thời khóa biểu công bố: ${filename}`);
                                } catch (err) {
                                  setActionError(
                                    err instanceof Error
                                      ? err.message
                                      : 'Không thể xuất Thời khóa biểu ra Excel.'
                                  );
                                } finally {
                                  setExportingTkb(false);
                                }
                              }}
                            >
                              Xuất Excel
                            </Button>
                          </Space>
                        )}
                      </div>

                      {isGuardian && guardianLinksQuery.isSuccess && verifiedChildren.length === 0 && (
                        <Alert
                          type="warning"
                          showIcon
                          style={{ marginBottom: 16 }}
                          message="Tài khoản phụ huynh chưa có học sinh được xác minh liên kết để xem Thời khóa biểu."
                        />
                      )}

                      {myTimetableQuery.error && (
                        <Alert
                          type="error"
                          showIcon
                          style={{ marginBottom: 16 }}
                          message={
                            myTimetableQuery.error instanceof Error
                              ? myTimetableQuery.error.message
                              : 'Không thể tải thời khóa biểu cá nhân.'
                          }
                          action={
                            <Button size="small" onClick={() => void myTimetableQuery.refetch()}>
                              Thử lại
                            </Button>
                          }
                        />
                      )}

                      <TimetableWeeklyGrid
                        periods={myTimetableQuery.data?.data.periods ?? []}
                        entries={myTimetableQuery.data?.data.entries ?? []}
                        viewMode={hasAnyRole(['student', 'guardian']) ? 'CLASS' : 'TEACHER'}
                        editable={false}
                      />
                    </Card>
                  ),
                },
              ]
            : []),
        ]}
      />

      <Modal
        open={generateOpen}
        title="Xếp Thời khóa biểu tự động cho toàn trường (12 lớp)"
        onCancel={() => {
          if (!generateMutation.isPending) setGenerateOpen(false);
        }}
        onOk={() => generateForm.submit()}
        confirmLoading={generateMutation.isPending}
        okText="Chạy thuật toán xếp lịch"
        cancelText="Hủy"
        destroyOnHidden
      >
        <Form
          form={generateForm}
          layout="vertical"
          onFinish={(values) => {
            if (generateMutation.isPending) return;
            generateMutation.mutate(values);
          }}
        >
          <Form.Item
            name="name"
            label="Tên phiên bản thời khóa biểu"
            rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập tên phiên bản' }]}
          >
            <Input maxLength={120} placeholder="Ví dụ: TKB Học kỳ 1 — Điều chỉnh tuần 5" />
          </Form.Item>
          <Form.Item
            name="seed"
            label="Hạt giống thuật toán (Seed cố định để tái lập kết quả)"
            rules={[{ required: true, message: 'Nhập số nguyên seed' }]}
          >
            <InputNumber style={{ width: '100%' }} min={1} max={2147483647} precision={0} />
          </Form.Item>
          <Form.Item name="keepLockedFromCurrent" valuePropName="checked">
            <Checkbox disabled={!activeVersionId}>
              Giữ nguyên các tiết đã khóa chỉnh tay từ phiên bản đang mở
            </Checkbox>
          </Form.Item>
        </Form>
      </Modal>
    </Space>
  );
};
