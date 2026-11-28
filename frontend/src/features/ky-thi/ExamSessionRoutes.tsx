import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { CentralizedExamPage } from './CentralizedExamPage';

export const ExamSessionRoutes: React.FC = () => {
  return (
    <Routes>
      <Route index element={<CentralizedExamPage />} />
      <Route path=":examId" element={<CentralizedExamPage />} />
      <Route path="*" element={<Navigate to="/portal/ky-thi" replace />} />
    </Routes>
  );
};
