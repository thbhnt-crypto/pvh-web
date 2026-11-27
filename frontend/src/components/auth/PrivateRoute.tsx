import React from 'react';
import { Navigate, useLocation, Outlet } from 'react-router-dom';
import { Spin, Result, Button } from 'antd';
import { useAuth } from '../../context/useAuth';
import type { RoleId } from '../../types/auth';

interface PrivateRouteProps {
  requiredRole?: RoleId | string;
  requiredRoles?: Array<RoleId | string>;
  requiredPermission?: string;
  children?: React.ReactNode;
}

export const PrivateRoute: React.FC<PrivateRouteProps> = ({
  requiredRole,
  requiredRoles,
  requiredPermission,
  children,
}) => {
  const { isAuthenticated, isLoading, status, error, refreshSession, mustChangePassword, hasRole, hasAnyRole, hasPermission } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          gap: 12,
          minHeight: '60vh',
          color: '#64748B',
          fontSize: '13px',
        }}
      >
        <Spin size="large" />
        <span>Đang kiểm tra phiên làm việc...</span>
      </div>
    );
  }

  if (status === 'error') {
    return <Result status="error" title="Không kiểm tra được phiên làm việc"
      subTitle={error?.message} extra={<Button onClick={() => { void refreshSession().catch(() => {}); }}>Thử lại</Button>} />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Enforce mandatory password change if flagged on account
  if (mustChangePassword && location.pathname !== '/doi-mat-khau-bat-buoc') {
    return <Navigate to="/doi-mat-khau-bat-buoc" replace />;
  }

  // Check required single role
  if (requiredRole && !hasRole(requiredRole)) {
    return (
      <div style={{ padding: '40px 16px' }}>
        <Result
          status="403"
          title="403 — Không có quyền truy cập"
          subTitle="Tài khoản của bạn không có vai trò hoặc phạm vi thẩm quyền để truy cập trang này. Phân quyền kỹ thuật (Technical Admin) không bao gồm quyền đọc dữ liệu cá nhân/học vụ."
          extra={
            <Button type="primary" onClick={() => window.history.back()}>
              Quay lại trang trước
            </Button>
          }
        />
      </div>
    );
  }

  // Check required multiple roles (any of)
  if (requiredRoles && requiredRoles.length > 0 && !hasAnyRole(requiredRoles)) {
    return (
      <div style={{ padding: '40px 16px' }}>
        <Result
          status="403"
          title="403 — Quyền hạn không hợp lệ"
          subTitle="Bạn cần một trong các vai trò quản trị hoặc chức năng phù hợp để thực hiện thao tác này."
          extra={
            <Button type="primary" onClick={() => window.history.back()}>
              Quay lại trang trước
            </Button>
          }
        />
      </div>
    );
  }

  // Check required permission
  if (requiredPermission && !hasPermission(requiredPermission)) {
    return (
      <div style={{ padding: '40px 16px' }}>
        <Result
          status="403"
          title="403 — Từ chối truy cập"
          subTitle={`Bạn thiếu quyền hạn: ${requiredPermission}.`}
          extra={
            <Button type="primary" onClick={() => window.history.back()}>
              Quay lại trang trước
            </Button>
          }
        />
      </div>
    );
  }

  return children ? <>{children}</> : <Outlet />;
};
