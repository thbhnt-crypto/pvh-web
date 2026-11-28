import React from 'react';
import { Route, Routes } from 'react-router-dom';
import { CorrespondencePage } from './CorrespondencePage';

export const CorrespondenceRoutes: React.FC = () => (
  <Routes>
    <Route index element={<CorrespondencePage />} />
    <Route path="*" element={<CorrespondencePage />} />
  </Routes>
);
