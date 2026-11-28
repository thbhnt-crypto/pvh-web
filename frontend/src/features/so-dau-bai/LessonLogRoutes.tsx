import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { LessonLogPage } from './LessonLogPage';

export const LessonLogRoutes: React.FC = () => {
  return (
    <Routes>
      <Route index element={<LessonLogPage />} />
      <Route
        path="lich-bao-giang"
        element={<LessonLogPage initialTab="teaching-schedule" />}
      />
      <Route path="*" element={<Navigate to="/portal/so-dau-bai" replace />} />
    </Routes>
  );
};
