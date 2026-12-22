import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Col,
  Descriptions,
  Form,
  Input,
  Modal,
  Popconfirm,
  Row,
  Select,
  Space,
  Switch,
  Table,
  Tabs,
  Tag,
  Typography,
  message,
} from 'antd';
import {
  CheckCircle2,
  KeyRound,
  Link2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { academicApi } from '@/api/academic';
import { useAuth } from '@/context/useAuth';
import { taiKhoanHsPhApi } from './api';
import { StudentFamilyExcelPanel } from './StudentFamilyExcelPanel';
import {
  ACTIVATION_STATUS_COLORS,
  CHANNEL_LABELS,
  ENROLLMENT_STATUS_LABELS,
  LINK_STATUS_COLORS,
  LINK_STATUS_LABELS,
  RELATIONSHIP_OPTIONS,
  formatActivationStatus,
  formatDateTimeVn,
  formatDateVn,
  formatLinkSource,
  formatRelationship,
  isValidVietnamPhone,
  normalizeVietnamPhoneInput,
  todayIsoVietnam,
} from './labels';
import type {
  GuardianAccountRowDto,
  GuardianRelationship,
  M13GuardianLinkDto,
  ResendActivationResultDto,
  StudentAccountRowDto,
  UpsertGuardianAccountRequest,
  UpsertStudentWithFamilyRequest,
} from './types';

interface StudentFormValues {
  studentCode?: string;
  lastName: string;
  middleName?: string;
  firstName: string;
  dateOfBirth: string;
  gender: 'NAM' | 'NU';
  ethnicity?: string;
  address?: string;
  classId: number;
  fatherFullName?: string;
  fatherPhone?: string;
  fatherEmail?: string;
  motherFullName?: string;
  motherPhone?: string;
  motherEmail?: string;
  otherFullName?: string;
  otherPhone?: string;
  otherEmail?: string;
  sendActivation?: boolean;
}

const phoneValidator = (_: unknown, value?: string) => {
  if (!value || !value.trim()) return Promise.resolve();
  if (!isValidVietnamPhone(value)) {
    return Promise.reject(new Error('SĐT phải gồm 10 chữ số bắt đầu bằng 0 (vd: 0900123456)'));
  }
  return Promise.resolve();
};

function splitFullName(fullName: string): { lastName: string; middleName: string; firstName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return { lastName: parts[0] ?? '', middleName: '', firstName: parts[0] ?? '' };
  if (parts.length === 2) return { lastName: parts[0], middleName: '', firstName: parts[1] };
  return {
    lastName: parts[0],
    middleName: parts.slice(1, -1).join(' '),
    firstName: parts[parts.length - 1],
  };
}

export const StudentParentAccountsPage: React.FC = () => {
  const { user, hasAnyRole } = useAuth();
  const queryClient = useQueryClient();

  const isRegistrarOrBgh = hasAnyRole([
    'principal',
    'hieu_truong',
    'pho_hieu_truong',
    'giao_vu',
  ]);
  const isHomeroomTeacher = hasAnyRole(['gv_chunhiem']);
  const canAccess = isRegistrarOrBgh || isHomeroomTeacher;

  // Năm học & Lớp học
  const yearsQuery = useQuery({
    queryKey: ['academic', 'years'],
    queryFn: academicApi.years,
    enabled: canAccess,
  });
  const [selectedYearId, setSelectedYearId] = useState<number | undefined>(undefined);
  const yearId =
    selectedYearId ?? yearsQuery.data?.find((y) => y.isCurrent)?.id ?? yearsQuery.data?.[0]?.id;

  const classesQuery = useQuery({
    queryKey: ['academic', 'classes', yearId],
    queryFn: () => academicApi.classes({ academicYearId: yearId, size: 100 }),
    enabled: canAccess && !!yearId,
  });

  const allClasses = useMemo(() => classesQuery.data?.items ?? [], [classesQuery.data?.items]);
  const homeroomClassIds = useMemo(() => {
    const ids = new Set<number>();
    for (const g of user?.grants ?? []) {
      if (g.roleId === 'gv_chunhiem' && g.scopeType === 'CLASS' && /^\d+$/.test(g.scopeId)) {
        ids.add(Number(g.scopeId));
      }
    }
    for (const c of allClasses) {
      if (user?.id && c.homeroomTeacherId === user.id) {
        ids.add(c.id);
      }
    }
    return ids;
  }, [allClasses, user]);

  const visibleClasses = useMemo(() => {
    if (isRegistrarOrBgh) return allClasses;
    if (homeroomClassIds.size > 0) {
      return allClasses.filter((c) => homeroomClassIds.has(c.id));
    }
    return allClasses;
  }, [allClasses, homeroomClassIds, isRegistrarOrBgh]);

  // === State: Tab Học sinh ===
  const [studentPage, setStudentPage] = useState(1);
  const [studentSearch, setStudentSearch] = useState('');
  const [studentClassFilter, setStudentClassFilter] = useState<number | undefined>();
  const [studentGradeFilter, setStudentGradeFilter] = useState<number | undefined>();
  const [studentActivationFilter, setStudentActivationFilter] = useState<string>('ALL');
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<StudentAccountRowDto | null>(null);
  const [studentForm] = Form.useForm<StudentFormValues>();

  // === State: Tab Phụ huynh ===
  const [guardianPage, setGuardianPage] = useState(1);
  const [guardianSearch, setGuardianSearch] = useState('');
  const [guardianClassFilter, setGuardianClassFilter] = useState<number | undefined>();
  const [guardianActivationFilter, setGuardianActivationFilter] = useState<string>('ALL');
  const [onlyMultiChild, setOnlyMultiChild] = useState(false);
  const [guardianModalOpen, setGuardianModalOpen] = useState(false);
  const [editingGuardian, setEditingGuardian] = useState<GuardianAccountRowDto | null>(null);
  const [guardianForm] = Form.useForm<UpsertGuardianAccountRequest>();

  // === State: Gắn / gỡ liên kết thủ công ===
  const [linkModalGuardian, setLinkModalGuardian] = useState<GuardianAccountRowDto | null>(null);
  const [manualLinkForm] = Form.useForm<{
    guardianUserId: number;
    studentId: number;
    relationship: GuardianRelationship;
    note?: string;
  }>();
  const [removeReason, setRemoveReason] = useState('Điều chỉnh hồ sơ gia đình theo đề nghị phụ huynh');

  // === State: Cấp lại mã kích hoạt ===
  const [activationResult, setActivationResult] = useState<ResendActivationResultDto | null>(null);

  // === State: Tab Duyệt liên kết PH (GVCN + Giáo vụ) ===
  const [linkStatusFilter, setLinkStatusFilter] = useState<string>('PENDING');
  const [linkClassFilter, setLinkClassFilter] = useState<number | undefined>(undefined);
  const [verifyingLink, setVerifyingLink] = useState<M13GuardianLinkDto | null>(null);
  const [verifyForm] = Form.useForm<{ status: 'VERIFIED' | 'REJECTED'; verificationNotes: string }>();

  // Queries
  const studentsQuery = useQuery({
    queryKey: [
      'm13',
      'students',
      yearId,
      studentClassFilter,
      studentGradeFilter,
      studentSearch,
      studentActivationFilter,
      studentPage,
    ],
    queryFn: () =>
      taiKhoanHsPhApi.listStudentAccounts({
        academicYearId: yearId,
        classId: studentClassFilter,
        gradeLevel: studentGradeFilter,
        q: studentSearch,
        activationStatus: studentActivationFilter,
        page: studentPage,
        size: 20,
      }),
    enabled: isRegistrarOrBgh && !!yearId,
  });

  const guardiansQuery = useQuery({
    queryKey: [
      'm13',
      'guardians',
      guardianSearch,
      guardianClassFilter,
      guardianActivationFilter,
      onlyMultiChild,
      guardianPage,
    ],
    queryFn: () =>
      taiKhoanHsPhApi.listGuardianAccounts({
        q: guardianSearch,
        classId: guardianClassFilter,
        activationStatus: guardianActivationFilter,
        onlyMultiChild,
        page: guardianPage,
        size: 20,
      }),
    enabled: isRegistrarOrBgh,
  });

  const linksQuery = useQuery({
    queryKey: ['m13', 'guardian-links', linkStatusFilter, linkClassFilter],
    queryFn: () =>
      taiKhoanHsPhApi.listGuardianLinks({
        status: linkStatusFilter,
        classId: linkClassFilter,
      }),
    enabled: canAccess,
  });

  // Mutations
  const saveStudentMutation = useMutation({
    mutationFn: (values: StudentFormValues) => {
      const payload: UpsertStudentWithFamilyRequest = {
        studentCode: values.studentCode?.trim() || undefined,
        lastName: values.lastName.trim(),
        middleName: values.middleName?.trim() || '',
        firstName: values.firstName.trim(),
        dateOfBirth: values.dateOfBirth,
        gender: values.gender,
        ethnicity: values.ethnicity?.trim() || 'Kinh',
        address: values.address?.trim() || undefined,
        academicYearId: yearId!,
        classId: values.classId,
        father:
          values.fatherFullName?.trim() || values.fatherPhone?.trim()
            ? {
                fullName: (values.fatherFullName ?? '').trim(),
                phone: normalizeVietnamPhoneInput(values.fatherPhone ?? ''),
                email: values.fatherEmail?.trim() || undefined,
              }
            : null,
        mother:
          values.motherFullName?.trim() || values.motherPhone?.trim()
            ? {
                fullName: (values.motherFullName ?? '').trim(),
                phone: normalizeVietnamPhoneInput(values.motherPhone ?? ''),
                email: values.motherEmail?.trim() || undefined,
              }
            : null,
        otherGuardian:
          values.otherFullName?.trim() || values.otherPhone?.trim()
            ? {
                fullName: (values.otherFullName ?? '').trim(),
                phone: normalizeVietnamPhoneInput(values.otherPhone ?? ''),
                email: values.otherEmail?.trim() || undefined,
              }
            : null,
        sendActivation: values.sendActivation ?? true,
      };
      return editingStudent
        ? taiKhoanHsPhApi.updateStudentAccount(editingStudent.studentId, payload)
        : taiKhoanHsPhApi.createStudentAccount(payload);
    },
    onSuccess: () => {
      setStudentModalOpen(false);
      setEditingStudent(null);
      studentForm.resetFields();
      void queryClient.invalidateQueries({ queryKey: ['m13'] });
      void queryClient.invalidateQueries({ queryKey: ['academic'] });
      void message.success(
        editingStudent
          ? 'Đã cập nhật hồ sơ học sinh & thông tin gia đình.'
          : 'Đã tạo học sinh, tài khoản đăng nhập bằng Mã HS và đồng bộ tài khoản phụ huynh.'
      );
    },
    onError: (err: Error) => {
      void message.error(err.message);
    },
  });

  const saveGuardianMutation = useMutation({
    mutationFn: (values: UpsertGuardianAccountRequest) => {
      const payload: UpsertGuardianAccountRequest = {
        fullName: values.fullName.trim(),
        phone: normalizeVietnamPhoneInput(values.phone),
        email: values.email?.trim() || undefined,
        address: values.address?.trim() || undefined,
        sendActivation: values.sendActivation ?? true,
      };
      return editingGuardian
        ? taiKhoanHsPhApi.updateGuardianAccount(editingGuardian.userId, payload)
        : taiKhoanHsPhApi.createGuardianAccount(payload);
    },
    onSuccess: () => {
      setGuardianModalOpen(false);
      setEditingGuardian(null);
      guardianForm.resetFields();
      void queryClient.invalidateQueries({ queryKey: ['m13'] });
      void message.success(
        editingGuardian
          ? 'Đã cập nhật thông tin tài khoản phụ huynh.'
          : 'Đã tạo tài khoản phụ huynh đăng nhập bằng số điện thoại.'
      );
    },
    onError: (err: Error) => {
      void message.error(err.message);
    },
  });

  const manualLinkMutation = useMutation({
    mutationFn: (values: {
      guardianUserId: number;
      studentId: number;
      relationship: GuardianRelationship;
      note?: string;
    }) => taiKhoanHsPhApi.createManualLink(values),
    onSuccess: () => {
      setLinkModalGuardian(null);
      manualLinkForm.resetFields();
      void queryClient.invalidateQueries({ queryKey: ['m13'] });
      void message.success('Đã gắn liên kết Phụ huynh — Học sinh ở trạng thái Đã xác nhận.');
    },
    onError: (err: Error) => {
      void message.error(err.message);
    },
  });

  const removeLinkMutation = useMutation({
    mutationFn: ({ linkId, reason }: { linkId: number; reason?: string }) =>
      taiKhoanHsPhApi.removeManualLink(linkId, reason),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['m13'] });
      void message.success('Đã gỡ liên kết Phụ huynh — Học sinh và ghi nhật ký kiểm toán.');
    },
    onError: (err: Error) => {
      void message.error(err.message);
    },
  });

  const resendActivationMutation = useMutation({
    mutationFn: (userId: number) => taiKhoanHsPhApi.resendActivation(userId),
    onSuccess: (res) => {
      setActivationResult(res);
      void queryClient.invalidateQueries({ queryKey: ['m13'] });
      void message.success(`Đã cấp lại mã kích hoạt mới cho ${res.loginName}.`);
    },
    onError: (err: Error) => {
      void message.error(err.message);
    },
  });

  const verifyLinkMutation = useMutation({
    mutationFn: (values: { status: 'VERIFIED' | 'REJECTED'; verificationNotes: string }) =>
      taiKhoanHsPhApi.verifyGuardianLink(
        verifyingLink!.id,
        values.status,
        values.verificationNotes
      ),
    onSuccess: (_, vars) => {
      setVerifyingLink(null);
      verifyForm.resetFields();
      void queryClient.invalidateQueries({ queryKey: ['m13'] });
      void queryClient.invalidateQueries({ queryKey: ['academic'] });
      void message.success(
        vars.status === 'VERIFIED'
          ? 'Đã xác nhận liên kết phụ huynh — học sinh.'
          : 'Đã từ chối yêu cầu liên kết.'
      );
    },
    onError: (err: Error) => {
      void message.error(err.message);
    },
  });

  const openCreateStudent = () => {
    setEditingStudent(null);
    studentForm.resetFields();
    studentForm.setFieldsValue({
      gender: 'NAM',
      ethnicity: 'Kinh',
      classId: studentClassFilter ?? visibleClasses[0]?.id,
      sendActivation: true,
    });
    setStudentModalOpen(true);
  };

  const openEditStudent = (row: StudentAccountRowDto) => {
    setEditingStudent(row);
    const fallbackSplit = splitFullName(row.fullName);
    const father = row.familyMembers.find((m) => m.relation === 'FATHER');
    const mother = row.familyMembers.find((m) => m.relation === 'MOTHER');
    const other = row.familyMembers.find(
      (m) => m.relation !== 'FATHER' && m.relation !== 'MOTHER'
    );
    studentForm.setFieldsValue({
      studentCode: row.studentCode,
      lastName: row.lastName ?? fallbackSplit.lastName,
      middleName: row.middleName ?? fallbackSplit.middleName,
      firstName: row.firstName ?? fallbackSplit.firstName,
      dateOfBirth: row.dateOfBirth,
      gender: row.gender === 'NU' ? 'NU' : 'NAM',
      ethnicity: row.ethnicity ?? 'Kinh',
      address: row.address ?? '',
      classId: row.classId ?? visibleClasses[0]?.id,
      fatherFullName: father?.fullName ?? '',
      fatherPhone: father?.phone ?? '',
      fatherEmail: father?.email ?? '',
      motherFullName: mother?.fullName ?? '',
      motherPhone: mother?.phone ?? '',
      motherEmail: mother?.email ?? '',
      otherFullName: other?.fullName ?? '',
      otherPhone: other?.phone ?? '',
      otherEmail: other?.email ?? '',
      sendActivation: false,
    });
    setStudentModalOpen(true);
  };

  const openCreateGuardian = () => {
    setEditingGuardian(null);
    guardianForm.resetFields();
    guardianForm.setFieldsValue({ sendActivation: true });
    setGuardianModalOpen(true);
  };

  const openEditGuardian = (row: GuardianAccountRowDto) => {
    setEditingGuardian(row);
    guardianForm.setFieldsValue({
      fullName: row.fullName,
      phone: row.phone ?? row.loginName,
      email: row.email ?? '',
      address: row.address ?? '',
      sendActivation: false,
    });
    setGuardianModalOpen(true);
  };

  if (!canAccess) {
    return (
      <Alert
        type="warning"
        showIcon
        message="Không có quyền truy cập quản lý tài khoản Học sinh & Phụ huynh"
        description="Phân hệ này dành cho Ban Giám hiệu, Giáo vụ (quản lý toàn trường) và Giáo viên chủ nhiệm (xác nhận liên kết & bàn giao tài khoản lớp mình chủ nhiệm)."
      />
    );
  }

  const studentOptionsForLink = (studentsQuery.data?.items ?? []).map((s) => ({
    value: s.studentId,
    label: `${s.studentCode} — ${s.fullName} (${s.className ?? 'Chưa xếp lớp'})`,
  }));

  const verifyLinksPanel = (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Card
        title={
          <Space>
            <ShieldCheck size={18} color="#173B5B" />
            <span>
              {isRegistrarOrBgh
                ? 'Yêu cầu liên kết Phụ huynh — Học sinh (toàn trường)'
                : 'Xác nhận liên kết Phụ huynh lớp chủ nhiệm'}
            </span>
          </Space>
        }
        extra={
          <Space wrap>
            <Select
              aria-label="Lọc trạng thái liên kết"
              style={{ width: 170 }}
              value={linkStatusFilter}
              onChange={setLinkStatusFilter}
              options={[
                { value: 'PENDING', label: 'Chờ xác nhận' },
                { value: 'VERIFIED', label: 'Đã xác nhận' },
                { value: 'REJECTED', label: 'Từ chối' },
                { value: 'ALL', label: 'Tất cả trạng thái' },
              ]}
            />
            {visibleClasses.length > 0 && (
              <Select
                aria-label="Lọc lớp yêu cầu liên kết"
                allowClear
                placeholder="Tất cả lớp"
                style={{ width: 140 }}
                value={linkClassFilter}
                onChange={setLinkClassFilter}
                options={visibleClasses.map((c) => ({ value: c.id, label: c.name }))}
              />
            )}
          </Space>
        }
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message={
            isRegistrarOrBgh
              ? 'Phụ huynh tự đăng ký bằng SĐT chưa có trong hồ sơ gia đình sẽ vào hàng chờ này để GVCN lớp hoặc Giáo vụ đối chiếu trước khi mở quyền xem điểm/chuyên cần.'
              : 'Bạn chỉ xem và xác nhận các yêu cầu liên kết của học sinh thuộc lớp mình chủ nhiệm.'
          }
        />

        {linksQuery.error && (
          <Alert
            type="error"
            showIcon
            style={{ marginBottom: 16 }}
            message={(linksQuery.error as Error).message}
          />
        )}

        <Table<M13GuardianLinkDto>
          rowKey="id"
          loading={linksQuery.isPending}
          dataSource={linksQuery.data ?? []}
          scroll={{ x: 860 }}
          pagination={{ pageSize: 15, showSizeChanger: false }}
          locale={{ emptyText: 'Không có yêu cầu liên kết nào phù hợp bộ lọc' }}
          columns={[
            {
              title: 'Phụ huynh & SĐT',
              render: (_, r) => (
                <div>
                  <div style={{ fontWeight: 600 }}>{r.guardianName}</div>
                  <div style={{ fontSize: 12, color: '#64748B' }}>
                    {r.guardianPhone || '—'}
                    {r.guardianEmail ? ` · ${r.guardianEmail}` : ''}
                  </div>
                </div>
              ),
            },
            {
              title: 'Học sinh & Lớp',
              render: (_, r) => (
                <div>
                  <div style={{ fontWeight: 600 }}>
                    {r.studentCode ? `${r.studentCode} — ` : ''}
                    {r.studentName || '—'}
                  </div>
                  <div style={{ fontSize: 12, color: '#64748B' }}>
                    Lớp: {r.className || '—'}
                  </div>
                </div>
              ),
            },
            {
              title: 'Quan hệ',
              render: (_, r) => formatRelationship(r.relationship),
            },
            {
              title: 'Nguồn & Đối chiếu',
              render: (_, r) => (
                <Space direction="vertical" size={2}>
                  <span style={{ fontSize: 12 }}>{formatLinkSource(r.source)}</span>
                  <Tag color={r.inFamilyRecord ? 'green' : 'orange'}>
                    {r.inFamilyRecord ? 'Khớp hồ sơ gia đình' : 'Ngoài hồ sơ gia đình'}
                  </Tag>
                </Space>
              ),
            },
            {
              title: 'Trạng thái',
              render: (_, r) => (
                <Tag color={LINK_STATUS_COLORS[r.status] ?? 'default'}>
                  {LINK_STATUS_LABELS[r.status] ?? r.status}
                </Tag>
              ),
            },
            {
              title: 'Ghi chú',
              dataIndex: 'verificationNotes',
              render: (v: string | null) => v || '—',
            },
            {
              title: 'Thao tác',
              render: (_, r) =>
                r.status === 'PENDING' ? (
                  <Space>
                    <Button
                      size="small"
                      type="primary"
                      onClick={() => {
                        setVerifyingLink(r);
                        verifyForm.setFieldsValue({
                          status: 'VERIFIED',
                          verificationNotes: `Đã đối chiếu sổ liên lạc lớp ${r.className ?? ''}`.trim(),
                        });
                      }}
                    >
                      Xác nhận
                    </Button>
                    <Button
                      size="small"
                      danger
                      onClick={() => {
                        setVerifyingLink(r);
                        verifyForm.setFieldsValue({
                          status: 'REJECTED',
                          verificationNotes: '',
                        });
                      }}
                    >
                      Từ chối
                    </Button>
                  </Space>
                ) : (
                  '—'
                ),
            },
          ]}
        />
      </Card>
    </Space>
  );

  const tabItems = isRegistrarOrBgh
    ? [
        {
          key: 'students',
          label: 'Tài khoản Học sinh & Gia đình',
          children: (
            <Card
              title="Danh sách tài khoản Học sinh (đăng nhập bằng Mã HS)"
              extra={
                <Button type="primary" icon={<UserPlus size={15} />} onClick={openCreateStudent}>
                  Thêm học sinh & gia đình
                </Button>
              }
            >
              <Space wrap style={{ marginBottom: 16 }}>
                <Input.Search
                  aria-label="Tìm học sinh hoặc SĐT phụ huynh"
                  placeholder="Mã HS, họ tên, SĐT phụ huynh…"
                  allowClear
                  style={{ width: 250 }}
                  onSearch={(val) => {
                    setStudentSearch(val);
                    setStudentPage(1);
                  }}
                />
                <Select
                  aria-label="Lọc lớp học sinh"
                  allowClear
                  placeholder="Lớp"
                  style={{ width: 130 }}
                  value={studentClassFilter}
                  onChange={(v) => {
                    setStudentClassFilter(v);
                    setStudentPage(1);
                  }}
                  options={allClasses.map((c) => ({ value: c.id, label: c.name }))}
                />
                <Select
                  aria-label="Lọc khối học sinh"
                  allowClear
                  placeholder="Khối"
                  style={{ width: 105 }}
                  value={studentGradeFilter}
                  onChange={(v) => {
                    setStudentGradeFilter(v);
                    setStudentPage(1);
                  }}
                  options={[10, 11, 12].map((g) => ({ value: g, label: `Khối ${g}` }))}
                />
                <Select
                  aria-label="Lọc trạng thái kích hoạt học sinh"
                  style={{ width: 170 }}
                  value={studentActivationFilter}
                  onChange={(v) => {
                    setStudentActivationFilter(v);
                    setStudentPage(1);
                  }}
                  options={[
                    { value: 'ALL', label: 'Mọi trạng thái' },
                    { value: 'ACTIVE', label: 'Đã kích hoạt' },
                    { value: 'PENDING_ACTIVATION', label: 'Chưa kích hoạt' },
                    { value: 'LOCKED', label: 'Đang khóa' },
                  ]}
                />
              </Space>

              {studentsQuery.error && (
                <Alert
                  type="error"
                  showIcon
                  style={{ marginBottom: 16 }}
                  message={(studentsQuery.error as Error).message}
                />
              )}

              <Table<StudentAccountRowDto>
                rowKey="studentId"
                loading={studentsQuery.isPending}
                dataSource={studentsQuery.data?.items ?? []}
                scroll={{ x: 960 }}
                pagination={{
                  current: studentPage,
                  pageSize: 20,
                  total: studentsQuery.data?.meta.totalElements,
                  showSizeChanger: false,
                  onChange: setStudentPage,
                }}
                columns={[
                  {
                    title: 'Mã HS / Đăng nhập',
                    render: (_, r) => (
                      <div>
                        <strong>{r.loginName || r.studentCode}</strong>
                        <div style={{ fontSize: 12, color: '#64748B' }}>
                          {ENROLLMENT_STATUS_LABELS[r.enrollmentStatus] ?? r.enrollmentStatus}
                        </div>
                      </div>
                    ),
                  },
                  {
                    title: 'Họ tên & Ngày sinh',
                    render: (_, r) => (
                      <div>
                        <div style={{ fontWeight: 600 }}>{r.fullName}</div>
                        <div style={{ fontSize: 12, color: '#64748B' }}>
                          {formatDateVn(r.dateOfBirth)}
                        </div>
                      </div>
                    ),
                  },
                  {
                    title: 'Lớp',
                    dataIndex: 'className',
                    render: (v: string | null) => v || '—',
                  },
                  {
                    title: 'Gia đình & Phụ huynh liên kết',
                    render: (_, r) => (
                      <Space direction="vertical" size={2}>
                        {r.familyMembers.length === 0 ? (
                          <span style={{ color: '#94A3B8', fontSize: 12 }}>Chưa khai báo</span>
                        ) : (
                          r.familyMembers.map((m, idx) => (
                            <div key={m.id ?? idx} style={{ fontSize: 12 }}>
                              <strong>{formatRelationship(m.relation)}:</strong> {m.fullName}
                              {m.phone ? ` (${m.phone})` : ''}
                            </div>
                          ))
                        )}
                        <div>
                          <Tag color="green">{r.verifiedGuardianCount} đã xác nhận</Tag>
                          {r.pendingGuardianCount > 0 && (
                            <Tag color="gold">{r.pendingGuardianCount} chờ duyệt</Tag>
                          )}
                        </div>
                      </Space>
                    ),
                  },
                  {
                    title: 'Kích hoạt',
                    render: (_, r) => (
                      <Tag color={ACTIVATION_STATUS_COLORS[r.activationStatus] ?? 'default'}>
                        {formatActivationStatus(r.activationStatus)}
                      </Tag>
                    ),
                  },
                  {
                    title: 'Thao tác',
                    render: (_, r) => {
                      const targetUserId = r.userId ?? r.studentId;
                      return (
                        <Space wrap>
                          <Button size="small" onClick={() => openEditStudent(r)}>
                            Sửa
                          </Button>
                          <Button
                            size="small"
                            icon={<RefreshCw size={12} />}
                            loading={resendActivationMutation.isPending}
                            onClick={() => resendActivationMutation.mutate(targetUserId)}
                          >
                            Cấp lại kích hoạt
                          </Button>
                        </Space>
                      );
                    },
                  },
                ]}
              />
            </Card>
          ),
        },
        {
          key: 'guardians',
          label: 'Tài khoản Phụ huynh & Liên kết',
          children: (
            <Card
              title="Danh sách tài khoản Phụ huynh (đăng nhập bằng Số điện thoại)"
              extra={
                <Button type="primary" icon={<Plus size={15} />} onClick={openCreateGuardian}>
                  Thêm tài khoản phụ huynh
                </Button>
              }
            >
              <Space wrap style={{ marginBottom: 16 }}>
                <Input.Search
                  aria-label="Tìm phụ huynh theo SĐT, họ tên hoặc mã con"
                  placeholder="SĐT, họ tên PH, mã/tên con…"
                  allowClear
                  style={{ width: 250 }}
                  onSearch={(val) => {
                    setGuardianSearch(val);
                    setGuardianPage(1);
                  }}
                />
                <Select
                  aria-label="Lọc lớp của con"
                  allowClear
                  placeholder="Lớp của con"
                  style={{ width: 140 }}
                  value={guardianClassFilter}
                  onChange={(v) => {
                    setGuardianClassFilter(v);
                    setGuardianPage(1);
                  }}
                  options={allClasses.map((c) => ({ value: c.id, label: c.name }))}
                />
                <Select
                  aria-label="Lọc trạng thái kích hoạt phụ huynh"
                  style={{ width: 170 }}
                  value={guardianActivationFilter}
                  onChange={(v) => {
                    setGuardianActivationFilter(v);
                    setGuardianPage(1);
                  }}
                  options={[
                    { value: 'ALL', label: 'Mọi trạng thái' },
                    { value: 'ACTIVE', label: 'Đã kích hoạt' },
                    { value: 'PENDING_ACTIVATION', label: 'Chưa kích hoạt' },
                    { value: 'LOCKED', label: 'Đang khóa' },
                  ]}
                />
                <Space>
                  <Switch
                    checked={onlyMultiChild}
                    onChange={(v) => {
                      setOnlyMultiChild(v);
                      setGuardianPage(1);
                    }}
                  />
                  <Typography.Text style={{ fontSize: 13 }}>
                    Chỉ PH có ≥ 2 con (anh/chị em)
                  </Typography.Text>
                </Space>
              </Space>

              {guardiansQuery.error && (
                <Alert
                  type="error"
                  showIcon
                  style={{ marginBottom: 16 }}
                  message={(guardiansQuery.error as Error).message}
                />
              )}

              <Table<GuardianAccountRowDto>
                rowKey="userId"
                loading={guardiansQuery.isPending}
                dataSource={guardiansQuery.data?.items ?? []}
                scroll={{ x: 960 }}
                pagination={{
                  current: guardianPage,
                  pageSize: 20,
                  total: guardiansQuery.data?.meta.totalElements,
                  showSizeChanger: false,
                  onChange: setGuardianPage,
                }}
                columns={[
                  {
                    title: 'SĐT / Tên đăng nhập',
                    render: (_, r) => (
                      <div>
                        <strong>{r.loginName || r.phone}</strong>
                        {r.children.length > 1 && (
                          <div>
                            <Tag color="purple">{r.children.length} con</Tag>
                          </div>
                        )}
                      </div>
                    ),
                  },
                  {
                    title: 'Họ tên & Email',
                    render: (_, r) => (
                      <div>
                        <div style={{ fontWeight: 600 }}>{r.fullName}</div>
                        <div style={{ fontSize: 12, color: '#64748B' }}>{r.email || '—'}</div>
                      </div>
                    ),
                  },
                  {
                    title: 'Các con đang liên kết',
                    render: (_, r) =>
                      r.children.length === 0 ? (
                        <span style={{ color: '#94A3B8', fontSize: 12 }}>Chưa gắn học sinh</span>
                      ) : (
                        <Space direction="vertical" size={4}>
                          {r.children.map((ch) => (
                            <Space key={ch.linkId} size={4} wrap>
                              <Tag color={LINK_STATUS_COLORS[ch.status] ?? 'blue'}>
                                {ch.studentCode} — {ch.studentName}
                                {ch.className ? ` (${ch.className})` : ''} ·{' '}
                                {formatRelationship(ch.relationship)}
                              </Tag>
                              <Popconfirm
                                title="Gỡ liên kết phụ huynh — học sinh này?"
                                description={
                                  <Input
                                    size="small"
                                    placeholder="Lý do gỡ liên kết"
                                    value={removeReason}
                                    onChange={(e) => setRemoveReason(e.target.value)}
                                  />
                                }
                                okText="Gỡ liên kết"
                                cancelText="Hủy"
                                onConfirm={() =>
                                  removeLinkMutation.mutate({
                                    linkId: ch.linkId,
                                    reason: removeReason,
                                  })
                                }
                              >
                                <Button
                                  size="small"
                                  type="text"
                                  danger
                                  icon={<Trash2 size={13} />}
                                  aria-label={`Gỡ liên kết ${ch.studentCode}`}
                                />
                              </Popconfirm>
                            </Space>
                          ))}
                        </Space>
                      ),
                  },
                  {
                    title: 'Kích hoạt',
                    render: (_, r) => (
                      <Tag color={ACTIVATION_STATUS_COLORS[r.activationStatus] ?? 'default'}>
                        {formatActivationStatus(r.activationStatus)}
                      </Tag>
                    ),
                  },
                  {
                    title: 'Thao tác',
                    render: (_, r) => (
                      <Space wrap>
                        <Button size="small" onClick={() => openEditGuardian(r)}>
                          Sửa
                        </Button>
                        <Button
                          size="small"
                          icon={<Link2 size={12} />}
                          onClick={() => {
                            setLinkModalGuardian(r);
                            manualLinkForm.setFieldsValue({
                              guardianUserId: r.userId,
                              relationship: 'MOTHER',
                              note: 'Giáo vụ gắn thủ công theo hồ sơ',
                            });
                          }}
                        >
                          Gắn con
                        </Button>
                        <Button
                          size="small"
                          icon={<RefreshCw size={12} />}
                          loading={resendActivationMutation.isPending}
                          onClick={() => resendActivationMutation.mutate(r.userId)}
                        >
                          Cấp lại kích hoạt
                        </Button>
                      </Space>
                    ),
                  },
                ]}
              />
            </Card>
          ),
        },
        {
          key: 'excel',
          label: 'Nhập / Xuất Excel & Bàn giao GVCN',
          children: (
            <StudentFamilyExcelPanel
              years={yearsQuery.data ?? []}
              selectedYearId={yearId}
              onChangeYear={setSelectedYearId}
              classes={allClasses}
              canBulkImport={true}
            />
          ),
        },
        {
          key: 'links',
          label: 'Duyệt yêu cầu liên kết',
          children: verifyLinksPanel,
        },
      ]
    : [
        {
          key: 'links',
          label: 'Xác nhận liên kết Phụ huynh lớp chủ nhiệm',
          children: verifyLinksPanel,
        },
        {
          key: 'handover',
          label: 'Xuất bảng bàn giao tài khoản lớp',
          children: (
            <StudentFamilyExcelPanel
              years={yearsQuery.data ?? []}
              selectedYearId={yearId}
              onChangeYear={setSelectedYearId}
              classes={visibleClasses}
              canBulkImport={false}
              defaultClassId={visibleClasses[0]?.id}
            />
          ),
        },
      ];

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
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
          <Typography.Title level={2} style={{ margin: '0 0 4px 0', color: '#173B5B' }}>
            <Users size={22} style={{ verticalAlign: 'middle', marginRight: 8 }} />
            Tài khoản Học sinh & Phụ huynh
          </Typography.Title>
          <Typography.Text type="secondary">
            Quản lý tài khoản theo mô hình trường THPT thực tế: học sinh đăng nhập bằng Mã HS, phụ huynh đăng nhập bằng Số điện thoại, nhập Excel hàng loạt và bàn giao kích hoạt an toàn không mật khẩu.
          </Typography.Text>
        </div>

        <Space>
          <Typography.Text strong>Năm học:</Typography.Text>
          <Select
            aria-label="Chọn năm học tài khoản"
            style={{ width: 170 }}
            loading={yearsQuery.isPending}
            value={yearId}
            onChange={(v) => {
              setSelectedYearId(v);
              setStudentPage(1);
            }}
            options={(yearsQuery.data ?? []).map((y) => ({ value: y.id, label: y.name }))}
          />
        </Space>
      </div>

      <Tabs destroyOnHidden items={tabItems} />

      {/* Modal tạo / sửa Học sinh + Hồ sơ gia đình */}
      <Modal
        open={studentModalOpen}
        title={
          editingStudent
            ? `Cập nhật Học sinh & Gia đình — ${editingStudent.studentCode}`
            : 'Thêm Học sinh & Thông tin gia đình'
        }
        width={760}
        onCancel={() => {
          if (!saveStudentMutation.isPending) {
            setStudentModalOpen(false);
            setEditingStudent(null);
          }
        }}
        footer={null}
        destroyOnHidden
      >
        <Form<StudentFormValues>
          form={studentForm}
          layout="vertical"
          onFinish={(values) => {
            if (!saveStudentMutation.isPending) saveStudentMutation.mutate(values);
          }}
        >
          <Row gutter={12}>
            <Col xs={24} sm={8}>
              <Form.Item
                name="studentCode"
                label="Mã học sinh (để trống = tự sinh)"
              >
                <Input
                  maxLength={32}
                  disabled={!!editingStudent}
                  placeholder="VD: HS20260001"
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item
                name="classId"
                label="Lớp học"
                rules={[{ required: true, message: 'Vui lòng chọn lớp học' }]}
              >
                <Select
                  placeholder="Chọn lớp"
                  options={allClasses.map((c) => ({ value: c.id, label: c.name }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item
                name="gender"
                label="Giới tính"
                rules={[{ required: true, message: 'Vui lòng chọn giới tính' }]}
              >
                <Select
                  options={[
                    { value: 'NAM', label: 'Nam' },
                    { value: 'NU', label: 'Nữ' },
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={12}>
            <Col xs={24} sm={8}>
              <Form.Item
                name="lastName"
                label="Họ"
                rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập họ' }]}
              >
                <Input maxLength={40} placeholder="Nguyễn" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item name="middleName" label="Tên đệm">
                <Input maxLength={60} placeholder="Minh" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={8}>
              <Form.Item
                name="firstName"
                label="Tên"
                rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập tên' }]}
              >
                <Input maxLength={40} placeholder="Khôi" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={12}>
            <Col xs={24} sm={8}>
              <Form.Item
                name="dateOfBirth"
                label="Ngày sinh"
                rules={[{ required: true, message: 'Vui lòng chọn ngày sinh' }]}
              >
                <Input type="date" max={todayIsoVietnam()} />
              </Form.Item>
            </Col>
            <Col xs={24} sm={6}>
              <Form.Item name="ethnicity" label="Dân tộc">
                <Input maxLength={32} placeholder="Kinh" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={10}>
              <Form.Item name="address" label="Địa chỉ">
                <Input maxLength={255} placeholder="Xã Bà Điểm, TP.HCM" />
              </Form.Item>
            </Col>
          </Row>

          <Card size="small" title="Thông tin Cha" style={{ marginBottom: 12 }}>
            <Row gutter={12}>
              <Col xs={24} sm={8}>
                <Form.Item name="fatherFullName" label="Họ tên cha">
                  <Input maxLength={120} placeholder="Nguyễn Văn Bình" />
                </Form.Item>
              </Col>
              <Col xs={24} sm={8}>
                <Form.Item name="fatherPhone" label="SĐT cha" rules={[{ validator: phoneValidator }]}>
                  <Input maxLength={15} placeholder="0900900101" />
                </Form.Item>
              </Col>
              <Col xs={24} sm={8}>
                <Form.Item name="fatherEmail" label="Email cha" rules={[{ type: 'email', message: 'Email không hợp lệ' }]}>
                  <Input maxLength={120} placeholder="binh.ph@thptphanvanhon.edu.vn" />
                </Form.Item>
              </Col>
            </Row>
          </Card>

          <Card size="small" title="Thông tin Mẹ" style={{ marginBottom: 12 }}>
            <Row gutter={12}>
              <Col xs={24} sm={8}>
                <Form.Item name="motherFullName" label="Họ tên mẹ">
                  <Input maxLength={120} placeholder="Lê Thị Mai" />
                </Form.Item>
              </Col>
              <Col xs={24} sm={8}>
                <Form.Item name="motherPhone" label="SĐT mẹ" rules={[{ validator: phoneValidator }]}>
                  <Input maxLength={15} placeholder="0900900102" />
                </Form.Item>
              </Col>
              <Col xs={24} sm={8}>
                <Form.Item name="motherEmail" label="Email mẹ" rules={[{ type: 'email', message: 'Email không hợp lệ' }]}>
                  <Input maxLength={120} placeholder="mai.ph@thptphanvanhon.edu.vn" />
                </Form.Item>
              </Col>
            </Row>
          </Card>

          <Card size="small" title="Người giám hộ khác (tùy chọn)" style={{ marginBottom: 12 }}>
            <Row gutter={12}>
              <Col xs={24} sm={8}>
                <Form.Item name="otherFullName" label="Họ tên người giám hộ">
                  <Input maxLength={120} />
                </Form.Item>
              </Col>
              <Col xs={24} sm={8}>
                <Form.Item name="otherPhone" label="SĐT người giám hộ" rules={[{ validator: phoneValidator }]}>
                  <Input maxLength={15} />
                </Form.Item>
              </Col>
              <Col xs={24} sm={8}>
                <Form.Item name="otherEmail" label="Email người giám hộ" rules={[{ type: 'email', message: 'Email không hợp lệ' }]}>
                  <Input maxLength={120} />
                </Form.Item>
              </Col>
            </Row>
          </Card>

          <Form.Item name="sendActivation" valuePropName="checked">
            <Checkbox>
              Gửi mã / liên kết kích hoạt tài khoản một lần qua Email (Mailpit) & SMS mô phỏng
            </Checkbox>
          </Form.Item>

          <Space>
            <Button type="primary" htmlType="submit" loading={saveStudentMutation.isPending}>
              {editingStudent ? 'Lưu cập nhật' : 'Tạo học sinh & đồng bộ tài khoản'}
            </Button>
            <Button onClick={() => setStudentModalOpen(false)}>Hủy</Button>
          </Space>
        </Form>
      </Modal>

      {/* Modal tạo / sửa tài khoản Phụ huynh */}
      <Modal
        open={guardianModalOpen}
        title={
          editingGuardian
            ? `Cập nhật tài khoản Phụ huynh — ${editingGuardian.loginName}`
            : 'Thêm tài khoản Phụ huynh'
        }
        onCancel={() => {
          if (!saveGuardianMutation.isPending) {
            setGuardianModalOpen(false);
            setEditingGuardian(null);
          }
        }}
        footer={null}
        destroyOnHidden
      >
        <Form<UpsertGuardianAccountRequest>
          form={guardianForm}
          layout="vertical"
          onFinish={(values) => {
            if (!saveGuardianMutation.isPending) saveGuardianMutation.mutate(values);
          }}
        >
          <Form.Item
            name="fullName"
            label="Họ và tên phụ huynh"
            rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập họ tên phụ huynh' }]}
          >
            <Input maxLength={120} placeholder="Trần Thị Ngọc" />
          </Form.Item>
          <Form.Item
            name="phone"
            label="Số điện thoại (tên đăng nhập)"
            rules={[
              { required: true, whitespace: true, message: 'Vui lòng nhập số điện thoại' },
              { validator: phoneValidator },
            ]}
          >
            <Input maxLength={15} placeholder="0900123456" />
          </Form.Item>
          <Form.Item
            name="email"
            label="Email (tùy chọn)"
            rules={[{ type: 'email', message: 'Địa chỉ email không hợp lệ' }]}
          >
            <Input maxLength={120} placeholder="phuhuynh@thptphanvanhon.edu.vn" />
          </Form.Item>
          <Form.Item name="address" label="Địa chỉ">
            <Input maxLength={255} />
          </Form.Item>
          {!editingGuardian && (
            <Form.Item name="sendActivation" valuePropName="checked">
              <Checkbox>Cấp và gửi liên kết kích hoạt tài khoản một lần</Checkbox>
            </Form.Item>
          )}
          <Button type="primary" htmlType="submit" loading={saveGuardianMutation.isPending} block>
            {editingGuardian ? 'Lưu thay đổi' : 'Tạo tài khoản phụ huynh'}
          </Button>
        </Form>
      </Modal>

      {/* Modal gắn liên kết thủ công */}
      <Modal
        open={!!linkModalGuardian}
        title={`Gắn học sinh cho Phụ huynh ${linkModalGuardian?.fullName ?? ''}`}
        onCancel={() => {
          if (!manualLinkMutation.isPending) setLinkModalGuardian(null);
        }}
        footer={null}
        destroyOnHidden
      >
        <Form
          form={manualLinkForm}
          layout="vertical"
          onFinish={(values) => {
            if (!manualLinkMutation.isPending) manualLinkMutation.mutate(values);
          }}
        >
          <Form.Item name="guardianUserId" hidden rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item
            name="studentId"
            label="Chọn học sinh"
            rules={[{ required: true, message: 'Vui lòng chọn học sinh' }]}
          >
            <Select
              showSearch
              optionFilterProp="label"
              placeholder="Tìm theo mã HS hoặc họ tên…"
              options={studentOptionsForLink}
            />
          </Form.Item>
          <Form.Item
            name="relationship"
            label="Quan hệ"
            rules={[{ required: true, message: 'Vui lòng chọn quan hệ' }]}
          >
            <Select options={[...RELATIONSHIP_OPTIONS]} />
          </Form.Item>
          <Form.Item name="note" label="Ghi chú căn cứ">
            <Input.TextArea rows={2} maxLength={500} />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={manualLinkMutation.isPending} block>
            Xác nhận gắn liên kết
          </Button>
        </Form>
      </Modal>

      {/* Modal kết quả cấp lại mã kích hoạt (KHÔNG chứa mật khẩu) */}
      <Modal
        open={!!activationResult}
        title={
          <Space>
            <KeyRound size={18} color="#173B5B" />
            <span>Thông tin kích hoạt tài khoản một lần</span>
          </Space>
        }
        onCancel={() => setActivationResult(null)}
        footer={[
          <Button key="close" type="primary" onClick={() => setActivationResult(null)}>
            Đóng
          </Button>,
        ]}
      >
        {activationResult && (
          <Space direction="vertical" style={{ width: '100%' }}>
            <Alert
              type="success"
              showIcon
              icon={<CheckCircle2 size={18} />}
              message="Đã cấp mã kích hoạt mới (mã cũ chưa dùng đã tự vô hiệu hóa). Người dùng tự đặt mật khẩu cá nhân khi kích hoạt."
            />
            <Descriptions size="small" column={1} bordered>
              <Descriptions.Item label="Tên đăng nhập">
                <strong>{activationResult.loginName}</strong>
              </Descriptions.Item>
              <Descriptions.Item label="Họ và tên">
                {activationResult.fullName}
              </Descriptions.Item>
              <Descriptions.Item label="Mã kích hoạt">
                <Typography.Text copyable strong>
                  {activationResult.activationCode}
                </Typography.Text>
              </Descriptions.Item>
              <Descriptions.Item label="Liên kết kích hoạt">
                <Typography.Text copyable>{activationResult.activationUrl}</Typography.Text>
              </Descriptions.Item>
              <Descriptions.Item label="Hạn sử dụng">
                {formatDateTimeVn(activationResult.expiresAt)}
              </Descriptions.Item>
              <Descriptions.Item label="Kênh đã gửi">
                {(activationResult.channelsSent ?? []).length > 0
                  ? activationResult.channelsSent
                      .map((c) => CHANNEL_LABELS[c] ?? c)
                      .join(', ')
                  : '—'}
              </Descriptions.Item>
            </Descriptions>
          </Space>
        )}
      </Modal>

      {/* Modal GVCN / Giáo vụ duyệt yêu cầu liên kết */}
      <Modal
        open={!!verifyingLink}
        title={`Xử lý yêu cầu liên kết — ${verifyingLink?.guardianName ?? ''}`}
        onCancel={() => {
          if (!verifyLinkMutation.isPending) setVerifyingLink(null);
        }}
        footer={null}
        destroyOnHidden
      >
        {verifyingLink && (
          <Descriptions size="small" column={1} style={{ marginBottom: 16 }}>
            <Descriptions.Item label="Phụ huynh">
              {verifyingLink.guardianName} ({verifyingLink.guardianPhone || '—'})
            </Descriptions.Item>
            <Descriptions.Item label="Học sinh">
              {verifyingLink.studentCode} — {verifyingLink.studentName} (Lớp{' '}
              {verifyingLink.className || '—'})
            </Descriptions.Item>
            <Descriptions.Item label="Quan hệ">
              {formatRelationship(verifyingLink.relationship)}
            </Descriptions.Item>
          </Descriptions>
        )}
        <Form
          form={verifyForm}
          layout="vertical"
          onFinish={(values) => {
            if (!verifyLinkMutation.isPending) verifyLinkMutation.mutate(values);
          }}
        >
          <Form.Item
            name="status"
            label="Quyết định"
            rules={[{ required: true, message: 'Vui lòng chọn quyết định' }]}
          >
            <Select
              options={[
                { value: 'VERIFIED', label: 'Xác nhận đúng phụ huynh của học sinh' },
                { value: 'REJECTED', label: 'Từ chối yêu cầu liên kết' },
              ]}
            />
          </Form.Item>
          <Form.Item
            name="verificationNotes"
            label="Căn cứ đối chiếu / Lý do"
            rules={[
              { required: true, whitespace: true, message: 'Vui lòng nhập căn cứ đối chiếu' },
            ]}
          >
            <Input.TextArea rows={3} maxLength={1000} placeholder="Ví dụ: Đã đối chiếu sổ liên lạc và gọi xác nhận" />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={verifyLinkMutation.isPending} block>
            Lưu quyết định
          </Button>
        </Form>
      </Modal>
    </Space>
  );
};
