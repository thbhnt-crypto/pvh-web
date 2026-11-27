import React from 'react';
import { App, Button, Card, Row, Col, Descriptions, Form, Input, Tag } from 'antd';
import { User, Shield, KeyRound, CheckCircle } from 'lucide-react';
import { useAuth } from '../../context/useAuth';
import { ChangePasswordForm } from '../../components/auth/ChangePasswordForm';
import type { Grant } from '../../types/auth';
import { apiClient } from '../../api/client';
import { PublicProfileForm } from './PublicProfileForm';
import { MyProfileBlock } from '../../features/ho-so/MyProfileBlock';

export const ProfilePage: React.FC = () => {
  const { user, refreshSession } = useAuth();
  const { message } = App.useApp();
  const [saving, setSaving] = React.useState(false);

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
                  {user?.status}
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
              setSaving(true); try { await apiClient.put('/auth/me', values); await refreshSession(); void message.success('Đã cập nhật hồ sơ'); } catch (e) { void message.error((e as Error).message); } finally { setSaving(false); }
            }}>
              <Form.Item name="fullName" label="Cập nhật họ tên" rules={[{ required: true, whitespace: true }, { max: 128 }]}><Input maxLength={128} /></Form.Item>
              <Button htmlType="submit" loading={saving}>Lưu hồ sơ</Button>
            </Form>
          </Card>

          <Card
            title={
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Shield size={18} color="#173B5B" />
                <span style={{ color: '#173B5B', fontWeight: 600 }}>Phân quyền vai trò (Grants)</span>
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
                      padding: '8px 12px',
                      backgroundColor: '#F8FAFC',
                      borderRadius: 6,
                      border: '1px solid #E2E8F0',
                    }}
                  >
                    <div>
                      <Tag color="blue" style={{ fontWeight: 600 }}>{g.roleId}</Tag>
                      <span style={{ fontSize: '13px', color: '#475569' }}>
                        Phạm vi: <strong>{g.scopeType}</strong>
                      </span>
                    </div>
                    <code style={{ fontSize: '12px', backgroundColor: '#EDF2F7', padding: '2px 6px', borderRadius: 4 }}>
                      {g.scopeId}
                    </code>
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
