import React from 'react';
import { Navigate, useLocation, Outlet } from 'react-router-dom';
import { Spin } from 'antd';
import { useAuth } from '../../context/useAuth';
import type { RoleId } from '../../types/auth';
import { UnifiedAccessResult } from '../common/UnifiedErrorState';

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
    return (
      <UnifiedAccessResult
        status="error"
        title="Không kiểm tra được phiên làm việc"
        subTitle={error?.message || 'Kết nối tới máy chủ xác thực đang tạm gián đoạn. Vui lòng thử lại.'}
        onRetry={() => {
          void refreshSession().catch(() => {});
        }}
        homePath="/"
        homeLabel="Về Trang chủ"
      />
    );
  }

  if (!isAuthenticated) {
    const returnTo = `${location.pathname}${location.search}${location.hash}`;
    const loginUrl =
      returnTo && returnTo !== '/portal'
        ? `/login?redirect=${encodeURIComponent(returnTo)}`
        : '/login';
    return <Navigate to={loginUrl} state={{ from: location }} replace />;
  }

  // Enforce mandatory password change if flagged on account
  if (mustChangePassword && location.pathname !== '/doi-mat-khau-bat-buoc') {
    return <Navigate to="/doi-mat-khau-bat-buoc" replace />;
  }

  // Check required single role
  if (requiredRole && !hasRole(requiredRole)) {
    return (
      <UnifiedAccessResult
        status="403"
        title="403 — Không có quyền truy cập"
        subTitle="Tài khoản của bạn không có vai trò hoặc phạm vi thẩm quyền để truy cập trang này. Phân quyền kỹ thuật (Technical Admin) không bao gồm quyền đọc dữ liệu cá nhân/học vụ."
      />
    );
  }

  // Check required multiple roles (any of)
  if (requiredRoles && requiredRoles.length > 0 && !hasAnyRole(requiredRoles)) {
    return (
      <UnifiedAccessResult
        status="403"
        title="403 — Quyền hạn không hợp lệ"
        subTitle="Bạn cần một trong các vai trò quản trị hoặc chức năng nghiệp vụ phù hợp để truy cập trang này."
      />
    );
  }

  // Check required permission
  if (requiredPermission && !hasPermission(requiredPermission)) {
    return (
      <UnifiedAccessResult
        status="403"
        title="403 — Từ chối truy cập"
        subTitle={`Tài khoản hiện tại thiếu quyền hạn bắt buộc (${requiredPermission}).`}
      />
    );
  }

  return children ? <>{children}</> : <Outlet />;
};
