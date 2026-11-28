import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { FacilitiesPage } from './FacilitiesPage';

export const FacilitiesRoutes: React.FC = () => {
  return (
    <Routes>
      <Route index element={<FacilitiesPage defaultTab="catalog" />} />
      <Route path="dat-phong" element={<FacilitiesPage defaultTab="bookings" />} />
      <Route path="bao-hong" element={<FacilitiesPage defaultTab="maintenance" />} />
      <Route path="kiem-ke" element={<FacilitiesPage defaultTab="inventory" />} />
      <Route path="*" element={<Navigate to="." replace />} />
    </Routes>
  );
};
