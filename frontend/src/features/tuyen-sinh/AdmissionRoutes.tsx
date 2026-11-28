import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AdmissionManagementPage } from './AdmissionManagementPage';
import { PublicAdmissionLookupPage } from './PublicAdmissionLookupPage';

export const ADMISSION_PORTAL_BASE = '/portal/tuyen-sinh';
export const ADMISSION_PUBLIC_LOOKUP_PATH = '/tuyen-sinh/xac-nhan-nhap-hoc';

/**
 * Cụm định tuyến nội bộ `/portal/tuyen-sinh/*` (nhúng vào `DashboardLayout` ở `App.tsx` khi mở mốc `AGY-M10`).
 */
export const AdmissionRoutes: React.FC = () => {
  return (
    <Routes>
      <Route index element={<AdmissionManagementPage />} />
      <Route path="*" element={<Navigate to={ADMISSION_PORTAL_BASE} replace />} />
    </Routes>
  );
};

export { PublicAdmissionLookupPage };
