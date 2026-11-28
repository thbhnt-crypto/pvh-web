import React from 'react';
import { Route, Routes } from 'react-router-dom';
import { StaffEvaluationPage } from './StaffEvaluationPage';

export const StaffEvaluationRoutes: React.FC = () => (
  <Routes>
    <Route index element={<StaffEvaluationPage />} />
    <Route path="*" element={<StaffEvaluationPage />} />
  </Routes>
);
