import React from 'react';
import { Route, Routes } from 'react-router-dom';
import { StudentParentAccountsPage } from './StudentParentAccountsPage';

export const StudentParentAccountsRoutes: React.FC = () => (
  <Routes>
    <Route index element={<StudentParentAccountsPage />} />
    <Route path="*" element={<StudentParentAccountsPage />} />
  </Routes>
);
