import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Card,
  Empty,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import { Award, CheckCircle2, Edit3, Plus, RotateCcw, ShieldAlert, Trash2 } from 'lucide-react';
import { academicApi } from '@/api/academic';
import { useAuth } from '@/context/useAuth';
import { profileApi } from './api';
import {
  DISCIPLINE_FORM_COLORS,
  DISCIPLINE_FORM_LABELS,
  REWARD_LEVEL_LABELS,
  formatProfileDate,
  getAffairStatusColor,
  getAffairStatusLabel,
  getDisciplineFormLabel,
  getRewardLevelLabel,
} from './labels';
import type {
  SaveStudentDisciplinePayload,
  SaveStudentRewardPayload,
  StudentDisciplineRecord,
  StudentRewardRecord,
} from './types';

export interface StudentAffairsTabProps {
  studentId: number;
  studentName: string;
}

export const StudentAffairsTab: React.FC<StudentAffairsTabProps> = ({
  studentId,
  studentName,
}) => {
  const { user } = useAuth();
  const { message } = App.useApp();
  const queryClient = useQueryClient();

  const [selectedYearId, setSelectedYearId] = useState<number | undefined>(undefined);
  const [rewardModal, setRewardModal] = useState<{
    open: boolean;
    editing: StudentRewardRecord | null;
  }>({ open: false, editing: null });
  const [disciplineModal, setDisciplineModal] = useState<{
    open: boolean;
    editing: StudentDisciplineRecord | null;
  }>({ open: false, editing: null });
  const [revokingDiscipline, setRevokingDiscipline] = useState<StudentDisciplineRecord | null>(
    null
  );
  const [actionError, setActionError] = useState<string | null>(null);

  const [rewardForm] = Form.useForm<SaveStudentRewardPayload>();
  const [disciplineForm] = Form.useForm<SaveStudentDisciplinePayload>();
  const [revokeForm] = Form.useForm<{ revokeReason: string }>();

  const yearsQuery = useQuery({
    queryKey: ['academic', 'years'],
    queryFn: academicApi.years,
    retry: false,
  });

  const currentYearId =
    yearsQuery.data?.find((y) => y.isCurrent)?.id ?? yearsQuery.data?.[0]?.id;

  const affairsQuery = useQuery({
    queryKey: ['profiles', 'student-affairs', user?.id, studentId, selectedYearId],
    queryFn: () => profileApi.getStudentAffairs(studentId, selectedYearId),
    retry: false,
  });

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['profiles', 'student-affairs'] });
    void queryClient.invalidateQueries({ queryKey: ['profiles', 'student-rewards'] });
  };

  const saveRewardMutation = useMutation({
    mutationFn: (values: SaveStudentRewardPayload) => {
      if (rewardModal.editing) {
        return profileApi.updateStudentReward(studentId, rewardModal.editing.id, values);
      }
      return profileApi.createStudentReward(studentId, values);
    },
    onSuccess: () => {
      setActionError(null);
      setRewardModal({ open: false, editing: null });
      rewardForm.resetFields();
      invalidateAll();
      void message.success('Đã lưu hồ sơ khen thưởng học sinh.');
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Không thể lưu khen thưởng.');
    },
  });

  const deleteRewardMutation = useMutation({
    mutationFn: (rewardId: number) => profileApi.deleteStudentReward(studentId, rewardId),
    onSuccess: () => {
      setActionError(null);
      invalidateAll();
      void message.success('Đã xóa bản ghi khen thưởng.');
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Không thể xóa khen thưởng.');
    },
  });

  const saveDisciplineMutation = useMutation({
    mutationFn: (values: SaveStudentDisciplinePayload) => {
      if (disciplineModal.editing) {
        return profileApi.updateStudentDiscipline(studentId, disciplineModal.editing.id, values);
      }
      return profileApi.createStudentDiscipline(studentId, values);
    },
    onSuccess: () => {
      setActionError(null);
      setDisciplineModal({ open: false, editing: null });
      disciplineForm.resetFields();
      invalidateAll();
      void message.success('Đã lưu hồ sơ kỷ luật học sinh.');
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Không thể lưu kỷ luật.');
    },
  });

  const revokeDisciplineMutation = useMutation({
    mutationFn: (values: { revokeReason: string }) =>
      profileApi.revokeStudentDiscipline(studentId, revokingDiscipline!.id, values.revokeReason),
    onSuccess: () => {
      setActionError(null);
      setRevokingDiscipline(null);
      revokeForm.resetFields();
      invalidateAll();
      void message.success('Đã thu hồi quyết định kỷ luật và ghi nhận tiến bộ của học sinh.');
    },
    onError: (err) => {
      setActionError(err instanceof Error ? err.message : 'Không thể thu hồi quyết định kỷ luật.');
    },
  });

  if (affairsQuery.error) {
    return (
      <Alert
        type="error"
        showIcon
        message="Không thể tải dữ liệu khen thưởng / kỷ luật"
        description={
          affairsQuery.error instanceof Error
            ? affairsQuery.error.message
            : 'Vui lòng kiểm tra kết nối và thử lại.'
        }
        action={
          <Button size="small" onClick={() => void affairsQuery.refetch()}>
            Thử lại
          </Button>
        }
      />
    );
  }

  const affairs = affairsQuery.data?.data;
  const canPropose = Boolean(affairs?.permissions.canPropose);
  const canDecide = Boolean(affairs?.permissions.canDecide);
  const canRevoke = Boolean(affairs?.permissions.canRevoke);
  const canCreate = canPropose || canDecide;

  const yearSelectOptions = (yearsQuery.data ?? []).map((y) => ({
    value: y.id,
    label: y.name,
  }));

  const openCreateReward = () => {
    setActionError(null);
    rewardForm.resetFields();
    rewardForm.setFieldsValue({
      academicYearId: selectedYearId ?? currentYearId,
      level: 'TRUONG',
      title: '',
      content: '',
      decisionNo: '',
      decidedAt: canDecide ? new Date().toISOString().slice(0, 10) : undefined,
      status: canDecide ? 'APPROVED' : 'PROPOSED',
    });
    setRewardModal({ open: true, editing: null });
  };

  const openEditReward = (rec: StudentRewardRecord, defaultApprove = false) => {
    setActionError(null);
    rewardForm.resetFields();
    rewardForm.setFieldsValue({
      academicYearId: rec.academicYearId ?? currentYearId,
      level: rec.level,
      title: rec.title,
      content: rec.content ?? '',
      decisionNo: rec.decisionNo ?? '',
      decidedAt:
        rec.decidedAt ?? (defaultApprove ? new Date().toISOString().slice(0, 10) : undefined),
      status: defaultApprove ? 'APPROVED' : rec.status,
    });
    setRewardModal({ open: true, editing: rec });
  };

  const openCreateDiscipline = () => {
    setActionError(null);
    disciplineForm.resetFields();
    disciplineForm.setFieldsValue({
      academicYearId: selectedYearId ?? currentYearId,
      form: 'KHIEN_TRACH',
      reason: '',
      decisionNo: '',
      decidedAt: canDecide ? new Date().toISOString().slice(0, 10) : undefined,
      status: canDecide ? 'ACTIVE' : 'PROPOSED',
    });
    setDisciplineModal({ open: true, editing: null });
  };

  const openEditDiscipline = (rec: StudentDisciplineRecord, defaultApprove = false) => {
    setActionError(null);
    disciplineForm.resetFields();
    disciplineForm.setFieldsValue({
      academicYearId: rec.academicYearId ?? currentYearId,
      form: rec.form,
      reason: rec.reason,
      decisionNo: rec.decisionNo ?? '',
      decidedAt:
        rec.decidedAt ?? (defaultApprove ? new Date().toISOString().slice(0, 10) : undefined),
      status: defaultApprove ? 'ACTIVE' : rec.status,
    });
    setDisciplineModal({ open: true, editing: rec });
  };

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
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
          <Typography.Text strong>Lọc theo năm học:</Typography.Text>
          <Select
            aria-label="Lọc năm học khen thưởng kỷ luật"
            allowClear
            placeholder="Tất cả các năm học"
            style={{ width: 230 }}
            value={selectedYearId}
            onChange={setSelectedYearId}
            options={yearSelectOptions}
          />
        </Space>

        {canCreate && (
          <Space wrap>
            <Button type="primary" icon={<Plus size={15} />} onClick={openCreateReward}>
              {canDecide ? 'Ghi quyết định khen thưởng' : 'Đề xuất khen thưởng'}
            </Button>
            <Button danger icon={<ShieldAlert size={15} />} onClick={openCreateDiscipline}>
              {canDecide ? 'Ghi quyết định kỷ luật' : 'Đề xuất xử lý kỷ luật'}
            </Button>
          </Space>
        )}
      </div>

      {actionError && (
        <Alert
          type="error"
          showIcon
          closable
          onClose={() => setActionError(null)}
          message={actionError}
        />
      )}

      {/* 1. Bảng Khen thưởng */}
      <Card
        size="small"
        title={
          <Space>
            <Award size={17} color="#15803D" />
            <span>Khen thưởng &amp; Danh hiệu thi đua ({affairs?.rewards.length ?? 0})</span>
          </Space>
        }
        style={{ borderRadius: 8, borderColor: '#BBF7D0' }}
      >
        {(affairs?.rewards.length ?? 0) === 0 && !affairsQuery.isLoading ? (
          <Empty description="Chưa có quyết định hoặc đề xuất khen thưởng cho học sinh." />
        ) : (
          <Table<StudentRewardRecord>
            rowKey="id"
            size="small"
            loading={affairsQuery.isLoading}
            pagination={false}
            scroll={{ x: 860 }}
            dataSource={affairs?.rewards ?? []}
            columns={[
              {
                title: 'Năm học',
                dataIndex: 'academicYearName',
                width: 150,
                render: (v: string | null | undefined) => v || '—',
              },
              {
                title: 'Danh hiệu / Hình thức khen thưởng',
                dataIndex: 'title',
                render: (title: string, r) => (
                  <div>
                    <strong>{title}</strong>
                    {r.content && (
                      <div style={{ fontSize: 12, color: '#64748B' }}>{r.content}</div>
                    )}
                  </div>
                ),
              },
              {
                title: 'Cấp khen thưởng',
                dataIndex: 'level',
                width: 145,
                render: (lv: string) => <Tag color="green">{getRewardLevelLabel(lv)}</Tag>,
              },
              {
                title: 'Số quyết định & Ngày ký',
                key: 'decision',
                width: 185,
                render: (_, r) => (
                  <div>
                    <div>{r.decisionNo ? <code>{r.decisionNo}</code> : '—'}</div>
                    <div style={{ fontSize: 12, color: '#64748B' }}>
                      {formatProfileDate(r.decidedAt)}
                    </div>
                  </div>
                ),
              },
              {
                title: 'Trạng thái',
                dataIndex: 'status',
                width: 145,
                render: (st: string) => (
                  <Tag color={getAffairStatusColor(st)}>{getAffairStatusLabel(st)}</Tag>
                ),
              },
              ...(canPropose || canDecide
                ? [
                    {
                      title: 'Thao tác',
                      key: 'actions',
                      width: 200,
                      render: (_: unknown, r: StudentRewardRecord) => {
                        const canAuthorEdit =
                          r.status === 'PROPOSED' &&
                          (canDecide || (canPropose && r.proposedBy === user?.id));
                        return (
                          <Space size={6} wrap>
                            {canDecide && r.status === 'PROPOSED' && (
                              <Button
                                size="small"
                                type="primary"
                                icon={<CheckCircle2 size={13} />}
                                onClick={() => openEditReward(r, true)}
                              >
                                Duyệt QĐ
                              </Button>
                            )}
                            {(canDecide || canAuthorEdit) && (
                              <Button
                                size="small"
                                icon={<Edit3 size={13} />}
                                onClick={() => openEditReward(r, false)}
                              >
                                Sửa
                              </Button>
                            )}
                            {(canDecide || canAuthorEdit) && (
                              <Popconfirm
                                title="Xóa bản ghi khen thưởng này?"
                                onConfirm={() => deleteRewardMutation.mutate(r.id)}
                              >
                                <Button size="small" danger icon={<Trash2 size={13} />}>
                                  Xóa
                                </Button>
                              </Popconfirm>
                            )}
                          </Space>
                        );
                      },
                    },
                  ]
                : []),
            ]}
          />
        )}
      </Card>

      {/* 2. Bảng Kỷ luật */}
      <Card
        size="small"
        title={
          <Space>
            <ShieldAlert size={17} color="#DC2626" />
            <span>Theo dõi Kỷ luật &amp; Khắc phục tiến bộ ({affairs?.disciplines.length ?? 0})</span>
          </Space>
        }
        style={{ borderRadius: 8, borderColor: '#FECACA' }}
      >
        {(affairs?.disciplines.length ?? 0) === 0 && !affairsQuery.isLoading ? (
          <Empty description="Học sinh chấp hành tốt nội quy — không có hồ sơ kỷ luật." />
        ) : (
          <Table<StudentDisciplineRecord>
            rowKey="id"
            size="small"
            loading={affairsQuery.isLoading}
            pagination={false}
            scroll={{ x: 900 }}
            dataSource={affairs?.disciplines ?? []}
            columns={[
              {
                title: 'Năm học',
                dataIndex: 'academicYearName',
                width: 150,
                render: (v: string | null | undefined) => v || '—',
              },
              {
                title: 'Hình thức',
                dataIndex: 'form',
                width: 170,
                render: (f: string) => (
                  <Tag color={DISCIPLINE_FORM_COLORS[f] ?? 'volcano'}>
                    {getDisciplineFormLabel(f)}
                  </Tag>
                ),
              },
              {
                title: 'Lý do & Nhận xét khắc phục',
                dataIndex: 'reason',
                render: (reason: string, r) => (
                  <div>
                    <div>{reason}</div>
                    {r.status === 'REVOKED' && r.revokeReason && (
                      <div style={{ fontSize: 12, color: '#0E7490', marginTop: 4 }}>
                        <strong>Thu hồi ({formatProfileDate(r.revokedAt)}):</strong>{' '}
                        {r.revokeReason}
                      </div>
                    )}
                  </div>
                ),
              },
              {
                title: 'Số quyết định & Ngày ký',
                key: 'decision',
                width: 185,
                render: (_, r) => (
                  <div>
                    <div>{r.decisionNo ? <code>{r.decisionNo}</code> : '—'}</div>
                    <div style={{ fontSize: 12, color: '#64748B' }}>
                      {formatProfileDate(r.decidedAt)}
                    </div>
                  </div>
                ),
              },
              {
                title: 'Trạng thái',
                dataIndex: 'status',
                width: 155,
                render: (st: string) => (
                  <Tag color={getAffairStatusColor(st)}>{getAffairStatusLabel(st)}</Tag>
                ),
              },
              ...(canPropose || canDecide || canRevoke
                ? [
                    {
                      title: 'Thao tác',
                      key: 'actions',
                      width: 220,
                      render: (_: unknown, r: StudentDisciplineRecord) => {
                        const canAuthorEdit =
                          r.status === 'PROPOSED' &&
                          (canDecide || (canPropose && r.proposedBy === user?.id));
                        return (
                          <Space size={6} wrap>
                            {canDecide && r.status === 'PROPOSED' && (
                              <Button
                                size="small"
                                type="primary"
                                onClick={() => openEditDiscipline(r, true)}
                              >
                                Duyệt QĐ
                              </Button>
                            )}
                            {(canDecide || canAuthorEdit) && r.status !== 'REVOKED' && (
                              <Button
                                size="small"
                                icon={<Edit3 size={13} />}
                                onClick={() => openEditDiscipline(r, false)}
                              >
                                Sửa
                              </Button>
                            )}
                            {canRevoke && r.status === 'ACTIVE' && (
                              <Button
                                size="small"
                                icon={<RotateCcw size={13} />}
                                onClick={() => {
                                  setActionError(null);
                                  revokeForm.resetFields();
                                  setRevokingDiscipline(r);
                                }}
                              >
                                Thu hồi Kỷ luật
                              </Button>
                            )}
                          </Space>
                        );
                      },
                    },
                  ]
                : []),
            ]}
          />
        )}
      </Card>

      {/* Modal Thêm / Sửa Khen thưởng */}
      <Modal
        open={rewardModal.open}
        title={
          rewardModal.editing
            ? `Cập nhật khen thưởng — ${studentName}`
            : canDecide
              ? `Ghi quyết định khen thưởng — ${studentName}`
              : `Đề xuất khen thưởng — ${studentName}`
        }
        onCancel={() => {
          if (!saveRewardMutation.isPending) setRewardModal({ open: false, editing: null });
        }}
        onOk={() => rewardForm.submit()}
        confirmLoading={saveRewardMutation.isPending}
        okText="Lưu khen thưởng"
        cancelText="Hủy"
        destroyOnHidden
      >
        <Form
          form={rewardForm}
          layout="vertical"
          onFinish={(values) =>
            saveRewardMutation.mutate({
              academicYearId: values.academicYearId ?? currentYearId ?? null,
              level: values.level,
              title: values.title.trim(),
              content: values.content?.trim() || null,
              decisionNo: values.decisionNo?.trim() || null,
              decidedAt: values.decidedAt || null,
              status: canDecide ? (values.status ?? 'APPROVED') : 'PROPOSED',
            })
          }
        >
          <Form.Item name="academicYearId" label="Năm học">
            <Select placeholder="Chọn năm học" options={yearSelectOptions} />
          </Form.Item>
          <Form.Item
            name="level"
            label="Cấp khen thưởng"
            rules={[{ required: true, message: 'Chọn cấp khen thưởng' }]}
          >
            <Select
              aria-label="Cấp khen thưởng"
              options={Object.entries(REWARD_LEVEL_LABELS).map(([value, label]) => ({
                value,
                label,
              }))}
            />
          </Form.Item>
          <Form.Item
            name="title"
            label="Danh hiệu / Tiêu đề khen thưởng"
            rules={[{ required: true, whitespace: true, message: 'Nhập danh hiệu khen thưởng' }]}
          >
            <Input maxLength={200} placeholder="Ví dụ: Học sinh Xuất sắc học kỳ I" />
          </Form.Item>
          <Form.Item name="content" label="Nội dung thành tích / Ghi chú">
            <Input.TextArea rows={3} maxLength={1000} />
          </Form.Item>
          {canDecide && (
            <>
              <Form.Item name="status" label="Trạng thái quyết định">
                <Select
                  options={[
                    { value: 'APPROVED', label: 'Đã ra quyết định chính thức' },
                    { value: 'PROPOSED', label: 'Đang chờ duyệt (Đề xuất)' },
                    { value: 'REJECTED', label: 'Từ chối đề xuất' },
                  ]}
                />
              </Form.Item>
              <Space style={{ width: '100%' }} wrap>
                <Form.Item name="decisionNo" label="Số quyết định">
                  <Input maxLength={64} placeholder="QĐ-KT-2026-..." />
                </Form.Item>
                <Form.Item name="decidedAt" label="Ngày ký quyết định">
                  <Input type="date" />
                </Form.Item>
              </Space>
            </>
          )}
        </Form>
      </Modal>

      {/* Modal Thêm / Sửa Kỷ luật */}
      <Modal
        open={disciplineModal.open}
        title={
          disciplineModal.editing
            ? `Cập nhật hồ sơ kỷ luật — ${studentName}`
            : canDecide
              ? `Ghi quyết định kỷ luật — ${studentName}`
              : `Đề xuất xử lý kỷ luật — ${studentName}`
        }
        onCancel={() => {
          if (!saveDisciplineMutation.isPending)
            setDisciplineModal({ open: false, editing: null });
        }}
        onOk={() => disciplineForm.submit()}
        confirmLoading={saveDisciplineMutation.isPending}
        okText="Lưu kỷ luật"
        cancelText="Hủy"
        destroyOnHidden
      >
        <Form
          form={disciplineForm}
          layout="vertical"
          onFinish={(values) =>
            saveDisciplineMutation.mutate({
              academicYearId: values.academicYearId ?? currentYearId ?? null,
              form: values.form,
              reason: values.reason.trim(),
              decisionNo: values.decisionNo?.trim() || null,
              decidedAt: values.decidedAt || null,
              status: canDecide ? (values.status ?? 'ACTIVE') : 'PROPOSED',
            })
          }
        >
          <Form.Item name="academicYearId" label="Năm học">
            <Select placeholder="Chọn năm học" options={yearSelectOptions} />
          </Form.Item>
          <Form.Item
            name="form"
            label="Hình thức xử lý kỷ luật (Thông tư 32/2020/TT-BGDĐT)"
            rules={[{ required: true, message: 'Chọn hình thức kỷ luật' }]}
          >
            <Select
              aria-label="Hình thức kỷ luật"
              options={Object.entries(DISCIPLINE_FORM_LABELS).map(([value, label]) => ({
                value,
                label,
              }))}
            />
          </Form.Item>
          <Form.Item
            name="reason"
            label="Lý do & Nội dung vi phạm"
            rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập lý do kỷ luật' }]}
          >
            <Input.TextArea rows={3} maxLength={1500} />
          </Form.Item>
          {canDecide && (
            <>
              <Form.Item name="status" label="Trạng thái quyết định">
                <Select
                  options={[
                    { value: 'ACTIVE', label: 'Đang hiệu lực (Đã ra quyết định)' },
                    { value: 'PROPOSED', label: 'Đề xuất chờ duyệt' },
                    { value: 'REJECTED', label: 'Không thông qua' },
                  ]}
                />
              </Form.Item>
              <Space style={{ width: '100%' }} wrap>
                <Form.Item name="decisionNo" label="Số quyết định">
                  <Input maxLength={64} placeholder="QĐ-KL-2026-..." />
                </Form.Item>
                <Form.Item name="decidedAt" label="Ngày hiệu lực">
                  <Input type="date" />
                </Form.Item>
              </Space>
            </>
          )}
        </Form>
      </Modal>

      {/* Modal Thu hồi Kỷ luật khi HS tiến bộ */}
      <Modal
        open={!!revokingDiscipline}
        title={`Thu hồi quyết định kỷ luật — ${studentName}`}
        onCancel={() => {
          if (!revokeDisciplineMutation.isPending) setRevokingDiscipline(null);
        }}
        onOk={() => revokeForm.submit()}
        confirmLoading={revokeDisciplineMutation.isPending}
        okText="Xác nhận thu hồi"
        cancelText="Hủy"
        destroyOnHidden
      >
        <Form
          form={revokeForm}
          layout="vertical"
          onFinish={(values) => revokeDisciplineMutation.mutate(values)}
        >
          <Form.Item
            name="revokeReason"
            label="Căn cứ & Nhận xét sự tiến bộ của học sinh"
            rules={[
              {
                required: true,
                whitespace: true,
                message: 'Vui lòng ghi rõ căn cứ thu hồi kỷ luật',
              },
            ]}
          >
            <Input.TextArea
              aria-label="Lý do thu hồi kỷ luật"
              rows={4}
              maxLength={1000}
              placeholder="Ví dụ: Học sinh đã nghiêm túc khắc phục khuyết điểm, đi học chuyên cần và tích cực tham gia hoạt động tập thể lớp..."
            />
          </Form.Item>
        </Form>
      </Modal>
    </Space>
  );
};
