import React from 'react';
import { Route, Routes } from 'react-router-dom';
import { StaffLeavePage } from './StaffLeavePage';

export const StaffLeaveRoutes: React.FC = () => (
  <Routes>
    <Route index element={<StaffLeavePage />} />
    <Route path="*" element={<StaffLeavePage />} />
  </Routes>
);
