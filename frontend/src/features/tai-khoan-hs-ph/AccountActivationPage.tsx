import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Card, Descriptions, Input, Spin } from 'antd';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { SchoolLogo } from '@/components/common/SchoolLogo';
import { ApiError } from '@/types/api';
import { taiKhoanHsPhApi } from './api';
import { formatDateTimeVn } from './labels';

export const AccountActivationPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const initialCode = (searchParams.get('code') || searchParams.get('token') || '').trim();

  const [codeInput, setCodeInput] = useState(initialCode);
  const [lookupCode, setLookupCode] = useState(initialCode);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activatedLoginName, setActivatedLoginName] = useState<string | null>(null);

  const infoQuery = useQuery({
    queryKey: ['m13', 'activation-info', lookupCode],
    queryFn: () => taiKhoanHsPhApi.getActivationInfo(lookupCode),
    enabled: lookupCode.length > 0,
    retry: false,
  });

  const info = infoQuery.data ?? null;
  const checkingInfo = infoQuery.isFetching;
  const infoChecked = lookupCode.length > 0 && (infoQuery.isSuccess || infoQuery.isError);
  const effectiveError =
    errorMsg ??
    (infoQuery.isError
      ? infoQuery.error instanceof ApiError
        ? infoQuery.error.message
        : 'Không thể kiểm tra mã kích hoạt. Vui lòng thử lại.'
      : infoChecked && info && !info.valid
        ? 'Mã hoặc liên kết kích hoạt không hợp lệ, đã sử dụng hoặc đã hết hạn. Vui lòng liên hệ Giáo vụ hoặc GVCN để cấp lại mã mới.'
        : null);

  const handleCheckCode = () => {
    const trimmed = codeInput.trim();
    if (!trimmed) {
      setErrorMsg('Vui lòng nhập mã kích hoạt do nhà trường hoặc GVCN cung cấp.');
      setLookupCode('');
      return;
    }
    setErrorMsg(null);
    if (trimmed === lookupCode) {
      void infoQuery.refetch();
    } else {
      setLookupCode(trimmed);
    }
  };

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmedCode = codeInput.trim();
    if (!trimmedCode) {
      setErrorMsg('Vui lòng nhập mã kích hoạt.');
      return;
    }
    if (newPassword.trim().length < 8) {
      setErrorMsg('Mật khẩu mới phải có ít nhất 8 ký tự (không chỉ gồm khoảng trắng).');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Mật khẩu xác nhận chưa khớp.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await taiKhoanHsPhApi.activateAccount({
        code: trimmedCode,
        newPassword,
      });
      setActivatedLoginName(res.loginName || info?.loginName || '');
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message || 'Mã kích hoạt không hợp lệ hoặc đã hết hạn.'
          : 'Không thể kết nối đến máy chủ. Vui lòng thử lại sau.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        backgroundColor: '#F8FAFC',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <header
        style={{
          backgroundColor: '#FFFFFF',
          borderBottom: '1px solid #E2E8F0',
          padding: '12px 24px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <SchoolLogo />
        <Link
          to="/"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            color: '#173B5B',
            textDecoration: 'none',
            fontSize: '13px',
            fontWeight: 500,
          }}
        >
          <ArrowLeft size={16} /> Về trang chủ
        </Link>
      </header>

      <main
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          padding: '32px 16px',
        }}
      >
        <Card
          style={{
            maxWidth: 500,
            width: '100%',
            borderRadius: 8,
            border: '1px solid #D9E1EA',
            boxShadow: '0 4px 16px rgba(23, 59, 91, 0.08)',
          }}
          styles={{ body: { padding: 28 } }}
        >
          <div style={{ textAlign: 'center', marginBottom: 22 }}>
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: 24,
                backgroundColor: '#EFF6FF',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 12,
                color: '#173B5B',
              }}
            >
              <ShieldCheck size={24} />
            </div>
            <h1 style={{ fontSize: '20px', fontWeight: 700, color: '#173B5B', margin: '0 0 6px 0' }}>
              Kích hoạt tài khoản lần đầu
            </h1>
            <p style={{ fontSize: '13px', color: '#64748B', margin: 0 }}>
              Nhập mã kích hoạt một lần do nhà trường / GVCN bàn giao và đặt mật khẩu cá nhân của bạn
            </p>
          </div>

          {activatedLoginName !== null ? (
            <Alert
              type="success"
              showIcon
              icon={<CheckCircle2 size={22} />}
              message="Kích hoạt tài khoản thành công!"
              description={
                <div style={{ marginTop: 8, fontSize: '13px', lineHeight: 1.6, color: '#334155' }}>
                  <p style={{ marginBottom: 8 }}>
                    Tài khoản của bạn đã sẵn sàng sử dụng. Tên đăng nhập của bạn là:{' '}
                    <strong>{activatedLoginName}</strong>.
                  </p>
                  <p style={{ marginBottom: 14, color: '#64748B' }}>
                    Vui lòng dùng tên đăng nhập này cùng mật khẩu vừa đặt để vào Cổng nội bộ nhà trường.
                  </p>
                  <Button
                    type="primary"
                    block
                    style={{ backgroundColor: '#173B5B', borderColor: '#173B5B' }}
                    onClick={() => navigate('/login')}
                  >
                    Đăng nhập ngay
                  </Button>
                </div>
              }
            />
          ) : (
            <form onSubmit={handleActivate} noValidate>
              {effectiveError && (
                <Alert
                  type="error"
                  showIcon
                  icon={<AlertCircle size={18} />}
                  style={{ marginBottom: 16 }}
                  message="Không thể kích hoạt"
                  description={effectiveError}
                />
              )}

              <div style={{ marginBottom: 16 }}>
                <label
                  htmlFor="activation-code-input"
                  style={{
                    display: 'block',
                    fontWeight: 600,
                    marginBottom: 6,
                    color: '#173B5B',
                    fontSize: '13px',
                  }}
                >
                  Mã kích hoạt một lần <span style={{ color: '#E02424' }}>*</span>
                </label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <Input
                    id="activation-code-input"
                    size="large"
                    prefix={<KeyRound size={16} color="#64748B" />}
                    placeholder="Ví dụ: KH-849201"
                    value={codeInput}
                    onChange={(e) => setCodeInput(e.target.value)}
                  />
                  <Button
                    size="large"
                    loading={checkingInfo}
                    onClick={handleCheckCode}
                  >
                    Kiểm tra mã
                  </Button>
                </div>
              </div>

              {checkingInfo && (
                <div style={{ textAlign: 'center', padding: '12px 0' }}>
                  <Spin size="small" />{' '}
                  <span style={{ fontSize: 13, color: '#64748B', marginLeft: 8 }}>
                    Đang kiểm tra thông tin mã kích hoạt…
                  </span>
                </div>
              )}

              {infoChecked && info?.valid && (
                <Alert
                  type="info"
                  showIcon
                  style={{ marginBottom: 16 }}
                  message="Thông tin tài khoản cần kích hoạt"
                  description={
                    <Descriptions size="small" column={1} style={{ marginTop: 8 }}>
                      <Descriptions.Item label="Tên đăng nhập">
                        <strong>{info.loginName || '—'}</strong>
                      </Descriptions.Item>
                      <Descriptions.Item label="Họ và tên">
                        {info.fullName || '—'}
                      </Descriptions.Item>
                      <Descriptions.Item label="Vai trò">
                        {info.roleLabel || '—'}
                      </Descriptions.Item>
                      {info.expiresAt && (
                        <Descriptions.Item label="Hạn kích hoạt">
                          {formatDateTimeVn(info.expiresAt)}
                        </Descriptions.Item>
                      )}
                    </Descriptions>
                  }
                />
              )}

              <div style={{ marginBottom: 16 }}>
                <label
                  htmlFor="activation-password-input"
                  style={{
                    display: 'block',
                    fontWeight: 600,
                    marginBottom: 6,
                    color: '#173B5B',
                    fontSize: '13px',
                  }}
                >
                  Mật khẩu mới (tối thiểu 8 ký tự) <span style={{ color: '#E02424' }}>*</span>
                </label>
                <Input.Password
                  id="activation-password-input"
                  size="large"
                  prefix={<Lock size={16} color="#64748B" />}
                  placeholder="Nhập mật khẩu cá nhân mới"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  autoComplete="new-password"
                />
              </div>

              <div style={{ marginBottom: 20 }}>
                <label
                  htmlFor="activation-confirm-input"
                  style={{
                    display: 'block',
                    fontWeight: 600,
                    marginBottom: 6,
                    color: '#173B5B',
                    fontSize: '13px',
                  }}
                >
                  Xác nhận mật khẩu mới <span style={{ color: '#E02424' }}>*</span>
                </label>
                <Input.Password
                  id="activation-confirm-input"
                  size="large"
                  prefix={<Lock size={16} color="#64748B" />}
                  placeholder="Nhập lại mật khẩu mới"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                />
              </div>

              <Button
                type="primary"
                size="large"
                htmlType="submit"
                block
                loading={submitting}
                disabled={checkingInfo || (infoChecked && info?.valid === false)}
                style={{
                  backgroundColor: '#173B5B',
                  borderColor: '#173B5B',
                  fontWeight: 700,
                }}
              >
                {submitting ? 'Đang kích hoạt…' : 'Kích hoạt tài khoản'}
              </Button>

              <div
                style={{
                  marginTop: 18,
                  textAlign: 'center',
                  fontSize: '13px',
                  color: '#64748B',
                  display: 'flex',
                  justifyContent: 'center',
                  gap: 16,
                  flexWrap: 'wrap',
                }}
              >
                <Link to="/login" style={{ color: '#0B57D0', fontWeight: 600 }}>
                  Quay lại Đăng nhập
                </Link>
                <Link to="/dang-ky-phu-huynh" style={{ color: '#0B57D0', fontWeight: 600 }}>
                  Phụ huynh tự đăng ký mới
                </Link>
              </div>
            </form>
          )}
        </Card>
      </main>

      <footer
        style={{
          backgroundColor: '#FFFFFF',
          borderTop: '1px solid #E2E8F0',
          padding: '16px 24px',
          textAlign: 'center',
          fontSize: '12px',
          color: '#64748B',
        }}
      >
        © 2026 Trường THPT Phan Văn Hớn — Cổng thông tin & Hệ thống quản lý giáo dục tích hợp
      </footer>
    </div>
  );
};
