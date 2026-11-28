import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { SchoolHealthPage } from './SchoolHealthPage';

export const SchoolHealthRoutes: React.FC = () => {
  return (
    <Routes>
      <Route index element={<SchoolHealthPage />} />
      <Route path="hoc-sinh/:studentId" element={<SchoolHealthPage />} />
      <Route path="*" element={<Navigate to="/portal/y-te" replace />} />
    </Routes>
  );
};
