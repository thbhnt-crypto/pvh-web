import React from 'react';
import { Route, Routes } from 'react-router-dom';
import { EmulationPage } from './EmulationPage';

export const EmulationRoutes: React.FC = () => (
  <Routes>
    <Route index element={<EmulationPage />} />
    <Route path="*" element={<EmulationPage />} />
  </Routes>
);
