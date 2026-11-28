import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Card,
  Descriptions,
  Empty,
  Form,
  Input,
  Modal,
  Select,
  Skeleton,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'antd';
import { Building2, Edit3, Users } from 'lucide-react';
import { academicApi } from '@/api/academic';
import { useAuth } from '@/context/useAuth';
import { deptApi } from './api';
import { DeptMeetingsPanel } from './DeptMeetingsPanel';
import { DeptPlansPanel } from './DeptPlansPanel';
import { DeptReportPanel } from './DeptReportPanel';
import {
  DEPT_MEMBER_ROLE_COLORS,
  DEPT_MEMBER_ROLE_LABELS,
  DEPT_TYPE_LABELS,
  getDepartmentLabel,
  getSubjectLabel,
} from './labels';
import type {
  DepartmentAssignmentItem,
  DepartmentMemberItem,
  DeptMemberRoleCode,
  UpdateDepartmentInfoPayload,
} from './types';

export const SubjectDepartmentPage: React.FC = () => {
  const { user } = useAuth();
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const requestedDeptId = searchParams.get('deptId') || undefined;
  const requestedTab = searchParams.get('tab') || 'overview';

  const [selectedYearId, setSelectedYearId] = useState<number | undefined>(undefined);
  const [selectedTermId, setSelectedTermId] = useState<number | undefined>(undefined);
  const [infoModalOpen, setInfoModalOpen] = useState(false);
  const [membersModalOpen, setMembersModalOpen] = useState(false);
  const [editableRoles, setEditableRoles] = useState<Record<number, DeptMemberRoleCode>>({});

  const [infoForm] = Form.useForm<UpdateDepartmentInfoPayload>();

  // 1. Danh sách tổ chuyên môn được phép xem (PQ-03)
  const deptsQuery = useQuery({
    queryKey: ['departments', 'list', user?.id],
    queryFn: () => deptApi.listDepartments(),
    retry: false,
  });

  const subjectDepts = (deptsQuery.data ?? []).filter(
    (d) => d.type === 'SUBJECT' || d.type === 'ACADEMIC',
  );
  const allVisibleDepts =
    subjectDepts.length > 0 ? deptsQuery.data ?? [] : deptsQuery.data ?? [];

  const effectiveDeptId =
    requestedDeptId ??
    subjectDepts[0]?.id ??
    allVisibleDepts[0]?.id;

  // 2. Năm học & Học kỳ
  const yearsQuery = useQuery({
    queryKey: ['academic', 'years'],
    queryFn: academicApi.years,
    retry: false,
  });
  const activeYearId =
    selectedYearId ??
    yearsQuery.data?.find((y) => y.isCurrent)?.id ??
    yearsQuery.data?.[0]?.id;

  const termsQuery = useQuery({
    queryKey: ['academic', 'terms', activeYearId],
    queryFn: () => academicApi.terms(activeYearId!),
    enabled: !!activeYearId,
    retry: false,
  });

  // 3. Chi tiết tổ đang chọn (nếu truyền ?deptId= ngoài phạm vi sẽ trả 403 trung thực!)
  const detailQuery = useQuery({
    queryKey: ['departments', 'detail', effectiveDeptId, user?.id],
    queryFn: () => deptApi.getDepartment(effectiveDeptId!),
    enabled: !!effectiveDeptId,
    retry: false,
  });

  // 4. Phân công giảng dạy của tổ
  const assignmentsQuery = useQuery({
    queryKey: ['departments', 'assignments', effectiveDeptId, activeYearId, selectedTermId, user?.id],
    queryFn: () =>
      deptApi.listAssignments(effectiveDeptId!, {
        academicYearId: activeYearId,
        termId: selectedTermId,
      }),
    enabled: !!effectiveDeptId && requestedTab === 'assignments' && detailQuery.isSuccess,
    retry: false,
  });

  const updateInfoMutation = useMutation({
    mutationFn: (values: UpdateDepartmentInfoPayload) =>
      deptApi.updateDepartmentInfo(effectiveDeptId!, {
        description: values.description?.trim() || null,
        contactEmail: values.contactEmail?.trim() || null,
        contactPhone: values.contactPhone?.trim() || null,
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(['departments', 'detail', effectiveDeptId, user?.id], updated);
      void queryClient.invalidateQueries({ queryKey: ['departments', 'list'] });
      setInfoModalOpen(false);
      void message.success('Đã cập nhật thông tin liên hệ của Tổ chuyên môn.');
    },
  });

  const updateMembersMutation = useMutation({
    mutationFn: () => {
      const membersPayload = (detailQuery.data?.members ?? []).map((m) => ({
        userId: m.userId,
        roleInDept: editableRoles[m.userId] ?? m.roleInDept,
      }));
      return deptApi.updateDepartmentMembers(effectiveDeptId!, { members: membersPayload });
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(['departments', 'detail', effectiveDeptId, user?.id], updated);
      void queryClient.invalidateQueries({ queryKey: ['departments', 'list'] });
      setMembersModalOpen(false);
      void message.success('Đã cập nhật cơ cấu Tổ trưởng / Tổ phó / Thành viên.');
    },
  });

  const handleDeptChange = (nextDeptId: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('deptId', nextDeptId);
    setSearchParams(next, { replace: true });
  };

  const handleTabChange = (nextTab: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', nextTab);
    setSearchParams(next, { replace: true });
  };

  const dept = detailQuery.data;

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
            <Building2 size={24} />
            Quản lý Tổ chuyên môn &amp; Sinh hoạt sư phạm
          </Typography.Title>
          <Typography.Text type="secondary">
            Quản lý thành viên 8 Tổ chuyên môn, phân công giảng dạy, duyệt kế hoạch 2 cấp (Tổ trưởng → BGH), biên bản sinh hoạt định kỳ (khoản 3 Điều 13 Thông tư 15/2026/TT-BGDĐT) và thống kê chất lượng bộ môn.
          </Typography.Text>
        </div>

        <Space wrap>
          <Select
            aria-label="Chọn tổ chuyên môn"
            showSearch
            optionFilterProp="label"
            style={{ width: 250 }}
            placeholder="Chọn Tổ chuyên môn"
            value={effectiveDeptId}
            onChange={handleDeptChange}
            options={allVisibleDepts.map((d) => ({
              value: d.id,
              label: `${getDepartmentLabel(d.name)} (${d.memberCount ?? 0} CB)`,
            }))}
          />
          <Select
            aria-label="Chọn năm học tổ chuyên môn"
            style={{ width: 190 }}
            placeholder="Năm học"
            value={activeYearId}
            onChange={(val) => {
              setSelectedYearId(val);
              setSelectedTermId(undefined);
            }}
            options={(yearsQuery.data ?? []).map((y) => ({
              value: y.id,
              label: y.name,
            }))}
          />
        </Space>
      </div>

      {deptsQuery.error && (
        <Alert
          type="error"
          showIcon
          message="Không thể tải danh sách Tổ chuyên môn"
          description={
            deptsQuery.error instanceof Error
              ? deptsQuery.error.message
              : 'Vui lòng kiểm tra kết nối máy chủ.'
          }
          action={
            <Space size={6}>
              <Button size="small" onClick={() => window.history.back()}>
                Quay lại
              </Button>
              <Button size="small" type="primary" onClick={() => void deptsQuery.refetch()}>
                Thử lại
              </Button>
            </Space>
          }
        />
      )}

      {deptsQuery.isSuccess && !effectiveDeptId && (
        <Alert
          type="info"
          showIcon
          message="Tài khoản hiện tại chưa được gắn với Tổ chuyên môn nào."
        />
      )}

      {detailQuery.isLoading && (
        <Card style={{ borderRadius: 8 }}>
          <Skeleton active paragraph={{ rows: 6 }} />
        </Card>
      )}

      {detailQuery.error && (
        <Alert
          type="error"
          showIcon
          message="Không có quyền truy cập hoặc không tìm thấy Tổ chuyên môn"
          description={
            detailQuery.error instanceof Error
              ? detailQuery.error.message
              : 'Tổ chuyên môn nằm ngoài phạm vi phân quyền của tài khoản hiện tại (PQ-03).'
          }
          action={
            allVisibleDepts.length > 0 && requestedDeptId !== allVisibleDepts[0].id ? (
              <Button size="small" onClick={() => handleDeptChange(allVisibleDepts[0].id)}>
                Về tổ của tôi ({getDepartmentLabel(allVisibleDepts[0].name)})
              </Button>
            ) : (
              <Button size="small" onClick={() => void detailQuery.refetch()}>
                Thử lại
              </Button>
            )
          }
        />
      )}

      {dept && (
        <>
          <Card
            style={{
              borderRadius: 10,
              border: '1px solid #CBD5E1',
              background: 'linear-gradient(135deg, #F8FAFC 0%, #EFF6FF 100%)',
            }}
            title={
              <Space wrap>
                <span style={{ fontSize: 18, fontWeight: 700, color: '#173B5B' }}>
                  {getDepartmentLabel(dept.name)}
                </span>
                <Tag color="blue">{DEPT_TYPE_LABELS[dept.type] ?? getDepartmentLabel(dept.type)}</Tag>
                {dept.code &&
                  getDepartmentLabel(dept.code) !== getDepartmentLabel(dept.name) && (
                    <Tag color="geekblue">{getDepartmentLabel(dept.code)}</Tag>
                  )}
                <Tag color="cyan">{dept.memberCount} thành viên</Tag>
              </Space>
            }
            extra={
              <Space wrap>
                {dept.permissions.canEditInfo && (
                  <Button
                    size="small"
                    icon={<Edit3 size={14} />}
                    onClick={() => {
                      infoForm.setFieldsValue({
                        description: dept.description ?? '',
                        contactEmail: dept.contactEmail ?? '',
                        contactPhone: dept.contactPhone ?? '',
                      });
                      setInfoModalOpen(true);
                    }}
                  >
                    Cập nhật thông tin tổ
                  </Button>
                )}
                {dept.permissions.canManageMembers && (
                  <Button
                    size="small"
                    type="primary"
                    ghost
                    icon={<Users size={14} />}
                    onClick={() => {
                      const map: Record<number, DeptMemberRoleCode> = {};
                      for (const m of dept.members) {
                        map[m.userId] = m.roleInDept;
                      }
                      setEditableRoles(map);
                      setMembersModalOpen(true);
                    }}
                  >
                    Phân công Tổ trưởng / Tổ phó
                  </Button>
                )}
              </Space>
            }
          >
            <Descriptions size="small" column={{ xs: 1, sm: 2, md: 3 }}>
              <Descriptions.Item label="Tổ trưởng">
                {dept.head ? <strong>{dept.head.fullName}</strong> : 'Chưa bổ nhiệm'}
              </Descriptions.Item>
              <Descriptions.Item label="Tổ phó">
                {dept.deputies && dept.deputies.length > 0
                  ? dept.deputies.map((d) => d.fullName).join(', ')
                  : '—'}
              </Descriptions.Item>
              <Descriptions.Item label="Liên hệ tổ">
                {[dept.contactEmail, dept.contactPhone].filter(Boolean).join(' · ') || '—'}
              </Descriptions.Item>
              {dept.description && (
                <Descriptions.Item label="Chức năng & Nhiệm vụ" span={3}>
                  {getDepartmentLabel(dept.description)}
                </Descriptions.Item>
              )}
            </Descriptions>
          </Card>

          <Tabs
            activeKey={requestedTab}
            onChange={handleTabChange}
            destroyOnHidden
            items={[
              {
                key: 'overview',
                label: `Thành viên tổ (${dept.members.length})`,
                children: (
                  <Card style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}>
                    <Table<DepartmentMemberItem>
                      rowKey="userId"
                      size="small"
                      pagination={false}
                      scroll={{ x: 780 }}
                      dataSource={dept.members}
                      columns={[
                        {
                          title: 'Mã cán bộ',
                          dataIndex: 'staffCode',
                          width: 120,
                          render: (code: string | null) => (code ? <code>{code}</code> : '—'),
                        },
                        {
                          title: 'Họ và tên giáo viên',
                          dataIndex: 'fullName',
                          render: (name: string, r) => (
                            <Link
                              to={`/portal/ho-so-can-bo/${r.userId}`}
                              style={{ fontWeight: 600, color: '#173B5B' }}
                            >
                              {name}
                            </Link>
                          ),
                        },
                        {
                          title: 'Vai trò trong tổ',
                          dataIndex: 'roleInDept',
                          width: 175,
                          render: (role: DeptMemberRoleCode) => (
                            <Tag color={DEPT_MEMBER_ROLE_COLORS[role] ?? 'default'}>
                              {DEPT_MEMBER_ROLE_LABELS[role] ?? role}
                            </Tag>
                          ),
                        },
                        {
                          title: 'Môn giảng dạy chính',
                          dataIndex: 'mainSubjectName',
                          width: 170,
                          render: (subj: string | null, r) =>
                            getSubjectLabel(subj || r.mainSubjectId),
                        },
                        {
                          title: 'Email công vụ',
                          dataIndex: 'email',
                          render: (em: string | null) => em || '—',
                        },
                        {
                          title: 'Điện thoại',
                          dataIndex: 'phone',
                          width: 135,
                          render: (ph: string | null) => (ph ? <code>{ph}</code> : '—'),
                        },
                      ]}
                    />
                  </Card>
                ),
              },
              {
                key: 'assignments',
                label: 'Phân công giảng dạy của tổ',
                children: (
                  <Card
                    style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}
                    extra={
                      <Select
                        aria-label="Lọc học kỳ phân công giảng dạy"
                        allowClear
                        placeholder="Cả năm học"
                        style={{ width: 190 }}
                        value={selectedTermId}
                        onChange={setSelectedTermId}
                        options={(termsQuery.data ?? []).map((t) => ({
                          value: t.id,
                          label: t.name,
                        }))}
                      />
                    }
                  >
                    {assignmentsQuery.error ? (
                      <Alert
                        type="error"
                        showIcon
                        message={(assignmentsQuery.error as Error).message}
                      />
                    ) : (assignmentsQuery.data?.length ?? 0) === 0 && !assignmentsQuery.isLoading ? (
                      <Empty description="Chưa có phân công giảng dạy của tổ trong năm học này." />
                    ) : (
                      <Table<DepartmentAssignmentItem>
                        rowKey="assignmentId"
                        size="small"
                        loading={assignmentsQuery.isLoading}
                        pagination={{ pageSize: 15, showSizeChanger: false }}
                        scroll={{ x: 720 }}
                        dataSource={assignmentsQuery.data ?? []}
                        columns={[
                          {
                            title: 'Lớp',
                            dataIndex: 'className',
                            width: 110,
                            render: (cls: string) => <Tag color="geekblue">{cls}</Tag>,
                          },
                          { title: 'Khối', dataIndex: 'gradeLevel', width: 90 },
                          {
                            title: 'Môn học',
                            dataIndex: 'subjectName',
                            width: 180,
                            render: (subj: string | null, r) =>
                              getSubjectLabel(subj || r.subjectId),
                          },
                          {
                            title: 'Giáo viên phụ trách',
                            dataIndex: 'teacherName',
                            render: (t: string) => <strong>{t}</strong>,
                          },
                          {
                            title: 'Số tiết / tuần',
                            dataIndex: 'periodsPerWeek',
                            width: 130,
                            align: 'center',
                          },
                          {
                            title: 'Học kỳ',
                            dataIndex: 'termName',
                            width: 160,
                            render: (v: string | null) => v || 'Cả năm',
                          },
                        ]}
                      />
                    )}
                  </Card>
                ),
              },
              {
                key: 'plans',
                label: 'Kế hoạch dạy học & Sinh hoạt',
                children: (
                  <DeptPlansPanel
                    deptId={dept.id}
                    academicYearId={activeYearId}
                    permissions={dept.permissions}
                  />
                ),
              },
              {
                key: 'meetings',
                label: 'Lịch họp, Biên bản & Điểm danh',
                children: (
                  <DeptMeetingsPanel
                    deptId={dept.id}
                    members={dept.members}
                    permissions={dept.permissions}
                  />
                ),
              },
              {
                key: 'report',
                label: 'Báo cáo tổng hợp tổ',
                children: <DeptReportPanel deptId={dept.id} academicYearId={activeYearId} />,
              },
            ]}
          />

          {/* Modal sửa thông tin liên hệ tổ */}
          <Modal
            open={infoModalOpen}
            title={`Cập nhật thông tin — ${getDepartmentLabel(dept.name)}`}
            onCancel={() => {
              if (!updateInfoMutation.isPending) setInfoModalOpen(false);
            }}
            onOk={() => infoForm.submit()}
            confirmLoading={updateInfoMutation.isPending}
            okText="Lưu thông tin"
            cancelText="Hủy"
            destroyOnHidden
          >
            {updateInfoMutation.error && (
              <Alert
                type="error"
                showIcon
                style={{ marginBottom: 12 }}
                message={(updateInfoMutation.error as Error).message}
              />
            )}
            <Form
              form={infoForm}
              layout="vertical"
              onFinish={(values) => {
                if (updateInfoMutation.isPending) return;
                updateInfoMutation.mutate(values);
              }}
            >
              <Form.Item name="description" label="Mô tả chức năng / nhiệm vụ chuyên môn">
                <Input.TextArea rows={3} maxLength={1000} />
              </Form.Item>
              <Form.Item name="contactEmail" label="Email liên hệ tổ">
                <Input type="email" maxLength={160} />
              </Form.Item>
              <Form.Item name="contactPhone" label="Điện thoại liên hệ">
                <Input maxLength={32} />
              </Form.Item>
            </Form>
          </Modal>

          {/* Modal phân công Tổ trưởng / Tổ phó */}
          <Modal
            open={membersModalOpen}
            title={`Cơ cấu vai trò thành viên — ${getDepartmentLabel(dept.name)}`}
            width={680}
            onCancel={() => {
              if (!updateMembersMutation.isPending) setMembersModalOpen(false);
            }}
            onOk={() => {
              if (updateMembersMutation.isPending) return;
              updateMembersMutation.mutate();
            }}
            confirmLoading={updateMembersMutation.isPending}
            okText="Lưu cơ cấu tổ"
            cancelText="Hủy"
            destroyOnHidden
          >
            {updateMembersMutation.error && (
              <Alert
                type="error"
                showIcon
                style={{ marginBottom: 12 }}
                message={(updateMembersMutation.error as Error).message}
              />
            )}
            <Alert
              type="info"
              showIcon
              style={{ marginBottom: 12 }}
              message="Mỗi Tổ chuyên môn có tối đa 01 Tổ trưởng (HEAD), các Tổ phó (DEPUTY) và Thành viên (MEMBER)."
            />
            <Table<DepartmentMemberItem>
              rowKey="userId"
              size="small"
              pagination={false}
              scroll={{ x: 620 }}
              dataSource={dept.members}
              columns={[
                { title: 'Mã CB', dataIndex: 'staffCode', width: 110 },
                { title: 'Họ và tên', dataIndex: 'fullName' },
                {
                  title: 'Môn chính',
                  dataIndex: 'mainSubjectName',
                  width: 140,
                  render: (subj: string | null, r) => getSubjectLabel(subj || r.mainSubjectId),
                },
                {
                  title: 'Vai trò trong tổ',
                  key: 'role',
                  width: 210,
                  render: (_, m) => (
                    <Select<DeptMemberRoleCode>
                      size="small"
                      style={{ width: 190 }}
                      value={editableRoles[m.userId] ?? m.roleInDept}
                      onChange={(val) =>
                        setEditableRoles((prev) => ({
                          ...prev,
                          [m.userId]: val,
                        }))
                      }
                      options={(
                        Object.entries(DEPT_MEMBER_ROLE_LABELS) as Array<
                          [DeptMemberRoleCode, string]
                        >
                      ).map(([value, label]) => ({ value, label }))}
                    />
                  ),
                },
              ]}
            />
          </Modal>
        </>
      )}
    </Space>
  );
};
