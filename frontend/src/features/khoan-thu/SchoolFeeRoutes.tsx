import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { SchoolFeePage } from './SchoolFeePage';

export const SchoolFeeRoutes: React.FC = () => {
  return (
    <Routes>
      <Route index element={<SchoolFeePage />} />
      <Route path="*" element={<Navigate to="/portal/khoan-thu" replace />} />
    </Routes>
  );
};
