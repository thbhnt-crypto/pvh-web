import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert, Button, Card, Input, Select, Space, Steps } from 'antd';
import {
  AlertCircle,
  CheckCircle2,
  GraduationCap,
  KeyRound,
  Lock,
  Mail,
  Phone,
  User,
  UserPlus,
} from 'lucide-react';
import { ApiError } from '../../types/api';
import { taiKhoanHsPhApi } from '../../features/tai-khoan-hs-ph/api';
import {
  RELATIONSHIP_OPTIONS,
  isValidVietnamPhone,
  normalizeVietnamPhoneInput,
  todayIsoVietnam,
} from '../../features/tai-khoan-hs-ph/labels';
import type {
  GuardianRelationship,
  ParentRegisterOtpResponseDto,
  ParentRegisterVerifyResponseDto,
} from '../../features/tai-khoan-hs-ph/types';

export const RegisterGuardianForm: React.FC = () => {
  const navigate = useNavigate();

  // Bước 1: Nhập SĐT nhận OTP mô phỏng
  const [step, setStep] = useState<0 | 1>(0);
  const [phoneInput, setPhoneInput] = useState('');
  const [otpResponse, setOtpResponse] = useState<ParentRegisterOtpResponseDto | null>(null);
  const [requestingOtp, setRequestingOtp] = useState(false);

  // Bước 2: Xác thực OTP + thông tin phụ huynh + Mã HS + Ngày sinh con (KHÔNG dùng ID nội bộ)
  const [otp, setOtp] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [studentCode, setStudentCode] = useState('');
  const [studentDateOfBirth, setStudentDateOfBirth] = useState('');
  const [relationship, setRelationship] = useState<GuardianRelationship>('MOTHER');

  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [result, setResult] = useState<ParentRegisterVerifyResponseDto | null>(null);

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);
    const normalized = normalizeVietnamPhoneInput(phoneInput.trim());
    if (!isValidVietnamPhone(normalized)) {
      setServerError('Số điện thoại không hợp lệ. Vui lòng nhập đúng 10 chữ số bắt đầu bằng 0 (VD: 0900123456).');
      return;
    }

    setRequestingOtp(true);
    try {
      const res = await taiKhoanHsPhApi.requestParentRegisterOtp({ phone: normalized });
      setOtpResponse(res);
      setPhoneInput(res.phone || normalized);
      setStep(1);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setServerError(err.message || 'Không thể gửi mã OTP. Vui lòng thử lại.');
      } else {
        setServerError('Không thể kết nối đến máy chủ. Vui lòng thử lại sau.');
      }
    } finally {
      setRequestingOtp(false);
    }
  };

  const handleVerifyAndRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);

    if (!/^\d{6}$/.test(otp.trim())) {
      setServerError('Vui lòng nhập đủ mã OTP gồm 6 chữ số.');
      return;
    }
    if (fullName.trim().length < 2) {
      setServerError('Vui lòng nhập họ và tên phụ huynh (tối thiểu 2 ký tự).');
      return;
    }
    if (email.trim() && !/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(email.trim())) {
      setServerError('Địa chỉ email không hợp lệ.');
      return;
    }
    if (password.trim().length < 8) {
      setServerError('Mật khẩu phải có từ 8 ký tự trở lên.');
      return;
    }
    if (password !== confirmPassword) {
      setServerError('Mật khẩu xác nhận không khớp.');
      return;
    }
    if (!studentCode.trim()) {
      setServerError('Vui lòng nhập Mã học sinh của con (VD: DS-HS-0350).');
      return;
    }
    if (!studentDateOfBirth.trim()) {
      setServerError('Vui lòng chọn Ngày sinh của con để đối chiếu hồ sơ nhà trường.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await taiKhoanHsPhApi.verifyParentRegister({
        phone: normalizeVietnamPhoneInput(otpResponse?.phone || phoneInput),
        otp: otp.trim(),
        fullName: fullName.trim(),
        email: email.trim() || undefined,
        password,
        studentCode: studentCode.trim().toUpperCase(),
        studentDateOfBirth,
        relationship,
      });
      setResult(res);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setServerError(err.message || 'Đăng ký không thành công. Vui lòng kiểm tra lại thông tin.');
      } else {
        setServerError('Không thể kết nối đến máy chủ. Vui lòng thử lại sau.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (result) {
    return (
      <Card
        style={{
          maxWidth: 520,
          width: '100%',
          margin: '0 auto',
          borderRadius: 8,
          border: '1px solid #D9E1EA',
          boxShadow: '0 4px 16px rgba(23, 59, 91, 0.08)',
        }}
        styles={{ body: { padding: 32 } }}
      >
        <Alert
          type="success"
          showIcon
          icon={<CheckCircle2 size={24} />}
          message="Đăng ký tài khoản Phụ huynh thành công"
          description={
            <div style={{ marginTop: 8, fontSize: '13px', lineHeight: 1.6, color: '#334155' }}>
              <p style={{ marginBottom: 8 }}>{result.message}</p>
              <p style={{ marginBottom: 8 }}>
                Tên đăng nhập (Số điện thoại): <strong>{result.loginName}</strong>
              </p>
              <p style={{ marginBottom: 14 }}>
                Trạng thái liên kết con:{' '}
                <strong>
                  {result.autoVerified || result.linkStatus === 'VERIFIED'
                    ? 'Đã xác nhận ngay (khớp hồ sơ gia đình)'
                    : 'Chờ giáo viên chủ nhiệm xác nhận'}
                </strong>
              </p>
              <Space wrap>
                <Button
                  type="primary"
                  style={{ backgroundColor: '#173B5B', borderColor: '#173B5B' }}
                  onClick={() => navigate('/login')}
                >
                  Đăng nhập ngay
                </Button>
                <Link to="/kich-hoat-tai-khoan">
                  <Button>Kích hoạt tài khoản</Button>
                </Link>
              </Space>
            </div>
          }
        />
      </Card>
    );
  }

  return (
    <Card
      style={{
        maxWidth: 520,
        width: '100%',
        margin: '0 auto',
        borderRadius: 8,
        border: '1px solid #D9E1EA',
        boxShadow: '0 4px 16px rgba(23, 59, 91, 0.08)',
      }}
      styles={{ body: { padding: 28 } }}
    >
      <div style={{ textAlign: 'center', marginBottom: 20 }}>
        <h2 style={{ fontSize: '20px', fontWeight: 700, color: '#173B5B', margin: '0 0 6px 0' }}>
          Đăng ký Tài khoản Phụ huynh bằng Số điện thoại
        </h2>
        <p style={{ fontSize: '13px', color: '#64748B', margin: 0 }}>
          Dành cho phụ huynh chưa có tài khoản hoặc số điện thoại chưa có trong hồ sơ gia đình
        </p>
      </div>

      <Steps
        size="small"
        current={step}
        style={{ marginBottom: 20 }}
        items={[
          { title: '1. Nhập SĐT & Nhận OTP' },
          { title: '2. Xác thực & Liên kết con' },
        ]}
      />

      {serverError && (
        <Alert
          type="error"
          showIcon
          icon={<AlertCircle size={18} />}
          style={{ marginBottom: 16 }}
          message="Không thể hoàn tất đăng ký"
          description={serverError}
        />
      )}

      {step === 0 ? (
        <form onSubmit={handleRequestOtp} noValidate>
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 16 }}
            message="Số điện thoại sẽ là tên đăng nhập của phụ huynh. Nếu nhà trường đã tạo sẵn tài khoản từ hồ sơ nhập học, vui lòng dùng mục Kích hoạt tài khoản lần đầu."
          />

          <div style={{ marginBottom: 18 }}>
            <label
              htmlFor="parent-register-phone"
              style={{
                display: 'block',
                fontWeight: 600,
                marginBottom: 6,
                color: '#173B5B',
                fontSize: '13px',
              }}
            >
              Số điện thoại phụ huynh <span style={{ color: '#E02424' }}>*</span>
            </label>
            <Input
              id="parent-register-phone"
              size="large"
              prefix={<Phone size={16} color="#64748B" />}
              placeholder="VD: 0900123456"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              autoComplete="tel"
            />
          </div>

          <Button
            type="primary"
            size="large"
            htmlType="submit"
            block
            loading={requestingOtp}
            style={{
              backgroundColor: '#173B5B',
              borderColor: '#173B5B',
              fontWeight: 700,
            }}
          >
            {requestingOtp ? 'Đang gửi mã OTP…' : 'Gửi mã OTP xác nhận'}
          </Button>
        </form>
      ) : (
        <form onSubmit={handleVerifyAndRegister} noValidate>
          {otpResponse?.simulated && otpResponse.simulatedOtp && (
            <Alert
              type="info"
              showIcon
              style={{ marginBottom: 16 }}
              message={`Mã OTP mô phỏng (môi trường nội bộ): ${otpResponse.simulatedOtp}`}
              description={
                otpResponse.note ||
                `SĐT ${otpResponse.phone} · Mã có hiệu lực trong ${Math.round(otpResponse.expiresInSeconds / 60)} phút (không gửi SMS thật).`
              }
            />
          )}

          <div style={{ marginBottom: 14 }}>
            <label
              htmlFor="parent-register-otp"
              style={{ display: 'block', fontWeight: 600, marginBottom: 4, color: '#173B5B', fontSize: '13px' }}
            >
              Mã OTP (6 chữ số gửi tới {otpResponse?.phone || phoneInput}){' '}
              <span style={{ color: '#E02424' }}>*</span>
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              <Input
                id="parent-register-otp"
                size="large"
                maxLength={6}
                prefix={<KeyRound size={16} color="#64748B" />}
                placeholder="Nhập 6 chữ số OTP"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
              />
              <Button
                size="large"
                onClick={() => {
                  setStep(0);
                  setServerError(null);
                }}
              >
                Đổi SĐT
              </Button>
            </div>
          </div>

          <div style={{ marginBottom: 14 }}>
            <label
              htmlFor="parent-register-fullname"
              style={{ display: 'block', fontWeight: 600, marginBottom: 4, color: '#173B5B', fontSize: '13px' }}
            >
              Họ và tên Phụ huynh <span style={{ color: '#E02424' }}>*</span>
            </label>
            <Input
              id="parent-register-fullname"
              size="large"
              prefix={<User size={16} color="#64748B" />}
              placeholder="Ví dụ: Nguyễn Thị Hồng"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </div>

          <div style={{ marginBottom: 14 }}>
            <label
              htmlFor="parent-register-email"
              style={{ display: 'block', fontWeight: 600, marginBottom: 4, color: '#173B5B', fontSize: '13px' }}
            >
              Email (tùy chọn)
            </label>
            <Input
              id="parent-register-email"
              size="large"
              prefix={<Mail size={16} color="#64748B" />}
              placeholder="phuhuynh@thptphanvanhon.edu.vn"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div style={{ marginBottom: 14 }}>
            <label
              htmlFor="parent-register-student-code"
              style={{ display: 'block', fontWeight: 600, marginBottom: 4, color: '#173B5B', fontSize: '13px' }}
            >
              Mã học sinh của con <span style={{ color: '#E02424' }}>*</span>
            </label>
            <Input
              id="parent-register-student-code"
              size="large"
              prefix={<GraduationCap size={16} color="#64748B" />}
              placeholder="VD: DS-HS-0350"
              value={studentCode}
              onChange={(e) => setStudentCode(e.target.value)}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginBottom: 14 }}>
            <div>
              <label
                htmlFor="parent-register-student-dob"
                style={{ display: 'block', fontWeight: 600, marginBottom: 4, color: '#173B5B', fontSize: '13px' }}
              >
                Ngày sinh của con <span style={{ color: '#E02424' }}>*</span>
              </label>
              <Input
                id="parent-register-student-dob"
                size="large"
                type="date"
                max={todayIsoVietnam()}
                value={studentDateOfBirth}
                onChange={(e) => setStudentDateOfBirth(e.target.value)}
              />
            </div>

            <div>
              <label
                htmlFor="parent-register-relationship"
                style={{ display: 'block', fontWeight: 600, marginBottom: 4, color: '#173B5B', fontSize: '13px' }}
              >
                Quan hệ với con <span style={{ color: '#E02424' }}>*</span>
              </label>
              <Select
                id="parent-register-relationship"
                size="large"
                style={{ width: '100%' }}
                value={relationship}
                onChange={(val) => setRelationship(val)}
                options={[...RELATIONSHIP_OPTIONS]}
              />
            </div>
          </div>

          <div style={{ marginBottom: 14 }}>
            <label
              htmlFor="parent-register-password"
              style={{ display: 'block', fontWeight: 600, marginBottom: 4, color: '#173B5B', fontSize: '13px' }}
            >
              Mật khẩu (tối thiểu 8 ký tự) <span style={{ color: '#E02424' }}>*</span>
            </label>
            <Input.Password
              id="parent-register-password"
              size="large"
              prefix={<Lock size={16} color="#64748B" />}
              placeholder="Tối thiểu 8 ký tự"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
            />
          </div>

          <div style={{ marginBottom: 20 }}>
            <label
              htmlFor="parent-register-confirm-password"
              style={{ display: 'block', fontWeight: 600, marginBottom: 4, color: '#173B5B', fontSize: '13px' }}
            >
              Xác nhận mật khẩu <span style={{ color: '#E02424' }}>*</span>
            </label>
            <Input.Password
              id="parent-register-confirm-password"
              size="large"
              prefix={<Lock size={16} color="#64748B" />}
              placeholder="Nhập lại mật khẩu"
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
            icon={<UserPlus size={18} />}
            style={{
              backgroundColor: '#173B5B',
              borderColor: '#173B5B',
              fontWeight: 700,
            }}
          >
            {submitting ? 'Đang tạo tài khoản…' : 'Hoàn tất Đăng ký & Gửi liên kết'}
          </Button>
        </form>
      )}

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
        <Link to="/kich-hoat-tai-khoan" style={{ color: '#0B57D0', fontWeight: 600 }}>
          Đã có mã kích hoạt?
        </Link>
        <Link to="/login" style={{ color: '#0B57D0', fontWeight: 700 }}>
          Đăng nhập ngay
        </Link>
      </div>
    </Card>
  );
};
