import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Segmented,
  Select,
  Space,
  Statistic,
  Table,
  Tabs,
  Tag,
  Typography,
  message,
} from 'antd';
import { CalendarRange, CheckCircle2, FileDown, Play, Send, ShieldAlert, Sparkles } from 'lucide-react';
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
  getConstraintLabel,
  getSubjectLabel,
  getTimetableStatusColor,
  getTimetableStatusLabel,
  getViolationSeverityColor,
  getViolationSeverityLabel,
} from './labels';
import type { MoveTimetableEntryPayload, TimetableEntryItem, TimetableViolationItem } from './types';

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
  const currentYearId =
    yearsQuery.data?.find((y) => y.isCurrent)?.id ?? yearsQuery.data?.[0]?.id;

  const termsQuery = useQuery({
    queryKey: ['academic', 'terms', currentYearId],
    queryFn: () => academicApi.terms(currentYearId!),
    enabled: !!currentYearId,
    retry: false,
  });

  const termOptions = (termsQuery.data ?? []).map((t) => ({
    value: t.id,
    label: t.name,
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
      (isPersonalViewer || activeMainTab === 'mine') &&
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
  const activeVersionId = selectedVersionId ?? versions[0]?.id;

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

  const detail = versionDetailQuery.data?.data;
  const currentVersion = detail?.version;
  const hardViolations = (detail?.violations ?? []).filter((v) => v.severity === 'HARD');
  const softViolations = (detail?.violations ?? []).filter((v) => v.severity === 'SOFT');

  const handleJumpFromViolation = (violation: TimetableViolationItem) => {
    const classId = Number(violation.details?.classId);
    const teacherId = Number(violation.details?.teacherId);
    if (Number.isFinite(classId) && classId > 0) {
      setFilterMode('CLASS');
      setFilterClassId(classId);
    } else if (Number.isFinite(teacherId) && teacherId > 0) {
      setFilterMode('TEACHER');
      setFilterTeacherId(teacherId);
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
            style={{ width: 210 }}
            placeholder="Chọn học kỳ"
            value={termId}
            onChange={(val) => {
              setSelectedTermId(val);
              setSelectedVersionId(undefined);
            }}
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
        activeKey={activeMainTab}
        onChange={setActiveMainTab}
        items={[
          ...(isManagerOrLeadership
            ? [
                {
                  key: 'manage',
                  label: 'Xếp lịch, Chỉnh tay & Phê duyệt',
                  children: (
                    <Space direction="vertical" size="middle" style={{ width: '100%', minWidth: 0 }}>
                      <Card size="small" style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}>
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
                            <Typography.Text strong>Phiên bản:</Typography.Text>
                            <Select
                              aria-label="Chọn phiên bản thời khóa biểu"
                              showSearch
                              optionFilterProp="label"
                              style={{ width: 280, maxWidth: '100%' }}
                              placeholder="Chọn phiên bản TKB"
                              value={activeVersionId}
                              onChange={setSelectedVersionId}
                              options={versions.map((v) => ({
                                value: v.id,
                                label: `${v.name} — ${getTimetableStatusLabel(v.status)}`,
                              }))}
                            />
                            {currentVersion && (
                              <>
                                <Tag color={getTimetableStatusColor(currentVersion.status)}>
                                  {getTimetableStatusLabel(currentVersion.status)}
                                </Tag>
                                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                                  v{currentVersion.version} · Seed {currentVersion.seed} · Tạo lúc{' '}
                                  {formatTimetableDateTime(currentVersion.generatedAt)}
                                </Typography.Text>
                              </>
                            )}
                          </Space>

                          <Space wrap>
                            {activeVersionId && (
                              <>
                                <Select<TimetableExportMode>
                                  aria-label="Kiểu xuất Excel thời khóa biểu"
                                  style={{ width: 185 }}
                                  value={exportMode}
                                  onChange={setExportMode}
                                  options={[
                                    { value: 'CLASS', label: 'Xuất theo lớp' },
                                    { value: 'TEACHER', label: 'Xuất theo giáo viên' },
                                    { value: 'SCHOOL', label: 'Tổng hợp toàn trường' },
                                  ]}
                                />
                                <Button
                                  icon={<FileDown size={15} />}
                                  loading={exportingTkb}
                                  onClick={async () => {
                                    if (!activeVersionId || exportingTkb) return;
                                    setExportingTkb(true);
                                    setActionError(null);
                                    try {
                                      const { filename } = await exportTimetableVersionExcel(
                                        activeVersionId,
                                        exportMode
                                      );
                                      void message.success(`Đã xuất Thời khóa biểu: ${filename}`);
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
                              </>
                            )}
                            {(isGiaoVu || currentVersion?.permissions.canEdit) && (
                              <Button
                                type="primary"
                                icon={<Sparkles size={16} />}
                                onClick={() => {
                                  generateForm.setFieldsValue({
                                    name: `TKB tự động #${versions.length + 1}`,
                                    seed: 202611 + versions.length,
                                    keepLockedFromCurrent: !!activeVersionId,
                                  });
                                  setGenerateOpen(true);
                                }}
                              >
                                Xếp tự động
                              </Button>
                            )}

                            {currentVersion?.permissions.canSubmit && (
                              <Popconfirm
                                title="Gửi phiên bản TKB này lên Ban Giám hiệu phê duyệt?"
                                onConfirm={() => workflowMutation.mutate('SUBMIT')}
                              >
                                <Button icon={<Send size={15} />} loading={workflowMutation.isPending}>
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
                                  icon={<Play size={15} />}
                                  loading={workflowMutation.isPending}
                                >
                                  Công bố áp dụng
                                </Button>
                              </Popconfirm>
                            )}
                          </Space>
                        </div>
                      </Card>

                      {/* Thống kê nhanh chất lượng bản xếp */}
                      {detail && (
                        <Card size="small" style={{ borderRadius: 8 }}>
                          <Space wrap size="large">
                            <Statistic title="Số tiết đang hiển thị" value={detail.entries.length} />
                            <Statistic
                              title="Vi phạm cứng (trùng lớp/GV/phòng)"
                              value={hardViolations.length}
                              valueStyle={{ color: hardViolations.length === 0 ? '#15803D' : '#DC2626' }}
                            />
                            <Statistic
                              title="Cảnh báo ràng buộc mềm"
                              value={softViolations.length}
                              valueStyle={{ color: softViolations.length === 0 ? '#15803D' : '#D97706' }}
                            />
                            <Statistic
                              title="Tiết đã khóa chỉnh tay"
                              value={detail.entries.filter((e) => e.isLocked).length}
                            />
                          </Space>
                        </Card>
                      )}

                      {/* Bộ lọc xem theo Lớp / Giáo viên / Phòng */}
                      <Card
                        title="Lưới Thời khóa biểu tuần"
                        style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}
                        extra={
                          <Space wrap>
                            <Segmented
                              aria-label="Chế độ xem lưới thời khóa biểu"
                              value={filterMode}
                              onChange={(val) => setFilterMode(val as 'CLASS' | 'TEACHER' | 'ROOM')}
                              options={[
                                { value: 'CLASS', label: 'Theo Lớp' },
                                { value: 'TEACHER', label: 'Theo Giáo viên' },
                                { value: 'ROOM', label: 'Theo Phòng' },
                              ]}
                            />
                            {filterMode === 'CLASS' && (
                              <Select
                                aria-label="Chọn lớp xem thời khóa biểu"
                                style={{ width: 140 }}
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
                                style={{ width: 220 }}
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
                                style={{ width: 190 }}
                                value={filterRoomId}
                                onChange={setFilterRoomId}
                                options={(configQuery.data?.data.rooms ?? []).map((r) => ({
                                  value: r.id,
                                  label: `${r.code} — ${r.name}`,
                                }))}
                              />
                            )}
                          </Space>
                        }
                      >
                        <TimetableWeeklyGrid
                          periods={detail?.periods ?? []}
                          entries={detail?.entries ?? []}
                          rooms={configQuery.data?.data.rooms ?? []}
                          viewMode={filterMode}
                          editable={!!currentVersion?.permissions.canEdit}
                          currentVersionNumber={currentVersion?.version ?? 1}
                          loading={moveEntryMutation.isPending}
                          onMoveEntry={async (entry, payload) => {
                            await moveEntryMutation.mutateAsync({ entry, payload });
                          }}
                        />
                      </Card>

                      {/* Bảng vi phạm ràng buộc */}
                      <Card
                        title={
                          <Space>
                            <ShieldAlert size={18} color="#D97706" />
                            <span>Bảng kiểm tra vi phạm ràng buộc ({detail?.violations.length ?? 0})</span>
                          </Space>
                        }
                        style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}
                      >
                        {(detail?.violations.length ?? 0) === 0 ? (
                          <Alert
                            type="success"
                            showIcon
                            message="Không có vi phạm ràng buộc cứng hay mềm nào trên phiên bản này."
                          />
                        ) : (
                          <Table<TimetableViolationItem>
                            rowKey={(_, idx) => String(idx)}
                            pagination={{ pageSize: 8, showSizeChanger: false }}
                            scroll={{ x: 680 }}
                            dataSource={detail?.violations ?? []}
                            columns={[
                              {
                                title: 'Mức độ',
                                dataIndex: 'severity',
                                width: 140,
                                render: (sev: string) => (
                                  <Tag color={getViolationSeverityColor(sev)}>
                                    {getViolationSeverityLabel(sev)}
                                  </Tag>
                                ),
                              },
                              {
                                title: 'Loại ràng buộc',
                                dataIndex: 'constraintKey',
                                width: 230,
                                render: (key: string) => <strong>{getConstraintLabel(key)}</strong>,
                              },
                              {
                                title: 'Chi tiết phát hiện',
                                dataIndex: 'message',
                              },
                              {
                                title: 'Thao tác',
                                key: 'jump',
                                width: 130,
                                render: (_, v) =>
                                  (v.details?.classId || v.details?.teacherId) ? (
                                    <Button size="small" type="link" onClick={() => handleJumpFromViolation(v)}>
                                      Mở trên lưới
                                    </Button>
                                  ) : null,
                              },
                            ]}
                          />
                        )}
                      </Card>

                      {/* Danh sách tất cả phiên bản */}
                      <Card title="Lịch sử phiên bản Thời khóa biểu" size="small" style={{ borderRadius: 8 }}>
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
                            { title: 'Số vi phạm', dataIndex: 'violationCount', width: 110 },
                            { title: 'Seed', dataIndex: 'seed', width: 100 },
                            {
                              title: 'Thời điểm xếp',
                              dataIndex: 'generatedAt',
                              render: (v: string) => formatTimetableDateTime(v),
                            },
                            {
                              title: '',
                              key: 'select',
                              width: 100,
                              render: (_, r) => (
                                <Button
                                  size="small"
                                  type={r.id === activeVersionId ? 'primary' : 'default'}
                                  onClick={() => setSelectedVersionId(r.id)}
                                >
                                  {r.id === activeVersionId ? 'Đang mở' : 'Xem'}
                                </Button>
                              ),
                            },
                          ]}
                        />
                      </Card>
                    </Space>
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
              ]
            : []),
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
