import React from 'react';
import { Route, Routes } from 'react-router-dom';
import { ClubsPage } from './ClubsPage';

export const ClubsRoutes: React.FC = () => (
  <Routes>
    <Route index element={<ClubsPage />} />
    <Route path="*" element={<ClubsPage />} />
  </Routes>
);
