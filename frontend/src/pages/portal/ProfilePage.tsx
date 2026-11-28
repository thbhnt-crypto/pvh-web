import React from 'react';
import { App, Button, Card, Row, Col, Descriptions, Form, Input, Tag } from 'antd';
import { User, Shield, KeyRound, CheckCircle } from 'lucide-react';
import { useAuth } from '../../context/useAuth';
import { ChangePasswordForm } from '../../components/auth/ChangePasswordForm';
import type { Grant } from '../../types/auth';
import { apiClient } from '../../api/client';
import { PublicProfileForm } from './PublicProfileForm';
import { MyProfileBlock } from '../../features/ho-so/MyProfileBlock';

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

function formatScopeTarget(scopeType: string, scopeId: string): string {
  if (!scopeId || scopeId === '*') return 'Toàn trường';
  if (SCOPE_TARGET_LABELS[scopeId]) return SCOPE_TARGET_LABELS[scopeId];
  if (scopeType === 'CLASS' && /^\d+$/.test(scopeId)) return `Lớp #${scopeId}`;
  if (scopeType === 'GRADE' && /^\d+$/.test(scopeId)) return `Khối ${scopeId}`;
  if (scopeType === 'STUDENT' && /^\d+$/.test(scopeId)) return `Học sinh #${scopeId}`;
  return scopeId;
}

export const ProfilePage: React.FC = () => {
  const { user, refreshSession } = useAuth();
  const { message } = App.useApp();
  const [saving, setSaving] = React.useState(false);
  const savingRef = React.useRef(false);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div>
        <h1 style={{ fontSize: '22px', fontWeight: 700, color: '#173B5B', margin: '0 0 6px 0' }}>
          Hồ sơ tài khoản cá nhân
        </h1>
        <p style={{ fontSize: '13px', color: '#64748B', margin: 0 }}>
          Quản lý thông tin định danh và bảo mật tài khoản người dùng
        </p>
      </div>

      <MyProfileBlock />

      <Row gutter={[24, 24]}>
        {/* User Info & Grants */}
        <Col xs={24} lg={12}>
          <Card
            title={
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <User size={18} color="#173B5B" />
                <span style={{ color: '#173B5B', fontWeight: 600 }}>Thông tin định danh</span>
              </div>
            }
            style={{ borderRadius: 8, border: '1px solid #D9E1EA', marginBottom: 24 }}
            styles={{ body: { padding: 24 } }}
          >
            <Descriptions column={1} bordered size="middle">
              <Descriptions.Item label="Mã ID người dùng">
                <strong>#{user?.id}</strong>
              </Descriptions.Item>
              <Descriptions.Item label="Tên đăng nhập">
                <code>{user?.username}</code>
              </Descriptions.Item>
              <Descriptions.Item label="Họ và tên">
                <span style={{ fontWeight: 600, color: '#173B5B' }}>{user?.fullName}</span>
              </Descriptions.Item>
              <Descriptions.Item label="Địa chỉ Email">
                <span>{user?.email}</span>
              </Descriptions.Item>
              <Descriptions.Item label="Trạng thái tài khoản">
                <Tag color={user?.status === 'ACTIVE' ? 'success' : 'warning'} icon={<CheckCircle size={12} style={{ marginRight: 4 }} />}>
                  {USER_STATUS_LABELS[user?.status ?? ''] ?? user?.status ?? 'Đang hoạt động'}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Yêu cầu đổi mật khẩu">
                {user?.mustChangePassword ? (
                  <Tag color="error">Bắt buộc thay đổi</Tag>
                ) : (
                  <Tag color="default">Bình thường</Tag>
                )}
              </Descriptions.Item>
            </Descriptions>
            <Form layout="vertical" initialValues={{ fullName: user?.fullName }} onFinish={async values => {
              if (savingRef.current) return;
              savingRef.current = true;
              setSaving(true); try { await apiClient.put('/auth/me', { ...values, fullName: values.fullName?.trim() }); await refreshSession(); void message.success('Đã cập nhật hồ sơ'); } catch (e) { void message.error((e as Error).message); } finally { savingRef.current = false; setSaving(false); }
            }}>
              <Form.Item name="fullName" label="Cập nhật họ tên" rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập họ và tên hợp lệ' }, { max: 128 }]}><Input maxLength={128} /></Form.Item>
              <Button htmlType="submit" loading={saving}>Lưu hồ sơ</Button>
            </Form>
          </Card>

          <Card
            title={
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Shield size={18} color="#173B5B" />
                <span style={{ color: '#173B5B', fontWeight: 600 }}>Phân quyền vai trò & Phạm vi</span>
              </div>
            }
            style={{ borderRadius: 8, border: '1px solid #D9E1EA' }}
            styles={{ body: { padding: 20 } }}
          >
            {user?.grants && user.grants.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {user.grants.map((g: Grant, idx: number) => (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 8,
                      padding: '8px 12px',
                      backgroundColor: '#F8FAFC',
                      borderRadius: 6,
                      border: '1px solid #E2E8F0',
                    }}
                  >
                    <div>
                      <Tag color="blue" style={{ fontWeight: 600 }}>{ROLE_LABELS[g.roleId] ?? g.roleId}</Tag>
                      <span style={{ fontSize: '13px', color: '#475569' }}>
                        Phạm vi: <strong>{SCOPE_TYPE_LABELS[g.scopeType] ?? g.scopeType}</strong>
                      </span>
                    </div>
                    <span style={{ fontSize: '12px', backgroundColor: '#EDF2F7', padding: '2px 8px', borderRadius: 4 }}>
                      {formatScopeTarget(g.scopeType, g.scopeId)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ color: '#94A3B8', fontSize: '13px', margin: 0 }}>
                Chưa có phân quyền cụ thể
              </p>
            )}
          </Card>
        </Col>

        {/* Change Password Form */}
        <Col xs={24} lg={12}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <KeyRound size={18} color="#173B5B" />
              <span style={{ color: '#173B5B', fontWeight: 600, fontSize: '16px' }}>
                Đổi mật khẩu bảo mật
              </span>
            </div>
            <ChangePasswordForm />
          </div>
          {user?.grants.some(g => g.roleId==='principal' && g.scopeType==='GLOBAL' && g.scopeId==='*') && <PublicProfileForm />}
        </Col>
      </Row>
    </div>
  );
};
