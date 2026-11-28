import React from 'react';
import { Route, Routes } from 'react-router-dom';
import { SdoReportPage } from './SdoReportPage';

export const SdoReportRoutes: React.FC = () => (
  <Routes>
    <Route index element={<SdoReportPage />} />
    <Route path="*" element={<SdoReportPage />} />
  </Routes>
);
