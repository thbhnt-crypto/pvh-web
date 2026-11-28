import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App as AntdApp,
  Button,
  Card,
  Col,
  Empty,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { ArrowRightLeft, CheckCircle2, ShieldAlert, Shuffle, Users } from 'lucide-react';
import { admissionApi } from './api';
import {
  MAX_CLASS_SIZE,
  MAX_CLASS_SIZE_DIFF,
  PLACEMENT_STATUS_COLORS,
  formatCombinationName,
  formatDateTimeVi,
  formatGender,
  formatPlacementStatus,
  formatScore,
  formatSpecialization,
} from './labels';
import type {
  AdmissionApplication,
  AdmissionCampaign,
  PlacementBlocker,
  PlacementClassGroup,
  UpdatePlacementPayload,
} from './types';

export interface AutoClassPlacementPanelProps {
  campaign: AdmissionCampaign;
  canEditPlacement: boolean;
  canApprovePlacement: boolean;
  onCampaignChanged: () => void;
}

export const AutoClassPlacementPanel: React.FC<AutoClassPlacementPanelProps> = ({
  campaign,
  canEditPlacement,
  canApprovePlacement,
  onCampaignChanged,
}) => {
  const { message } = AntdApp.useApp();
  const queryClient = useQueryClient();

  const [selectedClassName, setSelectedClassName] = useState<string>('');
  const [draggedStudent, setDraggedStudent] = useState<{
    application: AdmissionApplication;
    fromClassName: string;
  } | null>(null);

  const [movingModalState, setMovingModalState] = useState<{
    application: AdmissionApplication;
    fromClassName: string;
  } | null>(null);
  const [targetClassName, setTargetClassName] = useState('');

  const placementQuery = useQuery({
    queryKey: ['admission-placement-plan', campaign.id],
    queryFn: () => admissionApi.getPlacementPlan(campaign.id),
  });

  const applicationsQuery = useQuery({
    queryKey: ['admission-applications', campaign.id],
    queryFn: () => admissionApi.listApplications(campaign.id),
  });

  const applicationsById = useMemo(() => {
    const map = new Map<number, AdmissionApplication>();
    for (const app of applicationsQuery.data ?? []) {
      map.set(app.id, app);
    }
    return map;
  }, [applicationsQuery.data]);

  const invalidatePlacement = () => {
    void queryClient.invalidateQueries({ queryKey: ['admission-placement-plan', campaign.id] });
    void queryClient.invalidateQueries({ queryKey: ['admission-applications', campaign.id] });
    onCampaignChanged();
  };

  const previewMutation = useMutation({
    mutationFn: () => admissionApi.previewPlacement(campaign.id),
    onSuccess: (plan) => {
      void message.success(
        `Đã sinh bản nháp xếp lớp phiên bản v${plan.version} (${plan.classes.length} lớp).`
      );
      if (plan.classes[0]) {
        setSelectedClassName(plan.classes[0].className);
      }
      invalidatePlacement();
    },
    onError: (err) => {
      void message.error(err instanceof Error ? err.message : 'Không thể sinh bản nháp xếp lớp.');
    },
  });

  const updatePlacementMutation = useMutation({
    mutationFn: (payload: UpdatePlacementPayload) =>
      admissionApi.updatePlacement(campaign.id, payload),
    onSuccess: () => {
      void message.success('Đã cập nhật phương án xếp lớp và tính lại cân bằng sĩ số.');
      setMovingModalState(null);
      setTargetClassName('');
      invalidatePlacement();
    },
    onError: (err) => {
      void message.error(
        err instanceof Error
          ? err.message
          : 'Không thể cập nhật xếp lớp (dữ liệu có thể đã thay đổi, vui lòng tải lại).'
      );
    },
  });

  const approveMutation = useMutation({
    mutationFn: (version: number) => admissionApi.approvePlacement(campaign.id, { version }),
    onSuccess: () => {
      void message.success('Ban Giám hiệu đã phê duyệt & công bố phương án xếp lớp khối 10!');
      invalidatePlacement();
    },
    onError: (err) => {
      void message.error(
        err instanceof Error ? err.message : 'Chưa thể phê duyệt phương án xếp lớp.'
      );
    },
  });

  const plan = placementQuery.data ?? null;
  const classes = plan?.classes ?? [];
  const unassigned = plan?.unassigned ?? [];

  const sizes = classes.map((c) => c.size);
  const maxSizeDiff = sizes.length > 1 ? Math.max(...sizes) - Math.min(...sizes) : 0;
  const oversizedClasses = classes.filter((c) => c.size > MAX_CLASS_SIZE);
  const enrolledCount =
    campaign.counts?.DA_NHAP_HOC ??
    (applicationsQuery.data ?? []).filter((a) => a.status === 'DA_NHAP_HOC').length;

  // Điều kiện duyệt #3: Sĩ số mỗi lớp <= 45 HS, chênh lệch <= 2 HS, không còn unassigned
  const normalizedServerBlockers: PlacementBlocker[] = (
    (plan?.blockers ?? []) as Array<string | PlacementBlocker>
  ).map((b, idx) =>
    typeof b === 'string'
      ? { code: `SERVER_BLOCKER_${idx}`, message: b }
      : b
  );
  const blockers: PlacementBlocker[] = [
    ...normalizedServerBlockers,
    ...(oversizedClasses.length > 0
      ? oversizedClasses.map((c) => ({
          code: 'CLASS_OVER_45',
          message: `Lớp ${c.className} hiện có ${c.size} HS, vượt trần ${MAX_CLASS_SIZE} HS/lớp (khoản 3 Điều 16 Điều lệ trường Thông tư 15/2026/TT-BGDĐT).`,
          count: c.size,
        }))
      : []),
    ...(campaign.plannedClasses > 0 && campaign.plannedClasses * MAX_CLASS_SIZE < enrolledCount
      ? [
          {
            code: 'PLANNED_CAPACITY_EXCEEDED',
            message: `Số lớp dự kiến (${campaign.plannedClasses} lớp × ${MAX_CLASS_SIZE} = ${campaign.plannedClasses * MAX_CLASS_SIZE} chỗ) nhỏ hơn số HS nhập học (${enrolledCount} HS).`,
            count: enrolledCount,
          },
        ]
      : []),
    ...(classes.length > 1 && maxSizeDiff > MAX_CLASS_SIZE_DIFF
      ? [
          {
            code: 'CLASS_SIZE_IMBALANCE',
            message: `Độ lệch sĩ số giữa các lớp là ${maxSizeDiff} HS (vượt giới hạn cho phép ≤ ${MAX_CLASS_SIZE_DIFF} HS).`,
            count: maxSizeDiff,
          },
        ]
      : []),
    ...(unassigned.length > 0
      ? [
          {
            code: 'UNASSIGNED_APPLICATIONS',
            message: `Còn ${unassigned.length} học sinh chưa được xếp lớp (tổ hợp hết chỗ cả NV1 & NV2 hoặc thiếu nguyện vọng).`,
            count: unassigned.length,
          },
        ]
      : []),
  ];

  const canModifyDraft =
    canEditPlacement &&
    campaign.status !== 'COMPLETED' &&
    plan?.status !== 'APPROVED' &&
    plan?.status !== 'COMPLETED';

  const activeClassName =
    selectedClassName && classes.some((c) => c.className === selectedClassName)
      ? selectedClassName
      : classes[0]?.className ?? '';
  const activeClass = classes.find((c) => c.className === activeClassName) ?? null;

  const activeClassStudents = (activeClass?.applicationIds ?? []).map(
    (appId) =>
      applicationsById.get(appId) ?? {
        id: appId,
        applicationCode: `#${appId}`,
        examNumber: '—',
        fullName: `Hồ sơ #${appId}`,
        birthDate: '',
        gender: '',
        ethnicity: '',
        middleSchool: '—',
        mathScore: 0,
        literatureScore: 0,
        languageScore: 0,
        totalScore: 0,
        winningPreference: 1,
        status: 'DA_NHAP_HOC' as const,
        checklist: {
          transcript: true,
          birthCertificate: true,
          graduationCertificate: true,
          photo: true,
        },
      }
  );

  const sameComboTargetClasses = movingModalState
    ? classes.filter(
        (c) =>
          c.className !== movingModalState.fromClassName &&
          c.combinationCode ===
            (movingModalState.application.assignedCombination ?? activeClass?.combinationCode)
      )
    : [];

  const studentColumns: ColumnsType<AdmissionApplication> = [
    {
      title: 'STT',
      key: 'idx',
      width: 58,
      align: 'center',
      render: (_, __, idx) => idx + 1,
    },
    {
      title: 'Mã hồ sơ',
      dataIndex: 'applicationCode',
      key: 'applicationCode',
      width: 125,
      render: (code: string) => <code>{code}</code>,
    },
    {
      title: 'Họ và tên học sinh',
      dataIndex: 'fullName',
      key: 'fullName',
      width: 205,
      render: (name: string, s) => (
        <div
          draggable={canModifyDraft}
          onDragStart={() => {
            if (canModifyDraft && activeClass) {
              setDraggedStudent({ application: s, fromClassName: activeClass.className });
            }
          }}
          style={{ cursor: canModifyDraft ? 'grab' : 'default' }}
        >
          <strong>{name}</strong>
          {s.specializationCode && (
            <div>
              <Tag color="purple" style={{ marginTop: 2, fontSize: 11 }}>
                {formatSpecialization(s.specializationCode)}
              </Tag>
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Giới tính',
      dataIndex: 'gender',
      key: 'gender',
      width: 90,
      align: 'center',
      render: (g: string) => formatGender(g),
    },
    {
      title: 'Trường THCS',
      dataIndex: 'middleSchool',
      key: 'middleSchool',
      width: 195,
    },
    {
      title: 'Tổng điểm',
      dataIndex: 'totalScore',
      key: 'totalScore',
      width: 105,
      align: 'right',
      render: (sc: number) => <strong>{formatScore(sc)}</strong>,
    },
    {
      title: 'Tổ hợp môn',
      key: 'combinationCode',
      width: 130,
      render: (_, s) => (
        <Tag color="blue">{s.assignedCombination ?? activeClass?.combinationCode ?? '—'}</Tag>
      ),
    },
    ...(canModifyDraft && activeClass && plan
      ? [
          {
            title: 'Chỉnh tay',
            key: 'move',
            width: 150,
            align: 'center' as const,
            render: (_: unknown, s: AdmissionApplication) => (
              <Button
                size="small"
                icon={<ArrowRightLeft size={13} />}
                onClick={() => {
                  const targetCombo = s.assignedCombination ?? activeClass.combinationCode;
                  const compatible = classes.filter(
                    (c) => c.className !== activeClass.className && c.combinationCode === targetCombo
                  );
                  setMovingModalState({
                    application: s,
                    fromClassName: activeClass.className,
                  });
                  setTargetClassName(compatible[0]?.className ?? '');
                }}
              >
                Chuyển lớp
              </Button>
            ),
          },
        ]
      : []),
  ];

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Card
        title="Bước 5 — Xếp lớp 10 tự động, Điều chỉnh & Ban Giám hiệu phê duyệt"
        extra={
          plan && (
            <Space>
              <Tag>Phiên bản v{plan.version}</Tag>
              <Tag color={PLACEMENT_STATUS_COLORS[plan.status] ?? 'default'}>
                {formatPlacementStatus(plan.status, plan.statusLabel)}
              </Tag>
            </Space>
          )
        }
      >
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          {canEditPlacement &&
            campaign.status !== 'COMPLETED' &&
            plan?.status !== 'APPROVED' &&
            plan?.status !== 'COMPLETED' && (
              <div
                style={{
                  padding: 14,
                  background: '#F8FAFC',
                  border: '1px solid #CBD5E1',
                  borderRadius: 8,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 12,
                }}
              >
                <Typography.Text type="secondary">
                  Hệ thống tự động xét tổ hợp theo điểm tổng giảm dần (hòa điểm theo mã hồ sơ), cân bằng sĩ số (chênh ≤ {MAX_CLASS_SIZE_DIFF}, mỗi lớp ≤ {MAX_CLASS_SIZE} HS), giới tính và trường THCS.
                </Typography.Text>
                <Button
                  type="primary"
                  icon={<Shuffle size={15} />}
                  loading={previewMutation.isPending}
                  onClick={() => previewMutation.mutate()}
                >
                  Chạy xếp lớp tự động
                </Button>
              </div>
            )}

          {canApprovePlacement && plan && plan.status === 'DRAFT' && classes.length > 0 && (
            <Alert
              type={blockers.length > 0 ? 'warning' : 'info'}
              showIcon
              message={`Phương án xếp lớp nháp (v${plan.version}) đang chờ Ban Giám hiệu phê duyệt`}
              description={`Kiểm tra điều kiện duyệt: đủ học sinh, đúng tổ hợp, chênh sĩ số ≤ ${MAX_CLASS_SIZE_DIFF} HS, mỗi lớp không quá ${MAX_CLASS_SIZE} HS.`}
              action={
                <Popconfirm
                  title="Phê duyệt & công bố phương án xếp lớp này?"
                  description="Sau khi phê duyệt sẽ mở khóa Bước 6 (Hoàn tất sinh mã HS, tạo tài khoản & ghi biên chế)."
                  okText="Xác nhận Phê duyệt"
                  cancelText="Đóng"
                  disabled={blockers.length > 0}
                  onConfirm={() => approveMutation.mutate(plan.version)}
                >
                  <Button
                    type="primary"
                    icon={<CheckCircle2 size={14} />}
                    disabled={blockers.length > 0}
                    loading={approveMutation.isPending}
                  >
                    Phê duyệt & Công bố xếp lớp
                  </Button>
                </Popconfirm>
              }
            />
          )}

          {blockers.length > 0 && (
            <Alert
              type="error"
              showIcon
              icon={<ShieldAlert size={16} />}
              message={`Phát hiện ${blockers.length} điều kiện chặn (blockers) — không thể phê duyệt xếp lớp`}
              description={
                <ul style={{ margin: '4px 0 0 18px', padding: 0 }}>
                  {blockers.map((b, idx) => (
                    <li key={`${b.code ?? 'BLK'}-${idx}`}>{b.message}</li>
                  ))}
                </ul>
              }
            />
          )}

          {plan && classes.length > 0 && blockers.length === 0 && (
            <Alert
              type="success"
              showIcon
              icon={<CheckCircle2 size={16} />}
              message={`Đạt chuẩn kiểm tra tự động: 100% lớp đúng 1 tổ hợp môn · Sĩ số mỗi lớp ≤ ${MAX_CLASS_SIZE} HS · Độ lệch sĩ số tối đa = ${maxSizeDiff} HS (≤ ${MAX_CLASS_SIZE_DIFF} HS)`}
              description={
                plan.approvedAt
                  ? `Đã được ${plan.approvedByName ?? 'Ban Giám hiệu'} phê duyệt công bố lúc ${formatDateTimeVi(plan.approvedAt)}.`
                  : canModifyDraft
                    ? 'Mẹo thao tác: Kéo thả tên học sinh lên thẻ lớp cùng tổ hợp bên dưới hoặc nhấn nút "Chuyển lớp" để điều chỉnh tay.'
                    : undefined
              }
            />
          )}

          {unassigned.length > 0 && (
            <Card size="small" title={`Danh sách học sinh cần xử lý nguyện vọng (${unassigned.length} HS)`}>
              <Space direction="vertical" size={6} style={{ width: '100%' }}>
                {unassigned.map((item) => {
                  const app = applicationsById.get(item.applicationId);
                  return (
                    <div
                      key={item.applicationId}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: 8,
                        padding: '6px 10px',
                        background: '#FFF7ED',
                        border: '1px solid #FDBA74',
                        borderRadius: 6,
                      }}
                    >
                      <span>
                        <strong>{app ? `${app.fullName} (${app.applicationCode})` : `Hồ sơ #${item.applicationId}`}</strong>
                      </span>
                      <Typography.Text type="danger">{item.reason}</Typography.Text>
                    </div>
                  );
                })}
              </Space>
            </Card>
          )}

          {classes.length === 0 ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description="Chưa có phương án xếp lớp dự kiến. Giáo vụ nhấn 'Chạy xếp lớp tự động' để hệ thống chia lớp cân bằng."
            />
          ) : (
            <Row gutter={[12, 12]}>
              {classes.map((cls: PlacementClassGroup) => {
                const isSelected = cls.className === activeClassName;
                const isOverCap = cls.size > MAX_CLASS_SIZE;
                const isDropCompatible =
                  plan &&
                  draggedStudent &&
                  draggedStudent.fromClassName !== cls.className &&
                  (draggedStudent.application.assignedCombination ?? activeClass?.combinationCode) ===
                    cls.combinationCode;

                return (
                  <Col xs={24} sm={12} lg={6} key={cls.className}>
                    <Card
                      size="small"
                      hoverable
                      onClick={() => setSelectedClassName(cls.className)}
                      onDragOver={(e) => {
                        if (isDropCompatible) e.preventDefault();
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (isDropCompatible && draggedStudent && plan) {
                          updatePlacementMutation.mutate({
                            version: plan.version,
                            moves: [
                              {
                                applicationId: draggedStudent.application.id,
                                className: cls.className,
                              },
                            ],
                            homerooms: [],
                          });
                          setDraggedStudent(null);
                        }
                      }}
                      style={{
                        borderColor: isOverCap
                          ? '#DC2626'
                          : isSelected
                            ? '#1D4ED8'
                            : isDropCompatible
                              ? '#16A34A'
                              : '#E2E8F0',
                        borderWidth: isSelected || isDropCompatible || isOverCap ? 2 : 1,
                        background: isSelected ? '#EFF6FF' : '#FFFFFF',
                      }}
                      title={
                        <Space>
                          <Users size={15} color="#1D4ED8" />
                          <strong>Lớp {cls.className}</strong>
                          <Tag color={isOverCap ? 'error' : 'geekblue'}>
                            {cls.size}/{MAX_CLASS_SIZE} HS
                          </Tag>
                        </Space>
                      }
                    >
                      <Space direction="vertical" size={4} style={{ width: '100%', fontSize: 13 }}>
                        <div>
                          <Tag color="blue">{cls.combinationCode}</Tag>
                          <span>{formatCombinationName(cls.combinationCode, cls.combinationName)}</span>
                        </div>
                        <div>
                          Giới tính: <strong>{cls.maleCount} Nam</strong> /{' '}
                          <strong>{cls.femaleCount} Nữ</strong>
                        </div>
                        <div>
                          Điểm TB đầu vào: <strong>{formatScore(cls.averageScore)}</strong>
                        </div>
                        <div style={{ marginTop: 6 }} onClick={(e) => e.stopPropagation()}>
                          {canModifyDraft && plan && (plan.availableTeachers?.length ?? 0) > 0 ? (
                            <Select
                              allowClear
                              size="small"
                              aria-label={`Chọn GVCN cho lớp ${cls.className}`}
                              placeholder="Gán GVCN dự kiến..."
                              style={{ width: '100%' }}
                              value={cls.teacherId ?? undefined}
                              onChange={(teacherId) =>
                                updatePlacementMutation.mutate({
                                  version: plan.version,
                                  moves: [],
                                  homerooms: [
                                    { className: cls.className, teacherId: teacherId ?? null },
                                  ],
                                })
                              }
                              options={(plan.availableTeachers ?? []).map((t) => ({
                                value: t.teacherId,
                                label: `${t.fullName}${t.subjectName ? ` (${t.subjectName})` : ''}`,
                              }))}
                            />
                          ) : (
                            <div style={{ fontSize: 12 }}>
                              GVCN: <strong>{cls.teacherName || 'Chưa phân công'}</strong>
                            </div>
                          )}
                        </div>
                      </Space>
                    </Card>
                  </Col>
                );
              })}
            </Row>
          )}
        </Space>
      </Card>

      {activeClass && (
        <Card
          size="small"
          title={`Danh sách học sinh dự kiến lớp ${activeClass.className} — ${formatCombinationName(activeClass.combinationCode, activeClass.combinationName)} (${activeClass.size} học sinh)`}
        >
          <Table<AdmissionApplication>
            rowKey="id"
            size="small"
            bordered
            scroll={{ x: 920 }}
            pagination={{ pageSize: 25, showSizeChanger: false }}
            columns={studentColumns}
            dataSource={activeClassStudents}
          />
        </Card>
      )}

      <Modal
        open={!!movingModalState}
        title={
          movingModalState
            ? `Chuyển lớp học sinh ${movingModalState.application.fullName} (đang ở ${movingModalState.fromClassName})`
            : 'Chuyển lớp học sinh'
        }
        onCancel={() => setMovingModalState(null)}
        okText="Xác nhận chuyển lớp"
        cancelText="Hủy"
        confirmLoading={updatePlacementMutation.isPending}
        okButtonProps={{ disabled: !targetClassName || !plan }}
        onOk={() => {
          if (!movingModalState || !targetClassName || !plan) return;
          updatePlacementMutation.mutate({
            version: plan.version,
            moves: [{ applicationId: movingModalState.application.id, className: targetClassName }],
            homerooms: [],
          });
        }}
        destroyOnHidden
      >
        {movingModalState && (
          <Space direction="vertical" size="middle" style={{ width: '100%' }}>
            <Alert
              type="info"
              showIcon
              message={`Tổ hợp môn đã phân bổ: ${movingModalState.application.assignedCombination ?? activeClass?.combinationCode ?? '—'}`}
              description="Nguyên tắc chuyên môn CT GDPT 2018: Học sinh chỉ được chuyển sang lớp mở cùng tổ hợp môn tự chọn."
            />

            {sameComboTargetClasses.length === 0 ? (
              <Alert
                type="warning"
                showIcon
                message="Tổ hợp môn này hiện chỉ mở 1 lớp duy nhất nên không có lớp cùng tổ hợp khác để chuyển sang."
              />
            ) : (
              <div>
                <Typography.Text strong style={{ display: 'block', marginBottom: 6 }}>
                  Chọn lớp đích cùng tổ hợp:
                </Typography.Text>
                <Select
                  aria-label="Chọn lớp đích chuyển sang"
                  style={{ width: '100%' }}
                  value={targetClassName}
                  onChange={setTargetClassName}
                  options={sameComboTargetClasses.map((c) => ({
                    value: c.className,
                    label: `Lớp ${c.className} (hiện có ${c.size}/${MAX_CLASS_SIZE} HS · Điểm TB ${formatScore(c.averageScore)})`,
                  }))}
                />
              </div>
            )}
          </Space>
        )}
      </Modal>
    </Space>
  );
};
