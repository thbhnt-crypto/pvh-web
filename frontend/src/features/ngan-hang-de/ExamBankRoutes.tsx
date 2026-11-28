import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { ExamAttemptPage } from './ExamAttemptPage';
import { ExamBankPage } from './ExamBankPage';

export const ExamBankRoutes: React.FC = () => {
  return (
    <Routes>
      <Route index element={<ExamBankPage />} />
      <Route path="lam-bai/:attemptId" element={<ExamAttemptPage />} />
      <Route path="*" element={<Navigate to="/portal/ngan-hang-de" replace />} />
    </Routes>
  );
};
