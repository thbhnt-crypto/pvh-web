import React from 'react';
import { Card, Row, Col, Tag, Table, Button } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { Link } from 'react-router-dom';
import {
  Users,
  Building2,
  GraduationCap,
  CalendarCheck,
  BookOpen,
  Flag,
  User,
  ShieldCheck,
  CheckCircle,
} from 'lucide-react';
import { useAuth } from '../../context/useAuth';
import type { Grant } from '../../types/auth';
import { useQuery } from '@tanstack/react-query';
import { reportingApi } from '../../api/reporting';
import { Metrics } from '../../components/common/Metrics';
import { AsyncStateView } from '../../components/common/AsyncStateView';
import { PrincipalOverview } from './PrincipalOverview';
import { computePortalMenuAccess } from '../../features/ho-so/portalMenuAccess';
import { ParentMyChildrenDashboard } from '../../features/tai-khoan-hs-ph/ParentMyChildrenDashboard';

const ROLE_LABELS: Record<string, string> = {
  admin: 'Quản trị viên hệ thống',
  principal: 'Ban Giám hiệu',
  hieu_truong: 'Hiệu trưởng',
  pho_hieu_truong: 'Phó Hiệu trưởng',
  to_truong: 'Tổ trưởng chuyên môn',
  to_pho: 'Tổ phó chuyên môn',
  giao_vu: 'Giáo vụ',
  giam_thi: 'Giám thị',
  gv_chunhiem: 'Giáo viên chủ nhiệm',
  gv_bomon: 'Giáo viên bộ môn',
  teacher: 'Giáo viên',
  doan_truong: 'Bí thư Đoàn trường',
  thu_thu: 'Thủ thư',
  van_phong: 'Văn phòng',
  ke_toan: 'Kế toán',
  y_te: 'Nhân viên Y tế',
  student: 'Học sinh',
  guardian: 'Phụ huynh',
};

const SCOPE_TYPE_LABELS: Record<string, string> = {
  GLOBAL: 'Toàn trường',
  SCHOOL: 'Toàn trường',
  DEPARTMENT: 'Tổ / Phòng ban',
  CLASS: 'Lớp học',
  GRADE: 'Khối lớp',
  SUBJECT: 'Môn học',
  STUDENT: 'Học sinh',
  SELF: 'Cá nhân',
};

const USER_STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Đang hoạt động',
  PENDING_VERIFICATION: 'Chờ xác thực',
  LOCKED: 'Tạm khóa',
  DISABLED: 'Đã khóa',
  INACTIVE: 'Ngừng hoạt động',
};

const SCOPE_TARGET_LABELS: Record<string, string> = {
  '*': 'Toàn trường',
  TOAN: 'Toán',
  VAN: 'Ngữ văn',
  NGU_VAN: 'Ngữ văn',
  ANH: 'Tiếng Anh',
  NGOAI_NGU: 'Ngoại ngữ',
  LY: 'Vật lý',
  VAT_LY: 'Vật lý',
  HOA: 'Hóa học',
  HOA_HOC: 'Hóa học',
  SINH: 'Sinh học',
  SINH_HOC: 'Sinh học',
  SU: 'Lịch sử',
  LICH_SU: 'Lịch sử',
  DIA: 'Địa lý',
  DIA_LY: 'Địa lý',
  GDCD: 'GD Kinh tế & Pháp luật',
  KTPL: 'GD Kinh tế & Pháp luật',
  GDKTPL: 'GD Kinh tế & Pháp luật',
  GDKT_PL: 'GD Kinh tế & Pháp luật',
  TIN: 'Tin học',
  TIN_HOC: 'Tin học',
  CONG_NGHE: 'Công nghệ',
  CN: 'Công nghệ',
  THE_DUC: 'Giáo dục thể chất',
  GDTC: 'Giáo dục thể chất',
  GDQP: 'GD Quốc phòng & An ninh',
  GDQP_AN: 'GD Quốc phòng & An ninh',
  GDQPAN: 'GD Quốc phòng & An ninh',
  AM_NHAC: 'Âm nhạc',
  MI_THUAT: 'Mỹ thuật',
  MY_THUAT: 'Mỹ thuật',
  HDTN: 'HĐ trải nghiệm, hướng nghiệp',
  HDTN_HN: 'HĐ trải nghiệm, hướng nghiệp',
  CHUYEN_DE: 'Chuyên đề học tập',
  TO_TOAN: 'Tổ Toán',
  TO_TIN_HOC: 'Tổ Tin học',
  TO_TOAN_TIN: 'Tổ Toán - Tin',
  TO_NGU_VAN: 'Tổ Ngữ văn',
  TO_NGOAI_NGU: 'Tổ Ngoại ngữ',
  TO_LY_CONG_NGHE: 'Tổ Vật lý - Công nghệ',
  TO_HOA_SINH: 'Tổ Hóa - Sinh',
  TO_LY_HOA_SINH: 'Tổ Lý - Hóa - Sinh',
  TO_SU_DIA_KTPL: 'Tổ Sử - Địa - GDKT&PL',
  TO_SU_DIA_CD: 'Tổ Sử - Địa - GDCD',
  TO_GDTC_GDQP: 'Tổ GDTC - GDQPAN',
  TO_NHAC_HOA: 'Tổ Nghệ thuật',
  VAN_PHONG: 'Văn phòng',
  BGH: 'Ban Giám hiệu',
};

