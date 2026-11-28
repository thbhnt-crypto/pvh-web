import React, { useState } from 'react';
import { Modal, Input, Button, Alert, message } from 'antd';
import { KeyRound, Lock, AlertCircle } from 'lucide-react';
import { adminApi } from '../../api/admin';
import type { AdminUser } from '../../types/admin';
import { ApiError } from '../../types/api';

interface AdminResetPasswordModalProps {
  user: AdminUser | null;
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const AdminResetPasswordModal: React.FC<AdminResetPasswordModalProps> = ({
  user,
  open,
  onClose,
  onSuccess,
}) => {
  const [temporaryPassword, setTemporaryPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const handleReset = async () => {
    if (!user || loading) return;
    if (!temporaryPassword || !/\S/.test(temporaryPassword) || temporaryPassword.trim().length < 8) {
      setServerError('Mật khẩu tạm thời phải có ít nhất 8 ký tự (không chỉ gồm khoảng trắng).');
      return;
    }

    setLoading(true);
    setServerError(null);
    try {
      await adminApi.resetUserPassword(user.id, { temporaryPassword });
      message.success(`Đã đặt lại mật khẩu tạm thời cho người dùng ${user.username}`);
      setTemporaryPassword('');
      onSuccess();
      onClose();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setServerError(err.message || 'Không thể đặt lại mật khẩu người dùng.');
      } else {
        setServerError('Không thể kết nối đến máy chủ.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      open={open}
      title={
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <KeyRound size={20} color="#173B5B" />
          <span>Đặt lại mật khẩu tạm thời</span>
        </div>
      }
      onCancel={onClose}
      footer={[
        <Button key="cancel" onClick={onClose}>
          Hủy bỏ
        </Button>,
        <Button
          key="submit"
          type="primary"
          danger
          loading={loading}
          onClick={handleReset}
        >
          Xác nhận đặt lại
        </Button>,
      ]}
      width={480}
      destroyOnClose
    >
      <div style={{ marginBottom: 16 }}>
        <p style={{ fontSize: '13px', color: '#475569', margin: 0 }}>
          Người dùng: <strong>{user?.fullName}</strong> (<code>{user?.username}</code>)
        </p>
        <p style={{ fontSize: '12px', color: '#64748B', marginTop: 4 }}>
          Sau khi đặt lại, tất cả các phiên đăng nhập trước đó của người dùng sẽ bị chấm dứt. Người dùng sẽ phải đổi mật khẩu ở lần đăng nhập tiếp theo.
        </p>
      </div>

      {serverError && (
        <Alert
          type="error"
          showIcon
          icon={<AlertCircle size={18} />}
          message="Lỗi thao tác"
          description={serverError}
          style={{ marginBottom: 16 }}
        />
      )}

      <div>
        <label style={{ display: 'block', fontWeight: 600, marginBottom: 6, fontSize: '13px', color: '#173B5B' }}>
          Mật khẩu tạm thời mới <span style={{ color: '#E02424' }}>*</span>
        </label>
        <Input.Password
          size="large"
          prefix={<Lock size={18} color="#64748B" />}
          placeholder="Tối thiểu 8 ký tự"
          value={temporaryPassword}
          onChange={(e) => setTemporaryPassword(e.target.value)}
        />
      </div>
    </Modal>
  );
};
