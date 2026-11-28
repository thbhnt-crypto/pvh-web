import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { SummerReassessmentPage } from './SummerReassessmentPage';

export const SummerReassessmentRoutes: React.FC = () => {
  return (
    <Routes>
      <Route index element={<SummerReassessmentPage />} />
      <Route path="hoc-sinh/:studentId" element={<SummerReassessmentPage />} />
      <Route path="*" element={<Navigate to="/portal/kiem-tra-lai" replace />} />
    </Routes>
  );
};