function formatGrantScopeTarget(scopeType: string, scopeId: string): string {
  if (!scopeId || scopeId === '*') return 'Toàn trường';
  if (SCOPE_TARGET_LABELS[scopeId]) return SCOPE_TARGET_LABELS[scopeId];
  if (scopeType === 'CLASS' && /^\d+$/.test(scopeId)) return `Lớp #${scopeId}`;
  if (scopeType === 'GRADE' && /^\d+$/.test(scopeId)) return `Khối ${scopeId}`;
  if (scopeType === 'STUDENT' && /^\d+$/.test(scopeId)) return `Học sinh #${scopeId}`;
  return scopeId;
}

export const PortalDashboardPage: React.FC = () => {
  const { user, hasAnyRole } = useAuth();
  const access = computePortalMenuAccess(user);
  const isGuardian = hasAnyRole(['guardian', 'parent']);
  const canManageStudentParentAccounts = hasAnyRole([
    'principal',
    'hieu_truong',
    'pho_hieu_truong',
    'giao_vu',
    'gv_chunhiem',
  ]);
  const dashboard = useQuery({ queryKey: ['dashboard'], queryFn: () => reportingApi.dashboard() });

  const grantColumns: ColumnsType<Grant> = [
    {
      title: 'Vai trò công tác',
      dataIndex: 'roleId',
      key: 'roleId',
      render: (roleId: string) => {
        let color = 'blue';
        if (roleId === 'admin') color = 'magenta';
        else if (roleId === 'principal' || roleId === 'hieu_truong' || roleId === 'pho_hieu_truong') color = 'gold';
        else if (roleId.includes('teacher') || roleId.includes('gv_') || roleId.startsWith('to_')) color = 'geekblue';
        return <Tag color={color} style={{ fontWeight: 600 }}>{ROLE_LABELS[roleId] ?? roleId}</Tag>;
      },
    },
    {
      title: 'Phạm vi thẩm quyền',
      dataIndex: 'scopeType',
      key: 'scopeType',
      render: (scopeType: string) => (
        <Tag color="cyan">{SCOPE_TYPE_LABELS[scopeType] ?? scopeType}</Tag>
      ),
    },
    {
      title: 'Đối tượng áp dụng',
      dataIndex: 'scopeId',
      key: 'scopeId',
      render: (scopeId: string, record: Grant) => (
        <span style={{ backgroundColor: '#F1F5F9', padding: '2px 8px', borderRadius: 4, fontSize: 13 }}>
          {formatGrantScopeTarget(record.scopeType, scopeId)}
        </span>
      ),
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <AsyncStateView loading={dashboard.isLoading} error={dashboard.error}>
        {dashboard.data && <Metrics values={dashboard.data.counts} />}
      </AsyncStateView>
      {user?.grants.some(g => ['principal', 'hieu_truong', 'pho_hieu_truong'].includes(g.roleId) && g.scopeType === 'GLOBAL' && g.scopeId === '*') && <PrincipalOverview />}
      {isGuardian && <ParentMyChildrenDashboard embedded />}
      {/* Welcome Card */}
      <Card
        style={{
          borderRadius: 8,
          border: '1px solid #D9E1EA',
          background: 'linear-gradient(135deg, #173B5B 0%, #1E4E79 100%)',
          color: '#FFFFFF',
        }}
        styles={{ body: { padding: '28px 32px' } }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
              <span style={{ fontSize: '14px', color: '#93C5FD', fontWeight: 500 }}>
                Hệ thống thông tin nội bộ THPT Phan Văn Hớn
              </span>
              <Tag color={user?.status === 'ACTIVE' ? 'success' : 'warning'} icon={<CheckCircle size={12} style={{ marginRight: 4 }} />}>
                {USER_STATUS_LABELS[user?.status ?? ''] ?? user?.status ?? 'Đang hoạt động'}
              </Tag>
            </div>
            <h1 style={{ fontSize: '24px', fontWeight: 700, margin: '0 0 8px 0', color: '#FFFFFF' }}>
              Xin chào, {user?.fullName || user?.username}!
            </h1>
            <p style={{ margin: 0, fontSize: '14px', color: '#E2E8F0', maxWidth: 640 }}>
              Tài khoản: <strong>{user?.username}</strong> &bull; Email: <strong>{user?.email}</strong>
            </p>
          </div>

          <Link to="/ho-so">
            <Button
              ghost
              style={{
                borderColor: '#FFFFFF',
                color: '#FFFFFF',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <User size={16} /> Xem hồ sơ cá nhân
            </Button>
          </Link>
        </div>
      </Card>

      {/* Quick Action Grid */}
      <div>
        <h3 style={{ fontSize: '16px', fontWeight: 700, color: '#173B5B', marginBottom: 16 }}>
          Lối tắt chức năng khả dụng
        </h3>
        <Row gutter={[16, 16]}>
          {access.canViewAdminUsers && (
            <Col xs={24} sm={12} lg={6}>
              <Card
                hoverable
                style={{ borderRadius: 8, border: '1px solid #D9E1EA', height: '100%' }}
                styles={{ body: { padding: 20 } }}
              >
                <Link to="/admin/nguoi-dung" style={{ textDecoration: 'none', color: 'inherit' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                    <div style={{ padding: 10, borderRadius: 8, backgroundColor: '#EFF6FF', color: '#173B5B' }}>
                      <Users size={22} />
                    </div>
                    <span style={{ fontWeight: 600, fontSize: '15px', color: '#173B5B' }}>
                      Quản lý Người dùng
                    </span>
                  </div>
                  <p style={{ fontSize: '12px', color: '#64748B', margin: 0 }}>
                    Tra cứu, tạo tài khoản giáo viên/nhân viên, cấp quyền phân phạm vi, đặt lại mật khẩu tạm thời.
                  </p>
                </Link>
              </Card>
            </Col>
          )}

          {access.canViewAdminDepartments && (
            <Col xs={24} sm={12} lg={6}>
              <Card
                hoverable
                style={{ borderRadius: 8, border: '1px solid #D9E1EA', height: '100%' }}
                styles={{ body: { padding: 20 } }}
              >
                <Link to="/admin/phong-ban" style={{ textDecoration: 'none', color: 'inherit' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                    <div style={{ padding: 10, borderRadius: 8, backgroundColor: '#EFF6FF', color: '#173B5B' }}>
                      <Building2 size={22} />
                    </div>
                    <span style={{ fontWeight: 600, fontSize: '15px', color: '#173B5B' }}>
                      Phòng ban & Tổ môn
                    </span>
                  </div>
                  <p style={{ fontSize: '12px', color: '#64748B', margin: 0 }}>
                    Quản lý cơ cấu tổ chức, ban giám hiệu, tổ chuyên môn và gán thành viên trưởng/phó tổ.
                  </p>
                </Link>
              </Card>
            </Col>
          )}

          {canManageStudentParentAccounts && (
            <Col xs={24} sm={12} lg={6}>
              <Card
                hoverable
                style={{ borderRadius: 8, border: '1px solid #D9E1EA', height: '100%' }}
                styles={{ body: { padding: 20 } }}
              >
                <Link to="/portal/tai-khoan-hs-ph" style={{ textDecoration: 'none', color: 'inherit' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                    <div style={{ padding: 10, borderRadius: 8, backgroundColor: '#EFF6FF', color: '#0B57D0' }}>
                      <Users size={22} />
                    </div>
                    <span style={{ fontWeight: 600, fontSize: '15px', color: '#173B5B' }}>
                      Tài khoản HS & Phụ huynh
                    </span>
                  </div>
                  <p style={{ fontSize: '12px', color: '#64748B', margin: 0 }}>
                    Quản lý tài khoản Mã HS / SĐT phụ huynh, nhập Excel 17 cột, xác nhận liên kết và xuất bảng bàn giao GVCN.
                  </p>
                </Link>
              </Card>
            </Col>
          )}

          {access.canViewAcademic && (
            <Col xs={24} sm={12} lg={6}>
              <Card
                hoverable
                style={{ borderRadius: 8, border: '1px solid #D9E1EA', height: '100%' }}
                styles={{ body: { padding: 20 } }}
              >
                <Link to="/portal/hoc-vu" style={{ textDecoration: 'none', color: 'inherit' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                    <div style={{ padding: 10, borderRadius: 8, backgroundColor: '#FEF3C7', color: '#B45309' }}>
                      <GraduationCap size={22} />
                    </div>
                    <span style={{ fontWeight: 600, fontSize: '15px', color: '#173B5B' }}>
                      Học vụ & Lớp học
                    </span>
                  </div>
                  <p style={{ fontSize: '12px', color: '#64748B', margin: 0 }}>
                    Tra cứu danh sách lớp học, phân công giảng dạy (Phân hệ M03).
                  </p>
                </Link>
              </Card>
            </Col>
          )}

          {access.canViewAttendance && (
            <Col xs={24} sm={12} lg={6}>
              <Card
                hoverable
                style={{ borderRadius: 8, border: '1px solid #D9E1EA', height: '100%' }}
                styles={{ body: { padding: 20 } }}
              >
                <Link to="/portal/diem-danh" style={{ textDecoration: 'none', color: 'inherit' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                    <div style={{ padding: 10, borderRadius: 8, backgroundColor: '#F0FDF4', color: '#15803D' }}>
                      <CalendarCheck size={22} />
                    </div>
                    <span style={{ fontWeight: 600, fontSize: '15px', color: '#173B5B' }}>
                      Điểm danh học sinh
                    </span>
                  </div>
                  <p style={{ fontSize: '12px', color: '#64748B', margin: 0 }}>
                    Ghi nhận chuyên cần, vắng học có phép/không phép (Phân hệ M05).
                  </p>
                </Link>
              </Card>
            </Col>
          )}

          {access.canViewLibrary && !access.canViewAcademic && (
            <Col xs={24} sm={12} lg={6}>
              <Card
                hoverable
                style={{ borderRadius: 8, border: '1px solid #D9E1EA', height: '100%' }}
                styles={{ body: { padding: 20 } }}
              >
                <Link to="/portal/thu-vien" style={{ textDecoration: 'none', color: 'inherit' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                    <div style={{ padding: 10, borderRadius: 8, backgroundColor: '#EFF6FF', color: '#0B57D0' }}>
                      <BookOpen size={22} />
                    </div>
                    <span style={{ fontWeight: 600, fontSize: '15px', color: '#173B5B' }}>
                      Thư viện & Mượn sách
                    </span>
                  </div>
                  <p style={{ fontSize: '12px', color: '#64748B', margin: 0 }}>
                    Quản lý tài liệu, duyệt yêu cầu mượn trả sách của nhà trường.
                  </p>
                </Link>
              </Card>
            </Col>
          )}

          {access.canViewYouth && !access.canViewAcademic && (
            <Col xs={24} sm={12} lg={6}>
              <Card
                hoverable
                style={{ borderRadius: 8, border: '1px solid #D9E1EA', height: '100%' }}
                styles={{ body: { padding: 20 } }}
              >
                <Link to="/portal/doan-truong" style={{ textDecoration: 'none', color: 'inherit' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                    <div style={{ padding: 10, borderRadius: 8, backgroundColor: '#FEF2F2', color: '#DC2626' }}>
                      <Flag size={22} />
                    </div>
                    <span style={{ fontWeight: 600, fontSize: '15px', color: '#173B5B' }}>
                      Đoàn trường & Thi đua
                    </span>
                  </div>
                  <p style={{ fontSize: '12px', color: '#64748B', margin: 0 }}>
                    Quản lý chi đoàn, hoạt động phong trào, thi đua nề nếp và bảng vàng.
                  </p>
                </Link>
              </Card>
            </Col>
          )}
        </Row>
      </div>

      {/* Grants & Scopes Information */}
      <Card
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ShieldCheck size={18} color="#173B5B" />
            <span style={{ color: '#173B5B', fontWeight: 600, whiteSpace: 'normal', minWidth: 0 }}>
              Danh sách Vai trò & Phạm vi thẩm quyền đã cấp
            </span>
          </div>
        }
        style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}
        styles={{ body: { padding: 0 } }}
      >
        <Table
          dataSource={user?.grants?.map((g: Grant, idx: number) => ({ ...g, key: idx })) || []}
          columns={grantColumns}
          scroll={{ x: 500 }}
          pagination={false}
          locale={{ emptyText: 'Chưa có phân quyền vai trò cụ thể' }}
        />
      </Card>
    </div>
  );
};
