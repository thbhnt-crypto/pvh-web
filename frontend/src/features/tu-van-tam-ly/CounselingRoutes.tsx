import React from 'react';
import { Route, Routes } from 'react-router-dom';
import { CounselingPage } from './CounselingPage';

export const CounselingRoutes: React.FC = () => (
  <Routes>
    <Route index element={<CounselingPage />} />
    <Route path="*" element={<CounselingPage />} />
  </Routes>
);
