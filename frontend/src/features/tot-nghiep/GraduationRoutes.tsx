import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { GraduationPage } from './GraduationPage';

export const GraduationRoutes: React.FC = () => {
  return (
    <Routes>
      <Route index element={<GraduationPage />} />
      <Route path="*" element={<Navigate to="/portal/tot-nghiep" replace />} />
    </Routes>
  );
};
