import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, Link, useNavigate } from 'react-router-dom';
import { Card, Input, Button, Alert, Spin } from 'antd';
import { CheckCircle2, AlertCircle, ArrowLeft, MailCheck, KeyRound } from 'lucide-react';
import { authApi } from '../../api/auth';
import { SchoolLogo } from '../../components/common/SchoolLogo';
import { ApiError } from '../../types/api';

export const VerifyEmailPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const tokenFromUrl = searchParams.get('token') || '';

  const [tokenInput, setTokenInput] = useState(tokenFromUrl);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const submittingRef = useRef(false);

  useEffect(() => {
    setTokenInput(tokenFromUrl); setSuccess(false); setErrorMsg(null);
  }, [tokenFromUrl]);

  const handleConfirmVerification = async (tokenToUse: string) => {
    if (submittingRef.current) return;
    if (!tokenToUse.trim()) {
      setErrorMsg('Vui lòng nhập mã token xác thực');
      return;
    }
    submittingRef.current = true;
    setLoading(true);
    setErrorMsg(null);
    try {
      await authApi.getCsrf();
      await authApi.verifyEmail({ token: tokenToUse.trim() });
      setSuccess(true);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message || 'Mã xác thực không hợp lệ, đã được sử dụng hoặc đã hết hạn.');
      } else {
        setErrorMsg('Không thể kết nối đến máy chủ. Vui lòng thử lại sau.');
      }
    } finally {
      submittingRef.current = false;
      setLoading(false);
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

      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          padding: '40px 16px',
        }}
      >
        <Card
          style={{
            maxWidth: 480,
            width: '100%',
            borderRadius: 8,
            border: '1px solid #D9E1EA',
            boxShadow: '0 4px 16px rgba(23, 59, 91, 0.08)',
          }}
          styles={{ body: { padding: 32 } }}
        >
          <div style={{ textAlign: 'center', marginBottom: 24 }}>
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
              <MailCheck size={24} />
            </div>
            <h2 style={{ fontSize: '20px', fontWeight: 700, color: '#173B5B', margin: '0 0 6px 0' }}>
              Xác thực Email tài khoản
            </h2>
            <p style={{ fontSize: '13px', color: '#64748B', margin: 0 }}>
              Kích hoạt tài khoản Phụ huynh học sinh Trường THPT Phan Văn Hớn
            </p>
          </div>

          {loading && (
            <div style={{ textAlign: 'center', padding: '24px 0', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
              <Spin size="large" />
              <span style={{ fontSize: '13px', color: '#64748B' }}>Đang tiến hành xác thực token...</span>
            </div>
          )}

          {success && (
            <Alert
              type="success"
              showIcon
              icon={<CheckCircle2 size={24} />}
              message="Xác thực email thành công!"
              description={
                <div style={{ marginTop: 8, fontSize: '13px', lineHeight: 1.6, color: '#334155' }}>
                  <p>
                    Tài khoản của bạn đã được kích hoạt thành công (trạng thái <strong>Hoạt động</strong>). Bây giờ bạn đã có thể đăng nhập vào hệ thống.
                  </p>
                  <p style={{ fontSize: '12px', color: '#64748B' }}>
                    * Quyền theo dõi kết quả học tập của học sinh sẽ được đối chiếu và kích hoạt bởi Ban giám hiệu/Văn phòng nhà trường.
                  </p>
                  <div style={{ marginTop: 16 }}>
                    <Button
                      type="primary"
                      style={{ backgroundColor: '#173B5B' }}
                      onClick={() => navigate('/login')}
                      block
                    >
                      Đến trang Đăng nhập
                    </Button>
                  </div>
                </div>
              }
            />
          )}

          {!success && !loading && (
            <>
              {errorMsg && (
                <Alert
                  type="error"
                  showIcon
                  icon={<AlertCircle size={18} />}
                  style={{ marginBottom: 20 }}
                  message="Xác thực không thành công"
                  description={errorMsg}
                />
              )}

              <div style={{ marginBottom: 20 }}>
                <label
                  style={{
                    display: 'block',
                    fontWeight: 600,
                    marginBottom: 6,
                    color: '#173B5B',
                    fontSize: '14px',
                  }}
                >
                  Mã Token xác nhận kích hoạt <span style={{ color: '#E02424' }}>*</span>
                </label>
                <Input
                  size="large"
                  prefix={<KeyRound size={18} color="#64748B" />}
                  placeholder="Nhập chuỗi token từ email"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                />
              </div>

              <Button
                type="primary"
                size="large"
                block
                style={{
                  backgroundColor: '#173B5B',
                  borderColor: '#173B5B',
                  height: 44,
                  fontWeight: 600,
                  marginBottom: 16,
                }}
                onClick={() => void handleConfirmVerification(tokenInput)}
              >
                Xác thực ngay
              </Button>

              <div style={{ textAlign: 'center' }}>
                <Link
                  to="/login"
                  style={{
                    fontSize: '13px',
                    color: '#173B5B',
                    fontWeight: 500,
                    textDecoration: 'none',
                  }}
                >
                  Quay lại Đăng nhập
                </Link>
              </div>
            </>
          )}
        </Card>
      </div>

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
